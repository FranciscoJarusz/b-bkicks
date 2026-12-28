import { supabase } from "@/lib/supabase.js";

export async function getOrCreateBrand(nombre) {
    const trimmed = nombre.trim();
    const { data: existing, error: readError } = await supabase
        .from("marca")
        .select("id_marca")
        .eq("nombre", trimmed)
        .maybeSingle();

    if (readError) throw readError;
    if (existing) return existing.id_marca;

    const { data, error } = await supabase
        .from("marca")
        .insert({ nombre: trimmed })
        .select("id_marca")
        .single();

    if (error) throw error;
    return data.id_marca;
}

export async function getOrCreateSize(nombre) {
    const trimmed = nombre.trim();
    const { data: existing, error: readError } = await supabase
        .from("talle")
        .select("id_talle")
        .eq("nombre", trimmed)
        .maybeSingle();

    if (readError) throw readError;
    if (existing) return existing.id_talle;

    const { data, error } = await supabase
        .from("talle")
        .insert({ nombre: trimmed })
        .select("id_talle")
        .single();

    if (error) throw error;
    return data.id_talle;
}

export async function replaceProductImages(productId, imageUrls) {
    const { error: deleteError } = await supabase
        .from("producto_imagen")
        .delete()
        .eq("id_producto", productId);

    if (deleteError) throw deleteError;

    if (imageUrls.length > 0) {
        const payload = imageUrls.map((url, orden) => ({
            id_producto: productId,
            url,
            orden,
        }));

        const { error: insertError } = await supabase
            .from("producto_imagen")
            .insert(payload);
        if (insertError) throw insertError;
    }

    const { error: updateError } = await supabase
        .from("producto")
        .update({ imagen_url: imageUrls[0] ?? null })
        .eq("id_producto", productId);

    if (updateError) throw updateError;
}

export async function appendProductImages(producto, imageUrls) {
    if (imageUrls.length === 0) return;

    const existentes = producto.producto_imagen ?? [];
    const siguiente =
        Math.max(-1, ...existentes.map((imagen) => imagen.orden ?? 0)) + 1;
    // Los productos viejos tienen la foto solo en imagen_url: sin anotarla
    // tambien aca, la primera que se agrega la taparia.
    const urls =
        existentes.length === 0 && producto.imagen_url
            ? [producto.imagen_url, ...imageUrls]
            : imageUrls;
    const payload = urls.map((url, index) => ({
        id_producto: producto.id_producto,
        url,
        orden: siguiente + index,
    }));

    const { error } = await supabase.from("producto_imagen").insert(payload);
    if (error) throw error;

    if (!producto.imagen_url) {
        await guardarPrincipal(producto, imageUrls[0]);
    }
}

async function guardarPrincipal(producto, url) {
    const { error } = await supabase
        .from("producto")
        .update({ imagen_url: url })
        .eq("id_producto", producto.id_producto);
    if (error) throw error;
}

/**
 * Guarda el orden de las fotos; la primera es la principal.
 *
 * @param {object} producto
 * @param {{ id_imagen: number, url: string, orden: number }[]} imagenes ya en
 *   el orden nuevo
 */
export async function ordenarImagenes(producto, imagenes) {
    const respuestas = await Promise.all(
        imagenes
            .map((imagen, orden) => ({ ...imagen, nuevo: orden }))
            .filter(({ orden, nuevo }) => orden !== nuevo)
            .map(({ id_imagen, nuevo }) =>
                supabase
                    .from("producto_imagen")
                    .update({ orden: nuevo })
                    .eq("id_imagen", id_imagen)
            )
    );
    const fallo = respuestas.find(({ error }) => error);
    if (fallo) throw fallo.error;

    await guardarPrincipal(producto, imagenes[0]?.url ?? null);
}

export async function borrarImagen(producto, imagen, imagenes) {
    const { error } = await supabase
        .from("producto_imagen")
        .delete()
        .eq("id_imagen", imagen.id_imagen);
    if (error) throw error;

    await ordenarImagenes(
        producto,
        imagenes.filter((otra) => otra.id_imagen !== imagen.id_imagen)
    );
}

/** El mismo cambio en uno o varios productos. */
export async function actualizarProductos(ids, cambios) {
    const { data, error } = await supabase
        .from("producto")
        .update(cambios)
        .in("id_producto", ids)
        .select("id_producto");
    if (error) throw error;
    if (data.length !== ids.length) {
        throw new Error("Algunos productos ya no existen.");
    }
}
