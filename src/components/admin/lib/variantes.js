// Que se guarda al editar el talle de un producto.

/**
 * Los campos que se tocaron. El stock tambien lo cambian las ventas mientras el
 * panel esta abierto: si solo se edito el precio, no hay que mandarlo.
 *
 * @param {{ stock: number | string, precio: number | string,
 *   _original?: { stock: number | null, precio: number | null } }} variante
 *   `_original` es lo que habia en la base; lo agrega la primera edicion.
 * @returns {{ cambios?: { stock?: number, precio?: number }, error?: string }}
 */
export function cambiosDeVariante(variante) {
    const original = variante._original;
    const cambios = {};

    for (const campo of original ? ["stock", "precio"] : []) {
        const valor = variante[campo];
        if (String(valor ?? "") === String(original[campo] ?? "")) continue;

        const numero = Number(valor);
        if (
            String(valor).trim() === "" ||
            !(numero >= 0) ||
            (campo === "stock" && !Number.isInteger(numero))
        ) {
            return { error: `Escribí un ${campo} válido.` };
        }
        if (original[campo] == null || numero !== Number(original[campo])) {
            cambios[campo] = numero;
        }
    }

    return { cambios };
}
