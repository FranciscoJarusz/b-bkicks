import { useState } from "react";
import { formatearTalle } from "@/utils/talles.js";
import { formatearUsd } from "@/utils/precios.js";
import {
    ENTREGAS,
    MEDIOS_A_COORDINAR,
    MEDIOS_DE_PAGO,
    PROVINCIAS,
    calcularTotales,
} from "@/utils/pedido.js";

const claseInput =
    "w-full rounded-xl border border-secondary/15 bg-white/2 px-4 py-3 text-sm text-secondary outline-none transition-colors duration-300 placeholder:text-secondary/30 focus:border-primary aria-invalid:border-red-400";
const claseLabel = "text-[0.7rem] font-semibold uppercase text-secondary/45";

// Las tarjetas de entrega y de medio de pago comparten el mismo estilo. El
// padding vertical lo pone cada grupo: las de pago llevan emoji y necesitan
// mas alto que las de entrega, que son solo texto.
function claseTarjeta(activa) {
    return `flex cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border px-3 text-sm font-semibold transition-all duration-300 ${
        activa
            ? "border-primary bg-primary/15 text-secondary"
            : "border-secondary/15 bg-white/2 text-secondary/75 hover:border-primary/60 hover:text-secondary"
    }`;
}

const idDelError = (id) => `checkout-${id}-error`;

/**
 * Marca un campo con error: `data-con-error` es lo que busca Carrito.jsx para
 * llevar al cliente hasta el primero, y el resto es para lectores de pantalla.
 */
function atributosDeError(id, error) {
    return {
        "aria-invalid": error ? true : undefined,
        "aria-describedby": error ? idDelError(id) : undefined,
        "data-con-error": error ? "" : undefined,
    };
}

// El rojo de la marca sobre el fondo negro no llega al contraste minimo.
function MensajeError({ id, texto }) {
    if (!texto) return null;

    return (
        <p id={idDelError(id)} className="text-xs font-medium text-red-400">
            {texto}
        </p>
    );
}

/** Que pasa al tocarlo, segun el medio de pago elegido. */
function textoDeConfirmar(pago) {
    if (pago === "mercadopago") return "Confirmar y pagar";
    if (MEDIOS_A_COORDINAR.includes(pago)) return "Confirmar por WhatsApp";
    return "Confirmar pedido";
}

/** Un link que se abre en un campo: la mayoria no tiene codigo. */
function CodigoDeDescuento({ items, cupon, error, onValidar, onSacar }) {
    const [abierto, setAbierto] = useState(false);
    const [codigo, setCodigo] = useState("");
    const [validando, setValidando] = useState(false);

    async function aplicar() {
        if (!codigo.trim() || validando) return;
        setValidando(true);
        await onValidar(codigo);
        setValidando(false);
    }

    if (cupon) {
        return (
            <div className="flex flex-col gap-1 border-t border-secondary/10 pt-3 text-sm">
                <div className="flex items-center justify-between gap-3">
                    <span className="font-semibold text-green-400">
                        {cupon.codigo}: {cupon.porcentaje}% de descuento
                    </span>
                    <button
                        type="button"
                        onClick={() => {
                            setCodigo("");
                            onSacar();
                        }}
                        className="shrink-0 cursor-pointer text-secondary/65 transition-all duration-300 hover:text-secondary"
                    >
                        Quitar
                    </button>
                </div>
                {items.some((item) => item.enOferta) && (
                    <p className="text-xs text-secondary/60">
                        No se suma a los productos que ya están en oferta.
                    </p>
                )}
            </div>
        );
    }

    return (
        <div className="flex flex-col gap-2 border-t border-secondary/10 pt-3">
            {abierto ? (
                <div className="flex gap-2">
                    <input
                        type="text"
                        aria-label="Código de descuento"
                        placeholder="Tu código"
                        autoComplete="off"
                        autoCapitalize="characters"
                        autoFocus
                        value={codigo}
                        onChange={(e) => setCodigo(e.target.value)}
                        onKeyDown={(e) => {
                            // Sin esto Enter confirma la compra.
                            if (e.key !== "Enter") return;
                            e.preventDefault();
                            aplicar();
                        }}
                        className={`${claseInput} uppercase placeholder:normal-case`}
                    />
                    <button
                        type="button"
                        onClick={aplicar}
                        disabled={validando}
                        className="shrink-0 cursor-pointer rounded-xl border border-secondary/15 px-4 text-sm font-semibold transition-all duration-300 hover:border-primary disabled:opacity-60"
                    >
                        {validando ? "..." : "Aplicar"}
                    </button>
                </div>
            ) : (
                <button
                    type="button"
                    onClick={() => setAbierto(true)}
                    className="cursor-pointer self-start text-sm text-secondary/75 underline underline-offset-4 transition-all duration-300 hover:text-secondary"
                >
                    ¿Tenés un código de descuento?
                </button>
            )}
            {error && (
                <p role="alert" className="text-xs font-medium text-red-400">
                    {error}
                </p>
            )}
        </div>
    );
}

