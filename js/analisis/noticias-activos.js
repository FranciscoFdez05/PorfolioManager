// ── Fundamentales: resultados, dividendos y noticias de los activos ─────────
//
// Página de solo lectura con el mismo formato que la de Técnicos
// (fundamentales.js): una tabla ordenable con una fila por activo y un panel
// desplegable con el detalle. Muestra el último trimestre presentado frente al
// consenso, el siguiente, crecimiento interanual, precio objetivo, dividendos y
// los últimos titulares, todo de TradingView a través de /api/market/noticias.
// Dos vistas más: todas las noticias juntas y un calendario de fechas clave
// (resultados, ex-dividendo y pago de dividendo).
//
// El ticker de cada activo es el que ya resuelve `buildTVSymbol`: un activo sin
// "MERCADO:TICKER" resuelto se enseña sin datos en vez de adivinar uno. Los
// formateadores (fnPrice, fnPercentSigned...) y los estilos comunes (fnTable,
// fnDetailCol, fnPos...) son los de la página de Técnicos.

let _naRows = []
let _naActiveTypes = new Set(["all"])
let _naSearch = ""
let _naVista = "tabla"
let _naExpandedIds = new Set()
let _naMesCal = null // { anio, mes } con mes de 0 a 11
let _naCache = null // { ts, lang, rows }
const _NA_CACHE_TTL = 5 * 60 * 1000
// Mismo tope que acepta el backend por petición (MAX_SIMBOLOS en series_tradingview.py).
const _NA_MAX_TICKERS_POR_PETICION = 80
// Noticias que se ven en el desplegable de cada activo; el resto, en la vista
// Noticias filtrada por ese activo.
const _NA_NOTICIAS_EN_DETALLE = 10
// La vista Noticias puede juntar miles (hasta 200 por activo): se pintan por
// tandas para no generar todo el HTML de golpe a cada tecla del buscador.
const _NA_FEED_TANDA = 50
let _naFeedVisibles = _NA_FEED_TANDA
let _naFeedActivo = null // id de la fila cuyas noticias se ven solas, o null
const _NA_COLUMNAS = 16
// Resúmenes ya pedidos, por id de noticia: no cambian y se vuelven a abrir a menudo.
const _naResumenes = new Map()
// Pausa tras la última tecla antes de preguntar a TradingView, para no lanzar
// una búsqueda por cada letra.
const _NA_ESPERA_BUSQUEDA_MS = 350
const _NA_MIN_CARACTERES_BUSQUEDA = 2
const _NA_MAX_SUGERENCIAS = 8
let _naTimerBusqueda = null
// Cada búsqueda lleva un número: si llega la respuesta de una anterior después
// de la última, se descarta en vez de pisar las sugerencias buenas.
let _naBusquedaActual = 0
// El listener de "pulsar fuera" va en document, que sobrevive a cada visita a
// la página: se retira el de la visita anterior antes de poner el nuevo.
let _naAbortBuscador = null

const NA_TIPOS_EVENTO = {
    resultados: "Resultados",
    exDividendo: "Ex-dividendo",
    pagoDividendo: "Pago de dividendo"
}

async function initNoticiasActivosLogic() {
    _naActiveTypes = new Set(["all"])
    _naSearch = ""
    _naVista = "tabla"
    _naExpandedIds = new Set()
    _naFeedActivo = null
    _naFeedVisibles = _NA_FEED_TANDA
    _naMesCal = naMesActual()

    const typeFiltersEl = document.getElementById("naTypeFilters")
    const refreshBtn = document.getElementById("naRefreshBtn")
    const vistasEl = document.getElementById("naVistas")
    const pageEl = document.querySelector(".noticiasActivosPage")

    // "change" y no "click": mismo motivo que en fundamentales.js (el <label>
    // reenvía el click al checkbox y el toggle se deshacía a sí mismo).
    typeFiltersEl?.addEventListener("change", (e) => {
        const label = e.target.closest(".activosFilterBtn")
        if (!label || !label.dataset.type) return
        naToggleType(label.dataset.type)
        typeFiltersEl.querySelectorAll(".activosFilterBtn").forEach((b) => {
            const isActive = _naActiveTypes.has("all") || _naActiveTypes.has(b.dataset.type)
            b.classList.toggle("active", isActive)
            const input = b.querySelector("input")
            if (input) input.checked = isActive
        })
        _naFeedVisibles = _NA_FEED_TANDA
        naRender()
    })

    naInitBuscador()
    document.getElementById("naExternoCerrar")?.addEventListener("click", naCerrarExterno)

    vistasEl?.addEventListener("click", (e) => {
        const btn = e.target.closest("[data-vista]")
        if (!btn) return
        // Entrar en Noticias desde su botón es ver todas: el filtro por activo
        // solo se pone desde "Ver las N noticias de..." de cada activo.
        if (btn.dataset.vista === "noticias") _naFeedActivo = null
        naCambiarVista(btn.dataset.vista)
    })

    refreshBtn?.addEventListener("click", async () => {
        refreshBtn.disabled = true
        // En la vista Macro, Actualizar trae el calendario económico, que es lo que se ve.
        if (_naVista === "macro") await naMacroCargar(true)
        else await naLoadData(true)
        naRender()
        refreshBtn.disabled = false
    })
    naMacroInit()

    // Delegado en el contenedor de la página: tabla, feed y calendario se
    // regeneran enteros al filtrar.
    pageEl?.addEventListener("click", naOnPageClick)

    // Al volver con la caché caducada, el fragmento llega vacío: se pinta lo
    // último que se vio mientras la barra de abajo avisa de que se actualiza.
    if (_naRows.length) {
        document.getElementById("naLoading")?.style.setProperty("display", "none")
        naRender()
    }
    await naLoadData(false)
    naRender()
}

function naCambiarVista(vista) {
    if (!["tabla", "noticias", "calendario", "macro"].includes(vista)) return
    _naVista = vista
    _naFeedVisibles = _NA_FEED_TANDA
    if (vista === "macro" && typeof naMacroReiniciarDesplazamiento === "function") naMacroReiniciarDesplazamiento()
    document.querySelectorAll("#naVistas [data-vista]").forEach((b) => {
        const on = b.dataset.vista === _naVista
        b.classList.toggle("active", on)
        b.setAttribute("aria-pressed", String(on))
    })
    naRender()
}

