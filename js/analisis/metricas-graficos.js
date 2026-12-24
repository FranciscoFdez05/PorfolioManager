// Métricas: gráficos de distribución, dividendos mensuales, bonos y renta fija.
//
// Separado de js/analisis/metricas.js, que pasaba de 6.000 líneas. Es código
// de nivel superior que comparte el ámbito global con el resto de trozos
// (index.html los carga seguidos y en este orden); no ha cambiado.

// ── charts ─────────────────────────────────────────────────────────────────

function mDistMetricLabel(metric) {
    if (metric === "rendimientoEur") return "Rendimiento (€)"
    if (metric === "invertidoEur") return "Invertido (€)"
    return "Valor actual (€)"
}

function mDistAssetVal(a, metric) {
    return metric === "rendimientoEur" ? a.rendimientoEur : metric === "invertidoEur" ? a.invertidoEur : a.netoActualEur
}

function mDistBonoVal(r, metric) {
    return metric === "rendimientoEur"
        ? parseEuroNumber(r.interesAcumulado || "") - parseEuroNumber(r.impuestos || "")
        : parseEuroNumber(r.invertido || "")
}

// Mercado privado: el valor es el actual del fondo, lo invertido es lo llamado y
// el rendimiento suma lo ya distribuido, igual que el Neto de su página.
function mDistPmVal(r, metric) {
    const llamado = parseEuroNumber(r.llamado || "")
    const valorActual = parseEuroNumber(r.valorActual || "")
    if (metric === "invertidoEur") return llamado
    if (metric === "rendimientoEur") return parseEuroNumber(r.distribuido || "") + valorActual - llamado
    return valorActual
}

function mRenderDistTipos(
    summaries,
    displayType,
    bonos = [],
    rentaFija = [],
    metric = "netoActualEur",
    privateMarket = []
) {
    const types = ["cripto", "acciones", "etfs", "comoditis", "indices"].filter((t) =>
        summaries.some((a) => a.type === t)
    )
    const rfTotal =
        bonos.reduce((s, r) => s + mDistBonoVal(r, metric), 0) +
        rentaFija.reduce((s, r) => s + mDistBonoVal(r, metric), 0)
    const pmTotal = privateMarket.reduce((s, r) => s + mDistPmVal(r, metric), 0)
    const labels = [...types.map((t) => M_TYPE_LABELS[t]), "Renta Fija", M_TYPE_LABELS.privateMarket]
    const rawValues = [
        ...types.map((t) => summaries.filter((a) => a.type === t).reduce((s, a) => s + mDistAssetVal(a, metric), 0)),
        rfTotal,
        pmTotal
    ]
    const colors = [...types.map((t) => M_TYPE_COLORS[t]), "#00bcd4", M_TYPE_COLORS.privateMarket]

    if (displayType === "doughnut") {
        const values = rawValues.map((v) => Math.max(0, v))
        const total = values.reduce((a, b) => a + b, 0)
        mCreateChart("mChartTipos", {
            type: "doughnut",
            data: {
                labels,
                datasets: [
                    {
                        data: values,
                        backgroundColor: colors,
                        borderColor: "#0b1120",
                        borderWidth: 3,
                        hoverOffset: 10
                    }
                ]
            },
            plugins: [mDonutTotalPlugin()],
            options: {
                ...M_CHART_DEFAULTS,
                cutout: "62%",
                plugins: {
                    ...M_CHART_DEFAULTS.plugins,
                    legend: { display: false },
                    tooltip: { callbacks: { label: (c) => mGridTooltip(c.label, c.raw, total) } }
                }
            }
        })
        mRenderDonutLeyenda("mChartTipos", labels, colors, values, total)
    } else {
        mRenderDonutLeyenda("mChartTipos", [], [], [], 0)
        mCreateChart("mChartTipos", {
            type: "bar",
            data: {
                labels,
                datasets: [
                    {
                        label: mDistMetricLabel(metric),
                        data: rawValues,
                        backgroundColor: colors.map((c) => c + "cc"),
                        borderColor: colors,
                        borderWidth: 1,
                        borderRadius: 6
                    }
                ]
            },
            options: {
                ...M_CHART_DEFAULTS,
                indexAxis: "y",
                plugins: {
                    ...M_CHART_DEFAULTS.plugins,
                    legend: { display: false },
                    tooltip: { callbacks: { label: (c) => ` ${formatEuro(c.raw)}` } }
                },
                scales: { x: mAxisX(), y: mAxisY() }
            }
        })
    }
}

function mRenderDistActivos(
    summaries,
    displayType,
    bonos = [],
    rentaFija = [],
    metric = "netoActualEur",
    privateMarket = []
) {
    const bonosMap = {}
    if (_metricasActivosFilter.has("rentaFija")) {
        bonos.forEach((r) => {
            const name = r.instrumento || "Bono"
            bonosMap[name] = (bonosMap[name] || 0) + mDistBonoVal(r, metric)
        })
    }
    const rfMap = {}
    if (_metricasActivosFilter.has("rentaFija")) {
        rentaFija.forEach((r) => {
            const name = r.instrumento || "Renta Fija"
            rfMap[name] = (rfMap[name] || 0) + mDistBonoVal(r, metric)
        })
    }
    const pmItems = _metricasActivosFilter.has("privateMarket")
        ? privateMarket.map((r) => ({ name: r.nombre || "Private Market", _val: mDistPmVal(r, metric) }))
        : []
    const extras = [
        ...Object.entries(bonosMap).map(([name, val]) => ({ name, _val: val })),
        ...Object.entries(rfMap).map(([name, val]) => ({ name, _val: val })),
        ...pmItems
    ]
    const allItems = [
        ...summaries
            .filter((a) => _metricasActivosFilter.has(a.type))
            .map((a) => ({ name: a.name, _val: mDistAssetVal(a, metric), color: a.color || "" })),
        ...extras
    ].sort((a, b) => b._val - a._val)

    const labels = allItems.map((a) => a.name)
    const rawValues = allItems.map((a) => a._val)
    const colors = allItems.map((item, i) => item.color || M_PALETTE[i % M_PALETTE.length])

    if (displayType === "doughnut") {
        const values = rawValues.map((v) => Math.max(0, v))
        const total = values.reduce((a, b) => a + b, 0)
        mCreateChart("mChartActivos", {
            type: "doughnut",
            data: {
                labels,
                datasets: [
                    {
                        data: values,
                        backgroundColor: colors,
                        borderColor: "#0b1120",
                        borderWidth: mDonutBorderWidth(values, total),
                        hoverOffset: 10
                    }
                ]
            },
            plugins: [mDonutTotalPlugin()],
            options: {
                ...M_CHART_DEFAULTS,
                cutout: "55%",
                plugins: {
                    ...M_CHART_DEFAULTS.plugins,
                    // La leyenda nativa no hace scroll: con muchos activos las
                    // columnas que no caben en el canvas se cortaban.
                    legend: { display: false },
                    tooltip: { callbacks: { label: (c) => mGridTooltip(c.label, c.raw, total) } }
                }
            }
        })
        mRenderDonutLeyenda("mChartActivos", labels, colors, values, total)
    } else {
        mRenderDonutLeyenda("mChartActivos", [], [], [], 0)
        mCreateChart("mChartActivos", {
            type: "bar",
            data: {
                labels,
                datasets: [
                    {
                        label: mDistMetricLabel(metric),
                        data: rawValues,
                        backgroundColor: colors.map((c) => c + "bb"),
                        borderColor: colors,
                        borderWidth: 1,
                        borderRadius: 4
                    }
                ]
            },
            options: {
                ...M_CHART_DEFAULTS,
                indexAxis: "y",
                plugins: {
                    ...M_CHART_DEFAULTS.plugins,
                    legend: { display: false },
                    tooltip: { callbacks: { label: (c) => ` ${formatEuro(c.raw)}` } }
                },
                scales: { x: mAxisX(), y: mAxisY(11) }
            }
        })
    }

    mEqualizeChartRowHeights()
}

