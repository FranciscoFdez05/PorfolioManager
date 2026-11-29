// Planificación: resumen anual de activos.
//
// Qué se compró cada año, cuánto queda y cómo rinde hoy (servidor:
// /api/metricas/compras-anuales, mismo FIFO que la ficha del activo), y los días
// y velas diarias con más ganancia y más pérdida de la cartera
// (/api/portfolio/dias-extremos). Las cifras llegan hechas; aquí solo se
// eligen, se ordenan y se pintan.
//
// Reutiliza los estilos y los ayudantes de gráficos de Métricas (mCreateChart,
// M_CHART_DEFAULTS, M_TYPE_*), que index.html carga siempre. La parte de días y
// velas vive en resumen-anual-dias.js, que comparte este estado.

const RA_COLOR_COSTE = "#3a7bd5"
const RA_COLOR_VALOR = "#f7931a"
const RA_COLOR_POS = "#2ecc71"
const RA_COLOR_NEG = "#e74c3c"
const RA_COLOR_SIN_TIPO = "#888"
// Activos por lado en «Mejores y peores activos»: con más, la tarjeta se
// alarga más que el gráfico de al lado.
const RA_EXTREMOS_ACTIVOS = 3
const RA_PREF_ANIO = "resumenAnualAnio"
const RA_PREF_AMBITO = "resumenAnualAmbito"
const RA_PREF_MEDIDA = "resumenAnualMedida"
const RA_PREF_PLEGADAS = "resumenAnualPlegadas"
// El año se elige arriba (compras) y en Días y velas; los dos van a la par.
const RA_SELECTORES_ANIO = ["raYearToggle", "raDiasYearToggle"]

// Estado de la página: lo que llegó del servidor y lo elegido en los selectores.
// Los selectores repintan desde aquí sin volver a pedir nada.
let _raCompras = null
let _raDias = null
let _raAnio = null
let _raAmbito = "anio"
let _raMedida = "Eur"

/**
 * Entrada de la página: pide los dos resúmenes a la vez y los pinta.
 *
 * @returns {Promise<void>}
 */
async function initResumenAnualLogic() {
    _raAnio = null
    _raAmbito = getChartPref(RA_PREF_AMBITO, "anio") === "todo" ? "todo" : "anio"
    _raMedida = getChartPref(RA_PREF_MEDIDA, "Eur") === "Pct" ? "Pct" : "Eur"
    _raDiaElegido = null
    raEnlazarSelectoresDias()
    raEnlazarPlegado()

    const [compras, dias] = await Promise.all([
        raPedirJson("/api/metricas/compras-anuales"),
        raPedirJson("/api/portfolio/dias-extremos")
    ])
    document.getElementById("raLoading")?.classList.add("hidden")
    raRender(compras, dias)
}

/**
 * JSON de una ruta, o null si la petición o la respuesta fallan.
 *
 * Una sección que no carga se esconde en vez de tumbar la página entera.
 *
 * @param {string} url Ruta de la API.
 * @returns {Promise<object|null>}
 */
async function raPedirJson(url) {
    try {
        const respuesta = await fetch(url)
        if (!respuesta.ok) return null
        return await respuesta.json()
    } catch (error) {
        console.error(`[resumen-anual] ${url}`, error)
        return null
    }
}

/**
 * Pinta la página entera.
 *
 * @param {{anios: object[], total: object|null, sinTipo: string[]}|null} compras
 *     Respuesta de /api/metricas/compras-anuales.
 * @param {{anios: Object<string, object>, todo: object}|null} dias Respuesta de
 *     /api/portfolio/dias-extremos.
 */
function raRender(compras, dias) {
    const anios = Array.isArray(compras?.anios) ? compras.anios : []
    _raCompras = compras
    _raDias = dias?.todo ? dias : null

    document.getElementById("raVacio")?.classList.toggle("hidden", anios.length > 0 || Boolean(_raDias))
    document.getElementById("raSectionTotal")?.classList.toggle("hidden", !anios.length)
    document.getElementById("raSectionAnio")?.classList.toggle("hidden", !anios.length)
    document.getElementById("raSectionDias")?.classList.toggle("hidden", !_raDias)

    const disponibles = raAniosDisponibles(anios, _raDias)
    const preferido = _raAnio ?? getChartPref(RA_PREF_ANIO, null)
    _raAnio = disponibles.includes(String(preferido)) ? String(preferido) : (disponibles[0] ?? null)
    raPintarSelectorAnio(disponibles)

    if (anios.length) {
        raPintarTotal(compras.total)
        raPintarGraficosAnios(anios)
        raPintarNota(compras.sinTipo || [])
    }
    raPintarAnioElegido()
}

