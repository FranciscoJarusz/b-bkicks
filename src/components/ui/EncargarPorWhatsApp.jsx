import { useState, useEffect } from "react";
import {
    formatearTalle,
    normalizarTalles,
    ordenarTalles,
} from "@/utils/talles.js";
import {
    getTalleInicial,
    precioDeLista,
    precioDelTalle,
    publicarTalleSeleccionado,
} from "@/utils/precios.js";
import { productosDelEvento } from "@/utils/meta.js";
import { numeroDePedido } from "@/utils/pedido.js";
import { abrirPestaña, conLimite, irAWhatsApp } from "@/utils/whatsapp.js";
import { urlWhatsApp } from "@/config.js";
import SelectorTalle from "@/components/ui/SelectorTalle.jsx";

// Anotarlo es un extra: si el servidor tarda, se sigue por WhatsApp sin numero.
const ESPERA_ENCARGO = 5 * 1000;

export default function EncargarPorWhatsApp({ producto }) {
    const talles = ordenarTalles(normalizarTalles(producto.specs?.talle));
    const [talleSeleccionado, setTalleSeleccionado] = useState(() =>
        getTalleInicial(talles)
    );
    // Quiso encargar sin elegir talle: se lo marcamos arriba de los talles.
    const [faltaTalle, setFaltaTalle] = useState(false);
    const [cantidad, setCantidad] = useState(1);
    const [enviando, setEnviando] = useState(false);
    const pideTalle = talles.length > 0 && !talleSeleccionado;
    const precio = precioDelTalle(producto, talleSeleccionado);

    // El precio de la ficha lo muestra otro island, que se entera por aca.
    useEffect(() => {
        publicarTalleSeleccionado(producto.slug, talleSeleccionado);
    }, [producto.slug, talleSeleccionado]);

    async function anotarEncargo() {
        try {
            const res = await conLimite(
                fetch("/api/encargo", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        slug: producto.slug,
                        talle: talleSeleccionado,
                        cantidad,
                    }),
                    keepalive: true,
                }),
                ESPERA_ENCARGO
            );
            return (await res.json()).encargo ?? null;
        } catch {
            return null;
        }
    }

    async function enviarEncargo() {
        if (enviando) return;
        if (pideTalle) {
            setFaltaTalle(true);
            return;
        }

        const pestaña = abrirPestaña();
        setEnviando(true);
        const id = await anotarEncargo();
        setEnviando(false);

        const mensaje =
            (id
                ? `*Encargo #${numeroDePedido({ id })} de la tienda online:*\n\n`
                : `*Nuevo encargo a través de la tienda online:*\n\n`) +
            `¡Hola B&B KICKS! Quiero encargar este producto:\n\n` +
            `- *${producto.name}*${producto.marca ? ` (${producto.marca})` : ""}` +
            `${talleSeleccionado ? ` (Talle: *${formatearTalle(talleSeleccionado)}*)` : ""} *x${cantidad}*`;

        if (typeof window.fbq === "function") {
            window.fbq("track", "Lead", {
                content_name: producto.name,
                content_category: producto.category,
                ...productosDelEvento([{ slug: producto.slug, cantidad }]),
                value: precioDeLista(precio) * cantidad,
                currency: "USD",
            });
        }

        irAWhatsApp(pestaña, urlWhatsApp(mensaje));
    }

    return (
        <>
            {talles.length > 0 && (
                <SelectorTalle
                    talles={talles}
                    elegido={talleSeleccionado}
                    onElegir={(nombre) => {
                        setTalleSeleccionado(nombre);
                        setFaltaTalle(false);
                    }}
                    falta={faltaTalle}
                    sinControlDeStock
                />
            )}

            <div className="flex items-center gap-3">
                <div className="flex items-center gap-2 border border-black/30 rounded-xl px-3 py-2">
                    <button
                        onClick={() => setCantidad((c) => Math.max(c - 1, 1))}
                        disabled={cantidad <= 1}
                        className="w-6 h-6 flex items-center justify-center text-lg cursor-pointer leading-none text-black transition-colors hover:text-primary disabled:opacity-30 disabled:cursor-not-allowed"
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
                        onClick={() => setCantidad((c) => Math.min(c + 1, 20))}
                        className="w-6 h-6 flex items-center justify-center text-lg cursor-pointer leading-none text-black transition-colors hover:text-primary"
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
                    onClick={enviarEncargo}
                    disabled={enviando}
                    className="flex flex-1 max-w-sm justify-center items-center gap-3 bg-primary hover:bg-primary-accent text-secondary font-semibold py-2.5 px-4 rounded-xl transition-colors text-sm cursor-pointer"
                >
                    <svg
                        className="w-5 h-5"
                        viewBox="0 0 24 24"
                        fill="none"
                        xmlns="http://www.w3.org/2000/svg"
                    >
                        <path
                            fillRule="evenodd"
                            clipRule="evenodd"
                            d="M3.50002 12C3.50002 7.30558 7.3056 3.5 12 3.5C16.6944 3.5 20.5 7.30558 20.5 12C20.5 16.6944 16.6944 20.5 12 20.5C10.3278 20.5 8.77127 20.0182 7.45798 19.1861C7.21357 19.0313 6.91408 18.9899 6.63684 19.0726L3.75769 19.9319L4.84173 17.3953C4.96986 17.0955 4.94379 16.7521 4.77187 16.4751C3.9657 15.176 3.50002 13.6439 3.50002 12ZM12 1.5C6.20103 1.5 1.50002 6.20101 1.50002 12C1.50002 13.8381 1.97316 15.5683 2.80465 17.0727L1.08047 21.107C0.928048 21.4637 0.99561 21.8763 1.25382 22.1657C1.51203 22.4552 1.91432 22.5692 2.28599 22.4582L6.78541 21.1155C8.32245 21.9965 10.1037 22.5 12 22.5C17.799 22.5 22.5 17.799 22.5 12C22.5 6.20101 17.799 1.5 12 1.5ZM14.2925 14.1824L12.9783 15.1081C12.3628 14.7575 11.6823 14.2681 10.9997 13.5855C10.2901 12.8759 9.76402 12.1433 9.37612 11.4713L10.2113 10.7624C10.5697 10.4582 10.6678 9.94533 10.447 9.53028L9.38284 7.53028C9.23954 7.26097 8.98116 7.0718 8.68115 7.01654C8.38113 6.96129 8.07231 7.046 7.84247 7.24659L7.52696 7.52195C6.76823 8.18414 6.3195 9.2723 6.69141 10.3741C7.07698 11.5163 7.89983 13.314 9.58552 14.9997C11.3991 16.8133 13.2413 17.5275 14.3186 17.8049C15.1866 18.0283 16.008 17.7288 16.5868 17.2572L17.1783 16.7752C17.4313 16.5691 17.5678 16.2524 17.544 15.9269C17.5201 15.6014 17.3389 15.308 17.0585 15.1409L15.3802 14.1409C15.0412 13.939 14.6152 13.9552 14.2925 14.1824Z"
                            fill="currentColor"
                        />
                    </svg>
                    {enviando
                        ? "Abriendo WhatsApp..."
                        : pideTalle
                          ? "Elegí un talle"
                          : "Realizar el encargo"}
                </button>
            </div>
        </>
    );
}
