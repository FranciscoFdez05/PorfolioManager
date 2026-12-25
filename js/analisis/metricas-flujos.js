// Métricas: gastos, posiciones principales, ingresos, intereses, comparativa y saldo del mes.
//
// Separado de js/analisis/metricas.js, que pasaba de 6.000 líneas. Es código
// de nivel superior que comparte el ámbito global con el resto de trozos
// (index.html los carga seguidos y en este orden); no ha cambiado.

// ── gastos ─────────────────────────────────────────────────────────────────

// Returns false for future months of the current year (mensualidades not yet "active")
function isMensualidadMonthActive(yearData, monthKey) {
    const dataYear = Number(yearData?.year)
    const now = new Date()
    if (dataYear !== now.getFullYear()) return dataYear < now.getFullYear()
    return M_GASTOS_KEYS.indexOf(monthKey) <= now.getMonth()
}

/**
 * Lo apuntado en un mes en las categorías que el usuario marcó como inversión
 * (ahorroConfig.categoriasInversion), que no cuenta ni como gasto ni como
 * ahorro (la tasa de ahorro la resta aparte): mismo criterio que la página Ahorro
 * (AhorroCalculos.detectorDeInversion). Las mensualidades de meses futuros no
 * cuentan, igual que en mComputeGastosData, para restar solo lo que allí se sumó.
 * @param {object|null} yearData Gastos del año.
 * @param {string} monthKey Mes en minúsculas.
 * @param {object} [ahorroConfig] ahorroConfig de los ajustes.
 * @returns {number}
 */
function mInversionDelMes(yearData, monthKey, ahorroConfig) {
    const categorias = ahorroConfig?.categoriasInversion
    if (!yearData || !Array.isArray(categorias) || !categorias.length) return 0
    const esInversion = AhorroCalculos.detectorDeInversion(categorias)
    let total = 0
    ;(yearData.months?.[monthKey]?.rows || []).forEach((row) => {
        if (esInversion(row.tipo)) total += parseEuroNumber(row.cantidad || "")
    })
    if (isMensualidadMonthActive(yearData, monthKey)) {
        ;(yearData.mensualidades || []).forEach((m) => {
            if (esInversion(m.categoria)) total += parseEuroNumber(m.meses?.[monthKey] || "")
        })
    }
    return total
}

function mComputeGastosData(yearData) {
    const totalMes = Object.fromEntries(M_GASTOS_KEYS.map((k) => [k, 0]))
    const totalTipo = {}
    let totalMensualidades = 0
    let totalMovimientos = 0

    ;(yearData?.mensualidades || []).forEach((m) => {
        M_GASTOS_KEYS.forEach((k) => {
            if (!isMensualidadMonthActive(yearData, k)) return
            const val = parseEuroNumber(m.meses?.[k] || "")
            totalMes[k] += val
            totalMensualidades += val
            if (val > 0) totalTipo["Mensualidades"] = (totalTipo["Mensualidades"] || 0) + val
        })
    })

    Object.entries(yearData?.months || {}).forEach(([monthKey, monthData]) => {
        ;(monthData?.rows || []).forEach((row) => {
            const val = parseEuroNumber(row.cantidad || "")
            totalMes[monthKey] = (totalMes[monthKey] || 0) + val
            totalMovimientos += val
            const tipo = (row.tipo || "Sin tipo").trim()
            totalTipo[tipo] = (totalTipo[tipo] || 0) + val
        })
    })

    return { totalMes, totalTipo, totalMensualidades, totalMovimientos }
}

function mRenderGastos(yearsList, yearData) {
    const section = document.getElementById("mSectionGastos")
    const gastosKpiRow = document.querySelector(".metricasKpiRow[data-mcat='gastos']")
    if (!yearsList.length || !yearData) {
        if (section) section.classList.add("hidden")
        if (gastosKpiRow) gastosKpiRow.style.display = "none"
        return
    }
    if (section) section.classList.remove("hidden")
    if (gastosKpiRow) gastosKpiRow.style.display = ""

    const { totalMes, totalTipo, totalMensualidades, totalMovimientos } = mComputeGastosData(yearData)
    const totalGeneral = totalMensualidades + totalMovimientos

    mSetKpi("mkpiGastosTotal", formatEuro(totalGeneral))
    mSetKpi("mkpiGastosMensualidades", formatEuro(totalMensualidades))
    mSetKpi("mkpiGastosMovimientos", formatEuro(totalMovimientos))

    // Year toggle
    const yearToggle = document.getElementById("mGastosYearToggle")
    if (yearToggle) {
        if (!yearToggle.dataset.bound) {
            yearToggle.dataset.bound = "true"
            yearToggle.innerHTML = yearsList
                .map(
                    (y) =>
                        `<button class="mToggleBtn${String(y) === String(yearData.year) ? " active" : ""}" data-gastosyear="${y}">${y}</button>`
                )
                .join("")
            yearToggle.addEventListener("click", async (e) => {
                const btn = e.target.closest("[data-gastosyear]")
                if (!btn) return
                yearToggle.querySelectorAll(".mToggleBtn").forEach((b) => b.classList.remove("active"))
                btn.classList.add("active")
                _metricasGastosMonth = "all"
                setChartPref("metricasGastosMonth", _metricasGastosMonth)
                setChartPref("metricasGastosYear", btn.dataset.gastosyear)
                const newData = await fetch(`/api/gastos/${btn.dataset.gastosyear}`)
                    .then((r) => r.json())
                    .catch(() => null)
                if (newData) {
                    _metricasPayload.gastosYearData = newData
                    const monthToggle = document.getElementById("mGastosMonthToggle")
                    if (monthToggle) {
                        monthToggle.dataset.bound = ""
                        monthToggle.innerHTML = ""
                    }
                    mRenderGastos(yearsList, newData)
                    mRenderComparativa(_metricasPayload.ingresosYearData, newData)
                }
            })
        } else {
            yearToggle
                .querySelectorAll(".mToggleBtn")
                .forEach((b) => b.classList.toggle("active", b.dataset.gastosyear === String(yearData.year)))
        }
    }

    // Month toggle
    const monthToggle = document.getElementById("mGastosMonthToggle")
    if (monthToggle && !monthToggle.dataset.bound) {
        monthToggle.dataset.bound = "true"
        const allBtn = `<button class="mToggleBtn${_metricasGastosMonth === "all" ? " active" : ""}" data-gastosmonth="all">Todos</button>`
        const monthBtns = M_GASTOS_KEYS.map(
            (k, i) =>
                `<button class="mToggleBtn${_metricasGastosMonth === k ? " active" : ""}" data-gastosmonth="${k}">${M_GASTOS_LABELS[i]}</button>`
        ).join("")
        monthToggle.innerHTML = allBtn + monthBtns
        monthToggle.addEventListener("click", (e) => {
            const btn = e.target.closest("[data-gastosmonth]")
            if (!btn) return
            monthToggle.querySelectorAll(".mToggleBtn").forEach((b) => b.classList.remove("active"))
            btn.classList.add("active")
            _metricasGastosMonth = btn.dataset.gastosmonth
            setChartPref("metricasGastosMonth", _metricasGastosMonth)
            mRenderGastosCharts(yearData, totalMes, totalTipo)
        })
    } else if (monthToggle) {
        monthToggle
            .querySelectorAll(".mToggleBtn")
            .forEach((b) => b.classList.toggle("active", b.dataset.gastosmonth === _metricasGastosMonth))
    }

    mRenderGastosCharts(yearData, totalMes, totalTipo)
}

