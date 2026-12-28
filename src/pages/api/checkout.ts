import type { APIRoute } from "astro";
import { respuestaJson } from "@/lib/http";
import { getCotizacion } from "@/lib/cotizacion";
import { crearPreferencia, mercadoPagoConfigurado } from "@/lib/mercadopago";
import { supabaseServidor } from "@/lib/supabase-servidor";
import { EMAIL_DUEÑO, enviarEmails } from "@/lib/email";
import { DATOS_DE_PAGO, HORAS_LINK_MERCADOPAGO } from "@/config.js";
import { buscarCupon } from "@/lib/cupones";
import { pasoElLimite } from "@/lib/limite";
import { aplicarCupon } from "@/utils/ofertas.js";
import { getProductosAgrupados } from "@/utils/productos.js";
import { precioDelTalle, stockDelTalle } from "@/utils/precios.js";
import { formatearTalle } from "@/utils/talles.js";
import {
    DATOS_INICIALES,
    calcularTotales,
    getMedioDePago,
    validarCheckout,
} from "@/utils/pedido.js";
import {
    itemsDePreferencia,
    totalDePreferencia,
    vigenciaDePreferencia,
} from "@/utils/mercadopago.js";
import { emailPedidoNuevo, emailPedidoRecibido } from "@/utils/emails.js";

const CAMPOS_DATOS = [
    "nombre",
    "telefono",
    "email",
    "entrega",
    "direccion",
    "localidad",
    "provincia",
    "codigoPostal",
    "dni",
] as const;

type ItemPedido = { slug: string; talle: string | null; cantidad: number };

// Pedidos por hora con el mismo mail. Nadie compra tanto: es un bot o alguien
// jugando, y cada pedido manda mails.
const PEDIDOS_POR_HORA = 6;
const DEMASIADOS =
    "Recibimos muchos pedidos seguidos tuyos. Escribinos por WhatsApp y lo vemos.";

class ErrorDePedido extends Error {
    constructor(
        mensaje: string,
        public status = 400
    ) {
        super(mensaje);
    }
}

/**
 * Guarda el pedido, con cualquier medio de pago. El navegador manda solo que
 * quiere (slug, talle y cantidad) y sus datos: precios, stock y cotizacion se
 * resuelven aca, asi nadie puede pagar un monto distinto. Todos los pedidos
 * nacen "pendiente". Responde segun el medio:
 *
 * - MercadoPago: `{ url }` al checkout de MercadoPago; el webhook lo pasa a
 *   "pagado".
 * - Transferencia o cripto (DATOS_DE_PAGO): `{ url }` a /pedido/<id>, con los
 *   datos para pagar y la subida del comprobante.
 * - El resto (MEDIOS_A_COORDINAR): `{ pedido }` con el id; se sigue por
 *   WhatsApp.
 *
 * Al dueño le llega un mail de cada pedido nuevo, tambien de MercadoPago
 * aunque todavia no se haya pagado. Fuera de MercadoPago, el pedido lo pasa a
 * "pagado" el admin, y al cliente le llega un mail con su pedido (y el link
 * para pagar, si paga en la web).
 */
export const POST: APIRoute = async ({ request, clientAddress }) => {
    if (!supabaseServidor) {
        return respuestaJson(
            { error: "No pudimos tomar el pedido. Escribinos por WhatsApp." },
            503
        );
    }

    if (pasoElLimite("checkout", clientAddress, 20)) {
        return respuestaJson({ error: DEMASIADOS }, 429);
    }

    try {
        return respuestaJson(await crearPedido(request));
    } catch (error) {
        if (error instanceof ErrorDePedido) {
            return respuestaJson({ error: error.message }, error.status);
        }

        console.error("checkout:", error);
        return respuestaJson(
            { error: "No pudimos tomar el pedido. Probá de nuevo." },
            502
        );
    }
};

