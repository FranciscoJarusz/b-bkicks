import { useState } from "react";
import { supabase } from "@/lib/supabase.js";
import { ofertaVigente } from "@/utils/ofertas.js";
import DatosProducto from "@/components/admin/DatosProducto.jsx";
import FormularioOferta from "@/components/admin/FormularioOferta.jsx";
import FotosProducto from "@/components/admin/FotosProducto.jsx";
import { precioSugerido } from "@/components/admin/lib/formato.js";
import { cambiosDeVariante } from "@/components/admin/lib/variantes.js";
import {
    actualizarProductos,
    getOrCreateSize,
} from "@/components/admin/lib/datos.js";
import {
    BOTON,
    ETIQUETA,
    INPUT,
    TARJETA,
} from "@/components/admin/lib/estilos.js";

const initialVariantForm = {
    talle: "",
    stock: "",
};

// Mismas columnas en el encabezado y en cada talle, para que queden alineados.
const COLUMNAS_TALLE = {
    stock: "sm:grid-cols-[72px_minmax(0,1fr)_minmax(0,1fr)_248px]",
    encargo: "sm:grid-cols-[72px_minmax(0,1fr)_248px]",
};

/**
 * Lo que se abre con "Editar": talles con su stock y precio, datos, oferta,
 * fotos y donde se muestra. Cada cambio se guarda por separado.
 */
