// Ofertas (un porcentaje en el producto) y codigos de descuento (un porcentaje
// en el checkout). Los dos bajan el precio base: el de lista sale de ahi, asi
// que baja en la misma proporcion.

/** El precio con el descuento, en dolares enteros. */
export function aplicarDescuento(precio, porcentaje) {
    const base = Number(precio ?? 0);
    if (!porcentaje || base <= 0) return base;

    return Math.max(1, Math.round(base * (1 - porcentaje / 100)));
}

/**
 * El porcentaje de oferta que corre hoy, o 0.
 *
 * @param {{ oferta_porcentaje?: number | null, oferta_hasta?: string | null }} producto
 *   la fila de la base
 */
export function ofertaVigente(producto, ahora = new Date()) {
    const { oferta_porcentaje: porcentaje, oferta_hasta: hasta } = producto;
    if (!porcentaje || (hasta && new Date(hasta) < ahora)) return 0;

    return porcentaje;
}

/**
 * Los items con el codigo aplicado. No se suma a las ofertas: lo que ya esta
 * rebajado queda como estaba.
 *
 * @template {{ price: number, enOferta?: boolean }} T
 * @param {T[]} items
 * @param {{ porcentaje: number } | null} cupon
 * @returns {T[]}
 */
export function aplicarCupon(items, cupon) {
    if (!cupon) return items;

    return items.map((item) =>
        item.enOferta
            ? item
            : {
                  ...item,
                  price: aplicarDescuento(item.price, cupon.porcentaje),
              }
    );
}

/** "  verano-10 " -> "VERANO10", como se guardan en la base. */
export function normalizarCodigo(codigo) {
    return String(codigo ?? "")
        .normalize("NFD")
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, "")
        .slice(0, 20);
}

/** El dia elegido en un input de fecha vale hasta la medianoche argentina. */
export function finDelDia(fecha) {
    return fecha ? `${fecha}T23:59:59-03:00` : null;
}

/** Al reves: la fecha guardada, como la pide un input de fecha. */
export function diaDe(iso) {
    if (!iso) return "";

    return new Date(iso).toLocaleDateString("en-CA", {
        timeZone: "America/Argentina/Buenos_Aires",
    });
}
