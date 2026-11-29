// Métricas: gráficos de evolución en velas.
//
// El portfolio se guarda en snapshots de un solo valor cada pocos minutos, sin
// apertura, máximo ni mínimo: las velas se forman aquí agrupando esos puntos en
// tramos de la temporalidad elegida (el primero del tramo abre y el último cierra).
// Así no hace falta tocar el servidor ni guardar nada más.
//
// Con velas no se elige rango (1D, 1S...): se usa todo el histórico y se elige lo
// que dura cada vela. Las temporalidades que no dan velas legibles se desactivan
// (ver mVelasTemporalidadesPosibles).
//
// El eje X es de tiempo, como en la ficha del activo: así js/core/grafico-escala.js
// deja arrastrar el gráfico y estirar o comprimir los ejes. Al abrirlo se encuadran
// las últimas velas que caben a una separación fija (mVelasEncuadre); el resto del
// histórico se ve arrastrando a los lados. Encima de las velas se
// escriben el máximo y el mínimo de lo que se ve, que se recalculan al moverlo.
// Se pueden pintar varias series a la vez (los tipos de activo): el cuerpo, verde si
// sube y rojo si baja, como con una; la mecha y el borde, del color de cada serie. Van
// en la misma posición que con una sola: cada tipo está a su altura de precio, y
// ponerlas lado a lado separaba tanto los días que no se leía la tendencia.

const M_VELAS_TEMPORALIDADES = [
    { clave: "5m", segundos: 300 },
    { clave: "15m", segundos: 900 },
    { clave: "1h", segundos: 3600 },
    { clave: "4h", segundos: 4 * 3600 },
    { clave: "1D", segundos: 86400 },
    { clave: "1S", segundos: 7 * 86400 }
]
const M_VELAS_TEMPORALIDAD_DEFECTO = "1h"
// Con menos de dos velas no hay nada que comparar. No hay máximo: con muchas velas se
// encuadran las últimas que caben y el resto se ve arrastrando a los lados.
const M_VELAS_MINIMO = 2
// Píxeles de cada vela al abrir el gráfico, sea cual sea la temporalidad, el número
// de velas o de series: así la separación es siempre la misma.
const M_VELAS_PIXELES_POR_VELA = 10
// Ancho que ocupan el eje Y y los márgenes, para estimar el del área de las velas
// antes de crear el gráfico.
const M_VELAS_ANCHO_EJE_Y = 90
// Puntos por vela, de media, por debajo de los cuales casi todas serían una raya
// (apertura igual al cierre). Depende del intervalo de snapshots de Ajustes, por eso
// se mide con los datos en vez de fijar qué temporalidades valen.
const M_VELAS_PUNTOS_POR_VELA = 2
const M_VELAS_COLOR_SUBE = "#2ecc71"
const M_VELAS_COLOR_BAJA = "#e74c3c"
const M_VELAS_SEGUNDOS_DIA = 86400
const M_VELAS_SEGUNDOS_SEMANA = 7 * M_VELAS_SEGUNDOS_DIA
// Fracción del hueco entre dos tramos que ocupan los cuerpos, y ancho máximo de un
// cuerpo en píxeles para que con pocas velas no salgan bloques.
const M_VELAS_FRACCION_HUECO = 0.7
const M_VELAS_ANCHO_MAX = 14
// Hueco a la derecha de la última vela, como fracción de lo que se ve (el mismo que
// la ficha del activo): separa lo más reciente del eje de precios.
const M_VELAS_MARGEN_DERECHO = 0.1
// Píxeles junto al borde derecho del área en los que no se pone fecha: su texto
// quedaría debajo de la esquina de AUTO/LOG, cortado.
const M_VELAS_HUECO_FECHA_DERECHA = 30
// Con menos de esto visible, el eje X lleva la hora; con menos de esto otro, el día.
const M_VELAS_EJE_CON_HORA = 2 * M_VELAS_SEGUNDOS_DIA
const M_VELAS_EJE_CON_DIA = 200 * M_VELAS_SEGUNDOS_DIA
// Marcas del eje X que se buscan en lo que se ve, y pasos redondos entre ellas.
const M_VELAS_MARCAS_X = 8
const M_VELAS_PASOS_EJE_X = [
    900,
    1800,
    3600,
    2 * 3600,
    3 * 3600,
    6 * 3600,
    12 * 3600,
    M_VELAS_SEGUNDOS_DIA,
    2 * M_VELAS_SEGUNDOS_DIA,
    7 * M_VELAS_SEGUNDOS_DIA,
    14 * M_VELAS_SEGUNDOS_DIA,
    30 * M_VELAS_SEGUNDOS_DIA,
    91 * M_VELAS_SEGUNDOS_DIA,
    182 * M_VELAS_SEGUNDOS_DIA,
    365 * M_VELAS_SEGUNDOS_DIA
]
const M_VELAS_COLOR_TEXTO = "#ccd6f6"
// Alto de una etiqueta de máximo o mínimo (fuente de 12 px y aire) y cuántas líneas
// se puede apartar para no pisar otra.
const M_VELAS_ALTO_ETIQUETA = 14
const M_VELAS_INTENTOS_ETIQUETA = 6

/**
 * Inicio del tramo de una temporalidad que contiene un instante, en hora local.
 *
 * Los tramos de un día empiezan a medianoche y los de una semana el lunes, como en
 * cualquier gráfico de velas; los de menos de un día se alinean con la hora local
 * para que una vela de 4 h empiece a las 00:00, 04:00... y no a una hora UTC.
 *
 * @param {number} ts Instante en segundos.
 * @param {number} segundos Duración de la vela en segundos.
 * @returns {number} Inicio del tramo en segundos.
 *
 * @example
 * mVelasInicioTramo(ts, 3600) // la hora en punto anterior a ts
 */