function naOnPageClick(e) {
    if (e.target.closest("a")) return
    const verTodas = e.target.closest(".naVerTodas")
    if (verTodas) {
        _naFeedActivo = verTodas.dataset.activo || null
        naCambiarVista("noticias")
        document.getElementById("naFeed")?.scrollIntoView({ block: "start" })
        return
    }
    if (e.target.closest(".naFeedQuitar")) {
        _naFeedActivo = null
        _naFeedVisibles = _NA_FEED_TANDA
        naRender()
        return
    }
    if (e.target.closest(".naMasNoticias")) {
        _naFeedVisibles += _NA_FEED_TANDA
        naRender()
        return
    }
    const titular = e.target.closest(".naNoticiaToggle")
    if (titular) {
        naToggleResumen(titular.closest(".naNoticia"))
        return
    }
    const nav = e.target.closest(".naCalNav")
    if (nav) {
        const paso = Number(nav.dataset.mes)
        _naMesCal = paso === 0 ? naMesActual() : naSumarMeses(_naMesCal, paso)
        naRender()
        return
    }
    const expandBtn = e.target.closest(".naExpandBtn")
    if (expandBtn) {
        naToggleExpand(expandBtn.closest("tr")?.dataset.id)
        return
    }
    const fila = e.target.closest("tr.naRow")
    if (!fila) return
    const row = _naRows.find((r) => r.id === fila.dataset.id)
    if (row?.tvSymbol && typeof openTVChartModal === "function") openTVChartModal(row.tvSymbol, row.name)
}

// ── Buscador ─────────────────────────────────────────────────────────────
//
// La lupa abre un campo que hace dos cosas a la vez: filtra los activos de la
// cartera (tabla, noticias y calendario) y propone activos de TradingView,
// estén o no en la cartera, para ver sus resultados y noticias aparte.

function naInitBuscador() {
    const caja = document.getElementById("naSearchBox")
    const boton = document.getElementById("naSearchBtn")
    const input = document.getElementById("naSearch")
    const sugerencias = document.getElementById("naSugerencias")
    if (!caja || !boton || !input || !sugerencias) return

    boton.addEventListener("click", () => {
        const abrir = input.hidden
        input.hidden = !abrir
        caja.classList.toggle("open", abrir)
        if (abrir) {
            input.focus()
            return
        }
        input.value = ""
        naAlEscribir("")
    })

    input.addEventListener("input", () => naAlEscribir(input.value))
    input.addEventListener("keydown", (e) => {
        if (e.key === "Escape") boton.click()
        if (e.key === "ArrowDown") sugerencias.querySelector(".naSugerencia")?.focus()
    })
    sugerencias.addEventListener("keydown", (e) => {
        const actual = e.target.closest(".naSugerencia")
        if (!actual) return
        if (e.key === "ArrowDown") actual.nextElementSibling?.focus()
        if (e.key === "ArrowUp") (actual.previousElementSibling || input).focus()
        if (e.key === "Escape") boton.click()
    })
    sugerencias.addEventListener("click", (e) => {
        const item = e.target.closest(".naSugerencia")
        if (!item) return
        naOcultarSugerencias()
        naAbrirExterno(item.dataset.symbol, item.dataset.nombre)
    })
    // Al pulsar fuera, la lista se cierra; el texto escrito se conserva.
    _naAbortBuscador?.abort()
    _naAbortBuscador = new AbortController()
    document.addEventListener(
        "click",
        (e) => {
            if (caja.contains(e.target)) return
            naOcultarSugerencias()
        },
        { signal: _naAbortBuscador.signal }
    )
}

function naAlEscribir(texto) {
    _naSearch = texto.trim().toLowerCase()
    _naFeedVisibles = _NA_FEED_TANDA
    naRender()

    clearTimeout(_naTimerBusqueda)
    const consulta = texto.trim()
    if (consulta.length < _NA_MIN_CARACTERES_BUSQUEDA) {
        _naBusquedaActual++
        naOcultarSugerencias()
        return
    }
    _naTimerBusqueda = setTimeout(() => naBuscarEnTradingView(consulta), _NA_ESPERA_BUSQUEDA_MS)
}

async function naBuscarEnTradingView(consulta) {
    const numero = ++_naBusquedaActual
    naPintarSugerencias(null)
    try {
        const res = await fetch(`/api/tradingview/search?${new URLSearchParams({ q: consulta })}`)
        const data = await res.json()
        if (numero !== _naBusquedaActual) return
        if (!data.ok) throw new Error(data.error || "sin resultados")
        naPintarSugerencias(naSugerenciasValidas(data.results))
    } catch (err) {
        if (numero !== _naBusquedaActual) return
        naPintarSugerencias([], err.message)
    }
}

/**
 * Resultados del buscador de TradingView que se pueden consultar.
 *
 * Args:
 *     resultados: Lista de `/api/tradingview/search`.
 *
 * Returns:
 *     Como mucho `_NA_MAX_SUGERENCIAS` `{ symbol, nombre, exchange }`, solo con
 *     ticker "MERCADO:TICKER" (el único que acepta /api/market/noticias) y sin repetir.
 */
function naSugerenciasValidas(resultados) {
    const vistos = new Set()
    return (Array.isArray(resultados) ? resultados : [])
        .map((r) => ({
            symbol: String(r?.symbol || "").toUpperCase(),
            nombre: String(r?.description || r?.symbol || ""),
            exchange: String(r?.exchange || "")
        }))
        .filter((r) => r.symbol.includes(":") && !vistos.has(r.symbol) && vistos.add(r.symbol))
        .slice(0, _NA_MAX_SUGERENCIAS)
}

function naPintarSugerencias(lista, error = "") {
    const el = document.getElementById("naSugerencias")
    if (!el) return
    el.classList.remove("hidden")
    if (lista === null) {
        el.innerHTML = `<div class="naSugerenciasAviso">Buscando en TradingView...</div>`
        return
    }
    if (!lista.length) {
        el.innerHTML = `<div class="naSugerenciasAviso">${escapeHtml(error ? `No se pudo buscar (${error})` : "Sin activos que coincidan")}</div>`
        return
    }
    const enCartera = new Set(_naRows.map((r) => r.tvSymbol))
    el.innerHTML =
        `<div class="naSugerenciasAviso">Ver resultados y noticias de:</div>` +
        lista
            .map(
                (s) => `
            <button type="button" class="naSugerencia" role="option" data-symbol="${escapeHtml(s.symbol)}" data-nombre="${escapeHtml(s.nombre)}">
                <span class="naSugerenciaNombre">${escapeHtml(s.nombre)}</span>
                <span class="naSugerenciaTicker">${escapeHtml(s.symbol)}${enCartera.has(s.symbol) ? ` <span class="naSugerenciaCartera">en cartera</span>` : ""}</span>
            </button>`
            )
            .join("")
}

