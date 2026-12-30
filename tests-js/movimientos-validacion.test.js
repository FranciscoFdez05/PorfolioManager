// Validación de fecha e importe al apuntar un gasto o un ingreso
// (revisarMovimiento, js/finanzas/gastos.js).
import { beforeAll, describe, expect, it } from "vitest"

import { cargarScript } from "./cargar.js"

beforeAll(() => {
    cargarScript("js/core/dom.js")
    cargarScript("js/core/shared-utils.js")
    cargarScript("js/finanzas/gastos.js")
})

const revisar = (datos) => revisarMovimiento({ fecha: "", cantidad: "", year: "2026", month: "diciembre", ...datos })

describe("revisarMovimiento", () => {
    it.each(["32-13-2026", "31-02-2026", "29-02-2026", "hoy", "5-12", "05-12-26"])("rechaza la fecha %s", (fecha) => {
        expect(revisar({ fecha }).error).toBeTruthy()
    })

    it.each(["05-12-2026", "5/12/2026", "5.12.2026", "2026-12-05"])("acepta %s y la normaliza", (fecha) => {
        expect(revisar({ fecha })).toEqual({ fecha: "05-12-2026" })
    })

    it("una fecha de otro mes o de otro año avisa, pero no es un error", () => {
        for (const fecha of ["15-11-2026", "15-12-2025"]) {
            const revision = revisar({ fecha })
            expect(revision.error).toBeUndefined()
            expect(revision.aviso).toContain(fecha)
        }
    })

    it("al editar no revisa una fecha que no ha cambiado", () => {
        expect(revisar({ fecha: "32-13-2026", fechaOriginal: "32-13-2026" })).toEqual({ fecha: "32-13-2026" })
    })

    it.each(["abc", "12abc", "1.234.567"])("rechaza el importe %s", (cantidad) => {
        expect(revisar({ cantidad }).error).toContain(cantidad)
    })

    it.each(["", "10,05", "1.234,56 €", "-7", "12.50"])("acepta el importe «%s»", (cantidad) => {
        expect(revisar({ cantidad }).error).toBeUndefined()
    })
})
