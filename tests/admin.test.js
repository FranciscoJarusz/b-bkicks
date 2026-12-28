import { describe, expect, it, vi } from "vitest";
import { cambiosDeVariante } from "@/components/admin/lib/variantes.js";

vi.mock("@/lib/supabase.js", () => ({ supabase: {} }));
const { filtrarPedidos } = await import("@/components/admin/lib/pedidos.js");

describe("cambiosDeVariante", () => {
    const original = { stock: 1, precio: 100 };

    it("si solo se toco el precio no manda el stock", () => {
        expect(
            cambiosDeVariante({ stock: 1, precio: "120", _original: original })
        ).toEqual({ cambios: { precio: 120 } });
    });

    it("manda solo lo que quedo distinto", () => {
        expect(cambiosDeVariante({ stock: 1, precio: 100 }).cambios).toEqual(
            {}
        );
        expect(
            cambiosDeVariante({
                stock: "1",
                precio: "100.0",
                _original: original,
            }).cambios
        ).toEqual({});
        expect(
            cambiosDeVariante({ stock: "0", precio: 100, _original: original })
                .cambios
        ).toEqual({ stock: 0 });
    });

    it("un talle sin precio propio puede recibir uno", () => {
        expect(
            cambiosDeVariante({
                stock: 1,
                precio: "0",
                _original: { stock: 1, precio: null },
            }).cambios
        ).toEqual({ precio: 0 });
    });

    it("no guarda un campo vacio, negativo ni medio par", () => {
        for (const stock of ["", "-1", "1.5"]) {
            expect(
                cambiosDeVariante({ stock, precio: 100, _original: original })
                    .error
            ).toBe("Escribí un stock válido.");
        }
    });
});

describe("filtrarPedidos", () => {
    // Anota los metodos que se llaman sobre la consulta.
    function espia() {
        const llamadas = [];
        const consulta = new Proxy(
            {},
            {
                get:
                    (_, metodo) =>
                    (...args) => {
                        llamadas.push([metodo, ...args]);
                        return consulta;
                    },
            }
        );
        return { consulta, llamadas };
    }

    it("los que se coordinan van a por confirmar y no a sin pagar", () => {
        const confirmar = espia();
        filtrarPedidos(confirmar.consulta, "por-confirmar");
        expect(confirmar.llamadas[0][1]).toContain(
            "medio_pago.in.(efectivo,paypal,whatsapp)"
        );

        const sinPagar = espia();
        filtrarPedidos(sinPagar.consulta, "pendiente");
        expect(sinPagar.llamadas).toContainEqual([
            "not",
            "medio_pago",
            "in",
            "(efectivo,paypal,whatsapp)",
        ]);
        // Sin limite de fecha: los viejos no desaparecen.
        expect(sinPagar.llamadas.flat()).not.toContain("creado");
    });
});