/**
 * Grosor del borde de cada porción de un donut según lo que ocupa.
 *
 * Con muchos activos pequeños, el borde fijo de 2px (del color del fondo)
 * tapaba casi entera cada porción fina y esa zona se veía como franjas
 * oscuras. Las porciones estrechas llevan menos borde o ninguno.
 *
 * @param {number[]} values Valor de cada porción.
 * @param {number} total Suma de los valores.
 * @returns {(ctx: {dataIndex: number}) => number} Opción scriptable de Chart.js.
 */
function mDonutBorderWidth(values, total) {
    return (ctx) => {
        const fraccion = total > 0 ? values[ctx.dataIndex] / total : 0
        if (fraccion < 0.006) return 0
        if (fraccion < 0.02) return 1
        return 2
    }
}

/**
 * Plugin de Chart.js que escribe en el hueco de un donut el total de las
 * porciones visibles (se recalcula al ocultar una desde la leyenda).
 *
 * El tamaño de letra sale del radio interior para que quepa en cualquier
 * tamaño de tarjeta; el color se hereda del canvas para respetar el tema.
 *
 * @param {(total: number) => string} [formatear] Texto del total; por defecto, en euros.
 * @returns {object} Plugin inline para la opción `plugins` del gráfico.
 */
function mDonutTotalPlugin(formatear = formatEuro) {
    return {
        id: "mDonutTotal",
        afterDraw(chart) {
            const arco = chart.getDatasetMeta(0)?.data?.[0]
            const valores = chart.data.datasets[0]?.data || []
            if (!arco) return
            const total = valores.reduce((s, v, i) => (chart.getDataVisibility(i) ? s + Number(v) : s), 0)
            const texto = formatear(total)
            const { ctx } = chart
            const radio = arco.innerRadius
            let tamano = Math.max(12, Math.min(26, radio * 0.34))
            ctx.save()
            ctx.textAlign = "center"
            ctx.textBaseline = "middle"
            ctx.fillStyle = getComputedStyle(chart.canvas).color
            ctx.font = `700 ${tamano}px sans-serif`
            // El hueco es un círculo: el texto debe caber en ~85% del diámetro interior.
            const maxAncho = radio * 1.7
            const ancho = ctx.measureText(texto).width
            if (ancho > maxAncho) {
                tamano = Math.max(9, (tamano * maxAncho) / ancho)
                ctx.font = `700 ${tamano}px sans-serif`
            }
            ctx.fillText(texto, arco.x, arco.y)
            ctx.restore()
        }
    }
}

/**
 * Pinta la leyenda HTML de un donut en `#<chartId>Leyenda`, con scroll propio.
 *
 * Pulsar un elemento oculta o muestra su porción, como la leyenda de Chart.js.
 * Sin etiquetas (vista de barras) la leyenda se oculta.
 *
 * @param {string} chartId Id del canvas del gráfico.
 * @param {string[]} labels Nombres, en el mismo orden que los datos.
 * @param {string[]} colors Color de cada porción.
 * @param {number[]} values Valor de cada porción.
 * @param {number} total Suma de los valores, para el porcentaje.
 * @param {number[]|null} [veces] Veces apuntada cada porción; si se da, se muestra tras el porcentaje.
 */
function mRenderDonutLeyenda(chartId, labels, colors, values, total, veces = null) {
    const lista = document.getElementById(`${chartId}Leyenda`)
    if (!lista) return
    lista.hidden = labels.length === 0
    // Con veces (anillo de gastos) cada fila lleva una columna más: el número de apuntes.
    lista.classList.toggle("mDonutLeyendaConVeces", Array.isArray(veces))
    lista.innerHTML = labels
        .map((label, i) => {
            const pct = total > 0 ? `${((values[i] / total) * 100).toFixed(1).replace(".", ",")}%` : "—"
            const n = Array.isArray(veces) ? veces[i] || 0 : null
            const vecesHtml =
                n === null
                    ? ""
                    : `<span class="mDonutLeyendaVeces" title="${n} ${n === 1 ? "vez" : "veces"}">${n}×</span>`
            return `
                <li>
                    <button type="button" class="mDonutLeyendaItem" data-index="${i}" title="${escapeHtml(label)}">
                        <span class="mDonutLeyendaPunto" style="background:${escapeHtml(colors[i])}"></span>
                        <span class="mDonutLeyendaNombre">${escapeHtml(label)}</span>
                        <span class="mDonutLeyendaPct">${pct}</span>${vecesHtml}
                    </button>
                </li>`
        })
        .join("")
    // El gráfico se crea antes de mostrar la leyenda, con todo el ancho: si
    // el canvas no se entera de que su hueco ha encogido, el donut la pisa.
    _metricasCharts[chartId]?.resize()

    if (lista.dataset.bound) return
    lista.dataset.bound = "true"
    lista.addEventListener("click", (event) => {
        const item = event.target.closest(".mDonutLeyendaItem")
        const chart = _metricasCharts[chartId]
        if (!item || !chart) return
        chart.toggleDataVisibility(Number(item.dataset.index))
        chart.update()
        item.classList.toggle("mDonutLeyendaOculto", !chart.getDataVisibility(Number(item.dataset.index)))
    })
}

function mRenderRendTipos(summaries) {
    const types = ["cripto", "acciones", "etfs", "comoditis", "indices"]
    const pairs = types
        .filter((t) => summaries.some((a) => a.type === t))
        .map((t) => ({
            label: M_TYPE_LABELS[t],
            value: summaries.filter((a) => a.type === t).reduce((s, a) => s + a.rendimientoEur, 0)
        }))
        .sort((a, b) => b.value - a.value)
    const labels = pairs.map((p) => p.label)
    const values = pairs.map((p) => p.value)
    const colors = values.map((v) => (v >= 0 ? "#2ecc71cc" : "#e74c3ccc"))
    const borders = values.map((v) => (v >= 0 ? "#2ecc71" : "#e74c3c"))

    mCreateChart("mChartRendTipos", {
        type: "bar",
        data: {
            labels,
            datasets: [
                {
                    label: "Rendimiento (€)",
                    data: values,
                    backgroundColor: colors,
                    borderColor: borders,
                    borderWidth: 1,
                    borderRadius: 6
                }
            ]
        },
        options: {
            ...M_CHART_DEFAULTS,
            indexAxis: "y",
            plugins: {
                ...M_CHART_DEFAULTS.plugins,
                legend: { display: false },
                tooltip: { callbacks: { label: (c) => ` ${formatEuro(c.raw)}` } }
            },
            scales: {
                x: { ...mAxisX(), ticks: { ...mAxisX().ticks, callback: (v) => formatEuro(v) } },
                y: mAxisY()
            }
        }
    })
}

// Filas que se ven a la vez en los gráficos de barras que crecen con el número
// de elementos (las mismas que Dividendos por instrumento). Con más, el
// gráfico conserva su alto completo dentro de .mChartScrollInner y la tarjeta
// hace scroll vertical: así no estira a la tarjeta de al lado hasta cientos
// de píxeles.
const M_FILAS_VISIBLES = 9

function mAjustarAltoConScroll(wrapId, filas, altoFila, altoMinimo) {
    const wrap = document.getElementById(wrapId)
    if (!wrap) return
    const completo = Math.max(altoMinimo, filas * altoFila + 40)
    const prefKey = "metricasExpandido_" + wrapId
    const expandido = filas > M_FILAS_VISIBLES && getChartPref(prefKey, false) === true
    wrap.style.height = (expandido ? completo : Math.min(completo, M_FILAS_VISIBLES * altoFila + 40)) + "px"
    const inner = wrap.querySelector(".mChartScrollInner")
    if (inner) inner.style.height = completo + "px"
    mBotonExpandir(wrap, filas > M_FILAS_VISIBLES, expandido, () => {
        setChartPref(prefKey, !expandido)
        mAjustarAltoConScroll(wrapId, filas, altoFila, altoMinimo)
        const canvasId = wrap.querySelector("canvas")?.id
        if (canvasId) _metricasCharts[canvasId]?.resize()
    })
}

