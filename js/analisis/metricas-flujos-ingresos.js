// Análisis > Métricas: gráficos de ingresos e intereses mensuales.
//
// Trozo de js/analisis/metricas-flujos.js. Comparte con el resto de metricas-flujos-*.js el
// ámbito global y se carga detrás de metricas-flujos.js, en el orden de index.html.

// ── ingresos charts ────────────────────────────────────────────────────────

const M_ING_KEYS = [
    "enero",
    "febrero",
    "marzo",
    "abril",
    "mayo",
    "junio",
    "julio",
    "agosto",
    "septiembre",
    "octubre",
    "noviembre",
    "diciembre"
]
const M_ING_LABELS = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"]

function mComputeIngresosMonthly(ingresosYearData) {
    const totals = Object.fromEntries(M_ING_KEYS.map((k) => [k, 0]))
    ;(ingresosYearData?.recurrentes || []).forEach((row) => {
        M_ING_KEYS.forEach((k) => {
            totals[k] += parseEuroNumber(row.meses?.[k] || "")
        })
    })
    M_ING_KEYS.forEach((k) => {
        ;(ingresosYearData?.months?.[k]?.rows || []).forEach((row) => {
            totals[k] += parseEuroNumber(row.cantidad || "")
        })
    })
    return totals
}

function mComputeIngresosTipo(ingresosYearData, monthKey) {
    const totals = {}
    if (monthKey === "all") {
        ;(ingresosYearData?.recurrentes || []).forEach((row) => {
            const nombre = (row.nombre || "Recurrentes").trim()
            const sub = M_ING_KEYS.reduce((s, k) => s + parseEuroNumber(row.meses?.[k] || ""), 0)
            if (sub > 0) totals[nombre] = (totals[nombre] || 0) + sub
        })
        M_ING_KEYS.forEach((k) => {
            ;(ingresosYearData?.months?.[k]?.rows || []).forEach((row) => {
                const tipo = (row.tipo || "Sin tipo").trim()
                const val = parseEuroNumber(row.cantidad || "")
                if (val > 0) totals[tipo] = (totals[tipo] || 0) + val
            })
        })
    } else {
        ;(ingresosYearData?.recurrentes || []).forEach((row) => {
            const nombre = (row.nombre || "Recurrentes").trim()
            const val = parseEuroNumber(row.meses?.[monthKey] || "")
            if (val > 0) totals[nombre] = (totals[nombre] || 0) + val
        })
        ;(ingresosYearData?.months?.[monthKey]?.rows || []).forEach((row) => {
            const tipo = (row.tipo || "Sin tipo").trim()
            const val = parseEuroNumber(row.cantidad || "")
            if (val > 0) totals[tipo] = (totals[tipo] || 0) + val
        })
    }
    return totals
}

/**
 * Abre la tabla con los ingresos de una categoría del donut, respetando el mes elegido.
 *
 * Las categorías del donut son los nombres de los ingresos recurrentes y el
 * tipo de cada movimiento suelto, igual que en mComputeIngresosTipo.
 *
 * @param {object|null} ingresosYearData Ingresos del año.
 * @param {string} tipoLabel Categoría pulsada.
 * @param {string[]} [monthScope] Meses a listar; por defecto, los de la vista del donut.
 * @param {string} [sufijoTitulo] Texto que se añade al título (el mes pulsado en las barras).
 */