function mRenderGastosCharts(yearData, totalMes, totalTipo) {
    _mGastosChartsCache = { yearData, totalMes, totalTipo }
    const mesTitle = document.getElementById("mGastosMesTitle")
    const tipoTitle = document.getElementById("mGastosTipoTitle")
    const mesWrap = document.getElementById("mChartGastosMesWrap")

    // Left chart: always annual monthly totals, fixed label
    if (mesTitle) mesTitle.textContent = "Tabla Gastos"
    // La leyenda de tipos va arriba: algo más de alto para que las barras no encojan.
    if (mesWrap) mesWrap.style.height = "340px"

    // Cada mes, apilado por tipo como el gráfico mensual de dividendos.
    const series = mGastosMesPorTipo(yearData).map((s) => ({ ...s, color: mGastosTipoColor(s.label) }))
    mDibujarBarrasApiladas("mChartGastosMes", M_GASTOS_LABELS, series, {
        alPulsar: (tipo, mes) => {
            const filas = mFilasGastosDeTipo(yearData, tipo, [M_GASTOS_KEYS[mes]])
            mAbrirPopupTipo(`Gastos · ${tipo} — ${M_GASTOS_LABELS[mes]}`, filas)
        }
    })

    mRenderGastosTiposKpi(totalTipo)

    // Right chart: by month selection
    const monthScope = mGastosMonthScope()
    const desglose = mSincronizarSelectorDesglose(yearData, monthScope)
    if (desglose) {
        const sufijo =
            _metricasGastosMonth === "all"
                ? "(anual)"
                : `— ${M_GASTOS_LABELS[M_GASTOS_KEYS.indexOf(_metricasGastosMonth)] || _metricasGastosMonth}`
        if (tipoTitle) tipoTitle.textContent = `${desglose} por concepto ${sufijo}`
        mRenderGastosConceptoChart(desglose, mFilasGastosDeTipo(yearData, desglose, monthScope))
    } else if (_metricasGastosMonth === "all") {
        if (tipoTitle) tipoTitle.textContent = "Por tipo (anual)"
        mRenderGastosTipoChart(totalTipo, mVecesGastosPorTipo(yearData, monthScope))
    } else {
        const monthIdx = M_GASTOS_KEYS.indexOf(_metricasGastosMonth)
        const monthName = M_GASTOS_LABELS[monthIdx] || _metricasGastosMonth
        if (tipoTitle) tipoTitle.textContent = `Por tipo — ${monthName}`

        const monthTipo = {}
        ;(yearData?.months?.[_metricasGastosMonth]?.rows || []).forEach((r) => {
            const val = parseEuroNumber(r.cantidad || "")
            const tipo = (r.tipo || "Sin tipo").trim()
            if (val > 0) monthTipo[tipo] = (monthTipo[tipo] || 0) + val
        })
        const mensTotal = isMensualidadMonthActive(yearData, _metricasGastosMonth)
            ? (yearData?.mensualidades || []).reduce(
                  (s, m) => s + parseEuroNumber(m.meses?.[_metricasGastosMonth] || ""),
                  0
              )
            : 0
        if (mensTotal > 0) monthTipo["Mensualidades"] = (monthTipo["Mensualidades"] || 0) + mensTotal

        mRenderGastosTipoChart(monthTipo, mVecesGastosPorTipo(yearData, monthScope))
    }

    mRenderGastosRecurrentes(yearData, monthScope)
    mEqualizeChartRowHeights()
}

// ── conceptos recurrentes ──────────────────────────────────────────────────

/** Veces mínimas que debe repetirse un concepto para contar como recurrente. */
const M_MIN_VECES_RECURRENTE = 2

/** Conceptos con porción propia dentro de cada tipo; los demás se suman en «Resto». */
const M_MAX_RECURRENTES_POR_TIPO = 5

/** Medidas con las que se puede repartir el anillo de recurrentes. */
const M_MEDIDAS_RECURRENTES = ["importe", "veces"]

/** Detalle del anillo de recurrentes: solo categorías, o categorías y conceptos. */
const M_MODOS_RECURRENTES = ["simple", "avanzado"]

/**
 * Conceptos que se repiten entre los gastos apuntados, agrupados por su tipo:
 * el mismo concepto en dos tipos («Amazon» en Compras y en Otros) son dos
 * conceptos distintos. Las mensualidades no entran (ya son recurrentes por
 * definición y tienen su propio tipo), ni la fila «parte de otros» de un gasto
 * fraccionado, que repite el concepto de la propia, ni los apuntes sin importe.
 *
 * El valor de un tipo es la suma de sus conceptos recurrentes, de modo que el
 * anillo de tipos y el de conceptos cierran en el mismo total.
 *
 * @param {object|null} yearData Gastos del año.
 * @param {string[]} monthScope Meses (claves en minúsculas).
 * @param {{minVeces?: number, maxPorTipo?: number, medida?: "importe"|"veces"}} [opciones]
 *     minVeces: repeticiones para contar; maxPorTipo: conceptos con porción propia
 *     en cada tipo (el resto se suma en «Resto»); medida: lo que reparte el anillo.
 * @returns {{tipo: string, total: number, veces: number, valor: number,
 *     conceptos: {concepto: string, total: number, veces: number, valor: number, resto?: boolean}[]}[]}
 *     Tipos de mayor a menor valor; dentro, conceptos de más a menos veces
 *     (empate: más importe) y «Resto», si lo hay, al final.
 */
function mRecurrentesPorTipo(yearData, monthScope, opciones = {}) {
    const { minVeces = M_MIN_VECES_RECURRENTE, maxPorTipo = M_MAX_RECURRENTES_POR_TIPO, medida = "importe" } = opciones
    const valorDe = (g) => (medida === "veces" ? g.veces : g.total)

    return [...mAgruparGastosPorTipoYConcepto(yearData, monthScope).entries()]
        .map(([tipo, porConcepto]) => {
            const recurrentes = [...porConcepto.values()]
                .filter((g) => g.veces >= minVeces)
                .sort((a, b) => b.veces - a.veces || b.total - a.total)
            const conceptos = recurrentes.slice(0, Math.max(0, maxPorTipo))
            const sobrantes = recurrentes.slice(conceptos.length)
            if (sobrantes.length) {
                conceptos.push({
                    concepto: `Resto (${sobrantes.length} conceptos)`,
                    total: sobrantes.reduce((s, g) => s + g.total, 0),
                    veces: sobrantes.reduce((s, g) => s + g.veces, 0),
                    resto: true
                })
            }
            const total = recurrentes.reduce((s, g) => s + g.total, 0)
            const veces = recurrentes.reduce((s, g) => s + g.veces, 0)
            return {
                tipo,
                total,
                veces,
                valor: medida === "veces" ? veces : total,
                conceptos: conceptos.map((g) => ({ ...g, valor: valorDe(g) }))
            }
        })
        .filter((t) => t.conceptos.length)
        .sort((a, b) => b.valor - a.valor || b.veces - a.veces)
}

