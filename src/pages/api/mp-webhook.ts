import type { APIRoute } from "astro";
import { obtenerPago } from "@/lib/mercadopago";
import { supabaseServidor } from "@/lib/supabase-servidor";
import { EMAIL_DUEÑO, enviarEmails } from "@/lib/email";
import {
    emailPagoConfirmado,
    emailPagoParaRevisar,
    emailPedidoPagado,
} from "@/utils/emails.js";
import { evaluarPago } from "@/utils/mercadopago.js";

const ID_NUMERICO = /^\d+$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const ok = () => new Response(null, { status: 200 });

/**
 * Avisos de MercadoPago. No confiamos en lo que trae el aviso: solo sacamos el
 * id del pago y le preguntamos a MercadoPago, con nuestro token, el estado y
 * el monto reales. Un aviso falso nunca marca un pedido como pagado.
 *
 * Responde 200 a lo que no nos sirve (para que MercadoPago no reintente) y 500
 * ante fallas pasajeras (para que reintente).
 */
export const POST: APIRoute = async ({ request, url }) => {
    const db = supabaseServidor;
    if (!db) return new Response(null, { status: 503 });

    const body = await request.json().catch(() => null);
    const tipo =
        body?.type ??
        url.searchParams.get("type") ??
        url.searchParams.get("topic");
    const id = String(
        body?.data?.id ??
            url.searchParams.get("data.id") ??
            url.searchParams.get("id") ??
            ""
    );
    if (tipo !== "payment" || !ID_NUMERICO.test(id)) return ok();

    try {
        const pago = await obtenerPago(id);
        const referencia = pago?.external_reference;
        if (!pago || !UUID.test(referencia ?? "")) return ok();

        const { data: pedido } = await db
            .from("pedido")
            .select(
                "id, estado, medio_pago, cliente, items, total_usd, total_ars, mp_payment_id, mp_estado"
            )
            .eq("id", referencia)
            .maybeSingle();
        if (!pedido) return ok();

        const { accion, motivo } = evaluarPago(pedido, pago);

        // Un pedido puede tener varios intentos de pago. El aprobado no se
        // pisa con otro (un rechazo que llega tarde, un pago duplicado): es el
        // que hay que buscar en MercadoPago. Sus propios cambios, como una
        // devolucion, si se anotan.
        const guardaOtroAprobado =
            pedido.mp_estado === "approved" &&
            pedido.mp_payment_id !== String(pago.id);
        if (accion === "confirmar" || !guardaOtroAprobado) {
            const { error } = await db
                .from("pedido")
                .update({
                    mp_payment_id: String(pago.id),
                    mp_estado: pago.status,
                })
                .eq("id", referencia);
            if (error) throw error;
        }

        if (accion === "revisar") {
            await enviarEmails([
                {
                    para: EMAIL_DUEÑO,
                    ...emailPagoParaRevisar(pedido, pago, motivo, url.origin),
                    responderA: pedido.cliente.email,
                    clave: `revisar-${pago.id}`,
                },
            ]);
            return ok();
        }
        if (accion !== "confirmar") return ok();

        // Marca pagado y descuenta stock en una sola transaccion, y solo desde
        // "pendiente": si MercadoPago repite el aviso (lo hace), el segundo no
        // devuelve nada, no descuenta de nuevo y no se avisa dos veces.
        const { data: pagados, error: errorPagado } = await db.rpc(
            "marcar_pedido_pagado",
            { p_id: referencia }
        );
        if (errorPagado) throw errorPagado;

        // El pedido cambio desde que lo leimos (otro aviso a la vez, o lo
        // descartaron justo): que MercadoPago reintente y se evalua de nuevo.
        const pagado = pagados?.[0];
        if (!pagado) return new Response(null, { status: 500 });

        await enviarEmails([
            {
                para: EMAIL_DUEÑO,
                ...emailPedidoPagado(pagado, url.origin),
                responderA: pagado.cliente.email,
                clave: `pagado-dueño-${pagado.id}`,
            },
            {
                para: pagado.cliente.email,
                ...emailPagoConfirmado(pagado, url.origin),
                responderA: EMAIL_DUEÑO,
                clave: `pagado-cliente-${pagado.id}`,
            },
        ]);

        return ok();
    } catch (error) {
        console.error("mp-webhook:", error);
        return new Response(null, { status: 500 });
    }
};