function mAbrirIngresosTipoPopup(
    ingresosYearData,
    tipoLabel,
    monthScope = _metricasIngresosMonth === "all" ? M_ING_KEYS : [_metricasIngresosMonth],
    sufijoTitulo = ""
) {
    const rows = []
    const etiquetaMes = (mk) => M_ING_LABELS[M_ING_KEYS.indexOf(mk)] || mk

    ;(ingresosYearData?.recurrentes || []).forEach((rec) => {
        if ((rec.nombre || "Recurrentes").trim() !== tipoLabel) return
        monthScope.forEach((mk) => {
            const val = parseEuroNumber(rec.meses?.[mk] || "")
            if (val > 0)
                rows.push({
                    fecha: "—",
                    mes: etiquetaMes(mk),
                    nombre: rec.nombre || "—",
                    cuenta: nombreDeCuenta(rec.cuentasCobro?.[mk] || rec.cuenta),
                    cantidad: val
                })
        })
    })
    monthScope.forEach((mk) => {
        ;(ingresosYearData?.months?.[mk]?.rows || []).forEach((r) => {
            const val = parseEuroNumber(r.cantidad || "")
            if ((r.tipo || "Sin tipo").trim() !== tipoLabel || val <= 0) return
            rows.push({
                fecha: r.fecha || "—",
                mes: etiquetaMes(mk),
                nombre: r.nombre || "—",
                cuenta: nombreDeCuenta(r.cuenta),
                cantidad: val
            })
        })
    })

    mAbrirPopupTipo(`Ingresos · ${tipoLabel}${sufijoTitulo}`, rows)
}

/**
 * Ingreso de cada categoría en cada mes, para las barras apiladas. Las
 * categorías son las del donut (mComputeIngresosTipo): el nombre de cada
 * recurrente y el tipo de cada movimiento suelto; solo cuentan importes positivos.
 *
 * @param {object|null} ingresosYearData Ingresos del año.
 * @returns {{label: string, data: number[], orden: number[]}[]} De mayor a
 *     menor ingreso anual, en el mismo orden que el donut con «Todos».
 *     orden: clave de cada mes para apilar por fecha (el primer movimiento de la
 *     categoría en el mes; los recurrentes, por su día de cobro).
 */
function mIngresosMesPorTipo(ingresosYearData) {
    const porTipo = {}
    const sumar = (tipo, indice, valor, clave) => {
        if (!(valor > 0)) return
        if (!porTipo[tipo]) {
            porTipo[tipo] = { data: Array(M_ING_KEYS.length).fill(0), orden: Array(M_ING_KEYS.length).fill(Infinity) }
        }
        porTipo[tipo].data[indice] += valor
        porTipo[tipo].orden[indice] = Math.min(porTipo[tipo].orden[indice], clave)
    }
    M_ING_KEYS.forEach((mk, i) => {
        const filas = ingresosYearData?.months?.[mk]?.rows || []
        ;(ingresosYearData?.recurrentes || []).forEach((row, posicion) => {
            const clave = mClaveOrden(parseInt(row.diaCobro, 10) || null, filas.length + posicion)
            sumar((row.nombre || "Recurrentes").trim(), i, parseEuroNumber(row.meses?.[mk] || ""), clave)
        })
        filas.forEach((row, posicion) => {
            const clave = mClaveOrden(mDiaDeFecha(row.fecha), posicion)
            sumar((row.tipo || "Sin tipo").trim(), i, parseEuroNumber(row.cantidad || ""), clave)
        })
    })
    const totalDe = (data) => data.reduce((s, v) => s + v, 0)
    return Object.entries(porTipo)
        .sort((a, b) => totalDe(b[1].data) - totalDe(a[1].data))
        .map(([label, serie]) => ({
            label,
            data: serie.data.map((v) => Math.round(v * 100) / 100),
            orden: serie.orden
        }))
}

