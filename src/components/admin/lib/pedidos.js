// Las listas de la pestaña Pedidos y cuantos hay en cada una.

import { supabase } from "@/lib/supabase.js";
import { MEDIOS_A_COORDINAR } from "@/utils/pedido.js";

// "Por confirmar" primero: los que esperan algo del dueño. Despues lo que hay
// que preparar. Los de `conteo` son los que tienen algo pendiente.
export const FILTROS = [
    { id: "por-confirmar", label: "Por confirmar", conteo: true },
    { id: "pagado", label: "Para despachar", conteo: true },
    { id: "entregado", label: "Entregados" },
    { id: "pendiente", label: "Sin pagar", conteo: true },
    { id: "todos", label: "Todos" },
    // Viven en otra tabla: los muestra EncargosPedidos.jsx.
    { id: "encargos", label: "Encargos", conteo: true },
];

const A_COORDINAR = `(${MEDIOS_A_COORDINAR.join(",")})`;

/**
 * Entre "por-confirmar" y "pendiente" entran todos los pedidos pendientes, sin
 * importar de cuando son: ninguno desaparece sin que alguien lo resuelva.
 *
 * @param {object} consulta un select de la tabla pedido
 * @param {string} filtro id de FILTROS
 */
export function filtrarPedidos(consulta, filtro) {
    // Subio el comprobante, entro un pago de MercadoPago que no se confirmo
    // solo, o es de los que se arreglan por WhatsApp (ahi nadie avisa que pago).
    if (filtro === "por-confirmar") {
        return consulta.or(
            "and(estado.eq.pendiente,comprobante_path.not.is.null)," +
                "and(estado.in.(pendiente,cancelado),mp_estado.eq.approved)," +
                `and(estado.eq.pendiente,medio_pago.in.${A_COORDINAR})`
        );
    }
    // Lo que tiene que hacer algo el cliente: transferir o pagar en MercadoPago.
    if (filtro === "pendiente") {
        return consulta
            .eq("estado", "pendiente")
            .is("comprobante_path", null)
            .not("medio_pago", "in", A_COORDINAR)
            .or("mp_estado.is.null,mp_estado.neq.approved");
    }
    if (filtro === "todos") return consulta;

    return consulta.eq("estado", filtro);
}

/** @returns {Promise<Record<string, number>>} cantidad por id de filtro */
export async function contarPedidos() {
    const cuentas = await Promise.all(
        FILTROS.filter((filtro) => filtro.conteo).map(async ({ id }) => {
            const contar = (tabla) =>
                supabase
                    .from(tabla)
                    .select("id", { count: "exact", head: true });
            const { count, error } = await (id === "encargos"
                ? contar("encargo").eq("estado", "nuevo")
                : filtrarPedidos(contar("pedido"), id));
            // Sin el numero la lista igual se puede abrir.
            return [id, error ? null : count];
        })
    );

    return Object.fromEntries(cuentas);
}
