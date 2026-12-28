import { useState, useEffect, useRef } from "react";
import { agregarAlCarrito, getCarrito } from "@/utils/carrito.js";
import { normalizarTalles, ordenarTalles } from "@/utils/talles.js";
import {
    getTalleInicial,
    precioDeLista,
    precioDelTalle,
    publicarTalleSeleccionado,
    stockDelTalle as getStockDelTalle,
} from "@/utils/precios.js";
import { productosDelEvento } from "@/utils/meta.js";
import SelectorTalle from "@/components/ui/SelectorTalle.jsx";

export default function AgregarAlCarrito({ producto }) {
    const talles = ordenarTalles(normalizarTalles(producto.specs?.talle ?? []));
    const [talleSeleccionado, setTalleSeleccionado] = useState(() =>
        getTalleInicial(talles)
    );
    // Quiso agregar sin elegir talle: se lo marcamos arriba de los talles.
    const [faltaTalle, setFaltaTalle] = useState(false);
    const [cantidad, setCantidad] = useState(1);
    const [cantidadEnCarrito, setCantidadEnCarrito] = useState(0);
    const [agregado, setAgregado] = useState(false);
    // Lo mismo que `agregado`, pero al instante: el estado recien cambia en el
    // proximo render y un doble click alcanzaria a agregar dos veces.
    const bloqueado = useRef(false);

    const stockDelTalle = getStockDelTalle(producto, talleSeleccionado);
    const precio = precioDelTalle(producto, talleSeleccionado);

    // El precio de la ficha lo muestra otro island, que se entera por aca.
    useEffect(() => {
        publicarTalleSeleccionado(
            producto.slug,
            precio,
            Boolean(talleSeleccionado)
        );
    }, [producto.slug, precio, talleSeleccionado]);

    useEffect(() => {
        function sincronizar() {
            const carrito = getCarrito();
            const item = carrito.find(
                (i) => i.slug === producto.slug && i.talle === talleSeleccionado
            );
            setCantidadEnCarrito(item?.cantidad ?? 0);
        }
        sincronizar();
        window.addEventListener("carrito-actualizado", sincronizar);
        return () =>
            window.removeEventListener("carrito-actualizado", sincronizar);
    }, [talleSeleccionado]);

    useEffect(() => {
        setCantidad(1);
        setAgregado(false);
        setFaltaTalle(false);
    }, [talleSeleccionado]);

    // El "¡Agregado!" se ve un rato y vuelve el boton normal.
    useEffect(() => {
        if (!agregado) {
            bloqueado.current = false;
            return;
        }

        const espera = setTimeout(() => setAgregado(false), 2000);
        return () => clearTimeout(espera);
    }, [agregado]);

    const disponible = stockDelTalle - cantidadEnCarrito;
    const agotado = talles.every((t) => !(t.stock > 0));
    // Con stock en otros talles, lo que falta es que elija uno.
    const pideTalle = !talleSeleccionado && !agotado;
    const sinStock = disponible <= 0;
    const deshabilitado = sinStock && !pideTalle;

    function sumar() {
        setCantidad((c) => Math.min(c + 1, disponible));
    }

    function restar() {
        setCantidad((c) => Math.max(c - 1, 1));
    }

    function handleAgregar() {
        if (pideTalle) {
            setFaltaTalle(true);
            return;
        }
        if (sinStock || bloqueado.current || !talleSeleccionado) return;
        bloqueado.current = true;

        agregarAlCarrito(
            {
                slug: producto.slug,
                name: producto.name,
                marca: producto.marca,
                category: producto.category,
                image: producto.images?.[0] ?? producto.image ?? null,
                price: precio,
                enOferta: Boolean(producto.oferta),
                talle: talleSeleccionado,
                stock: stockDelTalle,
            },
            cantidad
        );

        if (typeof window.fbq === "function") {
            window.fbq("track", "AddToCart", {
                content_name: producto.name,
                content_category: producto.category,
                ...productosDelEvento([{ slug: producto.slug, cantidad }]),
                value: precioDeLista(precio) * cantidad,
                currency: "USD",
            });
        }

        // Queda menos disponible: la cantidad elegida podria pasarse.
        setCantidad(1);
        setAgregado(true);
    }

    function textoDelBoton() {
        // Va primero: al agregar la ultima unidad ya no queda disponible, pero
        // lo que hay que decir es que se agrego.
        if (agregado) return "¡Agregado!";
        if (agotado) return "Sin stock";
        if (pideTalle) return "Elegí un talle";
        if (!sinStock) return "Agregar al carrito";
        return stockDelTalle > 0
            ? "Ya está en tu carrito"
            : "Sin stock para este talle";
    }

    if (talles.length === 0) {
        return (
            <p className="text-sm font-semibold text-black/70 uppercase">
                Sin stock
            </p>
        );
    }

    return (
        <>
            <SelectorTalle
                talles={talles}
                elegido={talleSeleccionado}
                onElegir={setTalleSeleccionado}
                falta={faltaTalle}
            />

            <>
                <p className="text-xs font-semibold text-primary uppercase min-h-4">
                    {!sinStock && cantidad >= disponible
                        ? disponible === 1
                            ? "¡Es el último!"
                            : "¡Son los últimos!"
                        : ""}
                </p>

                <div className="flex items-center gap-3">
                    <div className="flex items-center gap-2 border border-black/30 rounded-xl px-3 py-2">
                        <button
                            onClick={restar}
                            disabled={sinStock || cantidad <= 1}
                            className={`w-6 h-6 flex items-center justify-center text-lg cursor-pointer leading-none text-black transition-colors disabled:opacity-30 disabled:cursor-not-allowed ${!sinStock && cantidad > 1 ? "hover:text-primary" : ""}`}
                            aria-label="Restar uno"
                        >
                            <svg
                                xmlns="http://www.w3.org/2000/svg"
                                className="w-3 h-3"
                                fill="none"
                                viewBox="0 0 24 24"
                                stroke="currentColor"
                                strokeWidth={2.5}
                            >
                                <path
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    d="M20 12H4"
                                />
                            </svg>
                        </button>

                        <span className="text-sm font-semibold w-5 text-center">
                            {cantidad}
                        </span>

                        <button
                            onClick={sumar}
                            disabled={sinStock || cantidad >= disponible}
                            className={`w-6 h-6 flex items-center justify-center text-lg cursor-pointer leading-none text-black transition-colors disabled:opacity-30 disabled:cursor-not-allowed ${!sinStock && cantidad < disponible ? "hover:text-primary" : ""}`}
                            aria-label="Sumar uno"
                        >
                            <svg
                                xmlns="http://www.w3.org/2000/svg"
                                className="w-3 h-3"
                                fill="none"
                                viewBox="0 0 24 24"
                                stroke="currentColor"
                                strokeWidth={2.5}
                            >
                                <path
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    d="M12 4v16m8-8H4"
                                />
                            </svg>
                        </button>
                    </div>

                    <button
                        onClick={handleAgregar}
                        disabled={deshabilitado}
                        className={`flex-1 max-w-sm font-semibold py-2.5 px-4 rounded-xl transition-colors text-sm ${deshabilitado && !agregado ? "bg-black/10 text-black/50 cursor-not-allowed" : "bg-primary hover:bg-primary-accent text-secondary cursor-pointer"}`}
                    >
                        {textoDelBoton()}
                    </button>
                </div>
            </>

            <div
                style={{
                    position: "fixed",
                    bottom: "1.5rem",
                    left: "1rem",
                    right: "1rem",
                    display: "flex",
                    justifyContent: "center",
                    transform: agregado ? "translateY(0)" : "translateY(120%)",
                    opacity: agregado ? 1 : 0,
                    transition:
                        "transform 0.35s cubic-bezier(0.34,1.56,0.64,1), opacity 0.3s ease",
                    zIndex: 9999,
                    pointerEvents: "none",
                }}
            >
                <div
                    style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "0.6rem",
                        background: "var(--color-black)",
                        color: "var(--color-secondary)",
                        borderRadius: "1rem",
                        padding: "0.75rem 1.25rem",
                        boxShadow: "0 8px 32px rgba(0,0,0,0.18)",
                        fontSize: "0.9rem",
                        fontWeight: 600,
                        maxWidth: "100%",
                        wordBreak: "break-word",
                    }}
                >
                    <svg
                        xmlns="http://www.w3.org/2000/svg"
                        width="18"
                        height="18"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="#4ade80"
                        strokeWidth={2.5}
                        style={{ flexShrink: 0 }}
                    >
                        <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            d="M5 13l4 4L19 7"
                        />
                    </svg>
                    <span>{producto.name} agregado al carrito</span>
                </div>
            </div>
        </>
    );
}
