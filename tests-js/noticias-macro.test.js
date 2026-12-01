// Vista Macro de la página de Fundamentales (calendario económico).
//
// Se comprueba lo que la vista promete al leerla: que cada periodo cubre los
// días que dice (semanas de lunes a domingo), que el margen de un día que
// manda el backend no se cuela en la tabla, que el filtro de importancia y el
// buscador funcionan, que el "Real" se colorea frente a la previsión y que el
// texto de la API llega escapado.
import { beforeAll, beforeEach, describe, expect, it } from "vitest"
import { runInThisContext } from "node:vm"
import { cargarScript } from "./cargar.js"

beforeAll(() => {
    cargarScript("js/core/dom.js")
    cargarScript("js/core/shared-utils.js")
    cargarScript("js/core/i18n.js")
    cargarScript("js/analisis/fundamentales.js")
    cargarScript("js/analisis/noticias-activos.js")
    cargarScript("js/analisis/noticias-macro.js")
})

beforeEach(() => {
    runInThisContext(`_naMacro.disponibles = ["US", "EU", "ES"]; _naMacro.paises = null`)
})

// Martes 1 de diciembre de 2026 a mediodía, hora local.
const AHORA = new Date(2026, 11, 1, 12, 0)

function evento(extra = {}) {
    return {
        id: "1",
        titulo: "Inflation Rate YoY",
        pais: "ES",
        divisa: "EUR",
        importancia: 3,
        fecha: new Date(2026, 11, 1, 9, 0).toISOString(),
        periodo: "Nov. 2026",
        real: 2.9,
        prevision: 3.0,
        anterior: 3.1,
        unidad: "%",
        escala: "",
        fuente: "INE",
        ...extra
    }
}

describe("naMacroRango", () => {
    it.each([
        ["ayer", "2026-11-30", "2026-11-30"],
        ["hoy", "2026-12-01", "2026-12-01"],
        ["manana", "2026-12-02", "2026-12-02"],
        ["semana", "2026-11-30", "2026-12-06"],
        ["proxima", "2026-12-07", "2026-12-13"]
    ])("%s va de %s a %s", (periodo, desde, hasta) => {
        expect(naMacroRango(periodo, AHORA)).toEqual({ desde, hasta })
    })

    it("un domingo sigue en la semana que empezó el lunes anterior", () => {
        expect(naMacroRango("semana", new Date(2026, 11, 6, 20))).toEqual({ desde: "2026-11-30", hasta: "2026-12-06" })
    })
})

describe("naMacroFiltrar", () => {
    const rango = { desde: "2026-12-01", hasta: "2026-12-01" }

    it("deja fuera el margen de un día que manda el backend", () => {
        const eventos = [
            evento({ id: "antes", fecha: new Date(2026, 10, 30, 23, 0).toISOString() }),
            evento({ id: "dentro" }),
            evento({ id: "despues", fecha: new Date(2026, 11, 2, 0, 30).toISOString() }),
            evento({ id: "roto", fecha: "no es fecha" })
        ]
        expect(naMacroFiltrar(eventos, rango, new Set([1, 2, 3])).map((e) => e.id)).toEqual(["dentro"])
    })

    it("filtra por importancia y por el buscador", () => {
        const eventos = [
            evento({ id: "alta" }),
            evento({ id: "baja", importancia: 1, titulo: "Business Confidence" }),
            evento({ id: "eeuu", pais: "US", titulo: "Nonfarm Payrolls" })
        ]
        expect(naMacroFiltrar(eventos, rango, new Set([3])).map((e) => e.id)).toEqual(["alta", "eeuu"])
        expect(naMacroFiltrar(eventos, rango, new Set([1, 2, 3]), "payrolls").map((e) => e.id)).toEqual(["eeuu"])
        // También por país.
        expect(naMacroFiltrar(eventos, rango, new Set([1, 2, 3]), "us").map((e) => e.id)).toContain("eeuu")
    })
})

describe("naMacroClaseReal", () => {
    it("compara el dato real con la previsión", () => {
        expect(naMacroClaseReal({ real: 3.2, prevision: 3.0 })).toBe("fnPos")
        expect(naMacroClaseReal({ real: 2.9, prevision: 3.0 })).toBe("fnNeg")
        expect(naMacroClaseReal({ real: 3.0, prevision: 3.0 })).toBe("")
        expect(naMacroClaseReal({ real: null, prevision: 3.0 })).toBe("")
        expect(naMacroClaseReal({ real: 3.0, prevision: null })).toBe("")
    })
})

describe("naMacroValor", () => {
    it("añade escala y unidad", () => {
        expect(naMacroValor(2.9, { unidad: "%", escala: "" })).toMatch(/^2[.,]9 %$/)
        expect(naMacroValor(12.5, { unidad: "USD", escala: "B" })).toMatch(/^12[.,]5B USD$/)
        expect(naMacroValor(49.4, { unidad: "", escala: "" })).toMatch(/^49[.,]4$/)
        expect(naMacroValor(null, { unidad: "%" })).toBe("—")
    })
})