/**
 * Coloca (o quita) en la esquina de la tarjeta el botón que alterna entre el
 * gráfico con scroll y el gráfico desplegado entero.
 *
 * @param {HTMLElement} wrap Contenedor del gráfico dentro de la tarjeta.
 * @param {boolean} visible Si hay filas de sobra; si no, no se muestra botón.
 * @param {boolean} expandido Estado actual, solo para el texto del botón.
 * @param {() => void} alPulsar Acción al pulsar el botón.
 * @returns {void}
 */
function mBotonExpandir(wrap, visible, expandido, alPulsar) {
    const card = wrap.closest(".metricasChartCard")
    if (!card) return
    card.querySelector(".mExpandirBtn")?.remove()
    if (!visible) return
    const boton = document.createElement("button")
    boton.type = "button"
    boton.className = "mExpandirBtn"
    boton.textContent = expandido ? "Contraer" : "Ver todo"
    boton.title = expandido ? "Volver al gráfico con scroll" : "Mostrar todas las filas sin scroll"
    boton.addEventListener("click", alPulsar)
    card.appendChild(boton)
}

function mRenderRendActivos(summaries) {
    const sorted = [...summaries]
        .filter((a) => a.invertidoEur !== 0 || a.rendimientoEur !== 0)
        .sort((a, b) => b.rendimientoEur - a.rendimientoEur)
    const labels = sorted.map((a) => a.name)
    const values = sorted.map((a) => a.rendimientoEur)
    const colors = values.map((v) => (v >= 0 ? "#2ecc71cc" : "#e74c3ccc"))
    const borders = values.map((v) => (v >= 0 ? "#2ecc71" : "#e74c3c"))

    mAjustarAltoConScroll("mChartRendActivosWrap", sorted.length, 32, 200)

    mCreateChart("mChartRendActivos", {
        type: "bar",
        data: {
            labels,
            datasets: [
                {
                    label: "Rendimiento (€)",
                    data: values,
                    backgroundColor: colors,
                    borderColor: borders,
                    borderWidth: 1,
                    borderRadius: 4
                }
            ]
        },
        options: {
            ...M_CHART_DEFAULTS,
            indexAxis: "y",
            plugins: {
                ...M_CHART_DEFAULTS.plugins,
                legend: { display: false },
                tooltip: { callbacks: { label: (c) => ` ${formatEuro(c.raw)}` } }
            },
            scales: {
                x: { ...mAxisX(), ticks: { ...mAxisX().ticks, callback: (v) => formatEuro(v) } },
                y: mAxisY(11)
            }
        }
    })
}

let _metricasDivYear = getChartPref("metricasDivYear", null)
// "dinero" (euros cobrados) o "rendimiento" (% sobre lo invertido).
let _metricasDivModo = getChartPref("metricasDivModo", "dinero")

/**
 * Rendimiento por dividendo de cada instrumento: lo cobrado entre lo que hay
 * invertido ahora, el mismo criterio que la rentabilidad sobre coste de la
 * ventana Dividendos.
 *
 * @param {Object<string, number>} cobrado Euros cobrados por instrumento.
 * @param {Object[]} summaries Activos de la cartera (name, invertidoEur).
 * @returns {{filas: [string, number][], sinPosicion: string[], global: number|null}}
 *     Filas [nombre, %] de mayor a menor. Los instrumentos vendidos o que no
 *     coinciden con ningún activo van en sinPosicion, no con un 0 % inventado,
 *     y tampoco cuentan en el global.
 */
function mCalcularRendimientoDividendos(cobrado, summaries) {
    const invertido = new Map()
    summaries.forEach((a) => {
        const nombre = String(a.name).trim()
        invertido.set(nombre, (invertido.get(nombre) || 0) + (Number(a.invertidoEur) || 0))
    })
    const filas = []
    const sinPosicion = []
    let sumaCobrado = 0
    let sumaInvertido = 0
    Object.entries(cobrado).forEach(([nombre, importe]) => {
        const coste = invertido.get(nombre.trim()) || 0
        // Menos de un céntimo es el resto de redondeo de una posición cerrada.
        if (coste < 0.01) {
            sinPosicion.push(nombre)
            return
        }
        filas.push([nombre, (importe / coste) * 100])
        sumaCobrado += importe
        sumaInvertido += coste
    })
    filas.sort((a, b) => b[1] - a[1])
    return { filas, sinPosicion, global: sumaInvertido > 0 ? (sumaCobrado / sumaInvertido) * 100 : null }
}

function mRenderDividendos(dividendos, colorMap = {}, summaries = []) {
    const section = document.getElementById("mSectionDividendos")
    if (!dividendos.length) {
        if (section) section.classList.add("hidden")
        return
    }
    if (section) section.classList.remove("hidden")

    function getYear(r) {
        const p = String(r.fecha || "").split("-")
        if (p.length !== 3) return null
        const yr = mParseShortYear(p[2])
        return yr ? String(yr) : null
    }

    const years = [...new Set(dividendos.map(getYear).filter(Boolean))].sort((a, b) => Number(a) - Number(b))
    if (!_metricasDivYear || (!years.includes(_metricasDivYear) && _metricasDivYear !== "total"))
        _metricasDivYear = years[years.length - 1] || "total"

    const toggle = document.getElementById("mDivYearToggle")
    if (toggle) {
        const opts = [...ordenarAniosRecientesPrimero(years), "total"]
        toggle.innerHTML = opts
            .map(
                (y) =>
                    `<button class="mToggleBtn${y === _metricasDivYear ? " active" : ""}" data-divy="${y}">${y === "total" ? "Total" : y}</button>`
            )
            .join("")
        if (!toggle.dataset.bound) {
            toggle.dataset.bound = "true"
            toggle.addEventListener("click", (e) => {
                const btn = e.target.closest("[data-divy]")
                if (!btn) return
                toggle.querySelectorAll(".mToggleBtn").forEach((b) => b.classList.remove("active"))
                btn.classList.add("active")
                _metricasDivYear = btn.dataset.divy
                setChartPref("metricasDivYear", _metricasDivYear)
                mDrawDividendosCharts(dividendos, colorMap, getYear, summaries)
            })
        }
    }

    const modoToggle = document.getElementById("mDivModoToggle")
    if (modoToggle) {
        const marcar = () =>
            modoToggle
                .querySelectorAll("[data-divmodo]")
                .forEach((b) => b.classList.toggle("active", b.dataset.divmodo === _metricasDivModo))
        marcar()
        if (!modoToggle.dataset.bound) {
            modoToggle.dataset.bound = "true"
            modoToggle.addEventListener("click", (e) => {
                const btn = e.target.closest("[data-divmodo]")
                if (!btn) return
                _metricasDivModo = btn.dataset.divmodo
                setChartPref("metricasDivModo", _metricasDivModo)
                marcar()
                mDrawDividendosCharts(dividendos, colorMap, getYear, summaries)
            })
        }
    }

    mDrawDividendosCharts(dividendos, colorMap, getYear, summaries)
}

function mPintarNotaRendimientoDividendos(rendimiento) {
    const nota = document.getElementById("mDivRendimientoNota")
    if (!nota) return
    nota.classList.toggle("hidden", !rendimiento)
    if (!rendimiento) return
    const periodo = _metricasDivYear === "total" ? "en total" : `en ${_metricasDivYear}`
    const partes = [`Lo cobrado ${periodo} entre lo que tienes invertido ahora en cada activo.`]
    if (rendimiento.global !== null) partes.push(`En conjunto: ${formatPercent(rendimiento.global)}.`)
    if (rendimiento.sinPosicion.length)
        partes.push(`Sin rendimiento por no tener posición en la cartera: ${rendimiento.sinPosicion.join(", ")}.`)
    nota.textContent = partes.join(" ")
}