/**
 * Años que ofrece el selector: los de compras y los de días, del más reciente al
 * más antiguo, sin repetir.
 *
 * @param {object[]} anios Años de compras.
 * @param {{anios: Object<string, object>}|null} dias Extremos por año.
 * @returns {string[]}
 */
function raAniosDisponibles(anios, dias) {
    const todos = new Set([...anios.map((a) => String(a.anio)), ...Object.keys(dias?.anios || {})])
    return [...todos].sort((a, b) => Number(b) - Number(a))
}

/**
 * Pinta los selectores de año (el de compras y el de días comparten el año
 * elegido) y los engancha una sola vez.
 *
 * @param {string[]} disponibles Años, del más reciente al más antiguo.
 */
function raPintarSelectorAnio(disponibles) {
    RA_SELECTORES_ANIO.forEach((id) => {
        const toggle = document.getElementById(id)
        if (!toggle) return
        toggle.innerHTML = disponibles
            .map((y) => `<button class="mToggleBtn${y === _raAnio ? " active" : ""}" data-rayr="${y}">${y}</button>`)
            .join("")
        if (toggle.dataset.bound) return
        toggle.dataset.bound = "true"
        toggle.addEventListener("click", (e) => {
            const btn = e.target.closest("[data-rayr]")
            if (btn) raElegirAnio(btn.dataset.rayr)
        })
    })
}

/**
 * Cambia el año elegido, lo recuerda y repinta lo que depende de él.
 *
 * @param {string} anio Año elegido.
 */
function raElegirAnio(anio) {
    _raAnio = anio
    setChartPref(RA_PREF_ANIO, anio)
    RA_SELECTORES_ANIO.forEach((id) => {
        document
            .querySelectorAll(`#${id} .mToggleBtn`)
            .forEach((b) => b.classList.toggle("active", b.dataset.rayr === anio))
    })
    raPintarAnioElegido()
}

function raPintarAnioElegido() {
    const anios = _raCompras?.anios || []
    raPintarAnio(anios.find((a) => String(a.anio) === _raAnio))
    raPintarDias()
}

// ── Plegar secciones ─────────────────────────────────────────────────────────

/**
 * Hace que el título de cada sección la pliegue y despliegue, como en Métricas.
 *
 * Usa las mismas clases (mSectionCollapsed, mSectionBodyHidden) para que la
 * flecha y el ocultado se vean igual; lo plegado se recuerda en el navegador.
 */
function raEnlazarPlegado() {
    const plegadas = new Set(getChartPref(RA_PREF_PLEGADAS, []))
    document.querySelectorAll(".resumenAnualPage .metricasSection[id]").forEach((seccion) => {
        raAplicarPlegado(seccion, plegadas.has(seccion.id))
        const titulo = seccion.querySelector(".metricasSectionTitle")
        if (!titulo || titulo.dataset.bound) return
        titulo.dataset.bound = "true"
        titulo.addEventListener("click", () => {
            const actuales = new Set(getChartPref(RA_PREF_PLEGADAS, []))
            const plegar = !actuales.has(seccion.id)
            if (plegar) actuales.add(seccion.id)
            else actuales.delete(seccion.id)
            setChartPref(RA_PREF_PLEGADAS, [...actuales])
            raAplicarPlegado(seccion, plegar)
        })
    })
}

function raAplicarPlegado(seccion, plegada) {
    ;[...seccion.children]
        .filter((hijo) => !hijo.classList.contains("metricasSectionHeader"))
        .forEach((hijo) => hijo.classList.toggle("mSectionBodyHidden", plegada))
    seccion.querySelector(".metricasSectionTitle")?.classList.toggle("mSectionCollapsed", plegada)
}

// ── Todos los años ───────────────────────────────────────────────────────────

function raClaseSigno(valor, positiva, negativa) {
    if (valor === null || valor === undefined || valor === 0) return ""
    return valor > 0 ? positiva : negativa
}

function raPlural(n, singular, plural) {
    return `${n} ${n === 1 ? singular : plural}`
}

