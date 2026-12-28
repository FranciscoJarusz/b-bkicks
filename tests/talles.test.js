import { describe, expect, it } from "vitest";
import {
    formatearTalle,
    getGrupoTalle,
    normalizarNombreTalle,
    ordenarTalles,
} from "@/utils/talles.js";

describe("talles", () => {
    it("normaliza mayusculas y tildes", () => {
        expect(normalizarNombreTalle(" única ")).toBe("UNICA");
    });

    it("reparte los talles en grupos", () => {
        expect(getGrupoTalle("10")).toBe("zapatillas");
        expect(getGrupoTalle("9.5 US")).toBe("zapatillas");
        expect(getGrupoTalle("32")).toBe("ropa");
        expect(getGrupoTalle("M")).toBe("ropa");
        expect(getGrupoTalle("Única")).toBe("accesorios");
        expect(getGrupoTalle("7 3/8")).toBe("accesorios");
        for (const talle of ["M/L", "L-XXL", "3XL", "xxxl", "30 - S"]) {
            expect(getGrupoTalle(talle)).toBe("ropa");
        }
    });

    it("muestra el calzado siempre con US", () => {
        expect(formatearTalle("10")).toBe("10 US");
        expect(formatearTalle("10 US")).toBe("10 US");
        expect(formatearTalle("8/8.5 US")).toBe("8/8.5 US");
        expect(formatearTalle("m")).toBe("M");
        expect(formatearTalle("3xl")).toBe("3XL");
        expect(formatearTalle("7 3/8")).toBe("7 3/8");
    });

    it("junta todas las formas de talle unico", () => {
        for (const talle of [
            "O/S",
            "Todos los talles",
            "Talla unica",
            "Talla única",
            "Único talle",
            "One size",
        ]) {
            expect(formatearTalle(talle)).toBe("TALLE ÚNICO");
        }
        expect(getGrupoTalle("TALLE ÚNICO")).toBe("accesorios");
    });

    it("ordena letras primero y numeros de menor a mayor", () => {
        const ordenados = ordenarTalles([
            { nombre: "10 US" },
            { nombre: "9 US" },
            { nombre: "M" },
            { nombre: "S" },
        ]).map((t) => t.nombre);

        expect(ordenados).toEqual(["S", "M", "9 US", "10 US"]);
    });
});