/**
 * Suma importe y apuntes de cada concepto dentro de su tipo.
 *
 * @param {object|null} yearData Gastos del año.
 * @param {string[]} monthScope Meses (claves en minúsculas).
 * @returns {Map<string, Map<string, {concepto: string, total: number, veces: number}>>}
 *     Tipo -> (concepto normalizado -> grupo, con la primera forma escrita).
 */
function mAgruparGastosPorTipoYConcepto(yearData, monthScope) {
    const porTipo = new Map()
    monthScope.forEach((mk) => {
        ;(yearData?.months?.[mk]?.rows || []).forEach((r) => {
            const cantidad = parseEuroNumber(r.cantidad || "")
            const concepto = String(r.nombre || "").trim()
            if (!concepto || !(cantidad > 0) || esFilaParteOtros(r)) return
            const tipo = (r.tipo || "Sin tipo").trim()
            if (!porTipo.has(tipo)) porTipo.set(tipo, new Map())
            const porConcepto = porTipo.get(tipo)
            const clave = mNormTipo(concepto)
            const grupo = porConcepto.get(clave) || { concepto, total: 0, veces: 0 }
            grupo.total += cantidad
            grupo.veces += 1
            porConcepto.set(clave, grupo)
        })
    })
    return porTipo
}

/**
 * Tono del color de un tipo para su concepto n.º `indice`: el primero, el más
 * intenso. «Resto» va siempre en el tono más apagado.
 *
 * @param {string} colorTipo Color del tipo en hexadecimal (#rrggbb).
 * @param {number} indice Posición del concepto dentro del tipo.
 * @param {boolean} [resto] Si es la porción «Resto».
 * @returns {string} Color #rrggbbaa.
 */
function mTonoConcepto(colorTipo, indice, resto = false) {
    const opacidades = ["ff", "d9", "b3", "8c", "73"]
    const opacidad = resto ? "4d" : opacidades[Math.min(indice, opacidades.length - 1)]
    return `${colorTipo}${opacidad}`
}

/** Medida elegida para el anillo de recurrentes (preferencia guardada). */
function mMedidaRecurrentes() {
    const medida = getChartPref("metricasGastosRecurrentesMedida", "importe")
    return M_MEDIDAS_RECURRENTES.includes(medida) ? medida : "importe"
}

/** Detalle elegido para el anillo de recurrentes (preferencia guardada). */
function mModoRecurrentes() {
    const modo = getChartPref("metricasGastosRecurrentesModo", "avanzado")
    return M_MODOS_RECURRENTES.includes(modo) ? modo : "avanzado"
}

/**
 * Anillo de conceptos recurrentes. En modo avanzado es doble: dentro los tipos,
 * fuera sus conceptos en tonos del color del tipo; en modo simple solo quedan
 * los tipos. Sigue el año y el mes elegidos en el anillo por tipo; los botones
 * Importe/Veces cambian qué reparte.
 *
 * @param {object|null} yearData Gastos del año.
 * @param {string[]} monthScope Meses de la vista.
 */
function mRenderGastosRecurrentes(yearData, monthScope) {
    const titulo = document.getElementById("mGastosRecurrentesTitle")
    if (!titulo) return
    mBindControlesRecurrentes()

    const medida = mMedidaRecurrentes()
    const simple = mModoRecurrentes() === "simple"
    const mes = M_GASTOS_LABELS[M_GASTOS_KEYS.indexOf(_metricasGastosMonth)] || _metricasGastosMonth
    titulo.textContent = `Conceptos recurrentes por tipo ${_metricasGastosMonth === "all" ? "(anual)" : `— ${mes}`}`

    const tipos = mRecurrentesPorTipo(yearData, monthScope, { medida })
    const leyenda = document.getElementById("mChartGastosRecurrentesLeyenda")
    document.getElementById("mGastosRecurrentesVacio").hidden = tipos.length > 0
    document.getElementById("mGastosRecurrentesWrap").hidden = tipos.length === 0
    if (!tipos.length) {
        mDestroyChart("mChartGastosRecurrentes")
        if (leyenda) leyenda.hidden = true
        return
    }

    const total = tipos.reduce((s, t) => s + t.valor, 0)
    const porciones = simple
        ? []
        : tipos.flatMap((t) => {
              const color = mGastosTipoColor(t.tipo)
              return t.conceptos.map((c, i) => ({ ...c, tipo: t.tipo, color: mTonoConcepto(color, i, c.resto) }))
          })
    // Un grupo de porciones por dataset. El primero es el anillo exterior: los
    // conceptos, agrupados en el mismo orden que sus tipos para quedar encima de ellos.
    const anilloTipos = tipos.map((t) => ({ ...t, color: mGastosTipoColor(t.tipo) }))
    const anillos = simple ? [anilloTipos] : [porciones, anilloTipos]
    mCreateChart("mChartGastosRecurrentes", {
        type: "doughnut",
        data: {
            labels: anillos[0].map((p) => p.concepto || p.tipo),
            datasets: anillos.map((anillo) => ({
                data: anillo.map((p) => p.valor),
                backgroundColor: anillo.map((p) => p.color),
                borderColor: "#0b1120",
                borderWidth: anillo === anilloTipos ? 2 : 1.5,
                hoverOffset: anillo === anilloTipos ? 4 : 6
            }))
        },
        options: {
            ...M_CHART_DEFAULTS,
            cutout: "42%",
            onClick: (_e, elements) => {
                if (!elements.length) return
                const { datasetIndex, index } = elements[0]
                const porcion = anillos[datasetIndex][index]
                openGastosTipoPopup(porcion.tipo, porcion.resto ? "" : porcion.concepto || "")
            },
            plugins: {
                ...M_CHART_DEFAULTS.plugins,
                legend: { display: false },
                tooltip: {
                    callbacks: {
                        title: (items) => {
                            const porcion = anillos[items[0].datasetIndex][items[0].dataIndex]
                            return porcion.concepto ? `${porcion.concepto} · ${porcion.tipo}` : porcion.tipo
                        },
                        label: (c) => mTooltipRecurrente(anillos[c.datasetIndex][c.dataIndex], total, medida)
                    }
                }
            }
        },
        plugins: [mDonutTotalPlugin(medida === "veces" ? (n) => `${n} veces` : formatEuro)]
    })
    mRenderLeyendaRecurrentes(leyenda, tipos, porciones, total)
    const canvas = document.getElementById("mChartGastosRecurrentes")
    if (canvas) canvas.style.cursor = "pointer"
}

/**
 * Tooltip de una porción de recurrentes (tipo o concepto): importe, porcentaje
 * de la medida, veces y media por apunte.
 *
 * @param {{total: number, veces: number, valor: number}} grupo Tipo o concepto.
 * @param {number} total Suma de la medida.
 * @param {"importe"|"veces"} medida Lo que reparte el anillo.
 * @returns {string[]}
 */
