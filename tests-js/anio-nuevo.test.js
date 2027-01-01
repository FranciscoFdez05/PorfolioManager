// Cambio de año (js/core/anio-nuevo.js): el año en curso hereda una sola vez
// las mensualidades y los ingresos recurrentes del anterior.
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

import { cargarScript } from "./cargar.js"

let datos
let guardados

beforeAll(() => {
    cargarScript("js/core/dom.js")
    cargarScript("js/core/shared-utils.js")
    cargarScript("js/finanzas/gastos.js")
    cargarScript("js/finanzas/ingresos.js")
    cargarScript("js/core/anio-nuevo.js")
})

beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date(2027, 0, 1, 12) })
    guardados = []
    window._anioHeredado = ""
    datos = {
        "/api/gastos": { years: ["2026", "2027"] },
        "/api/gastos/2026": {
            mensualidades: [
                { nombre: "Spotify", importe: "11,99 €", frecuencia: "mensual", meses: { diciembre: "11,99 €" } },
                { nombre: "Móvil", financiacionId: "f1", meses: { diciembre: "30,00 €" } }
            ]
        },
        "/api/gastos/2027": { year: "2027", mensualidades: [], months: {}, revision: 0 },
        "/api/ingresos": { years: ["2026", "2027"] },
        "/api/ingresos/2026": {
            recurrentes: [
                { nombre: "Nómina", importe: "1.500,00 €", frecuencia: "mensual", meses: { diciembre: "1.500,00 €" } }
            ]
        },
        "/api/ingresos/2027": { year: "2027", recurrentes: [], months: {}, revision: 0 }
    }
    window.showToast = vi.fn()
    window.Api = {
        get: vi.fn(async (ruta) => structuredClone(datos[ruta])),
        post: vi.fn(async (ruta, cuerpo) => {
            guardados.push([ruta, cuerpo])
            return { ok: true }
        })
    }
})

afterEach(() => vi.useRealTimers())

const guardadoEn = (ruta) => guardados.find(([r]) => r === ruta)?.[1]

describe("prepararAnioEnCurso", () => {
    it("pasa mensualidades y recurrentes, sin las cuotas de deudas, y lo anota", async () => {
        await prepararAnioEnCurso()

        const { mensualidades } = guardadoEn("/api/gastos/2027")
        expect(mensualidades.map((m) => m.nombre)).toEqual(["Spotify"])
        expect(mensualidades[0].meses.enero).toBe("11,99 €")
        expect(guardadoEn("/api/ingresos/2027").recurrentes.map((r) => r.nombre)).toEqual(["Nómina"])
        expect(guardadoEn("/api/settings")).toEqual({ anioHeredado: "2027" })
    })

    it("solo lo hace una vez, también con dos páginas abriéndose a la vez", async () => {
        await Promise.all([prepararAnioEnCurso(), prepararAnioEnCurso()])
        await prepararAnioEnCurso()

        expect(guardados).toHaveLength(3)
    })

    it("completa un año que el Atajo creó con un gasto suelto y conserva ese gasto", async () => {
        const months = { enero: { rows: [{ nombre: "Café" }] } }
        datos["/api/gastos/2027"] = { year: "2027", mensualidades: [], months, revision: 1 }

        await prepararAnioEnCurso()

        expect(guardadoEn("/api/gastos/2027")).toMatchObject({ months, revision: 1 })
        expect(guardadoEn("/api/gastos/2027").mensualidades).toHaveLength(1)
    })

    it("no toca un año que ya tiene mensualidades propias", async () => {
        datos["/api/gastos/2027"].mensualidades = [{ nombre: "Otra" }]

        await prepararAnioEnCurso()

        expect(guardadoEn("/api/gastos/2027")).toBeUndefined()
    })

    it("sin año anterior no crea nada", async () => {
        datos["/api/gastos"].years = ["2027"]
        datos["/api/ingresos"].years = ["2027"]

        await prepararAnioEnCurso()

        expect(guardados.map(([ruta]) => ruta)).toEqual(["/api/settings"])
    })

    it("sin los ajustes cargados no hace nada", async () => {
        window._anioHeredado = undefined
        await prepararAnioEnCurso()
        expect(window.Api.get).not.toHaveBeenCalled()
    })

    it("si falla no lo da por hecho ni impide abrir la página", async () => {
        vi.spyOn(console, "error").mockImplementation(() => {})
        window.Api.post = vi.fn().mockRejectedValue(new Error("409"))

        await expect(prepararAnioEnCurso()).resolves.toBeUndefined()
        expect(window._anioHeredado).toBe("")
    })
})