function naOcultarSugerencias() {
    const el = document.getElementById("naSugerencias")
    if (!el) return
    el.classList.add("hidden")
    el.innerHTML = ""
}

// ── Activo buscado ───────────────────────────────────────────────────────

async function naAbrirExterno(symbol, nombre) {
    const seccion = document.getElementById("naExterno")
    const cuerpo = document.getElementById("naExternoCuerpo")
    if (!seccion || !cuerpo || !symbol) return

    document.getElementById("naExternoNombre").textContent = nombre || symbol
    document.getElementById("naExternoTicker").textContent = symbol
    seccion.dataset.symbol = symbol
    seccion.classList.remove("hidden")
    cuerpo.innerHTML = `<div class="fnLoading">Cargando resultados y noticias...</div>`
    seccion.scrollIntoView({ block: "nearest" })

    const row = {
        ...naRowFromAsset({ id: `externo:${symbol}`, name: nombre || symbol, symbol }),
        tvSymbol: symbol,
        hasTicker: true
    }
    try {
        const datos = await naFetchDatos([symbol], naIdioma(), false)
        const d = datos[symbol] || {}
        row.resultados = d.resultados || null
        row.noticias = Array.isArray(d.noticias) ? d.noticias : []
        row.error = d.errorResultados || d.errorNoticias || null
    } catch (err) {
        row.error = err.message
    }
    // Otra búsqueda pudo abrir un activo distinto mientras llegaba la respuesta.
    if (seccion.dataset.symbol !== symbol) return
    cuerpo.innerHTML = naDetalleHtml(row, { todas: true })
}

function naCerrarExterno() {
    const seccion = document.getElementById("naExterno")
    if (!seccion) return
    seccion.classList.add("hidden")
    seccion.dataset.symbol = ""
    document.getElementById("naExternoCuerpo").innerHTML = ""
}

function naToggleType(type) {
    if (type === "all") {
        _naActiveTypes = new Set(["all"])
        return
    }
    _naActiveTypes.delete("all")
    if (_naActiveTypes.has(type)) _naActiveTypes.delete(type)
    else _naActiveTypes.add(type)
    if (_naActiveTypes.size === 0) _naActiveTypes.add("all")
}

// ── Datos ────────────────────────────────────────────────────────────────

function naIdioma() {
    return typeof idiomaActual === "function" ? idiomaActual() : "es"
}

function naRowFromAsset(asset) {
    const tvSymbolRaw = typeof buildTVSymbol === "function" ? String(buildTVSymbol(asset) || "") : ""
    const hasTicker = tvSymbolRaw.includes(":")
    return {
        id: asset.id,
        name: asset.name || asset.symbol || asset.id,
        symbol: asset.symbol || asset.name || asset.id,
        type: String(asset.type || "acciones").toLowerCase(),
        tvSymbol: hasTicker ? tvSymbolRaw.toUpperCase() : "",
        hasTicker,
        // Participaciones vivas según /api/activos: los activos de la watchlist o
        // ya vendidos del todo siguen en la tabla, pero no en el calendario.
        tienePosicion: Number(asset.participaciones) > 0,
        resultados: null,
        noticias: [],
        error: null
    }
}

// Troceado al tope del backend: con más activos que eso, una sola petición se
// rechazaría entera.
function naChunks(list, size) {
    const chunks = []
    for (let i = 0; i < list.length; i += size) chunks.push(list.slice(i, i + size))
    return chunks
}

async function naFetchDatos(tickers, lang, forceRefresh) {
    const datos = {}
    const chunks = naChunks(tickers, _NA_MAX_TICKERS_POR_PETICION)
    for (const [i, chunk] of chunks.entries()) {
        const params = new URLSearchParams({ symbols: chunk.join(","), lang })
        // Solo el primer trozo vacía la caché del servidor; si no, cada trozo
        // borraría lo que acaba de traer el anterior.
        if (forceRefresh && i === 0) params.set("refresh", "1")
        const res = await fetch(`/api/market/noticias?${params}`)
        const data = await res.json()
        if (data.ok) Object.assign(datos, data.data || {})
    }
    return datos
}

async function naLoadData(forceRefresh) {
    const loadingEl = document.getElementById("naLoading")
    const lang = naIdioma()

    if (!forceRefresh && _naCache && _naCache.lang === lang && Date.now() - _naCache.ts < _NA_CACHE_TTL) {
        _naRows = _naCache.rows
        naSetUpdatedLabel(_naCache.ts)
        // El fragmento nuevo trae el aviso de carga visible: con la caché no
        // hay nada que esperar.
        if (loadingEl) loadingEl.style.display = "none"
        return
    }

    // Con datos ya en pantalla, la tabla se queda tal cual y el aviso va en la
    // barra flotante de abajo a la derecha (core/progreso.js, la misma que el
    // seguimiento de wallets). El aviso centrado es solo para la primera carga,
    // cuando no hay nada que enseñar.
    const hayDatos = _naRows.length > 0
    const progreso =
        hayDatos && typeof iniciarProgreso === "function" ? iniciarProgreso("Actualizando fundamentales", 0) : null
    if (loadingEl) loadingEl.style.display = hayDatos ? "none" : "flex"

    try {
        const res = await fetch("/api/activos")
        const data = await res.json()
        const assets = (Array.isArray(data.assets) ? data.assets : []).filter(Boolean)
        const rows = assets.map(naRowFromAsset)

        const tickers = [...new Set(rows.filter((r) => r.hasTicker).map((r) => r.tvSymbol))]
        progreso?.paso(
            `Resultados, dividendos y noticias de ${tickers.length} activo${tickers.length === 1 ? "" : "s"}`
        )
        let datos = {}
        if (tickers.length) {
            try {
                datos = await naFetchDatos(tickers, lang, forceRefresh)
            } catch (err) {
                /* Sin conexión: las filas salen sin datos, nunca con datos inventados. */
                console.warn("Fundamentales: sin noticias ni resultados", err)
            }
        }

        rows.forEach((row) => {
            const d = row.hasTicker ? datos[row.tvSymbol] : null
            if (!d) return
            row.resultados = d.resultados || null
            row.noticias = Array.isArray(d.noticias) ? d.noticias : []
            row.error = d.errorResultados || d.errorNoticias || null
        })

        _naRows = rows
        _naCache = { ts: Date.now(), lang, rows }
        naSetUpdatedLabel(_naCache.ts)
    } catch (err) {
        console.error("Fundamentales: error cargando datos", err)
        // Si falla una actualización, se queda lo que ya se veía en vez de vaciar la tabla.
        if (!hayDatos) _naRows = []
        if (hayDatos) window.showToast?.("No se pudieron actualizar los fundamentales", { type: "error" })
    } finally {
        progreso?.terminar()
        if (loadingEl) loadingEl.style.display = "none"
    }
}

