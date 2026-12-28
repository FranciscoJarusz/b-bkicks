import { describe, expect, it } from "vitest";
import {
    emailArrepentimiento,
    emailArrepentimientoRecibido,
    emailComprobante,
    emailPagoConfirmado,
    emailPagoParaRevisar,
    emailPedidoNuevo,
    emailPedidoPagado,
    emailPedidoRecibido,
    emailRecordatorio,
} from "@/utils/emails.js";
import { numeroDePedido } from "@/utils/pedido.js";

const ORIGEN = "https://x.com";

const PEDIDO = {
    id: "3f2a9c1e-1111-4222-8333-944445555666",
    medio_pago: "transferencia",
    cliente: {
        nombre: "Juan Perez",
        email: "juan@mail.com",
        entrega: "envio",
        dni: "30111222",
        direccion: "Av. Siempre Viva 742",
    },
    items: [{ name: "Dunk Low", talle: "10", cantidad: 2 }],
    total_usd: 250,
    total_ars: 375000,
};

describe("recordatorio y arrepentimiento", () => {
    it("el recordatorio dice hasta cuando y como pagar", () => {
        const email = emailRecordatorio(
            { ...PEDIDO, creado: "2026-08-10T15:00:00Z" },
            ORIGEN
        );

        expect(email.texto).toContain("Juan, te guardamos el pedido");
        expect(email.texto).toMatch(/hasta el 11\/0?8, 12:00/);
        expect(email.texto).toContain("bautistabrey");
        expect(email.texto).toContain(`${ORIGEN}/pedido/${PEDIDO.id}`);
    });

    it("el de arrepentimiento va sin productos ni total", () => {
        const datos = {
            nombre: "<b>Ana</b>",
            email: "ana@mail.com",
            telefono: "1122334455",
            pedido: "#3F2A9C1E",
        };
        const dueño = emailArrepentimiento(datos, "A-12345678");
        const cliente = emailArrepentimientoRecibido("A-12345678");

        expect(dueño.texto).toContain("Compra: #3F2A9C1E");
        expect(dueño.html).not.toContain("<b>Ana");
        expect(cliente.asunto).toContain("A-12345678");
        for (const { html, texto } of [dueño, cliente]) {
            expect(texto).not.toContain("Total");
            expect(html).not.toMatch(/undefined|null/);
        }
    });
});

describe("emails al dueño", () => {
    it("el de pago aprobado resume el pedido sin datos sensibles", () => {
        const email = emailPedidoPagado(
            { ...PEDIDO, medio_pago: "mercadopago" },
            ORIGEN
        );

        expect(email.asunto).toContain("Juan Perez");
        expect(email.texto).toContain("- Dunk Low (Talle 10 US) x2");
        expect(email.texto).toContain("Total: $375.000 (USD 250)");
        expect(email.texto).toContain("Entrega: Envío");
        expect(email.texto).toContain("https://x.com/admin");
        for (const contenido of [email.texto, email.html]) {
            expect(contenido).not.toContain("30111222");
            expect(contenido).not.toContain("Siempre Viva");
        }
    });

    it("el de pago para revisar dice cuanto entro y por que no se confirmo", () => {
        const pago = {
            id: 123456,
            currency_id: "ARS",
            transaction_amount: 1000,
        };
        const textos = ["monto", "cancelado", "duplicado"].map(
            (motivo) => emailPagoParaRevisar(PEDIDO, pago, motivo, ORIGEN).texto
        );

        for (const texto of textos) {
            expect(texto).toContain("Pagó: ARS 1.000");
            expect(texto).toContain("#123456");
            expect(texto).not.toContain("undefined");
            expect(texto).not.toContain("30111222");
        }
        expect(textos[0]).toContain("monto no coincide");
        expect(textos[1]).toContain("descartado");
        expect(textos[2]).toContain("ya estaba pagado");
    });

    it("el de pedido nuevo avisa de cada pedido sin datos sensibles", () => {
        const email = emailPedidoNuevo(PEDIDO, ORIGEN);

        expect(email.asunto).toContain("Juan Perez");
        expect(email.texto).toContain("Transferencia ARS");
        expect(email.texto).toContain("comprobante");
        expect(email.texto).toContain("- Dunk Low (Talle 10 US) x2");
        expect(email.texto).toContain("Entrega: Envío");
        expect(email.texto).toContain("https://x.com/admin");
        for (const contenido of [email.texto, email.html]) {
            expect(contenido).not.toContain("30111222");
            expect(contenido).not.toContain("Siempre Viva");
        }
    });

    it("el de pedido nuevo por WhatsApp dice que se coordina por ahi", () => {
        const email = emailPedidoNuevo(
            { ...PEDIDO, medio_pago: "whatsapp" },
            ORIGEN
        );

        expect(email.texto).toContain("Coordinar por WhatsApp");
        expect(email.texto).toContain("Coordiná el pago y la entrega");
        expect(email.texto).not.toContain("comprobante");
    });

    it("el de pedido nuevo con MercadoPago aclara que todavia no se pago", () => {
        const email = emailPedidoNuevo(
            { ...PEDIDO, medio_pago: "mercadopago" },
            ORIGEN
        );

        expect(email.asunto).toContain("todavía sin pagar");
        expect(email.asunto).toContain("Juan Perez");
        expect(email.texto).toContain(
            "te llega otro mail con el pago aprobado"
        );
        expect(email.texto).not.toContain("comprobante");
        expect(email.texto).toContain("https://x.com/admin");
    });

    it("el de comprobante dice el medio y cuanto tiene que haber entrado", () => {
        const email = emailComprobante(PEDIDO, ORIGEN);

        expect(email.texto).toContain("Transferencia ARS");
        expect(email.texto).toContain("Total: $375.000 (USD 250)");
        expect(email.texto).toContain("https://x.com/admin");
    });

    it("en dolares no muestra pesos", () => {
        const email = emailComprobante(
            { ...PEDIDO, medio_pago: "usdt", total_ars: null },
            ORIGEN
        );

        expect(email.texto).toContain("Total: USD 250");
    });
});

describe("emails al cliente", () => {
    it("si paga en la web, lleva el link para pagar y la reserva", () => {
        const email = emailPedidoRecibido(PEDIDO, ORIGEN);

        expect(email.asunto).toBe("Recibimos tu pedido #3F2A9C1E");
        expect(email.texto).toContain("¡Gracias, Juan!");
        expect(email.texto).toContain(`https://x.com/pedido/${PEDIDO.id}`);
        expect(email.texto).toContain("24 horas");
        expect(email.texto).toContain("Alias: bautistabrey");
    });

    it("si paga en efectivo, se coordina por WhatsApp", () => {
        const email = emailPedidoRecibido(
            { ...PEDIDO, medio_pago: "efectivo" },
            ORIGEN
        );

        expect(email.texto).toContain("por WhatsApp");
        expect(email.texto).not.toContain("horas");
    });

    it("el de pago confirmado lleva el numero de pedido", () => {
        const email = emailPagoConfirmado(PEDIDO, ORIGEN);

        expect(email.asunto).toContain(numeroDePedido(PEDIDO));
        expect(email.texto).toContain("¡Pago confirmado!");
    });

    it("escapa lo que escribe el cliente", () => {
        const email = emailPedidoRecibido(
            { ...PEDIDO, cliente: { ...PEDIDO.cliente, nombre: "<b>Ana</b>" } },
            ORIGEN
        );

        expect(email.html).not.toContain("<b>Ana");
        expect(email.html).toContain("&lt;b&gt;Ana");
    });
});
