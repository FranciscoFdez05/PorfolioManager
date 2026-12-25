// Conceptos de gasto: las sugerencias del formulario (js/finanzas/gastos.js) y
// el desglose por concepto del popup de Métricas (js/analisis/metricas-flujos.js).
//
// El concepto es texto libre; si las sugerencias o el agrupado distinguen
// «Amazon» de «amazon», el desglose parte un mismo concepto en dos filas.
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest"

import { cargarModulo, cargarScript } from "./cargar.js"

beforeAll(() => {
    cargarScript("js/core/dom.js")
    cargarScript("js/core/shared-utils.js")
    cargarScript("js/core/app-core.js")
    cargarScript("js/finanzas/ahorro-calculos.js")
    cargarScript("js/finanzas/gastos.js")
    cargarModulo("js/analisis/metricas.js")
})

const MESES = {
    enero: {
        rows: [
            { nombre: "Amazon", tipo: "Compras", cantidad: "20" },
            { nombre: "Mercadona", tipo: "Compras", cantidad: "50" },
            { nombre: "amazon", tipo: "compras", cantidad: "15" },
            { nombre: "La Tagliatella", tipo: "Comidas/Cenas", cantidad: "40" }
        ]
    },
    febrero: {
        rows: [
            { nombre: "Amazón", tipo: "Compras", cantidad: "10" },
            { nombre: "", tipo: "Compras", cantidad: "5" },
            { nombre: "Cena (parte de otros)", tipo: "Pagos fraccionados", cantidad: "60" },
            { nombre: "Cena", tipo: "Comidas/Cenas", cantidad: "30" }
        ]
    }
}

describe("conceptosFrecuentes", () => {
    it("ordena por veces usado y agrupa sin mayúsculas ni tildes", () => {
        expect(conceptosFrecuentes(MESES, "Compras")).toEqual(["Amazon", "Mercadona"])
    })

    it("solo devuelve los conceptos del tipo pedido, sin importar cómo se escribió el tipo", () => {
        expect(conceptosFrecuentes(MESES, "comidas/cenas")).toEqual(["Cena", "La Tagliatella"])
    })

    it("sin tipo devuelve todos y omite la parte de otros de un fraccionado", () => {
        const todos = conceptosFrecuentes(MESES)
        expect(todos[0]).toBe("Amazon")
        expect(todos).not.toContain("Cena (parte de otros)")
        expect(todos).toHaveLength(4)
    })

    it("respeta el límite y tolera datos vacíos", () => {
        expect(conceptosFrecuentes(MESES, "", 1)).toEqual(["Amazon"])
        expect(conceptosFrecuentes(null, "Compras")).toEqual([])
        expect(conceptosFrecuentes(MESES, "Tipo inexistente")).toEqual([])
    })
})

describe("conceptosFrecuentesConVeces y filtrarConceptosSugeridos", () => {
    it("cuenta las veces de cada concepto del tipo", () => {
        expect(conceptosFrecuentesConVeces(MESES, "Compras")).toEqual([
            { concepto: "Amazon", veces: 3 },
            { concepto: "Mercadona", veces: 1 }
        ])
    })

    it("filtra por lo escrito sin mayúsculas ni tildes", () => {
        const conceptos = conceptosFrecuentesConVeces(MESES, "Compras")
        expect(filtrarConceptosSugeridos(conceptos, "MERC").map((c) => c.concepto)).toEqual(["Mercadona"])
        expect(filtrarConceptosSugeridos(conceptos, "")).toEqual(conceptos)
    })

    it("no sugiere nada si lo escrito ya es un concepto existente", () => {
        const conceptos = conceptosFrecuentesConVeces(MESES, "Compras")
        expect(filtrarConceptosSugeridos(conceptos, "amazón")).toEqual([])
    })
})

describe("mVecesGastosPorTipo", () => {
    it("cuenta movimientos con importe por tipo y un cargo por mes de cada mensualidad", () => {
        const yearData = {
            year: "2020",
            months: MESES,
            mensualidades: [{ nombre: "Spotify", meses: { enero: "10", febrero: "10", marzo: "" } }]
        }
        const veces = mVecesGastosPorTipo(yearData, ["enero", "febrero"])
        expect(veces.Compras).toBe(4)
        // Mismo criterio que los importes por tipo (mComputeGastosData): el tipo tal cual se escribió.
        expect(veces.compras).toBe(1)
        expect(veces["Comidas/Cenas"]).toBe(2)
        expect(veces.Mensualidades).toBe(2)
        expect(mVecesGastosPorTipo(yearData, ["enero"]).Mensualidades).toBe(1)
    })
})