function mTooltipRecurrente(grupo, total, medida) {
    const pct = total > 0 ? ((grupo.valor / total) * 100).toFixed(1) : "0.0"
    return [
        ` ${formatEuro(grupo.total)}  (${pct} % ${medida === "veces" ? "de las veces" : "del importe"})`,
        ` ${grupo.veces} veces · media ${formatEuro(grupo.total / grupo.veces)}`
    ]
}

/**
 * Leyenda agrupada: cada tipo con sus conceptos recurrentes debajo. Pulsar un
 * tipo o un concepto abre sus gastos (el concepto, ya filtrado). Sin porciones
 * (modo simple) solo lista los tipos.
 *
 * @param {HTMLElement|null} lista Contenedor `ul` de la leyenda.
 * @param {object[]} tipos Resultado de mRecurrentesPorTipo.
 * @param {object[]} porciones Conceptos con su tipo y su color, en orden del anillo.
 * @param {number} total Suma de la medida.
 */
function mRenderLeyendaRecurrentes(lista, tipos, porciones, total) {
    if (!lista) return
    const pct = (valor) => (total > 0 ? `${((valor / total) * 100).toFixed(1).replace(".", ",")}%` : "—")
    const fila = (clase, color, nombre, grupo, datos) => `
        <button type="button" class="mRecFila ${clase}" ${datos} title="${escapeHtml(nombre)}">
            <span class="mDonutLeyendaPunto" style="background:${escapeHtml(color)}"></span>
            <span class="mDonutLeyendaNombre">${escapeHtml(nombre)}</span>
            <span class="mDonutLeyendaPct">${pct(grupo.valor)}</span>
            <span class="mDonutLeyendaVeces" title="${grupo.veces} veces">${grupo.veces}×</span>
        </button>`

    lista.innerHTML = tipos
        .map((t) => {
            const conceptos = porciones
                .filter((p) => p.tipo === t.tipo)
                .map((p) => {
                    const datos = `data-tipo="${escapeHtml(t.tipo)}"${p.resto ? "" : ` data-concepto="${escapeHtml(p.concepto)}"`}`
                    return `<li>${fila("mRecConcepto", p.color, p.concepto, p, datos)}</li>`
                })
                .join("")
            return `
                <li class="mRecTipo">
                    ${fila("mRecTipoFila", mGastosTipoColor(t.tipo), t.tipo, t, `data-tipo="${escapeHtml(t.tipo)}"`)}
                    ${conceptos ? `<ul class="mRecConceptos">${conceptos}</ul>` : ""}
                </li>`
        })
        .join("")
    lista.hidden = false
    _metricasCharts.mChartGastosRecurrentes?.resize()

    if (lista.dataset.boundRecurrentes) return
    lista.dataset.boundRecurrentes = "true"
    lista.addEventListener("click", (event) => {
        const boton = event.target.closest(".mRecFila")
        if (boton) openGastosTipoPopup(boton.dataset.tipo, boton.dataset.concepto || "")
    })
}

/** Prepara los botones Simple/Avanzado e Importe/Veces del anillo de recurrentes. */
function mBindControlesRecurrentes() {
    mBindGrupoRecurrentes("mGastosRecurrentesModo", "modo", "metricasGastosRecurrentesModo", mModoRecurrentes)
    mBindGrupoRecurrentes("mGastosRecurrentesMedida", "medida", "metricasGastosRecurrentesMedida", mMedidaRecurrentes)
}

/**
 * Marca el botón activo de un grupo y, la primera vez, enlaza sus clics.
 *
 * @param {string} id Id del grupo de botones.
 * @param {string} dato Atributo data-* con el valor de cada botón.
 * @param {string} pref Clave de la preferencia donde se guarda.
 * @param {() => string} leer Devuelve el valor elegido ahora.
 */
function mBindGrupoRecurrentes(id, dato, pref, leer) {
    const grupo = document.getElementById(id)
    if (!grupo) return
    const activo = leer()
    grupo.querySelectorAll(`[data-${dato}]`).forEach((b) => {
        b.classList.toggle("active", b.dataset[dato] === activo)
        b.setAttribute("aria-pressed", String(b.dataset[dato] === activo))
    })
    if (grupo.dataset.bound) return
    grupo.dataset.bound = "true"
    grupo.addEventListener("click", (e) => {
        const boton = e.target.closest(`[data-${dato}]`)
        if (!boton || boton.dataset[dato] === leer()) return
        setChartPref(pref, boton.dataset[dato])
        const cache = _mGastosChartsCache
        if (cache) mRenderGastosRecurrentes(cache.yearData, mGastosMonthScope())
    })
}

/**
 * Gasto de cada tipo en cada mes del año, para las barras apiladas. Las
 * mensualidades van juntas en «Mensualidades» y solo en los meses ya cobrados
 * (mismo criterio que mComputeGastosData, así cada barra suma lo mismo que antes).
 *
 * @param {object|null} yearData Gastos del año.
 * @returns {{label: string, data: number[], orden: number[]}[]} Un tipo por
 *     serie, de mayor a menor gasto anual; sin los tipos que no suman nada.
 *     orden: clave de cada mes para apilar por fecha (el primer gasto del tipo
 *     en el mes; las mensualidades, por su día de cobro).
 */
function mGastosMesPorTipo(yearData) {
    const porTipo = {}
    const sumar = (tipo, indice, valor, clave) => {
        if (!porTipo[tipo]) {
            porTipo[tipo] = {
                data: Array(M_GASTOS_KEYS.length).fill(0),
                orden: Array(M_GASTOS_KEYS.length).fill(Infinity)
            }
        }
        porTipo[tipo].data[indice] += valor
        porTipo[tipo].orden[indice] = Math.min(porTipo[tipo].orden[indice], clave)
    }
    M_GASTOS_KEYS.forEach((mk, i) => {
        const filas = yearData?.months?.[mk]?.rows || []
        filas.forEach((r, posicion) => {
            const clave = mClaveOrden(mDiaDeFecha(r.fecha), posicion)
            sumar((r.tipo || "Sin tipo").trim(), i, parseEuroNumber(r.cantidad || ""), clave)
        })
        if (!isMensualidadMonthActive(yearData, mk)) return
        ;(yearData?.mensualidades || []).forEach((m, posicion) => {
            const valor = parseEuroNumber(m.meses?.[mk] || "")
            const dia = parseInt(m.diasCobro?.[mk] || m.diaCobro, 10) || null
            if (valor > 0) sumar("Mensualidades", i, valor, mClaveOrden(dia, filas.length + posicion))
        })
    })
    const totalDe = (data) => data.reduce((s, v) => s + v, 0)
    return Object.entries(porTipo)
        .filter(([, serie]) => totalDe(serie.data) > 0)
        .sort((a, b) => totalDe(b[1].data) - totalDe(a[1].data))
        .map(([label, serie]) => ({
            label,
            data: serie.data.map((v) => Math.round(v * 100) / 100),
            orden: serie.orden
        }))
}

/** Meses que abarca la vista de gastos: todos o el elegido. */
function mGastosMonthScope() {
    return _metricasGastosMonth === "all" ? M_GASTOS_KEYS : [_metricasGastosMonth]
}

