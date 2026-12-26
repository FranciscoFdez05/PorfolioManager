// «Saldo durante el mes» de Métricas (js/analisis/metricas-flujos-saldo.js): el
// saldo final de un mes tiene que ser el inicial del siguiente, que lo calcula el
// servidor, así que los apuntes siguen su misma regla de día y de signo.
import { beforeAll, describe, expect, it } from "vitest"
import { runInThisContext } from "node:vm"

import { cargarModulo, cargarScript } from "./cargar.js"

beforeAll(() => {
    cargarScript("js/core/dom.js")
    cargarScript("js/core/shared-utils.js")
    cargarScript("js/finanzas/gastos.js")
    window.getChartPref = (_clave, porDefecto) => porDefecto
    cargarModulo("js/analisis/metricas.js")
    window._cuentasDinero = [
        { id: "banco", nombre: "Banco" },
        { id: "ahorro", nombre: "Ahorro" }
    ]
    runInThisContext(`_metricasTransferencias = [
        { year: "2026", month: "febrero", fecha: "10-02-2026", origen: "banco", destino: "ahorro", cantidad: "100", comision: "1" }
    ]`)
})

describe("mDiaDelMes", () => {
    it("lee los dos formatos y cae en el día 1 si la fecha no es de ese mes", () => {
        expect(mDiaDelMes("14-02-2026", "2026", 1)).toBe(14)
        expect(mDiaDelMes("2026-02-14", "2026", 1)).toBe(14)
        expect(mDiaDelMes("15-01-2026", "2026", 1)).toBe(1)
        expect(mDiaDelMes("30-02-2026", "2026", 1)).toBe(1)
        expect(mDiaDelMes("", "2026", 1)).toBe(1)
    })
})

describe("mComputeSaldoMesSeries", () => {
    const ingresos = { months: { febrero: { rows: [{ fecha: "05-02-2026", nombre: "Extra", cantidad: "50" }] } } }
    const gastos = {
        months: {
            febrero: {
                rows: [
                    { fecha: "06-02-2026", nombre: "Compra", cantidad: "30" },
                    { fecha: "07-02-2026", nombre: "Devolución", cantidad: "-10" }
                ]
            }
        }
    }
    const saldosMes = {
        banco: { inicial: "1000.00", rendimientos: "0.00" },
        ahorro: { inicial: "200.00", rendimientos: "2.00" }
    }
    const final = (cuenta) =>
        mComputeSaldoMesSeries(ingresos, gastos, "2026", "febrero", cuenta, saldosMes).balances.at(-1)

    it("un importe negativo también mueve el saldo", () => {
        expect(final("banco")).toBeCloseTo(1000 + 50 - 30 + 10 - 100 - 1)
    })

    it("entre todas las cuentas una transferencia solo resta su comisión", () => {
        expect(final("ahorro")).toBeCloseTo(200 + 100 + 2)
        expect(final("all")).toBeCloseTo(final("banco") + final("ahorro"))
    })
})
