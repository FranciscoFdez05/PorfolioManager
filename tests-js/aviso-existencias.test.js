// Aviso de ventas o salidas que piden más participaciones de las que había.
//
// El servidor las lista en /api/activos/rendimiento-batch
// (`salidasSinExistencias`); la Cartera solo las avisa, sin tocar la cantidad.
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

import { cargarModulo, cargarScript } from "./cargar.js"

beforeAll(() => {
    cargarScript("js/core/dom.js")
    cargarScript("js/core/shared-utils.js")
    cargarScript("js/core/fusion-anual.js")
    cargarScript("js/core/app-core.js")
    cargarModulo("js/cartera/assets.js")
})

describe("textoAvisoExistencias", () => {
    it("vacío si no hay salidas o no viene el dato", () => {
        expect(textoAvisoExistencias([])).toBe("")
        expect(textoAvisoExistencias(undefined)).toBe("")
    })

    it("explica la primera con su fecha y lo que falta", () => {
        const texto = textoAvisoExistencias([{ fecha: "2026-01-11", cantidad: 3, faltan: 1.5, comision: false }])
        expect(texto).toContain("Una venta o salida pide")
        expect(texto).toContain("el 11-01-2026")
        expect(texto).toContain("faltan 1,5")
    })

    it("cuenta varias y admite fecha ilegible", () => {
        const texto = textoAvisoExistencias([
            { fecha: "", cantidad: 1, faltan: 0.00000493, comision: true },
            { fecha: "2026-02-01", cantidad: 1, faltan: 1, comision: false }
        ])
        expect(texto).toContain("2 ventas o salidas piden")
        expect(texto).toContain("con fecha ilegible")
        expect(texto).toContain("faltan 0,00000493")
    })
})

describe("renderAssetAvisoExistencias", () => {
    beforeEach(() => {
        document.body.innerHTML = `<span id="assetStatAvisoExistencias" class="hidden">!</span>`
        invalidarRendimientoBatch()
    })

    const respuesta = (cuerpo) => vi.fn(async () => new Response(JSON.stringify(cuerpo), { status: 200 }))

    it("muestra la marca con el texto si el activo tiene salidas sin existencias", async () => {
        globalThis.fetch = respuesta({
            apple: { salidasSinExistencias: [{ fecha: "2026-01-11", cantidad: 3, faltan: 1, comision: false }] }
        })
        await renderAssetAvisoExistencias("apple")
        const marca = document.getElementById("assetStatAvisoExistencias")
        expect(marca.classList.contains("hidden")).toBe(false)
        expect(marca.title).toContain("faltan 1")
    })

    it("la oculta si todo cuadra", async () => {
        globalThis.fetch = respuesta({ apple: { salidasSinExistencias: [] } })
        await renderAssetAvisoExistencias("apple")
        expect(document.getElementById("assetStatAvisoExistencias").classList.contains("hidden")).toBe(true)
    })

    it("tras invalidar vuelve a pedir el dato al servidor", async () => {
        globalThis.fetch = respuesta({ apple: { salidasSinExistencias: [] } })
        await renderAssetAvisoExistencias("apple")
        await renderAssetAvisoExistencias("apple")
        expect(globalThis.fetch).toHaveBeenCalledTimes(1)
        invalidarRendimientoBatch()
        await renderAssetAvisoExistencias("apple")
        expect(globalThis.fetch).toHaveBeenCalledTimes(2)
    })
})