function raPintarTotal(total) {
    if (!total) return
    mSetKpi("rakpiTotalInvertido", formatEuro(total.comprado))
    mSetSub(
        "rakpiTotalActivos",
        `${raPlural(total.numActivos, "activo", "activos")} · ${raPlural(total.numAnios, "año", "años")}`
    )
    mSetKpi("rakpiTotalCosteVivo", formatEuro(total.costeVivo))
    mSetSub("rakpiTotalVendidoPct", `${formatPercent(total.pctVendido)} vendido`)
    mSetKpi("rakpiTotalCosteVendido", formatEuro(total.costeVendido))
    mSetSub(
        "rakpiTotalEntradas",
        total.costeComisiones > 0
            ? `${raPlural(total.entradas, "compra", "compras")} · ${formatEuro(total.costeComisiones)} en comisiones`
            : raPlural(total.entradas, "compra", "compras")
    )
    mSetKpi("rakpiTotalValor", formatEuro(total.valorActual))
    raPintarKpiRendimiento("rakpiTotalRend", "rakpiTotalRendPct", total)
}

function raPintarKpiRendimiento(idValor, idPct, datos) {
    mSetKpi(
        idValor,
        formatEuro(datos.rendimiento),
        raClaseSigno(datos.costeVivo > 0 ? datos.rendimiento : 0, "mPositive", "mNegative")
    )
    mSetSub(
        idPct,
        datos.rendimientoPct === null ? "Vendido entero" : formatPercent(datos.rendimientoPct),
        raClaseSigno(datos.rendimientoPct, "mPositive", "mNegative")
    )
}

function raEtiquetaAnio(anio) {
    return String(anio) === String(new Date().getFullYear()) ? `${anio} (YTD)` : String(anio)
}

function raPintarGraficosAnios(anios) {
    // Del más antiguo al más reciente, que es como se lee un eje temporal.
    const cronologico = [...anios].reverse()
    const labels = cronologico.map((a) => raEtiquetaAnio(a.anio))

    mCreateChart("raChartValor", {
        type: "bar",
        data: {
            labels,
            datasets: [
                raDatasetBarras(
                    "Coste en cartera",
                    cronologico.map((a) => a.costeVivo),
                    RA_COLOR_COSTE
                ),
                raDatasetBarras(
                    "Valor actual",
                    cronologico.map((a) => a.valorActual),
                    RA_COLOR_VALOR
                )
            ]
        },
        options: {
            ...M_CHART_DEFAULTS,
            plugins: {
                ...M_CHART_DEFAULTS.plugins,
                tooltip: { callbacks: { label: (c) => ` ${c.dataset.label}: ${formatEuro(c.raw)}` } }
            },
            scales: { x: mAxisX(), y: { ...mAxisY(), ticks: { color: "#ccd6f6", callback: (v) => formatEuro(v) } } }
        }
    })

    // Un año vendido entero no tiene porcentaje: se deja el hueco en vez de un 0.
    const pcts = cronologico.map((a) => a.rendimientoPct)
    mCreateChart("raChartRend", {
        type: "bar",
        data: {
            labels,
            datasets: [
                {
                    label: "Rendimiento (%)",
                    data: pcts,
                    backgroundColor: pcts.map((v) => (v >= 0 ? RA_COLOR_POS : RA_COLOR_NEG) + "cc"),
                    borderColor: pcts.map((v) => (v >= 0 ? RA_COLOR_POS : RA_COLOR_NEG)),
                    borderWidth: 1,
                    borderRadius: 4
                }
            ]
        },
        options: {
            ...M_CHART_DEFAULTS,
            plugins: {
                ...M_CHART_DEFAULTS.plugins,
                legend: { display: false },
                tooltip: {
                    callbacks: {
                        label: (c) => {
                            const anio = cronologico[c.dataIndex]
                            return ` ${formatPercent(c.raw)}  (${formatEuro(anio.rendimiento)})`
                        }
                    }
                }
            },
            scales: {
                x: mAxisX(),
                y: { ...mAxisY(), ticks: { color: "#ccd6f6", callback: (v) => formatPercent(v) } }
            }
        }
    })
}

function raDatasetBarras(label, data, color) {
    return { label, data, backgroundColor: color + "aa", borderColor: color, borderWidth: 1, borderRadius: 4 }
}

// ── Año elegido ──────────────────────────────────────────────────────────────

