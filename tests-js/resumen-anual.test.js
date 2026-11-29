// Pruebas de la página «Resumen anual» de Planificación (js/cartera/resumen-anual.js).
//
// Las cifras vienen hechas del servidor; aquí se comprueba lo que decide el
// navegador: qué secciones se ven, qué año queda elegido, qué enseña la tabla
// de un año vendido entero, la clasificación de activos y de días, y que los
// selectores repintan sin pedir nada.
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

import { cargarModulo, cargarScript } from "./cargar.js"

const HTML = `
<div id="raLoading"></div>
<div class="raVacio hidden" id="raVacio"></div>
<div class="metricasSection hidden" id="raSectionTotal">
    <div id="rakpiTotalInvertido"></div><div id="rakpiTotalActivos"></div>
    <div id="rakpiTotalCosteVivo"></div><div id="rakpiTotalVendidoPct"></div>
    <div id="rakpiTotalCosteVendido"></div><div id="rakpiTotalEntradas"></div>
    <div id="rakpiTotalValor"></div>
    <div id="rakpiTotalRend"></div><div id="rakpiTotalRendPct"></div>
</div>
<div class="metricasSection hidden" id="raSectionAnio">
    <span id="raAnioTitulo"></span>
    <div id="raYearToggle"></div>
    <span id="rakpiAnioLabel"></span>
    <div id="rakpiInvertido"></div><div id="rakpiActivos"></div>
    <div id="rakpiCosteVivo"></div><div id="rakpiVendido"></div>
    <div id="rakpiCosteVendido"></div><div id="rakpiPesoCartera"></div>
    <div id="rakpiValor"></div>
    <div id="rakpiRend"></div><div id="rakpiRendPct"></div>
    <div id="raExtremosActivos"></div>
    <table><tbody id="raTablaBody"></tbody><tfoot id="raTablaPie"></tfoot></table>
    <div class="mChartNota hidden" id="raNota"></div>
</div>
<div class="metricasSection hidden" id="raSectionDias">
    <span class="metricasSectionTitle">Días</span>
    <div id="raDiasYearToggle"></div>
    <div id="raDiasResumen"></div>
    <div id="raDiasAmbito">
        <button class="mToggleBtn active" data-raambito="anio"></button>
        <button class="mToggleBtn" data-raambito="todo"></button>
    </div>
    <div id="raDiasMedida">
        <button class="mToggleBtn active" data-ramedida="Eur"></button>
        <button class="mToggleBtn" data-ramedida="Pct"></button>
    </div>
    <div id="raDiasMejores"></div><div id="raDiasPeores"></div>
    <div id="raVelasMejores"></div><div id="raVelasPeores"></div>
    <div class="hidden" id="raVelaTarjeta">
        <span id="raVelaTitulo"></span><button id="raVelaCerrar"></button>
        <div id="raVelaDetalle"></div>
        <div id="raVelaWrap"><canvas id="raChartVelas"></canvas></div>
        <div class="hidden" id="raVelaVacia"></div>
    </div>
</div>`

const activo = (id, extra = {}) => ({
    id,
    nombre: id,
    tipo: "acciones",
    cantidadComprada: 10,
    cantidadViva: 5,
    entradas: 2,
    comprado: 1000,
    costeVivo: 500,
    costeVendido: 500,
    valorActual: 750,
    rendimiento: 250,
    rendimientoPct: 50,
    pctVendido: 50,
    precioMedio: 100,
    precioActual: 150,
    pesoAnio: 100,
    ...extra
})

const anio = (n, extra = {}) => ({
    anio: n,
    comprado: 1000,
    costeVivo: 500,
    costeVendido: 500,
    valorActual: 750,
    rendimiento: 250,
    rendimientoPct: 50,
    pctVendido: 50,
    pesoCartera: 40,
    entradas: 2,
    numActivos: 1,
    activos: [activo("Apple <b>")],
    ...extra
})

const total = {
    comprado: 2000,
    costeVivo: 1000,
    costeVendido: 1000,
    valorActual: 1500,
    rendimiento: 500,
    rendimientoPct: 50,
    pctVendido: 50,
    entradas: 4,
    numActivos: 1,
    numAnios: 2
}

const compras = (anios, extra = {}) => ({ anios, total, sinTipo: [], ...extra })