function naSetUpdatedLabel(ts) {
    const el = document.getElementById("naUpdated")
    if (!el) return
    el.textContent = `Actualizado ${new Date(ts).toLocaleTimeString(uiLocale(), { hour: "2-digit", minute: "2-digit" })}`
}

// ── Filtro ───────────────────────────────────────────────────────────────

function naPasaTipo(row) {
    return _naActiveTypes.has("all") || _naActiveTypes.has(row.type)
}

function naPasaBusqueda(row) {
    if (!_naSearch) return true
    const titulares = row.noticias.map((n) => n.titulo).join(" ")
    return `${row.name} ${row.symbol} ${row.tvSymbol} ${titulares}`.toLowerCase().includes(_naSearch)
}

function naFilasFiltradas() {
    return _naRows.filter((row) => naPasaTipo(row) && naPasaBusqueda(row))
}

// ── Render ───────────────────────────────────────────────────────────────

function naRender() {
    const filas = naFilasFiltradas()
    const tableWrap = document.getElementById("naTableWrap")
    const feedEl = document.getElementById("naFeed")
    const calEl = document.getElementById("naCalendario")
    const emptyEl = document.getElementById("naEmpty")
    const countEl = document.getElementById("naCount")
    if (!tableWrap || !feedEl || !calEl) return

    if (countEl) countEl.textContent = `${filas.length} activo${filas.length === 1 ? "" : "s"}`

    // La vista Macro no depende de los activos: tiene sus propios filtros y datos.
    const esMacro = _naVista === "macro"
    document.getElementById("naMacro")?.classList.toggle("hidden", !esMacro)
    document.getElementById("naLeyenda")?.classList.toggle("hidden", _naVista !== "tabla")
    if (esMacro) {
        emptyEl?.classList.add("hidden")
        ;[tableWrap, feedEl, calEl].forEach((el) => el.classList.add("hidden"))
        naMacroMostrar()
        return
    }

    const vacio = !filas.length
    emptyEl?.classList.toggle("hidden", !vacio)
    tableWrap.classList.toggle("hidden", vacio || _naVista !== "tabla")
    feedEl.classList.toggle("hidden", vacio || _naVista !== "noticias")
    calEl.classList.toggle("hidden", vacio || _naVista !== "calendario")
    if (vacio) return

    if (_naVista === "tabla") naRenderTabla(filas)
    else if (_naVista === "noticias") feedEl.innerHTML = naFeedHtml(filas)
    else naRenderCalendario(filas)
}

// ── Tabla ────────────────────────────────────────────────────────────────

function naRenderTabla(filas) {
    const tbody = document.getElementById("naTableBody")
    const table = document.getElementById("naTable")
    if (!tbody) return
    tbody.innerHTML = filas.map((row, idx) => naFilaHtml(row, idx + 1)).join("")

    if (table && typeof bindTableSort === "function") {
        const primeraVez = !table._sortBound
        bindTableSort(table, "noticiasActivos")
        // `bindTableSort` ordena todas las <tr> por igual y separaría cada panel
        // de su fila: tras cada orden se vuelve a colocar debajo. El listener va
        // después del suyo, así que corre cuando la tabla ya está ordenada.
        if (primeraVez) table.querySelector("thead")?.addEventListener("click", () => naReunirDetalles(tbody))
        table._reSort && table._reSort()
    }
    naReunirDetalles(tbody)
}

function naReunirDetalles(tbody) {
    tbody.querySelectorAll("tr.naRow").forEach((fila) => {
        const safeId = typeof CSS !== "undefined" && CSS.escape ? CSS.escape(fila.dataset.id) : fila.dataset.id
        const detalle = tbody.querySelector(`tr.naDetailRow[data-detail-for="${safeId}"]`)
        if (detalle) fila.after(detalle)
    })
}

function naPotencial(r) {
    // El scanner da el objetivo en la divisa de los estados financieros (BME:SAN
    // cotiza en EUR y su objetivo llega en USD). Con divisas distintas no hay
    // potencial: compararía cifras en monedas diferentes.
    const precio = fnToNumber(r?.precio)
    const medio = fnToNumber(r?.objetivo?.medio)
    if (!precio || medio === null || r.divisaCifras !== r.divisa) return null
    return (medio / precio - 1) * 100
}

function naCeldaPct(value) {
    const num = fnToNumber(value)
    const cls = num > 0 ? "fnPos" : num < 0 ? "fnNeg" : ""
    // El color va en un <span>: en la celda lo pisa el `color` de `.metricasTable td`.
    return `<td class="fnColNum"><span class="${cls}">${fnPercentSigned(num, 1)}</span></td>`
}

function naFilaHtml(row, rank) {
    const r = row.resultados || {}
    const u = r.ultimo || {}
    const p = r.proximo || {}
    const c = r.crecimiento || {}
    const d = r.dividendos || {}
    const expanded = _naExpandedIds.has(row.id)

    const mainRow = `
        <tr class="fnRow naRow ${row.hasTicker ? "" : "fnRowNd"}" data-id="${escapeHtml(row.id)}">
            <td class="mTdRank">${rank}</td>
            <td class="fnCellAsset">
                <span class="fnAssetName">${escapeHtml(row.name)}</span>
                <span class="fnAssetTicker">${escapeHtml(row.tvSymbol || row.symbol)}</span>
            </td>
            <td><span class="fnTypeBadge" data-type="${escapeHtml(row.type)}">${escapeHtml(fnTypeLabel(row.type))}</span></td>
            <td class="fnColNum">${row.hasTicker ? naFechaCorta(u.fecha) : `<span class="fnNd">Sin ticker TradingView</span>`}</td>
            <td class="fnColNum">${fnMoneyFull(u.bpaReal, r.divisaCifras, 2)}</td>
            ${naCeldaPct(u.bpaSorpresaPct)}
            <td class="fnColNum">${fnMarketCap(u.ventasReal, r.divisaCifras)}</td>
            ${naCeldaPct(u.ventasSorpresaPct)}
            <td class="fnColNum">${naFechaCorta(p.fecha)}</td>
            ${naCeldaPct(c.ventasInteranualPct)}
            ${naCeldaPct(c.beneficioInteranualPct)}
            <td class="fnColNum">${fnPrice(r.objetivo?.medio, r.divisaCifras)}</td>
            ${naCeldaPct(naPotencial(r))}
            <td class="fnColNum">${naFechaCorta(naProximoExDividendo(d))}</td>
            <td class="fnColNum">${row.hasTicker ? row.noticias.length : "—"}</td>
            <td class="fnColExpand">${
                row.hasTicker
                    ? `<button type="button" class="fnExpandBtn naExpandBtn ${expanded ? "fnExpandOpen" : ""}" title="Ver resultados, dividendos y noticias">▾</button>`
                    : ""
            }</td>
        </tr>`

    const detailRow = row.hasTicker
        ? `<tr class="fnDetailRow naDetailRow ${expanded ? "" : "hidden"}" data-detail-for="${escapeHtml(row.id)}">
               <td colspan="${_NA_COLUMNAS}">${naDetalleHtml(row)}</td>
           </tr>`
        : ""

    return mainRow + detailRow
}

