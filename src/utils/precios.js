import { RECARGO_LISTA } from "@/config.js";

/**
 * El sitio muestra el precio de lista (efectivo/transferencia + recargo) como
 * precio general, y el precio base como descuento por pago en efectivo.
 */
export function precioDeLista(precioBase) {
    return Math.round(Number(precioBase ?? 0) * RECARGO_LISTA);
}

/** "USD 1.250". En pesos el sitio usa "$", asi que en dolares va la sigla. */
export function formatearUsd(monto) {
    return `USD ${Number(monto ?? 0).toLocaleString("es-AR")}`;
}

/**
 * Precio por talle. La tienda cobra el precio de la fila producto_talle; el
 * precio_base del producto solo se usa como respaldo (productos sin talles
 * cargados, o talles viejos que quedaron sin precio propio).
 */

/**
 * El talle con el que abre la ficha. Solo viene elegido si hay uno solo: con
 * varios lo tiene que elegir el comprador, porque uno puesto por nosotros se
 * puede comprar sin darse cuenta.
 *
 * @param {{ nombre: string }[]} talles
 */
export function getTalleInicial(talles = []) {
    return talles.length === 1 ? talles[0].nombre : null;
}

/**
 * Cuanto queda de un talle. Uno que se borro del producto (o un carrito viejo
 * sin talle) no tiene stock propio: no se puede vender, aunque queden otros.
 */
export function stockDelTalle(producto, nombreTalle) {
    const talle = (producto?.specs?.talle ?? []).find(
        (t) => t.nombre === nombreTalle
    );
    return Number(talle?.stock ?? 0);
}

/**
 * Lo que paga el comprador por un talle concreto.
 *
 * @param {{ price?: number, precioBase?: number, specs?: object }} producto
 * @param {string | null} nombreTalle
 */
export function precioDelTalle(producto, nombreTalle) {
    // Ojo con ??: un price en 0 es un precio sin cargar, no un precio valido,
    // asi que tiene que caer igual al precio base.
    const respaldo =
        Number(producto?.price ?? 0) || Number(producto?.precioBase ?? 0);
    if (!nombreTalle) return respaldo;

    const talle = (producto?.specs?.talle ?? []).find(
        (t) => t && typeof t === "object" && t.nombre === nombreTalle
    );
    const precio = Number(talle?.precio ?? 0);

    return precio > 0 ? precio : respaldo;
}

/** El precio sin la oferta, para mostrarlo tachado. Null si no hay oferta. */
export function precioAntesDelTalle(producto, nombreTalle) {
    if (!producto?.oferta) return null;

    const talle = (producto.specs?.talle ?? []).find(
        (t) => t.nombre === nombreTalle
    );
    return Number(talle?.precioAntes ?? producto.precioAntes ?? 0) || null;
}

/**
 * Avisa al resto de la ficha que cambio el talle elegido. Guardamos ademas el
 * ultimo valor en window porque los islands montan en orden indeterminado y el
 * que muestra el precio puede llegar tarde al evento.
 *
 * @param {string} slug
 * @param {string | null} talle null si todavia no eligio
 */
export function publicarTalleSeleccionado(slug, talle) {
    if (typeof window === "undefined") return;

    const detail = { slug, talle };
    window.__talleSeleccionado = detail;
    window.dispatchEvent(new CustomEvent("talle-seleccionado", { detail }));
}