const dia = (fecha, eur, pct) => ({ dia: fecha, eur, pct, base: 1000, dias: 1, estimado: false })
const clasif = (mejores, peores) => ({
    mejoresEur: mejores,
    peoresEur: peores,
    mejoresPct: [...mejores].reverse(),
    peoresPct: [...peores].reverse()
})
const bloque = (mejores, peores) => ({ dias: clasif(mejores, peores), velas: clasif([], []), numDias: 3 })
const extremos = {
    anios: {
        2025: bloque([dia("2025-05-02", 90, 9)], [dia("2025-05-03", -30, -3)]),
        2024: bloque([], [])
    },
    todo: bloque([dia("2025-05-02", 90, 9), dia("2024-01-02", 40, 20)], [dia("2025-05-03", -30, -3)])
}

let preferencias

beforeAll(() => {
    cargarScript("js/core/dom.js")
    cargarScript("js/core/i18n.js")
    cargarScript("js/core/shared-utils.js")
    cargarScript("js/core/app-core.js")
    cargarModulo("js/analisis/metricas.js")
    // Vive en js/cartera/assets-sidebar.js, que arrastra media barra lateral;
    // basta con la misma salida para leer las celdas.
    globalThis.formatPercent = (valor) => `${Number(valor).toFixed(2).replace(".", ",")} %`
    cargarScript("js/cartera/resumen-anual.js")
    cargarScript("js/cartera/resumen-anual-dias.js")
})

beforeEach(() => {
    document.body.innerHTML = HTML
    preferencias = {}
    globalThis.getChartPref = (clave, porDefecto) => preferencias[clave] ?? porDefecto
    globalThis.setChartPref = (clave, valor) => {
        preferencias[clave] = valor
    }
    globalThis.mCreateChart = vi.fn()
    globalThis.mDestroyChart = vi.fn()
    _raAnio = null
    _raDiaElegido = null
    _raAmbito = "anio"
    _raMedida = "Eur"
    raEnlazarSelectoresDias()
})

const oculta = (id) => document.getElementById(id).classList.contains("hidden")
const textos = (selector) => [...document.querySelectorAll(selector)].map((e) => e.textContent.trim())

