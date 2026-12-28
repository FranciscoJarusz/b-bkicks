import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase.js";
import { diaDe, finDelDia, normalizarCodigo } from "@/utils/ofertas.js";
import Encabezado from "@/components/admin/Encabezado.jsx";
import {
    BOTON,
    ETIQUETA,
    INPUT,
    TARJETA,
} from "@/components/admin/lib/estilos.js";

const CUPON_VACIO = { codigo: "", porcentaje: "", hasta: "", usos: "" };

function formatearDia(iso) {
    return diaDe(iso).split("-").reverse().join("/");
}

/** Los codigos de descuento, y lo que esta en oferta para poder sacarlo. */
export default function DescuentosAdmin() {
    const [cupones, setCupones] = useState([]);
    const [usos, setUsos] = useState({});
    const [ofertas, setOfertas] = useState([]);
    const [form, setForm] = useState(CUPON_VACIO);
    const [status, setStatus] = useState("Cargando descuentos...");
    const [ocupado, setOcupado] = useState(false);

    useEffect(() => {
        cargar().then((ok) => ok && setStatus(""));
    }, []);

    async function cargar() {
        const [cuponesRes, usosRes, ofertasRes] = await Promise.all([
            supabase
                .from("cupon")
                .select("*")
                .order("creado", { ascending: false }),
            supabase
                .from("pedido")
                .select("cupon")
                .in("estado", ["pagado", "entregado"])
                .not("cupon", "is", null),
            supabase
                .from("producto")
                .select(
                    "id_producto, nombre, es_encargo, oferta_porcentaje, oferta_hasta"
                )
                .not("oferta_porcentaje", "is", null)
                .order("id_producto", { ascending: false }),
        ]);

        if (cuponesRes.error || ofertasRes.error) {
            setStatus("No pudimos cargar los descuentos.");
            return false;
        }

        setCupones(cuponesRes.data ?? []);
        setOfertas(ofertasRes.data ?? []);
        const cuentas = {};
        for (const { cupon } of usosRes.data ?? []) {
            cuentas[cupon] = (cuentas[cupon] ?? 0) + 1;
        }
        setUsos(cuentas);
        return true;
    }

    /** Corre un cambio, recarga la lista y avisa como termino. */
    async function guardar(consulta, listo) {
        setOcupado(true);
        const { error } = await consulta;
        if (error) {
            setStatus(
                error.code === "23505"
                    ? "Ya existe un código con ese nombre."
                    : `No pudimos guardar el cambio. ${error.message}`
            );
        } else if (await cargar()) {
            setStatus(listo);
        }
        setOcupado(false);
        return !error;
    }

    async function crear(event) {
        event.preventDefault();

        const codigo = normalizarCodigo(form.codigo);
        const porcentaje = Number(form.porcentaje);
        const maximo = form.usos === "" ? null : Number(form.usos);
        if (codigo.length < 3) {
            setStatus("El código tiene que tener al menos 3 letras o números.");
            return;
        }
        if (
            !Number.isInteger(porcentaje) ||
            porcentaje < 1 ||
            porcentaje > 90
        ) {
            setStatus("El descuento tiene que ser un entero entre 1 y 90.");
            return;
        }
        if (maximo !== null && (!Number.isInteger(maximo) || maximo < 1)) {
            setStatus("La cantidad de usos tiene que ser un número entero.");
            return;
        }

        const ok = await guardar(
            supabase.from("cupon").insert({
                codigo,
                porcentaje,
                hasta: finDelDia(form.hasta),
                usos_maximos: maximo,
            }),
            `Código ${codigo} creado: ya se puede usar.`
        );
        if (ok) setForm(CUPON_VACIO);
    }

    function borrar(cupon) {
        if (!window.confirm(`¿Borrar el código ${cupon.codigo}?`)) return;
        guardar(
            supabase.from("cupon").delete().eq("codigo", cupon.codigo),
            `Código ${cupon.codigo} borrado.`
        );
    }

    const campo = (nombre) => ({
        value: form[nombre],
        onChange: (event) =>
            setForm((prev) => ({ ...prev, [nombre]: event.target.value })),
        className: INPUT,
    });

    return (
        <div className="flex flex-col gap-6">
            <Encabezado antetitulo="Tienda" titulo="Descuentos">
                Los códigos se escriben en el checkout y no se suman a los
                productos en oferta. Para poner un producto en oferta, andá a
                Catálogo o Encargos: desde Editar, o seleccionando varios.
            </Encabezado>

            {status && (
                <p
                    role="status"
                    className="rounded-xl bg-black/5 px-4 py-3 text-sm text-black/70"
                >
                    {status}
                </p>
            )}

            <form
                onSubmit={crear}
                className={`${TARJETA} grid grid-cols-2 gap-4 p-4 sm:p-6 lg:grid-cols-[minmax(0,1fr)_140px_180px_160px_auto] lg:items-end`}
            >
                <label className="col-span-2 flex flex-col gap-1.5 lg:col-span-1">
                    <span className={ETIQUETA}>Código nuevo</span>
                    <input {...campo("codigo")} placeholder="Ej: VERANO10" />
                </label>
                <label className="flex flex-col gap-1.5">
                    <span className={ETIQUETA}>Descuento (%)</span>
                    <input
                        {...campo("porcentaje")}
                        type="number"
                        min="1"
                        max="90"
                        placeholder="10"
                    />
                </label>
                <label className="flex flex-col gap-1.5">
                    <span className={ETIQUETA}>Usos máximos</span>
                    <input
                        {...campo("usos")}
                        type="number"
                        min="1"
                        placeholder="Sin límite"
                    />
                </label>
                <label className="col-span-2 flex flex-col gap-1.5 lg:col-span-1">
                    <span className={ETIQUETA}>Hasta (opcional)</span>
                    <input {...campo("hasta")} type="date" />
                </label>
                <button
                    type="submit"
                    disabled={ocupado}
                    className={`${BOTON.primario} col-span-2 lg:col-span-1`}
                >
                    Crear código
                </button>
            </form>

            <Lista titulo="Códigos" vacio="Todavía no creaste ningún código.">
                {cupones.map((cupon) => {
                    const vencido =
                        cupon.hasta && new Date(cupon.hasta) < new Date();
                    const usados = usos[cupon.codigo] ?? 0;
                    return (
                        <Fila
                            key={cupon.codigo}
                            titulo={`${cupon.codigo} · ${cupon.porcentaje}%`}
                            apagado={!cupon.activo || vencido}
                            detalle={[
                                vencido
                                    ? "Vencido"
                                    : cupon.activo
                                      ? "Activo"
                                      : "Pausado",
                                cupon.hasta &&
                                    `hasta el ${formatearDia(cupon.hasta)}`,
                                cupon.usos_maximos
                                    ? `${usados} de ${cupon.usos_maximos} ventas`
                                    : `${usados} ventas`,
                            ]}
                        >
                            <button
                                type="button"
                                disabled={ocupado}
                                onClick={() =>
                                    guardar(
                                        supabase
                                            .from("cupon")
                                            .update({ activo: !cupon.activo })
                                            .eq("codigo", cupon.codigo),
                                        cupon.activo
                                            ? `Código ${cupon.codigo} pausado.`
                                            : `Código ${cupon.codigo} activado.`
                                    )
                                }
                                className={BOTON.contorno}
                            >
                                {cupon.activo ? "Pausar" : "Activar"}
                            </button>
                            <button
                                type="button"
                                disabled={ocupado}
                                onClick={() => borrar(cupon)}
                                className={BOTON.peligro}
                            >
                                Borrar
                            </button>
                        </Fila>
                    );
                })}
            </Lista>

            <Lista
                titulo="Productos en oferta"
                vacio="No hay productos en oferta."
            >
                {ofertas.map((producto) => {
                    const vencida =
                        producto.oferta_hasta &&
                        new Date(producto.oferta_hasta) < new Date();
                    return (
                        <Fila
                            key={producto.id_producto}
                            titulo={`${producto.nombre} · ${producto.oferta_porcentaje}%`}
                            apagado={vencida}
                            detalle={[
                                producto.es_encargo ? "Encargo" : "Catálogo",
                                vencida
                                    ? "la oferta ya terminó"
                                    : producto.oferta_hasta
                                      ? `hasta el ${formatearDia(producto.oferta_hasta)}`
                                      : "sin fecha de fin",
                            ]}
                        >
                            <button
                                type="button"
                                disabled={ocupado}
                                onClick={() =>
                                    guardar(
                                        supabase
                                            .from("producto")
                                            .update({
                                                oferta_porcentaje: null,
                                                oferta_hasta: null,
                                            })
                                            .eq(
                                                "id_producto",
                                                producto.id_producto
                                            ),
                                        `${producto.nombre} ya no está en oferta.`
                                    )
                                }
                                className={BOTON.contorno}
                            >
                                Sacar oferta
                            </button>
                        </Fila>
                    );
                })}
            </Lista>
        </div>
    );
}

function Lista({ titulo, vacio, children }) {
    return (
        <section className="flex flex-col gap-3">
            <h3 className="text-lg font-semibold text-black">{titulo}</h3>
            {children.length > 0 ? (
                <ul className={`${TARJETA} divide-y divide-black/10`}>
                    {children}
                </ul>
            ) : (
                <p className="text-sm text-black/50">{vacio}</p>
            )}
        </section>
    );
}

function Fila({ titulo, detalle, apagado, children }) {
    return (
        <li className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 lg:px-5">
            <div className={`min-w-0 ${apagado ? "opacity-50" : ""}`}>
                <p className="font-semibold text-black">{titulo}</p>
                <p className="text-sm text-black/60">
                    {detalle.filter(Boolean).join(" · ")}
                </p>
            </div>
            <div className="flex gap-2">{children}</div>
        </li>
    );
}
