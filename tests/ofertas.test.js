import { describe, expect, it, vi } from "vitest";
import {
    aplicarCupon,
    aplicarDescuento,
    diaDe,
    finDelDia,
    normalizarCodigo,
    ofertaVigente,
} from "@/utils/ofertas.js";
import {
    precioAntesDelTalle,
    precioDeLista,
    precioDelTalle,
} from "@/utils/precios.js";
import { DATOS_INICIALES, armarMensajePedido } from "@/utils/pedido.js";

const filas = vi.hoisted(() => ({ data: [] }));
vi.mock("@/lib/supabase.js", () => ({
    supabase: {
        from: () => ({
            select: () => ({
                order: async () => ({ data: filas.data, error: null }),
            }),
        }),
    },
}));

describe("aplicarDescuento", () => {
    it("redondea a dolares enteros y no baja de 1", () => {
        expect(aplicarDescuento(100, 20)).toBe(80);
        expect(aplicarDescuento(99, 15)).toBe(84);
        expect(aplicarDescuento(1, 90)).toBe(1);
    });

    it("sin descuento deja el precio como esta, tambien si no esta cargado", () => {
        expect(aplicarDescuento(99.5, 0)).toBe(99.5);
        expect(aplicarDescuento(0, 20)).toBe(0);
    });
});

describe("ofertaVigente", () => {
    const ahora = new Date("2026-12-28T12:00:00-03:00");

    it("vale hasta el final del dia elegido", () => {
        const oferta = (dia) => ({
            oferta_porcentaje: 20,
            oferta_hasta: finDelDia(dia),
        });
        expect(ofertaVigente(oferta("2026-12-28"), ahora)).toBe(20);
        expect(ofertaVigente(oferta("2026-12-27"), ahora)).toBe(0);
        expect(ofertaVigente(oferta(""), ahora)).toBe(20);
        expect(ofertaVigente({ oferta_porcentaje: null }, ahora)).toBe(0);
    });

    it("la fecha guardada vuelve al mismo dia en el formulario", () => {
        expect(diaDe(new Date(finDelDia("2026-12-31")).toISOString())).toBe(
            "2026-12-31"
        );
        expect(diaDe(null)).toBe("");
    });
});

describe("aplicarCupon", () => {
    const items = [
        { name: "Dunk", price: 100, cantidad: 1 },
        { name: "Tee", price: 80, cantidad: 1, enOferta: true },
    ];

    it("no se suma a lo que ya esta en oferta", () => {
        const precios = aplicarCupon(items, { porcentaje: 10 }).map(
            (i) => i.price
        );
        expect(precios).toEqual([90, 80]);
        expect(aplicarCupon(items, null)).toBe(items);
    });

    it("el codigo va en el mensaje de WhatsApp", () => {
        const cupon = { codigo: "VERANO10", porcentaje: 10 };
        const mensaje = armarMensajePedido(
            aplicarCupon(items, cupon),
            { ...DATOS_INICIALES, entrega: "coordinar", pago: "efectivo" },
            null,
            null,
            cupon
        );
        expect(mensaje).toContain("*Total: USD 170*");
        expect(mensaje).toContain("*Código:* VERANO10 (-10%)");
    });

    it("normaliza lo que escribe el cliente", () => {
        expect(normalizarCodigo("  verano-10 ")).toBe("VERANO10");
    });
});

describe("productos en oferta y archivados", () => {
    const fila = {
        nombre: "Dunk",
        precio_base: 100,
        producto_imagen: [],
        producto_talle: [
            { stock: 1, precio: 100, talle: { nombre: "9" } },
            { stock: 1, precio: 150, talle: { nombre: "10" } },
        ],
    };

    it("el precio que se cobra ya viene rebajado y guarda el de antes", async () => {
        filas.data = [
            { ...fila, id_producto: 3, oferta_porcentaje: 20 },
            { ...fila, id_producto: 2, archivado: true },
            { ...fila, id_producto: 1, archivado: true },
        ];
        const { getProductosAgrupados, paraCatalogo } =
            await import("@/utils/productos.js");
        const productos = await getProductosAgrupados();

        expect(productos).toHaveLength(1);
        const [dunk] = productos;
        // El link no cambia aunque los del mismo nombre esten archivados.
        expect(dunk.slug).toBe("dunk-3");
        expect([dunk.price, dunk.priceMax, dunk.precioAntes]).toEqual([
            80, 120, 100,
        ]);
        expect(precioDelTalle(dunk, "10")).toBe(120);
        expect(precioAntesDelTalle(dunk, "10")).toBe(150);
        expect(precioDeLista(precioDelTalle(dunk, "9"))).toBe(100);
        expect(paraCatalogo(productos)[0].oferta).toBe(20);
    });
});