/**
 * Próxima fecha ex-dividendo: la anunciada o, si la última aún no ha llegado, esa.
 *
 * Args:
 *     d: Bloque `dividendos` de los resultados (puede ser {}).
 *     ahoraMs: Instante de referencia en milisegundos.
 *
 * Returns:
 *     Segundos Unix, o null si no hay ninguna futura.
 */
function naProximoExDividendo(d, ahoraMs = Date.now()) {
    const hoy = naDiaClave(ahoraMs / 1000)
    return [d.exProximo, d.exUltimo].find((f) => fnToNumber(f) !== null && naDiaClave(f) >= hoy) ?? null
}

function naToggleExpand(id) {
    if (!id) return
    if (_naExpandedIds.has(id)) _naExpandedIds.delete(id)
    else _naExpandedIds.add(id)

    const open = _naExpandedIds.has(id)
    const safeId = typeof CSS !== "undefined" && CSS.escape ? CSS.escape(id) : id
    document.querySelector(`tr.naDetailRow[data-detail-for="${safeId}"]`)?.classList.toggle("hidden", !open)
    document.querySelector(`tr.naRow[data-id="${safeId}"] .naExpandBtn`)?.classList.toggle("fnExpandOpen", open)
}

// ── Panel desplegable ────────────────────────────────────────────────────

/**
 * Panel con resultados, dividendos y noticias de un activo.
 *
 * Args:
 *     row: Fila del activo.
 *     opciones.todas: true para enseñar todas las noticias (activo buscado con
 *         la lupa, que no tiene fila en la vista Noticias); si no, las
 *         `_NA_NOTICIAS_EN_DETALLE` más recientes y un botón para ver el resto.
 *
 * Returns:
 *     HTML del panel.
 */
function naDetalleHtml(row, { todas = false } = {}) {
    const r = row.resultados
    const columnas = r
        ? [naDetUltimo(r), naDetProximo(r), naDetCrecimientoObjetivo(r), naDetDividendos(r)].join("")
        : `<div class="fnDetailCol"><span class="fnNd">Sin resultados ni dividendos para este tipo de activo</span></div>`
    const error = row.error
        ? `<p class="naError" title="${escapeHtml(row.error)}">Datos incompletos: ${escapeHtml(row.error)}</p>`
        : ""
    return `
        <div class="fnDetailGrid">${columnas}</div>
        <div class="naDetalleNoticias ${todas ? "naNoticiasScroll" : ""}">
            ${fnDetailColHead(row.noticias.length ? `Últimas noticias (${row.noticias.length})` : "Últimas noticias")}
            ${naNoticiasHtml(todas ? row.noticias : row.noticias.slice(0, _NA_NOTICIAS_EN_DETALLE))}
            ${naBotonVerTodasHtml(row, todas)}
        </div>
        ${error}`
}

function naRealVsEstimado(label, real, estimado, sorpresa, formato) {
    if (fnToNumber(real) === null && fnToNumber(estimado) === null) return ""
    const num = fnToNumber(sorpresa)
    const cls = num > 0 ? "fnPos" : num < 0 ? "fnNeg" : ""
    const sorpresaHtml = num === null ? "" : ` <span class="naSorpresa ${cls}">${fnPercentSigned(num, 1)}</span>`
    return fnDetailLine(
        label,
        `${formato(real)} <small class="naEstimado">est. ${formato(estimado)}</small>${sorpresaHtml}`
    )
}

function naDetUltimo(r) {
    const u = r.ultimo || {}
    const bpa = (v) => fnMoneyFull(v, r.divisaCifras, 2)
    const ventas = (v) => naCompacto(v, r.divisaCifras)
    const lineas =
        naRealVsEstimado("BPA", u.bpaReal, u.bpaEstimado, u.bpaSorpresaPct, bpa) +
        naRealVsEstimado("Ventas", u.ventasReal, u.ventasEstimado, u.ventasSorpresaPct, ventas)
    return `
        <div class="fnDetailCol">
            ${fnDetailColHead("Último trimestre")}
            ${fnToNumber(u.fecha) === null ? "" : fnDetailLine("Presentado", naFechaLarga(u.fecha, true))}
            ${lineas || `<span class="fnNd">Sin resultados presentados</span>`}
        </div>`
}

function naDetProximo(r) {
    const p = r.proximo || {}
    const lineas = [
        fnToNumber(p.fecha) === null
            ? ""
            : fnDetailLine(
                  "Fecha",
                  `${naFechaLarga(p.fecha, true)} <small class="naEstimado">${escapeHtml(naRelativo(p.fecha))}</small>`
              ),
        fnToNumber(p.bpaEstimado) === null
            ? ""
            : fnDetailLine("BPA estimado", fnMoneyFull(p.bpaEstimado, r.divisaCifras, 2)),
        fnToNumber(p.ventasEstimado) === null
            ? ""
            : fnDetailLine("Ventas estimadas", naCompacto(p.ventasEstimado, r.divisaCifras))
    ].join("")
    return `
        <div class="fnDetailCol">
            ${fnDetailColHead("Próximos resultados")}
            ${lineas || `<span class="fnNd">Sin fecha anunciada</span>`}
        </div>`
}