function mVelasInicioTramo(ts, segundos) {
    if (segundos >= M_VELAS_SEGUNDOS_DIA) {
        const fecha = new Date(ts * 1000)
        fecha.setHours(0, 0, 0, 0)
        if (segundos >= M_VELAS_SEGUNDOS_SEMANA) fecha.setDate(fecha.getDate() - ((fecha.getDay() + 6) % 7))
        return Math.floor(fecha.getTime() / 1000)
    }
    const desfase = -new Date(ts * 1000).getTimezoneOffset() * 60
    return Math.floor((ts + desfase) / segundos) * segundos - desfase
}

/**
 * Agrupa puntos de un solo valor en velas de una temporalidad.
 *
 * Los puntos sin valor (null, NaN) se saltan: un tipo de activo que aún no existía
 * no abre velas a cero.
 *
 * @param {object[]} puntos Puntos con `ts` en segundos, en orden de fecha.
 * @param {number} segundos Duración de cada vela.
 * @param {(punto: object) => (number|null)} valorDe Valor de un punto en la unidad que se pinta.
 * @returns {{ts: number, apertura: number, maximo: number, minimo: number, cierre: number,
 *     primero: object, ultimo: object, puntos: number}[]} Una vela por tramo con datos.
 */
function mAgruparVelas(puntos, segundos, valorDe) {
    const velas = []
    let actual = null
    ;(puntos || []).forEach((punto) => {
        const valor = valorDe(punto)
        if (!Number.isFinite(valor)) return
        const inicio = mVelasInicioTramo(punto.ts, segundos)
        if (!actual || actual.ts !== inicio) {
            actual = {
                ts: inicio,
                apertura: valor,
                maximo: valor,
                minimo: valor,
                cierre: valor,
                primero: punto,
                ultimo: punto,
                puntos: 0
            }
            velas.push(actual)
        }
        actual.maximo = Math.max(actual.maximo, valor)
        actual.minimo = Math.min(actual.minimo, valor)
        actual.cierre = valor
        actual.ultimo = punto
        actual.puntos += 1
    })
    return velas
}

/**
 * Temporalidades que dan velas legibles con estos puntos.
 *
 * Vale una temporalidad si deja al menos M_VELAS_MINIMO velas y cada una agrupa, de
 * media, al menos M_VELAS_PUNTOS_POR_VELA puntos.
 *
 * @param {object[]} puntos Puntos con `ts`, en orden.
 * @param {(punto: object) => (number|null)} valorDe Valor de un punto.
 * @returns {Set<string>} Claves de M_VELAS_TEMPORALIDADES que valen.
 */
function mVelasTemporalidadesPosibles(puntos, valorDe) {
    const posibles = new Set()
    M_VELAS_TEMPORALIDADES.forEach(({ clave, segundos }) => {
        const velas = mAgruparVelas(puntos, segundos, valorDe)
        const total = velas.reduce((suma, vela) => suma + vela.puntos, 0)
        const legible = velas.length >= M_VELAS_MINIMO && total / velas.length >= M_VELAS_PUNTOS_POR_VELA
        if (legible) posibles.add(clave)
    })
    return posibles
}

/**
 * Temporalidad que se pinta: la elegida si vale con estos datos o, si no, la que
 * vale más cercana a ella en la lista.
 *
 * No cambia la preferencia guardada: al volver a un rango donde la elegida vale,
 * se recupera sola.
 *
 * @param {string} preferida Clave elegida por el usuario.
 * @param {Set<string>} posibles Resultado de mVelasTemporalidadesPosibles.
 * @returns {string|null} Clave a pintar, o null si ninguna vale.
 */
function mVelasTemporalidadEfectiva(preferida, posibles) {
    if (posibles.has(preferida)) return preferida
    const claves = M_VELAS_TEMPORALIDADES.map((t) => t.clave)
    const origen = Math.max(0, claves.indexOf(preferida))
    let mejor = null
    claves.forEach((clave, indice) => {
        if (!posibles.has(clave)) return
        if (mejor === null || Math.abs(indice - origen) < Math.abs(claves.indexOf(mejor) - origen)) mejor = clave
    })
    return mejor
}

/**
 * Segundos de una temporalidad.
 *
 * @param {string} clave Clave de M_VELAS_TEMPORALIDADES.
 * @returns {number}
 */
function mVelasSegundos(clave) {
    return (M_VELAS_TEMPORALIDADES.find((t) => t.clave === clave) || M_VELAS_TEMPORALIDADES[0]).segundos
}

/**
 * Pinta los botones de temporalidad en su grupo, marcando la activa y desactivando
 * las que no valen con el rango actual.
 *
 * @param {HTMLElement|null} grupo Contenedor .mToggleGroup.
 * @param {string|null} activa Clave que se está pintando.
 * @param {Set<string>} posibles Claves que valen.
 */
function mVelasPintarTemporalidades(grupo, activa, posibles) {
    if (!grupo) return
    grupo.innerHTML = M_VELAS_TEMPORALIDADES.map(({ clave }) => {
        const desactivada = !posibles.has(clave)
        const titulo = desactivada
            ? ' title="Con los datos guardados saldrían velas ilegibles: casi todas de un solo punto, o una sola vela"'
            : ""
        return `<button class="mToggleBtn${clave === activa ? " active" : ""}" data-temporalidad="${clave}"${desactivada ? " disabled" : ""}${titulo}>${clave}</button>`
    }).join("")
}

