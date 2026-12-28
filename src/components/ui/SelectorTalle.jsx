import { formatearTalle } from "@/utils/talles.js";

function claseDelTalle(elegido, agotado) {
    if (elegido) return "border-primary bg-primary text-secondary";
    if (agotado) return "border-black/10 text-black/30 line-through";
    return "border-black/25 text-black/70 hover:border-primary hover:text-primary";
}

/**
 * Los talles de la ficha, para comprar o para encargar.
 *
 * @param {{
 *   talles: { nombre: string, stock?: number }[],
 *   elegido: string | null,
 *   onElegir: (nombre: string) => void,
 *   falta: boolean,
 *   sinControlDeStock?: boolean,
 * }} props `falta`: quiso seguir sin elegir. `sinControlDeStock`: los encargos
 *   se piden a medida, no hay talles agotados.
 */
export default function SelectorTalle({
    talles,
    elegido,
    onElegir,
    falta,
    sinControlDeStock = false,
}) {
    return (
        <div className="flex flex-col gap-2 justify-center">
            <p
                role="status"
                className={`text-xs font-semibold uppercase ${falta ? "text-primary" : "text-black/70"}`}
            >
                {elegido
                    ? `Talle: ${formatearTalle(elegido)}`
                    : falta
                      ? "Elegí un talle para seguir"
                      : "Talle"}
            </p>

            <div className="flex flex-wrap gap-2">
                {talles.map((t) => {
                    const agotado = !sinControlDeStock && !(t.stock > 0);

                    return (
                        <button
                            key={t.nombre}
                            type="button"
                            onClick={() => onElegir(t.nombre)}
                            aria-pressed={elegido === t.nombre}
                            aria-label={
                                agotado
                                    ? `${formatearTalle(t.nombre)}, sin stock`
                                    : undefined
                            }
                            className={`border text-sm px-3 py-1 uppercase transition-colors cursor-pointer ${claseDelTalle(
                                elegido === t.nombre,
                                agotado
                            )} ${falta && !agotado ? "border-primary" : ""}`}
                        >
                            {formatearTalle(t.nombre)}
                        </button>
                    );
                })}
            </div>
        </div>
    );
}
