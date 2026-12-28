import { useState } from "react";
import { cloudinaryPublicId, cloudinaryUrl } from "@/utils/cloudinary.js";
import {
    deleteFromCloudinary,
    uploadFiles,
} from "@/components/admin/lib/imagenes.js";
import {
    appendProductImages,
    borrarImagen,
    ordenarImagenes,
} from "@/components/admin/lib/datos.js";
import { BOTON } from "@/components/admin/lib/estilos.js";

const BOTON_FOTO =
    "flex h-8 flex-1 cursor-pointer items-center justify-center text-sm font-bold transition-all duration-300 hover:bg-black/10 disabled:cursor-not-allowed disabled:opacity-25";

/** Las fotos del producto: agregar, borrar y elegir el orden. */
export default function FotosProducto({ producto, token, avisar, recargar }) {
    const [archivos, setArchivos] = useState([]);
    const [archivosKey, setArchivosKey] = useState(0);
    const [ocupado, setOcupado] = useState("");

    const fotos = [...(producto.producto_imagen ?? [])].sort(
        (a, b) => (a.orden ?? 0) - (b.orden ?? 0)
    );

    /** Corre una tarea con los botones bloqueados y muestra como termino. */
    async function hacer(cual, tarea, listo, error) {
        setOcupado(cual);
        try {
            await tarea();
            await recargar();
            avisar(listo);
        } catch (e) {
            console.error("Error con las fotos:", e);
            avisar(`${error} ${e?.message ?? ""}`.trim());
        } finally {
            setOcupado("");
        }
    }

    function mover(indice, salto) {
        const nuevas = [...fotos];
        const [foto] = nuevas.splice(indice, 1);
        nuevas.splice(indice + salto, 0, foto);

        hacer(
            "orden",
            () => ordenarImagenes(producto, nuevas),
            "Orden guardado.",
            "No pudimos cambiar el orden."
        );
    }

    function borrar(foto) {
        if (!window.confirm("¿Borrar esta foto? No se puede deshacer.")) return;

        hacer(
            "borrar",
            async () => {
                await borrarImagen(producto, foto, fotos);
                // Despues de sacarla del producto: si esto falla queda un
                // archivo de mas en Cloudinary, no una foto rota en la tienda.
                const publicId = cloudinaryPublicId(foto.url);
                const repetida = fotos.some(
                    (f) => f !== foto && f.url === foto.url
                );
                if (publicId && !repetida) {
                    await deleteFromCloudinary([publicId], token).catch(
                        (error) => console.error("Cloudinary:", error)
                    );
                }
            },
            "Foto borrada.",
            "No pudimos borrar la foto."
        );
    }

    function agregar() {
        if (archivos.length === 0) {
            avisar("Selecciona archivos antes de agregar imagenes.");
            return;
        }

        hacer(
            "subir",
            async () => {
                const urls = await uploadFiles(
                    producto.nombre,
                    archivos,
                    token
                );
                await appendProductImages(producto, urls);
                setArchivos([]);
                setArchivosKey((prev) => prev + 1);
            },
            "Fotos agregadas.",
            "No pudimos subir las fotos."
        );
    }

    return (
        <>
            {fotos.length > 0 && (
                <ul className="grid grid-cols-3 gap-2">
                    {fotos.map((foto, indice) => (
                        <li
                            key={foto.id_imagen}
                            className="overflow-hidden rounded-xl bg-black/5 ring-1 ring-black/10"
                        >
                            <div className="relative aspect-square">
                                <img
                                    src={cloudinaryUrl(foto.url, {
                                        width: 200,
                                        height: 200,
                                    })}
                                    alt={`Foto ${indice + 1}`}
                                    loading="lazy"
                                    className="h-full w-full object-cover"
                                />
                                {indice === 0 && (
                                    <span className="absolute left-1 top-1 rounded bg-black px-1.5 py-0.5 text-[10px] font-bold uppercase text-secondary">
                                        Principal
                                    </span>
                                )}
                            </div>
                            <div className="flex text-black">
                                <button
                                    type="button"
                                    disabled={Boolean(ocupado) || indice === 0}
                                    onClick={() => mover(indice, -1)}
                                    aria-label={`Mover la foto ${indice + 1} antes`}
                                    className={BOTON_FOTO}
                                >
                                    ←
                                </button>
                                <button
                                    type="button"
                                    disabled={Boolean(ocupado)}
                                    onClick={() => borrar(foto)}
                                    aria-label={`Borrar la foto ${indice + 1}`}
                                    className={`${BOTON_FOTO} text-red-700`}
                                >
                                    ✕
                                </button>
                                <button
                                    type="button"
                                    disabled={
                                        Boolean(ocupado) ||
                                        indice === fotos.length - 1
                                    }
                                    onClick={() => mover(indice, 1)}
                                    aria-label={`Mover la foto ${indice + 1} después`}
                                    className={BOTON_FOTO}
                                >
                                    →
                                </button>
                            </div>
                        </li>
                    ))}
                </ul>
            )}

            <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto] lg:grid-cols-1">
                <label className={`${BOTON.contorno} min-w-0 font-medium`}>
                    <input
                        key={archivosKey}
                        type="file"
                        accept="image/*"
                        multiple
                        onChange={(event) =>
                            setArchivos(Array.from(event.target.files ?? []))
                        }
                        className="sr-only"
                    />
                    <span className="truncate">
                        {archivos.length > 0
                            ? `${archivos.length} archivo(s) seleccionados`
                            : "Elegir archivos"}
                    </span>
                </label>
                <button
                    type="button"
                    disabled={Boolean(ocupado)}
                    onClick={agregar}
                    className={BOTON.primario}
                >
                    {ocupado === "subir" ? "Subiendo..." : "Agregar fotos"}
                </button>
            </div>
        </>
    );
}
