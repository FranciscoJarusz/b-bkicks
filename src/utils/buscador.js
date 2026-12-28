const VACIO = { catalogo: [], encargos: [] };

// El header monta dos buscadores y /busqueda usa los mismos datos: se piden una
// sola vez por pagina.
let datos = null;

/** @returns {Promise<{ catalogo: object[], encargos: object[] }>} */
export function getDatosBuscador() {
    datos ??= fetch("/api/buscador")
        .then((res) => {
            if (!res.ok) throw new Error(`buscador: ${res.status}`);
            return res.json();
        })
        .catch(() => {
            // Sin sugerencias se puede buscar igual con Enter; el proximo
            // intento vuelve a pedirlas.
            datos = null;
            return VACIO;
        });

    return datos;
}
