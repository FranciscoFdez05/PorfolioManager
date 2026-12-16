// Las cifras de la posición las calcula el servidor (stores/resumen_activo.py,
// tests/test_resumen_activo.py). Aquí, que el navegador las lee de la ficha, que
// las pide cuando hay cambios sin guardar y que no enseña cifras falsas.
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

import { cargarModulo, cargarScript } from "./cargar.js"

const resumen = (campos = {}) => ({
    participaciones: 2,
    invertidoBruto: 200,
    invertidoBrutoVisible: 200,
    invertidoNeto: 198,
    comisiones: 2,
    comisionesCripto: 0,
    costeComisionesCripto: 0,
    promedioCompra: 99,
    valorActual: 120,
    netoActual: 240,
    rendimiento: 42,
    porOrigen: { spot: 2, operacion: 0, transaccion: 0, conversion: 0, canje: 0 },
    sinCambio: [],
    ...campos
})

const FICHA = { id: "acme", name: "ACME", type: "acciones", currency: "EUR", price: "120", rows: [] }

const respuesta = (cuerpo, status = 200) => new Response(JSON.stringify(cuerpo), { status })

beforeAll(() => {
    cargarScript("js/core/dom.js")
    cargarScript("js/core/shared-utils.js")
    cargarScript("js/core/fusion-anual.js")
    cargarScript("js/core/app-core.js")
    cargarModulo("js/cartera/assets.js")
})

beforeEach(() => {
    globalThis.fetch = vi.fn(async () => respuesta({}))
})

describe("buildOverviewRow", () => {
    it("usa las cifras que trae la ficha, sin pedir nada", async () => {
        const fila = await buildOverviewRow({ ...FICHA, resumen: resumen() })

        expect(fetch).not.toHaveBeenCalled()
        expect(fila).toMatchObject({
            nombre: "ACME",
            assetType: "acciones",
            currency: "EUR",
            participaciones: 2,
            invertidoNeto: 198,
            comisiones: 2,
            comisionesFiat: 2,
            rendimiento: 42
        })
    })

    it("con cambios sin guardar pide las cifras de esas filas", async () => {
        globalThis.fetch = vi.fn(async () => respuesta({ ok: true, resumen: resumen({ participaciones: 5 }) }))
        const rows = [{ fechaOperacion: "01-01-2025", tipoOperacion: "Compra", participaciones: "5" }]

        const fila = await buildOverviewRow({ ...FICHA, rows })

        const [url, opciones] = fetch.mock.calls[0]
        expect(url).toBe("/api/activos/acme/resumen")
        expect(opciones.method).toBe("POST")
        expect(JSON.parse(opciones.body)).toEqual({ type: "acciones", currency: "EUR", price: "120", rows })
        expect(fila.participaciones).toBe(5)
    })

    it("sin tipo de cambio falla en vez de mezclar divisas", async () => {
        const ficha = { ...FICHA, resumen: resumen({ sinCambio: ["GBP->EUR"] }) }

        await expect(buildOverviewRow(ficha)).rejects.toThrow("GBP->EUR")
    })

    it("si el servidor no responde bien, falla", async () => {
        globalThis.fetch = vi.fn(async () => respuesta({ ok: false }, 500))

        await expect(buildOverviewRow(FICHA)).rejects.toThrow("HTTP 500")
    })
})

describe("cifras en euros", () => {
    // La lista, la barra superior y el histórico usan el neto, como la ficha.
    it("el invertido es el neto", async () => {
        const euros = await buildSummaryMetricsInEuros(await buildOverviewRow({ ...FICHA, resumen: resumen() }))

        expect(euros).toEqual({ netoActualEur: 240, invertidoEur: 198, invertidoBrutoEur: 198, rendimientoEur: 42 })
    })
})

describe("cabecera de la ficha", () => {
    const pausa = () => new Promise((listo) => setTimeout(listo, 0))

    beforeEach(() => {
        document.body.innerHTML = `<div class="assetTablePage" data-asset-id="acme"></div>
            <span id="assetStatCantidad">—</span>`
    })

    it("la respuesta tardía de una edición anterior no pisa la última", async () => {
        const pendientes = []
        globalThis.fetch = vi.fn((url) =>
            String(url).endsWith("/resumen")
                ? new Promise((listo) => pendientes.push(listo))
                : Promise.resolve(respuesta({}))
        )
        refreshAssetHeaderStats(FICHA)
        refreshAssetHeaderStats(FICHA)
        pendientes[1](respuesta({ resumen: resumen({ participaciones: 7 }) }))
        await pausa()
        pendientes[0](respuesta({ resumen: resumen({ participaciones: 3 }) }))
        await pausa()

        expect(document.getElementById("assetStatCantidad").textContent).toBe("7")
    })

    it("si falla, se queda lo último pintado", async () => {
        vi.spyOn(console, "error").mockImplementation(() => {})
        globalThis.fetch = vi.fn(async () => respuesta({}, 500))
        document.getElementById("assetStatCantidad").textContent = "4"

        refreshAssetHeaderStats(FICHA)
        await pausa()
        await pausa()

        expect(document.getElementById("assetStatCantidad").textContent).toBe("4")
        expect(console.error).toHaveBeenCalled()
    })
})
