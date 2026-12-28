import { useState } from "react";
import { supabase } from "@/lib/supabase.js";
import { CATEGORIAS } from "@/utils/categorias.js";
import SelectMenu from "@/components/ui/SelectMenu.jsx";
import { getOrCreateBrand } from "@/components/admin/lib/datos.js";
import { BOTON, ETIQUETA, INPUT } from "@/components/admin/lib/estilos.js";

/** Nombre, marca y categoria. Se guardan juntos. */
export default function DatosProducto({ producto, avisar, onCambiarProducto }) {
    const [nombre, setNombre] = useState(producto.nombre);
    const [marca, setMarca] = useState(producto.marca?.nombre ?? "");
    const [categoria, setCategoria] = useState(producto.categoria ?? "");
    const [guardando, setGuardando] = useState(false);

    const cambioNombre = nombre.trim() !== producto.nombre;

    async function guardar(event) {
        event.preventDefault();
        if (!nombre.trim() || !marca.trim()) {
            avisar("El producto necesita nombre y marca.");
            return;
        }

        setGuardando(true);
        try {
            const cambios = {
                nombre: nombre.trim(),
                categoria: categoria || null,
                id_marca: await getOrCreateBrand(marca),
            };
            const { error } = await supabase
                .from("producto")
                .update(cambios)
                .eq("id_producto", producto.id_producto);
            if (error) throw error;

            onCambiarProducto({ ...cambios, marca: { nombre: marca.trim() } });
            avisar("Datos guardados.");
        } catch (error) {
            console.error("Error al guardar los datos:", error);
            avisar("No pudimos guardar los datos del producto.");
        } finally {
            setGuardando(false);
        }
    }

    return (
        <form onSubmit={guardar} className="flex flex-col gap-3">
            <label className="flex flex-col gap-1.5">
                <span className={ETIQUETA}>Nombre</span>
                <input
                    value={nombre}
                    onChange={(event) => setNombre(event.target.value)}
                    className={INPUT}
                />
            </label>
            {cambioNombre && (
                <p className="text-xs text-amber-700">
                    Al cambiar el nombre cambia el link del producto: los que ya
                    compartiste dejan de andar.
                </p>
            )}
            <label className="flex flex-col gap-1.5">
                <span className={ETIQUETA}>Marca</span>
                <input
                    value={marca}
                    onChange={(event) => setMarca(event.target.value)}
                    list="marcas-existentes"
                    className={INPUT}
                />
            </label>
            <div className="flex flex-col gap-1.5">
                <span className={ETIQUETA}>Categoría</span>
                <SelectMenu
                    value={categoria}
                    options={CATEGORIAS}
                    onChange={setCategoria}
                    placeholder="Sin categoria"
                    ariaLabel="Categoria del producto"
                />
            </div>
            <button type="submit" disabled={guardando} className={BOTON.oscuro}>
                {guardando ? "Guardando..." : "Guardar datos"}
            </button>
        </form>
    );
}