function naDetCrecimientoObjetivo(r) {
    const c = r.crecimiento || {}
    const o = r.objetivo || {}
    const pct = (value) => {
        const num = fnToNumber(value)
        const cls = num > 0 ? "fnPos" : num < 0 ? "fnNeg" : ""
        return `<span class="${cls}">${fnPercentSigned(num, 1)}</span>`
    }
    const potencial = naPotencial(r)
    const lineas = [
        fnToNumber(c.ventasInteranualPct) === null
            ? ""
            : fnDetailLine("Ventas (12 meses, interanual)", pct(c.ventasInteranualPct)),
        fnToNumber(c.beneficioInteranualPct) === null
            ? ""
            : fnDetailLine("Beneficio neto (12 meses, interanual)", pct(c.beneficioInteranualPct)),
        fnToNumber(o.medio) === null
            ? ""
            : fnDetailLine(
                  "Precio objetivo medio",
                  `${fnPrice(o.medio, r.divisaCifras)}${potencial === null ? "" : ` ${pct(potencial)}`}`
              ),
        fnToNumber(o.bajo) === null
            ? ""
            : fnDetailLine(
                  "Rango de objetivos",
                  `${fnPrice(o.bajo, r.divisaCifras)} – ${fnPrice(o.alto, r.divisaCifras)}`
              )
    ].join("")
    return `
        <div class="fnDetailCol">
            ${fnDetailColHead("Crecimiento y analistas")}
            ${lineas || `<span class="fnNd">Sin datos</span>`}
        </div>`
}

function naDetDividendos(r) {
    const d = r.dividendos || {}
    const linea = (label, fecha) => (fnToNumber(fecha) === null ? "" : fnDetailLine(label, naFechaLarga(fecha, true)))
    const importe = (label, value) =>
        fnToNumber(value) === null ? "" : fnDetailLine(label, naImporte(value, r.divisa))
    const lineas = [
        importe("Próximo dividendo", d.importeProximo),
        linea("Próximo ex-dividendo", d.exProximo),
        linea("Próximo pago", d.pagoProximo),
        importe("Último dividendo", d.importeUltimo),
        linea("Último ex-dividendo", d.exUltimo),
        linea("Último pago", d.pagoUltimo)
    ].join("")
    return `
        <div class="fnDetailCol">
            ${fnDetailColHead("Dividendos")}
            ${lineas || `<span class="fnNd">No reparte dividendo</span>`}
        </div>`
}

// ── Noticias ─────────────────────────────────────────────────────────────

function naNoticiaHtml(noticia, activo) {
    const resumen = _naResumenes.get(noticia.id)
    const meta = [noticia.fuente, naRelativo(noticia.publicado)].filter(Boolean).map(escapeHtml).join(" · ")
    const enlace = noticia.url
        ? `<a class="naNoticiaLink" href="${escapeHtml(noticia.url)}" target="_blank" rel="noopener noreferrer">Leer en TradingView ↗</a>`
        : ""
    const chipActivo = activo ? `<span class="naNoticiaActivo">${escapeHtml(activo)}</span>` : ""
    const nivel = naNivelNoticia(noticia)
    const etiqueta = NA_NIVELES_NOTICIA[nivel]
    const descripcion = `Importancia ${etiqueta.toLowerCase()} (estimada por el titular)${noticia.motivo ? `: ${noticia.motivo}` : ""}`
    // El texto acompaña al color en media y crítica: el punto solo no lo distingue quien no ve bien los colores.
    const textoNivel =
        nivel > 1
            ? `<span class="naNivelTexto" data-nivel="${nivel}">${escapeHtml(etiqueta)}${noticia.motivo ? ` · ${escapeHtml(noticia.motivo)}` : ""}</span>`
            : ""
    return `
        <li class="naNoticia" data-id="${escapeHtml(noticia.id)}" data-nivel="${nivel}">
            <button type="button" class="naNoticiaToggle" aria-expanded="false">
                <span class="naNivel" data-nivel="${nivel}" title="${escapeHtml(descripcion)}" aria-label="${escapeHtml(descripcion)}"></span>
                <span class="naNoticiaTexto">
                    <span class="naNoticiaTitulo">${escapeHtml(noticia.titulo)}</span>
                    <span class="naNoticiaMeta">${textoNivel}${chipActivo}${meta}</span>
                </span>
            </button>
            <div class="naResumen hidden">
                <p class="naResumenTexto">${resumen === undefined ? "" : escapeHtml(resumen || "Esta noticia no trae resumen.")}</p>
                ${enlace}
            </div>
        </li>`
}

const NA_NIVELES_NOTICIA = { 1: "Baja", 2: "Media", 3: "Crítica" }

/**
 * Nivel de importancia de una noticia (1 a 3) tal como lo estima el backend.
 *
 * Args:
 *     noticia: Titular de /api/market/noticias.
 *
 * Returns:
 *     1, 2 o 3; 1 si no trae nivel o trae uno desconocido.
 */
function naNivelNoticia(noticia) {
    const nivel = Number(noticia?.importancia)
    return NA_NIVELES_NOTICIA[nivel] ? nivel : 1
}

function naBotonVerTodasHtml(row, todas) {
    if (todas || row.noticias.length <= _NA_NOTICIAS_EN_DETALLE) return ""
    return `<button type="button" class="secondaryButton naVerTodas" data-activo="${escapeHtml(row.id)}">Ver las ${row.noticias.length} noticias de ${escapeHtml(row.name)}</button>`
}

function naNoticiasHtml(noticias) {
    if (!noticias.length) return `<p class="fnNd naSinNoticias">Sin noticias recientes</p>`
    return `<ul class="naNoticias">${noticias.map((n) => naNoticiaHtml(n, "")).join("")}</ul>`
}

/**
 * Titulares de todas las filas en una sola lista, del más reciente al más antiguo.
 *
 * Una misma noticia puede salir en varios activos (p. ej. un artículo sobre dos
 * bancos): aparece una vez, con los nombres de todos ellos.
 *
 * Args:
 *     filas: Filas ya filtradas.
 *
 * Returns:
 *     Lista de `{ noticia, activos }` con todas las noticias.
 */
function naFeedUnificado(filas) {
    const porId = new Map()
    filas.forEach((row) => {
        row.noticias.forEach((noticia) => {
            const existente = porId.get(noticia.id)
            if (existente) existente.activos.push(row.name)
            else porId.set(noticia.id, { noticia, activos: [row.name] })
        })
    })
    return [...porId.values()].sort((a, b) => (b.noticia.publicado || 0) - (a.noticia.publicado || 0))
}

