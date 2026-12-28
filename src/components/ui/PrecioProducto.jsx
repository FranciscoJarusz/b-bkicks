import { useState, useEffect } from "react";
import { normalizarTalles, ordenarTalles } from "@/utils/talles.js";
import {
    formatearUsd,
    getTalleInicial,
    precioAntesDelTalle,
    precioDeLista,
    precioDelTalle,
} from "@/utils/precios.js";

/**
 * El precio de la ficha. Vive aparte del selector de talles (que esta en
 * AgregarAlCarrito / EncargarPorWhatsApp) porque en el layout va mucho mas
 * arriba, asi que se entera del talle elegido por un evento de window.
 */
export default function PrecioProducto({ producto }) {
    const talles = ordenarTalles(normalizarTalles(producto.specs?.talle ?? []));
    const [talle, setTalle] = useState(() => getTalleInicial(talles));
    const precio = precioDelTalle(producto, talle);
    const antes = precioAntesDelTalle(producto, talle);
    // Sin talle elegido mostramos el mas barato: si no valen todos lo mismo, lo
    // aclaramos igual que en las cards.
    const desde =
        !talle && Number(producto.priceMax ?? 0) > Number(precio ?? 0);

    useEffect(() => {
        // El otro island puede haber elegido el talle antes de que montemos,
        // asi que ademas de escuchar el evento leemos el ultimo valor.
        const actual = window.__talleSeleccionado;
        if (actual?.slug === producto.slug) setTalle(actual.talle);

        function sincronizar(event) {
            if (event.detail?.slug !== producto.slug) return;
            setTalle(event.detail.talle);
        }

        window.addEventListener("talle-seleccionado", sincronizar);
        return () =>
            window.removeEventListener("talle-seleccionado", sincronizar);
    }, [producto.slug]);

    return (
        <div className="flex flex-col gap-1">
            <span className="text-2xl font-bold text-primary">
                {desde && (
                    <span className="text-base font-semibold">Desde </span>
                )}
                {formatearUsd(precioDeLista(precio))}
                {antes && (
                    <>
                        <s className="ml-3 text-base font-semibold text-black/45">
                            <span className="sr-only">Antes </span>
                            {formatearUsd(precioDeLista(antes))}
                        </s>
                        <span className="ml-3 inline-block -translate-y-0.5 bg-primary px-2 py-0.5 text-sm font-bold text-secondary">
                            -{producto.oferta}%
                        </span>
                    </>
                )}
            </span>
            <span className="text-sm text-black/60">
                (<span className="font-bold">{formatearUsd(precio)}</span> en
                efectivo o transferencia)
            </span>
        </div>
    );
}
