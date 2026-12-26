// «Reiniciar cuentas» (js/finanzas/cuentas.js): fechas del formulario y saldo
// calculado a una fecha, que es lo que se precarga en cada casilla.
import { beforeAll, describe, expect, it, vi } from "vitest"
import { runInThisContext } from "node:vm"

import { cargarScript } from "./cargar.js"

const t = (anio, mes, dia) => new Date(anio, mes - 1, dia).getTime()

beforeAll(() => {
    cargarScript("js/core/dom.js")
    cargarScript("js/core/shared-utils.js")
    cargarScript("js/finanzas/gastos.js")
    cargarScript("js/finanzas/cuentas-graficos.js")
    cargarScript("js/finanzas/cuentas.js")
    cargarScript("js/finanzas/cuentas-detalle.js")
    runInThisContext(`cntHistorico = {
        banco: [
            { fecha: "2026-01-09", entradas: "0", salidas: "0", saldo: "100.00" },
            { fecha: "2026-01-10", entradas: "50", salidas: "0", saldo: "150.00" },
            { fecha: "2026-02-01", entradas: "0", salidas: "20", saldo: "130.00" }
        ]
    }`)
})

describe("cntFechaInicioTexto", () => {
    it("pasa aaaa-mm-dd a dd-mm-aaaa y vacío a vacío", () => {
        expect(cntFechaInicioTexto("2026-03-01")).toBe("01-03-2026")
        expect(cntFechaInicioTexto("")).toBe("")
        expect(cntFechaInicioTexto(undefined)).toBe("")
    })
})

describe("cntInstanteDeTexto", () => {
    it("lee dd-mm-aaaa y rechaza lo que no es una fecha", () => {
        expect(cntInstanteDeTexto("05-02-2026")).toBe(t(2026, 2, 5))
        // Los mismos separadores que el servidor.
        expect(cntInstanteDeTexto("05/02/2026")).toBe(t(2026, 2, 5))
        expect(cntInstanteDeTexto("31-02-2026")).toBeNull()
        expect(cntInstanteDeTexto("2026-02-05")).toBeNull()
    })
})

describe("cntSaldosDelReinicio", () => {
    const modal = (filas) => {
        const div = document.createElement("div")
        div.innerHTML = filas
            .map(
                ([id, marcada, saldo]) => `<div class="cntReinicioFila" data-cuenta="${id}">
                    <input type="checkbox" data-cnt-reinicio-marca ${marcada ? "checked" : ""}>
                    <input data-cnt-reinicio-saldo value="${saldo}"></div>`
            )
            .join("")
        return div
    }

    it("recoge solo las marcadas", () => {
        const { saldos, error } = cntSaldosDelReinicio(
            modal([
                ["banco", true, "1.234,56"],
                ["ahorro", false, ""],
                ["broker", true, "0"]
            ]),
            "01-02-2026"
        )
        expect(error).toBe("")
        expect(saldos).toEqual({ banco: "1.234,56", broker: "0" })
    })

    it("una casilla vacía no se guarda como 0", () => {
        expect(cntSaldosDelReinicio(modal([["banco", true, " "]]), "01-02-2026").error).toMatch(/Escribe el saldo/)
    })

    it("avisa sin cuentas marcadas y con fechas malas o futuras", () => {
        expect(cntSaldosDelReinicio(modal([["banco", false, "1"]]), "01-02-2026").error).toMatch(/Marca/)
        expect(cntSaldosDelReinicio(modal([["banco", true, "1"]]), "31-02-2026").error).toMatch(/fecha/)
        expect(cntSaldosDelReinicio(modal([["banco", true, "1"]]), "01-02-2999").error).toMatch(/posterior/)
    })
})

describe("guardar el modal de reinicio", () => {
    it("no llama al servidor si falta un saldo", async () => {
        let opciones
        window.openGastosCreateModal = (o) => (opciones = o)
        const post = vi.fn()
        window.Api = { post }
        cntAbrirModalReiniciar()
        const modal = document.createElement("div")
        modal.innerHTML =
            '<div class="cntReinicioFila" data-cuenta="banco"><input type="checkbox" data-cnt-reinicio-marca checked><input data-cnt-reinicio-saldo value=""></div>'
        const setFeedback = vi.fn()

        expect(await opciones.onSubmit({ modal, getValue: () => "01-02-2026", setFeedback })).toBe(false)
        expect(post).not.toHaveBeenCalled()
        expect(setFeedback).toHaveBeenCalledWith(expect.stringMatching(/Escribe el saldo/), true)
    })
})

describe("cntComisionesPagadas", () => {
    it("suma las ya ocurridas, sean de la cuenta que sean", () => {
        cargarScript("js/finanzas/dividendos.js")
        const transferencias = [
            { fecha: "05-01-2026", comision: "1,50 €" },
            { fecha: "10-02-2026", comision: "" },
            { fecha: "20-02-2026", comision: "2,00 €" },
            { fecha: "01-04-2026", comision: "9,00 €" }
        ]
        expect(cntComisionesPagadas(transferencias, new Date(2026, 2, 1))).toBe(3.5)
    })
})

describe("cntSaldoAlFinalDe", () => {
    it("da el saldo del último punto de ese día o anterior", () => {
        expect(cntSaldoAlFinalDe("banco", t(2026, 1, 10))).toBe(150)
        expect(cntSaldoAlFinalDe("banco", t(2026, 1, 31))).toBe(150)
        expect(cntSaldoAlFinalDe("banco", t(2026, 3, 1))).toBe(130)
    })

    it("antes del primer punto es el saldo de partida; sin serie, null", () => {
        expect(cntSaldoAlFinalDe("banco", t(2025, 12, 1))).toBe(100)
        expect(cntSaldoAlFinalDe("nada", t(2026, 1, 1))).toBeNull()
    })
})
