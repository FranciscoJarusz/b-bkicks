// Seguir por WhatsApp despues de avisarle al servidor. window.open despues de
// un await lo bloquean los navegadores: la pestaña se abre vacia en el click y
// se la manda a WhatsApp cuando hay respuesta.

/** Llamar en el click, antes de cualquier await. Null si la bloquearon. */
export function abrirPestaña() {
    // Sin "noopener": con esa opcion devuelve siempre null y no podriamos
    // saber si se abrio. El opener lo cortamos a mano.
    const pestaña = window.open("", "_blank");
    if (pestaña) {
        pestaña.opener = null;
        pestaña.document.title = "Abriendo WhatsApp…";
        pestaña.document.body.textContent = "Abriendo WhatsApp…";
    }
    return pestaña;
}

/**
 * Lleva a WhatsApp en la pestaña abierta. Los navegadores internos de Instagram
 * y Facebook a veces la bloquean: ahi va en esta misma.
 *
 * @returns {boolean} si esta pagina sigue abierta
 */
export function irAWhatsApp(pestaña, url) {
    if (!pestaña || pestaña.closed) {
        window.location.href = url;
        return false;
    }

    pestaña.location.href = url;
    return true;
}

/** La respuesta, o un error si tarda mas de `ms`. */
export function conLimite(promesa, ms) {
    return Promise.race([
        promesa,
        new Promise((_, rechazar) =>
            setTimeout(() => rechazar(new Error("Tardó demasiado")), ms)
        ),
    ]);
}
