import type { APIRoute } from "astro";
import { EMAIL_DUEÑO, enviarEmail } from "@/lib/email";
import { respuestaJson } from "@/lib/http";
import { pasoElLimite } from "@/lib/limite";
import {
    emailArrepentimiento,
    emailArrepentimientoRecibido,
} from "@/utils/emails.js";

const CAMPOS = ["nombre", "email", "telefono", "pedido"] as const;

/**
 * El boton de arrepentimiento: le avisa al dueño y le da al cliente el codigo
 * que exige la Disposicion 954/2025, en pantalla y por mail. No toca el pedido:
 * la devolucion la maneja el dueño. Si no se le pudo avisar, da error: un
 * codigo sin que nadie se entere no sirve.
 */
export const POST: APIRoute = async ({ request, clientAddress }) => {
    if (pasoElLimite("arrepentimiento", clientAddress, 5)) {
        return respuestaJson(
            { error: "Ya recibimos varios pedidos tuyos." },
            429
        );
    }

    const body = await request.json().catch(() => null);
    const datos = Object.fromEntries(
        CAMPOS.map((campo) => [
            campo,
            typeof body?.[campo] === "string"
                ? body[campo].trim().slice(0, 120)
                : "",
        ])
    ) as Record<(typeof CAMPOS)[number], string>;

    if (CAMPOS.some((campo) => !datos[campo])) {
        return respuestaJson({ error: "Completá todos los datos." }, 400);
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(datos.email)) {
        return respuestaJson({ error: "Revisá el email." }, 400);
    }

    const codigo = `A-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
    const avisado = await enviarEmail({
        para: EMAIL_DUEÑO,
        ...emailArrepentimiento(datos, codigo),
        responderA: datos.email,
    });
    if (!avisado) {
        return respuestaJson(
            { error: "No pudimos enviarlo. Escribinos por WhatsApp." },
            502
        );
    }

    await enviarEmail({
        para: datos.email,
        ...emailArrepentimientoRecibido(codigo),
        responderA: EMAIL_DUEÑO,
    });
    return respuestaJson({ codigo });
};
