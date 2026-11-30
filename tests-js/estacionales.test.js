// Pruebas de la página «Estacionales» de Planificación: los cálculos de
// js/cartera/estacionales-calculo.js (resultado diario de tu dinero, años, meses
// y totales) y lo que decide js/cartera/estacionales.js con las respuestas del
// servidor (series por activo, activos nunca tenidos, tabla).
import { runInThisContext } from "node:vm"

import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

import { cargarScript } from "./cargar.js"

const dia = (fecha) => Date.parse(`${fecha}T00:00:00Z`) / 86400000
const utc = (fecha, hora = 0) => Date.parse(`${fecha}T${String(hora).padStart(2, "0")}:00:00Z`) / 1000
// Posición de un activo: [fecha, precio, cantidad] -> Map día -> {precio, cantidad}.
const posicion = (...dias) => new Map(dias.map(([fecha, precio, cantidad]) => [dia(fecha), { precio, cantidad }]))

beforeAll(() => {
    cargarScript("js/core/shared-utils.js")
    cargarScript("js/analisis/fundamentales.js")
    cargarScript("js/cartera/assets-grafico.js")
    cargarScript("js/cartera/assets-grafico-modos.js")
    cargarScript("js/cartera/assets-detalle-mercado.js")
    cargarScript("js/cartera/estacionales-calculo.js")
    cargarScript("js/cartera/estacionales.js")
})

describe("día de cada punto", () => {
    it("lleva al mismo día las aperturas de bolsas de distintos husos", () => {
        const lunes = dia("2026-01-05")
        expect(window.estDiaSesion(utc("2026-01-05", 7))).toBe(lunes) // Xetra
        expect(window.estDiaSesion(utc("2026-01-05", 14) - 1800)).toBe(lunes) // Nueva York, 13:30
        expect(window.estDiaSesion(utc("2026-01-05", 0))).toBe(lunes) // Tokio, cripto
        expect(window.estDiaSesion(utc("2026-01-04", 22))).toBe(lunes) // divisas: abre la víspera
        expect(window.estDiaSesion(utc("2026-01-04", 21))).toBe(lunes) // oro en verano
    })

    it("el instante de un día cae a mediodía UTC de ese día", () => {
        const ts = window.estTsDeDia(dia("2026-03-10"))
        expect(new Date(ts * 1000).toISOString()).toBe("2026-03-10T12:00:00.000Z")
    })

    it("un snapshot de última hora se queda en su día y una vela de la víspera pasa al siguiente", () => {
        expect(window.estDiaDePunto({ ts: utc("2026-01-05", 23) })).toBe(dia("2026-01-05"))
        expect(window.estDiaDePunto({ ts: utc("2026-01-04", 22), fuente: "tradingview" })).toBe(dia("2026-01-05"))
    })
})