/** El formulario de datos del checkout, dentro del panel del carrito. */
export default function CheckoutFormulario({
    items,
    cupon,
    errorCupon,
    validarCupon,
    sacarCupon,
    cotizacion,
    enviando,
    errorEnvio,
    datos,
    errores,
    actualizarDato,
    onSubmit,
    onCancelar,
}) {
    const { total, totalAPagar, totalARS, precioSegunPago } = calcularTotales(
        items,
        datos.pago,
        cotizacion
    );

    return (
        <form
            onSubmit={onSubmit}
            noValidate
            data-lenis-prevent
            className="flex flex-1 flex-col gap-6 overflow-y-auto px-6 py-6"
        >
            <div className="flex flex-col gap-1">
                <h3 className="text-4xl uppercase font-accent">
                    Finalizar compra
                </h3>

                <p className="text-sm text-secondary/55">
                    Completá tus datos para continuar.
                </p>
            </div>

            <div className="flex flex-col gap-3 rounded-2xl bg-white/4 p-4">
                <p className={claseLabel}>Resumen</p>

                <div className="flex flex-col gap-2">
                    {items.map((item) => (
                        <div
                            key={`${item.slug}-${item.talle}`}
                            className="flex items-baseline justify-between gap-3 text-sm"
                        >
                            <span className="min-w-0 truncate text-secondary/85">
                                {item.name}
                                {item.talle
                                    ? ` (${formatearTalle(item.talle)})`
                                    : ""}{" "}
                                ×{item.cantidad}
                            </span>

                            <span className="shrink-0 font-bold text-secondary">
                                {formatearUsd(
                                    precioSegunPago(item) * item.cantidad
                                )}
                            </span>
                        </div>
                    ))}
                </div>

                <div className="flex items-center justify-between border-t border-secondary/10 pt-3">
                    <span className="text-2xl uppercase text-secondary font-accent">
                        Total
                    </span>

                    <span className="text-2xl font-bold">
                        {formatearUsd(totalAPagar)}
                    </span>
                </div>

                {totalARS && (
                    <p className="text-right text-sm text-secondary/75">
                        ≈{" "}
                        <span className="font-bold text-secondary">
                            ${totalARS.toLocaleString("es-AR")} ARS
                        </span>{" "}
                        (dólar a ${cotizacion.toLocaleString("es-AR")})
                    </p>
                )}

                {!datos.pago && (
                    <p className="text-right text-xs text-secondary/60">
                        (
                        <span className="font-bold">{formatearUsd(total)}</span>{" "}
                        en efectivo o transferencia)
                    </p>
                )}

                <CodigoDeDescuento
                    items={items}
                    cupon={cupon}
                    error={errorCupon}
                    onValidar={validarCupon}
                    onSacar={sacarCupon}
                />
            </div>

            <div className="flex flex-col gap-2">
                <label htmlFor="checkout-nombre" className={claseLabel}>
                    Nombre completo <span className="text-red-400">*</span>
                </label>

                <input
                    id="checkout-nombre"
                    {...atributosDeError("nombre", errores.nombre)}
                    type="text"
                    autoComplete="name"
                    placeholder="Tu nombre"
                    value={datos.nombre}
                    onChange={(e) => actualizarDato("nombre", e.target.value)}
                    className={claseInput}
                />

                <MensajeError id="nombre" texto={errores.nombre} />
            </div>

            <div className="grid grid-cols-2 gap-4">
                <div className="flex flex-col gap-2">
                    <label htmlFor="checkout-telefono" className={claseLabel}>
                        Teléfono <span className="text-red-400">*</span>
                    </label>

                    <input
                        id="checkout-telefono"
                        {...atributosDeError("telefono", errores.telefono)}
                        type="tel"
                        inputMode="tel"
                        autoComplete="tel"
                        placeholder="11 1111 1111"
                        value={datos.telefono}
                        onChange={(e) =>
                            actualizarDato("telefono", e.target.value)
                        }
                        className={claseInput}
                    />

                    <MensajeError id="telefono" texto={errores.telefono} />
                </div>

                <div className="flex flex-col gap-2">
                    <label htmlFor="checkout-email" className={claseLabel}>
                        Email <span className="text-red-400">*</span>
                    </label>

                    <input
                        id="checkout-email"
                        {...atributosDeError("email", errores.email)}
                        type="email"
                        inputMode="email"
                        autoComplete="email"
                        placeholder="tuemail@gmail.com"
                        value={datos.email}
                        onChange={(e) =>
                            actualizarDato("email", e.target.value)
                        }
                        className={claseInput}
                    />

                    <MensajeError id="email" texto={errores.email} />
                </div>
            </div>

            <div
                role="group"
                aria-label="Entrega"
                aria-describedby={
                    errores.entrega ? idDelError("entrega") : undefined
                }
                data-con-error={errores.entrega ? "" : undefined}
                tabIndex={-1}
                className="flex flex-col gap-2 outline-none"
            >
                <p className={claseLabel}>
                    Entrega <span className="text-red-400">*</span>
                </p>

                <div className="grid grid-cols-2 gap-3">
                    {ENTREGAS.map((opcion) => (
                        <button
                            key={opcion.id}
                            type="button"
                            onClick={() => actualizarDato("entrega", opcion.id)}
                            aria-pressed={datos.entrega === opcion.id}
                            className={`${claseTarjeta(
                                datos.entrega === opcion.id
                            )} py-3`}
                        >
                            {opcion.label}
                        </button>
                    ))}
                </div>

                <MensajeError id="entrega" texto={errores.entrega} />
            </div>

            {/* Coordinando la entrega no hace falta pedir nada de esto. */}
            {datos.entrega === "envio" && (
                <>
                    <div className="flex flex-col gap-2">
                        <label
                            htmlFor="checkout-direccion"
                            className={claseLabel}
                        >
                            Dirección de envío{" "}
                            <span className="text-red-400">*</span>
                        </label>

                        <input
                            id="checkout-direccion"
                            {...atributosDeError(
                                "direccion",
                                errores.direccion
                            )}
                            type="text"
                            autoComplete="street-address"
                            placeholder="Av. Corrientes 1234, 2º B"
                            value={datos.direccion}
                            onChange={(e) =>
                                actualizarDato("direccion", e.target.value)
                            }
                            className={claseInput}
                        />

                        <MensajeError
                            id="direccion"
                            texto={errores.direccion}
                        />
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                        <div className="flex flex-col gap-2">
                            <label
                                htmlFor="checkout-localidad"
                                className={claseLabel}
                            >
                                Localidad{" "}
                                <span className="text-red-400">*</span>
                            </label>

                            <input
                                id="checkout-localidad"
                                {...atributosDeError(
                                    "localidad",
                                    errores.localidad
                                )}
                                type="text"
                                autoComplete="address-level2"
                                placeholder="Tu localidad"
                                value={datos.localidad}
                                onChange={(e) =>
                                    actualizarDato("localidad", e.target.value)
                                }
                                className={claseInput}
                            />

                            <MensajeError
                                id="localidad"
                                texto={errores.localidad}
                            />
                        </div>

                        <div className="flex flex-col gap-2">
                            <label
                                htmlFor="checkout-provincia"
                                className={claseLabel}
                            >
                                Provincia{" "}
                                <span className="text-red-400">*</span>
                            </label>

                            {/* Nativo: en el celular abre el selector del
                                sistema y el navegador lo puede autocompletar. */}
                            <select
                                id="checkout-provincia"
                                {...atributosDeError(
                                    "provincia",
                                    errores.provincia
                                )}
                                autoComplete="address-level1"
                                value={datos.provincia}
                                onChange={(e) =>
                                    actualizarDato("provincia", e.target.value)
                                }
                                className={`${claseInput} h-full cursor-pointer scheme-dark ${
                                    datos.provincia ? "" : "text-secondary/30"
                                }`}
                            >
                                <option value="" className="bg-black">
                                    Elegí una
                                </option>
                                {PROVINCIAS.map((provincia) => (
                                    <option
                                        key={provincia}
                                        value={provincia}
                                        className="bg-black text-secondary"
                                    >
                                        {provincia}
                                    </option>
                                ))}
                            </select>

                            <MensajeError
                                id="provincia"
                                texto={errores.provincia}
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                        <div className="flex flex-col gap-2">
                            <label
                                htmlFor="checkout-dni"
                                className={claseLabel}
                            >
                                DNI <span className="text-red-400">*</span>
                            </label>

                            <input
                                id="checkout-dni"
                                {...atributosDeError("dni", errores.dni)}
                                type="text"
                                inputMode="numeric"
                                placeholder="12345678"
                                value={datos.dni}
                                onChange={(e) =>
                                    actualizarDato("dni", e.target.value)
                                }
                                className={claseInput}
                            />

                            <MensajeError id="dni" texto={errores.dni} />
                        </div>

                        <div className="flex flex-col gap-2">
                            <label
                                htmlFor="checkout-codigo-postal"
                                className={claseLabel}
                            >
                                Código postal{" "}
                                <span className="text-red-400">*</span>
                            </label>

                            <input
                                id="checkout-codigo-postal"
                                {...atributosDeError(
                                    "codigo-postal",
                                    errores.codigoPostal
                                )}
                                type="text"
                                autoComplete="postal-code"
                                placeholder="1714"
                                value={datos.codigoPostal}
                                onChange={(e) =>
                                    actualizarDato(
                                        "codigoPostal",
                                        e.target.value
                                    )
                                }
                                className={claseInput}
                            />

                            <MensajeError
                                id="codigo-postal"
                                texto={errores.codigoPostal}
                            />
                        </div>
                    </div>
                </>
            )}

            <div
                role="group"
                aria-label="Medio de pago"
                aria-describedby={errores.pago ? idDelError("pago") : undefined}
                data-con-error={errores.pago ? "" : undefined}
                tabIndex={-1}
                className="flex flex-col gap-2 outline-none"
            >
                <p className={claseLabel}>
                    Medio de pago <span className="text-red-400">*</span>
                </p>

                <div className="grid grid-cols-2 gap-3">
                    {MEDIOS_DE_PAGO.map((medio, indice) => (
                        <button
                            key={medio.id}
                            type="button"
                            onClick={() => actualizarDato("pago", medio.id)}
                            aria-pressed={datos.pago === medio.id}
                            className={`${claseTarjeta(
                                datos.pago === medio.id
                            )} py-4 ${
                                // Con una cantidad impar de medios, el ultimo
                                // queda solo: que ocupe toda la fila.
                                indice === MEDIOS_DE_PAGO.length - 1 &&
                                MEDIOS_DE_PAGO.length % 2 !== 0
                                    ? "col-span-2"
                                    : ""
                            }`}
                        >
                            <span aria-hidden="true">{medio.icono}</span>

                            {medio.label}
                            {medio.aclaracion && ` ${medio.aclaracion}`}
                        </button>
                    ))}
                </div>

                <MensajeError id="pago" texto={errores.pago} />
            </div>

            <div className="flex flex-col gap-3">
                {errorEnvio && (
                    <p
                        role="alert"
                        className="text-sm font-medium text-red-400"
                    >
                        {errorEnvio}
                    </p>
                )}

                <button
                    type="submit"
                    disabled={enviando}
                    className="w-full cursor-pointer rounded-xl bg-primary py-3.5 text-2xl uppercase text-secondary font-accent transition-all duration-300 hover:bg-primary-accent disabled:cursor-wait disabled:opacity-60"
                >
                    {enviando ? "Un momento..." : textoDeConfirmar(datos.pago)}
                </button>

                <p className="text-center text-xs text-secondary/60">
                    Al confirmar aceptás los{" "}
                    <a href="/terminos" target="_blank" className="underline">
                        términos
                    </a>{" "}
                    y el uso de tus datos según nuestra{" "}
                    <a href="/privacidad" target="_blank" className="underline">
                        política de privacidad
                    </a>
                    .
                </p>

                <button
                    type="button"
                    onClick={onCancelar}
                    className="w-full cursor-pointer rounded-xl border border-secondary/15 py-3 text-sm text-secondary/65 transition-all duration-300 hover:border-secondary/30 hover:text-secondary"
                >
                    Cancelar
                </button>
            </div>
        </form>
    );
}
