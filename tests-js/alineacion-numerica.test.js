// Pruebas de la alineación automática de columnas numéricas
// (refreshTableNumericAlignment en js/core/shared-utils.js): las celdas con
// solo un guion cuentan como vacías y no sacan la columna de la derecha.
import { beforeAll, describe, expect, it } from "vitest"

import { cargarScript } from "./cargar.js"

beforeAll(() => {
    cargarScript("js/core/dom.js")
    cargarScript("js/core/shared-utils.js")
})

function crearTabla(valores, total) {
    const table = document.createElement("table")
    table.innerHTML = `
        <thead><tr><th>Servicio</th><th>Coste</th></tr></thead>
        <tbody>${valores.map((v, i) => `<tr><td>S${i}</td><td>${v}</td></tr>`).join("")}</tbody>
        <tfoot><tr><td>Total</td><td>${total}</td></tr></tfoot>
    `
    return table
}

describe("columnas con huecos marcados con guion", () => {
    it("una columna de importes con la mitad en '—' sigue alineada a la derecha", () => {
        const table = crearTabla(["—", "—", "—", "—", "19,99 €", "11,99 €", "2,99 €", "14,99 €"], "49,96 €")
        refreshTableNumericAlignment(table)

        expect(table.tHead.rows[0].cells[1].classList.contains("numCol")).toBe(true)
        for (const row of [...table.tBodies[0].rows, ...table.tFoot.rows]) {
            expect(row.cells[1].classList.contains("numCell")).toBe(true)
        }
    })

    it("una columna solo de guiones no se marca como numérica", () => {
        const table = crearTabla(["—", "-", "–"], "—")
        refreshTableNumericAlignment(table)

        expect(table.tHead.rows[0].cells[1].classList.contains("numCol")).toBe(false)
    })

    it("un número negativo no se toma por un guion vacío", () => {
        const table = crearTabla(["-5,00 €", "Texto", "Otro"], "Nada")
        refreshTableNumericAlignment(table)

        expect(table.tHead.rows[0].cells[1].classList.contains("numCol")).toBe(false)
    })
})
