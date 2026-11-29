// Métricas: evolución histórica, comparativa con un índice y evolución por tipo de activo.
//
// Separado de js/analisis/metricas.js, que pasaba de 6.000 líneas. Es código
// de nivel superior que comparte el ámbito global con el resto de trozos
// (index.html los carga seguidos y en este orden); no ha cambiado.

// ── Evolución histórica del portfolio ──────────────────────────────────────

let _evolucionRange = getChartPref("evolucionRange", "1D")
let _evolucionMode = getChartPref("evolucionMode", "eur")
// Línea o velas, y lo que dura cada vela (ver metricas-velas.js).
let _evolucionGrafico = getChartPref("evolucionGrafico", "linea")
let _evolucionTemporalidad = getChartPref("evolucionTemporalidad", M_VELAS_TEMPORALIDAD_DEFECTO)
// Qué representan las velas: el valor o el rendimiento (valor − invertido), los dos en
// euros. Con el valor, cada aportación hace saltar la vela; con el rendimiento, no.
const M_VELAS_VALOR_TOTAL = "valor"
const M_VELAS_VALOR_RENDIMIENTO = "rendimiento"
let _evolucionVelasValor = getChartPref("evolucionVelasValor", M_VELAS_VALOR_TOTAL)
// Cada pintado se numera: si el usuario cambia de opción antes de que llegue la
// respuesta anterior, esa respuesta ya no pinta (pintaba velas con «Línea» marcado).
let _evolucionToken = 0

// La línea no pinta más puntos que estos. Un rango de 3 meses son ~23.000 snapshots y
// Chart.js tardaba más de 8 s en dibujarlos, cuando en el ancho del gráfico no caben
// más de unos pocos cientos de puntos distintos.
const M_EVOLUCION_MAX_PUNTOS_LINEA = 1000
// Las respuestas del historial se reutilizan durante un minuto: cambiar de línea a
// velas, de temporalidad o de tipo no cambia los datos, y pedirlos otra vez costaba
// 100-250 ms con rangos largos. El punto en vivo se añade aparte en cada pintado.
const M_HISTORIAL_TTL_MS = 60 * 1000
const _mHistorialCache = new Map()
// Formateadores de fecha por idioma y opciones. toLocaleString crea uno nuevo en cada
// llamada, y con mil etiquetas y mil fechas de tooltip eran ~170 ms por pintado.
const _mFormateadoresFecha = new Map()

/**
 * Formatea una fecha con el idioma de la interfaz, reutilizando el formateador.
 *
 * Da lo mismo que `fecha.toLocaleString(uiLocale(), opciones)`.
 *
 * @param {Date} fecha Fecha a formatear.
 * @param {Intl.DateTimeFormatOptions} opciones Opciones de Intl.DateTimeFormat.
 * @returns {string}
 */
function mFormatearFecha(fecha, opciones) {
    const clave = `${uiLocale()}|${JSON.stringify(opciones)}`
    let formateador = _mFormateadoresFecha.get(clave)
    if (!formateador) {
        formateador = new Intl.DateTimeFormat(uiLocale(), opciones)
        _mFormateadoresFecha.set(clave, formateador)
    }
    return formateador.format(fecha)
}

/**
 * Pide un historial al servidor, o reutiliza la respuesta (o la petición en curso)
 * de la misma URL si es de hace menos de M_HISTORIAL_TTL_MS.
 *
 * @param {string} url URL del historial.
 * @returns {Promise<object>} Cuerpo JSON de la respuesta.
 * @throws {Error} Si la petición falla; el fallo no se guarda, así que se reintenta.
 */
function mPedirHistorial(url) {
    const guardada = _mHistorialCache.get(url)
    if (guardada && Date.now() - guardada.ts < M_HISTORIAL_TTL_MS) return guardada.promesa
    const promesa = fetch(url).then((respuesta) => respuesta.json())
    _mHistorialCache.set(url, { ts: Date.now(), promesa })
    promesa.catch(() => _mHistorialCache.delete(url))
    return promesa
}

/**
 * Reduce una serie larga de puntos a unos `maximo` para pintarla como línea.
 *
 * Se parte en tramos seguidos del mismo número de puntos. Con `valorDe` se guardan el
 * menor y el mayor de cada tramo, en su orden, para que los picos no desaparezcan;
 * sin él (varias series a la vez), el último. El primero y el último de la serie se
 * conservan siempre: el último es el punto en vivo que cuadra con las tarjetas.
 *
 * @param {object[]} puntos Puntos en orden de fecha.
 * @param {number} maximo Número de puntos aproximado que se quiere.
 * @param {((punto: object) => number)|null} [valorDe] Valor con el que buscar extremos.
 * @returns {object[]} Los mismos objetos, sin copiar; `puntos` si ya cabe.
 *
 * @example
 * mReducirPuntos(snapshots, 1000, (p) => p.v)
 */
function mReducirPuntos(puntos, maximo, valorDe = null) {
    if (puntos.length <= maximo) return puntos
    const porTramo = Math.ceil(puntos.length / (valorDe ? maximo / 2 : maximo))
    const reducidos = [puntos[0]]
    const anadir = (punto) => {
        if (reducidos[reducidos.length - 1] !== punto) reducidos.push(punto)
    }
    for (let inicio = 0; inicio < puntos.length; inicio += porTramo) {
        const fin = Math.min(inicio + porTramo, puntos.length)
        if (!valorDe) {
            anadir(puntos[fin - 1])
            continue
        }
        let menor = inicio
        let mayor = inicio
        for (let indice = inicio + 1; indice < fin; indice += 1) {
            const valor = valorDe(puntos[indice])
            if (valor < valorDe(puntos[menor])) menor = indice
            if (valor > valorDe(puntos[mayor])) mayor = indice
        }
        anadir(puntos[Math.min(menor, mayor)])
        anadir(puntos[Math.max(menor, mayor)])
    }
    anadir(puntos[puntos.length - 1])
    return reducidos
}