function mDrawDividendosCharts(dividendos, colorMap, getYear, summaries = []) {
    const filtered =
        _metricasDivYear === "total" ? dividendos : dividendos.filter((r) => getYear(r) === _metricasDivYear)

    const map = {}
    filtered.forEach((r) => {
        const name = r.instrumento || "Desconocido"
        map[name] = (map[name] || 0) + parseEuroNumber(r.total || "")
    })

    const colorDe = (label) => colorMap[label] || mPaletteForName(label)
    const porDinero = Object.entries(map).sort((a, b) => b[1] - a[1])

    // El modo solo cambia las barras: el anillo reparte un total, y los
    // porcentajes de rendimiento no se pueden sumar entre sí.
    const rendimiento = _metricasDivModo === "rendimiento" ? mCalcularRendimientoDividendos(map, summaries) : null
    const formatear = rendimiento ? formatPercent : formatEuro
    mPintarNotaRendimientoDividendos(rendimiento)

    const sorted = rendimiento ? rendimiento.filas : porDinero
    const labels = sorted.map(([name]) => name)
    const values = sorted.map(([, v]) => v)
    const colors = labels.map(colorDe)

    const ROW_H = 36
    const MAX_ROWS = 9
    const AXIS_H = 30
    const fullH = Math.max(MAX_ROWS * ROW_H, sorted.length * ROW_H)
    const divPrefKey = "metricasExpandido_mChartDivWrap"
    const divExpandido = sorted.length > MAX_ROWS && getChartPref(divPrefKey, false) === true
    const wrapH = (divExpandido ? fullH : Math.min(fullH, MAX_ROWS * ROW_H)) + AXIS_H
    const maxVal = values.length ? Math.max(...values) : 1

    const wrap = document.getElementById("mChartDivWrap")
    const inner = document.getElementById("mChartDivInner")
    const axisWrap = document.getElementById("mChartDivAxisWrap")
    const donutWrap = document.getElementById("mChartDivDonutWrap")
    if (wrap) wrap.style.height = wrapH + "px"
    if (inner) inner.style.height = fullH + "px"
    if (axisWrap) axisWrap.style.height = AXIS_H + "px"
    if (donutWrap) donutWrap.style.height = wrapH + "px"
    if (wrap) {
        mBotonExpandir(wrap, sorted.length > MAX_ROWS, divExpandido, () => {
            setChartPref(divPrefKey, !divExpandido)
            mRenderDividendos(dividendos, colorMap, summaries)
        })
    }

    mDestroyChart("mChartDividendosAxis")

    mCreateChart("mChartDividendos", {
        type: "bar",
        data: {
            labels,
            datasets: [
                {
                    label: rendimiento ? "Rendimiento (%)" : "Dividendos (€)",
                    data: values,
                    backgroundColor: colors.map((c) => c + "bb"),
                    borderColor: colors,
                    borderWidth: 1,
                    borderRadius: 4
                }
            ]
        },
        options: {
            ...M_CHART_DEFAULTS,
            animation: { duration: 0 },
            indexAxis: "y",
            plugins: {
                ...M_CHART_DEFAULTS.plugins,
                legend: { display: false },
                tooltip: {
                    callbacks: {
                        label: (c) =>
                            rendimiento
                                ? ` ${formatear(c.raw)}  (${formatEuro(map[c.label])} cobrados)`
                                : ` ${formatear(c.raw)}`
                    }
                }
            },
            scales: {
                x: {
                    ticks: { display: false },
                    grid: { color: "rgba(255,255,255,0.06)" },
                    border: { display: false },
                    max: maxVal * 1.05,
                    afterFit(scale) {
                        scale.height = 0
                    }
                },
                y: mAxisY(12)
            }
        }
    })

    requestAnimationFrame(() => {
        const mainLeft = _metricasCharts["mChartDividendos"]?.chartArea?.left ?? 0
        const mainRight = _metricasCharts["mChartDividendos"]?.chartArea?.right ?? 0
        const canvasOffsetWidth = _metricasCharts["mChartDividendos"]?.canvas?.offsetWidth ?? 0
        const rightPad = canvasOffsetWidth && mainRight ? Math.max(0, canvasOffsetWidth - mainRight) : 0

        mCreateChart("mChartDividendosAxis", {
            type: "bar",
            data: {
                labels: [""],
                datasets: [{ data: [0], backgroundColor: "transparent", borderColor: "transparent", borderWidth: 0 }]
            },
            options: {
                ...M_CHART_DEFAULTS,
                indexAxis: "y",
                animation: { duration: 0 },
                plugins: {
                    ...M_CHART_DEFAULTS.plugins,
                    legend: { display: false },
                    tooltip: { enabled: false }
                },
                layout: { padding: { left: mainLeft, right: rightPad, top: 2, bottom: 4 } },
                scales: {
                    x: {
                        ticks: {
                            color: "#8899bb",
                            maxTicksLimit: 7,
                            ...(rendimiento ? { callback: (v) => formatPercent(v) } : {})
                        },
                        grid: { display: false },
                        border: { display: false },
                        min: 0,
                        max: maxVal * 1.05
                    },
                    y: { display: false }
                }
            }
        })
    })

    const donutLabels = porDinero.map(([name]) => name)
    const donutValues = porDinero.map(([, v]) => v)
    const donutColors = donutLabels.map(colorDe)
    const donutTotal = donutValues.reduce((a, b) => a + b, 0)
    mCreateChart("mChartDividendosDonut", {
        type: "doughnut",
        data: {
            labels: donutLabels,
            datasets: [
                {
                    data: donutValues,
                    backgroundColor: donutColors,
                    borderColor: "#0b1120",
                    borderWidth: 2,
                    hoverOffset: 10
                }
            ]
        },
        plugins: [mDonutTotalPlugin()],
        options: {
            ...M_CHART_DEFAULTS,
            cutout: "55%",
            layout: { padding: { bottom: 0 } },
            plugins: {
                ...M_CHART_DEFAULTS.plugins,
                legend: { display: false },
                tooltip: { callbacks: { label: (c) => mGridTooltip(c.label, c.raw, donutTotal) } }
            }
        }
    })
    mRenderDonutLeyenda("mChartDividendosDonut", donutLabels, donutColors, donutValues, donutTotal)
}

// ── dividendos mensuales ───────────────────────────────────────────────────

let _metricasDivMensualYear = getChartPref("metricasDivMensualYear", null)
// eslint-disable-next-line prefer-const -- se reasigna desde otro trozo del módulo
let _metricasPasivosYear = getChartPref("metricasPasivosYear", null)
// eslint-disable-next-line prefer-const -- se reasigna desde otro trozo del módulo
let _metricasInvertidoYear = getChartPref("metricasInvertidoYear", null)

function mRenderDivMensual(dividendos, colorMap = {}) {
    const section = document.getElementById("mSectionDivMensual")
    const rows = Array.isArray(dividendos) ? dividendos : []
    if (!rows.length) {
        if (section) section.classList.add("hidden")
        return
    }
    if (section) section.classList.remove("hidden")

    function dYear(fecha) {
        const p = String(fecha || "").split("-")
        if (p.length !== 3) return null
        const yr = mParseShortYear(p[2])
        return yr ? String(yr) : null
    }
    function dMonth(fecha) {
        const p = String(fecha || "").split("-")
        if (p.length !== 3) return -1
        const mon = mParseEsMonth(p[1]) || parseInt(p[1])
        return mon >= 1 && mon <= 12 ? mon - 1 : -1
    }

    const years = [...new Set(rows.map((r) => dYear(r.fecha)).filter(Boolean))].sort((a, b) => Number(a) - Number(b))

    if (!_metricasDivMensualYear || !years.includes(_metricasDivMensualYear))
        _metricasDivMensualYear = years[years.length - 1] || null

    const yearToggle = document.getElementById("mDivMensualYearToggle")
    if (yearToggle) {
        yearToggle.innerHTML = ordenarAniosRecientesPrimero(years)
            .map(
                (y) =>
                    `<button class="mToggleBtn${y === _metricasDivMensualYear ? " active" : ""}" data-divmy="${y}">${y}</button>`
            )
            .join("")
        if (!yearToggle.dataset.bound) {
            yearToggle.dataset.bound = "true"
            yearToggle.addEventListener("click", (e) => {
                const btn = e.target.closest("[data-divmy]")
                if (!btn) return
                yearToggle.querySelectorAll(".mToggleBtn").forEach((b) => b.classList.remove("active"))
                btn.classList.add("active")
                _metricasDivMensualYear = btn.dataset.divmy
                setChartPref("metricasDivMensualYear", _metricasDivMensualYear)
                mDrawDivMensualChart(rows, _metricasDivMensualYear, dYear, dMonth, colorMap)
                mDrawDivMensualTabla(rows, _metricasDivMensualYear, dYear, dMonth)
            })
        }
    }

    const calBtn = document.getElementById("mDivMensualCalBtn")
    if (calBtn && !calBtn.dataset.bound) {
        calBtn.dataset.bound = "true"
        calBtn.addEventListener("click", () => {
            if (typeof openCalendarioDividendos === "function") openCalendarioDividendos()
        })
    }

    const tablaBtn = document.getElementById("mDivMensualTablaBtn")
    if (tablaBtn && !tablaBtn.dataset.bound) {
        tablaBtn.dataset.bound = "true"
        tablaBtn.addEventListener("click", () => {
            const wrap = document.getElementById("mDivMensualTabla")
            if (!wrap) return
            const visible = !wrap.classList.contains("hidden")
            wrap.classList.toggle("hidden", visible)
            tablaBtn.textContent = visible ? "Ver tabla" : "Ocultar tabla"
            if (!visible) mDrawDivMensualTabla(rows, _metricasDivMensualYear, dYear, dMonth)
        })
    }

    mDrawDivMensualChart(rows, _metricasDivMensualYear, dYear, dMonth, colorMap)
}