/**
 * Cuántos gastos hay de cada tipo en los meses dados: un movimiento cuenta una
 * vez y una mensualidad, una por cada mes cobrado (los futuros del año en curso
 * no, igual que en los importes).
 *
 * @param {object|null} yearData Gastos del año.
 * @param {string[]} monthScope Meses (claves en minúsculas).
 * @returns {Object<string, number>} Tipo -> veces.
 */
function mVecesGastosPorTipo(yearData, monthScope) {
    const veces = {}
    monthScope.forEach((mk) => {
        ;(yearData?.months?.[mk]?.rows || []).forEach((r) => {
            if (!(parseEuroNumber(r.cantidad || "") > 0)) return
            const tipo = (r.tipo || "Sin tipo").trim()
            veces[tipo] = (veces[tipo] || 0) + 1
        })
        if (!isMensualidadMonthActive(yearData, mk)) return
        ;(yearData?.mensualidades || []).forEach((m) => {
            if (parseEuroNumber(m.meses?.[mk] || "") > 0) veces["Mensualidades"] = (veces["Mensualidades"] || 0) + 1
        })
    })
    return veces
}

/**
 * Monta (una vez) el desplegable «Desglose» en la cabecera del anillo y
 * actualiza sus opciones con los tipos que tienen gastos en los meses elegidos.
 * Con un tipo elegido, el anillo reparte ese tipo por concepto.
 *
 * @param {object|null} yearData Gastos del año.
 * @param {string[]} monthScope Meses de la vista.
 * @returns {string} Tipo elegido, o "" para ver todos los tipos.
 */
function mSincronizarSelectorDesglose(yearData, monthScope) {
    const cabecera = document.getElementById("mGastosTipoTitle")?.parentElement
    if (!cabecera) return ""

    let select = document.getElementById("mGastosDesgloseSelect")
    if (!select) {
        select = document.createElement("select")
        select.id = "mGastosDesgloseSelect"
        select.className = "mGastosDesgloseSelect"
        select.setAttribute("aria-label", "Desglose del gráfico")
        select.addEventListener("change", () => {
            if (select.dataset.sincronizando) return
            setChartPref("metricasGastosDesglose", select.value)
            const cache = _mGastosChartsCache
            if (cache) mRenderGastosCharts(cache.yearData, cache.totalMes, cache.totalTipo)
        })
        cabecera.appendChild(select)
    }

    const veces = mVecesGastosPorTipo(yearData, monthScope)
    const tipos = Object.keys(veces).sort((a, b) => veces[b] - veces[a] || a.localeCompare(b, "es"))
    const guardado = getChartPref("metricasGastosDesglose", "") || ""
    // Si el tipo guardado no tiene gastos en este año o mes, se ven todos los tipos
    // sin olvidar la elección: vuelve a aplicarse donde sí los haya.
    const elegido = tipos.includes(guardado) ? guardado : ""
    const opciones = [["", "Todos los tipos"], ...tipos.map((t) => [t, `${t} por concepto`])]
    const firma = JSON.stringify(opciones)
    if (select.dataset.firma !== firma) {
        select.dataset.firma = firma
        select.innerHTML = opciones
            .map(([valor, texto]) => `<option value="${escapeHtml(valor)}">${escapeHtml(texto)}</option>`)
            .join("")
    }
    if (select.value !== elegido) {
        select.value = elegido
        // El desplegable personalizado repinta su etiqueta con el change; la marca
        // evita que este cambio hecho por código pise la preferencia o repinte.
        select.dataset.sincronizando = "true"
        select.dispatchEvent(new Event("change"))
        delete select.dataset.sincronizando
    }
    return elegido
}

const M_GASTOS_TIPO_PALETTE = [
    "#e74c3c", // rojo
    "#3498db", // azul claro
    "#2ecc71", // verde
    "#f1c40f", // amarillo
    "#9b59b6", // morado
    "#ff6b35", // naranja
    "#1abc9c", // turquesa
    "#e91e63", // rosa/magenta
    "#00bcd4", // cyan
    "#8bc34a", // verde lima
    "#1a5276", // azul oscuro
    "#a04000" // marrón naranja
]

const M_GASTOS_TIPO_FIXED = {
    compras: "#00bcd4",
    mensualidades: "#3498db",
    "comidas/cenas": "#2ecc71",
    comidas: "#2ecc71",
    gasoil: "#ff6b35",
    otros: "#9b59b6",
    cafe: "#795548",
    café: "#795548"
}

function mGastosTipoColor(label) {
    const key = String(label)
        .trim()
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
    if (M_GASTOS_TIPO_FIXED[key]) return M_GASTOS_TIPO_FIXED[key]
    let hash = 0
    for (let i = 0; i < label.length; i++) hash = (hash * 31 + label.charCodeAt(i)) & 0xfffff
    return M_GASTOS_TIPO_PALETTE[hash % M_GASTOS_TIPO_PALETTE.length]
}

function mNormTipo(s) {
    return String(s || "")
        .trim()
        .toLowerCase()
        .normalize("NFD")
        .replace(/[̀-ͯ]/g, "")
}

function mRenderGastosTiposKpi(totalTipo) {
    const container = document.getElementById("mkpiGastosTiposCards")
    const group = document.getElementById("mkpiGroupGastosTipos")
    if (!container || !group) return

    const hidden = window._gastosHiddenTipos || []
    const entries = Object.entries(totalTipo || {})
        .filter(([tipo, v]) => v > 0 && !hidden.includes(mNormTipo(tipo)))
        .sort((a, b) => b[1] - a[1])

    if (!entries.length) {
        group.classList.add("hidden")
        return
    }
    group.classList.remove("hidden")
    container.innerHTML = entries
        .map(
            ([tipo, val]) =>
                `<div class="metricasKpiCard"><div class="mkpiLabel">${escapeMetricasHtml(tipo)}</div><div class="mkpiValue">${formatEuro(val)}</div></div>`
        )
        .join("")
}

function escapeMetricasHtml(s) {
    // Alias del escapeHtml común (js/core/dom.js). Había una copia por
    // módulo y no todas escapaban las comillas, que es lo que importa en
    // un atributo value="…".
    return escapeHtml(s)
}

/**
 * Tooltip de una porción del anillo de gastos: importe, porcentaje y veces.
 *
 * @param {object} c Contexto del tooltip de Chart.js.
 * @param {number} total Suma de las porciones.
 * @param {number[]} veces Veces de cada porción, en el orden de las etiquetas.
 * @returns {string[]}
 */
function mTooltipGastoConVeces(c, total, veces) {
    const n = veces[c.dataIndex] || 0
    return [mGridTooltip(c.label, c.raw, total), ` ${n} ${n === 1 ? "vez" : "veces"}`]
}

/**
 * Anillo de un tipo de gasto repartido por concepto (Compras: Amazon,
 * Mercadona...). Pulsar una porción abre el popup del tipo filtrado por ella.
 *
 * @param {string} tipo Tipo de gasto elegido en «Desglose».
 * @param {{nombre: string, cantidad: number}[]} rows Movimientos del tipo.
 */