describe("mAgruparPorConcepto", () => {
    const filas = [
        { nombre: "Amazon", cantidad: 20 },
        { nombre: "amazón", cantidad: 10 },
        { nombre: "Mercadona", cantidad: 50 },
        { nombre: "—", cantidad: 20 }
    ]

    it("suma por concepto, calcula el porcentaje y ordena por importe", () => {
        expect(mAgruparPorConcepto(filas)).toEqual([
            { concepto: "Mercadona", total: 50, veces: 1, pct: 50 },
            { concepto: "Amazon", total: 30, veces: 2, pct: 30 },
            { concepto: "Sin concepto", total: 20, veces: 1, pct: 20 }
        ])
    })

    it("junta lo que pasa del máximo en una fila Resto al final", () => {
        const grupos = mAgruparPorConcepto(filas, 1)
        expect(grupos).toHaveLength(2)
        expect(grupos[1]).toMatchObject({ resto: true, total: 50, veces: 3, pct: 50 })
        expect(grupos[1].concepto).toContain("2 conceptos")
    })

    it("sin movimientos devuelve una lista vacía y con importes a cero no divide entre cero", () => {
        expect(mAgruparPorConcepto([])).toEqual([])
        expect(mAgruparPorConcepto([{ nombre: "A", cantidad: 0 }])[0].pct).toBe(0)
    })
})

describe("mHtmlDesgloseConceptos", () => {
    it("no pinta nada con un solo concepto", () => {
        expect(mHtmlDesgloseConceptos([{ nombre: "Amazon", cantidad: 10 }])).toBe("")
    })

    it("escapa los conceptos y deja la fila Resto sin filtro", () => {
        const html = mHtmlDesgloseConceptos([
            { nombre: '<b>"x"</b>', cantidad: 10 },
            { nombre: "B", cantidad: 5 },
            { nombre: "C", cantidad: 1 }
        ])
        expect(html).not.toContain("<b>")
        expect(html).toContain("&lt;b&gt;")
        const contenedor = document.createElement("div")
        contenedor.innerHTML = mHtmlDesgloseConceptos(
            Array.from({ length: 12 }, (_, i) => ({ nombre: `C${i}`, cantidad: 12 - i }))
        )
        const resto = contenedor.querySelector(".gtConceptoResto")
        expect(resto).not.toBeNull()
        expect(resto.hasAttribute("data-concepto")).toBe(false)
        expect(contenedor.querySelectorAll(".gtConcepto[data-concepto]")).toHaveLength(10)
    })
})