function mDrawDivMensualTabla(rows, year, dYear, dMonth) {
    const head = document.getElementById("mDivMensualTableHead")
    const body = document.getElementById("mDivMensualTableBody")
    const foot = document.getElementById("mDivMensualTableFoot")
    if (!head || !body || !foot) return

    const MONTH_LABELS = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"]
    const yearRows = rows.filter((r) => dYear(r.fecha) === year)
    const stocks = [...new Set(yearRows.map((r) => r.instrumento || "Desconocido"))].sort()

    const monthData = {}
    stocks.forEach((s) => {
        monthData[s] = Array(12).fill(0)
    })
    yearRows.forEach((r) => {
        const m = dMonth(r.fecha)
        if (m < 0 || m > 11) return
        monthData[r.instrumento || "Desconocido"][m] += parseEuroNumber(r.total || "")
    })

    const monthTotals = Array(12).fill(0)
    stocks.forEach((s) =>
        monthData[s].forEach((v, i) => {
            monthTotals[i] += v
        })
    )

    head.innerHTML = `<tr><th>Mes</th>${stocks.map((s) => `<th>${escapeMetricasHtml(s)}</th>`).join("")}<th>Total</th></tr>`

    body.innerHTML = MONTH_LABELS.map((label, i) => {
        const rowTotal = stocks.reduce((t, s) => t + monthData[s][i], 0)
        if (rowTotal === 0) return ""
        const cells = stocks
            .map((s) => {
                const v = monthData[s][i]
                return `<td>${v > 0 ? formatEuro(v) : ""}</td>`
            })
            .join("")
        return `<tr><td class="mDivTabMes">${label}</td>${cells}<td class="mDivTabTotal">${formatEuro(rowTotal)}</td></tr>`
    }).join("")

    const grandTotal = monthTotals.reduce((t, v) => t + v, 0)
    const footCells = stocks
        .map((s) => {
            const t = monthData[s].reduce((a, b) => a + b, 0)
            return `<td class="mDivTabFootCell">${t > 0 ? formatEuro(t) : ""}</td>`
        })
        .join("")
    foot.innerHTML = `<tr><td class="mDivTabMes mDivTabFootCell">Total</td>${footCells}<td class="mDivTabTotal mDivTabFootCell">${formatEuro(grandTotal)}</td></tr>`
}

/** Hueco entre segmentos de una barra apilada (px). */
const M_SEG_GAP = 2

/** Traza (sin rellenar) un rectángulo de esquinas redondeadas en el canvas. */
function mDibujarRectRedondeado(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2)
    ctx.beginPath()
    ctx.moveTo(x + r, y)
    ctx.lineTo(x + w - r, y)
    ctx.quadraticCurveTo(x + w, y, x + w, y + r)
    ctx.lineTo(x + w, y + h - r)
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h)
    ctx.lineTo(x + r, y + h)
    ctx.quadraticCurveTo(x, y + h, x, y + h - r)
    ctx.lineTo(x, y + r)
    ctx.quadraticCurveTo(x, y, x + r, y)
    ctx.closePath()
}

/**
 * Plugin de Chart.js que pinta cada segmento de unas barras apiladas como un
 * bloque redondeado del color de su serie (`dataset._color`), separado del de
 * abajo, con el nombre de la serie dentro si cabe. Las series deben llevar
 * backgroundColor "transparent": el color lo pone el plugin. Sacado del gráfico
 * mensual de dividendos para compartirlo con los de gastos e ingresos.
 *
 * @param {string} [id] Id del plugin.
 * @param {{minCaracteres?: number}} [opciones] minCaracteres: si el nombre
 *     recortado se queda en menos letras, el segmento va sin nombre (en barras
 *     estrechas «Co…» no dice nada y tapa el color).
 * @returns {object} Plugin inline para la opción `plugins` del gráfico.
 */
function mPluginSegmentosApilados(id = "divMensualLabels", { minCaracteres = 0 } = {}) {
    return {
        id,
        afterDatasetsDraw(chart) {
            const ctx = chart.ctx
            ctx.save()

            // Clip to plot area only
            const { top, bottom, left, right } = chart.chartArea
            ctx.beginPath()
            ctx.rect(left, top, right - left, bottom - top)
            ctx.clip()

            chart.data.datasets.forEach((dataset, di) => {
                const meta = chart.getDatasetMeta(di)
                if (meta.hidden) return

                meta.data.forEach((bar, j) => {
                    const val = dataset.data[j]
                    if (!val || val <= 0) return
                    // Con el apilado por orden (mDatasetsPorOrden) cada mes trae su nombre y su color.
                    const color = dataset._colors?.[j] || dataset._color || "#888"
                    const nombre = dataset._labels?.[j] ?? dataset.label

                    const rawH = Math.abs(bar.height)
                    const barW = bar.width || 40
                    const segTop = Math.min(bar.y, bar.base)
                    const w = barW - 2
                    const x = bar.x - barW / 2 + 1
                    const dY = segTop + M_SEG_GAP
                    const dH = Math.max(rawH - M_SEG_GAP - 1, 2)

                    ctx.fillStyle = color + "ee"
                    mDibujarRectRedondeado(ctx, x, dY, w, dH, 5)
                    ctx.fill()

                    if (dH < 14) return
                    const fontSize = dH >= 40 ? 12 : dH >= 26 ? 10 : 8
                    ctx.font = `bold ${fontSize}px sans-serif`
                    ctx.textAlign = "center"
                    ctx.textBaseline = "middle"

                    const maxW = w - 8
                    let txt = nombre
                    if (ctx.measureText(txt).width > maxW) {
                        txt = nombre.split(/[\s&]+/)[0]
                        if (ctx.measureText(txt).width > maxW) {
                            while (txt.length > 2 && ctx.measureText(txt + "…").width > maxW) txt = txt.slice(0, -1)
                            if (txt.length < minCaracteres) return
                            txt += "…"
                        }
                    }

                    ctx.shadowColor = "rgba(0,0,0,0.8)"
                    ctx.shadowBlur = 4
                    ctx.fillStyle = "#ffffff"
                    ctx.fillText(txt, bar.x, dY + dH / 2)
                    ctx.shadowBlur = 0
                })
            })

            ctx.restore()
        }
    }
}

/**
 * Día del mes de una fecha «dd-mm-aaaa», «dd-mmm-aa» o «aaaa-mm-dd».
 *
 * @param {string} fecha Fecha tal como se guarda.
 * @returns {number|null} Día (1-31) o null si no se reconoce.
 */