describe("posición por día", () => {
    it("saca la cantidad del valor y descarta operaciones y precios no válidos", () => {
        const resultado = window.estPosicionPorDia([
            { ts: utc("2026-01-06", 7), valor: 30, precio: 10, fuente: "tradingview" },
            { ts: utc("2026-01-05", 7), valor: 0, precio: 9, fuente: "tradingview" },
            { ts: utc("2026-01-05", 10), valor: 20, precio: 9.5, fuente: "operacion" },
            { ts: utc("2026-01-07", 7), valor: 30, precio: null, fuente: "tradingview" },
            { ts: utc("2026-01-08", 7), valor: 30, precio: 0, fuente: "tradingview" }
        ])
        expect([...resultado.entries()]).toEqual([
            [dia("2026-01-05"), { precio: 9, cantidad: 0, ajuste: 0, entrada: 0 }],
            [dia("2026-01-06"), { precio: 10, cantidad: 3, ajuste: 0, entrada: 0 }]
        ])
    })

    it("con dos puntos el mismo día queda el último", () => {
        const resultado = window.estPosicionPorDia([
            { ts: utc("2026-01-05", 23), valor: 22, precio: 11 },
            { ts: utc("2026-01-05", 1), valor: 10, precio: 10 }
        ])
        expect(resultado.get(dia("2026-01-05"))).toEqual({ precio: 11, cantidad: 2, ajuste: 0, entrada: 0 })
    })

    it("en las velas que abren la víspera, la cantidad va con la fecha natural", () => {
        // Oro: la vela del martes abre el lunes a las 22:00 UTC y el servidor le
        // pone la cantidad del lunes. La compra del martes sale en la del miércoles.
        const vela = (fecha, valor, precio) => ({ ts: utc(fecha, 22), valor, precio, fuente: "tradingview" })
        const resultado = window.estPosicionPorDia([
            vela("2026-01-05", 0, 100), // sesión del martes 6, cantidad del lunes 5
            vela("2026-01-06", 220, 110), // sesión del miércoles 7, cantidad del martes 6
            vela("2026-01-07", 240, 120) // sesión del jueves 8, cantidad del miércoles 7
        ])
        expect(resultado.get(dia("2026-01-06")).cantidad).toBeCloseTo(2) // la compra del martes
        expect(resultado.get(dia("2026-01-07")).cantidad).toBeCloseTo(2)
        // El último día aún no tiene la vela siguiente: se queda con lo último sabido.
        expect(resultado.get(dia("2026-01-08")).cantidad).toBeCloseTo(2)
    })

    it("suma a la cantidad las operaciones que la última cantidad sabida aún no tiene", () => {
        // Oro: la vela del viernes 9 lleva la cantidad del jueves 8 y la siguiente
        // es la del domingo 11. La compra del viernes tiene que contar ya el viernes.
        const vela = (fecha, valor, precio) => ({ ts: utc(fecha, 22), valor, precio, fuente: "tradingview" })
        const resultado = window.estPosicionPorDia(
            [vela("2026-01-08", 0, 100), vela("2026-01-11", 330, 110)],
            [{ tipo: "compra", fecha: "09-01-2026", cantidad: 3, precioEur: 100 }]
        )
        expect(resultado.get(dia("2026-01-09")).cantidad).toBeCloseTo(3)
        expect(resultado.get(dia("2026-01-12")).cantidad).toBeCloseTo(3) // ya la trae el servidor: no se suma dos veces
    })

    it("apunta lo pagado de más o de menos y el dinero que entra el día de cada operación", () => {
        const punto = (fecha, valor, precio) => ({ ts: utc(fecha, 7), valor, precio, fuente: "tradingview" })
        const resultado = window.estPosicionPorDia(
            [punto("2026-01-09", 0, 100), punto("2026-01-12", 200, 100), punto("2026-01-13", 0, 110)],
            [
                { tipo: "compra", fecha: "10-01-2026", cantidad: 2, precioEur: 105 }, // sábado: va al lunes
                { tipo: "venta", fecha: "13-01-2026", cantidad: 2, precioEur: 112 },
                { tipo: "otro", fecha: "13-01-2026", cantidad: 5, precioEur: 1 },
                { tipo: "compra", fecha: "sin fecha", cantidad: 1, precioEur: 1 }
            ]
        )
        expect(resultado.get(dia("2026-01-12"))).toMatchObject({ ajuste: -10, entrada: 210 })
        expect(resultado.get(dia("2026-01-13"))).toMatchObject({ ajuste: 4, entrada: 0 })
    })

    it("una operación sin precio entra al cierre del día", () => {
        const resultado = window.estPosicionPorDia(
            [{ ts: utc("2026-01-12", 7), valor: 300, precio: 100, fuente: "tradingview" }],
            [{ tipo: "compra", fecha: "12-01-2026", cantidad: 3, precioEur: null }]
        )
        expect(resultado.get(dia("2026-01-12"))).toMatchObject({ ajuste: 0, entrada: 300 })
    })

    it("lee la fecha de las operaciones", () => {
        expect(window.estDiaDeFecha("05-01-2026")).toBe(dia("2026-01-05"))
        expect(window.estDiaDeFecha("2026-01-05")).toBeNull()
        expect(window.estDiaDeFecha(null)).toBeNull()
    })

    it("sabe si el activo llegó a estar en cartera", () => {
        expect(window.estTuvoPosicion(posicion(["2026-01-05", 10, 0], ["2026-01-06", 11, 1]))).toBe(true)
        expect(window.estTuvoPosicion(posicion(["2026-01-05", 10, 0]))).toBe(false)
        expect(window.estTuvoPosicion(window.estPosicionPorDia(null))).toBe(false)
    })
})

