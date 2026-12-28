import type { APIRoute } from "astro";
import { DATOS_DE_PAGO, HORAS_RESERVA } from "@/config.js";
import { EMAIL_DUEÑO, enviarEmail } from "@/lib/email";
import { respuestaJson } from "@/lib/http";
import { supabaseServidor } from "@/lib/supabase-servidor";
import { emailRecordatorio } from "@/utils/emails.js";

const SECRETO = import.meta.env.CRON_SECRET;

// Al que recien hizo el pedido no hace falta recordarle nada.
const HORAS_MINIMAS = 2;

/**
 * Le recuerda por mail al que eligio transferencia o cripto y todavia no subio
 * el comprobante, una sola vez y antes de que venza el pedido. Lo llama Vercel
 * dos veces por dia (vercel.json) con CRON_SECRET; sin esa variable no anda.
 */
export const GET: APIRoute = async ({ request, url, site }) => {
    if (
        !SECRETO ||
        request.headers.get("authorization") !== `Bearer ${SECRETO}`
    ) {
        return respuestaJson({ error: "No autorizado." }, 401);
    }

    const db = supabaseServidor;
    if (!db) return respuestaJson({ error: "No disponible." }, 503);

    const hace = (horas: number) =>
        new Date(Date.now() - horas * 60 * 60 * 1000).toISOString();

    // Se marcan antes de mandar: si el cron se llama dos veces a la vez, cada
    // pedido lo toma uno solo y nadie recibe el mail repetido.
    const { data: pedidos, error } = await db
        .from("pedido")
        .update({ recordatorio: new Date().toISOString() })
        .eq("estado", "pendiente")
        .in("medio_pago", Object.keys(DATOS_DE_PAGO))
        .is("comprobante_path", null)
        .is("recordatorio", null)
        .gt("creado", hace(HORAS_RESERVA))
        .lt("creado", hace(HORAS_MINIMAS))
        .select(
            "id, creado, medio_pago, cliente, items, total_usd, total_ars, cupon"
        );
    if (error) {
        console.error("recordatorios:", error);
        return respuestaJson({ error: "No pudimos leer los pedidos." }, 502);
    }

    // Vercel llama al dominio *.vercel.app: los links van al publicado.
    const { origin } = site ?? url;
    let enviados = 0;
    for (const pedido of pedidos ?? []) {
        const ok = await enviarEmail({
            para: pedido.cliente.email,
            ...emailRecordatorio(pedido, origin),
            responderA: EMAIL_DUEÑO,
            clave: `recordatorio-${pedido.id}`,
        });
        if (ok) enviados++;
    }

    return respuestaJson({ enviados, pedidos: pedidos?.length ?? 0 });
};
