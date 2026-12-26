// Wrapped (js/core/wrapped.js y sus dos contenidos): desde cuándo se enseña cada año,
// qué destaca y que los años anteriores se puedan seguir abriendo.
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

import { cargarModulo, cargarScript } from "./cargar.js"

beforeAll(() => {
    cargarScript("js/core/dom.js")
    cargarScript("js/core/shared-utils.js")
    cargarScript("js/core/i18n.js")
    cargarScript("js/core/app-core.js")
    cargarScript("js/finanzas/gastos.js")
    cargarScript("js/finanzas/ingresos.js")
    cargarScript("js/finanzas/prestamos-comun.js")
    cargarScript("js/finanzas/patrimonio.js")
    cargarScript("js/finanzas/ahorro-calculos.js")
    cargarScript("js/finanzas/vista-patrimonio.js")
    cargarScript("js/cartera/assets-sidebar.js")
    cargarModulo("js/cartera/resumen-anual.js")
    cargarScript("js/core/wrapped.js")
    cargarScript("js/cartera/wrapped-inversiones.js")
    cargarScript("js/finanzas/wrapped-dinero.js")
})

const activo = (nombre, rendimientoPct, rendimiento) => ({ id: nombre, nombre, rendimientoPct, rendimiento })
const INVERSIONES = {
    anio: 2026,
    desde: null,
    hasta: "2026-12-31",
    total: { rendimiento: 60, rendimientoPct: 6, comprado: 500, realizado: 0, valorFinal: 1060 },
    activos: [activo("<b>Apple</b>", 40, 20), activo("Oro", 10, 100), activo("Plata", -30, -60)],
    meses: [{ mes: 2, eur: -15 }],
    mejorDia: { dia: "2026-08-05", eur: 30, pct: 3 },
    peorDia: null
}
const fila = (tipo, cantidad, nombre = tipo) => ({ tipo, cantidad, nombre })
const GASTOS = {
    years: {
        2025: { months: { enero: { rows: [fila("Comida", "50,00")] } } },
        2026: {
            mensualidades: [{ nombre: "Luz", meses: { enero: "30,00" } }],
            months: {
                enero: { rows: [fila("Comida", "100,00"), fila("Pagos fraccionados", "900,00")] },
                marzo: { rows: [fila("Coche", "400,00", "Ruedas")] }
            }
        },
        2027: { months: {} }
    }
}
const INGRESOS = { years: { 2026: { months: { enero: { rows: [fila("Nómina", "1000,00")] } } } } }

describe("wrAniosDisponibles", () => {
    it("cada año sale el 20 de diciembre y los anteriores se quedan", () => {
        expect(wrAniosDisponibles([2026], new Date(2026, 11, 19, 23, 59))).toEqual([])
        expect(wrAniosDisponibles([2026], new Date(2026, 11, 20))).toEqual([2026])
        expect(wrAniosDisponibles(["2026", "2027"], new Date(2027, 11, 19))).toEqual([2026])
        expect(wrAniosDisponibles(["2026", "2027"], new Date(2027, 11, 21))).toEqual([2027, 2026])
    })
})

/** Texto de la tarjeta con esa etiqueta, o null si no está. */
function tarjeta(html, etiqueta) {
    document.body.innerHTML = html
    const caja = [...document.querySelectorAll(".wrTarjeta")].find(
        (t) => t.querySelector(".wrEtiqueta").textContent === etiqueta
    )
    return caja ? caja.textContent.replace(/\s+/g, " ") : null
}

describe("wrapped de inversiones", () => {
    it("separa el mejor en % del que más euros dio y escapa los nombres", () => {
        const html = wrHtmlInversiones(INVERSIONES)
        expect(tarjeta(html, "Mejor rendimiento")).toContain("<b>Apple</b>")
        expect(tarjeta(html, "La que más ganó")).toContain("Oro")
        expect(tarjeta(html, "Peor rendimiento")).toContain("Plata")
        expect(tarjeta(html, "Mejor día")).toContain("5")
        expect(tarjeta(html, "Peor día")).toBeNull()
        expect(document.querySelectorAll(".wrMeses li")).toHaveLength(12)
    })

    it("sin pérdidas no señala a nadie como la que más perdió", () => {
        const html = wrHtmlInversiones({ ...INVERSIONES, activos: INVERSIONES.activos.slice(0, 2) })
        expect(tarjeta(html, "La que más perdió")).toBeNull()
        expect(tarjeta(html, "Peor rendimiento")).toBeNull()
    })

    it("avisa si el histórico empezó con el año en marcha", () => {
        expect(wrHtmlInversiones({ ...INVERSIONES, desde: "2026-06-03" })).toContain("El histórico empieza el")
        expect(wrHtmlInversiones(INVERSIONES)).not.toContain("El histórico empieza el")
    })
})

describe("abrirWrapped", () => {
    beforeEach(() => {
        vi.useFakeTimers({ toFake: ["Date"], now: new Date(2027, 11, 21) })
        document.body.innerHTML = '<button data-wrapped="dinero"></button>'
        const respuestas = { "/api/gastos/todos": GASTOS, "/api/ingresos/todos": INGRESOS, "/api/settings": {} }
        window.Api = { get: vi.fn(async (url) => respuestas[url]) }
    })
    afterEach(() => {
        wrCerrar()
        vi.useRealTimers()
    })

    const cuerpo = () => document.querySelector(".wrCuerpo")

    it("abre el último año con datos y deja ver los anteriores", async () => {
        document.querySelector("[data-wrapped]").click()
        await vi.waitFor(() => expect(cuerpo().textContent).toContain("Ingresos de 2026"))
        // 2027 ya ha salido, pero está vacío.
        const anios = [...document.querySelectorAll("[data-wr-anio]")].map((b) => b.textContent)
        expect(anios).toEqual(["2026", "2025"])
        document.querySelector('[data-wr-anio="2025"]').click()
        await vi.waitFor(() => expect(cuerpo().textContent).toContain("Ingresos de 2025"))
    })

    it("cuenta mensualidades y no pagos fraccionados", async () => {
        await abrirWrapped("dinero")
        const html = cuerpo().innerHTML
        expect(tarjeta(html, "Gastos de 2026")).toContain("530,00")
        expect(tarjeta(html, "Gastos de 2026")).toContain("▲ 480,00")
        expect(tarjeta(html, "Mayor gasto suelto")).toContain("Ruedas")
        expect(tarjeta(html, "Mejor mes")).toContain("Enero")
        expect(tarjeta(html, "Peor mes")).toContain("Marzo")
    })

    it("antes del primer 20 de diciembre lo explica", async () => {
        vi.setSystemTime(new Date(2025, 5, 1))
        await abrirWrapped("dinero")
        expect(cuerpo().textContent).toContain("20 de diciembre")
    })

    it("un fallo de carga se enseña y Escape cierra", async () => {
        window.Api.get.mockRejectedValue(new Error("sin red"))
        await abrirWrapped("dinero")
        expect(cuerpo().textContent).toContain("sin red")
        document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }))
        expect(cuerpo()).toBeNull()
    })
})