async function crearPedido(request: Request) {
    const db = supabaseServidor!;
    const body = await request.json().catch(() => null);

    const medio = getMedioDePago(body?.datos?.pago);
    if (!medio) throw new ErrorDePedido("Elegí un medio de pago.");
    if (medio.id === "mercadopago" && !mercadoPagoConfigurado) {
        throw new ErrorDePedido(
            "El pago con MercadoPago no está disponible. Elegí otro medio.",
            503
        );
    }

    const pedidos: ItemPedido[] = juntarRepetidos(
        (Array.isArray(body?.items) ? body.items : [])
            .filter(
                (item: any) =>
                    typeof item?.slug === "string" &&
                    (item.talle == null || typeof item.talle === "string") &&
                    Number.isInteger(item.cantidad) &&
                    item.cantidad >= 1 &&
                    item.cantidad <= 20
            )
            .slice(0, 50)
    );
    if (pedidos.length === 0) throw new ErrorDePedido("El carrito está vacío.");

    const cliente: Record<string, string> = {};
    for (const campo of CAMPOS_DATOS) {
        const valor = body?.datos?.[campo];
        cliente[campo] = typeof valor === "string" ? valor.slice(0, 200) : "";
    }

    // Solo lo que se paga en pesos necesita cotizacion: si dolarapi no
    // responde, los medios en dolares siguen andando.
    const cotizacion = medio.moneda === "ARS" ? await getCotizacion() : null;

    const errores = validarCheckout(
        { ...DATOS_INICIALES, ...cliente, pago: medio.id },
        cotizacion?.venta ?? null
    );
    const primerError = Object.values(errores)[0];
    if (primerError) {
        throw new ErrorDePedido(
            primerError as string,
            medio.moneda === "ARS" && !cotizacion ? 503 : 400
        );
    }

    const { count: recientes } = await db
        .from("pedido")
        .select("id", { count: "exact", head: true })
        .eq("cliente->>email", cliente.email)
        .gt("creado", new Date(Date.now() - 60 * 60 * 1000).toISOString());
    if ((recientes ?? 0) >= PEDIDOS_POR_HORA) {
        throw new ErrorDePedido(DEMASIADOS, 429);
    }

    const cupon = body?.cupon ? await buscarCupon(body.cupon) : null;
    if (body?.cupon && !cupon) {
        // 422: el checkout saca el codigo y muestra el total sin descuento.
        throw new ErrorDePedido(
            "El código de descuento ya no es válido. Revisá el total antes de confirmar.",
            422
        );
    }

    const items = aplicarCupon(await resolverItems(pedidos), cupon).map(
        ({ enOferta, ...item }) => item
    );
    const { totalAPagar, totalARS } = calcularTotales(
        items,
        medio.id,
        cotizacion?.venta ?? null
    );

    // Lo que vio el cliente no define el precio, pero si cambio (termino una
    // oferta, se edito un precio) tiene que enterarse antes de confirmar.
    if (Number.isFinite(body?.total) && body.total !== totalAPagar) {
        throw new ErrorDePedido(
            "Los precios cambiaron mientras comprabas. Revisá el nuevo total.",
            409
        );
    }

    // MercadoPago cobra la suma de sus items redondeados por unidad: el total
    // en pesos tiene que ser exactamente ese.
    const itemsMP =
        medio.id === "mercadopago"
            ? itemsDePreferencia(items, cotizacion!.venta)
            : null;

    const { data: pedido, error } = await db
        .from("pedido")
        .insert({
            medio_pago: medio.id,
            cliente,
            items,
            total_usd: totalAPagar,
            cotizacion: cotizacion?.venta ?? null,
            total_ars: itemsMP ? totalDePreferencia(itemsMP) : totalARS,
            cupon: cupon?.codigo ?? null,
        })
        .select("id, medio_pago, cliente, items, total_usd, total_ars, cupon")
        .single();
    if (error || !pedido) throw error ?? new Error("No se guardó el pedido");

    const { origin } = new URL(request.url);
    const avisoAlDueño = {
        para: EMAIL_DUEÑO,
        ...emailPedidoNuevo(pedido, origin),
        responderA: cliente.email,
    };

    if (itemsMP) {
        // Despues de crear la preferencia: si falla, el pedido se cancela y
        // no hay nada que avisar. Al cliente le llega mail recien con el pago.
        const url = await preferenciaDePago(
            request,
            pedido.id,
            itemsMP,
            cliente
        );
        await enviarEmails([avisoAlDueño]);
        return { url };
    }

    await enviarEmails([
        avisoAlDueño,
        {
            para: cliente.email,
            ...emailPedidoRecibido(pedido, origin),
            responderA: EMAIL_DUEÑO,
        },
    ]);

    if (medio.id in DATOS_DE_PAGO) return { url: `/pedido/${pedido.id}` };

    return { pedido: pedido.id };
}

