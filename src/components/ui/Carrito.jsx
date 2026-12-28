import { useState, useEffect } from "react";
import { flushSync } from "react-dom";
import {
    getCarrito,
    agregarAlCarrito,
    restarDelCarrito,
    quitarDelCarrito,
    vaciarCarrito,
    actualizarPreciosCarrito,
    getDatosCheckout,
    guardarDatosCheckout,
    limpiarDatosCheckout,
} from "@/utils/carrito.js";
import { formatearTalle } from "@/utils/talles.js";
import { cloudinaryUrl } from "@/utils/cloudinary.js";
import { formatearUsd } from "@/utils/precios.js";
import { aplicarCupon } from "@/utils/ofertas.js";
import { DATOS_DE_PAGO, META_PIXEL_ID, urlWhatsApp } from "@/config.js";
import {
    DATOS_INICIALES,
    ENTREGAS,
    MEDIOS_DE_PAGO,
    armarMensajePedido,
    calcularTotales,
    validarCheckout,
} from "@/utils/pedido.js";
import { abrirPestaña, conLimite, irAWhatsApp } from "@/utils/whatsapp.js";
import CheckoutFormulario from "@/components/ui/CheckoutFormulario.jsx";
import {
    CLAVE_COMPRA_PENDIENTE,
    datosCoincidenciaAvanzada,
    guardarCoincidenciaAvanzada,
    productosDelEvento,
} from "@/utils/meta.js";

// Cuanto esperamos al servidor antes de seguir por WhatsApp igual.
const ESPERA_WHATSAPP = 10 * 1000;

