import { describe, expect, it } from "vitest";
import {
    DATOS_INICIALES,
    MEDIOS_A_COORDINAR,
    MEDIOS_DE_PAGO,
    armarMensajePedido,
    calcularTotales,
    pedidoVencido,
    validarCheckout,
} from "@/utils/pedido.js";
import { aplicarPreciosActuales } from "@/utils/carrito.js";

const ITEMS = [
    { slug: "dunk", name: "Dunk Low", talle: "10", price: 1000, cantidad: 2 },
    { slug: "tee", name: "Tee", talle: "M", price: 99, cantidad: 1 },
];

const DATOS_COMPLETOS = {
    ...DATOS_INICIALES,
    nombre: "Juan Perez",
    telefono: "11 5555 4444",
    email: "juan@mail.com",
    entrega: "coordinar",
};

const ENVIO = {
    entrega: "envio",
    direccion: "Av. Siempre Viva 742",
    localidad: "Ituzaingó",
    provincia: "Buenos Aires",
    codigoPostal: "1714",
    dni: "30111222",
};

describe("calcularTotales", () => {
    it("sin medio de pago elegido vale el precio de lista", () => {
        const totales = calcularTotales(ITEMS, "");
        expect(totales.total).toBe(2099);
        expect(totales.totalLista).toBe(1250 * 2 + 124);
        expect(totales.totalAPagar).toBe(totales.totalLista);
    });

    it("efectivo y transferencia pagan el precio con descuento", () => {
        expect(calcularTotales(ITEMS, "efectivo").totalAPagar).toBe(2099);
        expect(calcularTotales(ITEMS, "transferencia").totalAPagar).toBe(2099);
    });

    it("MercadoPago paga el precio de lista", () => {
        expect(calcularTotales(ITEMS, "mercadopago").totalAPagar).toBe(2624);
    });

    it("transferencia en dolares, efectivo y USDT pagan el precio con descuento", () => {
        for (const medio of ["transferencia-usd", "efectivo", "usdt"]) {
            expect(calcularTotales(ITEMS, medio).totalAPagar).toBe(2099);
        }
    });

    it("convierte a pesos solo los medios en ARS y solo con cotizacion", () => {
        expect(calcularTotales(ITEMS, "mercadopago", 1500).totalARS).toBe(
            2624 * 1500
        );
        expect(calcularTotales(ITEMS, "transferencia", 1500).totalARS).toBe(
            2099 * 1500
        );
        expect(calcularTotales(ITEMS, "usdt", 1500).totalARS).toBeNull();
        expect(calcularTotales(ITEMS, "mercadopago").totalARS).toBeNull();
    });

    it("PayPal se ofrece y paga el precio de lista, como tarjeta", () => {
        expect(MEDIOS_DE_PAGO.some((m) => m.id === "paypal")).toBe(true);
        expect(calcularTotales(ITEMS, "paypal").totalAPagar).toBe(
            calcularTotales(ITEMS, "mercadopago").totalAPagar
        );
    });

    it("coordinar por WhatsApp se ofrece y paga el precio de lista", () => {
        expect(MEDIOS_DE_PAGO.some((m) => m.id === "whatsapp")).toBe(true);
        expect(calcularTotales(ITEMS, "whatsapp").totalAPagar).toBe(
            calcularTotales(ITEMS, "paypal").totalAPagar
        );
    });
});

describe("validarCheckout", () => {
    it("pide los datos obligatorios", () => {
        expect(Object.keys(validarCheckout(DATOS_INICIALES)).sort()).toEqual(
            ["email", "entrega", "nombre", "pago", "telefono"].sort()
        );
    });

    it("no deja pagar en pesos sin cotizacion", () => {
        const datos = { ...DATOS_COMPLETOS, pago: "mercadopago" };
        expect(Object.keys(validarCheckout(datos, null))).toEqual(["pago"]);
        expect(validarCheckout(datos, 1500)).toEqual({});
        expect(validarCheckout({ ...datos, pago: "usdt" }, null)).toEqual({});
    });

    it("coordinando la entrega no pide domicilio ni DNI", () => {
        expect(
            validarCheckout({ ...DATOS_COMPLETOS, pago: "efectivo" })
        ).toEqual({});
    });

    it("con envio pide domicilio completo, DNI y codigo postal validos", () => {
        const errores = validarCheckout({
            ...DATOS_COMPLETOS,
            pago: "efectivo",
            entrega: "envio",
            dni: "123",
            codigoPostal: "B1714XYZ",
        });
        expect(Object.keys(errores).sort()).toEqual([
            "direccion",
            "dni",
            "localidad",
            "provincia",
        ]);
    });

    it("la provincia tiene que ser una de la lista", () => {
        const envio = { ...DATOS_COMPLETOS, ...ENVIO, pago: "efectivo" };
        expect(validarCheckout(envio)).toEqual({});
        expect(
            Object.keys(validarCheckout({ ...envio, provincia: "Montevideo" }))
        ).toEqual(["provincia"]);
    });
});

