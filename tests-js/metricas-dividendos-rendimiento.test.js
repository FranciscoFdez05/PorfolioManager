// Dividendos de Métricas: cambio entre dinero y rendimiento
// (js/analisis/metricas-graficos.js).
import { beforeAll, beforeEach, describe, expect, it } from "vitest"

import { cargarModulo, cargarScript } from "./cargar.js"

const creados = {}

beforeAll(() => {
    cargarScript("js/core/dom.js")
    cargarScript("js/core/shared-utils.js")
    cargarScript("js/core/app-core.js")
    cargarScript("js/cartera/assets-sidebar.js")
    cargarModulo("js/analisis/metricas.js")
    globalThis.Chart = class {
        constructor(canvas, config) {
            creados[canvas.id] = config
        }
        destroy() {}
    }
})

const summaries = [
    { name: "Altria", invertidoEur: 100 },
    { name: "Coca-Cola", invertidoEur: 20 },
    { name: "Vendida", invertidoEur: 0 }
]
const dividendos = [
    { fecha: "10-02-2026", instrumento: "Altria", total: "3,00" },
    { fecha: "10-05-2026", instrumento: "Altria", total: "2,00" },
    { fecha: "10-03-2026", instrumento: "Coca-Cola", total: "2,00" },
    { fecha: "10-03-2026", instrumento: "Vendida", total: "1,00" }
]

describe("mCalcularRendimientoDividendos", () => {
    it("ordena por % sobre lo invertido y aparta lo que no tiene posición", () => {
        const r = mCalcularRendimientoDividendos({ Altria: 5, "Coca-Cola": 2, Vendida: 1, Otra: 1 }, summaries)
        expect(r.filas).toEqual([
            ["Coca-Cola", 10],
            ["Altria", 5]
        ])
        expect(r.sinPosicion).toEqual(["Vendida", "Otra"])
        // 7 cobrados entre 120 invertidos: lo vendido no infla el global.
        expect(r.global).toBeCloseTo(5.8333, 3)
    })

    it("sin ninguna posición no inventa un global", () => {
        expect(mCalcularRendimientoDividendos({ Otra: 1 }, summaries).global).toBeNull()
    })
})

describe("selector Dinero / Rendimiento", () => {
    beforeEach(() => {
        localStorage.clear()
        document.body.innerHTML = `
            <div id="mSectionDividendos">
                <div id="mDivYearToggle"></div>
                <div id="mDivModoToggle">
                    <button data-divmodo="dinero"></button><button data-divmodo="rendimiento"></button>
                </div>
                <canvas id="mChartDividendos"></canvas><canvas id="mChartDividendosDonut"></canvas>
                <div id="mDivRendimientoNota" class="hidden"></div>
            </div>`
    })

    it("cambia las barras, guarda la elección y deja el anillo en euros", () => {
        const boton = (modo) => document.querySelector(`[data-divmodo="${modo}"]`)
        const nota = document.getElementById("mDivRendimientoNota")
        mRenderDividendos(dividendos, {}, summaries)
        expect(boton("dinero").classList.contains("active")).toBe(true)
        expect(creados.mChartDividendos.data.labels).toEqual(["Altria", "Coca-Cola", "Vendida"])
        expect(nota.classList.contains("hidden")).toBe(true)

        boton("rendimiento").click()
        expect(creados.mChartDividendos.data.labels).toEqual(["Coca-Cola", "Altria"])
        expect(creados.mChartDividendos.data.datasets[0].data).toEqual([10, 5])
        expect(creados.mChartDividendosDonut.data.datasets[0].data).toEqual([5, 2, 1])
        expect(nota.classList.contains("hidden")).toBe(false)
        expect(nota.textContent).toContain("Vendida")
        expect(getChartPref("metricasDivModo")).toBe("rendimiento")

        boton("dinero").click()
        expect(creados.mChartDividendos.data.datasets[0].data).toEqual([5, 2, 1])
        expect(nota.classList.contains("hidden")).toBe(true)
    })
})
