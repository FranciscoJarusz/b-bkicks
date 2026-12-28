// Freno a los pedidos repetidos de una misma conexion. Vive en la memoria de
// cada instancia del servidor, asi que no es exacto: corta a un bot que manda
// cientos seguidos, no a uno que se reparte. Para eso esta el firewall de Vercel.

const VENTANA_MS = 10 * 60 * 1000;
const intentos = new Map<string, number[]>();

/**
 * Anota un intento y dice si se paso del maximo en los ultimos 10 minutos.
 *
 * @param accion para contar cada endpoint por separado
 */
export function pasoElLimite(accion: string, ip: string, maximo: number) {
    const ahora = Date.now();
    const clave = `${accion}:${ip}`;
    const recientes = (intentos.get(clave) ?? []).filter(
        (momento) => ahora - momento < VENTANA_MS
    );
    if (recientes.length >= maximo) return true;

    // Que no crezca para siempre: las conexiones viejas no hacen falta.
    if (intentos.size > 5000) intentos.clear();
    intentos.set(clave, [...recientes, ahora]);
    return false;
}