function mRenderIngresosCharts(ingresosYearData) {
    const totalTipo = mComputeIngresosTipo(ingresosYearData, _metricasIngresosMonth)

    const mesWrap = document.getElementById("mChartIngresosMesWrap")
    // La leyenda de categorías va arriba: algo más de alto para que las barras no encojan.
    if (mesWrap) mesWrap.style.height = "330px"

    // Cada mes, apilado por categoría como el gráfico mensual de dividendos. El
    // color de cada categoría es el que tiene en el donut con «Todos» (mismo orden).
    const series = mIngresosMesPorTipo(ingresosYearData).map((serie, i) => ({
        ...serie,
        color: M_PALETTE[i % M_PALETTE.length]
    }))
    mDibujarBarrasApiladas("mChartIngresosMes", M_ING_LABELS, series, {
        alPulsar: (categoria, mes) =>
            mAbrirIngresosTipoPopup(ingresosYearData, categoria, [M_ING_KEYS[mes]], ` — ${M_ING_LABELS[mes]}`)
    })

    const tipoEntries = Object.entries(totalTipo).sort((a, b) => b[1] - a[1])
    if (tipoEntries.length) {
        const tipoLabels = tipoEntries.map(([k]) => k)
        const tipoValues = tipoEntries.map(([, v]) => v)
        const tipoColors = tipoLabels.map((_, i) => M_PALETTE[i % M_PALETTE.length])
        const tipoTotal = tipoValues.reduce((a, b) => a + b, 0)
        mCreateChart("mChartIngresosTipo", {
            type: "doughnut",
            data: {
                labels: tipoLabels,
                datasets: [
                    {
                        data: tipoValues,
                        backgroundColor: tipoColors,
                        borderColor: "#0b1120",
                        borderWidth: 2,
                        hoverOffset: 10
                    }
                ]
            },
            options: {
                ...M_CHART_DEFAULTS,
                cutout: "55%",
                onClick: (_e, elements) => {
                    if (!elements.length) return
                    mAbrirIngresosTipoPopup(ingresosYearData, tipoLabels[elements[0].index])
                },
                plugins: {
                    ...M_CHART_DEFAULTS.plugins,
                    legend: { display: false },
                    tooltip: { callbacks: { label: (c) => mGridTooltip(c.label, c.raw, tipoTotal) } }
                }
            },
            plugins: [mDonutTotalPlugin()]
        })
        mRenderDonutLeyenda("mChartIngresosTipo", tipoLabels, tipoColors, tipoValues, tipoTotal)
        const canvasTipo = document.getElementById("mChartIngresosTipo")
        if (canvasTipo) canvasTipo.style.cursor = "pointer"
    } else {
        mDestroyChart("mChartIngresosTipo")
        mRenderDonutLeyenda("mChartIngresosTipo", [], [], [], 0)
    }

    mEqualizeChartRowHeights()
}