function mDiaDeFecha(fecha) {
    const partes = String(fecha || "")
        .trim()
        .split(/[-/]/)
    if (partes.length !== 3) return null
    const dia = parseInt(partes[0].length === 4 ? partes[2] : partes[0], 10)
    return dia >= 1 && dia <= 31 ? dia : null
}

/**
 * Clave para apilar por fecha: el día manda y, a igual día, lo apuntado antes.
 * Sin día reconocible va después de todo lo fechado del mes.
 *
 * @param {number|null} dia Día del mes.
 * @param {number} posicion Orden en que se apuntó dentro del mes.
 * @returns {number}
 */
function mClaveOrden(dia, posicion) {
    return (dia || 32) * 10000 + posicion
}

/**
 * Reparte categorías mensuales en datasets «por posición» para que cada mes se
 * apile en su propio orden: el dataset k es el k-ésimo bloque desde abajo de
 * cada mes. Chart.js apila los datasets en el mismo orden en todos los meses,
 * así que con un dataset por categoría no se podía poner abajo lo primero de
 * cada mes. Cada dataset lleva el nombre, el color y el detalle de cada mes en
 * `_labels`, `_colors` y `_detalles`.
 *
 * @param {{label: string, color: string, data: number[], orden: number[], detalles?: any[]}[]} categorias
 *     orden: clave de cada mes; la menor va abajo.
 * @param {Set<string>} [ocultas] Categorías quitadas desde la leyenda.
 * @param {string} [stack] Grupo de apilado de Chart.js.
 * @returns {object[]} Datasets de Chart.js.
 */
function mDatasetsPorOrden(categorias, ocultas = new Set(), stack = "total") {
    const meses = Math.max(0, ...categorias.map((c) => c.data.length))
    const porMes = Array.from({ length: meses }, (_, j) =>
        categorias
            .filter((c) => !ocultas.has(c.label) && c.data[j] > 0)
            .sort((a, b) => (a.orden?.[j] ?? Infinity) - (b.orden?.[j] ?? Infinity))
    )
    const posiciones = Math.max(0, ...porMes.map((lista) => lista.length))
    return Array.from({ length: posiciones }, (_, k) => ({
        label: `Bloque ${k + 1}`,
        data: porMes.map((lista, j) => lista[k]?.data[j] || 0),
        backgroundColor: "transparent",
        borderWidth: 0,
        stack,
        _labels: porMes.map((lista) => lista[k]?.label ?? ""),
        _colors: porMes.map((lista) => lista[k]?.color ?? ""),
        _detalles: porMes.map((lista, j) => lista[k]?.detalles?.[j])
    }))
}

/**
 * Bloques de un mes de arriba abajo, como se ven en la columna.
 *
 * @param {object} chart Gráfico de barras apiladas.
 * @param {number} mes Índice del mes.
 * @returns {{label: string, color: string, valor: number}[]}
 */
function mFilasDelMes(chart, mes) {
    return chart.data.datasets
        .map((ds, di) => ({
            label: ds._labels?.[mes] ?? ds.label,
            color: ds._colors?.[mes] || ds._color,
            valor: chart.getDatasetMeta(di).hidden ? 0 : ds.data[mes] || 0
        }))
        .filter((f) => f.valor > 0)
        .reverse()
}

/**
 * Leyenda de Chart.js con una entrada por categoría (no por dataset, que con el
 * apilado por orden son posiciones). Pulsarla quita o devuelve la categoría y
 * rehace los datasets.
 *
 * @param {object[]} categorias Las mismas que se pasan a mDatasetsPorOrden.
 * @param {Set<string>} ocultas Categorías quitadas; se modifica al pulsar.
 * @param {{color?: string, padding?: number, boxWidth?: number, stack?: string}} [estilo]
 * @returns {object} Opción `plugins.legend`.
 */
function mLeyendaPorCategorias(categorias, ocultas, { color = "#ccd6f6", padding = 10, boxWidth = 11, stack } = {}) {
    return {
        position: "top",
        labels: {
            color,
            font: { size: 11 },
            padding,
            boxWidth,
            generateLabels: () =>
                categorias.map((c, i) => ({
                    text: c.label,
                    fillStyle: `${c.color}ee`,
                    strokeStyle: c.color,
                    fontColor: color,
                    lineWidth: 1,
                    hidden: ocultas.has(c.label),
                    index: i
                }))
        },
        onClick: (_e, item, legend) => {
            const { label } = categorias[item.index]
            if (ocultas.has(label)) ocultas.delete(label)
            else ocultas.add(label)
            legend.chart.data.datasets = mDatasetsPorOrden(categorias, ocultas, stack)
            legend.chart.update()
        }
    }
}

/**
 * Barras mensuales apiladas por categoría, con el aspecto del gráfico mensual
 * de dividendos: cada categoría es un bloque de su color con su nombre dentro,
 * apilado por fecha (lo primero del mes abajo, lo último arriba), la leyenda
 * arriba (pulsarla quita la categoría) y, al pasar por el mes, el panel con sus
 * bloques en el mismo orden que la columna.
 *
 * @param {string} chartId Id del canvas.
 * @param {string[]} labels Etiquetas de los meses.
 * @param {{label: string, data: number[], orden: number[], color: string}[]} categorias
 *     `color` en #rrggbb; `orden`, la clave de cada mes (mClaveOrden).
 * @param {{alPulsar?: (categoria: string, mes: number) => void}} [opciones]
 *     alPulsar: qué hacer al pulsar un bloque.
 */
function mDibujarBarrasApiladas(chartId, labels, categorias, { alPulsar } = {}) {
    const ocultas = new Set()
    mCreateChart(chartId, {
        type: "bar",
        data: { labels, datasets: mDatasetsPorOrden(categorias, ocultas) },
        plugins: [mPluginSegmentosApilados(`${chartId}Segmentos`, { minCaracteres: 4 })],
        options: {
            ...M_CHART_DEFAULTS,
            onClick: (event, _elements, chart) => {
                if (!alPulsar) return
                const [bloque] = chart.getElementsAtEventForMode(event, "nearest", { intersect: true }, false)
                if (!bloque) return
                const categoria = chart.data.datasets[bloque.datasetIndex]._labels[bloque.index]
                if (categoria) alPulsar(categoria, bloque.index)
            },
            scales: {
                // Mismos ejes que tenían las barras simples de gastos e ingresos.
                x: { ...mAxisY(11), stacked: true },
                // Margen sobre la barra más alta: sin él, el mes mayor toca el techo del gráfico.
                y: { ...mAxisX(), stacked: true, grace: "8%" }
            },
            plugins: {
                ...M_CHART_DEFAULTS.plugins,
                legend: mLeyendaPorCategorias(categorias, ocultas),
                // El desglose lo enseña el panel del mes (mActivarPanelPorMes).
                tooltip: { enabled: false }
            },
            barPercentage: 0.75,
            categoryPercentage: 0.8
        }
    })
    mActivarPanelPorMes(chartId, { panelId: `${chartId}Tip` })
    const canvas = document.getElementById(chartId)
    if (canvas) canvas.style.cursor = alPulsar ? "pointer" : ""
}

/**
 * Enseña el panel del mes al pasar el cursor por su columna (o solo por su
 * etiqueta, con soloEje). Se enlaza una vez por canvas y lee el gráfico vivo en
 * cada movimiento, porque al cambiar de año se crea otro sobre el mismo canvas.
 *
 * @param {string} chartId Id del canvas.
 * @param {{panelId: string, soloEje?: boolean}} opciones panelId: id del panel;
 *     soloEje: solo en la franja de las etiquetas de los meses.
 */