describe("raRender", () => {
    it("sin compras ni días enseña el aviso de vacío y nada más", () => {
        raRender({ anios: [], total: null, sinTipo: [] }, null)

        expect(oculta("raVacio")).toBe(false)
        expect(oculta("raSectionTotal")).toBe(true)
        expect(oculta("raSectionAnio")).toBe(true)
        expect(oculta("raSectionDias")).toBe(true)
        expect(mCreateChart).not.toHaveBeenCalledWith("raChartValor", expect.anything())
    })

    it("si falla una petición, la otra sección se sigue viendo", () => {
        raRender(null, extremos)

        expect(oculta("raVacio")).toBe(true)
        expect(oculta("raSectionAnio")).toBe(true)
        expect(oculta("raSectionDias")).toBe(false)
    })

    it("pinta los totales de todos los años", () => {
        raRender(compras([anio(2025), anio(2024)]), null)

        expect(document.getElementById("rakpiTotalActivos").textContent).toBe("1 activo · 2 años")
        expect(document.getElementById("rakpiTotalEntradas").textContent).toBe("4 compras")
        expect(mCreateChart).toHaveBeenCalledWith("raChartValor", expect.anything())
        expect(mCreateChart).toHaveBeenCalledWith("raChartRend", expect.anything())
    })

    it("elige el año más reciente y pinta su tabla escapando el nombre, con fila de total", () => {
        raRender(compras([anio(2025), anio(2024)]), null)

        expect(document.getElementById("rakpiAnioLabel").textContent).toBe("Compras de 2025")
        expect(textos("#raYearToggle button")).toEqual(["2025", "2024"])
        const filas = document.querySelectorAll("#raTablaBody tr")
        expect(filas).toHaveLength(1)
        expect(filas[0].innerHTML).toContain("Apple &lt;b&gt;")
        expect(document.querySelector("#raTablaPie td").textContent).toBe("Total 2025")
        expect(document.getElementById("rakpiPesoCartera").textContent).toBe("40,00 % del coste en cartera")
    })

    it("el selector ofrece también los años que solo tienen días", () => {
        raRender(compras([anio(2025)]), { ...extremos, anios: { ...extremos.anios, 2026: bloque([], []) } })

        expect(textos("#raYearToggle button")).toEqual(["2026", "2025", "2024"])
        expect(document.getElementById("rakpiInvertido").textContent).toBe("---")
    })

    it("respeta el año guardado si existe y lo descarta si no", () => {
        preferencias.resumenAnualAnio = "2024"
        raRender(compras([anio(2025), anio(2024)]), null)
        expect(_raAnio).toBe("2024")

        _raAnio = null
        preferencias.resumenAnualAnio = "1999"
        raRender(compras([anio(2025), anio(2024)]), null)
        expect(_raAnio).toBe("2025")
    })

    it("el selector cambia de año, lo guarda y no repinta los gráficos de años", () => {
        raRender(compras([anio(2025), anio(2024, { numActivos: 2, entradas: 5 })]), extremos)
        mCreateChart.mockClear()

        document.querySelector('[data-rayr="2024"]').click()

        expect(_raAnio).toBe("2024")
        expect(preferencias.resumenAnualAnio).toBe("2024")
        expect(document.getElementById("rakpiActivos").textContent).toBe("2 activos · 5 compras")
        expect(mCreateChart).not.toHaveBeenCalledWith("raChartValor", expect.anything())
        expect(document.getElementById("raDiasMejores").textContent).toContain("Sin días")
    })

    it("un activo vendido entero no enseña coste en cartera, valor, peso ni porcentaje", () => {
        const vendido = activo("Tesla", {
            cantidadViva: 0,
            costeVivo: 0,
            valorActual: 0,
            rendimiento: 0,
            rendimientoPct: null,
            pesoAnio: null,
            pctVendido: 100
        })
        raRender(compras([anio(2024, { activos: [vendido], rendimientoPct: null, costeVivo: 0 })]), null)

        const celdas = textos("#raTablaBody td")
        expect(celdas.slice(9)).toEqual(["---", "---", "---", "---", "---"])
        expect(document.getElementById("rakpiRendPct").textContent).toBe("Vendido entero")
        expect(document.getElementById("raExtremosActivos").textContent).toContain("Nada de este año")
    })

    it("las comisiones van en su columna y no en coste vendido", () => {
        const conComision = activo("Bitcoin", { costeVendido: 0, costeComisiones: 1.17 })
        raRender(compras([anio(2026, { activos: [conComision], costeComisiones: 1.17 })]), null)

        const celdas = textos("#raTablaBody td")
        expect(celdas[7]).toBe("---")
        expect(celdas[8]).toContain("1,17")
        expect(textos("#raTablaPie td")[8]).toContain("1,17")
    })

    it("avisa de las divisas sin tipo de cambio", () => {
        raRender(compras([anio(2024)], { sinTipo: ["USD"] }), null)

        expect(oculta("raNota")).toBe(false)
        expect(document.getElementById("raNota").textContent).toContain("USD")
    })
})

describe("raValorPorTipo", () => {
    it("suma el valor por tipo, de mayor a menor, sin los vendidos enteros", () => {
        const activos = [
            activo("a", { tipo: "cripto", valorActual: 100 }),
            activo("b", { tipo: "acciones", valorActual: 300 }),
            activo("c", { tipo: "cripto", valorActual: 250 }),
            activo("d", { tipo: "etfs", valorActual: 0 })
        ]

        expect(raValorPorTipo(activos)).toEqual([
            { tipo: "cripto", valor: 350 },
            { tipo: "acciones", valor: 300 }
        ])
    })
})

describe("raExtremosActivos", () => {
    it("separa mejores y peores sin repetir activos", () => {
        const activos = [10, -5, 30, 0, -20].map((pct, i) => activo(`a${i}`, { rendimientoPct: pct }))

        const { mejores, peores } = raExtremosActivos(activos, 2)

        expect(mejores.map((a) => a.rendimientoPct)).toEqual([30, 10])
        expect(peores.map((a) => a.rendimientoPct)).toEqual([-20, -5])
    })

    it("con pocos activos los peores son los que no están entre los mejores", () => {
        const activos = [activo("a", { rendimientoPct: 5 }), activo("b", { rendimientoPct: null })]

        const { mejores, peores } = raExtremosActivos(activos, 3)

        expect(mejores).toHaveLength(1)
        expect(peores).toEqual([])
    })
})