describe("resultado diario de tu dinero", () => {
    it("gana lo que tenías ayer por lo que se movió el precio", () => {
        const diario = window.estDiarioDinero([
            posicion(["2026-01-05", 10, 2], ["2026-01-06", 11, 2], ["2026-01-07", 9, 2])
        ])
        expect(diario).toEqual([
            { dia: dia("2026-01-06"), resultado: 2, capital: 20 },
            { dia: dia("2026-01-07"), resultado: -4, capital: 22 }
        ])
    })

    it("comprar no cuenta como ganancia ni vender como pérdida", () => {
        const diario = window.estDiarioDinero([
            posicion(
                ["2026-01-05", 10, 0],
                ["2026-01-06", 10, 5], // compra 5 a 10
                ["2026-01-07", 12, 5], // +2 × 5
                ["2026-01-08", 12, 0], // vende todo al precio del día
                ["2026-01-09", 20, 0] // ya no tienes nada: no cuenta
            )
        ])
        expect(diario.map((r) => r.resultado)).toEqual([10, 0])
        expect(diario.map((r) => r.capital)).toEqual([50, 60])
    })

    it("un mercado cerrado cuenta como 0 % y su dinero sigue en el capital", () => {
        const diario = window.estDiarioDinero([
            posicion(["2026-01-09", 100, 1], ["2026-01-10", 110, 1], ["2026-01-11", 110, 1]), // cripto
            posicion(["2026-01-09", 50, 2], ["2026-01-12", 55, 2]) // acción: no abre en fin de semana
        ])
        const sabado = diario.find((r) => r.dia === dia("2026-01-10"))
        expect(sabado).toEqual({ dia: dia("2026-01-10"), resultado: 10, capital: 200 })
        const lunes = diario.find((r) => r.dia === dia("2026-01-12"))
        expect(lunes.resultado).toBeCloseTo(10) // la acción, +5 × 2 desde el viernes
    })

    it("la primera compra cuenta lo pagado de más y su dinero ya es capital ese día", () => {
        const diario = window.estDiarioDinero([
            new Map([
                [1, { precio: 100, cantidad: 0, ajuste: 0, entrada: 0 }],
                [2, { precio: 100, cantidad: 2, ajuste: -10, entrada: 210 }], // compra 2 a 105
                [3, { precio: 110, cantidad: 2, ajuste: 0, entrada: 0 }]
            ])
        ])
        expect(diario).toEqual([
            { dia: 2, resultado: -10, capital: 210 },
            { dia: 3, resultado: 20, capital: 200 }
        ])
        // En total, 210 € pagados que valen 220 €: +10 €.
        expect(window.estTotales(diario, "eur").total).toBeCloseTo(10)
    })

    it("los días sin nada invertido no aparecen", () => {
        expect(window.estDiarioDinero([posicion(["2026-01-05", 10, 0], ["2026-01-06", 11, 0])])).toEqual([])
        expect(window.estDiarioDinero([])).toEqual([])
    })

    it("el % encadena la rentabilidad de cada día", () => {
        const primero = window.estAcumular(0, { resultado: 10, capital: 100 }, "pct")
        expect(primero).toBeCloseTo(10)
        expect(window.estAcumular(primero, { resultado: -11, capital: 110 }, "pct")).toBeCloseTo(-1)
        expect(window.estAcumular(5, { resultado: -2, capital: 100 }, "eur")).toBe(3)
    })
})

