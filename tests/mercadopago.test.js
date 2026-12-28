import { describe, expect, it } from "vitest";
import {
    evaluarPago,
    itemsDePreferencia,
    totalDePreferencia,
    vigenciaDePreferencia,
} from "@/utils/mercadopago.js";

const ITEMS = [
    { slug: "dunk", name: "Dunk Low", talle: "10", price: 100, cantidad: 2 },
    { slug: "tee", name: "Tee", talle: null, price: 40, cantidad: 1 },
];

describe("itemsDePreferencia", () => {
    it("cobra el precio de lista en pesos, redondeado por unidad", () => {
        const items = itemsDePreferencia(ITEMS, 1500.4);

        expect(items[0]).toMatchObject({
            id: "dunk",
            quantity: 2,
            // 100 * 1.25 = 125 USD -> 125 * 1500.4 = 187550
            unit_price: 187550,
            currency_id: "ARS",
        });
        expect(items[0].title).toBe("Dunk Low (Talle 10 US)");
        expect(items[1].title).toBe("Tee");
    });

    it("el total es lo que suma MercadoPago", () => {
        const items = itemsDePreferencia(ITEMS, 1500);
        expect(totalDePreferencia(items)).toBe(125 * 1500 * 2 + 50 * 1500);
    });
});

describe("vigenciaDePreferencia", () => {
    it("vence a las horas pedidas, en hora argentina", () => {
        const ahora = Date.parse("2026-12-28T15:00:00.000Z");
        expect(vigenciaDePreferencia(24, ahora)).toEqual({
            expires: true,
            expiration_date_from: "2026-12-28T11:59:00.000-03:00",
            expiration_date_to: "2026-12-29T12:00:00.000-03:00",
        });
    });
});

describe("evaluarPago", () => {
    const PEDIDO = {
        estado: "pendiente",
        total_ars: "150000",
        mp_payment_id: null,
    };
    const PAGO = {
        id: 99,
        status: "approved",
        currency_id: "ARS",
        transaction_amount: 150000,
    };

    it("confirma un pago aprobado por el total", () => {
        expect(evaluarPago(PEDIDO, PAGO)).toEqual({ accion: "confirmar" });
    });

    it("ignora los que no entraron", () => {
        for (const status of ["rejected", "pending", "refunded"]) {
            expect(evaluarPago(PEDIDO, { ...PAGO, status }).accion).toBe(
                "ignorar"
            );
        }
    });

    it("manda a revisar un pago por menos o en otra moneda", () => {
        const revisar = { accion: "revisar", motivo: "monto" };
        expect(
            evaluarPago(PEDIDO, { ...PAGO, transaction_amount: 149999 })
        ).toEqual(revisar);
        expect(evaluarPago(PEDIDO, { ...PAGO, currency_id: "USD" })).toEqual(
            revisar
        );
    });

    it("manda a revisar el pago de un pedido descartado", () => {
        expect(evaluarPago({ ...PEDIDO, estado: "cancelado" }, PAGO)).toEqual({
            accion: "revisar",
            motivo: "cancelado",
        });
    });

    it("con el pedido pagado, distingue un aviso repetido de otro pago", () => {
        const pagado = { ...PEDIDO, estado: "pagado", mp_payment_id: "99" };
        expect(evaluarPago(pagado, PAGO)).toEqual({ accion: "ignorar" });
        expect(evaluarPago(pagado, { ...PAGO, id: 100 })).toEqual({
            accion: "revisar",
            motivo: "duplicado",
        });
    });
});
