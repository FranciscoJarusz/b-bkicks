import { useState } from "react";
import { urlWhatsApp } from "@/config.js";

const INPUT =
    "h-12 w-full rounded-xl bg-secondary px-4 text-base text-black ring ring-black/20 outline-none transition-all duration-300 placeholder:text-black/40 focus:ring-2 focus:ring-primary";

const CAMPOS = [
    { id: "nombre", label: "Nombre y apellido", autoComplete: "name" },
    { id: "email", label: "Email", type: "email", autoComplete: "email" },
    { id: "telefono", label: "Teléfono", type: "tel", autoComplete: "tel" },
    {
        id: "pedido",
        label: "Número de pedido o producto que compraste",
        placeholder: "Ej: #3F2A9C1E",
    },
];

/**
 * El boton de arrepentimiento (Disposicion 954/2025). No se pide registro ni
 * nada que no haga falta para encontrar la compra.
 */
export default function FormularioArrepentimiento() {
    const [codigo, setCodigo] = useState("");
    const [error, setError] = useState("");
    const [enviando, setEnviando] = useState(false);

    async function enviar(event) {
        event.preventDefault();
        if (enviando) return;

        const datos = Object.fromEntries(new FormData(event.currentTarget));
        setEnviando(true);
        setError("");
        try {
            const res = await fetch("/api/arrepentimiento", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(datos),
            });
            const respuesta = await res.json();
            if (!res.ok) throw new Error(respuesta.error);
            setCodigo(respuesta.codigo);
        } catch (e) {
            // Sin conexion el navegador tira un TypeError en ingles.
            setError(
                (!(e instanceof TypeError) && e.message) ||
                    "No pudimos enviarlo. Probá de nuevo o escribinos por WhatsApp."
            );
        } finally {
            setEnviando(false);
        }
    }

    if (codigo) {
        return (
            <div
                role="status"
                className="mt-8 rounded-2xl bg-black/5 p-6 text-black"
            >
                <p className="font-semibold">Recibimos tu pedido.</p>
                <p className="mt-2">
                    Tu código es <strong>{codigo}</strong>. Guardalo: también te
                    lo mandamos por email. Te vamos a escribir para coordinar la
                    devolución.
                </p>
            </div>
        );
    }

    return (
        <form onSubmit={enviar} className="mt-8 flex flex-col gap-5">
            {CAMPOS.map(({ id, label, ...props }) => (
                <label
                    key={id}
                    className="flex flex-col gap-2 text-sm font-semibold text-black"
                >
                    {label}
                    <input
                        name={id}
                        required
                        maxLength={120}
                        className={INPUT}
                        {...props}
                    />
                </label>
            ))}

            {error && (
                <p role="alert" className="text-sm font-medium text-primary">
                    {error}{" "}
                    <a
                        href={urlWhatsApp(
                            "¡Hola B&B KICKS! Quiero arrepentirme de una compra."
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                    >
                        Abrir WhatsApp
                    </a>
                </p>
            )}

            <button
                type="submit"
                disabled={enviando}
                className="min-h-13 cursor-pointer rounded-full bg-primary px-7 text-base font-semibold text-secondary transition-all duration-300 hover:bg-primary-accent disabled:cursor-wait disabled:opacity-60"
            >
                {enviando ? "Enviando..." : "Quiero cancelar mi compra"}
            </button>
        </form>
    );
}