/**
 * El mismo talle en dos renglones se suma en uno: el stock se controla por
 * renglon, y separados pasarian los dos.
 */
function juntarRepetidos(items: ItemPedido[]) {
    const porClave = new Map<string, ItemPedido>();

    for (const { slug, talle, cantidad } of items) {
        const clave = JSON.stringify([slug, talle]);
        const previo = porClave.get(clave)?.cantidad ?? 0;
        porClave.set(clave, { slug, talle, cantidad: previo + cantidad });
    }

    return [...porClave.values()];
}

/** Precio y stock de ahora, de la base: lo que diga el navegador no cuenta. */
async function resolverItems(pedidos: ItemPedido[]) {
    const productos = await getProductosAgrupados();
    const porSlug = new Map(productos.map((p: any) => [p.slug, p]));

    return pedidos.map(({ slug, talle, cantidad }) => {
        const producto: any = porSlug.get(slug);
        if (!producto) {
            throw new ErrorDePedido(
                "Un producto del carrito ya no está disponible.",
                409
            );
        }

        const stock = stockDelTalle(producto, talle);
        if (cantidad > stock) {
            const nombre = talle
                ? `${producto.name} (${formatearTalle(talle)})`
                : producto.name;
            throw new ErrorDePedido(
                stock > 0
                    ? `No hay stock suficiente de ${nombre}: ${stock === 1 ? "queda 1" : `quedan ${stock}`}.`
                    : `${nombre} ya no está disponible.`,
                409
            );
        }

        const price = precioDelTalle(producto, talle);
        if (!(price > 0)) {
            throw new ErrorDePedido(
                `${producto.name} no tiene precio cargado.`,
                409
            );
        }

        // El id es el de la fila de la base: con el se descuenta el stock al
        // pasar el pedido a pagado (marcar_pedido_pagado).
        return {
            id: producto.id as number,
            slug,
            name: producto.name as string,
            talle,
            cantidad,
            price,
            enOferta: Boolean(producto.oferta),
        };
    });
}

async function preferenciaDePago(
    request: Request,
    pedidoId: string,
    itemsMP: ReturnType<typeof itemsDePreferencia>,
    cliente: Record<string, string>
) {
    // MercadoPago no acepta back_urls ni webhooks en http (desarrollo local).
    const { origin } = new URL(request.url);
    const publico = origin.startsWith("https://");

    try {
        return await crearPreferencia({
            items: itemsMP,
            payer: { name: cliente.nombre, email: cliente.email },
            external_reference: pedidoId,
            statement_descriptor: "B&B KICKS",
            ...vigenciaDePreferencia(HORAS_LINK_MERCADOPAGO),
            back_urls: {
                success: `${origin}/pago/exito`,
                pending: `${origin}/pago/pendiente`,
                failure: `${origin}/pago/error`,
            },
            ...(publico && {
                auto_return: "approved",
                notification_url: `${origin}/api/mp-webhook`,
            }),
        });
    } catch (error) {
        // El cliente nunca llego a MercadoPago: no queda un pedido colgado.
        await supabaseServidor!
            .from("pedido")
            .update({ estado: "cancelado" })
            .eq("id", pedidoId);
        throw error;
    }
}