export default function Carrito() {
    const [abierto, setAbierto] = useState(false);
    const [items, setItems] = useState([]);
    // "carrito" = listado de productos, "checkout" = formulario de datos.
    const [vista, setVista] = useState("carrito");
    const [datos, setDatos] = useState(DATOS_INICIALES);
    const [errores, setErrores] = useState({});
    // Pesos por dolar; null mientras carga o si la API no responde.
    const [cotizacion, setCotizacion] = useState(null);
    // El codigo de descuento ya validado por el servidor, y su error.
    const [cupon, setCupon] = useState(null);
    const [errorCupon, setErrorCupon] = useState("");
    // Mientras se guarda el pedido, y el error si falla.
    const [enviando, setEnviando] = useState(false);
    const [errorEnvio, setErrorEnvio] = useState("");

    function sincronizar() {
        setItems(getCarrito());
    }

    useEffect(() => {
        sincronizar();
        // Si el precio cambio en el admin desde que se agrego el producto.
        actualizarPreciosCarrito();
        window.addEventListener("carrito-actualizado", sincronizar);
        // El evento "carrito-actualizado" no cruza documentos: si Chrome
        // prerenderizo esta pagina antes de que el usuario tocara el carrito,
        // arranca con datos viejos. Releemos localStorage al activarse.
        document.addEventListener("prerenderingchange", sincronizar);
        // Idem entre pestañas abiertas.
        window.addEventListener("storage", sincronizar);

        return () => {
            window.removeEventListener("carrito-actualizado", sincronizar);
            document.removeEventListener("prerenderingchange", sincronizar);
            window.removeEventListener("storage", sincronizar);
        };
    }, []);

    // Si el cliente vuelve atras desde MercadoPago, el navegador restaura la
    // pagina tal como estaba: el boton no puede quedar trabado en "enviando".
    useEffect(() => {
        const alVolver = (e) => e.persisted && setEnviando(false);
        window.addEventListener("pageshow", alVolver);
        return () => window.removeEventListener("pageshow", alVolver);
    }, []);

    // El borrador no se puede leer en el useState: en el render del servidor no
    // hay localStorage y no queremos romper la hidratación.
    useEffect(() => {
        const guardado = getDatosCheckout();
        if (!guardado) return;

        setDatos({
            ...DATOS_INICIALES,
            ...guardado,
            // Una opción que ya no ofrecemos no puede quedar elegida.
            entrega: ENTREGAS.some((e) => e.id === guardado.entrega)
                ? guardado.entrega
                : "",
            pago: MEDIOS_DE_PAGO.some((m) => m.id === guardado.pago)
                ? guardado.pago
                : "",
        });
    }, []);

    useEffect(() => {
        // Nada tipeado todavía (o recién enviado): no ensuciamos el storage.
        if (Object.values(datos).every((valor) => !valor)) return;

        guardarDatosCheckout(datos);
    }, [datos]);

    // Si el carrito queda vacío mientras se completaba el formulario, no tiene
    // sentido seguir en el checkout.
    useEffect(() => {
        if (items.length === 0) setVista("carrito");
    }, [items.length]);

    // Con el panel abierto (carrito o checkout) el scroll tiene que quedar
    // adentro: frenamos Lenis y fijamos el body. En iOS `overflow: hidden` no
    // alcanza, por eso el body pasa a `position: fixed` compensando el offset.
    useEffect(() => {
        if (!abierto) return;

        const { body } = document;
        const scrollPrevio = window.scrollY;
        const anchoScrollbar =
            window.innerWidth - document.documentElement.clientWidth;
        const estilosPrevios = {
            position: body.style.position,
            top: body.style.top,
            width: body.style.width,
            overflow: body.style.overflow,
            paddingRight: body.style.paddingRight,
        };

        window.lenisInstance?.stop();
        body.style.position = "fixed";
        body.style.top = `-${scrollPrevio}px`;
        body.style.width = "100%";
        body.style.overflow = "hidden";
        if (anchoScrollbar > 0) body.style.paddingRight = `${anchoScrollbar}px`;

        return () => {
            Object.assign(body.style, estilosPrevios);
            window.scrollTo(0, scrollPrevio);
            window.lenisInstance?.start();
        };
    }, [abierto]);

    const enCheckout = vista === "checkout";

    // La cotizacion solo hace falta en el checkout, y se pide cada vez que se
    // entra para que no quede vieja con el panel abierto un rato.
    useEffect(() => {
        if (!enCheckout) return;

        let vigente = true;
        fetch("/api/cotizacion")
            .then((res) => (res.ok ? res.json() : null))
            .then((cot) => {
                if (vigente) setCotizacion(cot?.venta ?? null);
            })
            .catch(() => {
                if (vigente) setCotizacion(null);
            });

        return () => {
            vigente = false;
        };
    }, [enCheckout]);

    // Lo agotado se ve en la lista, pero no se cobra ni se puede pedir.
    const disponibles = items.filter((i) => !i.agotado);
    const hayAgotados = disponibles.length < items.length;
    const { total, totalLista } = calcularTotales(disponibles, "");
    // El codigo se pone en el checkout: el carrito muestra el total sin el.
    const itemsAPagar = aplicarCupon(disponibles, cupon);
    const { totalAPagar } = calcularTotales(
        itemsAPagar,
        datos.pago,
        cotizacion
    );
    const cantidad = items.reduce((acc, i) => acc + i.cantidad, 0);

    function actualizarDato(campo, valor) {
        setDatos((d) => ({ ...d, [campo]: valor }));
        setErrores((e) => ({ ...e, [campo]: undefined }));
    }

    function iniciarCompra() {
        if (hayAgotados) return;
        setErrorEnvio("");

        if (typeof window.fbq === "function") {
            window.fbq("track", "InitiateCheckout", {
                ...productosDelEvento(items),
                value: totalLista,
                currency: "USD",
            });
        }

        setVista("checkout");
        // Quedo un codigo en el borrador: puede haber vencido desde entonces.
        if (datos.cupon && !cupon) validarCupon(datos.cupon);
    }

    async function validarCupon(codigo) {
        setErrorCupon("");
        try {
            const res = await fetch("/api/cupon", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ codigo }),
            });
            const cuerpo = await res.json().catch(() => null);
            if (!res.ok) throw new Error(cuerpo?.error);

            setCupon(cuerpo);
            actualizarDato("cupon", cuerpo.codigo);
        } catch (error) {
            setCupon(null);
            actualizarDato("cupon", "");
            setErrorCupon(
                error?.message ||
                    "No pudimos revisar el código. Probá de nuevo."
            );
        }
    }

    function sacarCupon() {
        setCupon(null);
        setErrorCupon("");
        actualizarDato("cupon", "");
    }

    function validar(formulario) {
        const nuevos = validarCheckout(datos, cotizacion);
        // flushSync: los errores tienen que estar en pantalla para poder
        // llevar al cliente hasta el primero, que puede haber quedado arriba.
        flushSync(() => setErrores(nuevos));

        const primero = formulario.querySelector("[data-con-error]");
        primero?.scrollIntoView({ block: "center", behavior: "smooth" });
        primero?.focus({ preventScroll: true });

        return Object.keys(nuevos).length === 0;
    }

    function guardarPedido() {
        // keepalive: el envio termina aunque la pagina se cierre o navegue.
        return fetch("/api/checkout", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                items: items.map(({ slug, talle, cantidad }) => ({
                    slug,
                    talle,
                    cantidad,
                })),
                datos,
                cupon: cupon?.codigo,
                total: totalAPagar,
            }),
            keepalive: true,
        });
    }

    /** El servidor no tomo el pedido: se muestra por que y se puede corregir. */
    async function mostrarRechazo(status, mensaje) {
        // 409: algo se agoto o cambio de precio mientras compraba. Ponemos al dia el
        // carrito y volvemos a el, que es donde se resuelve.
        if (status === 409) {
            await actualizarPreciosCarrito(true);
            setVista("carrito");
        }
        if (status === 422) sacarCupon();
        setErrorEnvio(mensaje || "No pudimos tomar el pedido. Probá de nuevo.");
        setEnviando(false);
    }

    /**
     * MercadoPago, transferencia y cripto: el servidor guarda el pedido y
     * devuelve a donde seguir (MercadoPago o /pedido/<id> con los datos para
     * pagar).
     */
    async function enviarPedido() {
        setEnviando(true);
        setErrorEnvio("");

        try {
            const res = await guardarPedido();
            const cuerpo = await res.json().catch(() => null);

            if (!res.ok || !cuerpo?.url) {
                await mostrarRechazo(res.status, cuerpo?.error);
                return;
            }

            if (datos.pago !== "mercadopago") {
                // El pedido ya esta guardado y su pagina tiene todo: el
                // carrito no hace mas falta.
                vaciarCarrito();
                limpiarDatosCheckout();
                window.location.href = cuerpo.url;
                return;
            }

            // El Purchase del pixel sale en /pago/exito, cuando ya no tenemos
            // el carrito a mano: le dejamos los datos en esta pestaña.
            try {
                sessionStorage.setItem(
                    CLAVE_COMPRA_PENDIENTE,
                    JSON.stringify({
                        ...productosDelEvento(items),
                        value: totalAPagar,
                        currency: "USD",
                    })
                );
            } catch {
                // Sin storage no hay Purchase, pero el pago sigue.
            }

            // Se va a MercadoPago con el carrito intacto: se vacia recien
            // cuando vuelve con el pago aprobado (/pago/exito).
            window.location.href = cuerpo.url;
        } catch {
            await mostrarRechazo(0);
        }
    }

    /**
     * Efectivo, PayPal y "coordinar": se guarda el pedido y la charla sigue por
     * WhatsApp. Si el servidor lo rechaza (falta stock, un dato mal) se corrige
     * aca; si no responde, se sigue igual: el mensaje lleva todo el pedido.
     */
    async function enviarPorWhatsApp() {
        const pestaña = abrirPestaña();

        setEnviando(true);
        setErrorEnvio("");

        let idPedido = null;
        try {
            const res = await conLimite(guardarPedido(), ESPERA_WHATSAPP);
            const cuerpo = await res.json().catch(() => null);

            if (res.status >= 400 && res.status < 500) {
                pestaña?.close();
                await mostrarRechazo(res.status, cuerpo?.error);
                return;
            }
            idPedido = cuerpo?.pedido ?? null;
        } catch {
            // Sin red o tardo demasiado: el pedido va entero en el mensaje.
        }

        const url = urlWhatsApp(
            armarMensajePedido(itemsAPagar, datos, cotizacion, idPedido, cupon)
        );
        vaciarCarrito();
        limpiarDatosCheckout();

        if (irAWhatsApp(pestaña, url)) {
            window.location.href = idPedido ? `/pedido/${idPedido}` : "/";
        }
    }

    function confirmarCompra(evento) {
        evento.preventDefault();
        if (enviando || !validar(evento.currentTarget)) return;

        // Las visitas siguientes arrancan el pixel con estos datos.
        guardarCoincidenciaAvanzada(datos);

        if (typeof window.fbq === "function") {
            // Las coincidencias avanzadas se cargan re-inicializando el pixel:
            // aplican a los eventos que se disparan despues de este init.
            window.fbq("init", META_PIXEL_ID, datosCoincidenciaAvanzada(datos));

            window.fbq("track", "Lead", {
                ...productosDelEvento(items),
                value: totalAPagar,
                currency: "USD",
            });
        }

        if (datos.pago === "mercadopago" || datos.pago in DATOS_DE_PAGO) {
            enviarPedido();
            return;
        }

        enviarPorWhatsApp();
    }

    return (
        <>
            <button
                onClick={() => setAbierto(true)}
                className="relative flex h-11 w-11 items-center justify-center text-secondary rounded-full transition-all duration-300 hover:bg-white/8 cursor-pointer"
                aria-label="Abrir carrito"
            >
                <img
                    src="/shop.svg"
                    alt="Carrito de compras"
                    className="w-8 h-8"
                />

                {cantidad > 0 && (
                    <span className="absolute -top-2 -right-2 bg-primary text-secondary text-xs font-bold rounded-full w-5 h-5 flex items-center justify-center">
                        {cantidad}
                    </span>
                )}
            </button>

            {abierto && (
                <div
                    className="fixed inset-0 bg-black/50 z-40"
                    onClick={() => setAbierto(false)}
                />
            )}

            {abierto && (
                <button
                    onClick={() => setAbierto(false)}
                    className="fixed right-4 top-[calc(env(safe-area-inset-top)+2.85rem)] z-70 flex h-11 w-11 items-center justify-center rounded-full text-secondary transition-all duration-300 hover:bg-white/8 md:hidden cursor-pointer"
                    aria-label="Cerrar carrito"
                >
                    <svg
                        xmlns="http://www.w3.org/2000/svg"
                        className="w-6 h-6"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                        strokeWidth={2}
                    >
                        <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            d="M6 18L18 6M6 6l12 12"
                        />
                    </svg>
                </button>
            )}

            <aside
                className={`fixed right-0 top-0 z-50 flex h-full w-full flex-col bg-black text-secondary shadow-2xl transition-transform duration-300 md:max-w-md ${
                    abierto ? "translate-x-0" : "translate-x-full"
                }`}
            >
                <div className="flex min-h-[calc(env(safe-area-inset-top)+6.7rem)] items-end justify-between border-b border-secondary/10 px-6 pb-6 pt-[env(safe-area-inset-top)] md:min-h-0 md:items-center md:px-6 md:py-5">
                    <div className="flex min-w-0 items-center gap-2">
                        {enCheckout && (
                            <button
                                onClick={() => setVista("carrito")}
                                className="-ml-2 flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-secondary/75 transition-all duration-300 hover:bg-white/8 hover:text-secondary"
                                aria-label="Volver al carrito"
                            >
                                <svg
                                    xmlns="http://www.w3.org/2000/svg"
                                    className="w-5 h-5"
                                    fill="none"
                                    viewBox="0 0 24 24"
                                    stroke="currentColor"
                                    strokeWidth={2}
                                >
                                    <path
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                        d="M15 19l-7-7 7-7"
                                    />
                                </svg>
                            </button>
                        )}

                        <h2 className="truncate text-lg font-bold text-secondary">
                            {enCheckout
                                ? "Finalizar compra"
                                : "Carrito de compras"}
                        </h2>
                    </div>

                    <button
                        onClick={() => setAbierto(false)}
                        className="hidden cursor-pointer text-secondary/55 transition-colors duration-300 hover:text-secondary md:inline-flex"
                        aria-label="Cerrar carrito"
                    >
                        <svg
                            xmlns="http://www.w3.org/2000/svg"
                            className="w-6 h-6"
                            fill="none"
                            viewBox="0 0 24 24"
                            stroke="currentColor"
                            strokeWidth={2}
                        >
                            <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                d="M6 18L18 6M6 6l12 12"
                            />
                        </svg>
                    </button>
                </div>

                {enCheckout ? (
                    <CheckoutFormulario
                        items={itemsAPagar}
                        cupon={cupon}
                        errorCupon={errorCupon}
                        validarCupon={validarCupon}
                        sacarCupon={sacarCupon}
                        cotizacion={cotizacion}
                        enviando={enviando}
                        errorEnvio={errorEnvio}
                        datos={datos}
                        errores={errores}
                        actualizarDato={actualizarDato}
                        onSubmit={confirmarCompra}
                        onCancelar={() => setVista("carrito")}
                    />
                ) : (
                    <div
                        data-lenis-prevent
                        className="flex-1 overflow-y-auto px-6 py-4 flex flex-col gap-8"
                    >
                        {items.length === 0 ? (
                            <div className="flex h-full items-center justify-center gap-3 text-secondary/55">
                                <svg
                                    xmlns="http://www.w3.org/2000/svg"
                                    className="w-6 h-6"
                                    fill="none"
                                    viewBox="0 0 24 24"
                                    stroke="currentColor"
                                    strokeWidth={1}
                                >
                                    <path
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                        d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"
                                    />
                                    <line
                                        x1="12"
                                        y1="9"
                                        x2="12"
                                        y2="13"
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                    />
                                    <line
                                        x1="12"
                                        y1="17"
                                        x2="12.01"
                                        y2="17"
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                    />
                                </svg>

                                <p className="text-sm">
                                    El carrito de compras está vacío.
                                </p>
                            </div>
                        ) : (
                            items.map((item) => (
                                <div
                                    key={`${item.slug}-${item.talle}`}
                                    className="flex flex-col gap-s"
                                >
                                    <div className="flex gap-4 items-stretch">
                                        <div
                                            className={`w-24 h-24 rounded-xl overflow-hidden shrink-0 ${item.agotado ? "opacity-40" : ""}`}
                                        >
                                            {item.image ? (
                                                <img
                                                    src={cloudinaryUrl(
                                                        item.image,
                                                        {
                                                            width: 150,
                                                            height: 150,
                                                        }
                                                    )}
                                                    alt={item.name}
                                                    className="object-cover w-full h-full"
                                                />
                                            ) : (
                                                <span className="text-black/50 text-xs">
                                                    Sin img
                                                </span>
                                            )}
                                        </div>

                                        <div className="flex-1 min-w-0 flex flex-col justify-between">
                                            <p className="truncate text-xs font-semibold uppercase text-secondary/45">
                                                {[item.category, item.marca]
                                                    .filter(Boolean)
                                                    .join(" ")}
                                            </p>

                                            <p className="truncate text-sm leading-tight font-semibold text-secondary">
                                                {item.name}
                                                {item.talle
                                                    ? ` (${formatearTalle(item.talle)})`
                                                    : ""}
                                            </p>

                                            {item.agotado && (
                                                <p className="text-xs font-medium text-red-400">
                                                    Ya no está disponible
                                                </p>
                                            )}

                                            <div className="flex items-center justify-between">
                                                <div
                                                    className={`flex w-fit items-center gap-2 rounded-xl border border-secondary/15 px-3 py-1 ${item.agotado ? "invisible" : ""}`}
                                                >
                                                    <button
                                                        onClick={() =>
                                                            restarDelCarrito(
                                                                item.slug,
                                                                item.talle
                                                            )
                                                        }
                                                        disabled={
                                                            item.cantidad <= 1
                                                        }
                                                        className={`flex h-6 w-6 items-center justify-center cursor-pointer leading-none text-secondary/75 transition-colors disabled:cursor-not-allowed disabled:opacity-30 ${item.cantidad > 1 ? "hover:text-primary" : ""}`}
                                                        aria-label="Restar uno"
                                                    >
                                                        <svg
                                                            xmlns="http://www.w3.org/2000/svg"
                                                            className="w-3 h-3"
                                                            fill="none"
                                                            viewBox="0 0 24 24"
                                                            stroke="currentColor"
                                                            strokeWidth={2.5}
                                                        >
                                                            <path
                                                                strokeLinecap="round"
                                                                strokeLinejoin="round"
                                                                d="M20 12H4"
                                                            />
                                                        </svg>
                                                    </button>

                                                    <span className="w-4 text-center text-sm font-semibold text-secondary">
                                                        {item.cantidad}
                                                    </span>

                                                    <button
                                                        onClick={() =>
                                                            agregarAlCarrito({
                                                                slug: item.slug,
                                                                name: item.name,
                                                                marca: item.marca,
                                                                category:
                                                                    item.category,
                                                                image: item.image,
                                                                price: item.price,
                                                                talle: item.talle,
                                                                stock: item.stock,
                                                            })
                                                        }
                                                        disabled={
                                                            item.stock !=
                                                                null &&
                                                            item.cantidad >=
                                                                item.stock
                                                        }
                                                        className={`flex h-6 w-6 items-center justify-center cursor-pointer leading-none text-secondary/75 transition-colors disabled:cursor-not-allowed disabled:opacity-30 ${item.stock == null || item.cantidad < item.stock ? "hover:text-primary" : ""}`}
                                                        aria-label="Sumar uno"
                                                    >
                                                        <svg
                                                            xmlns="http://www.w3.org/2000/svg"
                                                            className="w-3 h-3"
                                                            fill="none"
                                                            viewBox="0 0 24 24"
                                                            stroke="currentColor"
                                                            strokeWidth={2.5}
                                                        >
                                                            <path
                                                                strokeLinecap="round"
                                                                strokeLinejoin="round"
                                                                d="M12 4v16m8-8H4"
                                                            />
                                                        </svg>
                                                    </button>
                                                </div>

                                                <button
                                                    onClick={() => {
                                                        setErrorEnvio("");
                                                        quitarDelCarrito(
                                                            item.slug,
                                                            item.talle
                                                        );
                                                    }}
                                                    className="ml-auto cursor-pointer text-sm text-secondary/65 transition-all duration-300 hover:text-secondary"
                                                    aria-label="Eliminar"
                                                >
                                                    Borrar
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            ))
                        )}
                    </div>
                )}

                {!enCheckout && items.length > 0 && (
                    <div className="flex flex-col gap-3 border-t border-secondary/10 px-6 py-5">
                        <div className="flex flex-col gap-1">
                            <div className="flex items-center justify-between text-xl font-bold text-secondary">
                                <span>Total:</span>

                                <span>{formatearUsd(totalLista)}</span>
                            </div>

                            <p className="text-right text-xs text-secondary/60">
                                (
                                <span className="font-bold">
                                    {formatearUsd(total)}
                                </span>{" "}
                                en efectivo o transferencia)
                            </p>
                        </div>

                        {(errorEnvio || hayAgotados) && (
                            <p
                                role="alert"
                                className="text-sm font-medium text-red-400"
                            >
                                {errorEnvio}{" "}
                                {hayAgotados &&
                                    "Borrá lo que ya no está disponible para seguir."}
                            </p>
                        )}

                        <button
                            onClick={iniciarCompra}
                            disabled={hayAgotados}
                            className="w-full cursor-pointer rounded-xl bg-primary py-3 font-semibold text-secondary transition-all duration-300 hover:bg-primary-accent disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-primary"
                        >
                            Iniciar compra
                        </button>

                        <button
                            onClick={vaciarCarrito}
                            className="cursor-pointer text-center text-xs text-secondary/65 transition-all duration-300 hover:text-secondary"
                        >
                            Vaciar carrito
                        </button>
                    </div>
                )}
            </aside>
        </>
    );
}