export default function ProductoEditor({
    producto,
    esEncargo,
    token,
    avisar,
    recargar,
    onCambiarVariante,
    onCambiarProducto,
}) {
    const [pendingKey, setPendingKey] = useState("");
    const [newVariant, setNewVariant] = useState(initialVariantForm);

    const id = producto.id_producto;
    const columnas = esEncargo ? COLUMNAS_TALLE.encargo : COLUMNAS_TALLE.stock;

    function editarVariante(talleId, field, value) {
        onCambiarVariante(talleId, (variante) => ({
            ...variante,
            // Lo que habia en la base, para saber que se toco al guardar.
            _original: variante._original ?? {
                stock: variante.stock,
                precio: variante.precio,
            },
            [field]: value,
        }));
    }

    /** Deja el talle como esta en la base, sin tocar lo editado en los otros. */
    function reflejarVariante(talleId, guardada) {
        onCambiarVariante(talleId, ({ _original, ...variante }) => ({
            ...variante,
            ...guardada,
        }));
    }

    async function saveVariante(variante) {
        const talleId = variante.id_talle;
        const { cambios, error: invalido } = cambiosDeVariante(variante);
        if (invalido) {
            avisar(invalido);
            return;
        }
        if (Object.keys(cambios).length === 0) {
            avisar("No hay cambios para guardar.");
            return;
        }

        setPendingKey(`${talleId}`);

        let consulta = supabase
            .from("producto_talle")
            .update(cambios)
            .eq("id_producto", id)
            .eq("id_talle", talleId);
        // El stock se guarda solo si sigue siendo el que se veia al editarlo:
        // si entro una venta en el medio, el numero escrito ya no vale.
        if ("stock" in cambios) {
            const { stock } = variante._original;
            consulta =
                stock == null
                    ? consulta.is("stock", null)
                    : consulta.eq("stock", stock);
        }

        const { data, error } = await consulta.select("stock, precio");
        if (error) {
            setPendingKey("");
            avisar("No pudimos guardar una de las variantes.");
            return;
        }
        if (data.length > 0) {
            setPendingKey("");
            reflejarVariante(talleId, data[0]);
            avisar("Cambios guardados.");
            return;
        }

        const { data: actual } = await supabase
            .from("producto_talle")
            .select("stock, precio")
            .eq("id_producto", id)
            .eq("id_talle", talleId)
            .maybeSingle();
        setPendingKey("");

        if (!actual) {
            avisar("No se guardó: ese talle ya no existe. Tocá Actualizar.");
            return;
        }
        reflejarVariante(talleId, actual);
        avisar(
            `No se guardó: el stock cambió mientras editabas y ahora es ${actual.stock ?? 0}. Revisalo y guardá de nuevo.`
        );
    }

    async function deleteVariante(talleId, stock) {
        if (Number(stock ?? 0) !== 0) {
            avisar("Solo puedes borrar talles con stock en 0.");
            return;
        }

        setPendingKey(`delete-${talleId}`);

        const { error } = await supabase
            .from("producto_talle")
            .delete()
            .eq("id_producto", id)
            .eq("id_talle", talleId);

        setPendingKey("");

        if (error) {
            avisar("No pudimos borrar ese talle.");
            return;
        }

        avisar("Talle eliminado.");
        await recargar();
    }

    /** Cambia algo del producto entero: la oferta, o donde se muestra. */
    async function guardarProducto(clave, cambios, mensaje) {
        setPendingKey(clave);
        try {
            await actualizarProductos([id], cambios);
            onCambiarProducto(cambios);
            avisar(mensaje);
        } catch (error) {
            console.error("Error al guardar el producto:", error);
            avisar("No pudimos guardar el cambio.");
        } finally {
            setPendingKey("");
        }
    }

    function pasarDeLista() {
        const destino = esEncargo ? "Catálogo" : "Encargos";
        const aviso = esEncargo
            ? "Va a aparecer sin stock hasta que cargues el de cada talle."
            : "Se va a poder encargar en todos sus talles, sin controlar stock.";
        if (
            !window.confirm(
                `¿Pasar "${producto.nombre}" a ${destino}? ${aviso} Cambia su link.`
            )
        ) {
            return;
        }

        guardarProducto(
            "lista",
            { es_encargo: !esEncargo },
            `"${producto.nombre}" ahora está en ${destino}.`
        );
    }

    async function handleAddVariant(event) {
        event.preventDefault();
        if (!newVariant.talle.trim()) {
            avisar("Escribi un talle antes de agregarlo.");
            return;
        }

        setPendingKey("new");

        try {
            const sizeId = await getOrCreateSize(newVariant.talle);
            const { error } = await supabase.from("producto_talle").insert({
                id_producto: id,
                id_talle: sizeId,
                stock: esEncargo ? 0 : Number(newVariant.stock || 0),
                precio: precioSugerido(producto),
            });

            if (error) throw error;

            setNewVariant(initialVariantForm);
            avisar("Talle agregado.");
            await recargar();
        } catch (error) {
            avisar(
                error.message?.includes("duplicate")
                    ? "Ese talle ya existe para el producto."
                    : "No pudimos agregar el talle."
            );
        } finally {
            setPendingKey("");
        }
    }

    return (
        // En pantallas grandes, dos columnas de alto parecido. En el celular las
        // columnas desaparecen (contents) y queda una sola lista.
        <div className="grid gap-4 border-t border-black/10 bg-black/2 p-4 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start lg:px-5">
            <div className={COLUMNA}>
                <Bloque titulo="Talles y precios">
                    {producto.producto_talle.length === 0 ? (
                        <p className="text-sm text-black/50">
                            Todavía no tiene talles: sin talles no se puede
                            comprar.
                        </p>
                    ) : (
                        <>
                            <div
                                className={`hidden gap-3 px-3 ${ETIQUETA} sm:grid ${columnas}`}
                            >
                                <span>Talle</span>
                                {!esEncargo && <span>Stock</span>}
                                <span>Precio (USD)</span>
                            </div>
                            <ul className="flex flex-col gap-2">
                                {producto.producto_talle.map((variante) => (
                                    <FilaTalle
                                        key={variante.id_talle}
                                        variante={variante}
                                        producto={producto}
                                        esEncargo={esEncargo}
                                        columnas={columnas}
                                        pendingKey={pendingKey}
                                        onCambiar={(field, value) =>
                                            editarVariante(
                                                variante.id_talle,
                                                field,
                                                value
                                            )
                                        }
                                        onGuardar={saveVariante}
                                        onBorrar={deleteVariante}
                                    />
                                ))}
                            </ul>
                        </>
                    )}

                    <form
                        onSubmit={handleAddVariant}
                        className={`grid gap-3 border-t border-black/10 pt-4 ${esEncargo ? "sm:grid-cols-[minmax(0,1fr)_auto]" : "sm:grid-cols-[minmax(0,1fr)_120px_auto]"} sm:items-end`}
                    >
                        <label className="flex flex-col gap-1.5">
                            <span className={ETIQUETA}>Agregar talle</span>
                            <input
                                value={newVariant.talle}
                                onChange={(event) =>
                                    setNewVariant((prev) => ({
                                        ...prev,
                                        talle: event.target.value,
                                    }))
                                }
                                className={INPUT}
                                placeholder="Ej: 10 US"
                            />
                        </label>
                        {!esEncargo && (
                            <label className="flex flex-col gap-1.5">
                                <span className={ETIQUETA}>Stock</span>
                                <input
                                    type="number"
                                    min="0"
                                    value={newVariant.stock}
                                    onChange={(event) =>
                                        setNewVariant((prev) => ({
                                            ...prev,
                                            stock: event.target.value,
                                        }))
                                    }
                                    className={INPUT}
                                    placeholder="0"
                                />
                            </label>
                        )}
                        <button
                            type="submit"
                            disabled={pendingKey === "new"}
                            className={BOTON.primario}
                        >
                            {pendingKey === "new" ? "Agregando..." : "Agregar"}
                        </button>
                    </form>
                </Bloque>

                <Bloque
                    titulo={`Fotos (${producto.producto_imagen?.length ?? 0})`}
                >
                    <FotosProducto
                        producto={producto}
                        token={token}
                        avisar={avisar}
                        recargar={recargar}
                    />
                </Bloque>
            </div>

            <div className={COLUMNA}>
                <Bloque titulo="Datos">
                    <DatosProducto
                        producto={producto}
                        avisar={avisar}
                        onCambiarProducto={onCambiarProducto}
                    />
                </Bloque>

                <Bloque titulo="Oferta">
                    <p className="text-sm text-black/50">
                        {ofertaVigente(producto)
                            ? `Está con ${producto.oferta_porcentaje}% de descuento.`
                            : producto.oferta_porcentaje
                              ? "La oferta ya terminó: se vende al precio normal."
                              : "Rebaja todos los talles. El precio cargado no se toca."}
                    </p>
                    <FormularioOferta
                        key={`${producto.oferta_porcentaje}-${producto.oferta_hasta}`}
                        porcentaje={producto.oferta_porcentaje}
                        hasta={producto.oferta_hasta}
                        puedeSacar={Boolean(producto.oferta_porcentaje)}
                        guardando={pendingKey === "oferta"}
                        avisar={avisar}
                        onGuardar={(cambios) =>
                            guardarProducto(
                                "oferta",
                                cambios,
                                cambios.oferta_porcentaje
                                    ? "Oferta guardada."
                                    : "Oferta sacada."
                            )
                        }
                    />
                </Bloque>

                <Bloque titulo="Dónde se muestra">
                    <p className="text-sm text-black/50">
                        Archivar lo oculta de la tienda sin borrarlo.
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                        <button
                            type="button"
                            disabled={pendingKey === "archivar"}
                            onClick={() =>
                                guardarProducto(
                                    "archivar",
                                    { archivado: !producto.archivado },
                                    producto.archivado
                                        ? `"${producto.nombre}" volvió a la tienda.`
                                        : `"${producto.nombre}" archivado: no se ve en la tienda y lo podés recuperar cuando quieras.`
                                )
                            }
                            className={BOTON.contorno}
                        >
                            {producto.archivado
                                ? "Volver a mostrar"
                                : "Archivar"}
                        </button>
                        <button
                            type="button"
                            disabled={pendingKey === "lista"}
                            onClick={pasarDeLista}
                            className={BOTON.contorno}
                        >
                            {esEncargo
                                ? "Pasar a Catálogo"
                                : "Pasar a Encargos"}
                        </button>
                    </div>
                </Bloque>
            </div>
        </div>
    );
}

