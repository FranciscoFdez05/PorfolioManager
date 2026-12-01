// Página de Fundamentales (resultados, dividendos y noticias de los activos).
//
// Se comprueba lo que la página promete al leerla: que cada columna de la tabla
// sale de su dato y en un formato que `bindTableSort` sabe ordenar, que el panel
// desplegable solo enseña lo que hay, que el calendario pone cada fecha en su
// día (UTC) sin repetir eventos, que el feed no repite noticias compartidas y
// que el texto de la API llega escapado.
import { beforeAll, describe, expect, it } from "vitest"
import { runInThisContext } from "node:vm"
import { cargarScript } from "./cargar.js"

beforeAll(() => {
    cargarScript("js/core/dom.js")
    cargarScript("js/core/shared-utils.js")
    cargarScript("js/core/i18n.js")
    cargarScript("js/analisis/fundamentales.js")
    cargarScript("js/analisis/noticias-activos.js")
})

const AHORA_MS = Date.UTC(2026, 11, 1, 12, 0, 0)
const AHORA_S = AHORA_MS / 1000
// A las 11:59 UTC, como llegan las fechas de dividendo del scanner. EX_TARDE
// cae a última hora del día UTC: en el navegador de España ya sería el 1-dic,
// y la página debe seguir poniéndolo el 30-nov.
const EX_KO = Date.UTC(2026, 11, 1, 11, 59) / 1000
const PAGO_KO = Date.UTC(2026, 11, 15, 11, 59) / 1000
const EX_TARDE = Date.UTC(2026, 10, 30, 23, 59) / 1000

function fila(nombre, extra = {}) {
    return {
        id: nombre,
        name: nombre,
        symbol: nombre,
        type: "acciones",
        tvSymbol: `BME:${nombre}`,
        hasTicker: true,
        tienePosicion: true,
        resultados: null,
        noticias: [],
        error: null,
        ...extra
    }
}

function resultados(extra = {}) {
    return {
        divisa: "EUR",
        divisaCifras: "EUR",
        precio: 10,
        ultimo: null,
        proximo: null,
        crecimiento: null,
        objetivo: null,
        dividendos: null,
        ...extra
    }
}

function noticia(id, publicado, extra = {}) {
    return { id, titulo: `Titular ${id}`, fuente: "Reuters", publicado, url: null, urgente: false, ...extra }
}

function tabla(html) {
    const table = document.createElement("table")
    const tbody = document.createElement("tbody")
    tbody.innerHTML = html
    table.appendChild(tbody)
    return tbody
}

function celdas(tbody) {
    return [...tbody.querySelector("tr.naRow").cells].map((c) => c.textContent.trim())
}

describe("naFilaHtml", () => {
    it("cada columna sale de su dato", () => {
        const r = resultados({
            ultimo: { fecha: Date.UTC(2026, 9, 28, 12) / 1000, bpaReal: 0.28, bpaSorpresaPct: 7.7, ventasReal: 18e9, ventasSorpresaPct: -1.4 },
            proximo: { fecha: Date.UTC(2027, 1, 3, 12) / 1000 },
            crecimiento: { ventasInteranualPct: 14.6, beneficioInteranualPct: 18.9 },
            objetivo: { medio: 15 }
        })
        const tbody = tabla(naFilaHtml(fila("SAN", { resultados: r, noticias: [noticia("a", 1), noticia("b", 2)] }), 1))
        const texto = celdas(tbody)

        expect(texto).toHaveLength(16)
        expect(texto[3]).toBe("28-10-2026")
        expect(texto[5]).toMatch(/^\+7[.,]7 %$/)
        expect(texto[6]).toMatch(/^18[.,]000 €$/)
        expect(texto[8]).toBe("03-02-2027")
        expect(texto[12]).toMatch(/^\+50[.,]0 %$/)
        expect(texto[14]).toBe("2")
        // El panel va justo debajo y empieza cerrado.
        const detalle = tbody.querySelector("tr.naDetailRow")
        expect(detalle.classList.contains("hidden")).toBe(true)
        expect(detalle.cells[0].colSpan).toBe(16)
    })

    it("sin potencial cuando el objetivo va en otra divisa que el precio", () => {
        const r = resultados({ divisaCifras: "USD", objetivo: { medio: 15 } })
        const texto = celdas(tabla(naFilaHtml(fila("SAN", { resultados: r }), 1)))
        expect(texto[11]).toContain("$")
        expect(texto[12]).toBe("—")
    })

    it("un activo sin ticker no tiene panel ni datos", () => {
        const tbody = tabla(naFilaHtml(fila("X", { hasTicker: false, tvSymbol: "" }), 1))
        expect(tbody.querySelector("tr.naDetailRow")).toBeNull()
        expect(tbody.textContent).toContain("Sin ticker TradingView")
    })

    it("escapa el texto que llega de la API", () => {
        const peligrosa = noticia("tv:x:0", AHORA_S, { titulo: "<img src=x onerror=alert(1)>" })
        const tbody = tabla(naFilaHtml(fila("SAN", { noticias: [peligrosa] }), 1))
        expect(tbody.querySelector("img")).toBeNull()
        expect(tbody.querySelector(".naNoticiaTitulo").textContent).toBe("<img src=x onerror=alert(1)>")
    })
})