describe("naMacroFilasHtml", () => {
    function tabla(html) {
        const tbody = document.createElement("tbody")
        tbody.innerHTML = html
        return tbody
    }

    it("pone una cabecera por día y marca lo siguiente que se publica", () => {
        const eventos = [
            evento({ id: "a", fecha: new Date(2026, 11, 1, 9).toISOString() }),
            evento({ id: "b", fecha: new Date(2026, 11, 1, 15).toISOString() }),
            evento({ id: "c", fecha: new Date(2026, 11, 2, 10).toISOString() })
        ]
        const tbody = tabla(naMacroFilasHtml(eventos, AHORA.getTime()))

        expect(tbody.querySelectorAll("tr.naMacroDia")).toHaveLength(2)
        const filas = [...tbody.querySelectorAll("tr.naMacroFila")]
        expect(filas).toHaveLength(3)
        expect(filas.map((f) => f.classList.contains("naMacroProximo"))).toEqual([false, true, false])
        expect(filas[0].querySelector(".naImportancia").dataset.nivel).toBe("3")
        expect(filas[0].cells[4].querySelector("span").classList.contains("fnNeg")).toBe(true)
    })

    it("escapa el texto que llega de la API", () => {
        const tbody = tabla(naMacroFilasHtml([evento({ titulo: "<img src=x onerror=alert(1)>" })], AHORA.getTime()))
        expect(tbody.querySelector("img")).toBeNull()
        expect(tbody.querySelector(".naMacroTitulo").textContent).toBe("<img src=x onerror=alert(1)>")
    })
})

describe("naMacroTogglePais", () => {
    it("quitar uno deja la lista del resto y volver a ponerlo vuelve a todos", () => {
        naMacroTogglePais("EU")
        expect(runInThisContext("_naMacro.paises")).toEqual(["US", "ES"])
        naMacroTogglePais("EU")
        expect(runInThisContext("_naMacro.paises")).toBeNull()
    })

    it("quitar el último no deja la vista sin países", () => {
        runInThisContext(`_naMacro.paises = ["ES"]`)
        naMacroTogglePais("ES")
        expect(runInThisContext("_naMacro.paises")).toBeNull()
    })
})

describe("naMacroNombrePais", () => {
    it("usa el nombre del navegador y cae al código si no lo conoce", () => {
        expect(naMacroNombrePais("ES")).toMatch(/España|Spain/)
        expect(naMacroNombrePais("??")).toBe("??")
    })
})

describe("naMacroIrAAhora", () => {
    function contenedor(conProximo) {
        const wrap = document.createElement("div")
        wrap.innerHTML = `<table><thead><tr><th>Hora</th></tr></thead><tbody>
            <tr class="naMacroDia"><td>Martes</td></tr>
            <tr class="naMacroFila"><td>09:00</td></tr>
            <tr class="naMacroFila ${conProximo ? "naMacroProximo" : ""}"><td>15:00</td></tr>
        </tbody></table>`
        // jsdom no maqueta: se simulan las alturas y posiciones.
        Object.defineProperty(wrap.querySelector("thead"), "offsetHeight", { value: 34 })
        Object.defineProperty(wrap.querySelector("tr.naMacroDia"), "offsetHeight", { value: 30 })
        wrap.getBoundingClientRect = () => ({ top: 100 })
        const fila = wrap.querySelectorAll("tr.naMacroFila")[1]
        fila.getBoundingClientRect = () => ({ top: 600 })
        wrap.scrollTop = 0
        return wrap
    }

    it("deja la próxima publicación justo debajo de las cabeceras", () => {
        const wrap = contenedor(true)
        naMacroIrAAhora(wrap)
        // 600 - 100 de posición, menos 34 de la cabecera y 30 de la del día.
        expect(wrap.scrollTop).toBe(436)
    })

    it("sin próxima publicación vuelve arriba", () => {
        const wrap = contenedor(false)
        wrap.scrollTop = 200
        naMacroIrAAhora(wrap)
        expect(wrap.scrollTop).toBe(0)
    })
})

describe("enlace de cada evento", () => {
    const INDICADOR = "https://www.tradingview.com/symbols/ECONOMICS-USPSP/"

    it("lleva a la página del indicador en el idioma de la interfaz", () => {
        const destino = naMacroDestino({ enlace: INDICADOR, fuenteUrl: "https://www.bea.gov" })
        expect(destino.url).toBe(`https://${naIdioma() === "en" ? "www" : naIdioma()}.tradingview.com/symbols/ECONOMICS-USPSP/`)
        expect(destino.texto).toContain("TradingView")
    })

    it("sin indicador lleva a la fuente, y sin nada no hay enlace", () => {
        expect(naMacroDestino({ enlace: null, fuenteUrl: "http://www.ine.es/", fuente: "INE" })).toEqual({
            url: "http://www.ine.es/",
            texto: "Ir a la fuente: INE"
        })
        expect(naMacroDestino({ enlace: null, fuenteUrl: null })).toBeNull()
    })

    it("la fila con enlace lo lleva en el título y en la propia fila", () => {
        const tbody = document.createElement("tbody")
        tbody.innerHTML = naMacroFilasHtml([evento({ enlace: INDICADOR })], AHORA.getTime())
        const fila = tbody.querySelector("tr.naMacroFila")
        const a = fila.querySelector("a.naMacroTitulo")

        expect(fila.classList.contains("naMacroConEnlace")).toBe(true)
        expect(fila.dataset.url).toBe(a.getAttribute("href"))
        expect(a.getAttribute("target")).toBe("_blank")
        expect(a.getAttribute("rel")).toContain("noopener")
    })

    it("la fila sin enlace no es pulsable", () => {
        const tbody = document.createElement("tbody")
        tbody.innerHTML = naMacroFilasHtml([evento()], AHORA.getTime())
        const fila = tbody.querySelector("tr.naMacroFila")
        expect(fila.classList.contains("naMacroConEnlace")).toBe(false)
        expect(fila.querySelector("a")).toBeNull()
    })
})
