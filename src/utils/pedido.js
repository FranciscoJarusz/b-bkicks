// Logica del checkout que no depende de React: totales, validacion y el
// mensaje que se manda por WhatsApp.

import { formatearTalle } from "@/utils/talles.js";
import { formatearUsd, precioDeLista } from "@/utils/precios.js";
import { DATOS_DE_PAGO, HORAS_RESERVA, RECARGO_PAYPAL } from "@/config.js";

/**
 * `precio`: "lista" es el precio general (con recargo) y "base" el de
 * descuento. `moneda`: en que se paga; los precios de la tienda estan en USD,
 * asi que "ARS" es lo unico que necesita cotizacion. `recargo`: extra sobre
 * el precio de lista. Los ids se guardan en el borrador del checkout: no
 * renombrar los que ya existen.
 */
const TODOS_LOS_MEDIOS = [
    {
        id: "mercadopago",
        icono: "💳",
        label: "Mercado Pago",
        aclaracion: "(cuotas)",
        precio: "lista",
        moneda: "ARS",
    },
    {
        id: "transferencia",
        icono: "🏦",
        label: "Transferencia ARS",
        precio: "base",
        moneda: "ARS",
    },
    {
        id: "transferencia-usd",
        icono: "🏦",
        label: "Transferencia USD",
        precio: "base",
        moneda: "USD",
    },
    {
        id: "efectivo",
        icono: "💵",
        label: "Efectivo",
        precio: "base",
        moneda: "USD",
    },
    {
        id: "usdt",
        icono: "🪙",
        label: "USDT",
        precio: "base",
        moneda: "USD",
    },
    {
        id: "paypal",
        icono: "🅿️",
        label: "PayPal",
        precio: "lista",
        moneda: "USD",
        recargo: RECARGO_PAYPAL,
    },
    {
        // El medio de pago se arregla por WhatsApp: precio de lista, sin
        // descuento, hasta que se acuerde.
        id: "whatsapp",
        icono: "💬",
        label: "Coordinar por WhatsApp",
        precio: "lista",
        moneda: "USD",
    },
];

// PayPal se oculta poniendo RECARGO_PAYPAL en null.
export const MEDIOS_DE_PAGO = TODOS_LOS_MEDIOS.filter(
    (medio) => medio.id !== "paypal" || RECARGO_PAYPAL != null
);

export function getMedioDePago(id) {
    return MEDIOS_DE_PAGO.find((medio) => medio.id === id);
}

/**
 * Los que no se pagan en la web: ni MercadoPago ni los que tienen datos para
 * transferir. Hay que arreglar el pago con el cliente por WhatsApp.
 */
export const MEDIOS_A_COORDINAR = TODOS_LOS_MEDIOS.map(({ id }) => id).filter(
    (id) => id !== "mercadopago" && !(id in DATOS_DE_PAGO)
);

export const PROVINCIAS = [
    "Buenos Aires",
    "CABA",
    "Catamarca",
    "Chaco",
    "Chubut",
    "Córdoba",
    "Corrientes",
    "Entre Ríos",
    "Formosa",
    "Jujuy",
    "La Pampa",
    "La Rioja",
    "Mendoza",
    "Misiones",
    "Neuquén",
    "Río Negro",
    "Salta",
    "San Juan",
    "San Luis",
    "Santa Cruz",
    "Santa Fe",
    "Santiago del Estero",
    "Tierra del Fuego",
    "Tucumán",
];

export const ENTREGAS = [
    { id: "envio", label: "Envío" },
    { id: "coordinar", label: "Coordinar entrega" },
];

export const DATOS_INICIALES = {
    nombre: "",
    telefono: "",
    email: "",
    entrega: "",
    direccion: "",
    localidad: "",
    provincia: "",
    codigoPostal: "",
    dni: "",
    pago: "",
    // Codigo de descuento. No es un dato del cliente: se guarda en el borrador
    // para no pedirlo de nuevo si vuelve atras.
    cupon: "",
};