describe("naDetalleHtml", () => {
    it("una cripto sin resultados solo enseña sus noticias", () => {
        const div = document.createElement("div")
        div.innerHTML = naDetalleHtml(fila("BTC", { type: "cripto", noticias: [noticia("a", AHORA_S)] }))
        expect(div.textContent).toContain("Sin resultados ni dividendos")
        expect(div.querySelectorAll(".naNoticia")).toHaveLength(1)
    })

    it("muestra los dividendos con su día en UTC", () => {
        const div = document.createElement("div")
        const r = resultados({ dividendos: { exUltimo: EX_KO, pagoUltimo: PAGO_KO, importeUltimo: 0.53 } })
        div.innerHTML = naDetalleHtml(fila("KO", { resultados: r }))
        expect(div.textContent).toMatch(/1 de diciembre de 2026/)
        expect(div.textContent).toMatch(/15 de diciembre de 2026/)
    })
})

describe("naProximoExDividendo", () => {
    it("prefiere el anunciado y si no, el último si aún no ha pasado", () => {
        const futuro = AHORA_S + 10 * 86400
        expect(naProximoExDividendo({ exProximo: futuro, exUltimo: AHORA_S - 86400 }, AHORA_MS)).toBe(futuro)
        expect(naProximoExDividendo({ exProximo: null, exUltimo: futuro }, AHORA_MS)).toBe(futuro)
        expect(naProximoExDividendo({ exProximo: null, exUltimo: AHORA_S - 86400 * 3 }, AHORA_MS)).toBeNull()
        expect(naProximoExDividendo({}, AHORA_MS)).toBeNull()
    })
})

describe("naEventos", () => {
    it("reúne resultados y dividendos ordenados por día, sin repetir", () => {
        const filas = [
            fila("Coca-Cola", {
                resultados: resultados({
                    divisa: "USD",
                    dividendos: { exUltimo: EX_KO, pagoUltimo: PAGO_KO, importeUltimo: 0.53, exProximo: EX_KO }
                })
            }),
            fila("Apple", {
                resultados: resultados({ proximo: { fecha: Date.UTC(2026, 11, 5, 21) / 1000 } })
            }),
            fila("BTC", { type: "cripto" })
        ]

        const eventos = naEventos(filas).map((e) => `${e.clave} ${e.tipo} ${e.row.name}`)

        expect(eventos).toEqual([
            "2026-12-01 exDividendo Coca-Cola",
            "2026-12-05 resultados Apple",
            "2026-12-15 pagoDividendo Coca-Cola"
        ])
    })

    it("deja fuera los activos sin posición abierta", () => {
        const proximo = { proximo: { fecha: Date.UTC(2026, 11, 5, 12) / 1000 } }
        const filas = [
            fila("Apple", { resultados: resultados(proximo) }),
            fila("Watchlist", { tienePosicion: false, resultados: resultados(proximo) })
        ]
        expect(naEventos(filas).map((e) => e.row.name)).toEqual(["Apple"])
    })

    it("el importe del dividendo va con su divisa", () => {
        const filas = [fila("KO", { resultados: resultados({ divisa: "USD", dividendos: { pagoUltimo: PAGO_KO, importeUltimo: 0.53 } }) })]
        const [ev] = naEventos(filas)
        expect(ev.importe).toBe(0.53)
        expect(ev.divisa).toBe("USD")
    })
})