function mActivarPanelPorMes(chartId, { panelId, soloEje = false }) {
    const canvas = document.getElementById(chartId)
    if (!canvas || canvas.dataset.panelMes) return
    canvas.dataset.panelMes = "true"
    const ocultar = () => {
        const panel = document.getElementById(panelId)
        if (panel) panel.style.display = "none"
    }

    canvas.addEventListener("mousemove", (e) => {
        const chart = _metricasCharts[chartId]
        if (!chart) return
        const area = chart.chartArea
        const rect = canvas.getBoundingClientRect()
        const mx = e.clientX - rect.left
        const my = e.clientY - rect.top
        const arriba = soloEje ? area.bottom : area.top
        if (my < arriba || my > rect.height || mx < area.left || mx > area.right) {
            ocultar()
            return
        }
        const mes = mMesMasCercano(chart, mx)
        const html = mes < 0 ? "" : mHtmlPanelMes(chart.data.labels[mes], mFilasDelMes(chart, mes))
        if (!html) {
            ocultar()
            return
        }
        const panel = mPanelMes(panelId)
        panel.innerHTML = html
        mMostrarPanelMes(panel, e.clientX, e.clientY)
    })
    canvas.addEventListener("mouseleave", ocultar)
}

/**
 * Mes cuya columna queda más cerca de la x dada.
 *
 * @param {object} chart Gráfico de barras.
 * @param {number} x Posición en el canvas.
 * @returns {number} Índice del mes, o -1 si cae entre columnas lejos de todas.
 */
function mMesMasCercano(chart, x) {
    const escala = chart.scales.x
    const meses = chart.data.labels.length
    let mejor = -1
    let distancia = Infinity
    for (let i = 0; i < meses; i++) {
        const d = Math.abs(x - escala.getPixelForValue(i))
        if (d < distancia) {
            distancia = d
            mejor = i
        }
    }
    const area = chart.chartArea
    return distancia > (area.right - area.left) / (meses + 2) ? -1 : mejor
}

/**
 * Panel flotante (uno por id, reutilizado) para el desglose de un mes.
 *
 * @param {string} id Id del elemento.
 * @returns {HTMLElement}
 */
function mPanelMes(id) {
    let panel = document.getElementById(id)
    if (!panel) {
        panel = document.createElement("div")
        panel.id = id
        panel.style.cssText =
            "position:fixed;z-index:9999;pointer-events:none;background:#0f1724;border:1px solid #273246;border-radius:8px;padding:10px 14px;font-size:12px;color:#e5edf9;min-width:180px;box-shadow:0 4px 20px rgba(0,0,0,0.6);display:none;"
        document.body.appendChild(panel)
    }
    return panel
}

/**
 * HTML del desglose de un mes: título con el total y una fila por categoría
 * (color, nombre, importe y porcentaje), en el orden dado: el de la columna,
 * de arriba abajo.
 *
 * @param {string} etiqueta Mes («Ene»...).
 * @param {{label: string, color: string, valor: number}[]} filas Categorías del mes.
 * @returns {string} Vacío si el mes no suma nada.
 */
function mHtmlPanelMes(etiqueta, filas) {
    const conValor = filas.filter((f) => f.valor > 0)
    const total = conValor.reduce((s, f) => s + f.valor, 0)
    if (total <= 0) return ""
    const lineas = conValor
        .map((f) => {
            const pct = ((f.valor / total) * 100).toFixed(1)
            const color = `${f.color || "#888"}ee`
            return (
                `<div style="display:flex;align-items:center;gap:7px;margin-top:5px">` +
                `<span style="width:10px;height:10px;border-radius:3px;background:${escapeHtml(color)};flex-shrink:0"></span>` +
                `<span style="flex:1">${escapeHtml(f.label)}</span>` +
                `<span style="font-weight:600;margin-left:8px">${formatEuro(f.valor)}</span>` +
                `<span style="color:#94a3b8;min-width:44px;text-align:right">${pct}%</span>` +
                `</div>`
            )
        })
        .join("")
    return (
        `<div style="font-weight:700;font-size:13px;margin-bottom:4px;border-bottom:1px solid #273246;padding-bottom:6px">` +
        `${escapeHtml(etiqueta)} · <span style="color:#3b82f6">${formatEuro(total)}</span></div>${lineas}`
    )
}

/**
 * Muestra el panel junto al punto dado sin salirse de la ventana: a la derecha
 * si cabe, si no a la izquierda, y centrado en vertical.
 *
 * @param {HTMLElement} panel Panel ya relleno.
 * @param {number} x Coordenada X en la ventana.
 * @param {number} y Coordenada Y en la ventana.
 */
function mMostrarPanelMes(panel, x, y) {
    panel.style.display = "block"
    const ancho = panel.offsetWidth || 200
    const alto = panel.offsetHeight || 100
    let left = x + 14
    let top = y - alto / 2
    if (left + ancho > window.innerWidth - 8) left = x - ancho - 14
    if (top < 8) top = 8
    if (top + alto > window.innerHeight - 8) top = window.innerHeight - alto - 8
    panel.style.left = `${left}px`
    panel.style.top = `${top}px`
}

function mDrawDivMensualChart(rows, year, dYear, dMonth, colorMap = {}) {
    const yearRows = rows.filter((r) => dYear(r.fecha) === year)
    const stocks = [...new Set(yearRows.map((r) => r.instrumento || "Desconocido"))].sort()

    const monthData = {}
    const monthDetails = {}
    const monthOrden = {}
    stocks.forEach((s) => {
        monthData[s] = Array(12).fill(0)
        monthDetails[s] = Array.from({ length: 12 }, () => ({ acciones: 0, impuestos: 0, xAccionStr: "" }))
        monthOrden[s] = Array(12).fill(Infinity)
    })
    yearRows.forEach((r, posicion) => {
        const m = dMonth(r.fecha)
        if (m < 0 || m > 11) return
        const name = r.instrumento || "Desconocido"
        monthData[name][m] += parseEuroNumber(r.total || "")
        monthDetails[name][m].acciones += parseFloat(String(r.acciones || "").replace(",", ".")) || 0
        monthDetails[name][m].impuestos += parseEuroNumber(r.impuestos || "")
        if (r.dividendoAccion) monthDetails[name][m].xAccionStr = String(r.dividendoAccion).trim()
        // El primer cobro del mes queda abajo y el último arriba.
        monthOrden[name][m] = Math.min(monthOrden[name][m], mClaveOrden(mDiaDeFecha(r.fecha), posicion))
    })

    const labels = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"]
    const categorias = stocks.map((s) => ({
        label: s,
        color: colorMap[s] || mPaletteForName(s),
        data: monthData[s],
        orden: monthOrden[s],
        detalles: monthDetails[s]
    }))
    const ocultas = new Set()
    const datasets = mDatasetsPorOrden(categorias, ocultas, "div")

    // Tooltip centrado en el segmento y pegado a su columna: a la derecha en la primera
    // mitad del año y a la izquierda en la segunda, para que en los últimos meses no se
    // salga del gráfico y acabe tapando la propia columna.
    if (window.Chart && !Chart.Tooltip.positioners.segCenter) {
        Chart.Tooltip.positioners.segCenter = function (elements, _eventPos) {
            if (!elements.length) return false
            const el = elements[0].element
            const cx = el.x
            const cy = (el.y + el.base) / 2
            const { left, right } = this.chart.chartArea
            const aLaDerecha = cx <= (left + right) / 2
            const medioAncho = (el.width || 40) / 2
            return {
                x: aLaDerecha ? cx + medioAncho : cx - medioAncho,
                y: cy,
                xAlign: aLaDerecha ? "left" : "right"
            }
        }
    }

    mCreateChart("mChartDivMensual", {
        type: "bar",
        data: { labels, datasets },
        plugins: [mPluginSegmentosApilados()],
        options: {
            ...M_CHART_DEFAULTS,
            scales: {
                x: { ...mAxisX(), stacked: true },
                y: {
                    stacked: true,
                    ticks: { color: "#ccd6f6", callback: (v) => formatEuro(v) },
                    grid: { color: "rgba(255,255,255,0.06)" }
                }
            },
            plugins: {
                ...M_CHART_DEFAULTS.plugins,
                legend: mLeyendaPorCategorias(categorias, ocultas, {
                    color: "#ffffff",
                    padding: 12,
                    boxWidth: 12,
                    stack: "div"
                }),
                tooltip: {
                    position: "segCenter",
                    yAlign: "center",
                    callbacks: {
                        title: (items) => {
                            if (!items.length) return ""
                            const tp = items[0].chart.tooltip.dataPoints || items
                            const total = tp.filter((i) => i.raw > 0).reduce((s, i) => s + i.raw, 0)
                            return `${items[0].label}  ·  Total: ${formatEuro(total)}`
                        },
                        label: (c) => {
                            if (c.raw <= 0) return null
                            const det = c.dataset._detalles?.[c.dataIndex] || {}
                            const acc = det.acciones || 0
                            const imp = det.impuestos || 0
                            const lines = [` ${c.dataset._labels[c.dataIndex]}: ${formatEuro(c.raw)}`]
                            if (acc > 0) lines.push(`   Acciones: ${acc % 1 === 0 ? acc : acc.toFixed(4)}`)
                            if (imp > 0) lines.push(`   Impuestos: ${formatEuro(imp)}`)
                            if (det.xAccionStr) lines.push(`   Total/acción: ${det.xAccionStr}`)
                            return lines
                        },
                        labelColor: (c) => ({
                            borderColor: c.dataset._colors[c.dataIndex] || "#888",
                            backgroundColor: (c.dataset._colors[c.dataIndex] || "#888") + "ee"
                        })
                    }
                }
            },
            barPercentage: 0.75,
            categoryPercentage: 0.8
        }
    })

    // Al pasar por la etiqueta del mes, el panel con sus cobros en el orden de la columna.
    mActivarPanelPorMes("mChartDivMensual", { panelId: "mDivMensualAxisTip", soloEje: true })
}

