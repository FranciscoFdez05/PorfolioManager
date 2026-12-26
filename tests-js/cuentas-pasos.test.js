// Pestaña «Paso a paso» de una cuenta (js/finanzas/cuentas-pasos.js): cada paso
// empieza donde acabó el anterior y el último ocurrido es el saldo de la tarjeta.
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import { runInThisContext } from "node:vm"

import { cargarScript } from "./cargar.js"

beforeAll(() => {
    ;[
        "js/core/dom.js",
        "js/core/shared-utils.js",
        "js/finanzas/gastos.js",
        "js/finanzas/cuentas-graficos.js",
        "js/finanzas/cuentas.js",
        "js/finanzas/cuentas-detalle.js",
        "js/finanzas/cuentas-pasos.js"
    ].forEach(cargarScript)
    window.uiLocale ||= () => "es-ES"
})

let orden = 0
const mov = (origen, kind, cantidad, dia, extra = {}) => ({
    origen,
    kind,
    cantidad,
    dia,
    orden: orden++,
    id: orden,
    nombre: `${origen} ${orden}`,
    contraparte: "",
    pendiente: false,
    anterior: false,
    ...extra
})

// Reinicio el 31-01 con 500 €; antes entraron 100,10 y salieron 40.
const movimientos = () => {
    orden = 0
    return [
        mov("ingreso", "entrada", "9.00", "", { anterior: true }),
        mov("ingreso", "entrada", "100.10", "2020-01-05", { anterior: true }),
        mov("gasto", "salida", "40.00", "2020-01-20", { anterior: true }),
        mov("transferencia", "salida", "200.00", "2020-02-03", { contraparte: "Broker" }),
        mov("comision", "salida", "1.50", "2020-02-03"),
        mov("mensualidad", "salida", "30.00", "2020-02-28", { pendiente: true })
    ]
}

describe("cntPasos", () => {
    it("encadena los saldos y pasa por el saldo real el día del reinicio", () => {
        const pasos = cntPasos(movimientos(), 500)

        expect(pasos.map((p) => [p.antes, p.importe, p.despues])).toEqual([
            [439.9, 100.1, 540],
            [540, -40, 500],
            [500, -200, 300],
            [300, -1.5, 298.5],
            [298.5, -30, 268.5]
        ])
    })

    it("resume el periodo separando lo que aún no ha llegado", () => {
        const pasos = cntPasos(movimientos(), 500)

        expect(cntPasosDelPeriodo(pasos, "2020-02")).toMatchObject({
            inicio: 500,
            entradas: 0,
            salidas: 201.5,
            final: 298.5,
            previsto: 268.5
        })
        expect(cntPasosDelPeriodo(pasos, "2020")).toMatchObject({ inicio: 439.9, entradas: 100.1, final: 298.5 })
    })
})

describe("cntPasosEscala", () => {
    it("no divide por cero con el saldo plano y conserva el orden", () => {
        expect(cntPasosEscala([{ antes: 5, despues: 5 }])(5)).toBe(50)
        const x = cntPasosEscala([{ antes: -10, despues: 90 }])
        expect(x(-10)).toBe(3)
        expect(x(90)).toBe(97)
    })
})

describe("la pestaña en la ventana de la cuenta", () => {
    const panel = () => document.querySelector(".cntPanel")
    const pasos = () => [...panel().querySelectorAll(".cntPaso")]

    beforeEach(async () => {
        document.body.innerHTML = ""
        window.getChartPref = (_clave, porDefecto) => porDefecto
        const lista = movimientos()
        lista[1].nombre = "<b>Nómina</b>"
        window.Api = { get: vi.fn(async () => ({ movimientos: lista })) }
        runInThisContext(`cntCuentas = [{ id: "banco", nombre: "Banco", tipo: "banco", saldo: "298.50", saldo_inicial: "500.00", inicio: "2020-01-31" }]
            cntTransferencias = []; cntHistorico = null; cntPanelMovimientos = {}`)
        cntAbrirPanel("pasos", "banco")
        await vi.waitFor(() => expect(pasos().length).toBeGreaterThan(0))
    })

    it("abre en el último mes con movimientos ocurridos y separa lo pendiente", () => {
        expect(pasos()).toHaveLength(3)
        expect(panel().querySelector('[data-cnt-mes="febrero"]').classList).toContain("active")
        expect(panel().querySelector(".cntPasoMarca").textContent).toMatch(/^Hoy/)
        expect(panel().querySelector(".cntPasosResumen").textContent).toContain(formatEuro(298.5))
        expect(pasos()[0].textContent).toContain("hacia Broker")
    })

    it("todo el año marca el reinicio y no interpreta HTML de los conceptos", () => {
        panel().querySelector('[data-cnt-mes="todo"]').click()

        expect(pasos()).toHaveLength(5)
        expect(panel().querySelector(".cntPasoMarca").textContent).toContain(formatEuro(500))
        expect(pasos()[0].querySelector("b")).toBeNull()
        expect(pasos()[0].textContent).toContain("<b>Nómina</b>")
    })

    it("un mes vacío lo dice y pulsar un paso abre su detalle", () => {
        panel().querySelector('[data-cnt-mes="mayo"]').click()
        expect(panel().querySelector(".cntPasos").textContent).toContain("No hay movimientos")

        panel().querySelector('[data-cnt-mes="enero"]').click()
        pasos()[1].click()
        expect(document.getElementById("cntMovDetalleOverlay").textContent).toContain("Gasto")
    })
})
