// La cripto perdida en comisiones tiene que salir en «Comisiones» y en el bruto
// sin mover el neto, y el reparto por origen tiene que sumar la cantidad en cartera.
import { afterEach, beforeAll, describe, expect, it } from "vitest"
import { runInThisContext } from "node:vm"

import { cargarModulo, cargarScript } from "./cargar.js"

const COMISION_RED = 0.00002213

const compra = (fecha, cantidad, importe, comisionFiat) => ({
    fechaOperacion: fecha,
    tipoOperacion: "Compra",
    participaciones: String(cantidad),
    precioParticipacion: String((importe - comisionFiat) / cantidad),
    currency: "EUR",
    capitalInvertidoBruto: String(importe),
    comisionesFiat: String(comisionFiat)
})

const ACTIVO = {
    id: "bitcoin",
    name: "Bitcoin",
    symbol: "BTC",
    type: "cripto",
    price: "68000",
    currency: "EUR",
    rows: [compra("01-09-2026", 0.002, 130, 0.5), compra("01-10-2026", 0.001, 70, 0.25)],
    operationRows: []
}

const entreWallets = {
    assetId: "bitcoin",
    fechaOperacion: "01-11-2026",
    walletTipo: "entre_wallet",
    total: "0.0029",
    comisionRed: String(COMISION_RED)
}

const fijarTransacciones = (filas) => {
    window.__filasPrueba = filas
    runInThisContext("externalTransaccionesRowsCache = window.__filasPrueba")
}

const fijarVentas = (filas) => {
    window.__filasPrueba = filas
    runInThisContext("externalVentasRowsCache = window.__filasPrueba")
}

beforeAll(() => {
    cargarScript("js/core/dom.js")
    cargarScript("js/core/shared-utils.js")
    cargarModulo("js/cartera/assets.js")
    cargarScript("js/cripto/operaciones.js")
})

afterEach(() => {
    fijarTransacciones([])
    fijarVentas([])
})

describe("cripto gastada en comisiones en el panel", () => {
    it("enseña la cantidad con su símbolo en minúsculas", () => {
        expect(buildComisionCriptoTexto(ACTIVO, COMISION_RED)).toBe("0,00002213 btc")
    })

    it("sin comisiones cripto no enseña nada", () => {
        expect(buildComisionCriptoTexto(ACTIVO, 0)).toBe("")
    })

    it("un activo que no es cripto no enseña nada", () => {
        expect(buildComisionCriptoTexto({ ...ACTIVO, type: "acciones" }, COMISION_RED)).toBe("")
    })

    it("oculta el elemento cuando no hay texto y lo enseña cuando lo hay", () => {
        document.body.innerHTML = '<span id="detFeesCripto" hidden></span>'
        const elemento = document.getElementById("detFeesCripto")

        pintarComisionCripto("0,00002213 BTC")
        expect(elemento.hidden).toBe(false)
        expect(elemento.textContent).toBe("0,00002213 BTC")

        pintarComisionCripto("")
        expect(elemento.hidden).toBe(true)
    })
})

// El reparto lo calcula el servidor (tests/test_resumen_activo.py); aquí, cómo
// se convierte en porciones del quesito y en su pie.
describe("participaciones por origen", () => {
    const conResumen = (comisionesCripto, porOrigen) => ({
        ...ACTIVO,
        resumen: {
            comisionesCripto,
            porOrigen: { spot: 0, operacion: 0, transaccion: 0, conversion: 0, canje: 0, ...porOrigen },
            sinCambio: []
        }
    })
    const conComision = conResumen(COMISION_RED, { spot: 0.003 - COMISION_RED })

    it("añade una porción con la cripto perdida, igual a la del panel", async () => {
        const partes = await buildAssetTodosOrigenPartes(conComision)
        const comisiones = partes.find((parte) => parte.etiqueta === "Comisiones")

        expect(comisiones.valor).toBeCloseTo(COMISION_RED, 12)
        expect(comisiones.color).toBe("#e5484d")
    })

    it("el pie da la cantidad en cartera y aparte las comisiones", async () => {
        const pie = buildAssetTodosOrigenPie(ACTIVO, await buildAssetTodosOrigenPartes(conComision))

        expect(pie).toBe("Total: 0,00297787 · Comisiones: 0,00002213 btc")
    })

    it("sin comisiones el pie solo da el total", async () => {
        const pie = buildAssetTodosOrigenPie(ACTIVO, await buildAssetTodosOrigenPartes(conResumen(0, { spot: 0.003 })))

        expect(pie).toBe("Total: 0,003")
    })

    it("cada origen va en su propia porción", async () => {
        const porOrigen = { spot: 1, operacion: 2, transaccion: 3, conversion: 4, canje: 5 }

        const partes = await buildAssetTodosOrigenPartes(conResumen(0, porOrigen))

        expect(partes.map((parte) => [parte.etiqueta, parte.valor])).toEqual([
            ["Compras spot", 1],
            ["Operaciones spot", 2],
            ["Recibidas", 3],
            ["Conversiones", 4],
            ["Canjes", 5],
            ["Comisiones", 0]
        ])
        expect(partes.find((parte) => parte.etiqueta === "Recibidas").color).toBe("#d9a520")
        expect(sumarAssetTodosPosicion(partes)).toBe(15)
    })
})

describe("filas de la pestaña Todos", () => {
    it("incluye la transacción, con la comisión en cripto y sin importe", () => {
        fijarTransacciones([entreWallets])

        const filas = buildAssetTodosRows(ACTIVO)
        const fila = filas.find((candidata) => candidata.origen === "transaccion")

        expect(filas).toHaveLength(3)
        expect(fila.tipo).toBe("Entre wallet")
        expect(fila.importe).toBe("")
        expect(fila.comisiones).toContain("btc")
    })

    it("una transacción sin comisión deja la celda vacía", () => {
        fijarTransacciones([{ ...entreWallets, comisionRed: "" }])

        const fila = buildAssetTodosRows(ACTIVO).find((candidata) => candidata.origen === "transaccion")

        expect(fila.comisiones).toBe("")
    })

    const origenVisibleDe = (transaccion) => {
        fijarTransacciones([transaccion])
        return buildAssetTodosRows(ACTIVO).find((candidata) => candidata.origen === "transaccion").origenVisible
    }

    it("lo recibido se rotula como recibida", () => {
        expect(origenVisibleDe({ ...entreWallets, walletTipo: "recibida", comisionRed: "" })).toBe("recibida")
        expect(ASSET_TODOS_ORIGENES.recibida.etiqueta).toBe("Recibida")
    })

    it("un movimiento entre wallets con comisión se rotula como comisión de transacción", () => {
        expect(origenVisibleDe(entreWallets)).toBe("comisionTransaccion")
        expect(ASSET_TODOS_ORIGENES.comisionTransaccion.etiqueta).toBe("Com. transacción")
    })

    it("un movimiento entre wallets sin comisión sigue siendo una transacción", () => {
        expect(origenVisibleDe({ ...entreWallets, comisionRed: "" })).toBe("transaccion")
        expect(origenVisibleDe({ ...entreWallets, comisionRed: "0" })).toBe("transaccion")
    })

    // La cantidad enviada sale de la cartera: la comisión no es lo principal de la fila.
    it("un envío con comisión sigue siendo una transacción", () => {
        expect(origenVisibleDe({ ...entreWallets, walletTipo: "enviada" })).toBe("transaccion")
    })
})