/**
 * Como en las cards: el precio general es el de lista y el de efectivo o
 * transferencia es el descuento. El total del pedido sigue al medio de pago
 * elegido; mientras no hay uno elegido vale el de lista.
 *
 * @param {{ price: number, cantidad: number }[]} items
 * @param {string} pago id de MEDIOS_DE_PAGO, o "" si todavia no eligio
 * @param {number | null} [cotizacion] pesos por dolar, para los medios en ARS
 */
export function calcularTotales(items, pago, cotizacion = null) {
    const medio = getMedioDePago(pago);

    const precioSegunPago = (item) => {
        if (medio?.precio === "base") return item.price;

        const lista = precioDeLista(item.price);
        return medio?.recargo ? Math.round(lista * (1 + medio.recargo)) : lista;
    };

    const total = items.reduce((acc, i) => acc + i.price * i.cantidad, 0);
    const totalLista = items.reduce(
        (acc, i) => acc + precioDeLista(i.price) * i.cantidad,
        0
    );
    const totalAPagar = items.reduce(
        (acc, i) => acc + precioSegunPago(i) * i.cantidad,
        0
    );

    return {
        /** Total en efectivo o transferencia. */
        total,
        totalLista,
        totalAPagar,
        /** El total en pesos, solo si el medio es en ARS y hay cotizacion. */
        totalARS:
            medio?.moneda === "ARS" && cotizacion
                ? Math.round(totalAPagar * cotizacion)
                : null,
        precioSegunPago,
    };
}

/**
 * @param {object} datos
 * @param {number | null} [cotizacion] sin ella no se puede cobrar en pesos
 * @returns los errores por campo; vacio si el formulario esta completo.
 */
export function validarCheckout(datos, cotizacion = true) {
    const errores = {};

    if (!datos.nombre.trim()) {
        errores.nombre = "Ingresá tu nombre completo.";
    }

    const telefono = datos.telefono.replace(/\D/g, "");
    if (!telefono) {
        errores.telefono = "Ingresá tu teléfono.";
    } else if (telefono.length < 8) {
        errores.telefono = "El teléfono no parece válido.";
    }

    const email = datos.email.trim();
    if (!email) {
        errores.email = "Ingresá tu email.";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        errores.email = "El email no parece válido.";
    }

    if (!datos.entrega) {
        errores.entrega = "Elegí cómo querés recibir el pedido.";
    }

    // Coordinando la entrega no hace falta ninguno de estos datos.
    if (datos.entrega === "envio") {
        if (!datos.direccion.trim()) {
            errores.direccion = "Ingresá tu dirección de envío.";
        }

        if (!datos.localidad.trim()) {
            errores.localidad = "Ingresá tu localidad.";
        }

        if (!PROVINCIAS.includes(datos.provincia)) {
            errores.provincia = "Elegí tu provincia.";
        }

        const dni = datos.dni.replace(/\D/g, "");
        if (!dni) {
            errores.dni = "Ingresá tu DNI.";
        } else if (dni.length < 7 || dni.length > 8) {
            errores.dni = "El DNI no parece válido.";
        }

        const codigoPostal = datos.codigoPostal.trim();
        if (!codigoPostal) {
            errores.codigoPostal = "Ingresá tu código postal.";
            // Sirven tanto el viejo (1714) como el actual (B1714XYZ).
        } else if (!/^[A-Za-z]?\d{4}[A-Za-z]{0,3}$/.test(codigoPostal)) {
            errores.codigoPostal = "El código postal no parece válido.";
        }
    }

    if (!datos.pago) {
        errores.pago = "Elegí un medio de pago.";
    } else if (getMedioDePago(datos.pago)?.moneda === "ARS" && !cotizacion) {
        errores.pago =
            "No pudimos obtener la cotización del dólar. Probá de nuevo o elegí otro medio de pago.";
    }

    return errores;
}