describe("naCalendarioGridHtml", () => {
    it("empieza en lunes y pone cada evento en su día", () => {
        const filas = [fila("Apple", { resultados: resultados({ proximo: { fecha: Date.UTC(2026, 11, 5, 12) / 1000 } }) })]
        const div = document.createElement("div")
        div.innerHTML = naCalendarioGridHtml(2026, 11, naEventos(filas))

        // Diciembre de 2026 empieza en martes: un hueco delante.
        expect(div.querySelectorAll(".naCalSemana")).toHaveLength(7)
        expect(div.querySelectorAll(".naCalVacio")).toHaveLength(1)
        const dias = [...div.querySelectorAll(".naCalDia:not(.naCalVacio)")]
        expect(dias).toHaveLength(31)
        expect(dias[4].querySelector(".naEvento").textContent).toBe("Apple")
        expect(dias[3].querySelector(".naEvento")).toBeNull()
    })
})

describe("naSumarMeses", () => {
    it("cruza el cambio de año en los dos sentidos", () => {
        expect(naSumarMeses({ anio: 2026, mes: 11 }, 1)).toEqual({ anio: 2027, mes: 0 })
        expect(naSumarMeses({ anio: 2026, mes: 0 }, -1)).toEqual({ anio: 2025, mes: 11 })
    })
})

describe("naFechaCorta", () => {
    it("usa el día UTC y el formato que ordena bindTableSort", () => {
        expect(naFechaCorta(EX_KO)).toBe("01-12-2026")
        expect(naFechaCorta(EX_TARDE)).toBe("30-11-2026")
        expect(naFechaCorta(null)).toBe("—")
    })
})

describe("naFeedUnificado", () => {
    it("junta las noticias de todos los activos de más reciente a más antigua sin repetir", () => {
        const compartida = noticia("tv:c:0", 300)
        const filas = [
            fila("SAN", { noticias: [noticia("tv:a:0", 100), compartida] }),
            fila("BBVA", { noticias: [compartida, noticia("tv:b:0", 200)] })
        ]

        const feed = naFeedUnificado(filas)

        expect(feed.map(({ noticia: n }) => n.id)).toEqual(["tv:c:0", "tv:b:0", "tv:a:0"])
        expect(feed[0].activos).toEqual(["SAN", "BBVA"])
    })
})

describe("naRelativo", () => {
    it("usa la unidad que corresponde a la distancia", () => {
        expect(naRelativo(null, AHORA_MS)).toBe("")
        expect(naRelativo(AHORA_S - 3 * 3600, AHORA_MS)).toMatch(/3/)
        expect(naRelativo(AHORA_S + 5 * 86400, AHORA_MS)).toMatch(/5/)
    })
})

describe("naRowFromAsset", () => {
    it("hay posición solo con participaciones vivas", () => {
        expect(naRowFromAsset({ id: "a", participaciones: 6 }).tienePosicion).toBe(true)
        expect(naRowFromAsset({ id: "b", participaciones: 0.00000493 }).tienePosicion).toBe(true)
        expect(naRowFromAsset({ id: "c", participaciones: 0, hasRows: true }).tienePosicion).toBe(false)
        expect(naRowFromAsset({ id: "d" }).tienePosicion).toBe(false)
    })
})

describe("naChunks", () => {
    it("trocea respetando el tope", () => {
        expect(naChunks([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]])
        expect(naChunks([], 80)).toEqual([])
    })
})