/**
 * Enlaza un grupo de botones de una sola elección (línea o velas, temporalidad...)
 * por delegación, para que siga funcionando aunque los botones se repinten.
 *
 * @param {HTMLElement|null} grupo Contenedor de los botones.
 * @param {string} atributo Nombre del data-atributo con el valor, sin «data-».
 * @param {(valor: string) => void} alElegir Se llama con el valor del botón pulsado.
 */
function mVelasEnlazarGrupo(grupo, atributo, alElegir) {
    if (!grupo || grupo.dataset.enlazado) return
    grupo.dataset.enlazado = "1"
    grupo.addEventListener("click", (evento) => {
        const boton = evento.target.closest(`[data-${atributo}]`)
        if (!boton || boton.disabled || !grupo.contains(boton)) return
        grupo.querySelectorAll(".mToggleBtn").forEach((b) => b.classList.toggle("active", b === boton))
        alElegir(boton.getAttribute(`data-${atributo}`))
    })
}

/**
 * Marca como activo el botón de un grupo cuyo data-atributo vale `valor`.
 *
 * @param {HTMLElement|null} grupo Contenedor de los botones.
 * @param {string} atributo Nombre del data-atributo, sin «data-».
 * @param {string} valor Valor del botón que queda activo.
 */
function mVelasMarcarActivo(grupo, atributo, valor) {
    grupo?.querySelectorAll(`[data-${atributo}]`).forEach((b) => {
        b.classList.toggle("active", b.getAttribute(`data-${atributo}`) === valor)
    })
}

/**
 * Texto del periodo que cubre una vela, para la cabecera del tooltip.
 *
 * @param {number} ts Inicio de la vela en segundos.
 * @param {number} segundos Duración de la vela.
 * @returns {string}
 */
function mVelasPeriodo(ts, segundos) {
    const inicio = new Date(ts * 1000)
    if (segundos >= M_VELAS_SEGUNDOS_SEMANA) {
        const opciones = { day: "2-digit", month: "short", year: "numeric" }
        const fin = new Date((ts + segundos - M_VELAS_SEGUNDOS_DIA) * 1000)
        return `Semana del ${inicio.toLocaleDateString(uiLocale(), opciones)} al ${fin.toLocaleDateString(uiLocale(), opciones)}`
    }
    const dia = inicio.toLocaleDateString(uiLocale(), {
        weekday: "short",
        day: "2-digit",
        month: "short",
        year: "numeric"
    })
    if (segundos >= M_VELAS_SEGUNDOS_DIA) return dia
    const hora = (fecha) => fecha.toLocaleTimeString(uiLocale(), { hour: "2-digit", minute: "2-digit" })
    return `${dia} ${hora(inicio)} – ${hora(new Date((ts + segundos) * 1000))}`
}

/**
 * Caja del tooltip HTML de un gráfico de velas, creada la primera vez.
 *
 * Tiene el mismo aspecto que los tooltips de los gráficos de línea de evolución.
 *
 * @param {object} chart Gráfico de Chart.js.
 * @param {string} id Id del elemento.
 * @returns {HTMLElement}
 */
function mVelasCajaTooltip(chart, id) {
    let caja = document.getElementById(id)
    if (caja) return caja
    caja = document.createElement("div")
    caja.id = id
    caja.style.cssText = [
        "position:absolute",
        "pointer-events:none",
        "z-index:99",
        "background:#1a2235",
        "border:1px solid rgba(100,130,200,0.35)",
        "border-radius:8px",
        "padding:10px 14px",
        "min-width:180px",
        "box-shadow:0 4px 24px rgba(0,0,0,0.5)",
        "transition:opacity 0.12s",
        "font-family:inherit",
        "font-size:12px",
        "color:#ccd6f6",
        "line-height:1.6"
    ].join(";")
    chart.canvas.parentElement.style.position = "relative"
    chart.canvas.parentElement.appendChild(caja)
    return caja
}

/**
 * Fila etiqueta-valor del tooltip.
 *
 * @param {string} etiqueta Texto de la izquierda (ya escapado o fijo).
 * @param {string} valor HTML de la derecha (cifras formateadas).
 * @param {string} [color] Color del valor.
 * @returns {string}
 */
function mVelasFilaTooltip(etiqueta, valor, color = "#e8eeff") {
    return `<div style="display:flex;align-items:center;gap:7px">
        <span style="color:#a0b0cc">${etiqueta}</span>
        <span style="margin-left:auto;font-weight:600;color:${color}">${valor}</span>
    </div>`
}

/**
 * Posición X de una vela en el eje de tiempo: el centro de su tramo.
 *
 * @param {{ts: number}} vela Vela de mAgruparVelas.
 * @param {number} segundos Duración de la vela.
 * @returns {number}
 */
function mVelasX(vela, segundos) {
    return vela.ts + segundos / 2
}

/**
 * Texto de una marca del eje X según el tramo que se ve, que cambia al arrastrar.
 *
 * @param {number} ts Instante en segundos.
 * @param {number} visibles Segundos que abarca el eje en pantalla.
 * @returns {string}
 */
function mVelasFormatearEje(ts, visibles) {
    const fecha = new Date(ts * 1000)
    if (visibles <= M_VELAS_EJE_CON_HORA) {
        return fecha.toLocaleString(uiLocale(), {
            day: "2-digit",
            month: "2-digit",
            hour: "2-digit",
            minute: "2-digit"
        })
    }
    if (visibles <= M_VELAS_EJE_CON_DIA) return fecha.toLocaleDateString(uiLocale(), { day: "2-digit", month: "short" })
    return fecha.toLocaleDateString(uiLocale(), { month: "short", year: "2-digit" })
}