describe("años, meses y totales", () => {
    // 2025 entero con una unidad y 2026 desde marzo con dos.
    let registros

    beforeAll(() => {
        registros = window.estDiarioDinero([
            posicion(
                ["2024-12-31", 100, 1],
                ["2025-01-02", 110, 1],
                ["2025-02-03", 99, 1],
                ["2025-12-31", 120, 0], // vende todo el último día del año
                ["2026-03-02", 100, 2], // y vuelve a comprar en marzo
                ["2026-03-03", 105, 2]
            )
        ])
    })

    it("cada año acumula desde el 1 de enero en euros", () => {
        const series = window.estSeriesAnuales(registros, "eur")
        expect(series.map((s) => s.anio)).toEqual([2025, 2026])
        const [s2025, s2026] = series
        expect(s2025.valores[1]).toBeCloseTo(10) // 2 de enero
        expect(s2025.ultimo).toBeCloseTo(20)
        expect(s2025.parcial).toBe(false)
        expect(s2026.ultimo).toBeCloseTo(10) // +5 × 2 el 3 de marzo
        expect(s2026.parcial).toBe(true)
        expect(s2026.ultimoDia).toBe(window.assetGraficoDiaEstacional(2, 3))
    })

    it("en % el año compone los días", () => {
        const [s2025] = window.estSeriesAnuales(registros, "pct")
        expect(s2025.ultimo).toBeCloseTo(20) // 100 -> 120 con el mismo dinero
    })

    it("la tabla deja sin valor los meses sin dinero", () => {
        const tabla = window.estTablaMensual(registros, "eur")
        expect(tabla.anyos.map((f) => f.anyo)).toEqual([2026, 2025])
        const [f2026, f2025] = tabla.anyos
        expect(f2025.meses[0]).toBeCloseTo(10)
        expect(f2025.meses[1]).toBeCloseTo(-11)
        expect(f2025.meses[11]).toBeCloseTo(21)
        expect(f2025.meses[5]).toBeNull()
        expect(f2025.total).toBeCloseTo(20)
        expect(f2026.meses[0]).toBeNull() // sin nada invertido hasta marzo
        expect(f2026.meses[2]).toBeCloseTo(10)
        expect(f2026.parcial).toBe(true)
    })

    it("los totales dan cada año, todo el periodo y desde cuándo", () => {
        const totales = window.estTotales(registros, "eur")
        expect(totales.porAnio.get(2025)).toBeCloseTo(20)
        expect(totales.porAnio.get(2026)).toBeCloseTo(10)
        expect(totales.total).toBeCloseTo(30)
        expect(totales.desde).toBe(dia("2025-01-02"))
        expect(window.estTotales([], "eur")).toEqual({ porAnio: new Map(), total: null, desde: null })
    })

    it("la cabecera cuenta los años cerrados y deja fuera el año en curso", () => {
        const tabla = window.estTablaMensual(registros, "eur")
        const resumen = window.estResumenCabecera(tabla, 2026)
        expect(resumen.ytd).toBeCloseTo(10)
        expect(resumen.aniosCerrados).toBe(1)
        expect(resumen.mediaAnual).toBeCloseTo(20)
        expect(resumen.aniosAlza).toBe(1)
        expect(resumen.mejorMes.mes).toBe(11)
        expect(resumen.peorMes.mes).toBe(1)
    })

    it("un año empezado a mitad cuenta como cerrado", () => {
        const tabla = {
            anyos: [
                { anyo: 2026, meses: Array(12).fill(null), total: 5, parcial: false },
                { anyo: 2024, meses: Array(12).fill(null), total: -3, parcial: true }
            ]
        }
        expect(window.estAniosCerrados(tabla, 2026).map((f) => f.anyo)).toEqual([2024])
        expect(window.estAniosCerrados(null, 2026)).toEqual([])
    })

    it("la media por columna usa solo los años con ese mes", () => {
        const columnas = window.estResumenColumnas(window.estTablaMensual(registros, "eur"), 2026)
        expect(columnas[2].media).toBeCloseTo(10)
        expect(columnas[2].total).toBe(1)
        expect(columnas[5]).toEqual({ media: null, subidas: 0, caidas: 0, total: 0 })
        expect(columnas[12].total).toBe(1)
    })
})

