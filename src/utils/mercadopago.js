// Armado de los items que se mandan a MercadoPago. MercadoPago cobra en pesos:
// la tienda tiene los precios en USD, asi que se convierten con la cotizacion.

import { formatearTalle } from "@/utils/talles.js";
import { precioDeLista } from "@/utils/precios.js";

/**
 * Un item por producto, con el precio de lista unitario ya en pesos. Se
 * redondea por unidad para que lo que se muestra en MercadoPago sea
 * exactamente lo que se cobra.
 *
 * @param {{ slug: string, name: string, talle: string | null, price: number, cantidad: number }[]} items
 * @param {number} cotizacion pesos por dolar
 */
export function itemsDePreferencia(items, cotizacion) {
    return items.map((item) => ({
        id: item.slug,
        title: item.talle
            ? `${item.name} (Talle ${formatearTalle(item.talle)})`
            : item.name,
        quantity: item.cantidad,
        unit_price: Math.round(precioDeLista(item.price) * cotizacion),
        currency_id: "ARS",
    }));
}

/**
 * Los campos para que el link de pago venza a las `horas`. MercadoPago pide
 * las fechas con el huso explicito ("-03:00"). Arranca un minuto antes por si
 * su reloj va atrasado respecto del nuestro.
 */
export function vigenciaDePreferencia(horas, ahora = Date.now()) {
    const fecha = (ms) =>
        new Date(ms - 3 * 60 * 60 * 1000).toISOString().replace("Z", "-03:00");

    return {
        expires: true,
        expiration_date_from: fecha(ahora - 60 * 1000),
        expiration_date_to: fecha(ahora + horas * 60 * 60 * 1000),
    };
}

/**
 * Que hacer con un pago que informa MercadoPago, segun como esta el pedido:
 *
 * - "confirmar": es el pago que esperabamos; el pedido pasa a pagado.
 * - "revisar": entro plata pero no cierra el pedido solo. Hay que avisarle al
 *   dueño, con el `motivo`.
 * - "ignorar": no entro plata, o es un aviso repetido de un pago ya tomado.
 *
 * @param {{ estado: string, total_ars: number | string, mp_payment_id: string | null }} pedido
 * @param {{ id: number | string, status: string, currency_id: string, transaction_amount: number }} pago
 * @returns {{ accion: "confirmar" | "revisar" | "ignorar", motivo?: "monto" | "cancelado" | "duplicado" }}
 */
export function evaluarPago(pedido, pago) {
    if (pago.status !== "approved") return { accion: "ignorar" };

    if (["pagado", "entregado"].includes(pedido.estado)) {
        return pedido.mp_payment_id === String(pago.id)
            ? { accion: "ignorar" }
            : { accion: "revisar", motivo: "duplicado" };
    }
    if (pedido.estado === "cancelado") {
        return { accion: "revisar", motivo: "cancelado" };
    }

    const montoCorrecto =
        pago.currency_id === "ARS" &&
        Number(pago.transaction_amount) >= Number(pedido.total_ars);

    return montoCorrecto
        ? { accion: "confirmar" }
        : { accion: "revisar", motivo: "monto" };
}

/** Lo que va a cobrar MercadoPago por esos items, en pesos. */
export function totalDePreferencia(itemsMP) {
    return itemsMP.reduce((acc, i) => acc + i.unit_price * i.quantity, 0);
}
