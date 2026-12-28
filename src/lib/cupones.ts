import { HORAS_RESERVA } from "@/config.js";
import { supabaseServidor } from "@/lib/supabase-servidor";
import { normalizarCodigo } from "@/utils/ofertas.js";

export type Cupon = { codigo: string; porcentaje: number };

/**
 * Busca un codigo de descuento que se pueda usar ahora. Null si no existe, si
 * esta pausado, si vencio o si ya se uso todas las veces que se podia.
 *
 * Cuenta como uso un pedido pagado o uno pendiente de las ultimas horas: los
 * que quedaron sin pagar no le gastan el codigo a nadie.
 */
export async function buscarCupon(texto: unknown): Promise<Cupon | null> {
    const db = supabaseServidor;
    const codigo = normalizarCodigo(texto);
    if (!db || codigo.length < 3) return null;

    const { data: cupon, error } = await db
        .from("cupon")
        .select("codigo, porcentaje, hasta, usos_maximos")
        .eq("codigo", codigo)
        .eq("activo", true)
        .maybeSingle();
    if (error) throw error;
    if (!cupon) return null;
    if (cupon.hasta && new Date(cupon.hasta) < new Date()) return null;

    if (cupon.usos_maximos) {
        const desde = new Date(
            Date.now() - HORAS_RESERVA * 60 * 60 * 1000
        ).toISOString();
        const { count, error: errorUsos } = await db
            .from("pedido")
            .select("id", { count: "exact", head: true })
            .eq("cupon", codigo)
            .or(
                `estado.in.(pagado,entregado),and(estado.eq.pendiente,creado.gt.${desde})`
            );
        if (errorUsos) throw errorUsos;
        if ((count ?? 0) >= cupon.usos_maximos) return null;
    }

    return { codigo: cupon.codigo, porcentaje: cupon.porcentaje };
}