async function mRenderEvolucion(range, mode) {
    mode = mode || _evolucionMode
    const empty = document.getElementById("mEvolucionEmpty")
    const wrap = document.getElementById("mEvolucionChartWrap")
    const token = ++_evolucionToken

    let data
    try {
        // Con velas se pide todo el histórico: no se elige rango, se arrastra.
        const rangoPedido = _evolucionGrafico === "velas" && mode !== "vs" ? M_VELAS_RANGO : range
        data = await mPedirHistorial(`/api/portfolio/history?range=${rangoPedido}`)
    } catch (_) {
        return
    }
    if (token !== _evolucionToken) return

    let points = Array.isArray(data.data) ? data.data : []

    // Append live current values as the final point so the chart always ends
    // matching the KPI cards (snapshots are saved periodically and may be stale).
    if (_metricasPayload) {
        const { summaries } = _metricasPayload
        const liveValue = summaries.reduce((s, a) => s + a.netoActualEur, 0)
        const liveInvested = summaries.reduce((s, a) => s + a.invertidoEur, 0)
        const nowTs = Math.floor(Date.now() / 1000)
        const lastTs = points.length ? points[points.length - 1].ts : 0
        // Replace last point if it's within 2 minutes, otherwise append
        if (points.length && nowTs - lastTs < 120) {
            points = [...points.slice(0, -1), { ts: nowTs, v: liveValue, i: liveInvested }]
        } else {
            points = [...points, { ts: nowTs, v: liveValue, i: liveInvested }]
        }
    }

    if (points.length < 2) {
        mSetEvolucionEmpty(null)
        mSetEvolucionNota(null)
        if (empty) empty.classList.remove("hidden")
        if (wrap) wrap.classList.add("hidden")
        mDestroyChart("mChartEvolucion")
        const oldTip = document.getElementById("mEvolucionTooltip")
        if (oldTip) oldTip.remove()
        return
    }

    // El modo comparativo tiene poco que ver con los otros dos: no dibuja
    // euros ni el invertido, sino dos series de variación porcentual. Se va por su rama
    // antes de montar todo el andamiaje del gráfico de valor.
    if (mode === "vs") {
        await mDrawEvolucionVsIndice(points)
        return
    }

    mSetEvolucionNota(null)
    if (empty) empty.classList.add("hidden")
    if (wrap) wrap.classList.remove("hidden")

    // Eliminar tooltip anterior si existía
    const oldTip = document.getElementById("mEvolucionTooltip")
    if (oldTip) oldTip.remove()

    if (_evolucionGrafico === "velas") {
        if (mDrawEvolucionVelas(points)) return
        mSetEvolucionNota(M_VELAS_NOTA_SIN_VELAS)
    }

    points = mReducirPuntos(points, M_EVOLUCION_MAX_PUNTOS_LINEA, (p) => p.v)
    const values = points.map((p) => p.v)
    const invested = points.map((p) => p.i)
    const span = points.length > 1 ? points[points.length - 1].ts - points[0].ts : 0
    const isPct = mode === "pct"

    const dispValues = isPct
        ? values.map((v, idx) => {
              const inv = invested[idx] || 1
              return +(((v - inv) / inv) * 100).toFixed(2)
          })
        : values
    const dispInvested = isPct ? values.map(() => 0) : invested

    // Round interval for axis labels so ticks land on clean boundaries
    let roundSec
    if (span <= 86400)
        roundSec = 300 // ≤1D  → cada 5 min
    else if (span <= 31 * 86400)
        roundSec = 21600 // ≤1M  → cada 6h
    else if (span <= 365 * 86400)
        roundSec = 86400 // ≤1A  → cada día
    else roundSec = 7 * 86400 // >1A  → cada semana

    const labels = points.map((p) => {
        const snap = Math.round(p.ts / roundSec) * roundSec
        const d = new Date(snap * 1000)
        if (roundSec >= 86400)
            return mFormatearFecha(d, {
                day: "2-digit",
                month: "2-digit",
                ...(roundSec >= 7 * 86400 ? { year: "2-digit" } : {})
            })
        return (
            mFormatearFecha(d, { day: "2-digit", month: "2-digit" }) +
            " " +
            mFormatearFecha(d, { hour: "2-digit", minute: "2-digit" })
        )
    })

    // Color dinámico por punto: verde si valor >= invertido, rojo si no
    function segmentColor(ctx) {
        const i = ctx.p1DataIndex
        return values[i] >= invested[i] ? "#2ecc71" : "#e74c3c"
    }

    function segmentColorPct(ctx) {
        const i = ctx.p1DataIndex
        return dispValues[i] >= dispInvested[i] ? "#2ecc71" : "#e74c3c"
    }

    const tooltipDates = points.map((p) => {
        const d = new Date(p.ts * 1000)
        return mFormatearFecha(d, {
            weekday: "short",
            day: "2-digit",
            month: "short",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit"
        })
    })

    // Plugin crosshair: línea vertical + horizontal siguiendo el cursor
    let _evolucionMouseY = null
    const crosshairPlugin = {
        id: "evolucionCrosshair",
        afterInit(chart) {
            // Los listeners se quitan al destruir el gráfico: el canvas se reutiliza al
            // repintar y los del gráfico anterior seguían llamando a draw() con
            // chart.canvas ya a null (TypeError en cada movimiento del ratón).
            const alMover = (e) => {
                const rect = chart.canvas.getBoundingClientRect()
                _evolucionMouseY = e.clientY - rect.top
                chart.draw()
            }
            const alSalir = () => {
                _evolucionMouseY = null
                chart.draw()
            }
            chart.canvas.addEventListener("mousemove", alMover)
            chart.canvas.addEventListener("mouseleave", alSalir)
            chart.$quitarCruceta = () => {
                chart.canvas.removeEventListener("mousemove", alMover)
                chart.canvas.removeEventListener("mouseleave", alSalir)
            }
        },
        beforeDestroy(chart) {
            chart.$quitarCruceta?.()
        },
        afterDraw(chart) {
            const { ctx, chartArea, tooltip } = chart
            if (!tooltip || !tooltip._active || !tooltip._active.length) return
            const x = tooltip._active[0].element.x
            ctx.save()
            ctx.lineWidth = 1
            ctx.strokeStyle = "rgba(200,210,255,0.25)"
            ctx.setLineDash([4, 4])
            // Línea vertical
            ctx.beginPath()
            ctx.moveTo(x, chartArea.top)
            ctx.lineTo(x, chartArea.bottom)
            ctx.stroke()
            // Línea horizontal siguiendo el cursor real
            if (
                _evolucionMouseY !== null &&
                _evolucionMouseY >= chartArea.top &&
                _evolucionMouseY <= chartArea.bottom
            ) {
                ctx.beginPath()
                ctx.moveTo(chartArea.left, _evolucionMouseY)
                ctx.lineTo(chartArea.right, _evolucionMouseY)
                ctx.stroke()
            }
            ctx.restore()
        }
    }

    // Tooltip HTML externo para mayor control visual
    function evolucionTooltipHandler(context) {
        const { chart, tooltip } = context
        let el = document.getElementById("mEvolucionTooltip")
        if (!el) {
            el = document.createElement("div")
            el.id = "mEvolucionTooltip"
            el.style.cssText = [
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
            chart.canvas.parentElement.appendChild(el)
        }

        if (tooltip.opacity === 0) {
            el.style.opacity = "0"
            return
        }

        if (!tooltip.dataPoints || !tooltip.dataPoints.length) return
        const dp = tooltip.dataPoints[0]
        const idx = dp.dataIndex
        const val = values[idx]
        const inv = invested[idx]
        const rend = val - inv
        const pct = inv > 0 ? ((rend / inv) * 100).toFixed(2) : "0.00"
        const sign = rend >= 0 ? "+" : ""
        const rendColor = rend >= 0 ? "#2ecc71" : "#e74c3c"
        const dotColor = val >= inv ? "#2ecc71" : "#e74c3c"

        if (isPct) {
            const vPct = dispValues[idx]
            const vSign = vPct >= 0 ? "+" : ""
            el.innerHTML = `
                <div style="color:#8899bb;font-size:11px;margin-bottom:6px;font-weight:500">${tooltipDates[idx] || ""}</div>
                <div style="display:flex;align-items:center;gap:7px;margin-bottom:3px">
                    <span style="width:9px;height:9px;border-radius:50%;background:${dotColor};flex-shrink:0;display:inline-block"></span>
                    <span style="color:#a0b0cc">Valor total</span>
                    <span style="margin-left:auto;font-weight:600;color:${dotColor}">${vSign}${vPct.toFixed(2).replace(".", ",")}%</span>
                </div>
                <div style="border-top:1px solid rgba(100,130,200,0.2);margin-top:6px;padding-top:5px;display:flex;align-items:center;gap:6px">
                    <span style="color:#a0b0cc">Rendimiento</span>
                    <span style="margin-left:auto;font-weight:700;color:${rendColor}">${sign}${formatEuro(rend)} (${sign}${pct.replace(".", ",")}%)</span>
                </div>`
        } else {
            el.innerHTML = `
                <div style="color:#8899bb;font-size:11px;margin-bottom:6px;font-weight:500">${tooltipDates[idx] || ""}</div>
                <div style="display:flex;align-items:center;gap:7px;margin-bottom:3px">
                    <span style="width:9px;height:9px;border-radius:50%;background:${dotColor};flex-shrink:0;display:inline-block"></span>
                    <span style="color:#a0b0cc">Valor total</span>
                    <span style="margin-left:auto;font-weight:600;color:#e8eeff">${formatEuro(val)}</span>
                </div>
                <div style="display:flex;align-items:center;gap:7px;margin-bottom:3px">
                    <span style="width:9px;height:2px;background:rgba(100,130,200,0.7);flex-shrink:0;display:inline-block"></span>
                    <span style="color:#a0b0cc">Invertido</span>
                    <span style="margin-left:auto;font-weight:600;color:#e8eeff">${formatEuro(inv)}</span>
                </div>
                <div style="border-top:1px solid rgba(100,130,200,0.2);margin-top:6px;padding-top:5px;display:flex;align-items:center;gap:6px">
                    <span style="color:#a0b0cc">Rendimiento</span>
                    <span style="margin-left:auto;font-weight:700;color:${rendColor}">${sign}${formatEuro(rend)} (${sign}${pct.replace(".", ",")}%)</span>
                </div>`
        }

        // Posición relativa al área del gráfico, no al canvas: así el
        // tooltip no se sale por el borde cuando hay ejes anchos.
        const xPos = tooltip.caretX
        const elW = 200
        const left = xPos + elW + 10 > chart.chartArea.right ? xPos - elW - 12 : xPos + 12
        el.style.left = left + "px"
        el.style.top = chart.chartArea.top + 8 + "px"
        el.style.opacity = "1"
    }

    const activeSegColor = isPct ? segmentColorPct : segmentColor

    // Máximo (ATH de lo que se ve) y mínimo, con el dinero y el %: en € el valor
    // total, en % lo ganado o perdido en euros.
    const extremosLinea = mPluginExtremosLinea([
        {
            valores: dispValues,
            color: M_VELAS_COLOR_TEXTO,
            texto: (indice) =>
                mTextoExtremoLinea(
                    isPct ? values[indice] - invested[indice] : values[indice],
                    mRendimientoPct(values[indice], invested[indice])
                )
        }
    ])

    mCreateChart("mChartEvolucion", {
        type: "line",
        data: {
            labels,
            datasets: [
                {
                    label: "Valor total",
                    data: dispValues,
                    borderColor: activeSegColor,
                    segment: { borderColor: activeSegColor },
                    backgroundColor: "transparent",
                    borderWidth: 2,
                    pointRadius: points.length <= 60 ? 3 : 0,
                    pointHoverRadius: 0,
                    fill: {
                        // En % la referencia es siempre el 0 del eje, así que se
                        // rellena contra el origen y no hace falta la serie plana.
                        target: isPct ? "origin" : 1,
                        above: "rgba(46,204,113,0.12)",
                        below: "rgba(231,76,60,0.12)"
                    },
                    tension: 0.3
                },
                // La línea de invertido solo aporta en €: en % sería una recta en 0.
                ...(isPct
                    ? []
                    : [
                          {
                              label: "Invertido",
                              data: dispInvested,
                              borderColor: "rgba(100,130,200,0.7)",
                              backgroundColor: "transparent",
                              borderWidth: 1.5,
                              borderDash: [5, 4],
                              pointRadius: 0,
                              pointHoverRadius: 0,
                              pointStyle: "line",
                              fill: false,
                              tension: 0.3
                          }
                      ])
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            animation: { duration: 300 },
            interaction: { mode: "index", intersect: false },
            plugins: {
                legend: {
                    labels: {
                        color: "#ccd6f6",
                        font: { size: 12 },
                        padding: 14,
                        usePointStyle: true,
                        generateLabels(chart) {
                            const items = Chart.defaults.plugins.legend.labels.generateLabels(chart)
                            if (items[0]) {
                                const lastColor =
                                    values[values.length - 1] >= invested[values.length - 1] ? "#2ecc71" : "#e74c3c"
                                items[0].strokeStyle = lastColor
                                items[0].fillStyle = lastColor
                                items[0].pointStyle = "line"
                                items[0].lineWidth = 2
                            }
                            return items
                        }
                    }
                },
                tooltip: {
                    enabled: false,
                    external: evolucionTooltipHandler
                }
            },
            scales: {
                x: {
                    ticks: { color: "#8899bb", maxTicksLimit: 8, maxRotation: 0 },
                    grid: { color: "rgba(255,255,255,0.06)" }
                },
                y: {
                    // A la derecha, como en la ficha del activo: el botón LOG va en su esquina.
                    position: "right",
                    // Aire arriba y abajo para escribir el máximo y el mínimo.
                    grace: "8%",
                    // Las mismas marcas que las velas y la ficha del activo, también con LOG.
                    afterBuildTicks: mMarcasEjeY,
                    ticks: {
                        color: "#ccd6f6",
                        callback: isPct
                            ? (v) => (v >= 0 ? "+" : "") + v.toFixed(1).replace(".", ",") + "%"
                            : (v) => formatEuro(v)
                    },
                    grid: { color: "rgba(255,255,255,0.06)" }
                }
            }
        },
        plugins: [crosshairPlugin, extremosLinea]
    })
}

// ── velas del portfolio ────────────────────────────────────────────────────

// Cuando ninguna temporalidad da velas legibles con el rango elegido se pinta la línea.
const M_VELAS_NOTA_SIN_VELAS = "Todavía no hay suficientes datos para formar velas; se muestra la línea."
// Rango que se pide con velas: todo el histórico. Las velas se encuadran en las
// últimas que caben y lo anterior se ve arrastrando, así que el rango no hace falta
// y sus botones se ocultan (como en la ficha del activo).
const M_VELAS_RANGO = "ALL"

/**
 * Formato de un porcentaje de rendimiento con signo, como el eje del modo %.
 *
 * @param {number} valor Porcentaje.
 * @returns {string}
 */
function mFormatearPctVela(valor) {
    return (valor >= 0 ? "+" : "") + valor.toFixed(2).replace(".", ",") + "%"
}

/**
 * Rendimiento en % de un valor frente a un coste, o null si no hay coste.
 *
 * @param {number} valor Valor en euros.
 * @param {number} coste Lo invertido en euros.
 * @returns {number|null}
 */
function mRendimientoPct(valor, coste) {
    return coste > 0 ? ((valor - coste) / coste) * 100 : null
}

/**
 * Etiqueta del máximo o el mínimo de una línea: el dinero y, si se puede calcular,
 * el porcentaje entre paréntesis, como en las velas.
 *
 * @param {number} dinero Euros que se escriben.
 * @param {number|null} pct Rendimiento en %, o null si no hay coste.
 * @returns {string}
 *
 * @example
 * mTextoExtremoLinea(235.56, 10.28) // "235,56 € (+10,28%)"
 */
function mTextoExtremoLinea(dinero, pct) {
    const texto = formatEuro(dinero)
    return Number.isFinite(pct) ? `${texto} (${mFormatearPctVela(pct)})` : texto
}

/**
 * Porcentaje de rendimiento de un extremo de vela, sea la vela de valor o de rendimiento.
 *
 * @param {number} valor Valor del extremo en euros: el valor total, o lo ganado si
 *     `esRendimiento`.
 * @param {number} coste Lo invertido al cierre de la vela.
 * @param {boolean} esRendimiento Si `valor` ya es lo ganado (valor − invertido).
 * @returns {number|null}
 */
function mPctVela(valor, coste, esRendimiento) {
    return mRendimientoPct(esRendimiento ? valor + coste : valor, coste)
}

/**
 * Dibuja la evolución del portfolio en velas de la temporalidad elegida.
 *
 * Las velas van siempre en euros, como en la ficha del activo. Pueden ser del valor
 * total, con la línea del invertido al cierre de cada vela, o del rendimiento (valor
 * menos invertido), donde una aportación no hace saltar la vela. El % se lee en las
 * etiquetas del máximo y el mínimo, frente a lo invertido al cierre de esa vela.
 *
 * @param {object[]} points Snapshots `{ts, v, i}`, con el punto en vivo.
 * @returns {boolean} false si ninguna temporalidad da velas legibles (no se pinta nada).
 */
function mDrawEvolucionVelas(points) {
    const conRendimiento = _evolucionVelasValor === M_VELAS_VALOR_RENDIMIENTO
    const valorDe = conRendimiento ? (p) => p.v - p.i : (p) => p.v
    const posibles = mVelasTemporalidadesPosibles(points, valorDe)
    const temporalidad = mVelasTemporalidadEfectiva(_evolucionTemporalidad, posibles)
    mVelasPintarTemporalidades(document.getElementById("mEvolucionTemporalidadGroup"), temporalidad, posibles)
    if (!temporalidad) return false

    const segundos = mVelasSegundos(temporalidad)
    const velas = mAgruparVelas(points, segundos, valorDe)
    // Con rendimiento, lo invertido ya está restado: su línea sería un cero plano.
    const invertido = conRendimiento
        ? null
        : {
              valorDe: (vela) => vela.ultimo.i,
              dataset: {
                  label: "Invertido",
                  borderColor: "rgba(100,130,200,0.7)",
                  backgroundColor: "transparent",
                  borderWidth: 1.5,
                  borderDash: [5, 4],
                  pointRadius: 0,
                  pointHoverRadius: 0,
                  pointStyle: "line",
                  fill: false,
                  tension: 0.3
              }
          }

    mDibujarVelas({
        canvasId: "mChartEvolucion",
        tooltipId: "mEvolucionTooltip",
        series: [
            {
                etiqueta: conRendimiento ? "Rendimiento" : "Valor total",
                color: null,
                velas,
                porcentajeDe: (vela, valor) => mPctVela(valor, vela.ultimo.i, conRendimiento)
            }
        ],
        segundos,
        formatear: (v) => formatEuro(v),
        formatearPct: mFormatearPctVela,
        detalle: mDetalleVelaEvolucion,
        extra: invertido
    })
    return true
}

/**
 * Invertido y rendimiento al cierre de una vela, para el tooltip.
 *
 * @param {{ultimo: {v: number, i: number}}} vela Vela de mAgruparVelas.
 * @returns {string} HTML.
 */
function mDetalleVelaEvolucion(vela) {
    const { v: valor, i: invertido } = vela.ultimo
    const rendimiento = valor - invertido
    const signo = rendimiento >= 0 ? "+" : ""
    const color = rendimiento >= 0 ? "#2ecc71" : "#e74c3c"
    const pct = invertido > 0 ? ((rendimiento / invertido) * 100).toFixed(2).replace(".", ",") : "0,00"
    return `<div style="border-top:1px solid rgba(100,130,200,0.2);margin-top:6px;padding-top:5px">
        ${mVelasFilaTooltip("Valor al cierre", formatEuro(valor))}
        ${mVelasFilaTooltip("Invertido", formatEuro(invertido))}
        ${mVelasFilaTooltip("Rendimiento", `${signo}${formatEuro(rendimiento)} (${signo}${pct}%)`, color)}
    </div>`
}

// El selector de línea o velas no aplica a «vs índice», que compara dos % diarios.
// Con velas se ve la temporalidad y no el rango; con línea, al revés.
function mSyncEvolucionGrafico() {
    const esVs = _evolucionMode === "vs"
    const conVelas = !esVs && _evolucionGrafico === "velas"
    const grupo = document.getElementById("mEvolucionGraficoGroup")
    grupo?.classList.toggle("hidden", esVs)
    mVelasMarcarActivo(grupo, "grafico", _evolucionGrafico)
    document.getElementById("mEvolucionVelasBarra")?.classList.toggle("hidden", !conVelas)
    document.getElementById("mEvolucionRangeGroup")?.classList.toggle("hidden", conVelas)
    // Las velas van siempre en euros (el % sale en el máximo y el mínimo): € / % / vs
    // índice solo con línea. «vs índice» suelto en velas confundía; se elige desde Línea.
    document.getElementById("mEvolucionModeGroup")?.classList.toggle("hidden", conVelas)
}

function mInitEvolucionGrafico() {
    const repintar = () => {
        document.getElementById("mEvolucionTooltip")?.remove()
        mRenderEvolucion(_evolucionRange, _evolucionMode)
    }
    mVelasEnlazarGrupo(document.getElementById("mEvolucionGraficoGroup"), "grafico", (valor) => {
        _evolucionGrafico = valor
        setChartPref("evolucionGrafico", valor)
        mSyncEvolucionGrafico()
        repintar()
    })
    mVelasEnlazarGrupo(document.getElementById("mEvolucionTemporalidadGroup"), "temporalidad", (valor) => {
        _evolucionTemporalidad = valor
        setChartPref("evolucionTemporalidad", valor)
        repintar()
    })
    const grupoValor = document.getElementById("mEvolucionVelasValorGroup")
    mVelasMarcarActivo(grupoValor, "valor", _evolucionVelasValor)
    mVelasEnlazarGrupo(grupoValor, "valor", (valor) => {
        _evolucionVelasValor = valor
        setChartPref("evolucionVelasValor", valor)
        repintar()
    })
    mSyncEvolucionGrafico()
}

// ── comparativa contra un índice ───────────────────────────────────────────

// La cartera se compara con el índice usando su serie TWR en variación %, no su
// valor en euros: si se compara el valor, una aportación de 5.000 € parece un
// +40 % que el índice "no ha conseguido", y la comparación deja de significar
// nada. La TWR quita precisamente eso.

let _benchmarkIndice = getChartPref("evolucionBenchmark", "sp500")

// El cartel de "sin datos" es compartido con los otros dos modos, así que el
// modo comparativo lo cambia y luego lo devuelve a su sitio.
const M_EVOLUCION_EMPTY_DEFECTO =
    "Aún no hay datos históricos. El portfolio se registra automáticamente en cada actualización de precios."

function mSetEvolucionEmpty(texto) {
    const span = document.getElementById("mEvolucionEmpty")?.querySelector("span")
    if (span) span.textContent = texto || M_EVOLUCION_EMPTY_DEFECTO
}

function mDiaIso(ts) {
    const d = new Date(ts * 1000)
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
}

// Un valor por día (el último), que es la granularidad a la que se compara.
function mPorDia(puntos, campo) {
    const mapa = new Map()
    puntos.forEach((p) => mapa.set(mDiaIso(p.ts), p[campo]))
    return mapa
}

// Variación porcentual acumulada desde el día de arranque común, que llega ya
// recortado en `dias`: la serie vale directamente el % (0 el primer día), sin
// pasar por base 100. Si una serie no cotiza ese día concreto (festivo del
// índice) se toma el primero que sí tenga dato: mover la base un día no
// descuadra la comparación, pero dejar la serie entera a null la haría
// desaparecer.
function mVariacionPct(mapa, dias) {
    let base = null
    return dias.map((dia) => {
        const valor = mapa.get(dia)
        if (valor === undefined) return null
        if (base === null) base = valor
        return base > 0 ? +((valor / base - 1) * 100).toFixed(2) : null
    })
}

// El índice no cotiza fines de semana ni festivos, pero la cartera sí tiene
// snapshot: sin arrastrar el último cierre la línea del índice queda con
// huecos y el tooltip de esos días sale vacío.
// `previos` son los cierres anteriores al primer día del rango: si la cartera
// arranca en sábado hay que partir del cierre del viernes, o el índice se
// quedaría sin base y empezaría un par de días más tarde que la cartera.
function mArrastrarCierres(mapa, dias, previos = []) {
    const lleno = new Map()
    let ultimo = previos.length ? mapa.get(previos[previos.length - 1]) : undefined
    dias.forEach((dia) => {
        const valor = mapa.get(dia)
        if (valor !== undefined) ultimo = valor
        if (ultimo !== undefined) lleno.set(dia, ultimo)
    })
    return lleno
}

function mSetEvolucionNota(texto) {
    const el = document.getElementById("mEvolucionNota")
    if (!el) return
    el.textContent = texto || ""
    el.classList.toggle("hidden", !texto)
}

// Los días de estas series son "YYYY-MM-DD", no epoch: se pasa a segundos para
// que los formatee el mFechaCorta de siempre.
function mDiaLegible(dia) {
    const [a, m, j] = dia.split("-").map(Number)
    return mFechaCorta(new Date(a, m - 1, j).getTime() / 1000)
}

async function mDrawEvolucionVsIndice(points) {
    const empty = document.getElementById("mEvolucionEmpty")
    const wrap = document.getElementById("mEvolucionChartWrap")
    // Este modo usa el tooltip normal de Chart.js; el HTML que monta el modo
    // en euros se quedaría flotando encima.
    document.getElementById("mEvolucionTooltip")?.remove()
    const desde = points[0].ts
    const hasta = points[points.length - 1].ts

    const fallar = (motivo) => {
        mSetEvolucionEmpty(motivo)
        mSetEvolucionNota(null)
        if (empty) empty.classList.remove("hidden")
        if (wrap) wrap.classList.add("hidden")
        mDestroyChart("mChartEvolucion")
    }

    // La serie TWR la calcula el servidor sobre todo el histórico; aquí se
    // recorta al rango que se está mirando.
    const indiceCartera = (_metricasPayload?.rentabilidad?.indice || []).filter((p) => p.ts >= desde && p.ts <= hasta)

    let bench = null
    // Se piden unos días de más por delante para tener siempre un cierre
    // anterior con el que arrancar aunque el rango empiece en fin de semana o
    // en festivo; los sobrantes se recortan al alinear las series.
    const desdeBench = desde - 7 * 86400
    try {
        const resp = await fetch(
            `/api/market/benchmark?indice=${encodeURIComponent(_benchmarkIndice)}&from=${desdeBench}&to=${hasta}`
        )
        const data = await resp.json()
        if (data.ok && Array.isArray(data.data) && data.data.length) bench = data
    } catch (_) {
        /* sin índice se dibuja solo la cartera */
    }

    const carteraPorDia = mPorDia(indiceCartera, "idx")
    if (carteraPorDia.size < 2) {
        // Con un solo día de histórico diario no hay nada que encadenar: una
        // cartera recién estrenada cae aquí.
        fallar("Hacen falta al menos dos días de histórico para comparar contra un índice.")
        return
    }

    // Las dos series tienen que arrancar el mismo día o la comparación miente:
    // si el índice empieza más tarde, su origen cae en una fecha distinta y
    // se le regala (o se le quita) todo el tramo intermedio.
    const diasCartera = [...carteraPorDia.keys()].sort()
    let dias = diasCartera
    let benchPorDia = new Map()
    const nombreBench = bench?.nombre || "Índice"

    if (bench) {
        const crudo = mPorDia(bench.data, "close")
        const diasBench = [...crudo.keys()].sort()
        const arranque = diasBench[0] > diasCartera[0] ? diasBench[0] : diasCartera[0]
        dias = diasCartera.filter((d) => d >= arranque)
        benchPorDia = mArrastrarCierres(
            crudo,
            dias,
            diasBench.filter((d) => d < dias[0])
        )
    }

    if (dias.length < 2) {
        fallar(`No hay días solapados suficientes entre la cartera y ${nombreBench} en este rango.`)
        return
    }

    if (empty) empty.classList.add("hidden")
    if (wrap) wrap.classList.remove("hidden")

    const serieCartera = mVariacionPct(carteraPorDia, dias)
    const serieBench = bench ? mVariacionPct(benchPorDia, dias) : []
    const multiAnio = dias[0].slice(0, 4) !== dias[dias.length - 1].slice(0, 4)
    const labels = dias.map((d) => {
        const [a, m, j] = d.split("-")
        if (dias.length > 400) return `${m}/${a.slice(2)}`
        return multiAnio ? `${j}/${m}/${a.slice(2)}` : `${j}/${m}`
    })

    const ultimo = [...serieCartera].reverse().find((v) => v !== null) ?? 0
    const colorCartera = ultimo >= 0 ? "#2ecc71" : "#e74c3c"

    if (!bench) {
        mSetEvolucionNota("No se ha podido cargar el índice de comparación; se muestra solo la cartera.")
    } else {
        const ultimoBench = [...serieBench].reverse().find((v) => v !== null) ?? 0
        // Diferencia porcentual, no en puntos: lo que se responde es "cuánto
        // más (o menos) ha rendido la cartera que el índice", que es comparar
        // los dos multiplicadores, no restar los dos porcentajes.
        const dif = ((1 + ultimo / 100) / (1 + ultimoBench / 100) - 1) * 100
        const signo = dif >= 0 ? "+" : "−"
        mSetEvolucionNota(
            `Variación desde el ${mDiaLegible(dias[0])}. La cartera va ${signo}${Math.abs(dif).toFixed(2).replace(".", ",")} % ` +
                `respecto a ${nombreBench}. Se compara la TWR de la cartera, que ignora aportaciones y retiradas.`
        )
    }

    mCreateChart("mChartEvolucion", {
        type: "line",
        data: {
            labels,
            datasets: [
                {
                    label: "Cartera (TWR)",
                    data: serieCartera,
                    borderColor: colorCartera,
                    backgroundColor: "transparent",
                    borderWidth: 2,
                    // Con pocos días la línea se ve mejor con los puntos
                    // marcados; en un año serían un churro.
                    pointRadius: dias.length <= 20 ? 2.5 : 0,
                    pointHoverRadius: 4,
                    spanGaps: true,
                    tension: 0.25
                },
                ...(bench
                    ? [
                          {
                              label: nombreBench,
                              data: serieBench,
                              borderColor: "#8ea2c6",
                              backgroundColor: "transparent",
                              borderWidth: 1.5,
                              borderDash: [5, 4],
                              pointRadius: dias.length <= 20 ? 2.5 : 0,
                              pointHoverRadius: 4,
                              spanGaps: true,
                              tension: 0.25
                          }
                      ]
                    : [])
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            animation: { duration: 300 },
            interaction: { mode: "index", intersect: false },
            plugins: {
                legend: { labels: { color: "#ccd6f6", font: { size: 12 }, padding: 14, usePointStyle: true } },
                tooltip: {
                    callbacks: {
                        // La serie ya viene en %, que es la pregunta real:
                        // quién va por delante y cuánto.
                        label: (c) => {
                            if (c.raw === null) return null
                            return ` ${c.dataset.label}: ${(c.raw >= 0 ? "+" : "") + c.raw.toFixed(2).replace(".", ",")} %`
                        }
                    }
                }
            },
            scales: {
                x: {
                    ...mAxisX(),
                    ticks: { color: "#8899bb", maxTicksLimit: 12, autoSkip: true }
                },
                y: {
                    ticks: {
                        color: "#ccd6f6",
                        maxTicksLimit: 8,
                        // Con rangos estrechos (unos décimos de punto) redondear
                        // a entero repite "+0%" en todas las marcas: los
                        // decimales salen del salto real entre marcas.
                        callback: (v, i, marcas) => {
                            const salto = marcas.length > 1 ? Math.abs(marcas[1].value - marcas[0].value) : 1
                            const dec = salto >= 1 ? 0 : salto >= 0.1 ? 1 : 2
                            return (v >= 0 ? "+" : "") + v.toFixed(dec).replace(".", ",") + "%"
                        }
                    },
                    grid: { color: "rgba(255,255,255,0.06)" }
                }
            }
        }
    })
}

async function mInitBenchmarkSelect() {
    const sel = document.getElementById("mBenchmarkSelect")
    if (!sel || sel.dataset.listo) return
    sel.dataset.listo = "1"

    let indices = []
    try {
        const data = await fetch("/api/market/benchmarks").then((r) => r.json())
        indices = data.ok ? data.indices : []
    } catch (_) {
        /* sin catálogo, el desplegable se queda vacío y oculto */
    }

    if (!indices.length) return
    sel.innerHTML = indices
        .map((i) => `<option value="${escapeMetricasHtml(i.clave)}">${escapeMetricasHtml(i.nombre)}</option>`)
        .join("")
    if (indices.some((i) => i.clave === _benchmarkIndice)) sel.value = _benchmarkIndice
    else _benchmarkIndice = sel.value

    sel.addEventListener("change", () => {
        _benchmarkIndice = sel.value
        setChartPref("evolucionBenchmark", _benchmarkIndice)
        mRenderEvolucion(_evolucionRange, _evolucionMode)
    })
}

// Basta con marcar el <select>: el envoltorio .csWrapper que le monta encima
// el select personalizado se oculta solo (regla :has en base.css), y así da
// igual si el widget ya se había construido o no cuando se llama a esto.
async function mSyncBenchmarkSelect() {
    const sel = document.getElementById("mBenchmarkSelect")
    if (!sel) return
    if (_evolucionMode !== "vs") {
        sel.classList.add("hidden")
        return
    }
    await mInitBenchmarkSelect()
    sel.classList.toggle("hidden", sel.options.length === 0)
}

// Un solo día no da dos cierres que encadenar, así que el modo comparativo no
// tiene nada que dibujar en 1D: se bloquea el botón y se cae a 1S.
const M_VS_RANGOS_BLOQUEADOS = new Set(["1D"])
const M_VS_RANGO_DEFECTO = "1W"

function mSyncRangosVs() {
    const esVs = _evolucionMode === "vs"
    let cambiado = false
    if (esVs && M_VS_RANGOS_BLOQUEADOS.has(_evolucionRange)) {
        _evolucionRange = M_VS_RANGO_DEFECTO
        setChartPref("evolucionRange", _evolucionRange)
        cambiado = true
    }
    document.querySelectorAll(".mEvolucionRangeBtn").forEach((b) => {
        b.disabled = esVs && M_VS_RANGOS_BLOQUEADOS.has(b.dataset.range)
        b.title = b.disabled ? "Necesita al menos dos días de cierres" : ""
        if (cambiado) b.classList.toggle("active", b.dataset.range === _evolucionRange)
    })
}

function mInitEvolucion() {
    const rangeBtns = document.querySelectorAll(".mEvolucionRangeBtn")
    const modeBtns = document.querySelectorAll(".mEvolucionModeBtn")

    rangeBtns.forEach((btn) => {
        btn.classList.toggle("active", btn.dataset.range === _evolucionRange)
        btn.addEventListener("click", () => {
            rangeBtns.forEach((b) => b.classList.remove("active"))
            btn.classList.add("active")
            _evolucionRange = btn.dataset.range
            setChartPref("evolucionRange", _evolucionRange)
            const oldTip = document.getElementById("mEvolucionTooltip")
            if (oldTip) oldTip.remove()
            mRenderEvolucion(_evolucionRange, _evolucionMode)
        })
    })

    modeBtns.forEach((btn) => {
        btn.classList.toggle("active", btn.dataset.mode === _evolucionMode)
        btn.addEventListener("click", () => {
            modeBtns.forEach((b) => b.classList.remove("active"))
            btn.classList.add("active")
            _evolucionMode = btn.dataset.mode
            setChartPref("evolucionMode", _evolucionMode)
            const oldTip = document.getElementById("mEvolucionTooltip")
            if (oldTip) oldTip.remove()
            mSyncRangosVs()
            mSyncEvolucionGrafico()
            // Se espera al desplegable: si la preferencia guardada ya no
            // existe en el catálogo, hay que corregirla antes de pedir la serie.
            mSyncBenchmarkSelect().then(() => mRenderEvolucion(_evolucionRange, _evolucionMode))
        })
    })

    mSyncRangosVs()
    mInitEvolucionGrafico()
    mInitEvolucionAmpliar("mSectionEvolucion", () => mRenderEvolucion(_evolucionRange, _evolucionMode))
    mSyncBenchmarkSelect().then(() => mRenderEvolucion(_evolucionRange, _evolucionMode))
}

// ── vista ampliada ─────────────────────────────────────────────────────────

let _mEvolucionEscapeRegistrado = false

/**
 * Pone o quita una sección de evolución a casi toda la ventana, como el gráfico de la
 * ficha del activo.
 *
 * Se amplía la misma sección en vez de abrir otra: los controles, el arrastre y la
 * escala siguen funcionando igual. Después se vuelve a pintar, para que las velas
 * mantengan su separación con el ancho nuevo.
 *
 * @param {HTMLElement} seccion Sección `.metricasSection` con su botón de ampliar.
 * @param {boolean} ampliar true para ampliar, false para volver al tamaño normal.
 * @param {() => void} repintar Vuelve a pintar el gráfico de la sección.
 */
function mEvolucionAmpliar(seccion, ampliar, repintar) {
    const boton = seccion.querySelector(".mEvolucionAmpliarBtn")
    if (seccion.classList.contains("mEvolucionAmpliada") === ampliar) return
    seccion.classList.toggle("mEvolucionAmpliada", ampliar)
    document
        .getElementById("mEvolucionFondo")
        ?.classList.toggle("hidden", !document.querySelector(".mEvolucionAmpliada"))
    const texto = ampliar ? "Reducir gráfico" : "Ampliar gráfico"
    boton?.setAttribute("aria-pressed", String(ampliar))
    boton?.setAttribute("aria-label", texto)
    if (boton) boton.title = texto
    seccion.$repintar = repintar
    repintar()
}

// Cierra la sección ampliada, si hay una (Escape o clic en el fondo).
function mEvolucionReducirTodas() {
    document.querySelectorAll(".mEvolucionAmpliada").forEach((seccion) => {
        mEvolucionAmpliar(seccion, false, seccion.$repintar || (() => {}))
    })
}

/**
 * Enlaza el botón de ampliar de una sección de evolución, el fondo y la tecla Escape.
 *
 * @param {string} seccionId Id de la sección.
 * @param {() => void} repintar Vuelve a pintar el gráfico de la sección.
 */
function mInitEvolucionAmpliar(seccionId, repintar) {
    const seccion = document.getElementById(seccionId)
    const boton = seccion?.querySelector(".mEvolucionAmpliarBtn")
    if (!seccion || !boton) return
    boton.addEventListener("click", () => {
        mEvolucionAmpliar(seccion, !seccion.classList.contains("mEvolucionAmpliada"), repintar)
    })
    document.getElementById("mEvolucionFondo")?.addEventListener("click", mEvolucionReducirTodas)
    // Una sola vez: la página de Métricas se vuelve a montar al visitarla otra vez.
    if (_mEvolucionEscapeRegistrado) return
    _mEvolucionEscapeRegistrado = true
    document.addEventListener("keydown", (evento) => {
        if (evento.key === "Escape" && !evento.defaultPrevented) mEvolucionReducirTodas()
    })
}

// ── Evolución por tipo de activo ───────────────────────────────────────────

let _evolucionTiposRange = getChartPref("evolucionTiposRange", "1D")
// El modo vivía en su propia clave de localStorage; se migra a las preferencias
// de gráficos para no perder la elección de quien ya la tenía guardada.
let _evolucionTiposMode = getChartPref("evolucionTiposMode", localStorage.getItem("evolucionTiposMode") || "eur")
// Línea o velas, la duración de cada vela y el tipo de activo que se pinta (en línea
// y en velas): uno solo, o todos a la vez (cada uno en su color).
const M_EVOLUCION_TIPOS_TODOS = "todos"
let _evolucionTiposGrafico = getChartPref("evolucionTiposGrafico", "linea")
let _evolucionTiposTemporalidad = getChartPref("evolucionTiposTemporalidad", M_VELAS_TEMPORALIDAD_DEFECTO)
let _evolucionTiposSerie = getChartPref("evolucionTiposSerie", M_EVOLUCION_TIPOS_TODOS)
let _evolucionTiposToken = 0
let _evolucionTiposVelasValor = getChartPref("evolucionTiposVelasValor", M_VELAS_VALOR_TOTAL)

async function mRenderEvolucionTipos(range, mode) {
    const empty = document.getElementById("mEvolucionTiposEmpty")
    const wrap = document.getElementById("mEvolucionTiposChartWrap")

    const token = ++_evolucionTiposToken

    let data
    try {
        const rangoPedido = _evolucionTiposGrafico === "velas" ? M_VELAS_RANGO : range
        data = await mPedirHistorial(`/api/portfolio/history/by-type?range=${rangoPedido}`)
    } catch (_) {
        return
    }
    if (token !== _evolucionTiposToken) return

    let points = Array.isArray(data.data) ? data.data : []

    // Añadir punto en vivo con valores y coste actual por tipo
    if (_metricasPayload) {
        const { summaries } = _metricasPayload
        const liveByType = {}
        const liveCostByType = {}
        summaries.forEach((a) => {
            if (a.type) {
                liveByType[a.type] = (liveByType[a.type] || 0) + (a.netoActualEur || 0)
                liveCostByType[a.type] = (liveCostByType[a.type] || 0) + (a.invertidoEur || 0)
            }
        })
        if (Object.keys(liveByType).length) {
            const nowTs = Math.floor(Date.now() / 1000)
            const lastTs = points.length ? points[points.length - 1].ts : 0
            const livePoint = { ts: nowTs, ...liveByType }
            Object.keys(liveCostByType).forEach((t) => {
                livePoint[`c_${t}`] = liveCostByType[t]
            })
            if (points.length && nowTs - lastTs < 120) {
                points = [...points.slice(0, -1), livePoint]
            } else {
                points = [...points, livePoint]
            }
        }
    }

    const typeSet = new Set()
    points.forEach((p) => {
        Object.keys(p).forEach((k) => {
            if (k !== "ts" && !k.startsWith("c_")) typeSet.add(k)
        })
    })
    const types = [...typeSet]

    // Coste de fallback para snapshots antiguos sin cost_eur
    const fallbackCost = {}
    if (_metricasPayload) {
        _metricasPayload.summaries.forEach((a) => {
            if (a.type) fallbackCost[a.type] = (fallbackCost[a.type] || 0) + (a.invertidoEur || 0)
        })
    }
    const pointCost = (p, t) => {
        const c = p[`c_${t}`]
        return c && c > 0 ? c : fallbackCost[t] || 0
    }

    if (types.length === 0) {
        if (empty) empty.classList.remove("hidden")
        if (wrap) wrap.classList.add("hidden")
        mDestroyChart("mChartEvolucionTipos")
        const oldTip = document.getElementById("mEvolucionTiposTooltip")
        if (oldTip) oldTip.remove()
        return
    }

    // Si solo hay 1 punto (live), añadir un punto sintético al inicio del rango para mostrar línea plana
    if (points.length === 1) {
        const rangeMap = {
            "1D": 86400,
            "1W": 7 * 86400,
            "1M": 30 * 86400,
            "3M": 90 * 86400,
            "6M": 180 * 86400,
            "1Y": 365 * 86400,
            ALL: 365 * 86400,
            YTD: 365 * 86400
        }
        const rangeSpan = rangeMap[range] || 86400
        const startTs = points[0].ts - rangeSpan
        const { ts: _ts, ...typeVals } = points[0]
        points = [{ ts: startTs, ...typeVals }, ...points]
    }

    if (empty) empty.classList.add("hidden")
    if (wrap) wrap.classList.remove("hidden")

    // Las velas agrupan todos los snapshots; la línea, solo los que caben en pantalla.
    const puntosCompletos = points
    points = mReducirPuntos(points, M_EVOLUCION_MAX_PUNTOS_LINEA)
    const span = points.length > 1 ? points[points.length - 1].ts - points[0].ts : 0
    let roundSec
    if (span <= 86400) roundSec = 300
    else if (span <= 31 * 86400) roundSec = 21600
    else if (span <= 365 * 86400) roundSec = 86400
    else roundSec = 7 * 86400

    const labels = points.map((p) => {
        const snap = Math.round(p.ts / roundSec) * roundSec
        const d = new Date(snap * 1000)
        if (roundSec >= 86400)
            return mFormatearFecha(d, {
                day: "2-digit",
                month: "2-digit",
                ...(roundSec >= 7 * 86400 ? { year: "2-digit" } : {})
            })
        return (
            mFormatearFecha(d, { day: "2-digit", month: "2-digit" }) +
            " " +
            mFormatearFecha(d, { hour: "2-digit", minute: "2-digit" })
        )
    })

    const tooltipDates = points.map((p) => {
        const d = new Date(p.ts * 1000)
        return mFormatearFecha(d, {
            weekday: "short",
            day: "2-digit",
            month: "short",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit"
        })
    })

    const isPct = mode === "pct"

    // Sort types by last-point value descending so legend and tooltip match ranking
    const lastPoint = points[points.length - 1]
    types.sort((a, b) => {
        const rawA = lastPoint?.[a] ?? null
        const rawB = lastPoint?.[b] ?? null
        if (rawA === null) return 1
        if (rawB === null) return -1
        if (isPct) {
            const costA = pointCost(lastPoint, a) || 1
            const costB = pointCost(lastPoint, b) || 1
            const valA = ((rawA - costA) / costA) * 100
            const valB = ((rawB - costB) / costB) * 100
            return valB - valA
        }
        return rawB - rawA
    })

    mSetEvolucionTiposNota(null)
    // El selector de activos vale para la línea y para las velas.
    const serie = mEvolucionTiposSerieEfectiva(types)
    mPintarEvolucionTiposSeries(types, serie)
    const pintados = serie === M_EVOLUCION_TIPOS_TODOS ? types : [serie]
    if (_evolucionTiposGrafico === "velas") {
        if (mDrawEvolucionTiposVelas(puntosCompletos, pintados, pointCost)) return
        mSetEvolucionTiposNota(M_VELAS_NOTA_SIN_VELAS)
    }

    const datasets = pintados.map((type) => {
        const color = M_TYPE_COLORS[type] || mPaletteForName(type)
        const label = M_TYPE_LABELS[type] || type

        const values = points.map((p) => {
            const v = p[type] ?? null
            if (v === null) return null
            if (isPct) {
                const cost = pointCost(p, type)
                if (cost === 0) return null
                return +(((v - cost) / cost) * 100).toFixed(2)
            }
            return v
        })

        return {
            label,
            data: values,
            borderColor: color,
            backgroundColor: "transparent",
            borderWidth: 2,
            pointRadius: points.length <= 60 ? 2 : 0,
            pointHoverRadius: 0,
            tension: 0.3,
            spanGaps: true
        }
    })

    // Máximo y mínimo de cada tipo que se ve, con el dinero y el %: en € su valor, en %
    // lo ganado o perdido en euros; los dos frente a su coste en ese punto.
    const extremosLinea = mPluginExtremosLinea(
        pintados.map((type, indice) => ({
            valores: datasets[indice].data,
            color: pintados.length > 1 ? datasets[indice].borderColor : M_VELAS_COLOR_TEXTO,
            texto: (i) => {
                const valor = points[i][type]
                const coste = pointCost(points[i], type)
                return mTextoExtremoLinea(isPct ? valor - coste : valor, mRendimientoPct(valor, coste))
            }
        }))
    )

    let _tiposMouseY = null
    const crosshairPlugin = {
        id: "tiposCrosshair",
        afterInit(chart) {
            // Los listeners se quitan al destruir el gráfico: el canvas se reutiliza al
            // repintar y los del gráfico anterior seguían llamando a draw() con
            // chart.canvas ya a null (TypeError en cada movimiento del ratón).
            const alMover = (e) => {
                const rect = chart.canvas.getBoundingClientRect()
                _tiposMouseY = e.clientY - rect.top
                chart.draw()
            }
            const alSalir = () => {
                _tiposMouseY = null
                chart.draw()
            }
            chart.canvas.addEventListener("mousemove", alMover)
            chart.canvas.addEventListener("mouseleave", alSalir)
            chart.$quitarCruceta = () => {
                chart.canvas.removeEventListener("mousemove", alMover)
                chart.canvas.removeEventListener("mouseleave", alSalir)
            }
        },
        beforeDestroy(chart) {
            chart.$quitarCruceta?.()
        },
        afterDraw(chart) {
            const { ctx, chartArea, tooltip } = chart
            if (!tooltip || !tooltip._active || !tooltip._active.length) return
            const x = tooltip._active[0].element.x
            ctx.save()
            ctx.lineWidth = 1
            ctx.strokeStyle = "rgba(200,210,255,0.25)"
            ctx.setLineDash([4, 4])
            ctx.beginPath()
            ctx.moveTo(x, chartArea.top)
            ctx.lineTo(x, chartArea.bottom)
            ctx.stroke()
            if (_tiposMouseY !== null && _tiposMouseY >= chartArea.top && _tiposMouseY <= chartArea.bottom) {
                ctx.beginPath()
                ctx.moveTo(chartArea.left, _tiposMouseY)
                ctx.lineTo(chartArea.right, _tiposMouseY)
                ctx.stroke()
            }
            ctx.restore()
        }
    }

    function tiposTooltipHandler(context) {
        const { chart, tooltip } = context
        let el = document.getElementById("mEvolucionTiposTooltip")
        if (!el) {
            el = document.createElement("div")
            el.id = "mEvolucionTiposTooltip"
            el.style.cssText = [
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
            chart.canvas.parentElement.appendChild(el)
        }

        if (tooltip.opacity === 0) {
            el.style.opacity = "0"
            return
        }
        if (!tooltip.dataPoints || !tooltip.dataPoints.length) return

        const idx = tooltip.dataPoints[0].dataIndex
        const date = tooltipDates[idx]

        let html = `<div style="font-size:11px;color:#8899bb;margin-bottom:6px">${date}</div>`
        const tooltipTypes = [...pintados].sort((a, b) => {
            const rawA = points[idx][a] ?? null
            const rawB = points[idx][b] ?? null
            if (rawA === null) return 1
            if (rawB === null) return -1
            if (isPct) {
                const costA = pointCost(points[idx], a) || 1
                const costB = pointCost(points[idx], b) || 1
                return (rawB - costB) / costB - (rawA - costA) / costA
            }
            return rawB - rawA
        })
        tooltipTypes.forEach((type) => {
            const v = points[idx][type] ?? null
            if (v === null) return
            const color = M_TYPE_COLORS[type] || mPaletteForName(type)
            const lbl = M_TYPE_LABELS[type] || type
            let valStr
            if (isPct) {
                const cost = pointCost(points[idx], type)
                if (cost === 0) return
                const pctVal = ((v - cost) / cost) * 100
                const sign = pctVal >= 0 ? "+" : ""
                const clr = pctVal >= 0 ? "#2ecc71" : "#e74c3c"
                valStr = `<span style="color:${clr}">${sign}${pctVal.toFixed(2).replace(".", ",")}%</span>`
            } else {
                valStr = `<span style="color:#e8eeff">${formatEuro(v)}</span>`
            }
            html += `<div style="display:flex;align-items:center;gap:7px;margin-bottom:2px">
                <span style="width:10px;height:2px;background:${color};flex-shrink:0;display:inline-block;border-radius:1px"></span>
                <span style="color:#a0b0cc">${lbl}</span>
                <span style="margin-left:auto">${valStr}</span>
            </div>`
        })

        el.innerHTML = html

        const elW = 210
        const xPos = tooltip.caretX
        const left = xPos + elW + 10 > chart.chartArea.right ? xPos - elW - 12 : xPos + 12
        el.style.left = left + "px"
        el.style.top = chart.chartArea.top + 8 + "px"
        el.style.opacity = "1"
    }

    mCreateChart("mChartEvolucionTipos", {
        type: "line",
        data: { labels, datasets },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            animation: { duration: 300 },
            interaction: { mode: "index", intersect: false },
            plugins: {
                legend: {
                    labels: {
                        color: "#ccd6f6",
                        font: { size: 12 },
                        padding: 14,
                        usePointStyle: true,
                        pointStyle: "line"
                    }
                },
                tooltip: { enabled: false, external: tiposTooltipHandler }
            },
            scales: {
                x: {
                    ticks: { color: "#8899bb", maxTicksLimit: 8, maxRotation: 0 },
                    grid: { color: "rgba(255,255,255,0.06)" }
                },
                y: {
                    // A la derecha, como en la ficha del activo: el botón LOG va en su esquina.
                    position: "right",
                    // Aire arriba y abajo para escribir el máximo y el mínimo.
                    grace: "8%",
                    // Las mismas marcas que las velas y la ficha del activo, también con LOG.
                    afterBuildTicks: mMarcasEjeY,
                    ticks: {
                        color: "#ccd6f6",
                        callback: isPct
                            ? (v) => (v >= 0 ? "+" : "") + v.toFixed(1).replace(".", ",") + "%"
                            : (v) => formatEuro(v)
                    },
                    grid: { color: "rgba(255,255,255,0.06)" }
                }
            }
        },
        plugins: [crosshairPlugin, extremosLinea]
    })
}

function mSetEvolucionTiposNota(texto) {
    const el = document.getElementById("mEvolucionTiposNota")
    if (!el) return
    el.textContent = texto || ""
    el.classList.toggle("hidden", !texto)
}

/**
 * Tipo que se pinta, en línea o en velas: el elegido si está en los datos o, si no, todos.
 *
 * @param {string[]} types Tipos presentes, ya ordenados.
 * @returns {string} Un tipo de `types` o M_EVOLUCION_TIPOS_TODOS.
 */
function mEvolucionTiposSerieEfectiva(types) {
    return types.includes(_evolucionTiposSerie) ? _evolucionTiposSerie : M_EVOLUCION_TIPOS_TODOS
}

function mPintarEvolucionTiposSeries(types, activa) {
    const grupo = document.getElementById("mEvolucionTiposSerieGroup")
    if (!grupo) return
    const boton = (valor, etiqueta) =>
        `<button class="mToggleBtn${valor === activa ? " active" : ""}" data-serie="${escapeMetricasHtml(valor)}">${escapeMetricasHtml(etiqueta)}</button>`
    grupo.innerHTML =
        boton(M_EVOLUCION_TIPOS_TODOS, "Todos") + types.map((type) => boton(type, M_TYPE_LABELS[type] || type)).join("")
}

/**
 * Dibuja en velas la evolución de un tipo de activo o de todos a la vez.
 *
 * Siempre en euros, como en la ficha del activo; el rendimiento en % de cada tipo se
 * lee en las etiquetas de su máximo y su mínimo, frente a su coste al cierre de la vela.
 * Las temporalidades válidas se miden con el primer tipo pintado (con todos, el de
 * más valor): todos comparten los mismos snapshots, así que dan las mismas velas.
 *
 * @param {object[]} points Puntos por tipo `{ts, <tipo>: valor, c_<tipo>: coste}`.
 * @param {string[]} pintados Tipos elegidos en el selector de activos, ordenados por valor.
 * @param {(punto: object, tipo: string) => number} pointCost Coste de un tipo en un punto.
 * @returns {boolean} false si ninguna temporalidad da velas legibles (no se pinta nada).
 */
function mDrawEvolucionTiposVelas(points, pintados, pointCost) {
    const conRendimiento = _evolucionTiposVelasValor === M_VELAS_VALOR_RENDIMIENTO
    // Con rendimiento, a cada valor se le resta el coste de ese tipo en ese punto.
    const valorDe = (type) => (p) => {
        const valor = p[type] ?? null
        return valor === null || !conRendimiento ? valor : valor - pointCost(p, type)
    }
    const posibles = mVelasTemporalidadesPosibles(points, valorDe(pintados[0]))
    const temporalidad = mVelasTemporalidadEfectiva(_evolucionTiposTemporalidad, posibles)
    mVelasPintarTemporalidades(document.getElementById("mEvolucionTiposTemporalidadGroup"), temporalidad, posibles)
    if (!temporalidad) return false

    const segundos = mVelasSegundos(temporalidad)
    mDibujarVelas({
        canvasId: "mChartEvolucionTipos",
        tooltipId: "mEvolucionTiposTooltip",
        series: pintados.map((type) => ({
            etiqueta: M_TYPE_LABELS[type] || type,
            color: M_TYPE_COLORS[type] || mPaletteForName(type),
            velas: mAgruparVelas(points, segundos, valorDe(type)),
            porcentajeDe: (vela, valor) => mPctVela(valor, pointCost(vela.ultimo, type), conRendimiento)
        })),
        segundos,
        formatear: (v) => formatEuro(v),
        formatearPct: mFormatearPctVela
    })
    return true
}

function mSyncEvolucionTiposGrafico() {
    const conVelas = _evolucionTiposGrafico === "velas"
    mVelasMarcarActivo(document.getElementById("mEvolucionTiposGraficoGroup"), "grafico", _evolucionTiposGrafico)
    document.getElementById("mEvolucionTiposVelasBarra")?.classList.toggle("hidden", !conVelas)
    document.getElementById("mEvolucionTiposRangeGroup")?.classList.toggle("hidden", conVelas)
    // Las velas van siempre en euros (el % sale en el máximo y el mínimo).
    document.getElementById("mEvolucionTiposModeGroup")?.classList.toggle("hidden", conVelas)
}

function mInitEvolucionTiposGrafico() {
    const repintar = () => {
        document.getElementById("mEvolucionTiposTooltip")?.remove()
        mRenderEvolucionTipos(_evolucionTiposRange, _evolucionTiposMode)
    }
    mVelasEnlazarGrupo(document.getElementById("mEvolucionTiposGraficoGroup"), "grafico", (valor) => {
        _evolucionTiposGrafico = valor
        setChartPref("evolucionTiposGrafico", valor)
        mSyncEvolucionTiposGrafico()
        repintar()
    })
    mVelasEnlazarGrupo(document.getElementById("mEvolucionTiposSerieGroup"), "serie", (valor) => {
        _evolucionTiposSerie = valor
        setChartPref("evolucionTiposSerie", valor)
        repintar()
    })
    mVelasEnlazarGrupo(document.getElementById("mEvolucionTiposTemporalidadGroup"), "temporalidad", (valor) => {
        _evolucionTiposTemporalidad = valor
        setChartPref("evolucionTiposTemporalidad", valor)
        repintar()
    })
    const grupoValor = document.getElementById("mEvolucionTiposVelasValorGroup")
    mVelasMarcarActivo(grupoValor, "valor", _evolucionTiposVelasValor)
    mVelasEnlazarGrupo(grupoValor, "valor", (valor) => {
        _evolucionTiposVelasValor = valor
        setChartPref("evolucionTiposVelasValor", valor)
        repintar()
    })
    mSyncEvolucionTiposGrafico()
}

function mInitEvolucionTipos() {
    const rangeBtns = document.querySelectorAll(".mEvolucionTiposRangeBtn")
    const modeBtns = document.querySelectorAll(".mEvolucionTiposModeBtn")

    rangeBtns.forEach((btn) => {
        btn.classList.toggle("active", btn.dataset.range === _evolucionTiposRange)
        btn.addEventListener("click", () => {
            rangeBtns.forEach((b) => b.classList.remove("active"))
            btn.classList.add("active")
            _evolucionTiposRange = btn.dataset.range
            setChartPref("evolucionTiposRange", _evolucionTiposRange)
            const oldTip = document.getElementById("mEvolucionTiposTooltip")
            if (oldTip) oldTip.remove()
            mRenderEvolucionTipos(_evolucionTiposRange, _evolucionTiposMode)
        })
    })

    modeBtns.forEach((btn) => {
        btn.classList.toggle("active", btn.dataset.mode === _evolucionTiposMode)
        btn.addEventListener("click", () => {
            modeBtns.forEach((b) => b.classList.remove("active"))
            btn.classList.add("active")
            _evolucionTiposMode = btn.dataset.mode
            setChartPref("evolucionTiposMode", _evolucionTiposMode)
            const oldTip = document.getElementById("mEvolucionTiposTooltip")
            if (oldTip) oldTip.remove()
            mRenderEvolucionTipos(_evolucionTiposRange, _evolucionTiposMode)
        })
    })

    mInitEvolucionTiposGrafico()
    mInitEvolucionAmpliar("mSectionEvolucionTipos", () =>
        mRenderEvolucionTipos(_evolucionTiposRange, _evolucionTiposMode)
    )
    mRenderEvolucionTipos(_evolucionTiposRange, _evolucionTiposMode)
}