describe("mRecurrentesPorTipo", () => {
    const yearData = {
        year: "2020",
        months: {
            enero: {
                rows: [
                    { nombre: "Cantina", tipo: "Cafe", cantidad: "1,50" },
                    { nombre: "cantina", tipo: "Cafe", cantidad: "1,50" },
                    { nombre: "Amazon", tipo: "Compras", cantidad: "30" },
                    { nombre: "Cena", tipo: "Comidas", cantidad: "20" },
                    { nombre: "Cena (parte de otros)", tipo: "Pagos fraccionados", cantidad: "40" },
                    { nombre: "", tipo: "Otros", cantidad: "5" }
                ]
            },
            febrero: {
                rows: [
                    { nombre: "Cantina", tipo: "Cafe", cantidad: "2" },
                    { nombre: "Amazón", tipo: "Otros", cantidad: "10" },
                    { nombre: "Cena (parte de otros)", tipo: "Pagos fraccionados", cantidad: "40" },
                    { nombre: "Gratis", tipo: "Otros", cantidad: "0" },
                    { nombre: "Gratis", tipo: "Otros", cantidad: "0" }
                ]
            }
        },
        mensualidades: [{ nombre: "Spotify", meses: { enero: "10", febrero: "10" } }]
    }
    const meses = ["enero", "febrero"]

    it("agrupa por tipo y, dentro, ordena los conceptos por veces", () => {
        const tipos = mRecurrentesPorTipo(yearData, meses)
        expect(tipos.map((t) => [t.tipo, t.total, t.veces])).toEqual([["Cafe", 5, 3]])
        expect(tipos[0].conceptos).toEqual([{ concepto: "Cantina", total: 5, veces: 3, valor: 5 }])
    })

    it("el mismo concepto en dos tipos son dos conceptos distintos", () => {
        // Amazon sale una vez en Compras y otra en Otros: en ninguno se repite.
        const conceptos = mRecurrentesPorTipo(yearData, meses).flatMap((t) => t.conceptos.map((c) => c.concepto))
        expect(conceptos).not.toContain("Amazon")
        const unaVez = mRecurrentesPorTipo(yearData, meses, { minVeces: 1 })
        expect(unaVez.find((t) => t.tipo === "Compras").conceptos[0].concepto).toBe("Amazon")
        expect(unaVez.find((t) => t.tipo === "Otros").conceptos[0].concepto).toBe("Amazón")
    })

    it("deja fuera lo que no se repite, la parte de otros, las mensualidades y los importes a cero", () => {
        const unaVez = mRecurrentesPorTipo(yearData, meses, { minVeces: 1 })
        const conceptos = unaVez.flatMap((t) => t.conceptos.map((c) => c.concepto))
        expect(conceptos).not.toContain("Cena (parte de otros)")
        expect(conceptos).not.toContain("Spotify")
        expect(conceptos).not.toContain("Gratis")
        expect(unaVez.map((t) => t.tipo)).not.toContain("Pagos fraccionados")
    })

    it("con medida veces reparte por número de apuntes y ordena los tipos por esa medida", () => {
        const tipos = mRecurrentesPorTipo(yearData, meses, { medida: "veces", minVeces: 1 })
        expect(tipos[0]).toMatchObject({ tipo: "Cafe", valor: 3 })
        expect(tipos[0].conceptos[0].valor).toBe(3)
    })

    it("el valor de cada tipo es la suma de sus conceptos, también con Resto", () => {
        const tipos = mRecurrentesPorTipo(yearData, meses, { minVeces: 1, maxPorTipo: 1 })
        tipos.forEach((t) => {
            expect(t.conceptos.reduce((s, c) => s + c.valor, 0)).toBeCloseTo(t.valor)
        })
        const otros = tipos.find((t) => t.tipo === "Otros")
        expect(otros.conceptos).toHaveLength(1)
        expect(mRecurrentesPorTipo(yearData, ["enero"]).map((t) => t.tipo)).toEqual(["Cafe"])
    })

    it("junta lo que pasa del máximo por tipo en Resto", () => {
        const datos = {
            months: {
                enero: {
                    rows: ["A", "A", "B", "B", "C", "C"].map((nombre) => ({ nombre, tipo: "Cafe", cantidad: "1" }))
                }
            }
        }
        const [cafe] = mRecurrentesPorTipo(datos, ["enero"], { maxPorTipo: 1 })
        expect(cafe.conceptos).toHaveLength(2)
        expect(cafe.conceptos[1]).toMatchObject({ resto: true, veces: 4, total: 4 })
    })

    it("sin datos devuelve una lista vacía", () => {
        expect(mRecurrentesPorTipo(null, meses)).toEqual([])
    })

    it("tono de concepto: el primero opaco y Resto el más apagado", () => {
        expect(mTonoConcepto("#e74c3c", 0)).toBe("#e74c3cff")
        expect(mTonoConcepto("#e74c3c", 9)).toBe("#e74c3c73")
        expect(mTonoConcepto("#e74c3c", 0, true)).toBe("#e74c3c4d")
    })
})

