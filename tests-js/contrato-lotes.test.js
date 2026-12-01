// Contrato de lotes: el navegador tiene que dejar la misma posición que el FIFO
// fiscal y que el servidor con el mismo caso (tests-js/lotes-mismo-dia.json,
// que lee también tests/test_contrato_lotes.py). El caso apunta el mismo día
// una venta antes que una compra: la compra se aplica primero.
import { beforeAll, describe, expect, it, vi } from "vitest"
import { readFileSync } from "node:fs"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"

import { cargarModulo, cargarScript } from "./cargar.js"

const CASO = JSON.parse(readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), "lotes-mismo-dia.json"), "utf-8"))

beforeAll(() => {
    cargarScript("js/core/dom.js")
    cargarScript("js/core/shared-utils.js")
    cargarScript("js/core/fusion-anual.js")
    cargarScript("js/core/app-core.js")
    cargarModulo("js/cartera/assets.js")
})

describe("lotes del navegador", () => {
    it("aplican la compra antes que la venta del mismo día, como el FIFO fiscal", async () => {
        globalThis.fetch = vi.fn(async (url) => {
            const ruta = String(url)
            if (ruta.startsWith("/api/exchange-rate")) {
                return new Response(JSON.stringify({ rate: 1 }), { status: 200 })
            }
            return new Response(JSON.stringify({ rows: [] }), { status: 200 })
        })
        await loadVentasRowsForAssets()
        await loadTransaccionesRowsForAssets()
        setExternalOperacionesRowsForAssets([])

        const lotes = await buildRemainingAssetLots(CASO.asset, "EUR")
        const cantidad = lotes.reduce((total, lote) => total + lote.remaining, 0)
        const coste = lotes.reduce((total, lote) => total + lote.remaining * lote.unitCost, 0)

        expect(cantidad).toBeCloseTo(Number(CASO.cantidadEsperada), 8)
        expect(coste).toBeCloseTo(Number(CASO.costeEsperado), 6)
    })
})
