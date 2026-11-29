// Velas de los gráficos de evolución de Métricas (js/analisis/metricas-velas.js).
//
// Las velas se forman en el navegador agrupando snapshots de un solo valor. Se
// comprueba el corte de los tramos (en hora local, semanas desde el lunes), el
// OHLC de cada vela, que los puntos sin valor no abren velas y qué temporalidades
// se ofrecen según el rango. Las fechas se construyen en hora local para que las
// pruebas no dependan de la zona horaria de la máquina.
import { beforeAll, describe, expect, it, vi } from "vitest"

import { cargarScript } from "./cargar.js"

const segundosDe = (fecha) => Math.floor(fecha.getTime() / 1000)
const local = (anio, mes, dia, hora = 0, minuto = 0) => segundosDe(new Date(anio, mes - 1, dia, hora, minuto))

beforeAll(() => {
    // Lo que el módulo toma de otros scripts al dibujar; las pruebas de la lógica no lo usan.
    vi.stubGlobal("uiLocale", () => "es-ES")
    cargarScript("js/analisis/metricas-velas.js")
})

describe("mVelasInicioTramo", () => {
    it("corta las velas de una hora en la hora en punto local", () => {
        expect(mVelasInicioTramo(local(2026, 11, 27, 10, 47), 3600)).toBe(local(2026, 11, 27, 10))
    })

    it("corta las de 4 h en 00, 04, 08... de la hora local", () => {
        expect(mVelasInicioTramo(local(2026, 11, 27, 11, 59), 4 * 3600)).toBe(local(2026, 11, 27, 8))
    })

    it("empieza las diarias a medianoche local", () => {
        expect(mVelasInicioTramo(local(2026, 11, 27, 23, 30), 86400)).toBe(local(2026, 11, 27))
    })

    it("empieza las semanales el lunes, también si el punto es domingo", () => {
        // 2026-11-29 es domingo; su semana empieza el lunes 23.
        expect(mVelasInicioTramo(local(2026, 11, 29, 18), 7 * 86400)).toBe(local(2026, 11, 23))
        expect(mVelasInicioTramo(local(2026, 11, 23, 0, 1), 7 * 86400)).toBe(local(2026, 11, 23))
    })
})

describe("mAgruparVelas", () => {
    const punto = (hora, minuto, v) => ({ ts: local(2026, 11, 27, hora, minuto), v })
    const valor = (p) => p.v

    it("abre con el primero, cierra con el último y guarda máximo y mínimo del tramo", () => {
        const velas = mAgruparVelas(
            [punto(10, 0, 100), punto(10, 20, 120), punto(10, 40, 90), punto(10, 55, 110), punto(11, 5, 111)],
            3600,
            valor
        )
        expect(velas).toHaveLength(2)
        expect(velas[0]).toMatchObject({
            ts: local(2026, 11, 27, 10),
            apertura: 100,
            maximo: 120,
            minimo: 90,
            cierre: 110,
            puntos: 4
        })
        expect(velas[0].ultimo.v).toBe(110)
        expect(velas[1]).toMatchObject({ apertura: 111, maximo: 111, minimo: 111, cierre: 111, puntos: 1 })
    })

    it("salta los puntos sin valor en vez de abrir velas a cero", () => {
        const velas = mAgruparVelas([punto(10, 0, null), punto(11, 0, Number.NaN), punto(12, 0, 5)], 3600, valor)
        expect(velas).toHaveLength(1)
        expect(velas[0].cierre).toBe(5)
    })

    it("devuelve una lista vacía sin puntos", () => {
        expect(mAgruparVelas([], 3600, valor)).toEqual([])
        expect(mAgruparVelas(null, 3600, valor)).toEqual([])
    })
})

describe("mVelasTemporalidadesPosibles", () => {
    // Un día de snapshots cada 5 minutos.
    const dia = Array.from({ length: 288 }, (_, i) => ({ ts: local(2026, 11, 27) + i * 300, v: 1000 + i }))
    const valor = (p) => p.v

    it("descarta las que darían velas de un solo punto o una sola vela", () => {
        const posibles = mVelasTemporalidadesPosibles(dia, valor)
        // 5m: un punto por vela. 1D y 1S: una sola vela.
        expect([...posibles]).toEqual(["15m", "1h", "4h"])
    })

    it("ofrece velas cortas en rangos largos: las que no caben se ven arrastrando", () => {
        // 30 días cada 5 minutos: 2880 velas de 15 minutos.
        const mes = Array.from({ length: 30 * 288 }, (_, i) => ({ ts: local(2026, 10, 1) + i * 300, v: i }))
        const posibles = mVelasTemporalidadesPosibles(mes, valor)
        expect([...posibles]).toEqual(["15m", "1h", "4h", "1D", "1S"])
    })

    it("no ofrece ninguna sin datos", () => {
        expect(mVelasTemporalidadesPosibles([], valor).size).toBe(0)
    })
})

