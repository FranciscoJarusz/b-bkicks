import type { APIRoute } from "astro";
import {
    getEncargos,
    getProductosAgrupados,
    paraCatalogo,
} from "@/utils/productos.js";

/**
 * Lo que recorre el buscador: el catalogo y los encargos. Se pide recien
 * cuando alguien va a buscar, asi las paginas no cargan con todo el listado.
 */
export const GET: APIRoute = async () => {
    const [catalogo, encargos] = await Promise.all([
        getProductosAgrupados(),
        getEncargos(),
    ]);

    return new Response(
        JSON.stringify({
            catalogo: paraCatalogo(catalogo),
            encargos: paraCatalogo(encargos),
        }),
        {
            headers: {
                "Content-Type": "application/json",
                // Igual que las paginas (src/middleware.ts).
                "Cache-Control":
                    "public, s-maxage=60, stale-while-revalidate=300",
            },
        }
    );
};