describe("elegir por tipo", () => {
    const activos = [
        { id: "btc", tipo: "cripto" },
        { id: "eth", tipo: "cripto" },
        { id: "aapl", tipo: "acciones" },
        { id: "vwce", tipo: "etfs" }
    ]
    const ids = (conjunto) => [...conjunto].sort()

    it("con todo elegido, un tipo deja solo ese tipo", () => {
        const todos = new Set(activos.map((a) => a.id))
        expect(ids(window.estAlternarTipo(activos, todos, "cripto"))).toEqual(["btc", "eth"])
    })

    it("añade un tipo que no estaba y quita uno que estaba entero", () => {
        const conAcciones = window.estAlternarTipo(activos, new Set(["btc", "eth"]), "acciones")
        expect(ids(conAcciones)).toEqual(["aapl", "btc", "eth"])
        expect(ids(window.estAlternarTipo(activos, conAcciones, "cripto"))).toEqual(["aapl"])
    })

    it("completa un tipo elegido a medias", () => {
        expect(ids(window.estAlternarTipo(activos, new Set(["btc", "aapl"]), "cripto"))).toEqual([
            "aapl",
            "btc",
            "eth"
        ])
    })

    it("quitar el último tipo vuelve a elegir todo", () => {
        expect(ids(window.estAlternarTipo(activos, new Set(["aapl"]), "acciones"))).toEqual([
            "aapl",
            "btc",
            "eth",
            "vwce"
        ])
    })
})

describe("series de los activos", () => {
    let respuestas

    beforeEach(() => {
        respuestas = {}
        globalThis.fetch = vi.fn(async (url) => {
            const ruta = new URL(url, "http://x")
            const cuerpo = respuestas[ruta.pathname]
            if (cuerpo === undefined) return { ok: false, status: 503, json: async () => ({}) }
            return { ok: true, json: async () => cuerpo }
        })
    })

    it("pide el rango TODO con el ticker y guarda la serie con sus operaciones", async () => {
        respuestas["/api/activos/oro/grafico"] = {
            ok: true,
            puntos: [{ ts: 1, valor: 1, precio: 1 }],
            operaciones: [{ tipo: "compra" }]
        }
        const serie = await window.estPedirSerie({ id: "oro", ticker: "OANDA:XAUEUR" })
        expect(serie.puntos).toHaveLength(1)
        expect(serie.operaciones).toHaveLength(1)
        const url = new URL(globalThis.fetch.mock.calls[0][0], "http://x")
        expect(url.searchParams.get("rango")).toBe("TODO")
        expect(url.searchParams.get("tv")).toBe("OANDA:XAUEUR")
        await window.estPedirSerie({ id: "oro", ticker: "OANDA:XAUEUR" })
        expect(globalThis.fetch).toHaveBeenCalledTimes(1)
    })

    it("sin ticker no manda tv y un fallo da null sin guardarse", async () => {
        expect(await window.estPedirSerie({ id: "piso", ticker: "" })).toBeNull()
        expect(new URL(globalThis.fetch.mock.calls[0][0], "http://x").searchParams.has("tv")).toBe(false)
        respuestas["/api/activos/piso/grafico"] = { ok: true, puntos: [] }
        expect(await window.estPedirSerie({ id: "piso", ticker: "" })).toEqual({ puntos: [], operaciones: [] })
    })

    it("se queda con los activos que tuviste, vendidos incluidos, en el orden de la Vista general", async () => {
        const punto = (fecha, valor, precio) => ({ ts: utc(fecha, 7), valor, precio, fuente: "tradingview" })
        respuestas["/api/activos"] = {
            assets: [
                { id: "nunca", name: "Nunca", type: "acciones", order: 0 },
                { id: "grande", name: "Grande", type: "cripto", order: 3 },
                { id: "vendido", name: "Vendido", type: "acciones", order: 1 },
                { id: "roto", name: "Roto", type: "etfs", order: 2 }
            ]
        }
        respuestas["/api/activos/nunca/grafico"] = { ok: true, puntos: [punto("2026-01-05", 0, 10)] }
        respuestas["/api/activos/vendido/grafico"] = {
            ok: true,
            puntos: [punto("2026-01-05", 20, 10), punto("2026-01-06", 0, 11)]
        }
        respuestas["/api/activos/grande/grafico"] = { ok: true, puntos: [punto("2026-01-05", 500, 50)] }
        await window.estCargarActivos()
        // Son `let` del script: viven en el ámbito global léxico, no en window.
        const cargados = runInThisContext(
            "_estActivos.map((a) => [a.id, a.valorActual]).concat([['fallidos', _estFallidos]])"
        )
        expect(cargados).toEqual([
            ["vendido", 0],
            ["grande", 500],
            ["fallidos", 1]
        ])
    })

    it("sin order desempata por nombre", async () => {
        const punto = { ts: utc("2026-01-05", 7), valor: 10, precio: 1, fuente: "tradingview" }
        respuestas["/api/activos"] = {
            assets: [
                { id: "b", name: "Beta", type: "acciones" },
                { id: "a", name: "Alfa", type: "acciones" }
            ]
        }
        respuestas["/api/activos/a/grafico"] = { ok: true, puntos: [punto] }
        respuestas["/api/activos/b/grafico"] = { ok: true, puntos: [punto] }
        await window.estCargarActivos()
        expect(runInThisContext("_estActivos.map((a) => a.id)")).toEqual(["a", "b"])
    })
})