describe("días y velas extremos", () => {
    it("enseña los del año elegido y cambia a histórico y a porcentaje", () => {
        raRender(compras([anio(2025)]), extremos)
        expect(document.querySelectorAll("#raDiasMejores tbody tr")).toHaveLength(1)
        expect(document.getElementById("raVelasMejores").textContent).toContain("Sin velas")

        document.querySelector('[data-raambito="todo"]').click()
        expect(preferencias.resumenAnualAmbito).toBe("todo")
        expect(textos("#raDiasMejores tbody tr td:nth-child(3)")).toHaveLength(2)

        document.querySelector('[data-ramedida="Pct"]').click()
        expect(preferencias.resumenAnualMedida).toBe("Pct")
        expect(textos("#raDiasMejores tbody tr td:nth-child(4)")[0]).toBe("20,00 %")
    })

    it("tiene su propio selector de año, que va a la par con el de compras", () => {
        raRender(compras([anio(2025), anio(2024)]), extremos)
        expect(textos("#raDiasYearToggle button")).toEqual(["2025", "2024"])

        document.querySelector('#raDiasYearToggle [data-rayr="2024"]').click()

        expect(_raAnio).toBe("2024")
        expect(document.querySelector('#raYearToggle [data-rayr="2024"]').classList.contains("active")).toBe(true)
        expect(document.getElementById("rakpiAnioLabel").textContent).toBe("Compras de 2024")
        expect(document.getElementById("raDiasMejores").textContent).toContain("Sin días")
    })

    it("en histórico esconde el selector de año", () => {
        raRender(compras([anio(2025)]), extremos)
        expect(oculta("raDiasYearToggle")).toBe(false)

        document.querySelector('[data-raambito="todo"]').click()

        expect(oculta("raDiasYearToggle")).toBe(true)
    })

    it("avisa de que año e histórico coinciden si solo hay un año", () => {
        const unAnio = { anios: { 2025: extremos.anios[2025] }, todo: extremos.anios[2025], serie: [] }
        raRender(compras([anio(2025)]), unAnio)

        expect(document.getElementById("raDiasResumen").textContent).toContain("año e histórico coinciden")
    })

    it("marca los días estimados y los tramos de varios días", () => {
        const raro = { ...dia("2025-05-02", 90, 9), estimado: true, dias: 3 }
        raRender(compras([anio(2025)]), { anios: { 2025: bloque([raro], []) }, todo: bloque([raro], []) })

        const celda = document.querySelector("#raDiasMejores tbody td:nth-child(2)").textContent
        expect(celda).toContain("*")
        expect(celda).toContain("3 días")
    })

    it("al pulsar una fila abre el gráfico con su vela destacada", () => {
        const serie = [
            { dia: "2025-05-01", apertura: 100, maximo: 110, minimo: 95, cierre: 105, estimado: false },
            { dia: "2025-05-02", apertura: 105, maximo: 120, minimo: 100, cierre: 118, estimado: false },
            { dia: "2025-05-03", apertura: 118, maximo: 119, minimo: 90, cierre: 92, estimado: false }
        ]
        raRender(compras([anio(2025)]), { ...extremos, serie })

        document.querySelector('#raDiasMejores tr[data-radia="2025-05-02"]').click()

        expect(oculta("raVelaTarjeta")).toBe(false)
        expect(
            document.querySelector('#raDiasMejores tr[data-radia="2025-05-02"]').classList.contains("raFilaElegida")
        ).toBe(true)
        const [id, config] = mCreateChart.mock.calls.at(-1)
        expect(id).toBe("raChartVelas")
        expect(config.data.labels).toHaveLength(3)
        expect(config.data.datasets[0].borderWidth).toEqual([0, 1.5, 0])
        // La columna de fondo solo existe en la vela elegida.
        expect(config.data.datasets[2].data.map((d) => d !== null)).toEqual([false, true, false])
        expect(document.getElementById("raVelaDetalle").textContent).toContain("118")

        document.getElementById("raVelaCerrar").click()
        expect(oculta("raVelaTarjeta")).toBe(true)
        expect(document.querySelector("#raDiasMejores tr.raFilaElegida")).toBeNull()
    })

    it("un día sin vela lo dice en vez de pintar un gráfico vacío", () => {
        raRender(compras([anio(2025)]), { ...extremos, serie: [] })

        document.querySelector('#raDiasMejores tr[data-radia="2025-05-02"]').click()

        expect(oculta("raVelaVacia")).toBe(false)
        expect(oculta("raVelaWrap")).toBe(true)
    })
})