function mRenderGastosConceptoChart(tipo, rows) {
    const grupos = mAgruparPorConcepto(rows.filter((r) => r.cantidad > 0))
    if (!grupos.length) {
        mDestroyChart("mChartGastosTipo")
        mRenderDonutLeyenda("mChartGastosTipo", [], [], [], 0)
        return
    }
    const labels = grupos.map((g) => g.concepto)
    const values = grupos.map((g) => g.total)
    const veces = grupos.map((g) => g.veces)
    const colors = grupos.map((g, i) => mColorConcepto(i, g.resto))
    const total = values.reduce((a, b) => a + b, 0)
    mCreateChart("mChartGastosTipo", {
        type: "doughnut",
        data: {
            labels,
            datasets: [
                { data: values, backgroundColor: colors, borderColor: "#0b1120", borderWidth: 2, hoverOffset: 10 }
            ]
        },
        options: {
            ...M_CHART_DEFAULTS,
            cutout: "55%",
            onClick: (_e, elements) => {
                if (!elements.length) return
                const grupo = grupos[elements[0].index]
                openGastosTipoPopup(tipo, grupo.resto ? "" : grupo.concepto)
            },
            plugins: {
                ...M_CHART_DEFAULTS.plugins,
                legend: { display: false },
                tooltip: { callbacks: { label: (c) => mTooltipGastoConVeces(c, total, veces) } }
            }
        },
        plugins: [mDonutTotalPlugin()]
    })
    mRenderDonutLeyenda("mChartGastosTipo", labels, colors, values, total, veces)
    const canvas = document.getElementById("mChartGastosTipo")
    if (canvas) canvas.style.cursor = "pointer"
}

/** Color del concepto en la posición dada; la fila «Resto» va en gris. */
function mColorConcepto(indice, resto = false) {
    return resto ? "#64748b" : M_GASTOS_TIPO_PALETTE[indice % M_GASTOS_TIPO_PALETTE.length]
}

/**
 * Anillo de gastos por tipo. Pulsar una porción abre el popup de ese tipo.
 *
 * @param {Object<string, number>} tipoData Tipo -> importe.
 * @param {Object<string, number>} [vecesPorTipo] Tipo -> veces, para la leyenda y el tooltip.
 */
function mRenderGastosTipoChart(tipoData, vecesPorTipo = {}) {
    const tipoEntries = Object.entries(tipoData)
        .filter(([k, v]) => v > 0 && !_metricasGastosTipoFilter.has(k))
        .sort((a, b) => b[1] - a[1])
    if (!tipoEntries.length) {
        mDestroyChart("mChartGastosTipo")
        mRenderDonutLeyenda("mChartGastosTipo", [], [], [], 0)
        return
    }
    const tipoLabels = tipoEntries.map(([k]) => k)
    const tipoValues = tipoEntries.map(([, v]) => v)
    const tipoColors = tipoLabels.map((label) => mGastosTipoColor(label))
    const tipoTotal = tipoValues.reduce((a, b) => a + b, 0)
    const tipoVeces = tipoLabels.map((label) => vecesPorTipo[label] || 0)
    mCreateChart("mChartGastosTipo", {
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
                openGastosTipoPopup(tipoLabels[elements[0].index])
            },
            plugins: {
                ...M_CHART_DEFAULTS.plugins,
                legend: { display: false },
                tooltip: { callbacks: { label: (c) => mTooltipGastoConVeces(c, tipoTotal, tipoVeces) } }
            }
        },
        plugins: [mDonutTotalPlugin()]
    })
    mRenderDonutLeyenda("mChartGastosTipo", tipoLabels, tipoColors, tipoValues, tipoTotal, tipoVeces)
    const canvas = document.getElementById("mChartGastosTipo")
    if (canvas) canvas.style.cursor = "pointer"
}

/**
 * Abre el popup con los movimientos de un tipo de gasto en los meses de la vista.
 *
 * @param {string} tipoLabel Tipo de gasto.
 * @param {string} [concepto] Si se da, la tabla se abre ya filtrada por ese concepto.
 */
function openGastosTipoPopup(tipoLabel, concepto = "") {
    const cache = _mGastosChartsCache
    if (!cache) return
    const rows = mFilasGastosDeTipo(cache.yearData, tipoLabel, mGastosMonthScope())
    mAbrirPopupTipo(`Gastos · ${tipoLabel}`, rows, { busqueda: concepto })
}

/**
 * Movimientos de un tipo de gasto en los meses dados, con el formato de la
 * tabla del popup. «Mensualidades» son los cargos de cada mensualidad.
 *
 * @param {object|null} yearData Gastos del año.
 * @param {string} tipoLabel Tipo de gasto.
 * @param {string[]} monthScope Meses (claves en minúsculas).
 * @returns {{fecha: string, mes: string, nombre: string, cuenta: string, cantidad: number}[]}
 */
function mFilasGastosDeTipo(yearData, tipoLabel, monthScope) {
    const rows = []
    if (tipoLabel === "Mensualidades") {
        ;(yearData?.mensualidades || []).forEach((m) => {
            monthScope.forEach((mk) => {
                if (!isMensualidadMonthActive(yearData, mk)) return
                const val = parseEuroNumber(m.meses?.[mk] || "")
                if (val > 0)
                    rows.push({
                        fecha: "—",
                        mes: M_GASTOS_LABELS[M_GASTOS_KEYS.indexOf(mk)] || mk,
                        nombre: m.nombre || "—",
                        cuenta: nombreDeCuenta(m.cuenta),
                        cantidad: val
                    })
            })
        })
    } else {
        monthScope.forEach((mk) => {
            ;(yearData?.months?.[mk]?.rows || []).forEach((r) => {
                if ((r.tipo || "Sin tipo").trim() === tipoLabel) {
                    rows.push({
                        fecha: r.fecha || "—",
                        mes: M_GASTOS_LABELS[M_GASTOS_KEYS.indexOf(mk)] || mk,
                        nombre: r.nombre || "—",
                        cuenta: nombreDeCuenta(r.cuenta),
                        cantidad: parseEuroNumber(r.cantidad || "")
                    })
                }
            })
        })
    }
    return rows
}

/** Conceptos con fila propia en el desglose; el resto se suma en una última fila. */
const M_MAX_CONCEPTOS_DESGLOSE = 10

/**
 * Agrupa los movimientos de una categoría por concepto, para ver en qué se va
 * cada tipo (Compras: Amazon, Mercadona...).
 *
 * El concepto es texto libre: se agrupa sin distinguir mayúsculas ni tildes y
 * se muestra la primera forma escrita. Los movimientos sin concepto van juntos
 * en «Sin concepto».
 *
 * @param {{nombre: string, cantidad: number}[]} rows Movimientos de la categoría.
 * @param {number} [maximo] Conceptos con fila propia; los demás se suman en «Resto».
 * @returns {{concepto: string, total: number, veces: number, pct: number, resto?: boolean}[]}
 *     De mayor a menor importe; la fila «Resto», si la hay, al final.
 */