/**
 * Marcas del eje X en horas o días redondos de la hora local, unas ocho en lo que se
 * ve. Chart.js las repartía a intervalos de ~0,9 días y la misma fecha salía dos veces
 * mientras otra se quedaba sin marca.
 *
 * Los pasos de un día o más se cuentan con fechas y no con segundos, para que un
 * cambio de hora no desplace la marca a las 23:00 del día anterior.
 *
 * @param {object} escala Eje X de Chart.js (lineal, en segundos).
 */
function mVelasMarcasEjeX(escala) {
    const { min, max } = escala
    if (!Number.isFinite(min) || !Number.isFinite(max) || max <= min) return
    const bruto = (max - min) / M_VELAS_MARCAS_X
    const paso = M_VELAS_PASOS_EJE_X.find((p) => p >= bruto) ?? M_VELAS_PASOS_EJE_X[M_VELAS_PASOS_EJE_X.length - 1]
    const marcas = []
    if (paso < M_VELAS_SEGUNDOS_DIA) {
        for (let t = mVelasInicioTramo(min, paso); t <= max; t += paso) if (t >= min) marcas.push({ value: t })
    } else {
        const dias = Math.round(paso / M_VELAS_SEGUNDOS_DIA)
        const fecha = new Date(mVelasInicioTramo(min, M_VELAS_SEGUNDOS_DIA) * 1000)
        for (let t = fecha.getTime() / 1000; t <= max; t = fecha.getTime() / 1000) {
            if (t >= min) marcas.push({ value: t })
            fecha.setDate(fecha.getDate() + dias)
        }
    }
    const segundosHueco = escala.width ? (M_VELAS_HUECO_FECHA_DERECHA / escala.width) * (max - min) : 0
    escala.ticks = marcas.filter((marca) => marca.value <= max - segundosHueco)
}

/**
 * Máximo y mínimo de las mechas de las velas cuyo centro cae en un tramo del eje X.
 *
 * @param {object[]} velas Velas de mAgruparVelas.
 * @param {number} segundos Duración de cada vela.
 * @param {number} desde Inicio del tramo visible.
 * @param {number} hasta Fin del tramo visible.
 * @returns {{maximo: {x: number, y: number, vela: object}, minimo: {x: number, y: number, vela: object}}|null}
 *     null si no hay ninguna vela en el tramo. `vela` es la vela del extremo.
 */
function mVelasExtremosVisibles(velas, segundos, desde, hasta) {
    let maximo = null
    let minimo = null
    velas.forEach((vela) => {
        const x = mVelasX(vela, segundos)
        if (x < desde || x > hasta) return
        if (!maximo || vela.maximo > maximo.y) maximo = { x, y: vela.maximo, vela }
        if (!minimo || vela.minimo < minimo.y) minimo = { x, y: vela.minimo, vela }
    })
    return maximo ? { maximo, minimo } : null
}

/**
 * Ancho en píxeles que ocupan las velas de todas las series en el hueco de un tramo:
 * una fracción del menor hueco entre dos tramos seguidos, con un tope por serie.
 *
 * @param {number[]} posiciones Posiciones X en píxeles de los tramos, en orden.
 * @param {number} numSeries Series que comparten cada hueco.
 * @returns {number}
 */
function mVelasAnchoFranja(posiciones, numSeries) {
    let hueco = Infinity
    for (let indice = 1; indice < posiciones.length; indice += 1) {
        const distancia = posiciones[indice] - posiciones[indice - 1]
        if (distancia > 0) hueco = Math.min(hueco, distancia)
    }
    const tope = M_VELAS_ANCHO_MAX * numSeries
    if (!Number.isFinite(hueco)) return tope
    return Math.max(numSeries, Math.min(hueco * M_VELAS_FRACCION_HUECO, tope))
}

/**
 * Pinta una vela: la mecha de máximo a mínimo y el cuerpo entre apertura y cierre.
 *
 * El cuerpo va verde si la vela sube y rojo si baja. Con `colorSerie` (varias series
 * a la vez) la mecha y el borde del cuerpo llevan el color de la serie, para saber de
 * qué tipo es cada vela sin perder el verde y el rojo.
 *
 * @param {CanvasRenderingContext2D} ctx Contexto del lienzo.
 * @param {object} escalas Escalas del gráfico (`chart.scales`).
 * @param {object} vela Vela de mAgruparVelas.
 * @param {number} x Centro de la vela en píxeles.
 * @param {number} ancho Ancho del cuerpo en píxeles.
 * @param {string|null} [colorSerie] Color de la serie para la mecha y el borde.
 */
function mVelasPintarVela(ctx, escalas, vela, x, ancho, colorSerie = null) {
    const y = (valor) => escalas.y.getPixelForValue(valor)
    const arriba = y(Math.max(vela.apertura, vela.cierre))
    // Una vela sin cuerpo (apertura igual al cierre) se ve como una raya.
    const alto = Math.max(1, y(Math.min(vela.apertura, vela.cierre)) - arriba)
    const colorCuerpo = vela.cierre >= vela.apertura ? M_VELAS_COLOR_SUBE : M_VELAS_COLOR_BAJA
    const mechaX = Math.round(x) + 0.5
    ctx.strokeStyle = colorSerie || colorCuerpo
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(mechaX, y(vela.maximo))
    ctx.lineTo(mechaX, y(vela.minimo))
    ctx.stroke()
    ctx.fillStyle = colorCuerpo
    ctx.fillRect(x - ancho / 2, arriba, ancho, alto)
    // El borde solo cuando cabe dentro del cuerpo sin taparlo entero.
    if (colorSerie && ancho >= 4 && alto >= 4) ctx.strokeRect(x - ancho / 2 + 0.5, arriba + 0.5, ancho - 1, alto - 1)
}