describe("barras apiladas de gastos e ingresos", () => {
    const gastos = {
        year: "2020",
        months: {
            enero: {
                rows: [
                    { tipo: "Compras", cantidad: "30" },
                    { tipo: "Cafe", cantidad: "2,50" },
                    { tipo: " Compras ", cantidad: "10" }
                ]
            },
            marzo: {
                rows: [
                    { tipo: "", cantidad: "5" },
                    { tipo: "Nada", cantidad: "0" }
                ]
            }
        },
        mensualidades: [{ nombre: "Spotify", meses: { enero: "10", febrero: "10" } }]
    }

    it("gastos: una serie por tipo, de mayor a menor, y cada mes suma lo mismo que el total mensual", () => {
        const series = mGastosMesPorTipo(gastos)
        expect(series.map((s) => s.label)).toEqual(["Compras", "Mensualidades", "Sin tipo", "Cafe"])
        expect(series[0].data[0]).toBe(40)
        const { totalMes } = mComputeGastosData(gastos)
        M_GASTOS_KEYS.forEach((mk, i) => {
            expect(series.reduce((s, serie) => s + serie.data[i], 0)).toBeCloseTo(totalMes[mk])
        })
    })

    it("gastos: sin datos no hay series", () => {
        expect(mGastosMesPorTipo(null)).toEqual([])
    })

    it("ingresos: recurrentes por nombre y movimientos por tipo, solo importes positivos", () => {
        const ingresos = {
            recurrentes: [{ nombre: "Nómina", meses: { enero: "1500", febrero: "1500" } }],
            months: {
                enero: {
                    rows: [
                        { tipo: "Venta", cantidad: "100" },
                        { tipo: "Ajuste", cantidad: "-20" }
                    ]
                }
            }
        }
        const series = mIngresosMesPorTipo(ingresos)
        expect(series.map((s) => s.label)).toEqual(["Nómina", "Venta"])
        expect(series[0].data.slice(0, 3)).toEqual([1500, 1500, 0])
        expect(series[1].data[0]).toBe(100)
        expect(mIngresosMesPorTipo(null)).toEqual([])
    })
})

describe("mHtmlPanelMes", () => {
    it("respeta el orden dado (el de la columna) y omite las vacías", () => {
        const contenedor = document.createElement("div")
        contenedor.innerHTML = mHtmlPanelMes("Jun", [
            { label: "Tencent", color: "#bbbbbb", valor: 0.61 },
            { label: "Nada", color: "#cccccc", valor: 0 },
            { label: "Alphabet", color: "#aaaaaa", valor: 0.02 },
            { label: "Chevron", color: "#dddddd", valor: 0.19 }
        ])
        const nombres = [...contenedor.querySelectorAll("div > span:nth-child(2)")].map((s) => s.textContent)
        expect(nombres).toEqual(["Tencent", "Alphabet", "Chevron"])
        expect(contenedor.textContent).toContain("Jun")
    })

    it("escapa los nombres y no pinta nada si el mes no suma", () => {
        expect(mHtmlPanelMes("Ene", [{ label: "<b>x</b>", color: "#aaaaaa", valor: 1 }])).not.toContain("<b>")
        expect(mHtmlPanelMes("Ene", [{ label: "A", color: "#aaaaaa", valor: 0 }])).toBe("")
    })
})

describe("apilado por fecha", () => {
    it("mDiaDeFecha entiende los formatos guardados", () => {
        expect(mDiaDeFecha("05-03-2026")).toBe(5)
        expect(mDiaDeFecha("15-mar-26")).toBe(15)
        expect(mDiaDeFecha("2026-03-21")).toBe(21)
        expect(mDiaDeFecha("")).toBeNull()
        expect(mDiaDeFecha("sin fecha")).toBeNull()
    })

    it("mClaveOrden: manda el día, luego lo apuntado antes, y lo que no tiene día al final", () => {
        expect(mClaveOrden(3, 9)).toBeLessThan(mClaveOrden(4, 0))
        expect(mClaveOrden(3, 0)).toBeLessThan(mClaveOrden(3, 1))
        expect(mClaveOrden(31, 99)).toBeLessThan(mClaveOrden(null, 0))
    })

    it("mDatasetsPorOrden apila cada mes en su propio orden", () => {
        const categorias = [
            { label: "A", color: "#111111", data: [10, 5], orden: [2, 1] },
            { label: "B", color: "#222222", data: [20, 0], orden: [1, 9] },
            { label: "C", color: "#333333", data: [0, 7], orden: [0, 0] }
        ]
        const datasets = mDatasetsPorOrden(categorias)
        expect(datasets).toHaveLength(2)
        // Mes 0: B (día 1) abajo y A (día 2) encima. Mes 1: C abajo y A encima.
        expect(datasets[0]._labels).toEqual(["B", "C"])
        expect(datasets[0].data).toEqual([20, 7])
        expect(datasets[1]._labels).toEqual(["A", "A"])
        expect(datasets[1]._colors).toEqual(["#111111", "#111111"])
        const sinB = mDatasetsPorOrden(categorias, new Set(["B"]))
        expect(sinB[0]._labels).toEqual(["A", "C"])
    })

    it("mFilasDelMes lista los bloques de arriba abajo, como se ven", () => {
        const datasets = mDatasetsPorOrden([
            { label: "Primero", color: "#111111", data: [10], orden: [1] },
            { label: "Último", color: "#222222", data: [5], orden: [28] }
        ])
        const chart = { data: { datasets }, getDatasetMeta: () => ({ hidden: false }) }
        expect(mFilasDelMes(chart, 0).map((f) => f.label)).toEqual(["Último", "Primero"])
    })

    it("gastos: el orden de cada tipo es su primer gasto del mes; mensualidades, su día de cobro", () => {
        const datos = {
            year: "2020",
            months: {
                enero: {
                    rows: [
                        { fecha: "20-01-2020", tipo: "Compras", cantidad: "10" },
                        { fecha: "03-01-2020", tipo: "Cafe", cantidad: "2" },
                        { fecha: "05-01-2020", tipo: "Compras", cantidad: "5" }
                    ]
                }
            },
            mensualidades: [{ nombre: "Gym", diaCobro: "1", meses: { enero: "30" } }]
        }
        const porNombre = Object.fromEntries(mGastosMesPorTipo(datos).map((s) => [s.label, s.orden[0]]))
        expect(porNombre.Mensualidades).toBeLessThan(porNombre.Cafe)
        expect(porNombre.Cafe).toBeLessThan(porNombre.Compras)
        expect(porNombre.Compras).toBe(mClaveOrden(5, 2))
    })
})