function mAgruparPorConcepto(rows, maximo = M_MAX_CONCEPTOS_DESGLOSE) {
    const grupos = new Map()
    let totalGeneral = 0

    ;(rows || []).forEach((r) => {
        const cantidad = Number(r?.cantidad) || 0
        const texto = String(r?.nombre || "").trim()
        const concepto = texto && texto !== "—" ? texto : "Sin concepto"
        const clave = mNormTipo(concepto)
        const grupo = grupos.get(clave) || { concepto, total: 0, veces: 0 }
        grupo.total += cantidad
        grupo.veces += 1
        grupos.set(clave, grupo)
        totalGeneral += cantidad
    })

    const ordenados = [...grupos.values()].sort((a, b) => b.total - a.total || b.veces - a.veces)
    const visibles = ordenados.slice(0, Math.max(0, maximo))
    const sobrantes = ordenados.slice(visibles.length)
    if (sobrantes.length) {
        visibles.push({
            concepto: `Resto (${sobrantes.length} conceptos)`,
            total: sobrantes.reduce((s, g) => s + g.total, 0),
            veces: sobrantes.reduce((s, g) => s + g.veces, 0),
            resto: true
        })
    }
    return visibles.map((g) => ({ ...g, pct: totalGeneral > 0 ? (g.total / totalGeneral) * 100 : 0 }))
}

/**
 * HTML del desglose por concepto que encabeza el popup de una categoría.
 * Vacío si solo hay un concepto: repetiría el total de la cabecera.
 *
 * @param {{nombre: string, cantidad: number}[]} rows Movimientos de la categoría.
 * @returns {string}
 */
function mHtmlDesgloseConceptos(rows) {
    const grupos = mAgruparPorConcepto(rows)
    if (grupos.length < 2) return ""

    const filas = grupos
        .map((g, i) => {
            const ancho = Math.max(0, Math.min(100, g.pct)).toFixed(1)
            // Mismo color que la porción del anillo «por concepto»: los dos ordenan igual.
            const color = mColorConcepto(i, g.resto)
            const filtro = g.resto ? "" : ` data-concepto="${escapeHtml(g.concepto)}" role="button" tabindex="0"`
            return `
            <li class="gtConcepto${g.resto ? " gtConceptoResto" : ""}"${filtro}>
                <span class="gtConceptoPunto" style="background:${color}"></span>
                <span class="gtConceptoNombre" title="${escapeHtml(g.concepto)}">${escapeHtml(g.concepto)}</span>
                <span class="gtConceptoBarra"><span style="width:${ancho}%;background:${color}"></span></span>
                <span class="gtConceptoImporte">${formatEuro(g.total)}</span>
                <span class="gtConceptoPct">${g.pct.toFixed(1).replace(".", ",")} %</span>
                <span class="gtConceptoVeces">${escapeHtml(g.veces)} ${g.veces === 1 ? "vez" : "veces"}</span>
            </li>`
        })
        .join("")

    return `
        <section class="gtConceptos" aria-label="Reparto por concepto">
            <div class="gtConceptosTitulo">Por concepto</div>
            <ul class="gtConceptosLista">${filas}</ul>
        </section>`
}

/**
 * Abre el popup con la tabla de movimientos de una categoría (Gastos o Ingresos).
 *
 * @param {string} titulo Texto de la cabecera.
 * @param {{fecha: string, mes: string, nombre: string, cuenta: string, cantidad: number}[]} rows Movimientos.
 * @param {{busqueda?: string}} [opciones] busqueda: texto con el que se abre ya filtrada la tabla.
 */
function mAbrirPopupTipo(titulo, rows, opciones = {}) {
    document.getElementById("gastosTipoPopup")?.remove()
    document.getElementById("gastosTipoBackdrop")?.remove()

    const mainContent = document.querySelector(".mainContent")
    if (!mainContent) return
    const rect = mainContent.getBoundingClientRect()
    const total = rows.reduce((s, r) => s + r.cantidad, 0)

    const tableRows = rows
        .map(
            (r) => `
        <tr data-nombre="${escapeHtml((r.nombre || "").toLowerCase())}" data-cantidad="${escapeHtml(r.cantidad)}">
            <td>${escapeHtml(r.fecha)}</td>
            <td>${escapeHtml(r.mes)}</td>
            <td>${escapeHtml(r.nombre)}</td>
            <td>${escapeGastosHtml(r.cuenta)}</td>
            <td style="text-align:right">${formatEuro(r.cantidad)}</td>
        </tr>`
        )
        .join("")

    const popupW = Math.round(rect.width * 0.92)
    const popupH = Math.round(rect.height * 0.82)
    const popupL = rect.left + Math.round((rect.width - popupW) / 2)
    const popupT = rect.top + Math.round((rect.height - popupH) / 2)

    const backdrop = document.createElement("div")
    backdrop.id = "gastosTipoBackdrop"
    backdrop.style.cssText = `position:fixed;inset:0;background:rgba(0,0,0,0.55);z-index:899;cursor:default;`

    const popup = document.createElement("div")
    popup.id = "gastosTipoPopup"
    popup.className = "gtPopup"
    popup.style.cssText = `position:fixed;top:${popupT}px;left:${popupL}px;width:${popupW}px;height:${popupH}px;z-index:900;border-radius:12px;box-shadow:0 8px 40px rgba(0,0,0,0.6);`
    popup.innerHTML = `
        <div class="gtPopupHeader">
            <span class="gtPopupTitle">${escapeHtml(titulo)}</span>
            <input type="text" id="gtPopupSearch" class="gtPopupSearch" placeholder="Buscar concepto...">
            <span class="gtPopupTotal" id="gtPopupTotalLabel">Total: ${formatEuro(total)} · ${escapeHtml(rows.length)} movimientos</span>
            <button class="gtPopupClose" id="gtPopupCloseBtn" title="Cerrar" aria-label="Cerrar">${iconoHtml("Cerrar")}</button>
        </div>
        <div class="gtPopupBody">
            ${mHtmlDesgloseConceptos(rows)}
            <table class="overviewTable gtPopupTable" id="gtPopupTable">
                <colgroup>
                    <col style="width:130px">
                    <col style="width:80px">
                    <col>
                    <col style="width:170px">
                    <col style="width:110px">
                </colgroup>
                <thead>
                    <tr>
                        <th class="mThSort" data-sortkey="0">Fecha <span class="mSortArrow"></span></th>
                        <th class="mThSort" data-sortkey="1">Mes <span class="mSortArrow"></span></th>
                        <th class="mThSort" data-sortkey="2" style="text-align:left">Concepto <span class="mSortArrow"></span></th>
                        <th class="mThSort" data-sortkey="3" style="text-align:left">Cuenta <span class="mSortArrow"></span></th>
                        <th class="mThSort" data-sortkey="4" style="text-align:right">Importe <span class="mSortArrow"></span></th>
                    </tr>
                </thead>
                <tbody>${tableRows}
                    <tr class="gtTotalRow" id="gtTotalRow">
                        <td colspan="4"><strong>Total</strong></td>
                        <td style="text-align:right" id="gtTotalCell"><strong>${formatEuro(total)}</strong></td>
                    </tr>
                </tbody>
            </table>
        </div>`

    const closePopup = () => {
        backdrop.remove()
        popup.remove()
    }
    backdrop.addEventListener("click", closePopup)
    document.body.appendChild(backdrop)
    document.body.appendChild(popup)
    document.getElementById("gtPopupCloseBtn")?.addEventListener("click", closePopup)
    const table = document.getElementById("gtPopupTable")
    if (table) bindTableSort(table, "metricasGt")

    const searchInput = document.getElementById("gtPopupSearch")
    if (searchInput) {
        searchInput.addEventListener("input", () => {
            const q = searchInput.value.trim().toLowerCase()
            let filtTotal = 0,
                filtCount = 0
            table?.querySelectorAll("tbody tr:not(.gtTotalRow)").forEach((tr) => {
                const match = !q || (tr.dataset.nombre || "").includes(q)
                tr.style.display = match ? "" : "none"
                if (match) {
                    filtTotal += parseFloat(tr.dataset.cantidad) || 0
                    filtCount++
                }
            })
            document.getElementById("gtTotalCell").innerHTML = `<strong>${formatEuro(filtTotal)}</strong>`
            document.getElementById("gtPopupTotalLabel").textContent =
                `Total: ${formatEuro(filtTotal)} · ${filtCount} movimientos`
            popup.querySelectorAll(".gtConcepto[data-concepto]").forEach((li) => {
                li.classList.toggle("active", li.dataset.concepto.toLowerCase() === q)
            })
        })
        if (opciones.busqueda) {
            searchInput.value = opciones.busqueda
            searchInput.dispatchEvent(new Event("input"))
        }
        searchInput.focus()

        // Pulsar un concepto del desglose filtra la tabla por él; pulsarlo otra vez quita el filtro.
        const filtrarPorConcepto = (li) => {
            const concepto = li.dataset.concepto
            searchInput.value = searchInput.value.trim().toLowerCase() === concepto.toLowerCase() ? "" : concepto
            searchInput.dispatchEvent(new Event("input"))
        }
        const desglose = popup.querySelector(".gtConceptos")
        desglose?.addEventListener("click", (e) => {
            const li = e.target.closest(".gtConcepto[data-concepto]")
            if (li) filtrarPorConcepto(li)
        })
        desglose?.addEventListener("keydown", (e) => {
            if (e.key !== "Enter" && e.key !== " ") return
            const li = e.target.closest(".gtConcepto[data-concepto]")
            if (!li) return
            e.preventDefault()
            filtrarPorConcepto(li)
        })
    }
}