describe("armarMensajePedido", () => {
    it("lista los productos y el total del medio de pago elegido", () => {
        const mensaje = armarMensajePedido(ITEMS, {
            ...DATOS_COMPLETOS,
            pago: "mercadopago",
        });

        expect(mensaje).toContain(
            "*Dunk Low* (Talle: *10 US*) *x2* — *USD 2.500*"
        );
        expect(mensaje).toContain("*Total: USD 2.624*");
        expect(mensaje).toContain("*Medio de pago:* Mercado Pago");
        expect(mensaje).not.toContain("DNI");
    });

    it("con un medio en pesos agrega el total convertido", () => {
        const mensaje = armarMensajePedido(
            ITEMS,
            { ...DATOS_COMPLETOS, pago: "transferencia" },
            1500
        );
        expect(mensaje).toContain("*Total: USD 2.099*");
        expect(mensaje).toContain(
            "*Total en pesos: $3.148.500* (dólar a $1.500)"
        );
    });

    it("con envio lleva el domicilio completo", () => {
        const mensaje = armarMensajePedido(ITEMS, {
            ...DATOS_COMPLETOS,
            ...ENVIO,
            pago: "efectivo",
        });
        expect(mensaje).toContain("*Dirección:* Av. Siempre Viva 742");
        expect(mensaje).toContain("*Localidad:* Ituzaingó, Buenos Aires");
    });

    it("lleva el numero de pedido si se llego a guardar", () => {
        const datos = { ...DATOS_COMPLETOS, pago: "efectivo" };
        const id = "1a2b3c4d-0000-4000-8000-000000000000";

        expect(armarMensajePedido(ITEMS, datos, null, id)).toContain(
            "*Pedido #1A2B3C4D de la tienda online:*"
        );
        expect(armarMensajePedido(ITEMS, datos)).toContain("*Nuevo pedido");
    });

    it("con efectivo usa el precio con descuento", () => {
        const mensaje = armarMensajePedido(ITEMS, {
            ...DATOS_COMPLETOS,
            pago: "efectivo",
        });
        expect(mensaje).toContain("*Total: USD 2.099*");
    });
});

describe("pedidoVencido", () => {
    const ahora = new Date("2026-12-28T12:00:00Z");
    const pedido = {
        estado: "pendiente",
        medio_pago: "transferencia",
        comprobante_subido: null,
        creado: "2026-12-27T11:00:00Z",
    };

    it("vence una transferencia sin comprobante pasadas las 24 horas", () => {
        expect(pedidoVencido(pedido, ahora)).toBe(true);
        expect(
            pedidoVencido({ ...pedido, creado: "2026-12-27T13:00:00Z" }, ahora)
        ).toBe(false);
    });

    it("no vence si ya pago, si subio el comprobante o si se coordina", () => {
        for (const cambio of [
            { estado: "pagado" },
            { comprobante_subido: "2026-12-27T12:00:00Z" },
            { medio_pago: "efectivo" },
            { medio_pago: "mercadopago" },
        ]) {
            expect(pedidoVencido({ ...pedido, ...cambio }, ahora)).toBe(false);
        }
    });

    it("los medios a coordinar son los que no se pagan en la web", () => {
        expect(MEDIOS_A_COORDINAR).toEqual(["efectivo", "paypal", "whatsapp"]);
    });
});

describe("aplicarPreciosActuales", () => {
    const carrito = [
        { slug: "dunk", talle: "10", price: 1000, stock: 5, cantidad: 3 },
    ];

    it("actualiza el precio y recorta la cantidad al stock", () => {
        expect(
            aplicarPreciosActuales(carrito, [
                {
                    slug: "dunk",
                    talle: "10",
                    existe: true,
                    price: 1100,
                    stock: 2,
                },
            ])
        ).toEqual([
            {
                slug: "dunk",
                talle: "10",
                price: 1100,
                enOferta: false,
                stock: 2,
                cantidad: 2,
            },
        ]);
    });

    it("devuelve null si no cambio nada", () => {
        expect(
            aplicarPreciosActuales(carrito, [
                {
                    slug: "dunk",
                    talle: "10",
                    existe: true,
                    price: 1000,
                    stock: 5,
                },
            ])
        ).toBeNull();
        expect(aplicarPreciosActuales(carrito, [])).toBeNull();
    });

    it("marca lo que se agoto o ya no existe, y lo desmarca si vuelve", () => {
        const base = { slug: "dunk", talle: "10" };
        const [agotado] = aplicarPreciosActuales(carrito, [
            { ...base, existe: true, price: 1000, stock: 0 },
        ]);
        expect(agotado).toEqual({ ...carrito[0], stock: 0, agotado: true });

        const borrado = { ...base, existe: false };
        expect(aplicarPreciosActuales(carrito, [borrado])).toEqual([agotado]);
        // Ya estaba marcado: no hay nada que guardar.
        expect(aplicarPreciosActuales([agotado], [borrado])).toBeNull();

        const [repuesto] = aplicarPreciosActuales(
            [agotado],
            [{ ...base, existe: true, price: 1000, stock: 5 }]
        );
        expect(repuesto).toEqual({ ...carrito[0], enOferta: false });
        expect(repuesto).not.toHaveProperty("agotado");
    });
});
