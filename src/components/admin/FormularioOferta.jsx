import { useState } from "react";
import { diaDe, finDelDia } from "@/utils/ofertas.js";
import { BOTON, ETIQUETA, INPUT } from "@/components/admin/lib/estilos.js";

/**
 * Porcentaje y fecha de fin de una oferta. Lo usan la edicion de un producto y
 * la oferta para varios a la vez.
 *
 * @param {{
 *   porcentaje?: number | null,
 *   hasta?: string | null,
 *   guardando: boolean,
 *   onGuardar: (cambios: object) => void,
 *   avisar: (mensaje: string) => void,
 *   puedeSacar: boolean,
 * }} props
 */
export default function FormularioOferta({
    porcentaje = null,
    hasta = null,
    guardando,
    onGuardar,
    avisar,
    puedeSacar,
}) {
    const [valor, setValor] = useState(porcentaje ? String(porcentaje) : "");
    const [dia, setDia] = useState(diaDe(hasta));

    function guardar(event) {
        event.preventDefault();

        const numero = Number(valor);
        if (!Number.isInteger(numero) || numero < 1 || numero > 90) {
            avisar("El descuento tiene que ser un número entero entre 1 y 90.");
            return;
        }
        if (dia && new Date(finDelDia(dia)) < new Date()) {
            avisar("La fecha de fin de la oferta ya pasó.");
            return;
        }

        onGuardar({
            oferta_porcentaje: numero,
            oferta_hasta: finDelDia(dia),
        });
    }

    return (
        <form onSubmit={guardar} className="flex flex-col gap-3">
            <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1.5">
                    <span className={ETIQUETA}>Descuento (%)</span>
                    <input
                        type="number"
                        min="1"
                        max="90"
                        inputMode="numeric"
                        value={valor}
                        onChange={(event) => setValor(event.target.value)}
                        className={INPUT}
                        placeholder="Ej: 20"
                    />
                </label>
                <label className="flex flex-col gap-1.5">
                    <span className={ETIQUETA}>Hasta (opcional)</span>
                    <input
                        type="date"
                        value={dia}
                        onChange={(event) => setDia(event.target.value)}
                        className={INPUT}
                    />
                </label>
            </div>
            <div className="flex flex-wrap gap-2">
                <button
                    type="submit"
                    disabled={guardando}
                    className={`${BOTON.primario} flex-1`}
                >
                    {guardando ? "Guardando..." : "Poner en oferta"}
                </button>
                {puedeSacar && (
                    <button
                        type="button"
                        disabled={guardando}
                        onClick={() =>
                            onGuardar({
                                oferta_porcentaje: null,
                                oferta_hasta: null,
                            })
                        }
                        className={`${BOTON.contorno} flex-1`}
                    >
                        Sacar oferta
                    </button>
                )}
            </div>
        </form>
    );
}