// ── top-positions table ────────────────────────────────────────────────────

function mSortSummaries(summaries) {
    const totalCuenta = summaries.reduce((s, a) => s + Math.max(0, a.netoActualEur), 0)

    const withDerived = summaries.map((a) => ({
        ...a,
        rendPct: a.invertidoEur > 0 ? (a.rendimientoEur / a.invertidoEur) * 100 : 0,
        cartPct: totalCuenta > 0 ? (Math.max(0, a.netoActualEur) / totalCuenta) * 100 : 0
    }))

    const key = _metricasSortKey
    const dir = _metricasSortDir === "asc" ? 1 : -1

    withDerived.sort((a, b) => {
        const isStr = key === "name" || key === "type"
        const va = isStr ? (a[key] || "").toLowerCase() : (a[key] ?? 0)
        const vb = isStr ? (b[key] || "").toLowerCase() : (b[key] ?? 0)
        if (va < vb) return -dir
        if (va > vb) return dir
        return 0
    })

    return withDerived
}

function mUpdateSortArrows() {
    document.querySelectorAll(".mThSort").forEach((th) => {
        const arrow = th.querySelector(".mSortArrow")
        if (!arrow) return
        if (th.dataset.sortkey === _metricasSortKey) {
            arrow.textContent = _metricasSortDir === "asc" ? " ▲" : " ▼"
            th.classList.add("mThActive")
        } else {
            arrow.textContent = ""
            th.classList.remove("mThActive")
        }
    })
}

function mRenderTopTable(summaries) {
    const tbody = document.getElementById("metricasTopBody")
    if (!tbody) return

    const rows = mSortSummaries(summaries)

    tbody.innerHTML = rows
        .map((a, idx) => {
            const rClass = a.rendimientoEur >= 0 ? "mCellPos" : "mCellNeg"
            const typeLabel = M_TYPE_LABELS[a.type] || a.type
            const typeColor = M_TYPE_COLORS[a.type] || "#888"

            return `
        <tr>
            <td class="mTdRank">${idx + 1}</td>
            <td class="mTdName">${escapeMetricasHtml(a.name)}</td>
            <td><span class="mTypeBadge" style="background:${typeColor}22;color:${typeColor};border-color:${typeColor}44">${typeLabel}</span></td>
            <td>${formatEuro(a.netoActualEur)}</td>
            <td>${formatEuro(a.invertidoEur)}</td>
            <td class="${rClass}">${formatEuro(a.rendimientoEur)}</td>
            <td class="${rClass}">${formatPercent(a.rendPct)}</td>
            <td>
                <div class="mCartBar">
                    <div class="mCartBarFill" style="width:${Math.min(100, a.cartPct).toFixed(1)}%"></div>
                    <span>${a.cartPct.toFixed(1)} %</span>
                </div>
            </td>
        </tr>`
        })
        .join("")

    mUpdateSortArrows()
}

function mBindTableSort(summaries) {
    document.querySelectorAll(".mThSort").forEach((th) => {
        th.addEventListener("click", () => {
            const key = th.dataset.sortkey
            if (_metricasSortKey === key) {
                _metricasSortDir = _metricasSortDir === "asc" ? "desc" : "asc"
            } else {
                _metricasSortKey = key
                _metricasSortDir = "desc"
            }
            setChartPref("metricasSortKey", _metricasSortKey)
            setChartPref("metricasSortDir", _metricasSortDir)
            mRenderTopTable(summaries)
        })
    })
}

function mRenderIngresos(ingresosYearData) {
    const group = document.querySelector(".mkpiGroupIngresosPersonales")
    if (!group) return

    if (!ingresosYearData) {
        mSetKpi("mkpiIngresosTotal", "---")
        mSetKpi("mkpiIngresosRecurrentes", "---")
        mSetKpi("mkpiIngresosMovimientos", "---")
        return
    }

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

    const totalRecurrentes = (ingresosYearData.recurrentes || []).reduce(
        (s, row) => s + M_ING_KEYS.reduce((ms, k) => ms + parseEuroNumber(row.meses?.[k] || ""), 0),
        0
    )

    const totalMovimientos = Object.values(ingresosYearData.months || {}).reduce(
        (s, monthData) => s + (monthData?.rows || []).reduce((ms, row) => ms + parseEuroNumber(row.cantidad || ""), 0),
        0
    )

    mSetKpi("mkpiIngresosTotal", formatEuro(totalRecurrentes + totalMovimientos))
    mSetKpi("mkpiIngresosRecurrentes", formatEuro(totalRecurrentes))
    mSetKpi("mkpiIngresosMovimientos", formatEuro(totalMovimientos))
}