describe("naSugerenciasValidas", () => {
    it("solo deja tickers con mercado, sin repetir y con tope", () => {
        const resultados = [
            { symbol: "nasdaq:aapl", description: "Apple Inc.", exchange: "NASDAQ" },
            { symbol: "AAPL", description: "Sin mercado" },
            { symbol: "NASDAQ:AAPL", description: "Repetido" },
            { symbol: "BME:SAN", description: "" },
            null
        ]

        const lista = naSugerenciasValidas(resultados)

        expect(lista).toEqual([
            { symbol: "NASDAQ:AAPL", nombre: "Apple Inc.", exchange: "NASDAQ" },
            { symbol: "BME:SAN", nombre: "BME:SAN", exchange: "" }
        ])
        const muchos = Array.from({ length: 20 }, (_, i) => ({ symbol: `X:T${i}`, description: `T${i}` }))
        expect(naSugerenciasValidas(muchos)).toHaveLength(8)
        expect(naSugerenciasValidas(undefined)).toEqual([])
    })
})

describe("naPintarSugerencias", () => {
    it("escapa los nombres y marca los activos que ya están en la cartera", () => {
        document.body.innerHTML = `<div id="naSugerencias" class="hidden"></div>`
        naPintarSugerencias([
            { symbol: "X:EVIL", nombre: "<img src=x onerror=alert(1)>", exchange: "" },
            { symbol: "Y:OK", nombre: "Ok", exchange: "" }
        ])
        const el = document.getElementById("naSugerencias")

        expect(el.classList.contains("hidden")).toBe(false)
        expect(el.querySelector("img")).toBeNull()
        expect(el.querySelectorAll(".naSugerencia")).toHaveLength(2)
        expect(el.querySelector(".naSugerencia").dataset.symbol).toBe("X:EVIL")
    })

    it("avisa cuando no hay coincidencias o falla la búsqueda", () => {
        document.body.innerHTML = `<div id="naSugerencias" class="hidden"></div>`
        naPintarSugerencias([])
        expect(document.getElementById("naSugerencias").textContent).toContain("Sin activos que coincidan")
        naPintarSugerencias([], "HTTP 503")
        expect(document.getElementById("naSugerencias").textContent).toContain("HTTP 503")
    })
})

describe("indicador de importancia de las noticias", () => {
    function item(extra) {
        const ul = document.createElement("ul")
        ul.innerHTML = naNoticiaHtml(noticia("tv:x:0", AHORA_S, extra), "")
        return ul.querySelector(".naNoticia")
    }

    it("pinta el nivel con su color y explica el motivo", () => {
        const li = item({ importancia: 3, motivo: "Resultados" })
        const punto = li.querySelector(".naNivel")
        expect(punto.dataset.nivel).toBe("3")
        expect(punto.getAttribute("title")).toContain("Resultados")
        expect(li.querySelector(".naNivelTexto").textContent).toBe("Crítica · Resultados")
    })

    it("la importancia baja lleva el punto pero no el texto", () => {
        const li = item({ importancia: 1, motivo: "Sin señales de impacto" })
        expect(li.querySelector(".naNivel").dataset.nivel).toBe("1")
        expect(li.querySelector(".naNivelTexto")).toBeNull()
    })

    it("sin nivel o con uno desconocido cuenta como baja", () => {
        expect(naNivelNoticia({})).toBe(1)
        expect(naNivelNoticia({ importancia: 7 })).toBe(1)
        expect(naNivelNoticia({ importancia: "2" })).toBe(2)
    })

    it("escapa el motivo", () => {
        const li = item({ importancia: 2, motivo: "<b>x</b>" })
        expect(li.querySelector("b")).toBeNull()
    })
})