function mRenderIngresosSection(ingresosYearsList, ingresosYearData) {
    const section = document.getElementById("mSectionIngresos")
    const ingresosKpiRow = document.querySelector(".metricasKpiRow[data-mcat='ingresos']")
    if (!ingresosYearsList.length || !ingresosYearData) {
        if (section) section.classList.add("hidden")
        if (ingresosKpiRow) ingresosKpiRow.style.display = "none"
        return
    }
    if (section) section.classList.remove("hidden")
    if (ingresosKpiRow) ingresosKpiRow.style.display = ""

    const yearToggle = document.getElementById("mIngresosYearToggle")
    if (yearToggle && !yearToggle.dataset.bound) {
        yearToggle.dataset.bound = "true"
        yearToggle.innerHTML = ingresosYearsList
            .map(
                (y) =>
                    `<button class="mToggleBtn${String(y) === String(ingresosYearData.year) ? " active" : ""}" data-ingresosyear="${y}">${y}</button>`
            )
            .join("")
        yearToggle.addEventListener("click", async (e) => {
            const btn = e.target.closest("[data-ingresosyear]")
            if (!btn) return
            yearToggle.querySelectorAll(".mToggleBtn").forEach((b) => b.classList.remove("active"))
            btn.classList.add("active")
            _metricasIngresosMonth = "all"
            setChartPref("metricasIngresosMonth", _metricasIngresosMonth)
            setChartPref("metricasIngresosYear", btn.dataset.ingresosyear)
            const newData = await fetch(`/api/ingresos/${btn.dataset.ingresosyear}`)
                .then((r) => r.json())
                .catch(() => null)
            if (newData) {
                _metricasPayload.ingresosYearData = newData
                const mt = document.getElementById("mIngresosMonthToggle")
                if (mt) {
                    mt.dataset.bound = ""
                    mt.innerHTML = ""
                }
                mRenderIngresosSection(ingresosYearsList, newData)
                mRenderComparativa(_metricasPayload.ingresosYearData, _metricasPayload.gastosYearData)
            }
        })
    } else if (yearToggle) {
        yearToggle
            .querySelectorAll(".mToggleBtn")
            .forEach((b) => b.classList.toggle("active", b.dataset.ingresosyear === String(ingresosYearData.year)))
    }

    const monthToggle = document.getElementById("mIngresosMonthToggle")
    const tipoTitle = document.getElementById("mIngresosTipoTitle")
    if (monthToggle && !monthToggle.dataset.bound) {
        monthToggle.dataset.bound = "true"
        const allBtn = `<button class="mToggleBtn${_metricasIngresosMonth === "all" ? " active" : ""}" data-ingresosmonth="all">Todos</button>`
        const monthBtns = M_ING_KEYS.map(
            (k, i) =>
                `<button class="mToggleBtn${_metricasIngresosMonth === k ? " active" : ""}" data-ingresosmonth="${k}">${M_ING_LABELS[i]}</button>`
        ).join("")
        monthToggle.innerHTML = allBtn + monthBtns
        monthToggle.addEventListener("click", (e) => {
            const btn = e.target.closest("[data-ingresosmonth]")
            if (!btn) return
            monthToggle.querySelectorAll(".mToggleBtn").forEach((b) => b.classList.remove("active"))
            btn.classList.add("active")
            _metricasIngresosMonth = btn.dataset.ingresosmonth
            setChartPref("metricasIngresosMonth", _metricasIngresosMonth)
            if (tipoTitle)
                tipoTitle.textContent =
                    _metricasIngresosMonth === "all"
                        ? "Por tipo (anual)"
                        : `Por tipo — ${M_ING_LABELS[M_ING_KEYS.indexOf(_metricasIngresosMonth)] || _metricasIngresosMonth}`
            mRenderIngresosCharts(ingresosYearData)
        })
    } else if (monthToggle) {
        monthToggle
            .querySelectorAll(".mToggleBtn")
            .forEach((b) => b.classList.toggle("active", b.dataset.ingresosmonth === _metricasIngresosMonth))
    }

    if (tipoTitle)
        tipoTitle.textContent =
            _metricasIngresosMonth === "all"
                ? "Por tipo (anual)"
                : `Por tipo — ${M_ING_LABELS[M_ING_KEYS.indexOf(_metricasIngresosMonth)] || _metricasIngresosMonth}`
    mRenderIngresosCharts(ingresosYearData)
}

// ── intereses mensuales ────────────────────────────────────────────────────

let _metricasInteresesYear = getChartPref("metricasInteresesYear", null)

const _CUENTA_COLORS = [
    "#3a7bd5",
    "#2ecc71",
    "#e67e22",
    "#9b59b6",
    "#1abc9c",
    "#e74c3c",
    "#f39c12",
    "#00cec9",
    "#fd79a8",
    "#6c5ce7"
]

function intYear(fecha) {
    const p = String(fecha || "").split("-")
    const raw = p.length === 3 ? p[2] : p.length === 2 ? p[1] : null
    if (!raw) return null
    const yr = mParseShortYear(raw)
    return yr ? String(yr) : null
}
function intMonth(fecha) {
    const p = String(fecha || "").split("-")
    let s
    if (p.length === 3) s = p[1]
    else if (p.length === 2) s = p[0]
    else return -1
    const mon = mParseEsMonth(s) || parseInt(s)
    return mon >= 1 && mon <= 12 ? mon - 1 : -1
}

