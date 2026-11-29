// Rendimiento de los gráficos de evolución de Métricas (js/analisis/metricas-evolucion.js).
//
// Con rangos largos la línea recibía ~23.000 snapshots y tardaba más de 8 s en
// dibujarse, y cada cambio de línea a velas o de temporalidad volvía a pedir los
// mismos datos. Se comprueba la reducción de puntos para la línea (sin perder picos,
// el primero ni el último) y que el historial se reutiliza durante un rato.
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest"

import { cargarScript } from "./cargar.js"

beforeAll(() => {
    globalThis.getChartPref = (_clave, porDefecto) => porDefecto
    globalThis.setChartPref = () => {}
    globalThis.uiLocale = () => "es-ES"
    cargarScript("js/analisis/metricas-velas.js")
    cargarScript("js/analisis/metricas-evolucion.js")
})

afterEach(() => {
    vi.unstubAllGlobals()
    vi.useRealTimers()
    _mHistorialCache.clear()
})

describe("mReducirPuntos", () => {
    const serie = (n) => Array.from({ length: n }, (_, i) => ({ ts: i, v: 100 + Math.sin(i / 50) * 10 }))

    it("deja igual una serie que ya cabe", () => {
        const puntos = serie(10)
        expect(mReducirPuntos(puntos, 1000)).toBe(puntos)
    })

    it("reduce a como mucho unos `maximo` puntos y conserva el primero y el último", () => {
        const puntos = serie(23000)
        const reducidos = mReducirPuntos(puntos, 1000, (p) => p.v)
        expect(reducidos.length).toBeLessThanOrEqual(1002)
        expect(reducidos[0]).toBe(puntos[0])
        expect(reducidos[reducidos.length - 1]).toBe(puntos[puntos.length - 1])
    })

    it("no pierde un pico aislado al buscar extremos", () => {
        const puntos = serie(23000)
        puntos[12345] = { ts: 12345, v: 9999 }
        puntos[5000] = { ts: 5000, v: -50 }
        const reducidos = mReducirPuntos(puntos, 1000, (p) => p.v)
        expect(reducidos).toContain(puntos[12345])
        expect(reducidos).toContain(puntos[5000])
    })

    it("mantiene el orden de fechas", () => {
        const reducidos = mReducirPuntos(serie(5000), 500, (p) => p.v)
        const ordenados = [...reducidos].sort((a, b) => a.ts - b.ts)
        expect(reducidos).toEqual(ordenados)
    })

    it("sin función de valor se queda con el último de cada tramo", () => {
        const reducidos = mReducirPuntos(serie(3000), 300)
        expect(reducidos.length).toBeLessThanOrEqual(301)
        expect(reducidos[1].ts).toBe(9)
    })
})

describe("mPedirHistorial", () => {
    const respuesta = (cuerpo) => ({ json: async () => cuerpo })

    it("reutiliza la respuesta de la misma URL durante un minuto", async () => {
        vi.useFakeTimers({ toFake: ["Date"] })
        const pedir = vi.fn(async () => respuesta({ data: [1] }))
        vi.stubGlobal("fetch", pedir)

        await mPedirHistorial("/api/portfolio/history?range=3M")
        await mPedirHistorial("/api/portfolio/history?range=3M")
        expect(pedir).toHaveBeenCalledTimes(1)

        await mPedirHistorial("/api/portfolio/history?range=1M")
        expect(pedir).toHaveBeenCalledTimes(2)

        vi.setSystemTime(Date.now() + 61 * 1000)
        await mPedirHistorial("/api/portfolio/history?range=3M")
        expect(pedir).toHaveBeenCalledTimes(3)
    })

    it("no guarda una petición fallida: la siguiente vuelve a intentarlo", async () => {
        const pedir = vi
            .fn()
            .mockRejectedValueOnce(new Error("sin red"))
            .mockResolvedValueOnce(respuesta({ data: [] }))
        vi.stubGlobal("fetch", pedir)

        await expect(mPedirHistorial("/x")).rejects.toThrow("sin red")
        await expect(mPedirHistorial("/x")).resolves.toEqual({ data: [] })
        expect(pedir).toHaveBeenCalledTimes(2)
    })
})

describe("mFormatearFecha", () => {
    it("da lo mismo que toLocaleString con las mismas opciones", () => {
        const fecha = new Date(2026, 10, 28, 16, 5)
        const opciones = [
            { day: "2-digit", month: "2-digit" },
            { day: "2-digit", month: "2-digit", year: "2-digit" },
            { hour: "2-digit", minute: "2-digit" },
            { weekday: "short", day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }
        ]
        opciones.forEach((o) => expect(mFormatearFecha(fecha, o)).toBe(fecha.toLocaleString("es-ES", o)))
    })
})

describe("mRendimientoPct", () => {
    it("da el rendimiento frente a lo invertido", () => {
        expect(mRendimientoPct(110, 100)).toBeCloseTo(10)
        expect(mRendimientoPct(75, 100)).toBeCloseTo(-25)
    })

    it("sin nada invertido no hay porcentaje", () => {
        expect(mRendimientoPct(50, 0)).toBeNull()
    })
})

describe("mPctVela", () => {
    it("con velas de valor, el % es el rendimiento del valor frente al coste", () => {
        expect(mPctVela(110, 100, false)).toBeCloseTo(10)
    })

    it("con velas de rendimiento, el valor ya es lo ganado y da el mismo %", () => {
        expect(mPctVela(10, 100, true)).toBeCloseTo(10)
        expect(mPctVela(-25, 100, true)).toBeCloseTo(-25)
    })

    it("sin coste no hay porcentaje", () => {
        expect(mPctVela(10, 0, true)).toBeNull()
    })
})

describe("mTextoExtremoLinea", () => {
    beforeAll(() => {
        globalThis.formatEuro = (v) => `${v.toFixed(2).replace(".", ",")} €`
    })

    it("escribe el dinero y el porcentaje con signo", () => {
        expect(mTextoExtremoLinea(235.56, 10.28)).toBe("235,56 € (+10,28%)")
        expect(mTextoExtremoLinea(-718.84, -18.76)).toBe("-718,84 € (-18,76%)")
    })

    it("sin porcentaje deja solo el dinero", () => {
        expect(mTextoExtremoLinea(100, null)).toBe("100,00 €")
    })
})
