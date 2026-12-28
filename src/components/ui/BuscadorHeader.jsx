import { useState, useRef, useEffect, useId } from "react";
import { cloudinaryUrl } from "@/utils/cloudinary.js";
import { buscarProductos } from "@/utils/busqueda.js";
import { getDatosBuscador } from "@/utils/buscador.js";
import { formatearUsd, precioDeLista } from "@/utils/precios.js";

const MAXIMO = 6;
// Lugares que se guardan para los encargos aunque el catalogo llene la lista.
const MINIMO_ENCARGOS = 2;

/** Primero lo que hay en stock y despues lo que se puede encargar. */
function getSugerencias({ catalogo, encargos }, busqueda) {
    if (!busqueda.trim()) return [];

    const enStock = buscarProductos(catalogo, busqueda);
    const paraEncargar = buscarProductos(encargos, busqueda);
    const lugares = Math.min(
        paraEncargar.length,
        Math.max(MINIMO_ENCARGOS, MAXIMO - enStock.length)
    );

    return [
        ...enStock.slice(0, MAXIMO - lugares),
        ...paraEncargar
            .slice(0, lugares)
            .map((producto) => ({ ...producto, esEncargo: true })),
    ];
}

export default function BuscadorHeader() {
    const inputId = useId();
    const [datos, setDatos] = useState({ catalogo: [], encargos: [] });
    const [busqueda, setBusqueda] = useState("");
    const [abierto, setAbierto] = useState(false);
    const ref = useRef(null);

    useEffect(() => {
        const params = new URLSearchParams(window.location.search);
        const q = params.get("q")?.trim() ?? "";
        if (q) setBusqueda(q);
    }, []);

    const sugerencias = getSugerencias(datos, busqueda);

    function cargarDatos() {
        getDatosBuscador().then(setDatos);
    }

    function handleInput(e) {
        cargarDatos();
        setBusqueda(e.target.value);
        setAbierto(true);
    }

    function buscar() {
        window.location.href = `/busqueda?q=${encodeURIComponent(busqueda.trim())}`;
    }

    function seleccionar(producto) {
        const base = producto.esEncargo ? "/encargos" : "/productos";
        window.location.href = `${base}/${producto.slug}`;
    }

    function limpiar() {
        setBusqueda("");
        setAbierto(false);
    }

    useEffect(() => {
        function onClickFuera(e) {
            if (ref.current && !ref.current.contains(e.target)) {
                setAbierto(false);
            }
        }
        document.addEventListener("mousedown", onClickFuera);
        return () => document.removeEventListener("mousedown", onClickFuera);
    }, []);

    return (
        <div ref={ref} className="relative w-full">
            <div className="flex items-center gap-2 border border-secondary/10 focus-within:border-primary transition-all duration-300 rounded-xl px-3 py-1.5 w-full">
                <svg
                    xmlns="http://www.w3.org/2000/svg"
                    className="w-4 h-4 text-secondary/40 hover:text-secondary transition-colors shrink-0 cursor-pointer"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2}
                    onClick={buscar}
                >
                    <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M21 21l-4.35-4.35M17 11A6 6 0 1 1 5 11a6 6 0 0 1 12 0z"
                    />
                </svg>
                <input
                    type="text"
                    placeholder="Buscar..."
                    id={inputId}
                    name="busqueda"
                    value={busqueda}
                    onInput={handleInput}
                    onFocus={() => {
                        cargarDatos();
                        if (busqueda) setAbierto(true);
                    }}
                    onKeyDown={(e) => e.key === "Enter" && buscar()}
                    className="bg-transparent text-secondary placeholder-secondary/40 text-sm focus:outline-none w-full"
                />
                {busqueda && (
                    <button
                        onClick={limpiar}
                        className="text-secondary/40 hover:text-secondary transition-all duration-300 shrink-0 cursor-pointer"
                    >
                        <svg
                            xmlns="http://www.w3.org/2000/svg"
                            className="w-3.5 h-3.5"
                            fill="none"
                            viewBox="0 0 24 24"
                            stroke="currentColor"
                            strokeWidth={2.5}
                        >
                            <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                d="M6 18L18 6M6 6l12 12"
                            />
                        </svg>
                    </button>
                )}
            </div>

            {abierto && sugerencias.length > 0 && (
                <ul className="absolute top-full mt-2 left-0 w-full bg-secondary rounded-xl shadow-2xl overflow-hidden z-50">
                    {sugerencias.map((p) => (
                        <li key={p.id}>
                            <button
                                onClick={() => seleccionar(p)}
                                className="flex items-center gap-3 w-full px-3 py-2.5 hover:bg-black/30 transition-all duration-300 cursor-pointer text-left"
                            >
                                {p.image && (
                                    <img
                                        src={cloudinaryUrl(p.image, {
                                            width: 80,
                                            height: 80,
                                        })}
                                        alt={p.name}
                                        className="w-10 h-10 rounded-lg object-cover shrink-0"
                                    />
                                )}
                                <div className="min-w-0">
                                    <p className="text-sm font-bold text-black truncate">
                                        {p.name}
                                    </p>
                                    <p className="truncate text-xs font-semibold text-black/50 uppercase">
                                        {[p.category, p.marca]
                                            .filter(Boolean)
                                            .join(" ")}
                                    </p>
                                </div>
                                <span className="ml-auto flex shrink-0 flex-col items-end">
                                    <span className="text-sm font-bold text-primary">
                                        {formatearUsd(precioDeLista(p.price))}
                                    </span>
                                    {p.esEncargo && (
                                        <span className="text-[10px] font-semibold uppercase text-black/50">
                                            Por encargo
                                        </span>
                                    )}
                                </span>
                            </button>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}
