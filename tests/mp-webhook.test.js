import { beforeEach, describe, expect, it, vi } from "vitest";

const ID = "3f2a9c1e-1111-4222-8333-944445555666";

// Base, MercadoPago y mails simulados: se prueba que hace el webhook con cada
// combinacion de pedido y pago.
const mundo = vi.hoisted(() => ({
    pedido: {},
    pago: {},
    rpcDevuelve: true,
    updates: [],
    rpc: 0,
    mails: [],
}));

vi.mock("@/lib/mercadopago", () => ({ obtenerPago: async () => mundo.pago }));
vi.mock("@/lib/email", () => ({
    EMAIL_DUEÑO: "tienda@mail.com",
    enviarEmails: async (mails) => {
        mundo.mails.push(...mails);
    },
}));
vi.mock("@/lib/supabase-servidor", () => ({
    supabaseServidor: {
        from: () => ({
            select: () => ({
                eq: () => ({
                    maybeSingle: async () => ({ data: mundo.pedido }),
                }),
            }),
            update: (cambios) => {
                mundo.updates.push(cambios);
                return { eq: async () => ({ error: null }) };
            },
        }),
        rpc: async () => {
            mundo.rpc++;
            return {
                data: mundo.rpcDevuelve ? [mundo.pedido] : [],
                error: null,
            };
        },
    },
}));

import { POST } from "@/pages/api/mp-webhook";

async function avisar() {
    const url = new URL("https://x.com/api/mp-webhook");
    const request = new Request(url, {
        method: "POST",
        body: JSON.stringify({ type: "payment", data: { id: "99" } }),
    });
    return (await POST({ request, url })).status;
}

beforeEach(() => {
    mundo.pedido = {
        id: ID,
        estado: "pendiente",
        medio_pago: "mercadopago",
        cliente: { nombre: "Juan Perez", email: "juan@mail.com" },
        items: [{ name: "Dunk Low", talle: "10", cantidad: 1 }],
        total_usd: 100,
        total_ars: 150000,
        mp_payment_id: null,
        mp_estado: null,
    };
    mundo.pago = {
        id: 99,
        status: "approved",
        currency_id: "ARS",
        transaction_amount: 150000,
        external_reference: ID,
    };
    mundo.rpcDevuelve = true;
    mundo.updates = [];
    mundo.rpc = 0;
    mundo.mails = [];
});

describe("mp-webhook", () => {
    it("un pago correcto confirma el pedido y avisa a los dos", async () => {
        expect(await avisar()).toBe(200);
        expect(mundo.rpc).toBe(1);
        expect(mundo.mails).toHaveLength(2);
    });

    it("un pago de un pedido descartado no lo confirma, pero avisa", async () => {
        mundo.pedido.estado = "cancelado";
        expect(await avisar()).toBe(200);
        expect(mundo.rpc).toBe(0);
        expect(mundo.updates).toEqual([
            { mp_payment_id: "99", mp_estado: "approved" },
        ]);
        expect(mundo.mails).toHaveLength(1);
        expect(mundo.mails[0].asunto).toContain("para revisar");
    });

    it("un pago por menos queda para revisar", async () => {
        mundo.pago.transaction_amount = 1000;
        expect(await avisar()).toBe(200);
        expect(mundo.rpc).toBe(0);
        expect(mundo.mails[0].clave).toBe("revisar-99");
    });

    it("un aviso repetido del mismo pago no manda nada", async () => {
        Object.assign(mundo.pedido, {
            estado: "pagado",
            mp_payment_id: "99",
            mp_estado: "approved",
        });
        expect(await avisar()).toBe(200);
        expect(mundo.rpc).toBe(0);
        expect(mundo.mails).toHaveLength(0);
    });

    it("un segundo pago avisa sin pisar el que cerro el pedido", async () => {
        Object.assign(mundo.pedido, {
            estado: "pagado",
            mp_payment_id: "50",
            mp_estado: "approved",
        });
        expect(await avisar()).toBe(200);
        expect(mundo.updates).toEqual([]);
        expect(mundo.mails).toHaveLength(1);
    });

    it("un rechazo tardio no pisa el pago aprobado", async () => {
        Object.assign(mundo.pedido, {
            estado: "pagado",
            mp_payment_id: "50",
            mp_estado: "approved",
        });
        mundo.pago.status = "rejected";
        expect(await avisar()).toBe(200);
        expect(mundo.updates).toEqual([]);
        expect(mundo.mails).toHaveLength(0);
    });

    it("si el pedido cambio en el medio, pide que MercadoPago reintente", async () => {
        mundo.rpcDevuelve = false;
        expect(await avisar()).toBe(500);
        expect(mundo.mails).toHaveLength(0);
    });
});