/** Como se nombra un pedido en la web, los mails y WhatsApp: "1A2B3C4D". */
export function numeroDePedido(pedido) {
    return pedido.id.slice(0, 8).toUpperCase();
}

/** Hasta cuando se guarda un pedido que se paga por transferencia o cripto. */
export function venceReserva(pedido) {
    return new Date(
        new Date(pedido.creado).getTime() + HORAS_RESERVA * 60 * 60 * 1000
    );
}

/**
 * Una transferencia que no llego a tiempo. El monto en pesos se calculo con el
 * dolar de ese dia: pasado el plazo no se puede pagar sin volver a acordarlo.
 * Con el comprobante subido ya pago, asi que no vence.
 */
export function pedidoVencido(pedido, ahora = new Date()) {
    return (
        pedido.estado === "pendiente" &&
        pedido.medio_pago in DATOS_DE_PAGO &&
        !pedido.comprobante_subido &&
        venceReserva(pedido) < ahora
    );
}

/**
 * @param {object[]} items
 * @param {object} datos
 * @param {number | null} [cotizacion]
 * @param {string | null} [idPedido] si no se pudo guardar va sin numero
 * @param {{ codigo: string, porcentaje: number } | null} [cupon] ya aplicado a
 *   los precios de los items
 */
export function armarMensajePedido(
    items,
    datos,
    cotizacion = null,
    idPedido = null,
    cupon = null
) {
    const { totalAPagar, totalARS, precioSegunPago } = calcularTotales(
        items,
        datos.pago,
        cotizacion
    );

    const lineas = items.map(
        (i) =>
            `- *${i.name}*${i.talle ? ` (Talle: *${formatearTalle(i.talle)}*)` : ""} *x${i.cantidad}* — *${formatearUsd(precioSegunPago(i) * i.cantidad)}*`
    );

    const medioDePago = getMedioDePago(datos.pago)?.label;
    const entrega = ENTREGAS.find((e) => e.id === datos.entrega)?.label;

    const misDatos = [
        `- *Nombre:* ${datos.nombre.trim()}`,
        `- *Teléfono:* ${datos.telefono.trim()}`,
        `- *Email:* ${datos.email.trim()}`,
        `- *Entrega:* ${entrega}`,
        // Coordinando la entrega estos datos no se piden.
        ...(datos.entrega === "envio"
            ? [
                  `- *Dirección:* ${datos.direccion.trim()}`,
                  `- *Localidad:* ${datos.localidad.trim()}, ${datos.provincia}`,
                  `- *Código postal:* ${datos.codigoPostal.trim().toUpperCase()}`,
                  `- *DNI:* ${datos.dni.trim()}`,
              ]
            : []),
        `- *Medio de pago:* ${medioDePago}`,
        ...(cupon
            ? [`- *Código:* ${cupon.codigo} (-${cupon.porcentaje}%)`]
            : []),
    ];

    return (
        (idPedido
            ? `*Pedido #${numeroDePedido({ id: idPedido })} de la tienda online:*\n\n`
            : `*Nuevo pedido a través de la tienda online:*\n\n`) +
        `¡Hola B&B KICKS! Acabo de elegir estos productos en la web:\n\n` +
        lineas.join("\n") +
        `\n\n*Total: ${formatearUsd(totalAPagar)}*` +
        (totalARS
            ? `\n*Total en pesos: $${totalARS.toLocaleString("es-AR")}* (dólar a $${cotizacion.toLocaleString("es-AR")})`
            : "") +
        `\n\n*Mis datos:*\n\n` +
        misDatos.join("\n")
    );
}

/** "$585.000 (USD 375)" si se paga en pesos, "USD 375" si en dolares. */
export function formatearTotalPedido(pedido) {
    const usd = formatearUsd(pedido.total_usd);
    return pedido.total_ars
        ? `$${Number(pedido.total_ars).toLocaleString("es-AR")} (${usd})`
        : usd;
}
