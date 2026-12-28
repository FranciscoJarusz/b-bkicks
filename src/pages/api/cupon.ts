import type { APIRoute } from "astro";
import { buscarCupon } from "@/lib/cupones";
import { respuestaJson } from "@/lib/http";
import { pasoElLimite } from "@/lib/limite";

/** Dice si un codigo de descuento sirve y cuanto descuenta. */
export const POST: APIRoute = async ({ request, clientAddress }) => {
    // Que no se puedan adivinar probando miles.
    if (pasoElLimite("cupon", clientAddress, 20)) {
        return respuestaJson(
            { error: "Probaste muchos códigos. Esperá unos minutos." },
            429
        );
    }

    const body = await request.json().catch(() => null);

    try {
        const cupon = await buscarCupon(body?.codigo);
        if (cupon) return respuestaJson(cupon);

        return respuestaJson(
            { error: "Ese código no existe o ya venció." },
            404
        );
    } catch (error) {
        console.error("cupon:", error);
        return respuestaJson(
            { error: "No pudimos revisar el código. Probá de nuevo." },
            502
        );
    }
};