describe("mVelasTemporalidadEfectiva", () => {
    it("respeta la elegida si vale", () => {
        expect(mVelasTemporalidadEfectiva("1h", new Set(["15m", "1h"]))).toBe("1h")
    })

    it("cae en la más cercana que valga", () => {
        expect(mVelasTemporalidadEfectiva("5m", new Set(["1h", "4h"]))).toBe("1h")
        expect(mVelasTemporalidadEfectiva("1S", new Set(["15m", "1h", "4h"]))).toBe("4h")
    })

    it("devuelve null si ninguna vale", () => {
        expect(mVelasTemporalidadEfectiva("1h", new Set())).toBeNull()
    })
})

describe("mVelasExtremosVisibles", () => {
    const vela = (ts, maximo, minimo) => ({ ts, apertura: minimo, maximo, minimo, cierre: maximo })
    const velas = [vela(0, 10, 5), vela(100, 30, 8), vela(200, 12, 1), vela(300, 50, 40)]

    it("toma el máximo y el mínimo de las mechas que caen en el tramo visible", () => {
        // Centros en 50, 150, 250 y 350: la última queda fuera.
        expect(mVelasExtremosVisibles(velas, 100, 0, 300)).toEqual({
            maximo: { x: 150, y: 30, vela: velas[1] },
            minimo: { x: 250, y: 1, vela: velas[2] }
        })
    })

    it("cambia al mover el tramo, como al arrastrar el gráfico", () => {
        expect(mVelasExtremosVisibles(velas, 100, 300, 400)).toEqual({
            maximo: { x: 350, y: 50, vela: velas[3] },
            minimo: { x: 350, y: 40, vela: velas[3] }
        })
    })

    it("devuelve null si no se ve ninguna vela", () => {
        expect(mVelasExtremosVisibles(velas, 100, 1000, 2000)).toBeNull()
    })
})

describe("mVelasTextoExtremo", () => {
    const formatear = (v) => `${v} €`
    const formatearPct = (p) => `${p > 0 ? "+" : ""}${p}%`
    const punto = { y: 110, vela: { ultimo: { i: 100 } } }

    it("escribe el dinero y el porcentaje que da la serie", () => {
        const serie = { porcentajeDe: (vela, valor) => ((valor - vela.ultimo.i) / vela.ultimo.i) * 100 }
        expect(mVelasTextoExtremo(punto, serie, formatear, formatearPct)).toBe("110 € (+10%)")
    })

    it("sin porcentaje calculable (nada invertido) deja solo el dinero", () => {
        expect(mVelasTextoExtremo(punto, { porcentajeDe: () => null }, formatear, formatearPct)).toBe("110 €")
    })

    it("sin formato de porcentaje o sin función en la serie deja solo el dinero", () => {
        expect(mVelasTextoExtremo(punto, { porcentajeDe: () => 5 }, formatear, null)).toBe("110 €")
        expect(mVelasTextoExtremo(punto, {}, formatear, formatearPct)).toBe("110 €")
    })
})

describe("mVelasAnchoFranja", () => {
    it("ocupa una fracción del menor hueco entre tramos", () => {
        expect(mVelasAnchoFranja([0, 10, 30], 1)).toBe(7)
    })

    it("tiene un tope por serie para que pocas velas no salgan como bloques", () => {
        expect(mVelasAnchoFranja([0, 500], 1)).toBe(14)
        expect(mVelasAnchoFranja([0, 500], 4)).toBe(56)
    })

    it("deja al menos un píxel por serie", () => {
        expect(mVelasAnchoFranja([0, 0.5, 1], 3)).toBe(3)
    })
})

describe("mVelasEncuadre", () => {
    it("encuadra las últimas velas que caben a la separación fija, sea cual sea la temporalidad", () => {
        // 1090 px menos 90 del eje: 100 velas de 10 px.
        const hora = mVelasEncuadre(36000, 3600, 1090)
        expect((hora.max - hora.min) / 3600).toBe(100)
        const dia = mVelasEncuadre(864000, 86400, 1090)
        expect((dia.max - dia.min) / 86400).toBe(100)
    })

    it("deja a la derecha de la última vela un hueco del 10 % de lo que se ve", () => {
        // 100 velas: 10 de hueco tras el centro de la última (36000 + 1800).
        expect(mVelasEncuadre(36000, 3600, 1090).max).toBe(36000 + 1800 + 10 * 3600)
    })

    it("deja al menos una vela de hueco aunque quepan pocas", () => {
        expect(mVelasEncuadre(36000, 3600, 0).max).toBe(36000 + 1800 + 3600)
    })

    it("sin ancho conocido encuadra al menos dos velas", () => {
        const { min, max } = mVelasEncuadre(36000, 3600, 0)
        expect((max - min) / 3600).toBe(2)
    })
})