/**
 * Plugin que pinta las velas de una o varias series antes que los datasets.
 *
 * Verde si sube y rojo si baja. Con varias series, todas en la posición de su tramo
 * (cada una a su altura de precio) y con la mecha y el borde de su color.
 *
 * @param {{velas: object[], color: (string|null)}[]} series Series a pintar.
 * @param {number} segundos Duración de cada vela.
 * @returns {object} Plugin de Chart.js.
 */
function mVelasPluginVelas(series, segundos) {
    const varias = series.length > 1
    const tiempos = [...new Set(series.flatMap((s) => s.velas.map((v) => mVelasX(v, segundos))))].sort((a, b) => a - b)
    return {
        id: "mVelasVelas",
        beforeDatasetsDraw(chart) {
            const { ctx, chartArea, scales } = chart
            const ancho = mVelasAnchoFranja(
                tiempos.map((t) => scales.x.getPixelForValue(t)),
                1
            )
            ctx.save()
            ctx.beginPath()
            ctx.rect(chartArea.left, chartArea.top, chartArea.right - chartArea.left, chartArea.bottom - chartArea.top)
            ctx.clip()
            series.forEach(({ velas, color }) => {
                velas.forEach((vela) => {
                    const x = scales.x.getPixelForValue(mVelasX(vela, segundos))
                    if (x < chartArea.left - ancho || x > chartArea.right + ancho) return
                    mVelasPintarVela(ctx, scales, vela, x, ancho, varias ? color : null)
                })
            })
            ctx.restore()
        }
    }
}

/**
 * Texto de la etiqueta de un extremo: el valor y, si la serie sabe calcularlo, su
 * porcentaje entre paréntesis.
 *
 * @param {{y: number, vela: object}} punto Extremo de mVelasExtremosVisibles.
 * @param {{porcentajeDe?: (vela: object, valor: number) => (number|null)}} serie Serie del extremo.
 * @param {(valor: number) => string} formatear Formato del valor.
 * @param {((pct: number) => string)|null} formatearPct Formato del porcentaje.
 * @returns {string}
 *
 * @example
 * mVelasTextoExtremo(punto, serie, formatEuro, mFormatearPctVela) // "3711,91 € (+10,65%)"
 */
function mVelasTextoExtremo(punto, serie, formatear, formatearPct) {
    const texto = formatear(punto.y)
    const pct = formatearPct && serie.porcentajeDe ? serie.porcentajeDe(punto.vela, punto.y) : null
    return Number.isFinite(pct) ? `${texto} (${formatearPct(pct)})` : texto
}

/**
 * Escribe la etiqueta de un extremo centrada en `x` y siempre dentro del área del
 * gráfico, aunque el punto quede cerca de un borde o fuera (eje Y estirado a mano).
 *
 * @param {CanvasRenderingContext2D} ctx Contexto, con la fuente y el color ya puestos.
 * @param {{left: number, right: number, top: number, bottom: number}} chartArea Área de dibujo.
 * @param {number} x Centro de la etiqueta en píxeles.
 * @param {number} y Altura de la etiqueta en píxeles.
 * @param {string} texto Texto de la etiqueta.
 */
function mEscribirEtiquetaExtremo(ctx, chartArea, x, y, texto, ocupadas = null, direccion = -1) {
    const ancho = ctx.measureText(texto).width
    const izquierda = Math.min(Math.max(x - ancho / 2, chartArea.left), chartArea.right - ancho)
    const centro = Math.min(Math.max(y, chartArea.top + 6), chartArea.bottom - 6)
    const final = ocupadas ? mColocarEtiqueta({ izquierda, ancho, y: centro }, ocupadas, direccion, chartArea) : centro
    ctx.fillText(texto, izquierda, final)
}

/**
 * Altura libre para una etiqueta que no pise a las ya escritas.
 *
 * Con varias series los máximos y mínimos de dos tipos caían a menudo en el mismo
 * sitio y los textos se montaban. Si choca, se aparta una línea hacia fuera (arriba el
 * máximo, abajo el mínimo); si se sale del área, prueba hacia el otro lado. La caja
 * que queda se añade a `ocupadas`.
 *
 * @param {{izquierda: number, ancho: number, y: number}} caja Etiqueta, con `y` en su centro.
 * @param {{izquierda: number, ancho: number, y: number}[]} ocupadas Etiquetas ya escritas.
 * @param {number} direccion -1 para apartarse hacia arriba, 1 hacia abajo.
 * @param {{top: number, bottom: number}} area Límites verticales del área de dibujo.
 * @returns {number} Altura del centro de la etiqueta.
 *
 * @example
 * mColocarEtiqueta({ izquierda: 0, ancho: 80, y: 50 }, [{ izquierda: 10, ancho: 80, y: 50 }], -1, area) // 36
 */
function mColocarEtiqueta(caja, ocupadas, direccion, area) {
    const alto = M_VELAS_ALTO_ETIQUETA
    const choca = (y) =>
        ocupadas.some(
            (otra) =>
                Math.abs(otra.y - y) < alto &&
                caja.izquierda < otra.izquierda + otra.ancho &&
                otra.izquierda < caja.izquierda + caja.ancho
        )
    const dentro = (y) => y >= area.top + 6 && y <= area.bottom - 6
    let y = caja.y
    for (const sentido of [direccion, -direccion]) {
        y = caja.y
        for (let intento = 0; intento < M_VELAS_INTENTOS_ETIQUETA && choca(y); intento += 1) y += sentido * alto
        if (!choca(y) && dentro(y)) break
    }
    if (!dentro(y)) y = caja.y
    ocupadas.push({ ...caja, y })
    return y
}