describe("historial de noticias", () => {
    const AHORA_LOCAL = new Date(2026, 11, 1, 12, 0).getTime()
    const s = (y, m, d, h = 10) => new Date(y, m, d, h).getTime() / 1000
    const muchas = (n, activo = "SAN") =>
        Array.from({ length: n }, (_, i) => noticia(`${activo}:${i}`, AHORA_S - i * 3600))

    it("nombra los días como Hoy, Ayer o la fecha, con año si no es el actual", () => {
        expect(naEtiquetaDia(s(2026, 11, 1), AHORA_LOCAL)).toBe("Hoy")
        expect(naEtiquetaDia(s(2026, 10, 30, 23), AHORA_LOCAL)).toBe("Ayer")
        expect(naEtiquetaDia(s(2026, 10, 28), AHORA_LOCAL)).toMatch(/^Sábado, 28 de noviembre$/)
        expect(naEtiquetaDia(s(2025, 8, 16), AHORA_LOCAL)).toMatch(/2025/)
        expect(naEtiquetaDia(null, AHORA_LOCAL)).toBe("")
    })

    it("pone una cabecera cada vez que cambia el día", () => {
        const items = [
            { noticia: noticia("a", s(2026, 11, 1, 11)), activos: ["SAN"] },
            { noticia: noticia("b", s(2026, 11, 1, 9)), activos: ["SAN"] },
            { noticia: noticia("c", s(2026, 10, 30)), activos: ["BBVA"] }
        ]
        const ul = document.createElement("ul")
        ul.innerHTML = naFeedConDiasHtml(items, true, AHORA_LOCAL)
        expect([...ul.querySelectorAll(".naFeedDia")].map((li) => li.textContent)).toEqual(["Hoy", "Ayer"])
        expect(ul.querySelectorAll(".naNoticia")).toHaveLength(3)
    })

    it("el desplegable enseña 10 y ofrece ver el resto", () => {
        const div = document.createElement("div")
        div.innerHTML = naDetalleHtml(fila("SAN", { noticias: muchas(37) }))
        expect(div.querySelectorAll(".naNoticia")).toHaveLength(10)
        const boton = div.querySelector(".naVerTodas")
        expect(boton.textContent).toBe("Ver las 37 noticias de SAN")
        expect(boton.dataset.activo).toBe("SAN")
    })

    it("el activo buscado con la lupa enseña todas, sin botón", () => {
        const div = document.createElement("div")
        div.innerHTML = naDetalleHtml(fila("SAN", { noticias: muchas(37) }), { todas: true })
        expect(div.querySelectorAll(".naNoticia")).toHaveLength(37)
        expect(div.querySelector(".naVerTodas")).toBeNull()
        expect(div.querySelector(".naNoticiasScroll")).not.toBeNull()
    })

    it("la vista Noticias va por tandas y puede quedarse con un solo activo", () => {
        const filas = [fila("SAN", { noticias: muchas(80, "SAN") }), fila("BBVA", { noticias: muchas(30, "BBVA") })]
        runInThisContext("_naFeedActivo = null; _naFeedVisibles = _NA_FEED_TANDA")
        globalThis.__filas = filas
        runInThisContext("_naRows = globalThis.__filas")

        const div = document.createElement("div")
        div.innerHTML = naFeedHtml(filas)
        expect(div.querySelectorAll(".naNoticia")).toHaveLength(50)
        expect(div.querySelector(".naMasNoticias").textContent).toBe("Mostrar más (quedan 60)")
        expect(div.querySelector(".naFeedResumen").textContent).toMatch(/^110 noticias/)

        runInThisContext("_naFeedVisibles += _NA_FEED_TANDA * 2")
        div.innerHTML = naFeedHtml(filas)
        expect(div.querySelectorAll(".naNoticia")).toHaveLength(110)
        expect(div.querySelector(".naMasNoticias")).toBeNull()

        runInThisContext(`_naFeedActivo = "BBVA"; _naFeedVisibles = _NA_FEED_TANDA`)
        div.innerHTML = naFeedHtml(filas)
        expect(div.querySelectorAll(".naNoticia")).toHaveLength(30)
        expect(div.querySelector(".naFeedFiltro").textContent).toContain("BBVA")
        // Con un solo activo no se repite su nombre en cada noticia.
        expect(div.querySelector(".naNoticiaActivo")).toBeNull()
        runInThisContext("_naFeedActivo = null; _naRows = []")
    })
})