function naFeedHtml(filas) {
    const activo = _naFeedActivo ? _naRows.find((r) => r.id === _naFeedActivo) : null
    const origen = activo ? filas.filter((r) => r.id === activo.id) : filas
    const feed = naFeedUnificado(origen)
    const filtro = activo
        ? `<div class="naFeedFiltro">Solo noticias de <strong>${escapeHtml(activo.name)}</strong>
               <button type="button" class="naFeedQuitar">Ver las de todos los activos</button></div>`
        : ""
    if (!feed.length) return `${filtro}<p class="fnNd">Sin noticias recientes para estos activos.</p>`

    const visibles = feed.slice(0, _naFeedVisibles)
    const quedan = feed.length - visibles.length
    const mas = quedan
        ? `<button type="button" class="secondaryButton naMasNoticias">Mostrar más (quedan ${quedan})</button>`
        : ""
    const desde = naEtiquetaDia(feed[feed.length - 1].noticia.publicado)
    const resumen = `<p class="naFeedResumen">${feed.length} noticia${feed.length === 1 ? "" : "s"}${desde ? ` · la más antigua: ${escapeHtml(desde.toLowerCase())}` : ""}</p>`
    // Sin chip de activo cuando se ven las de uno solo: ya lo dice el filtro.
    return `${filtro}${resumen}<ul class="naNoticias naFeedLista">${naFeedConDiasHtml(visibles, !activo)}</ul>${mas}`
}

/**
 * Noticias del feed con una cabecera cada vez que cambia el día (local).
 *
 * Args:
 *     items: `{ noticia, activos }` ya ordenados del más reciente al más antiguo.
 *     conActivo: Si cada noticia enseña los activos a los que se refiere.
 *     ahoraMs: Instante de referencia en milisegundos.
 *
 * Returns:
 *     HTML de los <li>, cabeceras de día incluidas.
 */
function naFeedConDiasHtml(items, conActivo = true, ahoraMs = Date.now()) {
    let diaActual = null
    return items
        .map(({ noticia, activos }) => {
            const dia = naEtiquetaDia(noticia.publicado, ahoraMs)
            const cabecera = dia !== diaActual ? `<li class="naFeedDia">${escapeHtml(dia || "Sin fecha")}</li>` : ""
            diaActual = dia
            return cabecera + naNoticiaHtml(noticia, conActivo ? activos.join(", ") : "")
        })
        .join("")
}

/**
 * Nombre del día de una noticia: "Hoy", "Ayer" o la fecha (con el año si no es el actual).
 *
 * Args:
 *     segundos: Instante en segundos Unix.
 *     ahoraMs: Instante de referencia en milisegundos.
 *
 * Returns:
 *     El texto, o "" si no hay fecha.
 */
function naEtiquetaDia(segundos, ahoraMs = Date.now()) {
    const ts = fnToNumber(segundos)
    if (ts === null) return ""
    const fecha = new Date(ts * 1000)
    const hoy = new Date(ahoraMs)
    const inicioDia = (f) => new Date(f.getFullYear(), f.getMonth(), f.getDate()).getTime()
    const dias = Math.round((inicioDia(hoy) - inicioDia(fecha)) / 86400000)
    if (dias === 0) return "Hoy"
    if (dias === 1) return "Ayer"
    const opciones = { weekday: "long", day: "numeric", month: "long" }
    if (fecha.getFullYear() !== hoy.getFullYear()) opciones.year = "numeric"
    const texto = fecha.toLocaleDateString(uiLocale(), opciones)
    return texto.charAt(0).toUpperCase() + texto.slice(1)
}

async function naToggleResumen(item) {
    if (!item) return
    const panel = item.querySelector(".naResumen")
    const boton = item.querySelector(".naNoticiaToggle")
    const abrir = panel.classList.contains("hidden")
    panel.classList.toggle("hidden", !abrir)
    boton.setAttribute("aria-expanded", String(abrir))
    if (!abrir) return

    const id = item.dataset.id
    const texto = panel.querySelector(".naResumenTexto")
    if (_naResumenes.has(id)) {
        texto.textContent = _naResumenes.get(id) || "Esta noticia no trae resumen."
        return
    }
    texto.textContent = "Cargando resumen..."
    try {
        const params = new URLSearchParams({ id, lang: naIdioma() })
        const res = await fetch(`/api/market/noticia?${params}`)
        const data = await res.json()
        if (!data.ok) throw new Error(data.error || "sin resumen")
        _naResumenes.set(id, data.resumen || "")
        texto.textContent = data.resumen || "Esta noticia no trae resumen."
    } catch (err) {
        // No se guarda: el siguiente clic lo vuelve a intentar.
        texto.textContent = `No se pudo cargar el resumen (${err.message}).`
    }
}

// ── Calendario ───────────────────────────────────────────────────────────

/**
 * Fechas clave de las filas: resultados (presentados y próximos), ex-dividendo y pago.
 *
 * Solo de los activos con posición abierta: lo que está en la watchlist o ya se
 * vendió del todo no tiene resultados ni dividendos que te afecten.
 *
 * Args:
 *     filas: Filas ya filtradas.
 *
 * Returns:
 *     Lista de `{ clave, fecha, tipo, row, importe, divisa }` ordenada por día y
 *     nombre, sin repetir el mismo evento del mismo activo el mismo día.
 */
function naEventos(filas) {
    const eventos = []
    const vistos = new Set()
    const anadirEvento = (row, tipo, fecha, importe = null, divisa = null) => {
        if (fnToNumber(fecha) === null) return
        const clave = naDiaClave(fecha)
        const id = `${tipo}|${clave}|${row.id}`
        if (vistos.has(id)) return
        vistos.add(id)
        eventos.push({ clave, fecha, tipo, row, importe: fnToNumber(importe), divisa })
    }
    filas.forEach((row) => {
        const r = row.resultados
        if (!r || !row.tienePosicion) return
        const d = r.dividendos || {}
        anadirEvento(row, "resultados", r.ultimo?.fecha)
        anadirEvento(row, "resultados", r.proximo?.fecha)
        anadirEvento(row, "exDividendo", d.exUltimo, d.importeUltimo, r.divisa)
        anadirEvento(row, "exDividendo", d.exProximo, d.importeProximo, r.divisa)
        anadirEvento(row, "pagoDividendo", d.pagoUltimo, d.importeUltimo, r.divisa)
        anadirEvento(row, "pagoDividendo", d.pagoProximo, d.importeProximo, r.divisa)
    })
    return eventos.sort((a, b) => a.clave.localeCompare(b.clave) || a.row.name.localeCompare(b.row.name))
}

function naRenderCalendario(filas) {
    const tituloEl = document.getElementById("naCalTitulo")
    const gridEl = document.getElementById("naCalGrid")
    const agendaEl = document.getElementById("naAgenda")
    if (!gridEl || !agendaEl) return

    const { anio, mes } = _naMesCal
    const prefijo = `${anio}-${String(mes + 1).padStart(2, "0")}-`
    const delMes = naEventos(filas).filter((ev) => ev.clave.startsWith(prefijo))

    if (tituloEl) {
        tituloEl.textContent = new Date(Date.UTC(anio, mes, 1)).toLocaleDateString(uiLocale(), {
            month: "long",
            year: "numeric",
            timeZone: "UTC"
        })
    }
    gridEl.innerHTML = naCalendarioGridHtml(anio, mes, delMes)
    agendaEl.innerHTML = delMes.length
        ? delMes.map(naAgendaItemHtml).join("")
        : `<li class="fnNd">Sin resultados ni dividendos de tus posiciones este mes.</li>`
}