describe("anillo de recurrentes: modo simple y avanzado", () => {
    const fila = (nombre, tipo, cantidad) => ({ nombre, tipo, cantidad })
    const yearData = {
        year: "2020",
        months: {
            enero: {
                rows: [
                    fila("Cantina", "Cafe", "2"),
                    fila("Cantina", "Cafe", "2"),
                    fila("Steam", "Compras", "10"),
                    fila("Steam", "Compras", "10")
                ]
            }
        }
    }
    let config
    let chartOriginal

    beforeEach(() => {
        chartOriginal = globalThis.Chart
        globalThis.Chart = class {
            constructor(_canvas, opciones) {
                config = opciones
            }
            destroy() {}
            resize() {}
        }
        setChartPref("metricasGastosRecurrentesModo", null)
        document.body.innerHTML = `
            <div id="mGastosRecurrentesTitle"></div>
            <div id="mGastosRecurrentesModo">
                <button data-modo="simple"></button><button data-modo="avanzado"></button>
            </div>
            <p id="mGastosRecurrentesVacio"></p>
            <div id="mGastosRecurrentesWrap">
                <canvas id="mChartGastosRecurrentes"></canvas>
                <ul id="mChartGastosRecurrentesLeyenda"></ul>
            </div>`
    })

    afterEach(() => {
        setChartPref("metricasGastosRecurrentesModo", null)
        globalThis.Chart = chartOriginal
        document.body.innerHTML = ""
    })

    it("por defecto es avanzado: anillo de conceptos y anillo de tipos", () => {
        mRenderGastosRecurrentes(yearData, ["enero"])
        expect(config.data.datasets.map((d) => d.data)).toEqual([
            [20, 4],
            [20, 4]
        ])
        expect(config.data.labels).toEqual(["Steam", "Cantina"])
        expect(document.querySelectorAll(".mRecConcepto")).toHaveLength(2)
        expect(document.querySelector("[data-modo=avanzado]").classList.contains("active")).toBe(true)
    })

    it("en simple solo quedan las categorías, con el mismo total", () => {
        setChartPref("metricasGastosRecurrentesModo", "simple")
        mRenderGastosRecurrentes(yearData, ["enero"])
        expect(config.data.datasets.map((d) => d.data)).toEqual([[20, 4]])
        expect(config.data.labels).toEqual(["Compras", "Cafe"])
        expect(document.querySelectorAll(".mRecTipoFila")).toHaveLength(2)
        expect(document.querySelectorAll(".mRecConcepto, .mRecConceptos")).toHaveLength(0)
        expect(config.options.plugins.tooltip.callbacks.title([{ datasetIndex: 0, dataIndex: 0 }])).toBe("Compras")
    })

    it("pulsar Simple guarda la preferencia", () => {
        mRenderGastosRecurrentes(yearData, ["enero"])
        document.querySelector("[data-modo=simple]").click()
        expect(getChartPref("metricasGastosRecurrentesModo")).toBe("simple")
    })
})