/**
 * Índices del mayor y el menor valor entre `desde` y `hasta` (incluidos), sin contar
 * los huecos (null, NaN).
 *
 * @param {(number|null)[]} valores Valores de una serie, uno por etiqueta del eje X.
 * @param {number} desde Primer índice que se ve.
 * @param {number} hasta Último índice que se ve.
 * @returns {{maximo: number, minimo: number}|null} null si no hay ningún valor.
 *
 * @example
 * mExtremosIndices([3, null, 9, 1], 0, 3) // { maximo: 2, minimo: 3 }
 */
function mExtremosIndices(valores, desde, hasta) {
    let maximo = null
    let minimo = null
    for (let indice = Math.max(0, desde); indice <= Math.min(hasta, valores.length - 1); indice += 1) {
        const valor = valores[indice]
        if (!Number.isFinite(valor)) continue
        if (maximo === null || valor > valores[maximo]) maximo = indice
        if (minimo === null || valor < valores[minimo]) minimo = indice
    }
    return maximo === null ? null : { maximo, minimo }
}

/**
 * Plugin para los gráficos de línea de evolución: escribe el máximo (el ATH de lo que
 * se ve) y el mínimo de cada serie junto a su punto, como las velas y la ficha del
 * activo. El texto lo da cada serie, para poner el dinero y el porcentaje.
 *
 * @param {{valores: (number|null)[], color: string, texto: (indice: number) => string}[]} series
 *     Series tal como se pintan, con un valor por etiqueta del eje X.
 * @returns {object} Plugin de Chart.js.
 */
function mPluginExtremosLinea(series) {
    return {
        id: "mExtremosLinea",
        afterDatasetsDraw(chart) {
            const { ctx, chartArea, scales } = chart
            const desde = Math.ceil(scales.x.min)
            const hasta = Math.floor(scales.x.max)
            // Cajas de las etiquetas ya escritas en este dibujo, para no pisarlas.
            const ocupadas = []
            ctx.save()
            ctx.font = "12px sans-serif"
            ctx.textBaseline = "middle"
            series.forEach((serie) => {
                const extremos = mExtremosIndices(serie.valores, desde, hasta)
                if (!extremos) return
                ctx.fillStyle = serie.color
                const escribir = (indice, desplazamiento) =>
                    mEscribirEtiquetaExtremo(
                        ctx,
                        chartArea,
                        scales.x.getPixelForValue(indice),
                        scales.y.getPixelForValue(serie.valores[indice]) + desplazamiento,
                        serie.texto(indice),
                        ocupadas,
                        Math.sign(desplazamiento)
                    )
                escribir(extremos.maximo, -12)
                if (serie.valores[extremos.minimo] !== serie.valores[extremos.maximo]) escribir(extremos.minimo, 12)
            })
            ctx.restore()
        }
    }
}

/**
 * Plugin que escribe el máximo y el mínimo de lo que se ve de cada serie junto a la
 * vela en que ocurrieron, como la ficha del activo, con el dinero y el porcentaje.
 * Se recalcula en cada dibujo, así que sigue a lo que queda en pantalla al arrastrar
 * o estirar el eje X.
 *
 * @param {{velas: object[], color: (string|null), porcentajeDe?: Function}[]} series Series pintadas.
 * @param {number} segundos Duración de cada vela.
 * @param {(valor: number) => string} formatear Formato de los valores.
 * @param {((pct: number) => string)|null} [formatearPct] Formato del porcentaje.
 * @returns {object} Plugin de Chart.js.
 */
function mVelasPluginExtremos(series, segundos, formatear, formatearPct = null) {
    return {
        id: "mVelasExtremos",
        afterDatasetsDraw(chart) {
            const { ctx, chartArea, scales } = chart
            ctx.save()
            ctx.font = "12px sans-serif"
            ctx.textBaseline = "middle"
            // Cajas de las etiquetas ya escritas en este dibujo, para no pisarlas.
            const ocupadas = []
            const escribir = (punto, serie, desplazamiento) => {
                mEscribirEtiquetaExtremo(
                    ctx,
                    chartArea,
                    scales.x.getPixelForValue(punto.x),
                    scales.y.getPixelForValue(punto.y) + desplazamiento,
                    mVelasTextoExtremo(punto, serie, formatear, formatearPct),
                    ocupadas,
                    Math.sign(desplazamiento)
                )
            }
            series.forEach((serie) => {
                const extremos = mVelasExtremosVisibles(serie.velas, segundos, scales.x.min, scales.x.max)
                if (!extremos) return
                ctx.fillStyle = series.length > 1 ? serie.color : M_VELAS_COLOR_TEXTO
                escribir(extremos.maximo, serie, -12)
                if (extremos.minimo.y !== extremos.maximo.y) escribir(extremos.minimo, serie, 12)
            })
            ctx.restore()
        }
    }
}

/**
 * HTML del tooltip para el tramo bajo el cursor.
 *
 * Con una serie, el OHLC completo y el detalle extra; con varias, una fila por
 * serie con el cierre y debajo apertura, máximo y mínimo.
 *
 * @param {{etiqueta: string, color: (string|null), porTs: Map<number, object>}[]} series
 * @param {number} ts Inicio del tramo.
 * @param {number} segundos Duración de cada vela.
 * @param {(valor: number) => string} formatear Formato de los valores.
 * @param {((vela: object) => string)|null} detalle HTML extra con una sola serie.
 * @returns {string} HTML, o "" si ninguna serie tiene vela en ese tramo.
 */