function naEventoChip(ev) {
    return `<span class="naEvento" data-tipo="${ev.tipo}" title="${escapeHtml(`${NA_TIPOS_EVENTO[ev.tipo]} · ${ev.row.name}`)}">${escapeHtml(ev.row.name)}</span>`
}

/**
 * Rejilla del mes empezando en lunes, con los eventos de cada día.
 *
 * Args:
 *     anio: Año.
 *     mes: Mes de 0 a 11.
 *     eventos: Eventos de ese mes (ver `naEventos`).
 *
 * Returns:
 *     HTML de las cabeceras de día y las casillas.
 */
function naCalendarioGridHtml(anio, mes, eventos) {
    const porDia = new Map()
    eventos.forEach((ev) => {
        if (!porDia.has(ev.clave)) porDia.set(ev.clave, [])
        porDia.get(ev.clave).push(ev)
    })

    // 1 de enero de 2024 fue lunes: de ahí salen los nombres de los días en el idioma de la interfaz.
    const cabeceras = Array.from({ length: 7 }, (_, i) =>
        new Date(Date.UTC(2024, 0, 1 + i)).toLocaleDateString(uiLocale(), { weekday: "short", timeZone: "UTC" })
    )
    const huecos = (new Date(Date.UTC(anio, mes, 1)).getUTCDay() + 6) % 7
    const dias = new Date(Date.UTC(anio, mes + 1, 0)).getUTCDate()
    const hoy = naDiaClave(Date.now() / 1000)

    const casillas = []
    for (let i = 0; i < huecos; i++) casillas.push(`<div class="naCalDia naCalVacio"></div>`)
    for (let dia = 1; dia <= dias; dia++) {
        const clave = `${anio}-${String(mes + 1).padStart(2, "0")}-${String(dia).padStart(2, "0")}`
        const chips = (porDia.get(clave) || []).map(naEventoChip).join("")
        casillas.push(`
            <div class="naCalDia ${clave === hoy ? "naCalHoy" : ""}">
                <span class="naCalNum">${dia}</span>
                ${chips}
            </div>`)
    }

    return cabeceras.map((d) => `<div class="naCalSemana">${escapeHtml(d)}</div>`).join("") + casillas.join("")
}

function naAgendaItemHtml(ev) {
    const importe =
        ev.importe === null ? "" : ` <span class="naEstimado">(${escapeHtml(naImporte(ev.importe, ev.divisa))})</span>`
    return `
        <li class="naAgendaItem">
            <span class="naAgendaFecha">${escapeHtml(naFechaLarga(ev.fecha))}</span>
            <span class="naEvento" data-tipo="${ev.tipo}">${escapeHtml(NA_TIPOS_EVENTO[ev.tipo])}</span>
            <span class="naAgendaActivo">${escapeHtml(ev.row.name)}${importe}</span>
        </li>`
}

function naMesActual() {
    const hoy = new Date()
    return { anio: hoy.getFullYear(), mes: hoy.getMonth() }
}

function naSumarMeses({ anio, mes }, paso) {
    const total = anio * 12 + mes + paso
    return { anio: Math.floor(total / 12), mes: ((total % 12) + 12) % 12 }
}

// ── Formato ──────────────────────────────────────────────────────────────

// Las fechas del scanner son un día concreto marcado a mediodía UTC (11:59 los
// dividendos, 12:00 los resultados). Se formatea en UTC para que el día no
// dependa de la zona horaria del navegador: en UTC+12 o más ya sería el siguiente.

/**
 * Día UTC de un instante, como "AAAA-MM-DD" (ordenable como texto).
 *
 * Args:
 *     segundos: Instante en segundos Unix.
 *
 * Returns:
 *     La clave del día.
 */
function naDiaClave(segundos) {
    return new Date(segundos * 1000).toISOString().slice(0, 10)
}

// "dd-mm-aaaa": es el formato de fecha que reconoce `bindTableSort` al ordenar.
function naFechaCorta(segundos) {
    const ts = fnToNumber(segundos)
    if (ts === null) return "—"
    const [anio, mes, dia] = naDiaClave(ts).split("-")
    return `${dia}-${mes}-${anio}`
}

function naFechaLarga(segundos, conAnio = false) {
    const ts = fnToNumber(segundos)
    if (ts === null) return "—"
    const opciones = { day: "numeric", month: "long", timeZone: "UTC" }
    if (conAnio) opciones.year = "numeric"
    return new Date(ts * 1000).toLocaleDateString(uiLocale(), opciones)
}

// Importe por acción de un dividendo: dos decimales como mínimo y hasta cuatro
// para los que no llegan al céntimo exacto (0,1150 €), sin ceros de relleno.
function naImporte(value, currency) {
    const num = fnToNumber(value)
    if (num === null) return "—"
    const texto = num.toLocaleString(_nl(), { minimumFractionDigits: 2, maximumFractionDigits: 4 })
    return `${texto} ${currencySuffix(currency)}`
}

// Ventas en notación compacta (18,1 mil M / 18.1B): en el panel importa el
// orden de magnitud; la columna de la tabla va en millones para poder ordenar.
function naCompacto(value, currency) {
    const num = fnToNumber(value)
    if (num === null) return "—"
    const texto = new Intl.NumberFormat(_nl(), { notation: "compact", maximumFractionDigits: 1 }).format(num)
    return `${texto} ${currencySuffix(currency)}`
}

/**
 * Distancia en el tiempo legible ("hace 3 horas", "dentro de 5 días").
 *
 * Args:
 *     segundos: Instante en segundos Unix.
 *     ahoraMs: Instante de referencia en milisegundos.
 *
 * Returns:
 *     Texto en el idioma de la interfaz, o "" si no hay fecha.
 */
function naRelativo(segundos, ahoraMs = Date.now()) {
    const ts = fnToNumber(segundos)
    if (ts === null) return ""
    const diff = ts - ahoraMs / 1000
    const abs = Math.abs(diff)
    const fmt = new Intl.RelativeTimeFormat(uiLocale(), { numeric: "auto" })
    if (abs < 3600) return fmt.format(Math.round(diff / 60), "minute")
    if (abs < 86400) return fmt.format(Math.round(diff / 3600), "hour")
    return fmt.format(Math.round(diff / 86400), "day")
}