function mRenderInteresesSection(interesRows, cuentas) {
    const section = document.getElementById("mSectionIntereses")
    const rows = Array.isArray(interesRows) ? interesRows : []
    if (!rows.length) {
        if (section) section.classList.add("hidden")
        return
    }
    if (section) section.classList.remove("hidden")

    const years = [...new Set(rows.map((r) => intYear(r.fecha)).filter(Boolean))].sort((a, b) => Number(a) - Number(b))
    if (!_metricasInteresesYear || !years.includes(_metricasInteresesYear))
        _metricasInteresesYear = years[years.length - 1] || null

    const yearToggle = document.getElementById("mInteresesYearToggle")
    if (yearToggle) {
        yearToggle.innerHTML = ordenarAniosRecientesPrimero(years)
            .map(
                (y) =>
                    `<button class="mToggleBtn${y === _metricasInteresesYear ? " active" : ""}" data-intano="${y}">${y}</button>`
            )
            .join("")
        if (!yearToggle.dataset.bound) {
            yearToggle.dataset.bound = "true"
            yearToggle.addEventListener("click", (e) => {
                const btn = e.target.closest("[data-intano]")
                if (!btn) return
                yearToggle.querySelectorAll(".mToggleBtn").forEach((b) => b.classList.remove("active"))
                btn.classList.add("active")
                _metricasInteresesYear = btn.dataset.intano
                setChartPref("metricasInteresesYear", _metricasInteresesYear)
                mDrawInteresesChart(cuentas, _metricasInteresesYear)
            })
        }
    }

    mDrawInteresesChart(cuentas, _metricasInteresesYear)
}

function mDrawInteresesChart(cuentas, year) {
    const labels = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"]
    const cuentasList = Array.isArray(cuentas) && cuentas.length ? cuentas : []

    // Por mes: totales y desglose por cuenta
    const monthAcum = Array(12).fill(0)
    const monthNet = Array(12).fill(0)
    // desglose[mes] = [{ nombre, acum, neto }]
    const desglose = Array.from({ length: 12 }, () => [])

    cuentasList.forEach((cuenta) => {
        const cuentaRows = Array.isArray(cuenta.rows) ? cuenta.rows : []
        cuentaRows
            .filter((r) => intYear(r.fecha) === year)
            .forEach((r) => {
                const m = intMonth(r.fecha)
                if (m < 0 || m > 11) return
                const acum = parseEuroNumber(r.acumulado || "")
                const imp = parseEuroNumber(r.impuestos || "")
                const neto = acum - imp
                monthAcum[m] += acum
                monthNet[m] += neto
                const existing = desglose[m].find((d) => d.nombre === cuenta.nombre)
                if (existing) {
                    existing.acum += acum
                    existing.neto += neto
                } else desglose[m].push({ nombre: cuenta.nombre, acum, neto })
            })
    })

    const netColors = monthNet.map((v) => (v >= 0 ? "#2ecc71" : "#e74c3c"))

    mCreateChart("mChartIntereses", {
        type: "bar",
        data: {
            labels,
            datasets: [
                {
                    label: "Acumulado",
                    data: monthAcum,
                    backgroundColor: "#3a7bd544",
                    borderColor: "#3a7bd5",
                    borderWidth: 1,
                    borderRadius: 4
                },
                {
                    label: "Neto",
                    data: monthNet,
                    backgroundColor: netColors.map((c) => c + "bb"),
                    borderColor: netColors,
                    borderWidth: 1,
                    borderRadius: 4
                }
            ]
        },
        options: {
            ...M_CHART_DEFAULTS,
            plugins: {
                ...M_CHART_DEFAULTS.plugins,
                tooltip: {
                    callbacks: {
                        label: (c) => ` ${c.dataset.label}: ${formatEuro(c.raw)}`,
                        afterLabel: (c) => {
                            const mes = c.dataIndex
                            if (!desglose[mes] || !desglose[mes].length) return []
                            const isAcum = c.datasetIndex === 0
                            return desglose[mes].map((d) => `  · ${d.nombre}: ${formatEuro(isAcum ? d.acum : d.neto)}`)
                        }
                    }
                }
            },
            scales: { x: mAxisX(), y: mAxisY() }
        }
    })
}