describe("años del gráfico", () => {
    // Las preferencias viven en app-core.js, que no se carga aquí: dobles en memoria.
    beforeAll(() => {
        const preferencias = {}
        window.getChartPref = (clave, defecto = null) => preferencias[clave] ?? defecto
        window.setChartPref = (clave, valor) => {
            preferencias[clave] = valor
        }
    })

    it("por defecto y con «todos» guardado se ven todos los años", () => {
        const disponibles = [2019, 2020, 2021, 2022, 2023, 2024, 2025]
        expect(window.estAniosElegidos(disponibles)).toEqual(disponibles)
        window.setChartPref("estacionalesAniosElegidos", "*")
        expect(window.estAniosElegidos(disponibles)).toEqual(disponibles)
    })

    it("respeta una elección guardada, también la de ninguno", () => {
        window.setChartPref("estacionalesAniosElegidos", "2020,2025")
        expect(window.estAniosElegidos([2020, 2024, 2025])).toEqual([2020, 2025])
        window.setChartPref("estacionalesAniosElegidos", "")
        expect(window.estAniosElegidos([2020, 2024, 2025])).toEqual([])
    })
})

describe("tareas en paralelo", () => {
    it("respeta el tope y devuelve en orden", async () => {
        let enCurso = 0
        let maximo = 0
        const tarea = (valor) => async () => {
            enCurso++
            maximo = Math.max(maximo, enCurso)
            await new Promise((resolver) => setTimeout(resolver, 1))
            enCurso--
            return valor
        }
        const resultados = await window.estEnParalelo([1, 2, 3, 4, 5].map(tarea), 2)
        expect(resultados).toEqual([1, 2, 3, 4, 5])
        expect(maximo).toBe(2)
    })
})

describe("tabla", () => {
    const tabla = {
        anyos: [
            { anyo: 2026, meses: [12.5, ...Array(11).fill(null)], total: 12.5, parcial: true },
            { anyo: 2025, meses: [-3, ...Array(11).fill(null)], total: -3, parcial: false }
        ]
    }

    it("en euros pinta importes con signo, la media y el año parcial", () => {
        const html = window.estHtmlTabla(tabla, "eur")
        expect(html).toContain("Media")
        expect(html).toContain("Subidas y caídas")
        expect(html).toContain("+12,50 €")
        expect(html).toContain("2026 *")
    })

    it("en % pinta porcentajes", () => {
        expect(window.estHtmlTabla(tabla, "pct")).toContain("+12,50 %")
    })

    it("sin datos enseña un mensaje", () => {
        expect(window.estHtmlTabla({ anyos: [] }, "eur")).toContain("Sin días con dinero")
    })
})