function mVelasHtmlTooltip(series, ts, segundos, formatear, detalle) {
    const colorDe = (vela) => (vela.cierre >= vela.apertura ? M_VELAS_COLOR_SUBE : M_VELAS_COLOR_BAJA)
    const cabecera = `<div style="color:#8899bb;font-size:11px;margin-bottom:6px;font-weight:500">${mVelasPeriodo(ts, segundos)}</div>`
    if (series.length === 1) {
        const vela = series[0].porTs.get(ts)
        if (!vela) return ""
        return `${cabecera}
            ${mVelasFilaTooltip("Apertura", formatear(vela.apertura))}
            ${mVelasFilaTooltip("Máximo", formatear(vela.maximo))}
            ${mVelasFilaTooltip("Mínimo", formatear(vela.minimo))}
            ${mVelasFilaTooltip("Cierre", formatear(vela.cierre), colorDe(vela))}
            ${detalle ? detalle(vela) : ""}`
    }
    const filas = series
        .map(({ etiqueta, color, porTs }) => {
            const vela = porTs.get(ts)
            if (!vela) return ""
            return `<div style="margin-bottom:4px">
                <div style="display:flex;align-items:center;gap:7px">
                    <span style="width:9px;height:9px;border-radius:2px;background:${color};flex-shrink:0;display:inline-block"></span>
                    <span style="color:#a0b0cc">${escapeMetricasHtml(etiqueta)}</span>
                    <span style="margin-left:auto;font-weight:600;color:${colorDe(vela)}">${formatear(vela.cierre)}</span>
                </div>
                <div style="color:#8899bb;font-size:11px;padding-left:16px">A ${formatear(vela.apertura)} · Máx ${formatear(vela.maximo)} · Mín ${formatear(vela.minimo)}</div>
            </div>`
        })
        .join("")
    return filas ? cabecera + filas : ""
}

/**
 * Color con que sale una serie en la leyenda: el suyo con varias series y, con una,
 * el de su última vela (su línea de cierres es transparente).
 *
 * @param {{color: (string|null), velas: object[]}} serie Serie de velas.
 * @param {boolean} varias Si hay más de una serie.
 * @returns {string}
 */
function mVelasColorLeyenda(serie, varias) {
    if (varias) return serie.color
    const ultima = serie.velas[serie.velas.length - 1]
    return ultima.cierre >= ultima.apertura ? M_VELAS_COLOR_SUBE : M_VELAS_COLOR_BAJA
}

/**
 * Encuadre inicial del eje X: las últimas velas que caben a una separación fija.
 *
 * La separación no depende de cuántas velas haya ni de lo que dure cada una: con
 * pocas velas queda hueco a la izquierda y con muchas lo anterior se ve arrastrando.
 *
 * @param {number} ultimoTs Inicio de la última vela, en segundos.
 * @param {number} segundos Duración de cada vela.
 * @param {number} anchoPx Ancho del contenedor del gráfico en píxeles (0 si no se sabe).
 * @returns {{min: number, max: number}} Límites del eje X en segundos.
 *
 * @example
 * mVelasEncuadre(ts, 3600, 1290) // las últimas 120 velas de una hora
 */
function mVelasEncuadre(ultimoTs, segundos, anchoPx) {
    const caben = Math.max(M_VELAS_MINIMO, Math.floor((anchoPx - M_VELAS_ANCHO_EJE_Y) / M_VELAS_PIXELES_POR_VELA))
    // El hueco va en velas enteras, y al menos una, para que la separación no cambie.
    const hueco = Math.max(1, Math.round(caben * M_VELAS_MARGEN_DERECHO))
    const max = ultimoTs + segundos / 2 + hueco * segundos
    return { min: max - caben * segundos, max }
}

/**
 * Callback `afterDataLimits` del eje Y que lo estira hasta las mechas de las velas
 * que se ven.
 *
 * Chart.js ya ajusta el eje a los cierres del tramo visible del eje X; las mechas no
 * las conoce y quedarían cortadas. Si el eje Y se ha fijado a mano (arrastrándolo en
 * grafico-escala.js) no se toca.
 *
 * @param {{velas: object[]}[]} series Series pintadas.
 * @param {number} segundos Duración de cada vela.
 * @returns {(escala: object) => void}
 */
function mVelasAjustarEjeY(series, segundos) {
    return (escala) => {
        if (escala.options.min !== undefined || escala.options.max !== undefined) return
        const { min, max } = escala.chart.config.options.scales.x
        series.forEach(({ velas }) => {
            const extremos = mVelasExtremosVisibles(velas, segundos, min ?? -Infinity, max ?? Infinity)
            if (!extremos) return
            escala.min = Math.min(escala.min, extremos.minimo.y)
            escala.max = Math.max(escala.max, extremos.maximo.y)
        })
    }
}

/**
 * Callback `afterBuildTicks` del eje Y con las marcas de la ficha del activo: a la
 * misma distancia en pantalla y redondas, también en escala LOG, donde las de
 * Chart.js se amontonaban (2000, 1900, 1800...).
 *
 * @param {object} escala Eje Y de Chart.js.
 */
function mMarcasEjeY(escala) {
    const logaritmica = escala.type === "logarithmic"
    escala.ticks = assetGraficoMarcasEjeY(escala.min, escala.max, escala.height, logaritmica).map((value) => ({
        value
    }))
}

