import type { APIRoute } from "astro";
import { respuestaJson } from "@/lib/http";
import { pasoElLimite } from "@/lib/limite";
import { supabaseServidor } from "@/lib/supabase-servidor";
import { precioDeLista, precioDelTalle } from "@/utils/precios.js";
import { getEncargos } from "@/utils/productos.js";

/**
 * Anota que alguien pidio un encargo, justo antes de seguir por WhatsApp.
 * Devuelve el id: su numero corto va en el mensaje y asi se encuentra en el
 * admin. No guarda ningun dato del cliente. Si falla, el encargo sigue igual
 * por WhatsApp.
 */
export const POST: APIRoute = async ({ request, clientAddress }) => {
    const db = supabaseServidor;
    if (!db) return respuestaJson({ error: "No disponible." }, 503);
    if (pasoElLimite("encargo", clientAddress, 10)) {
        return respuestaJson({ error: "Demasiados pedidos." }, 429);
    }

    const body = await request.json().catch(() => null);
    const { slug, talle = null, cantidad } = body ?? {};
    const producto = (await getEncargos()).find((p) => p.slug === slug);
    if (
        !producto ||
        !Number.isInteger(cantidad) ||
        cantidad < 1 ||
        cantidad > 20
    ) {
        return respuestaJson({ error: "Encargo inválido." }, 400);
    }

    const talles = producto.specs.talle as { nombre: string }[];
    if (
        talles.length > 0
            ? !talles.some((t) => t.nombre === talle)
            : talle !== null
    ) {
        return respuestaJson({ error: "Elegí un talle." }, 400);
    }

    const { data, error } = await db
        .from("encargo")
        .insert({
            id_producto: producto.id,
            nombre: producto.name,
            talle,
            cantidad,
            precio_usd: precioDeLista(precioDelTalle(producto, talle)),
        })
        .select("id")
        .single();
    if (error) {
        console.error("encargo:", error);
        return respuestaJson({ error: "No pudimos anotarlo." }, 502);
    }

    return respuestaJson({ encargo: data.id });
};