function raPintarAnio(anio) {
    const titulo = anio ? `Compras de ${anio.anio}` : "Compras del año"
    const label = document.getElementById("rakpiAnioLabel")
    if (label) label.textContent = titulo
    const encabezado = document.getElementById("raAnioTitulo")
    if (encabezado) encabezado.textContent = titulo

    if (!anio) {
        ;["rakpiInvertido", "rakpiCosteVivo", "rakpiCosteVendido", "rakpiValor", "rakpiRend"].forEach((id) =>
            mSetKpi(id, "---")
        )
        ;["rakpiActivos", "rakpiVendido", "rakpiPesoCartera", "rakpiRendPct"].forEach((id) => mSetSub(id, ""))
        raPintarTabla([], null)
        raPintarTipos([])
        raPintarExtremosActivos([])
        return
    }

    mSetKpi("rakpiInvertido", formatEuro(anio.comprado))
    mSetSub(
        "rakpiActivos",
        `${raPlural(anio.numActivos, "activo", "activos")} · ${raPlural(anio.entradas, "compra", "compras")}`
    )
    mSetKpi("rakpiCosteVivo", formatEuro(anio.costeVivo))
    mSetSub("rakpiVendido", `${formatPercent(anio.pctVendido)} vendido`)
    mSetKpi("rakpiCosteVendido", formatEuro(anio.costeVendido))
    mSetSub(
        "rakpiPesoCartera",
        anio.pesoCartera === null ? "" : `${formatPercent(anio.pesoCartera)} del coste en cartera`
    )
    mSetKpi("rakpiValor", formatEuro(anio.valorActual))
    raPintarKpiRendimiento("rakpiRend", "rakpiRendPct", anio)

    const activos = anio.activos || []
    raPintarTabla(activos, anio)
    raPintarTipos(activos)
    raPintarExtremosActivos(activos)
}

/**
 * Valor actual de los activos de un año sumado por tipo, de mayor a menor.
 *
 * Los vendidos enteros no aportan valor y no salen.
 *
 * @param {object[]} activos Activos del año.
 * @returns {{tipo: string, valor: number}[]}
 */
function raValorPorTipo(activos) {
    const porTipo = new Map()
    activos.forEach((a) => {
        if (!(a.valorActual > 0)) return
        const tipo = a.tipo || ""
        porTipo.set(tipo, (porTipo.get(tipo) || 0) + a.valorActual)
    })
    return [...porTipo].map(([tipo, valor]) => ({ tipo, valor })).sort((a, b) => b.valor - a.valor)
}

function raPintarTipos(activos) {
    const tipos = raValorPorTipo(activos)
    const total = tipos.reduce((s, t) => s + t.valor, 0)
    const colores = tipos.map((t) => M_TYPE_COLORS[t.tipo] || RA_COLOR_SIN_TIPO)
    mCreateChart("raChartTipos", {
        type: "doughnut",
        data: {
            labels: tipos.map((t) => M_TYPE_LABELS[t.tipo] || t.tipo || "Sin tipo"),
            datasets: [
                {
                    data: tipos.map((t) => t.valor),
                    backgroundColor: colores.map((c) => c + "cc"),
                    borderColor: colores,
                    borderWidth: 1
                }
            ]
        },
        options: {
            ...M_CHART_DEFAULTS,
            cutout: "62%",
            plugins: {
                ...M_CHART_DEFAULTS.plugins,
                legend: { ...M_CHART_DEFAULTS.plugins.legend, position: "right" },
                tooltip: { callbacks: { label: (c) => mGridTooltip(c.label, c.raw, total) } }
            }
        }
    })
}

/**
 * Activos del año con más y menos rendimiento porcentual de lo que queda.
 *
 * Solo entran los que siguen en cartera con coste: un vendido entero o una
 * entrada gratuita no tienen porcentaje. Un activo no sale en las dos listas:
 * con pocos activos, los peores son los que no están ya entre los mejores.
 *
 * @param {object[]} activos Activos del año.
 * @param {number} n Activos por lista.
 * @returns {{mejores: object[], peores: object[]}}
 */
function raExtremosActivos(activos, n = RA_EXTREMOS_ACTIVOS) {
    const medibles = activos
        .filter((a) => a.rendimientoPct !== null && a.rendimientoPct !== undefined)
        .sort((a, b) => b.rendimientoPct - a.rendimientoPct)
    const mejores = medibles.slice(0, n)
    const peores = medibles.slice(mejores.length).reverse().slice(0, n)
    return { mejores, peores }
}

function raPintarExtremosActivos(activos) {
    const caja = document.getElementById("raExtremosActivos")
    if (!caja) return
    const { mejores, peores } = raExtremosActivos(activos)
    if (!mejores.length) {
        caja.innerHTML = `<div class="raSinDatos">Nada de este año sigue en cartera.</div>`
        return
    }
    const lista = (titulo, filas) => `
        <div class="raExtremosGrupo">
            <div class="raExtremosTitulo">${titulo}</div>
            ${
                filas.length
                    ? filas
                          .map(
                              (a) => `
                <div class="raExtremosFila">
                    <span class="raExtremosNombre">${escapeHtml(a.nombre)}</span>
                    <span class="raMoney ${raClaseSigno(a.rendimiento, "mCellPos", "mCellNeg")}">${formatEuro(a.rendimiento)}</span>
                    <span class="${raClaseSigno(a.rendimientoPct, "mCellPos", "mCellNeg")}">${formatPercent(a.rendimientoPct)}</span>
                </div>`
                          )
                          .join("")
                    : `<div class="raSinDatos">---</div>`
            }
        </div>`
    caja.innerHTML = lista("Mejores", mejores) + lista("Peores", peores)
}

