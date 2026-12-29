// Pruebas de js/core/conceptos.js: qué conceptos son el mismo y qué encuentra el buscador.
import { beforeAll, describe, expect, it } from "vitest"
import { cargarScript } from "./cargar.js"

beforeAll(() => cargarScript("js/core/conceptos.js"))

const juntos = (...conceptos) => new Set(conceptos.map(window.Conceptos.agrupar(conceptos))).size === 1

describe("Conceptos.agrupar", () => {
    it.each([
        ["Nolgruss", "The NolGruss"],
        ["Nol Gruss", "NolGrus"],
        ["Pan Ke Migas", "Pan ke migas"],
        ["Migas", "Migas Centro"],
        ["Peluqueria", "Peluquería"],
        ["Talupo", "Taluspo"],
        ["Monte Capital", "Monte Capitol", "Montre Capital"],
        ["Seguro coche", "1/3 Seguro Coche", "2/3 Seguro coche"],
        // Nombres inventados: no puede depender de conocer la palabra.
        ["Zorblax", "Der Zorblax"],
        ["Zorblax", "Zorblax Quimtown"],
        ["Zorblax", "zorblax.xyz"],
        ["Plim Zorblax", "Plim Zorblax Norte", "Plim Zorblax Norte Alto"]
    ])("une %s y %s", (...conceptos) => expect(juntos(...conceptos)).toBe(true))

    // Ninguno se une con ningún otro.
    it.each([
        [["Pan Ke Migas", "Migas"]],
        [["Criptex BTC", "Criptex ETH", "Criptex ETC"]],
        [["Criptex", "Criptex BTC", "Criptex ETH"]],
        [["Zorblax", "Zorblax AAA", "Zorblax BBB"]],
        [["Zorblax", "Gran Plim Zorblax"]],
        [["Coche", "Luz Coche", "Sello Coche"]],
        [["Cena Taller", "Comida Taller"]],
        [["Regalo Valerio", "Regalo Valeria"]],
        [["Cafe", "Cafeteria"]],
        [["K6 Plan", "K7 Plan"]]
    ])("separa %j", (conceptos) => {
        expect(new Set(conceptos.map(window.Conceptos.agrupar(conceptos))).size).toBe(conceptos.length)
    })

    it("dentro de una familia sigue uniendo las variantes de cada miembro", () => {
        const grupoDe = window.Conceptos.agrupar(["Criptex", "Criptex BTC", "Criptex ETH", "Criptex ETH", "Criptex ETH spot"])
        expect(grupoDe("Criptex ETH spot")).toBe("Criptex ETH")
        expect(grupoDe("Criptex BTC")).toBe("Criptex BTC")
    })

    it("el grupo se llama como la forma más usada", () => {
        const grupoDe = window.Conceptos.agrupar(["The NolGruss", "The NolGruss", "Nolgruss"])
        expect(grupoDe("Nolgruss")).toBe("The NolGruss")
    })

    it("no une en cadena y aguanta vacíos y solo artículos", () => {
        const grupoDe = window.Conceptos.agrupar(["", null, "The", "1/3", "Centro"])
        expect(["", null, "The", "1/3", "Centro"].map(grupoDe)).toEqual(["", "", "The", "1/3", "Centro"])
    })
})

describe("Conceptos.buscar", () => {
    const FILAS = [
        ["Pan ke migas", "Comidas/Cenas | Corriente | 05-03-2026 | 11,25 €"],
        ["Migas", "Comidas/Cenas | Corriente | 10-04-2026 | 22,40 €"],
        ["Migas Centro", "Comidas/Cenas | Corriente | 21-02-2026 | 33,50 €"],
        ["Nolgruss", "Comidas/Cenas | Corriente | 14-05-2026 | 44,10 €"],
        ["The NolGruss", "Comidas/Cenas | Corriente | 19-06-2026 | 12,30 €"],
        ["Criptex BTC", "Inversion | Criptex | 08-07-2026 | 100,00 €"],
        ["Criptex ETH", "Inversion | Criptex | 08-07-2026 | 50,00 €"],
        ["Talupo", "Gasoil | Corriente | 02-08-2026 | 30,00 €"],
        ["Taluspo", "Gasoil | Corriente | 03-08-2026 | 31,00 €"]
    ].map(([concepto, resto]) => ({ concepto, resto }))
    const buscar = (texto) => {
        const visibles = window.Conceptos.buscar(FILAS, texto)
        return FILAS.filter((_f, i) => visibles[i]).map((f) => f.concepto)
    }

    it.each([
        ["nol", ["Nolgruss", "The NolGruss"]],
        ["the nolgruss", ["Nolgruss", "The NolGruss"]],
        ["nol gruss", ["Nolgruss", "The NolGruss"]],
        ["gruss", ["Nolgruss", "The NolGruss"]],
        ["nolkgruss", ["Nolgruss", "The NolGruss"]],
        ["migas", ["Migas", "Migas Centro"]],
        ["pan ke migas", ["Pan ke migas"]],
        ["centro", ["Migas Centro"]],
        ["criptex eth", ["Criptex ETH"]],
        ["btc", ["Criptex BTC"]],
        ["criptex", ["Criptex BTC", "Criptex ETH"]],
        ["talupo", ["Talupo", "Taluspo"]],
        ["gasoil", ["Talupo", "Taluspo"]],
        ["migas corriente", ["Pan ke migas", "Migas", "Migas Centro"]],
        ["11,25", ["Pan ke migas"]],
        ["migas 22,40", ["Migas"]],
        ["14-05", ["Nolgruss"]],
        ["no existe", []]
    ])("«%s»", (texto, esperado) => expect(buscar(texto)).toEqual(esperado))

    it("sin texto salen todas", () => expect(buscar("  ")).toHaveLength(FILAS.length))
})