describe("mVelasAjustarEjeY", () => {
    const vela = (ts, maximo, minimo) => ({ ts, apertura: minimo, maximo, minimo, cierre: maximo })
    const series = [{ velas: [vela(0, 10, 5), vela(100, 30, 8), vela(200, 12, 1)] }]
    const escala = (ejeX, opciones = {}) => ({
        min: 9,
        max: 12,
        options: opciones,
        chart: { config: { options: { scales: { x: ejeX } } } }
    })

    it("estira el eje hasta las mechas de las velas que se ven", () => {
        const eje = escala({ min: 100, max: 300 })
        mVelasAjustarEjeY(series, 100)(eje)
        expect([eje.min, eje.max]).toEqual([1, 30])
    })

    it("no cuenta las velas fuera de lo que se ve", () => {
        const eje = escala({ min: 0, max: 100 })
        mVelasAjustarEjeY(series, 100)(eje)
        expect([eje.min, eje.max]).toEqual([5, 12])
    })

    it("respeta el eje fijado a mano", () => {
        const eje = escala({ min: 100, max: 300 }, { min: 9, max: 12 })
        mVelasAjustarEjeY(series, 100)(eje)
        expect([eje.min, eje.max]).toEqual([9, 12])
    })
})

describe("mVelasMarcasEjeX", () => {
    const marcas = (min, max) => {
        const escala = { min, max }
        mVelasMarcasEjeX(escala)
        return escala.ticks.map((t) => t.value)
    }

    it("pone las marcas en días redondos, sin repetir fecha ni saltarse ninguna", () => {
        const valores = marcas(local(2026, 11, 22, 7), local(2026, 11, 28, 20))
        const dias = valores.map((t) => new Date(t * 1000).getDate())
        expect(dias).toEqual([23, 24, 25, 26, 27, 28])
        valores.forEach((t) => expect(new Date(t * 1000).getHours()).toBe(0))
    })

    it("en tramos cortos usa horas redondas", () => {
        const valores = marcas(local(2026, 11, 28, 9, 20), local(2026, 11, 28, 17, 40))
        expect(valores[0]).toBe(local(2026, 11, 28, 10))
        valores.forEach((t) => expect(new Date(t * 1000).getMinutes()).toBe(0))
    })

    it("no pone fecha pegada al borde derecho, donde la taparía la esquina de AUTO/LOG", () => {
        const min = local(2026, 11, 22, 7)
        const max = local(2026, 11, 28, 0, 30)
        const escala = { min, max, width: 1200 }
        mVelasMarcasEjeX(escala)
        const ultimo = escala.ticks[escala.ticks.length - 1].value
        expect(new Date(ultimo * 1000).getDate()).toBe(27)
    })

    it("todas caen dentro de lo que se ve", () => {
        const min = local(2026, 1, 1, 3)
        const max = local(2026, 11, 28)
        marcas(min, max).forEach((t) => {
            expect(t).toBeGreaterThanOrEqual(min)
            expect(t).toBeLessThanOrEqual(max)
        })
    })
})

describe("mExtremosIndices", () => {
    it("da el índice del mayor (ATH) y del menor valor", () => {
        expect(mExtremosIndices([3, 9, 1, 5], 0, 3)).toEqual({ maximo: 1, minimo: 2 })
    })

    it("se salta los huecos de la serie", () => {
        expect(mExtremosIndices([null, 4, Number.NaN, 2], 0, 3)).toEqual({ maximo: 1, minimo: 3 })
    })

    it("solo mira lo que se ve", () => {
        expect(mExtremosIndices([100, 3, 9, -50], 1, 2)).toEqual({ maximo: 2, minimo: 1 })
    })

    it("devuelve null si no hay ningún valor en lo que se ve", () => {
        expect(mExtremosIndices([null, null], 0, 1)).toBeNull()
        expect(mExtremosIndices([1, 2], 5, 9)).toBeNull()
    })
})

describe("mColocarEtiqueta", () => {
    const area = { top: 0, bottom: 300 }

    it("deja la etiqueta en su sitio si no pisa a ninguna", () => {
        const ocupadas = []
        expect(mColocarEtiqueta({ izquierda: 0, ancho: 80, y: 100 }, ocupadas, -1, area)).toBe(100)
        expect(ocupadas).toHaveLength(1)
    })

    it("aparta hacia arriba la del máximo que pisa a otra", () => {
        const ocupadas = [{ izquierda: 10, ancho: 80, y: 100 }]
        expect(mColocarEtiqueta({ izquierda: 0, ancho: 80, y: 100 }, ocupadas, -1, area)).toBe(86)
    })

    it("aparta hacia abajo la del mínimo", () => {
        const ocupadas = [{ izquierda: 10, ancho: 80, y: 100 }]
        expect(mColocarEtiqueta({ izquierda: 0, ancho: 80, y: 100 }, ocupadas, 1, area)).toBe(114)
    })

    it("no la mueve si solo coincide la altura y no se tocan a lo ancho", () => {
        const ocupadas = [{ izquierda: 200, ancho: 80, y: 100 }]
        expect(mColocarEtiqueta({ izquierda: 0, ancho: 80, y: 100 }, ocupadas, -1, area)).toBe(100)
    })

    it("si arriba no cabe, prueba hacia abajo", () => {
        const ocupadas = [{ izquierda: 0, ancho: 80, y: 8 }]
        expect(mColocarEtiqueta({ izquierda: 0, ancho: 80, y: 8 }, ocupadas, -1, area)).toBe(22)
    })
})