const COLUMNA = "contents lg:flex lg:min-w-0 lg:flex-col lg:gap-4";

function Bloque({ titulo, children }) {
    return (
        <section className={`${TARJETA} flex flex-col gap-3 p-4`}>
            <h4 className="text-sm font-semibold text-black">{titulo}</h4>
            {children}
        </section>
    );
}

/**
 * En el celular cada talle es una tarjetita con sus etiquetas; desde sm es una
 * fila alineada con el encabezado de columnas.
 */
function FilaTalle({
    variante,
    producto,
    esEncargo,
    columnas,
    pendingKey,
    onCambiar,
    onGuardar,
    onBorrar,
}) {
    const talleId = variante.id_talle;
    const stock = Number(variante.stock ?? 0);
    const precio = variante.precio ?? producto.precio_base ?? 0;
    const guardando = pendingKey === `${talleId}`;
    const borrando = pendingKey === `delete-${talleId}`;

    return (
        <li
            className={`grid grid-cols-2 gap-3 rounded-xl bg-secondary p-3 ring-1 ring-black/10 sm:items-center ${columnas}`}
        >
            <p className="col-span-2 font-semibold text-black sm:col-span-1">
                {variante.talle?.nombre ?? "Sin talle"}
            </p>
            {!esEncargo && (
                <label className="flex flex-col gap-1.5">
                    <span className={`${ETIQUETA} sm:sr-only`}>Stock</span>
                    <input
                        type="number"
                        min="0"
                        value={variante.stock ?? 0}
                        onChange={(event) =>
                            onCambiar("stock", event.target.value)
                        }
                        className={INPUT}
                    />
                </label>
            )}
            <label
                className={`flex flex-col gap-1.5 ${esEncargo ? "col-span-2 sm:col-span-1" : ""}`}
            >
                <span className={`${ETIQUETA} sm:sr-only`}>Precio (USD)</span>
                <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={precio}
                    onChange={(event) =>
                        onCambiar("precio", event.target.value)
                    }
                    className={INPUT}
                />
            </label>
            <div className="col-span-2 grid grid-cols-2 gap-2 sm:col-span-1">
                <button
                    type="button"
                    disabled={guardando}
                    onClick={() => onGuardar(variante)}
                    className={BOTON.oscuro}
                >
                    {guardando ? "Guardando..." : "Guardar"}
                </button>
                <button
                    type="button"
                    disabled={stock !== 0 || borrando}
                    onClick={() => onBorrar(talleId, variante.stock)}
                    className={BOTON.peligro}
                    title={
                        stock === 0
                            ? "Eliminar talle"
                            : "Pon el stock en 0 para borrarlo"
                    }
                >
                    {borrando ? "Borrando..." : "Borrar"}
                </button>
            </div>
        </li>
    );
}