// Un cero en estas columnas es «no hubo», no un importe: el guion se lee antes.
function raImporteOGuion(valor) {
    return valor > 0 ? formatEuro(valor) : "---"
}

function raCeldaPorcentaje(valor) {
    return valor === null || valor === undefined ? "---" : formatPercent(valor)
}

function raPintarTabla(activos, anio) {
    const tbody = document.getElementById("raTablaBody")
    const pie = document.getElementById("raTablaPie")
    if (!tbody) return
    tbody.innerHTML = activos
        .map((a) => {
            const vivo = a.cantidadViva > 0
            const rClass = vivo ? raClaseSigno(a.rendimiento, "mCellPos", "mCellNeg") : ""
            const typeLabel = M_TYPE_LABELS[a.tipo] || a.tipo
            const typeColor = M_TYPE_COLORS[a.tipo] || RA_COLOR_SIN_TIPO
            return `
        <tr>
            <td class="mTdName">${escapeHtml(a.nombre)}</td>
            <td><span class="mTypeBadge" style="background:${typeColor}22;color:${typeColor};border-color:${typeColor}44">${escapeHtml(typeLabel)}</span></td>
            <td>${a.entradas ?? "---"}</td>
            <td class="raMoney">${formatEuro(a.comprado)}</td>
            <td class="raMoney">${a.precioMedio === null || a.precioMedio === undefined ? "---" : formatEuro(a.precioMedio)}</td>
            <td>${formatEuro(a.precioActual)}</td>
            <td>${formatPercent(a.pctVendido)}</td>
            <td class="raMoney">${raImporteOGuion(a.costeVendido)}</td>
            <td class="raMoney">${raImporteOGuion(a.costeComisiones)}</td>
            <td class="raMoney">${vivo ? formatEuro(a.costeVivo) : "---"}</td>
            <td class="raMoney">${vivo ? formatEuro(a.valorActual) : "---"}</td>
            <td>${vivo ? raCeldaPorcentaje(a.pesoAnio) : "---"}</td>
            <td class="raMoney ${rClass}">${vivo ? formatEuro(a.rendimiento) : "---"}</td>
            <td class="${rClass}">${raCeldaPorcentaje(a.rendimientoPct)}</td>
        </tr>`
        })
        .join("")

    if (!pie) return
    if (!anio) {
        pie.innerHTML = ""
        return
    }
    const rClass = anio.costeVivo > 0 ? raClaseSigno(anio.rendimiento, "mCellPos", "mCellNeg") : ""
    pie.innerHTML = `
        <tr class="raTablaTotal">
            <td>Total ${anio.anio}</td>
            <td></td>
            <td>${anio.entradas ?? "---"}</td>
            <td class="raMoney">${formatEuro(anio.comprado)}</td>
            <td></td>
            <td></td>
            <td>${formatPercent(anio.pctVendido)}</td>
            <td class="raMoney">${formatEuro(anio.costeVendido)}</td>
            <td class="raMoney">${formatEuro(anio.costeComisiones ?? 0)}</td>
            <td class="raMoney">${formatEuro(anio.costeVivo)}</td>
            <td class="raMoney">${formatEuro(anio.valorActual)}</td>
            <td>${anio.costeVivo > 0 ? "100,00 %" : "---"}</td>
            <td class="raMoney ${rClass}">${formatEuro(anio.rendimiento)}</td>
            <td class="${rClass}">${raCeldaPorcentaje(anio.rendimientoPct)}</td>
        </tr>`
}

function raPintarNota(sinTipo) {
    const nota = document.getElementById("raNota")
    if (!nota) return
    const avisoDivisa = sinTipo.length
        ? ` Sin tipo de cambio para ${sinTipo.join(", ")}: esos importes se suman sin convertir a euros.`
        : ""
    nota.textContent =
        "El rendimiento es el de lo que sigue en cartera de las compras de cada año, con el coste FIFO y " +
        "comisiones incluidas; lo vendido solo aparece como % y coste vendido, y su resultado está en Ventas. " +
        "Lo que se fue en comisiones en cripto o de red de las transferencias va en Comisiones, no como vendido. " +
        "El precio medio es el coste de todo lo comprado ese año entre las participaciones compradas." +
        avisoDivisa
    nota.classList.remove("hidden")
}
