import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase.js";
import { formatearUsd } from "@/utils/precios.js";
import { numeroDePedido } from "@/utils/pedido.js";
import { formatearTalle } from "@/utils/talles.js";
import { BOTON, INPUT, TARJETA } from "@/components/admin/lib/estilos.js";

const ETIQUETAS = {
    nuevo: { texto: "Nuevo", clase: "bg-amber-50 text-amber-800" },
    pedido: { texto: "Ya lo pedí", clase: "bg-blue-50 text-blue-700" },
    entregado: { texto: "Entregado", clase: "bg-green-50 text-green-700" },
    descartado: { texto: "Descartado", clase: "bg-black/5 text-black/60" },
};
const ABIERTOS = ["nuevo", "pedido"];
const LIMITE = 200;

/**
 * Los encargos que se mandaron por WhatsApp desde la web. No tienen los datos
 * del cliente: se buscan en el chat por el numero.
 */
export default function EncargosPedidos({ actualizarConteos }) {
    const [encargos, setEncargos] = useState([]);
    const [terminados, setTerminados] = useState(false);
    const [status, setStatus] = useState("Cargando encargos...");

    useEffect(() => {
        let vigente = true;

        supabase
            .from("encargo")
            .select("*")
            .in("estado", terminados ? ["entregado", "descartado"] : ABIERTOS)
            .order("creado", { ascending: false })
            .limit(LIMITE)
            .then(({ data, error }) => {
                if (!vigente) return;
                setEncargos(data ?? []);
                setStatus(error ? "No pudimos cargar los encargos." : "");
            });

        return () => {
            vigente = false;
        };
    }, [terminados]);

    async function cambiar(encargo, cambios) {
        const { error } = await supabase
            .from("encargo")
            .update(cambios)
            .eq("id", encargo.id);
        if (error) {
            setStatus("No pudimos guardar el cambio.");
            return;
        }

        setStatus("");
        const nuevo = { ...encargo, ...cambios };
        setEncargos((lista) =>
            ABIERTOS.includes(nuevo.estado) === !terminados
                ? lista.map((e) => (e.id === encargo.id ? nuevo : e))
                : lista.filter((e) => e.id !== encargo.id)
        );
        actualizarConteos();
    }

    return (
        <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="max-w-xl text-sm text-black/60">
                    Cada uno es un cliente que tocó "Realizar el encargo". Para
                    encontrar el chat, buscá el número en WhatsApp.
                </p>
                <button
                    type="button"
                    aria-pressed={terminados}
                    onClick={() => setTerminados((prev) => !prev)}
                    className={BOTON.contorno}
                >
                    {terminados ? "Ver los abiertos" : "Ver terminados"}
                </button>
            </div>

            {status && (
                <p
                    role="status"
                    className="rounded-xl bg-black/5 px-4 py-3 text-sm text-black/70"
                >
                    {status}
                </p>
            )}
            {!status && encargos.length === 0 && (
                <p className="text-sm text-black/50">
                    No hay encargos en esta lista.
                </p>
            )}

            <ul className="flex flex-col gap-4">
                {encargos.map((encargo) => {
                    const etiqueta = ETIQUETAS[encargo.estado];
                    return (
                        <li
                            key={encargo.id}
                            className={`${TARJETA} flex flex-col gap-3 p-4 sm:px-5`}
                        >
                            <div className="flex items-start justify-between gap-3">
                                <div className="min-w-0">
                                    <p className="font-semibold text-black">
                                        {encargo.nombre}
                                        {encargo.talle
                                            ? ` (Talle ${formatearTalle(encargo.talle)})`
                                            : ""}{" "}
                                        x{encargo.cantidad}
                                    </p>
                                    <p className="text-sm text-black/60">
                                        #{numeroDePedido(encargo)} ·{" "}
                                        {new Date(
                                            encargo.creado
                                        ).toLocaleDateString("es-AR")}{" "}
                                        ·{" "}
                                        {formatearUsd(
                                            encargo.precio_usd *
                                                encargo.cantidad
                                        )}
                                    </p>
                                </div>
                                <span
                                    className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${etiqueta.clase}`}
                                >
                                    {etiqueta.texto}
                                </span>
                            </div>

                            <input
                                defaultValue={encargo.nota ?? ""}
                                onBlur={(event) => {
                                    const nota =
                                        event.target.value.trim() || null;
                                    if (nota !== encargo.nota) {
                                        cambiar(encargo, { nota });
                                    }
                                }}
                                className={INPUT}
                                placeholder="Nota: nombre del cliente, seña, cuándo llega..."
                                aria-label="Nota del encargo"
                            />

                            <div className="flex flex-wrap gap-2">
                                {encargo.estado === "nuevo" && (
                                    <button
                                        type="button"
                                        onClick={() =>
                                            cambiar(encargo, {
                                                estado: "pedido",
                                            })
                                        }
                                        className={BOTON.oscuro}
                                    >
                                        Ya lo pedí
                                    </button>
                                )}
                                {encargo.estado === "pedido" && (
                                    <button
                                        type="button"
                                        onClick={() =>
                                            cambiar(encargo, {
                                                estado: "entregado",
                                            })
                                        }
                                        className={BOTON.oscuro}
                                    >
                                        Marcar entregado
                                    </button>
                                )}
                                {ABIERTOS.includes(encargo.estado) ? (
                                    <button
                                        type="button"
                                        onClick={() =>
                                            cambiar(encargo, {
                                                estado: "descartado",
                                            })
                                        }
                                        className={BOTON.contorno}
                                    >
                                        Descartar
                                    </button>
                                ) : (
                                    <button
                                        type="button"
                                        onClick={() =>
                                            cambiar(encargo, {
                                                estado: "nuevo",
                                            })
                                        }
                                        className={BOTON.contorno}
                                    >
                                        Reabrir
                                    </button>
                                )}
                            </div>
                        </li>
                    );
                })}
            </ul>
        </div>
    );
}