/**
 * Dibuja un gráfico de velas en un canvas de Métricas.
 *
 * Cada serie va además como línea transparente de cierres: de ella dependen la
 * interacción, el tooltip, el botón LOG y el arrastre de grafico-escala.js, que
 * necesita datos `{x, y}` para saber hasta dónde se puede mover.
 *
 * @param {object} opciones
 * @param {string} opciones.canvasId Id del canvas.
 * @param {string} opciones.tooltipId Id de la caja del tooltip.
 * @param {{etiqueta: string, color: (string|null), velas: object[], porcentajeDe?: Function}[]} opciones.series
 *     Series de velas (mAgruparVelas). `color` solo se usa con varias series;
 *     `porcentajeDe(vela, valor)` da el % que se escribe junto al máximo y el mínimo.
 * @param {number} opciones.segundos Duración de cada vela.
 * @param {(valor: number) => string} opciones.formatear Formato de un valor.
 * @param {(pct: number) => string} [opciones.formatearPct] Formato del % de los extremos.
 * @param {(vela: object) => string} [opciones.detalle] HTML extra del tooltip con una serie.
 * @param {{dataset: object, valorDe: (vela: object) => number}|null} [opciones.extra]
 *     Línea adicional calculada sobre las velas de la primera serie (p. ej. el invertido).
 */
function mDibujarVelas({
    canvasId,
    tooltipId,
    series,
    segundos,
    formatear,
    formatearPct = null,
    detalle = null,
    extra = null
}) {
    document.getElementById(tooltipId)?.remove()
    const conVelas = series.filter((s) => s.velas.length)
    if (!conVelas.length) return
    const varias = conVelas.length > 1
    const conMapa = conVelas.map((s) => ({ ...s, porTs: new Map(s.velas.map((v) => [v.ts, v])) }))
    const todas = conVelas.flatMap((s) => s.velas)
    const datosExtra = extra
        ? conVelas[0].velas.map((vela) => ({ x: mVelasX(vela, segundos), y: extra.valorDe(vela) }))
        : []
    const ultimoTs = Math.max(...todas.map((v) => v.ts))
    const anchoLienzo = document.getElementById(canvasId)?.parentElement?.clientWidth || 0
    const encuadre = mVelasEncuadre(ultimoTs, segundos, anchoLienzo)

    function alTooltip({ chart, tooltip }) {
        const caja = mVelasCajaTooltip(chart, tooltipId)
        const punto = tooltip.dataPoints?.[0]
        const html =
            tooltip.opacity === 0 || !punto
                ? ""
                : mVelasHtmlTooltip(conMapa, punto.parsed.x - segundos / 2, segundos, formatear, detalle)
        if (!html) {
            caja.style.opacity = "0"
            return
        }
        caja.innerHTML = html
        const ancho = varias ? 260 : 210
        const x = tooltip.caretX
        caja.style.left = `${x + ancho + 10 > chart.chartArea.right ? x - ancho - 12 : x + 12}px`
        caja.style.top = `${chart.chartArea.top + 8}px`
        caja.style.opacity = "1"
    }

    mCreateChart(canvasId, {
        type: "line",
        data: {
            datasets: [
                ...conVelas.map((s) => ({
                    label: s.etiqueta,
                    data: s.velas.map((vela) => ({ x: mVelasX(vela, segundos), y: vela.cierre })),
                    borderColor: "transparent",
                    backgroundColor: "transparent",
                    borderWidth: 0,
                    pointRadius: 0,
                    pointHoverRadius: 0,
                    fill: false,
                    colorLeyenda: mVelasColorLeyenda(s, varias)
                })),
                ...(extra ? [{ ...extra.dataset, data: datosExtra }] : [])
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            animation: false,
            interaction: { mode: "nearest", axis: "x", intersect: false },
            plugins: {
                legend: {
                    labels: {
                        color: M_VELAS_COLOR_TEXTO,
                        font: { size: 12 },
                        padding: 14,
                        usePointStyle: true,
                        generateLabels(chart) {
                            const items = Chart.defaults.plugins.legend.labels.generateLabels(chart)
                            items.forEach((item) => {
                                const color = chart.data.datasets[item.datasetIndex]?.colorLeyenda
                                if (color) {
                                    Object.assign(item, {
                                        strokeStyle: color,
                                        fillStyle: color,
                                        pointStyle: "rect",
                                        lineWidth: 0
                                    })
                                }
                            })
                            return items
                        }
                    },
                    // Ocultar una serie desde la leyenda no quitaría sus velas, que las
                    // pinta un plugin aparte; la serie se elige con los botones de arriba.
                    onClick: () => {}
                },
                tooltip: { enabled: false, external: alTooltip }
            },
            scales: {
                x: {
                    type: "linear",
                    bounds: "data",
                    min: encuadre.min,
                    max: encuadre.max,
                    afterBuildTicks: mVelasMarcasEjeX,
                    ticks: {
                        color: "#8899bb",
                        maxTicksLimit: 8,
                        maxRotation: 0,
                        // Con el tramo que se ve ahora, que cambia al arrastrar o estirar.
                        callback(valor) {
                            return mVelasFormatearEje(valor, this.max - this.min)
                        }
                    },
                    grid: { color: "rgba(255,255,255,0.06)" }
                },
                y: {
                    // A la derecha, como en la ficha del activo: el botón LOG va en su esquina.
                    position: "right",
                    // Aire arriba y abajo para escribir el máximo y el mínimo.
                    grace: "8%",
                    afterDataLimits: mVelasAjustarEjeY(conVelas, segundos),
                    afterBuildTicks: mMarcasEjeY,
                    border: { display: false },
                    ticks: { color: M_VELAS_COLOR_TEXTO, callback: formatear },
                    grid: { color: "rgba(255,255,255,0.06)" }
                }
            }
        },
        // La cruceta la pone el crosshair global de app-core.js.
        plugins: [
            mVelasPluginVelas(conVelas, segundos),
            mVelasPluginExtremos(conVelas, segundos, formatear, formatearPct)
        ]
    })
}