// ── bonos charts ───────────────────────────────────────────────────────────

function mRenderBonosTipos(bonos) {
    const section = document.getElementById("mSectionBonos")
    if (!bonos.length) {
        if (section) section.classList.add("hidden")
        return
    }
    if (section) section.classList.remove("hidden")

    const GUB_COLOR = "#9b59b6"
    const CORP_COLOR = "#c39bd3"

    const gubNeto = bonos
        .filter((r) => r.tipo === "gubernamental")
        .reduce((s, r) => s + parseEuroNumber(r.interesAcumulado || "") - parseEuroNumber(r.impuestos || ""), 0)
    const corpNeto = bonos
        .filter((r) => r.tipo === "corporativo")
        .reduce((s, r) => s + parseEuroNumber(r.interesAcumulado || "") - parseEuroNumber(r.impuestos || ""), 0)
    const total = gubNeto + corpNeto

    const bonosLabels = ["Gubernamentales", "Corporativos"]
    const bonosValues = [Math.max(0, gubNeto), Math.max(0, corpNeto)]
    const bonosColors = [GUB_COLOR + "cc", CORP_COLOR + "cc"]
    mCreateChart("mChartBonosTipos", {
        type: "doughnut",
        data: {
            labels: bonosLabels,
            datasets: [
                {
                    data: bonosValues,
                    backgroundColor: bonosColors,
                    borderColor: "#0b1120",
                    borderWidth: 3,
                    hoverOffset: 10
                }
            ]
        },
        plugins: [mDonutTotalPlugin()],
        options: {
            ...M_CHART_DEFAULTS,
            cutout: "60%",
            plugins: {
                ...M_CHART_DEFAULTS.plugins,
                legend: { display: false },
                tooltip: { callbacks: { label: (c) => mGridTooltip(c.label, c.raw, total) } }
            }
        }
    })
    mRenderDonutLeyenda("mChartBonosTipos", bonosLabels, bonosColors, bonosValues, bonosValues[0] + bonosValues[1])
}

function mRenderBonosInst(bonos) {
    if (!bonos.length) return

    const map = {}
    bonos.forEach((r) => {
        const name = r.instrumento || "Sin nombre"
        const neto = parseEuroNumber(r.interesAcumulado || "") - parseEuroNumber(r.impuestos || "")
        map[name] = (map[name] || 0) + neto
    })

    const sorted = Object.entries(map).sort((a, b) => b[1] - a[1])
    const labels = sorted.map(([name]) => name)
    const values = sorted.map(([, v]) => v)
    const colors = values.map((v) => (v >= 0 ? "#9b59b6bb" : "#e74c3cbb"))
    const borders = values.map((v) => (v >= 0 ? "#9b59b6" : "#e74c3c"))

    mAjustarAltoConScroll("mChartBonosInstWrap", sorted.length, 36, 180)

    mCreateChart("mChartBonosInst", {
        type: "bar",
        data: {
            labels,
            datasets: [
                {
                    label: "Interés neto (€)",
                    data: values,
                    backgroundColor: colors,
                    borderColor: borders,
                    borderWidth: 1,
                    borderRadius: 4
                }
            ]
        },
        options: {
            ...M_CHART_DEFAULTS,
            indexAxis: "y",
            plugins: {
                ...M_CHART_DEFAULTS.plugins,
                legend: { display: false },
                tooltip: { callbacks: { label: (c) => ` ${formatEuro(c.raw)}` } }
            },
            scales: { x: mAxisX(), y: mAxisY(12) }
        }
    })
}

// ── renta fija charts ──────────────────────────────────────────────────────

function mRenderRentaFijaTipos(rentaFija) {
    const section = document.getElementById("mSectionRentaFija")
    if (!rentaFija.length) {
        if (section) section.classList.add("hidden")
        return
    }
    if (section) section.classList.remove("hidden")

    const total = rentaFija.reduce(
        (s, r) => s + parseEuroNumber(r.interesAcumulado || "") - parseEuroNumber(r.impuestos || ""),
        0
    )

    const rfLabels = ["Interés Fijo"]
    const rfValues = [Math.max(0, total)]
    const rfColors = ["#00bcd4cc"]
    mCreateChart("mChartRfTipos", {
        type: "doughnut",
        data: {
            labels: rfLabels,
            datasets: [
                {
                    data: rfValues,
                    backgroundColor: rfColors,
                    borderColor: "#0b1120",
                    borderWidth: 3,
                    hoverOffset: 10
                }
            ]
        },
        plugins: [mDonutTotalPlugin()],
        options: {
            ...M_CHART_DEFAULTS,
            cutout: "60%",
            plugins: {
                ...M_CHART_DEFAULTS.plugins,
                legend: { display: false },
                tooltip: { callbacks: { label: (c) => mGridTooltip(c.label, c.raw, total) } }
            }
        }
    })
    mRenderDonutLeyenda("mChartRfTipos", rfLabels, rfColors, rfValues, rfValues[0])
}

function mRenderRentaFijaInst(rentaFija) {
    if (!rentaFija.length) return
    const map = {}
    rentaFija.forEach((r) => {
        const name = r.instrumento || "Sin nombre"
        const neto = parseEuroNumber(r.interesAcumulado || "") - parseEuroNumber(r.impuestos || "")
        map[name] = (map[name] || 0) + neto
    })
    const sorted = Object.entries(map).sort((a, b) => b[1] - a[1])
    const labels = sorted.map(([name]) => name)
    const values = sorted.map(([, v]) => v)
    const colors = values.map((v) => (v >= 0 ? "#00bcd4bb" : "#e74c3cbb"))
    const borders = values.map((v) => (v >= 0 ? "#00bcd4" : "#e74c3c"))

    mAjustarAltoConScroll("mChartRfInstWrap", sorted.length, 36, 180)

    mCreateChart("mChartRfInst", {
        type: "bar",
        data: {
            labels,
            datasets: [
                {
                    label: "Interés neto (€)",
                    data: values,
                    backgroundColor: colors,
                    borderColor: borders,
                    borderWidth: 1,
                    borderRadius: 4
                }
            ]
        },
        options: {
            ...M_CHART_DEFAULTS,
            indexAxis: "y",
            plugins: {
                ...M_CHART_DEFAULTS.plugins,
                legend: { display: false },
                tooltip: { callbacks: { label: (c) => ` ${formatEuro(c.raw)}` } }
            },
            scales: { x: mAxisX(), y: mAxisY(12) }
        }
    })
}