describe("raVelasAncladas", () => {
    const velas = [
        { dia: "a", apertura: 1000, maximo: 1010, minimo: 990, cierre: 1005, flujoPrevio: 0 },
        { dia: "b", apertura: 1510, maximo: 1520, minimo: 1500, cierre: 1515, flujoPrevio: 500 },
        { dia: "c", apertura: 1215, maximo: 1220, minimo: 1210, cierre: 1218, flujoPrevio: 200 }
    ]

    it("la vela elegida conserva sus valores y las demás quitan lo que entró o salió", () => {
        const ancladas = raVelasAncladas(velas, 1)

        expect(ancladas[1]).toMatchObject({ apertura: 1510, cierre: 1515, desplazamiento: 0 })
        expect(ancladas[0]).toMatchObject({ apertura: 1500, maximo: 1510, minimo: 1490, cierre: 1505 })
        expect(ancladas[2]).toMatchObject({ apertura: 1515, cierre: 1518, desplazamiento: -300 })
    })

    it("sin flujoPrevio no desplaza nada", () => {
        const sinFlujo = velas.map(({ flujoPrevio, ...v }) => v)

        expect(raVelasAncladas(sinFlujo, 0).map((v) => v.apertura)).toEqual([1000, 1510, 1215])
    })
})

describe("raLimitesEje", () => {
    it("deja aire por encima y por debajo de las velas", () => {
        const { min, max } = raLimitesEje([
            { minimo: 100, maximo: 200 },
            { minimo: 150, maximo: 180 }
        ])

        expect(min).toBeLessThan(100)
        expect(max).toBeGreaterThan(200)
    })
})

describe("raVentanaVelas", () => {
    const serie = Array.from({ length: 10 }, (_, i) => ({ dia: `2025-01-${String(i + 1).padStart(2, "0")}` }))

    it("recorta alrededor del día y devuelve su posición", () => {
        const { velas, indice } = raVentanaVelas(serie, "2025-01-05", 2)
        expect(velas.map((v) => v.dia)).toEqual(["2025-01-03", "2025-01-04", "2025-01-05", "2025-01-06", "2025-01-07"])
        expect(indice).toBe(2)
    })

    it("en los bordes no se sale de la serie", () => {
        expect(raVentanaVelas(serie, "2025-01-01", 3)).toMatchObject({ indice: 0 })
        expect(raVentanaVelas(serie, "2025-01-10", 3).velas).toHaveLength(4)
    })

    it("un día que no está devuelve -1", () => {
        expect(raVentanaVelas(serie, "2030-01-01")).toEqual({ velas: [], indice: -1 })
        expect(raVentanaVelas(null, "2025-01-01")).toEqual({ velas: [], indice: -1 })
    })
})

describe("plegar secciones", () => {
    it("el título pliega y despliega la sección y lo recuerda", () => {
        document.body.innerHTML = `
            <div class="resumenAnualPage">
                <div class="metricasSection" id="raSectionX">
                    <div class="metricasSectionHeader"><span class="metricasSectionTitle">X</span></div>
                    <div id="cuerpo"></div>
                </div>
            </div>`
        raEnlazarPlegado()
        const titulo = document.querySelector(".metricasSectionTitle")

        titulo.click()
        expect(document.getElementById("cuerpo").classList.contains("mSectionBodyHidden")).toBe(true)
        expect(titulo.classList.contains("mSectionCollapsed")).toBe(true)
        expect(preferencias.resumenAnualPlegadas).toEqual(["raSectionX"])

        titulo.click()
        expect(document.getElementById("cuerpo").classList.contains("mSectionBodyHidden")).toBe(false)
        expect(preferencias.resumenAnualPlegadas).toEqual([])
    })
})

describe("raFormatearDia", () => {
    it("lee la fecha en hora local y no se va al día anterior", () => {
        expect(raFormatearDia("2026-03-02")).toContain("02/03/2026")
    })

    it("devuelve el texto tal cual si no es una fecha", () => {
        expect(raFormatearDia("ayer")).toBe("ayer")
    })
})
