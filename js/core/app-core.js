// Carpeta de html/ en la que vive el fragmento de cada página. Los ficheros
// están agrupados por dominio (igual que js/), así que la ruta ya no se puede
// derivar solo del nombre. Cualquier página que falte aquí se busca en la raíz
// de html/, de modo que añadir una página nueva sin tocar este mapa sigue
// funcionando mientras el fichero esté en html/.
const _PAGE_DIRS = {
    activos: "cartera",
    vistaGeneral: "cartera",
    privateMarket: "cartera",
    planesInversion: "cartera",
    paneles: "cartera",
    alertas: "cartera",
    alertasAvisos: "cartera",
    resumenAnual: "cartera",
    estacionales: "cartera",

    vistaPatrimonio: "finanzas",
    patrimonio: "finanzas",
    gastos: "finanzas",
    ingresos: "finanzas",
    pagosFraccionados: "finanzas",
    ahorro: "finanzas",
    cuentaAhorro: "finanzas",
    cuentaRemunerada: "finanzas",
    cuentas: "finanzas",
    movimientosCuentas: "finanzas",
    hipotecas: "finanzas",
    financiadas: "finanzas",
    microcreditos: "finanzas",
    calendario: "finanzas",
    ventas: "finanzas",
    dividendos: "finanzas",
    intereses: "finanzas",
    bonos: "finanzas",
    rentaFija: "finanzas",
    operacionesBolsa: "finanzas",

    stablecoins: "cripto",
    operaciones: "cripto",
    transacciones: "cripto",
    walletsSeguimiento: "cripto",
    conversiones: "cripto",
    Staking: "cripto",
    Earn: "cripto",
    Trading: "cripto",

    metricas: "analisis",
    seguimiento: "analisis",
    heatmap: "analisis",
    fundamentales: "analisis",
    noticiasActivos: "analisis",
    sentimiento: "analisis",
    herramientas: "analisis",

    ajustes: "sesion"
}

// Páginas que no tienen fragmento propio y reutilizan el de otra. Mensualidades
// es la misma vista que la pestaña de Gastos; duplicar el HTML obligaría a
// mantener dos copias de la tabla, el calendario y los filtros.
const _PAGE_FRAGMENT_ALIAS = {
    mensualidades: "gastos",
    ingresosRecurrentes: "ingresos",
    metricasDinero: "metricas"
}

// El identificador de página (data-page, ajustes guardados, módulos) no cambia,
// pero los ficheros van en kebab-case: "vistaGeneral" → vista-general.html,
// "Earn" → earn.html.
function pageHtmlPath(page) {
    page = _PAGE_FRAGMENT_ALIAS[page] || page
    const dir = _PAGE_DIRS[page]
    const fichero = page.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase()
    return dir ? `./html/${dir}/${fichero}.html` : `./html/${fichero}.html`
}

function pageHtmlUrl(page) {
    return `${pageHtmlPath(page)}?v=${PAGE_HTML_VERSION}`
}

// Descarga en segundo plano el HTML de las ventanas del menú que estén
// activas, para que abrirlas por primera vez no espere al servidor. Ajustes
// no es una ventana de loadPage (abre su propio overlay).
function precargarPaginasDelMenu() {
    const paginas = new Set()
    document.querySelectorAll("[data-page]").forEach((el) => {
        const page = el.dataset.page
        if (page && page !== "ajustes" && paginaVisible(page)) paginas.add(page)
    })
    CachePaginas.precargar([...paginas].map(pageHtmlUrl))
}

// ── Preferencias de visualización de los gráficos ─────────────────────────
// Rango, modo, año, mes o filtro que el usuario elige en cada gráfico. Se
// guardan en un único objeto de localStorage para que la vista se conserve al
// recargar o al volver a la página, en lugar de reiniciarse al valor por
// defecto. Quien lee una preferencia debe validarla contra las opciones reales
// disponibles (los años, por ejemplo, cambian según los datos).
const _CHART_PREFS_KEY = "chartViewPrefs"
let _chartPrefsCache = null

function _chartPrefsAll() {
    if (!_chartPrefsCache) {
        try {
            _chartPrefsCache = JSON.parse(localStorage.getItem(_CHART_PREFS_KEY)) || {}
        } catch {
            _chartPrefsCache = {}
        }
    }
    return _chartPrefsCache
}

function getChartPref(key, fallback = null) {
    const value = _chartPrefsAll()[key]
    return value === undefined || value === null ? fallback : value
}

function setChartPref(key, value) {
    const prefs = _chartPrefsAll()
    if (value === undefined || value === null) delete prefs[key]
    else prefs[key] = value
    try {
        localStorage.setItem(_CHART_PREFS_KEY, JSON.stringify(prefs))
    } catch {}
}

window.getChartPref = getChartPref
window.setChartPref = setChartPref

const _MODULE_PAGES = {
    panelSuperior: [],
    vistaGeneral: ["vistaGeneral"],
    vistaPatrimonio: ["vistaPatrimonio"],
    activos: ["activos", "seguimiento", "heatmap", "noticiasActivos", "fundamentales", "sentimiento", "paneles"],
    gastos: [
        "patrimonio",
        "gastos",
        "ingresos",
        "movimientosCuentas",
        "mensualidades",
        "ingresosRecurrentes",
        "pagosFraccionados",
        "metricasDinero",
        "calendario"
    ],
    misFinanzas: ["ahorro", "cuentas", "hipotecas", "financiadas", "microcreditos", "cuentaAhorro", "cuentaRemunerada"],
    finanzas: ["intereses", "dividendos", "bonos", "ventas", "privateMarket", "operacionesBolsa"],
    cripto: [
        "stablecoins",
        "operaciones",
        "transacciones",
        "walletsSeguimiento",
        "conversiones",
        "Trading",
        "Staking",
        "Earn"
    ],
    planes: ["planesInversion", "resumenAnual", "estacionales"],
    herramientas: ["herramientas"],
    metricas: ["metricas"],
    alertas: ["alertas", "alertasAvisos"]
}

const _TOP_METRICS_DEFAULT_HIDDEN = new Set([
    "topInvertido",
    "topNumActivos",
    "topStaking",
    "topGastosAnio",
    "topIngresosAnio",
    "topTradingPnL",
    "topMercadoPrivado"
])

function applyTopMetricsVisibility() {
    const cfg = window._topMetricsConfig || {}
    document.querySelectorAll(".metricBox[data-metric]").forEach((box) => {
        const id = box.dataset.metric
        const visible = id in cfg ? cfg[id] : !_TOP_METRICS_DEFAULT_HIDDEN.has(id)
        box.classList.toggle("metricHidden", !visible)
    })
    window._refreshMetricsScroll?.()
}

function moduloDePagina(page) {
    return Object.keys(_MODULE_PAGES).find((mod) => _MODULE_PAGES[mod].includes(page))
}

function paginaVisible(page) {
    const mod = moduloDePagina(page)
    // Las páginas sin módulo (ajustes) siempre están disponibles.
    return !mod || (window._modulosConfig || {})[mod] !== false
}

// Primera pestaña activa según el orden de la barra de navegación. Se usa al
// arrancar y al apagar el módulo de la página que se está viendo: si "Vista
// general" está desactivada la app tiene que abrir otra cosa, no quedarse en
// una página que ya no se puede alcanzar desde el menú.
function primeraPaginaVisible() {
    const botones = document.querySelectorAll(".navButtons [data-page]")

    for (const boton of botones) {
        const page = boton.dataset.page
        if (page !== "ajustes" && paginaVisible(page)) {
            return page
        }
    }

    return null
}

// El módulo elegido en Ajustes solo vale si sigue encendido y tiene páginas: la
// preferencia puede venir de una copia restaurada o de otra versión de la app.
function moduloPrincipalEfectivo() {
    const elegido = window._moduloPrincipal
    if (_MODULE_PAGES[elegido]?.length && (window._modulosConfig || {})[elegido] !== false) {
        return elegido
    }

    return moduloDePagina(primeraPaginaVisible()) ?? null
}

function paginaDeInicio() {
    const principal = moduloPrincipalEfectivo()
    const botones = [...document.querySelectorAll(".navButtons [data-page]")]
    const boton = botones.find((item) => moduloDePagina(item.dataset.page) === principal)

    return boton?.dataset.page ?? primeraPaginaVisible()
}

// Página abierta, para volver a ella al recargar (F5). Va en sessionStorage y
// no en localStorage: es por pestaña y se pierde al cerrarla, así que abrir la
// app de nuevo sigue empezando en la página de inicio elegida en Ajustes.
const CLAVE_PAGINA_RECARGA = "paginaAlRecargar"

function recordarPaginaActual(page) {
    try {
        sessionStorage.setItem(CLAVE_PAGINA_RECARGA, page)
    } catch (_) {
        // Sin sessionStorage (modo privado estricto) la recarga va al inicio.
    }
}

function olvidarPaginaActual() {
    try {
        sessionStorage.removeItem(CLAVE_PAGINA_RECARGA)
    } catch (_) {
        // Igual que arriba: sin almacenamiento no hay nada que olvidar.
    }
}

// El navegador no distingue una recarga normal de una forzada (Ctrl+F5) en
// performance.getEntriesByType("navigation"): las dos son "reload". Por eso se
// escucha el atajo de teclado y se borra la página guardada antes de recargar.
function esRecargaForzada(e) {
    const tecla = e.key?.toLowerCase()
    const conModificador = e.ctrlKey || e.metaKey || e.shiftKey
    return (tecla === "f5" && conModificador) || ((e.ctrlKey || e.metaKey) && e.shiftKey && tecla === "r")
}

window.addEventListener("keydown", (e) => {
    if (esRecargaForzada(e)) olvidarPaginaActual()
})

// Solo se restaura en una recarga real de la pestaña; si se llega a la URL de
// nuevo (enlace, barra de direcciones) se abre la página de inicio.
function paginaRestaurada() {
    const navegacion = performance.getEntriesByType?.("navigation")?.[0]
    if (navegacion?.type !== "reload") return null

    let page
    try {
        page = sessionStorage.getItem(CLAVE_PAGINA_RECARGA)
    } catch (_) {
        return null
    }

    // La página puede haber dejado de existir o su módulo estar apagado.
    const existe = page && document.querySelector(`.navButtons [data-page="${CSS.escape(page)}"]`)
    return existe && page !== "ajustes" && paginaVisible(page) ? page : null
}

// El desplegable de la ventana abierta muestra el nombre de esa ventana; el
// resto conserva su nombre base, que se guarda en data-nombre-base la primera
// vez (Ajustes lo lee de ahí para no ver el nombre de la ventana).
function etiquetarDesplegables() {
    document.querySelectorAll(".navDropdownBtn").forEach((btn) => {
        if (!btn.dataset.nombreBase) {
            btn.dataset.nombreBase = btn.textContent.replace("▾", "").trim()
        }
        const item = btn.closest(".navDropdown")?.querySelector(".navDropdownItem.active")
        const nombre = item ? item.textContent.trim() : btn.dataset.nombreBase
        btn.textContent = `${nombre} ▾`
    })
}

/**
 * Traduce los textos fijos de index.html (cabecera, menú, panel lateral y
 * Ajustes) al idioma activo.
 *
 * Los desplegables guardan su nombre base en data-nombre-base la primera vez
 * que se etiquetan; se borra para que etiquetarDesplegables lo vuelva a tomar
 * ya traducido en vez de quedarse con el del idioma anterior.
 */
function traducirArmazon() {
    aplicarI18n(document)
    document.querySelectorAll(".navDropdownBtn").forEach((btn) => delete btn.dataset.nombreBase)
    etiquetarDesplegables()
}

function activarBotonNav(page) {
    document.querySelectorAll(".navBtn").forEach((item) => item.classList.remove("active"))
    document.querySelectorAll(".navDropdownBtn").forEach((item) => item.classList.remove("active"))

    const boton = document.querySelector(`.navButtons [data-page="${page}"]`)
    if (!boton) {
        etiquetarDesplegables()
        return
    }

    boton.classList.add("active")
    boton.closest(".navDropdown")?.querySelector(".navDropdownBtn")?.classList.add("active")
    etiquetarDesplegables()
}

function applyModulesVisibility() {
    const cfg = window._modulosConfig || {}
    for (const mod of Object.keys(_MODULE_PAGES)) {
        const enabled = cfg[mod] !== false
        document.querySelectorAll(`[data-module="${mod}"]`).forEach((el) => {
            el.style.display = enabled ? "" : "none"
        })
    }

    // Un grupo de menú sin ningún módulo encendido se quedaría como un botón vacío.
    document.querySelectorAll("[data-grupo]").forEach((grupo) => {
        const hayVisible = [...grupo.querySelectorAll("[data-module]")].some((el) => el.style.display !== "none")
        grupo.style.display = hayVisible ? "" : "none"
    })

    // Si se acaba de apagar el módulo de la página abierta, hay que moverse.
    const actual = window._paginaActual
    if (actual && !paginaVisible(actual)) {
        const destino = paginaDeInicio()
        if (destino) {
            activarBotonNav(destino)
            loadPage(destino)
        }
    }
}

async function _postSnapshot() {
    const m = window._lastPortfolioMetrics
    if (!m) return
    const payload = { total_value: m.totalCuenta, total_invested: m.invertido }
    const hmData = window._hmData || window._assetsSnapshotData
    if (Array.isArray(hmData) && hmData.length) {
        payload.assets = hmData
            .filter((d) => d.netoEur > 0)
            .map((d) => ({ id: d.id, v: d.netoEur, c: d.costEur ?? d.invertidoEur ?? 0 }))
    }
    await fetch("/api/portfolio/snapshot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
    }).catch(() => {})
}

document.addEventListener("DOMContentLoaded", async () => {
    const toggleButton = document.getElementById("togglePanel")
    const sideWrapper = document.getElementById("sideWrapper")
    const navButtons = document.querySelectorAll(".navBtn")
    const contentArea = document.getElementById("dynamicContent")
    const assetModalOverlay = document.getElementById("assetModalOverlay")
    const confirmAssetModalButton = document.getElementById("confirmAssetModalBtn")
    const cancelAssetModalButton = document.getElementById("cancelAssetModalBtn")
    const assetNameInput = document.getElementById("assetNameInput")
    const assetTypeSelect = document.getElementById("assetTypeSelect")
    const assetTickerInput = document.getElementById("assetTickerInput")
    const searchAssetTickerFinnhubButton = document.getElementById("searchAssetTickerFinnhubBtn")
    const searchAssetTickerEodhdButton = document.getElementById("searchAssetTickerEodhdBtn")
    const searchAssetTickerYahooButton = document.getElementById("searchAssetTickerYahooBtn")
    const searchAssetTickerAlphaVantageButton = document.getElementById("searchAssetTickerAlphaVantageBtn")
    const searchAssetTickerTradingViewButton = document.getElementById("searchAssetTickerTradingViewBtn")
    const confirmModalOverlay = document.getElementById("confirmModalOverlay")
    const confirmModalAcceptButton = document.getElementById("confirmModalAcceptBtn")
    const confirmModalCancelButton = document.getElementById("confirmModalCancelBtn")

    // Antes que cualquier init: varios leen textos del armazón (los
    // desplegables guardan su nombre base, Ajustes lista los módulos).
    traducirArmazon()
    initSidePanel(toggleButton, sideWrapper)
    initMetricsScroll(document.querySelector(".metrics"), sideWrapper)
    initNavigation(navButtons, contentArea)
    initResizeHandles()
    initSidebarAssetMode()
    initSidebarFilterBar()
    initAssetModal(
        assetModalOverlay,
        confirmAssetModalButton,
        cancelAssetModalButton,
        assetNameInput,
        assetTypeSelect,
        assetTickerInput,
        searchAssetTickerFinnhubButton,
        searchAssetTickerEodhdButton,
        searchAssetTickerYahooButton,
        searchAssetTickerAlphaVantageButton,
        searchAssetTickerTradingViewButton
    )
    initConfirmModal(confirmModalOverlay, confirmModalAcceptButton, confirmModalCancelButton)
    applyDensidadSidebar(localStorage.getItem("portfolioDensity") || "normal")
    await loadGlobalSettings()
    applyTopMetricsVisibility()
    applyModulesVisibility()
    applySidebarState(sideWrapper, toggleButton)
    await corregirComisionesDeExchange()
    // refreshAssetsSidebar ya llama a refreshTopDividendosIntereses por dentro
    // (nueve fetches en paralelo); repetirlo aquí los disparaba dos veces en
    // cada arranque sin que cambiara nada entre medias.
    await refreshAssetsSidebar()

    initMoneyToggle()
    applyAssetRotation()

    const paginaInicial = paginaRestaurada() ?? paginaDeInicio()
    if (paginaInicial) {
        activarBotonNav(paginaInicial)
        loadPage(paginaInicial)
    }
    precargarPaginasDelMenu()

    refreshOverviewMarketData().then(() => {
        _postSnapshot()
    })
})

async function loadGlobalSettings() {
    try {
        const res = await fetch("/api/settings")
        const data = await res.json()
        if (data.ok) {
            window._settingsStaleHours = data.staleHours ?? 24
            window._hiddenAssets = new Set(data.hiddenAssets || [])
            window._metricasDisplayType = data.metricasDisplayType ?? "doughnut"
            window._metricasDistMetric = data.metricasDistMetric ?? "netoActualEur"
            window._metricasComparativaExcluded = data.comparativaExcluded ?? []
            window._gastosHiddenTipos = data.gastosHiddenTipos ?? []
            window._gastosHiddenMensualidades = data.gastosHiddenMensualidades ?? []
            window._gastosMostrarPausadas = data.gastosMostrarPausadas ?? false
            window._anioHeredado = data.anioHeredado ?? ""
            window._metricasActivosHidden = data.metricasActivosHidden ?? []
            window._metricasSectionsCollapsed = data.metricasSectionsCollapsed ?? []
            window._topMetricsConfig = data.topMetricsConfig ?? {}
            window._modulosConfig = data.modulosConfig ?? {}
            window._moduloPrincipal = data.moduloPrincipal ?? ""
            window._panelesConfig = data.panelesConfig ?? {}
            window._seguimientoDatos = {
                lista: data.seguimientoLista ?? [],
                ocultos: data.seguimientoOcultos ?? [],
                overrides: data.seguimientoOverrides ?? {},
                orden: data.seguimientoOrden ?? [],
                listas: data.seguimientoListas ?? {}
            }
            window.dispatchEvent(new CustomEvent("seguimiento:listas"))
            await window.segMigrarAlServidor?.(data.portfolioId)
            window._sidebarCollapsed = data.sidebarCollapsed ?? false
            window._monedaBase = data.monedaBase ?? "EUR"
            window._fiatCurrencies = (data.fiatCurrencies || []).map((c) => c.code).filter(Boolean)
            if (!window._fiatCurrencies.length) window._fiatCurrencies = ["EUR", "USD", "GBP", "CHF", "JPY"]
            window._autoRefreshMinutes = data.autoRefreshMinutes ?? 0
            window._snapshotMinutes = data.snapshotMinutes ?? 60
            window._snapshotAlcance = data.snapshotAlcance ?? "activo"
            window._soloHorarioMercado = data.soloHorarioMercado ?? false
            window._soloMercadoTipos = data.soloMercadoTipos ?? ["acciones", "etfs", "comoditis"]
            window._bloqueoInactividad = data.bloqueoInactividad ?? 0
            window._precioDecimales_acciones = data.precioDecimalesAcciones ?? 2
            window._precioDecimales_etfs = data.precioDecimalesEtf ?? 2
            window._precioDecimales_comoditis = data.precioDecimalesComoditis ?? 2
            window._precioDecimales_indices = data.precioDecimalesIndices ?? 2
            window._precioDecimales_cripto = data.precioDecimalesCripto ?? 4
            window._numLocale = data.numLocale ?? "es-ES"
            window._dateFormat = data.dateFormat ?? "DD/MM/YYYY"
            // El idioma con que se pintó el armazón sale de la copia local; si
            // el servidor dice otro (primer arranque en este navegador, o se
            // cambió desde otro), se retraduce aquí. No se recarga la página:
            // sin localStorage la copia nunca se guardaría y entraría en bucle.
            if (establecerIdioma(data.idioma ?? "es")) traducirArmazon()
            applyAutoRefresh(window._autoRefreshMinutes)
            applySnapshotSchedule(window._snapshotMinutes)
            applyBloqueoInactividad(window._bloqueoInactividad)
        }
    } catch {
        window._settingsStaleHours = 24
        window._hiddenAssets = new Set()
        window._metricasDisplayType = "doughnut"
        window._metricasDistMetric = "netoActualEur"
        window._metricasComparativaExcluded = []
        window._gastosHiddenTipos = []
        window._gastosHiddenMensualidades = []
        window._gastosMostrarPausadas = false
        window._metricasActivosHidden = []
        window._metricasSectionsCollapsed = []
        window._sidebarCollapsed = false
        window._monedaBase = "EUR"
        window._fiatCurrencies = ["EUR", "USD", "GBP", "CHF", "JPY"]
        window._autoRefreshMinutes = 0
        window._snapshotMinutes = 60
        window._snapshotAlcance = "activo"
        window._soloHorarioMercado = false
        window._soloMercadoTipos = ["acciones", "etfs", "comoditis"]
        window._bloqueoInactividad = 0
        window._precioDecimales_acciones = 2
        window._precioDecimales_etfs = 2
        window._precioDecimales_comoditis = 2
        window._precioDecimales_indices = 2
        window._precioDecimales_cripto = 4
        window._numLocale = "es-ES"
        window._dateFormat = "DD/MM/YYYY"
        window._modulosConfig = {}
        window._moduloPrincipal = ""
    }
}

// ── Pausa fuera del horario de mercado ────────────────────────────────────────
//
// Ajustes › Automatización puede dejar de pedir cotizaciones de lunes a viernes
// entre las 22:00 y las 8:00 y durante todo el fin de semana, para no gastar
// cuota mientras los mercados están cerrados. La pausa es POR TIPO de activo:
// la cripto cotiza 24/7 y el propio panel dice que no se pausa.
//
// Esto vive aquí, y no dentro del temporizador, porque el sidebar necesita la
// misma respuesta: un precio que no se mueve porque es sábado y otro que no se
// mueve porque el proveedor está fallando se veían exactamente igual, y esa era
// la diferencia que había que mirar en el log para averiguar.

const TIPOS_PAUSABLES_POR_DEFECTO = ["acciones", "etfs", "comoditis"]

function motivoPausaMercado() {
    const ahora = new Date()
    const dia = ahora.getDay()

    if (dia === 0 || dia === 6) {
        return "fin de semana"
    }

    const hora = ahora.getHours()
    return hora >= 8 && hora < 22 ? "" : "fuera de horario"
}

function tiposEnPausa() {
    if (!window._soloHorarioMercado || !motivoPausaMercado()) {
        return []
    }

    return window._soloMercadoTipos ?? TIPOS_PAUSABLES_POR_DEFECTO
}

function tipoEnPausa(tipo) {
    return tiposEnPausa().includes(
        String(tipo || "")
            .trim()
            .toLowerCase()
    )
}

let _autoRefreshTimer = null
let _autoRefreshInitTimer = null
// Evita que una vuelta lenta se solape con la siguiente del intervalo.
let _autoRefreshEnCurso = false
function applyAutoRefresh(minutes) {
    if (_autoRefreshTimer) {
        clearInterval(_autoRefreshTimer)
        _autoRefreshTimer = null
    }
    if (_autoRefreshInitTimer) {
        clearTimeout(_autoRefreshInitTimer)
        _autoRefreshInitTimer = null
    }
    if (!minutes || minutes <= 0) return

    const intervalMs = minutes * 60 * 1000

    async function doRefresh() {
        if (_autoRefreshEnCurso) return
        _autoRefreshEnCurso = true
        try {
            await doRefreshPasada()
        } catch (error) {
            console.error("Refresco automático fallido:", error)
        } finally {
            _autoRefreshEnCurso = false
        }
    }

    async function doRefreshPasada() {
        // La pausa ya no corta el refresco entero: la aplica activo a activo
        // refreshOverviewMarketData. Cortar aquí paraba también la cripto, que
        // cotiza 24/7 y a la que el propio panel de Ajustes promete no pausar,
        // y dejaba el sidebar sin repintar, así que los precios parados no
        // llegaban ni a ponerse en gris ni a explicar por qué no se movían.
        await refreshAssetsSidebar()
        // El tope iguala la edad máxima del precio al intervalo elegido.
        await refreshOverviewMarketData(null, { respetarPausa: true, maxEdadSegundos: minutes * 60 })
    }

    const nowMs = Date.now()
    const delayMs = Math.ceil(nowMs / intervalMs) * intervalMs - nowMs
    _autoRefreshInitTimer = setTimeout(() => {
        doRefresh()
        _autoRefreshTimer = setInterval(doRefresh, intervalMs)
    }, delayMs)
}

let _snapshotTimer = null
let _snapshotInitTimer = null
let _snapshotEnCurso = false
function applySnapshotSchedule(minutes) {
    if (_snapshotTimer) {
        clearInterval(_snapshotTimer)
        _snapshotTimer = null
    }
    if (_snapshotInitTimer) {
        clearTimeout(_snapshotInitTimer)
        _snapshotInitTimer = null
    }
    if (!minutes || minutes <= 0) return

    const intervalMs = minutes * 60 * 1000

    async function doSnapshot() {
        if (_snapshotEnCurso) return
        _snapshotEnCurso = true
        try {
            await doSnapshotPasada()
        } catch (error) {
            console.error("Snapshot automático fallido:", error)
        } finally {
            _snapshotEnCurso = false
        }
    }

    async function doSnapshotPasada() {
        await _postSnapshot()
        if (typeof mRenderEvolucion === "function") {
            const activeBtn = document.querySelector(".mEvolucionRangeBtn.active")
            mRenderEvolucion(activeBtn ? activeBtn.dataset.range : "1D")
        }
        if (typeof mRenderEvolucionTipos === "function") {
            const activeRangeBtn = document.querySelector(".mEvolucionTiposRangeBtn.active")
            mRenderEvolucionTipos(
                activeRangeBtn ? activeRangeBtn.dataset.range : getChartPref("evolucionTiposRange", "1D"),
                getChartPref("evolucionTiposMode", "eur")
            )
        }
    }

    // Esperar al próximo límite alineado al reloj (XX:00, XX:15, XX:30…)
    const nowMs = Date.now()
    const delayMs = Math.ceil(nowMs / intervalMs) * intervalMs - nowMs
    _snapshotInitTimer = setTimeout(() => {
        doSnapshot()
        _snapshotTimer = setInterval(doSnapshot, intervalMs)
    }, delayMs)
}

function initSearchableSelect(selectEl) {
    if (!selectEl) return
    const allOptions = Array.from(selectEl.options)
        .filter((o) => o.value !== "")
        .map((o) => ({ value: o.value, text: o.text }))

    // Wrapper replaces the select in the DOM
    const wrapper = document.createElement("div")
    wrapper.className = "searchableSelectWrap"
    selectEl.parentNode.insertBefore(wrapper, selectEl)
    selectEl.style.display = "none"
    wrapper.appendChild(selectEl)

    // Trigger div — looks like a <select>
    const trigger = document.createElement("div")
    trigger.className = "searchableSelectTrigger"
    trigger.tabIndex = 0
    wrapper.appendChild(trigger)

    const triggerText = document.createElement("span")
    triggerText.className = "searchableSelectValue"
    trigger.appendChild(triggerText)

    // Dropdown panel — hidden by default via inline style
    const panel = document.createElement("div")
    panel.className = "searchableSelectPanel"
    panel.style.cssText = "display:none;position:absolute;top:calc(100% + 3px);left:0;right:0;z-index:9999;"
    wrapper.appendChild(panel)

    // Search input inside the panel
    const searchInput = document.createElement("input")
    searchInput.type = "text"
    searchInput.className = "searchableSelectSearch"
    searchInput.placeholder = "Buscar…"
    searchInput.autocomplete = "off"
    searchInput.spellcheck = false
    panel.appendChild(searchInput)

    // List inside the panel
    const list = document.createElement("div")
    list.className = "searchableSelectList"
    panel.appendChild(list)

    // --- Helpers ---
    function getSelectedText() {
        const cur = allOptions.find((o) => o.value === selectEl.value)
        return cur ? cur.text : ""
    }

    function updateTrigger() {
        const text = getSelectedText()
        triggerText.textContent = text
        triggerText.classList.toggle("empty", !text)
    }

    function renderList(q) {
        const lower = q.toLowerCase()
        const filtered = q ? allOptions.filter((o) => o.text.toLowerCase().includes(lower)) : allOptions
        list.innerHTML = ""
        filtered.forEach((o) => {
            const item = document.createElement("div")
            item.className = "searchableSelectItem" + (o.value === selectEl.value ? " active" : "")
            item.textContent = o.text
            item.dataset.value = o.value
            list.appendChild(item)
        })
    }

    function openPanel() {
        panel.style.display = "block"
        wrapper.classList.add("ssOpen")
        searchInput.value = ""
        renderList("")
        searchInput.focus()
        requestAnimationFrame(() => {
            const active = list.querySelector(".active")
            if (active) active.scrollIntoView({ block: "nearest" })
        })
    }

    function closePanel() {
        panel.style.display = "none"
        wrapper.classList.remove("ssOpen")
        searchInput.value = ""
    }

    function pickOption(value) {
        selectEl.value = value
        selectEl.dispatchEvent(new Event("change"))
        updateTrigger()
        closePanel()
    }

    // --- Init ---
    updateTrigger()

    // --- Events ---
    trigger.addEventListener("click", () => (wrapper.classList.contains("ssOpen") ? closePanel() : openPanel()))
    trigger.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
            e.preventDefault()
            openPanel()
        }
        if (!e.ctrlKey && !e.metaKey && !e.altKey && e.key.length === 1) {
            openPanel()
            searchInput.value = e.key
            renderList(searchInput.value)
            e.preventDefault()
        }
    })

    searchInput.addEventListener("input", () => renderList(searchInput.value))

    list.addEventListener("mousedown", (e) => {
        const item = e.target.closest(".searchableSelectItem")
        if (!item) return
        e.preventDefault()
        pickOption(item.dataset.value)
    })

    searchInput.addEventListener("keydown", (e) => {
        if (e.key === "Escape") {
            e.stopPropagation()
            closePanel()
            trigger.focus()
        }
    })

    document.addEventListener(
        "mousedown",
        (e) => {
            if (!wrapper.contains(e.target)) closePanel()
        },
        true
    )
}

// En tablet y móvil el lateral no cabe al lado del contenido: flota encima como
// un cajón (responsive.css, mismo ancho) y arranca cerrado. Abrirlo o cerrarlo
// ahí no se guarda: sidebarCollapsed es un ajuste del servidor, compartido con
// el ordenador, y abrir el cajón en el iPad no debe abrir el lateral del 27".
const SIDEBAR_FLOTANTE = window.matchMedia?.("(max-width: 1180px), (pointer: coarse) and (max-width: 1400px)") ?? {
    matches: false
}

function setSidebarCollapsed(sideWrapper, toggleButton, collapsed) {
    sideWrapper.classList.toggle("collapsed", collapsed)
    toggleButton.innerHTML = collapsed ? "◀" : "▶"
}

function applySidebarState(sideWrapper, toggleButton) {
    if (!sideWrapper || !toggleButton) return
    setSidebarCollapsed(sideWrapper, toggleButton, Boolean(window._sidebarCollapsed) || SIDEBAR_FLOTANTE.matches)
}

const dividendosAutosaveTimeout = null

// ── Estado de página que escriben otros módulos ──────────────────────────────
// Estas cuatro viven aquí porque las lee más de un fichero, pero quien las
// asigna es js/cartera/assets.js: el ámbito global de la página es uno solo.
//
// Tienen que ser `let`. Con `const`, la asignación no falla al cargar —falla al
// ejecutarse—, así que el fallo no aparece hasta que alguien abre el diálogo o
// arrastra un activo, y llega como un `TypeError: Assignment to constant
// variable` que el `catch` de turno traduce a un mensaje que no dice nada del
// problema real. Tres de ellas se quedaron en `const` al pasar el `--fix` del
// linter, y con ellas se rompieron editar un activo, crear uno y reordenarlos
// arrastrando.
//
// ESLint no puede verlo: analiza fichero a fichero, y aquí solo ve una
// declaración que nadie reasigna. De ahí el `eslint-disable`, que es lo que
// impide que el próximo `npm run lint:fix` las devuelva a `const`.
/* eslint-disable prefer-const */
let currentAssetId = null
let assetModalState = null
let confirmModalState = null
let editAssetModalState = null
let draggedAssetId = null
/* eslint-enable prefer-const */
const PAGE_HTML_VERSION = "20261223f"

window._viewAllPortfolios = localStorage.getItem("viewAllPortfolios") === "1"

/**
 * Desplazamiento lateral del panel de métricas.
 *
 * La fila tiene veinte tarjetas y el ancho que le queda depende de si el panel
 * lateral está abierto: con él desplegado las últimas caen fuera, y con él
 * plegado caen fuera igual en cuanto la ventana es estrecha. El CSS ya la deja
 * desplazarse, pero un ratón corriente no tiene eje horizontal que girar, así
 * que aquí la rueda vertical se traduce a desplazamiento lateral.
 *
 * Un trackpad sí manda eje horizontal propio: cuando viene, no se toca nada y se
 * deja pasar el gesto tal cual.
 *
 * Y se puede arrastrar con el botón izquierdo, que es la forma directa de
 * moverla: se agarra la fila y se lleva. El recorrido lo acota el navegador a lo
 * que ocupan las tarjetas, y al soltar se queda donde se deje —no hay inercia ni
 * vuelta atrás— porque el desplazamiento se escribe tal cual, sin `smooth`.
 */
/**
 * Scroll lateral con rueda, arrastre y difuminado en los bordes.
 *
 * Lo estrenó el panel superior de métricas y lo usa también la fila de planes:
 * en los dos sitios hay una tira de elementos que no cabe y que no debe partir
 * en dos líneas, porque al partir empuja lo que tiene al lado.
 *
 * `clases` son los nombres que se ponen y quitan según el estado, para que
 * cada sitio conserve los suyos y su propio CSS. Devuelve la función que
 * recalcula, que hay que llamar cuando cambie el contenido de la tira.
 */
function initScrollLateral(elemento, clases) {
    if (!elemento) return () => {}

    const sobrante = () => elemento.scrollWidth - elemento.clientWidth

    const actualizarBordes = () => {
        // 1px de holgura: a fondo de recorrido el navegador deja restos
        // decimales y sin el margen el difuminado del final no se apaga nunca.
        const sobra = sobrante()
        elemento.classList.toggle(clases.scrollable, sobra > 1)
        elemento.classList.toggle(clases.inicio, elemento.scrollLeft > 1)
        elemento.classList.toggle(clases.fin, elemento.scrollLeft < sobra - 1)
    }

    elemento.addEventListener(
        "wheel",
        (evento) => {
            if (evento.deltaX !== 0) return
            if (sobrante() <= 0) return
            evento.preventDefault()
            elemento.scrollLeft += evento.deltaY
        },
        { passive: false }
    )

    // ── Arrastre con el botón izquierdo ──
    // Mínimo recorrido para que pulsar cuente como arrastre y no como clic.
    const UMBRAL_ARRASTRE = 5
    let xInicial = 0
    let scrollInicial = 0
    let pulsado = false
    let arrastrando = false

    elemento.addEventListener("pointerdown", (evento) => {
        if (evento.button !== 0 || sobrante() <= 0) return
        pulsado = true
        arrastrando = false
        xInicial = evento.clientX
        scrollInicial = elemento.scrollLeft
    })

    elemento.addEventListener("pointermove", (evento) => {
        if (!pulsado) return
        const desplazamiento = evento.clientX - xInicial
        if (!arrastrando) {
            if (Math.abs(desplazamiento) < UMBRAL_ARRASTRE) return
            // La captura no se toma al pulsar: con ella puesta el clic va a la
            // tira y no a la pestaña, y pulsar una dejaba de seleccionarla.
            arrastrando = true
            elemento.classList.add(clases.arrastrando)
            elemento.setPointerCapture(evento.pointerId)
        }
        // El navegador ya recorta el valor a [0, sobrante]: el arrastre no puede
        // pasar del último elemento ni del primero.
        elemento.scrollLeft = scrollInicial - desplazamiento
    })

    const soltar = (evento) => {
        pulsado = false
        if (!arrastrando) return
        elemento.classList.remove(clases.arrastrando)
        elemento.releasePointerCapture?.(evento.pointerId)
    }

    elemento.addEventListener("pointerup", soltar)
    elemento.addEventListener("pointercancel", soltar)

    // Soltar tras arrastrar no debe contar como clic en la pestaña de debajo.
    elemento.addEventListener(
        "click",
        (evento) => {
            if (!arrastrando) return
            arrastrando = false
            evento.preventDefault()
            evento.stopPropagation()
        },
        true
    )

    // Arrastrar sobre texto dispara el arrastre nativo del navegador y se lleva
    // el gesto a medias; la selección la corta el CSS del estado "arrastrando".
    elemento.addEventListener("dragstart", (evento) => evento.preventDefault())

    elemento.addEventListener("scroll", actualizarBordes, { passive: true })

    // El de la ventana se da de baja solo cuando la tira ya no está en la
    // página: las de dentro de una página se crean de nuevo en cada visita y si
    // no, se irían acumulando manejadores sobre nodos que ya no existen.
    // Esperar a que llegue un resize para darse de baja no bastaba: si la
    // ventana no se redimensiona, cada visita dejaba su listener y con él toda
    // la página descartada. Ahora hay un único listener y el registro se
    // poda al montar cada tira nueva.
    _registrarTiraEnVentana(elemento, actualizarBordes)

    actualizarBordes()
    return actualizarBordes
}

const _tirasEnVentana = new Set()
let _tirasResizeActivo = false

function _registrarTiraEnVentana(elemento, actualizar) {
    _tirasEnVentana.forEach((tira) => {
        if (!tira.elemento.isConnected) _tirasEnVentana.delete(tira)
    })
    _tirasEnVentana.add({ elemento, actualizar })
    if (_tirasResizeActivo) return
    _tirasResizeActivo = true
    window.addEventListener("resize", () => {
        _tirasEnVentana.forEach((tira) => {
            if (!tira.elemento.isConnected) _tirasEnVentana.delete(tira)
            else tira.actualizar()
        })
    })
}

// Recalcular de cada tira ya montada. WeakMap y no dataset: lo guardado es una
// función, y al salir de la página el nodo y su entrada se van juntos.
const _tirasPestanas = new WeakMap()

/**
 * Scroll lateral de una tira de pestañas que se repinta entera en cada render.
 *
 * Las de cuentas y años de Intereses y Dividendos rehacen su contenido con
 * innerHTML, pero el contenedor es el mismo durante la visita: la primera
 * llamada monta initScrollLateral() y las siguientes solo recalculan si sobra
 * algo, que es lo que cambia al añadir o quitar pestañas.
 *
 * @param {HTMLElement|null} elemento Contenedor de las pestañas.
 */
function refrescarTiraPestanas(elemento) {
    if (!elemento) return
    let actualizar = _tirasPestanas.get(elemento)
    if (!actualizar) {
        actualizar = initScrollLateral(elemento, {
            scrollable: "tiraPestanasScrollable",
            inicio: "tiraPestanasFadeStart",
            fin: "tiraPestanasFadeEnd",
            arrastrando: "tiraPestanasDragging"
        })
        _tirasPestanas.set(elemento, actualizar)
    }
    actualizar()
}

function initMetricsScroll(metrics, sideWrapper) {
    if (!metrics) return

    const actualizarBordes = initScrollLateral(metrics, {
        scrollable: "metricsScrollable",
        inicio: "metricsFadeStart",
        fin: "metricsFadeEnd",
        arrastrando: "metricsDragging"
    })

    // Plegar el lateral ensancha la fila con una transición: lo que vale es el
    // ancho de después, no el del momento del clic.
    sideWrapper?.addEventListener("transitionend", (evento) => {
        if (evento.propertyName === "width") actualizarBordes()
    })

    // Encender o apagar tarjetas desde Ajustes cambia lo que sobra, y eso pasa
    // por applyTopMetricsVisibility(), que llama aquí.
    window._refreshMetricsScroll = actualizarBordes
}

function initSidePanel(toggleButton, sideWrapper) {
    if (!toggleButton || !sideWrapper) {
        return
    }

    toggleButton.addEventListener("click", () => {
        const collapsed = !sideWrapper.classList.contains("collapsed")
        setSidebarCollapsed(sideWrapper, toggleButton, collapsed)
        if (SIDEBAR_FLOTANTE.matches) return
        window._sidebarCollapsed = collapsed
        fetch("/api/settings", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ sidebarCollapsed: collapsed })
        }).catch(() => {})
    })

    // El cajón abierto tapa el contenido: tocar fuera lo cierra.
    document.addEventListener(
        "pointerdown",
        (e) => {
            if (!SIDEBAR_FLOTANTE.matches || sideWrapper.classList.contains("collapsed")) return
            if (sideWrapper.contains(e.target) || toggleButton.contains(e.target)) return
            // Los modales y desplegables que abre el propio lateral (editar un
            // activo, un selector) no cuentan como «fuera».
            if (e.target.closest?.(".modalOverlay, .csMenu")) return
            setSidebarCollapsed(sideWrapper, toggleButton, true)
        },
        true
    )

    // Girar el iPad o estrechar la ventana cruza el límite: al entrar en modo
    // cajón se cierra, y al salir vuelve a lo guardado.
    SIDEBAR_FLOTANTE.addEventListener?.("change", () => applySidebarState(sideWrapper, toggleButton))

    sideWrapper.addEventListener("transitionend", (e) => {
        if (e.propertyName === "width" && typeof window._resizeChartsOnSidebarChange === "function") {
            window._resizeChartsOnSidebarChange()
        }
    })
}

function clearNavSelection() {
    document.querySelectorAll(".navBtn").forEach((button) => button.classList.remove("active"))
    document.querySelectorAll(".navDropdownBtn").forEach((button) => button.classList.remove("active"))
    etiquetarDesplegables()
}

function initAssetSelector(assetButtons) {
    if (!assetButtons.length) {
        return
    }

    assetButtons.forEach((button) => {
        button.addEventListener("click", async () => {
            if (window._viewAllPortfolios) {
                const prefixedId = button.dataset.assetId || ""
                const sep = prefixedId.indexOf("__")
                if (sep >= 0) {
                    const pid = prefixedId.slice(0, sep)
                    localStorage.removeItem("viewAllPortfolios")
                    window._viewAllPortfolios = false
                    try {
                        const res = await fetch("/api/portfolios/switch", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ id: pid })
                        })
                        const data = await res.json()
                        if (data.ok) window.location.reload()
                    } catch (_) {}
                }
                return
            }
            const assetId = button.dataset.assetId || ""
            if (!assetId) return

            // Lo que hace este clic lo decide el conmutador de la barra: abrir
            // la ficha del activo (donde además se puede tocar) o solo su
            // gráfico, sin moverse de la página en la que se estaba.
            const enModoGrafico = getSidebarAssetMode() === "grafico"

            if (!enModoGrafico) clearNavSelection()
            const asset = await selectAsset(assetId, { abrirFicha: !enModoGrafico })
            if (enModoGrafico) abrirGraficoDeActivo(asset)
            restartAssetRotationBar()
        })
    })
}

function initNavigation(navButtons, contentArea) {
    navButtons.forEach((button) => {
        button.addEventListener("click", () => {
            const page = button.dataset.page

            // Ajustes abre un overlay propio, sin cambiar de página
            if (page === "ajustes") {
                openSettingsModal()
                return
            }

            navButtons.forEach((item) => item.classList.remove("active"))
            document.querySelectorAll(".navDropdownBtn").forEach((b) => b.classList.remove("active"))
            button.classList.add("active")

            const parentMenu = button.closest(".navDropdown")
            if (parentMenu) {
                parentMenu.querySelector(".navDropdownBtn").classList.add("active")
                parentMenu.querySelector(".navDropdownMenu").classList.remove("open")
            }
            etiquetarDesplegables()

            loadPage(page, contentArea)
        })
    })

    document.querySelectorAll(".navDropdownBtn").forEach((btn) => {
        btn.addEventListener("click", (e) => {
            e.stopPropagation()
            const menu = btn.nextElementSibling
            const isOpen = menu.classList.contains("open")
            document.querySelectorAll(".navDropdownMenu.open").forEach((m) => m.classList.remove("open"))
            document.querySelectorAll(".csMenu.csOpen").forEach((m) => {
                m.classList.remove("csOpen")
                m._csTrigger?.classList.remove("csOpen")
            })
            if (!isOpen) {
                const rect = btn.getBoundingClientRect()
                menu.style.top = rect.bottom + 4 + "px"
                menu.style.left = rect.left + "px"
                menu.style.minWidth = rect.width + "px"
                menu.classList.add("open")
            }
        })
    })

    // filterDrop — delegated, works for dynamically loaded pages
    document.addEventListener("click", (e) => {
        if (e.target.closest(".filterDropMenu")) {
            e.stopImmediatePropagation()
            return
        }
        const fBtn = e.target.closest(".filterDropBtn")
        if (fBtn) {
            e.stopImmediatePropagation()
            const drop = fBtn.closest(".filterDrop")
            const menu = drop?.querySelector(".filterDropMenu")
            if (!menu) return
            const isOpen = menu.classList.contains("open")
            document.querySelectorAll(".filterDropMenu.open").forEach((m) => m.classList.remove("open"))
            document.querySelectorAll(".navDropdownMenu.open").forEach((m) => m.classList.remove("open"))
            if (!isOpen) {
                const rect = fBtn.getBoundingClientRect()
                menu.style.top = rect.bottom + 4 + "px"
                menu.style.left = rect.left + "px"
                menu.classList.add("open")
            }
            return
        }
        document.querySelectorAll(".filterDropMenu.open").forEach((m) => m.classList.remove("open"))
    })

    document.addEventListener("click", () => {
        document.querySelectorAll(".navDropdownMenu.open").forEach((m) => m.classList.remove("open"))
        document.querySelectorAll(".rowMenuDropdown.open").forEach((m) => m.classList.remove("open"))
    })

    document.addEventListener("click", (e) => {
        const trigger = e.target.closest(".rowMenuTrigger")
        if (!trigger) return
        e.stopPropagation()
        const menu = trigger.nextElementSibling
        if (!menu?.classList.contains("rowMenuDropdown")) return
        const wasOpen = menu.classList.contains("open")
        document.querySelectorAll(".rowMenuDropdown.open").forEach((m) => {
            m.classList.remove("open")
            m.style.top = ""
            m.style.bottom = ""
            m.style.left = ""
            m.style.right = ""
            m.style.maxHeight = ""
            m.style.maxWidth = ""
        })
        if (!wasOpen) {
            const margin = 8
            const rect = trigger.getBoundingClientRect()
            menu.style.maxHeight = ""
            const menuHeight = menu.offsetHeight || 90
            const spaceBelow = window.innerHeight - rect.bottom - 4 - margin
            const spaceAbove = rect.top - 4 - margin
            // Abre hacia donde quepa; si no cabe en ningún lado, hacia el hueco
            // mayor, y el max-height hace que se desplace en vez de salirse.
            const opensUp = spaceBelow < menuHeight && spaceAbove > spaceBelow
            if (opensUp) {
                menu.style.bottom = window.innerHeight - rect.top + 4 + "px"
                menu.style.top = "auto"
            } else {
                menu.style.top = rect.bottom + 4 + "px"
                menu.style.bottom = "auto"
            }
            menu.style.maxHeight = Math.max(opensUp ? spaceAbove : spaceBelow, 0) + "px"
            // Alineado a la derecha del botón crece hacia la izquierda; si por ese
            // lado no cabe, se alinea a la izquierda del botón y crece hacia la derecha.
            const spaceLeft = rect.right - margin
            const spaceRight = window.innerWidth - rect.left - margin
            if (menu.offsetWidth > spaceLeft && spaceRight > spaceLeft) {
                menu.style.left = Math.max(rect.left, margin) + "px"
                menu.style.right = "auto"
                menu.style.maxWidth = spaceRight + "px"
            } else {
                menu.style.right = window.innerWidth - rect.right + "px"
                menu.style.left = "auto"
                menu.style.maxWidth = Math.max(spaceLeft, 0) + "px"
            }
            menu.classList.add("open")
        }
    })

    const avTip = document.createElement("div")
    avTip.className = "avTooltip"
    document.body.appendChild(avTip)

    document.addEventListener(
        "mouseover",
        (e) => {
            const btn = e.target.closest(".avActionBtn")
            if (!btn) return
            if (btn.hasAttribute("title")) {
                btn.dataset.tip = btn.title
                btn.removeAttribute("title")
            }
            const label = btn.dataset.tip
            if (!label) return
            avTip.textContent = label
            const r = btn.getBoundingClientRect()
            avTip.style.left = r.left + r.width / 2 + "px"
            avTip.style.top = r.top - 8 + "px"
            avTip.classList.add("avTooltipVisible")
        },
        true
    )

    document.addEventListener(
        "mouseout",
        (e) => {
            if (!e.target.closest(".avActionBtn")) return
            avTip.classList.remove("avTooltipVisible")
        },
        true
    )

    // Rendimiento en € bajo cada % de la barra superior (debajo: arriba no hay sitio)
    const rendTip = document.createElement("div")
    rendTip.className = "avTooltip avTooltipBelow"
    document.body.appendChild(rendTip)

    document.addEventListener("mouseover", (e) => {
        const box = e.target.closest?.(".metricBox[data-rend-eur]")
        if (!box) return
        rendTip.textContent = box.dataset.rendEur
        const r = box.getBoundingClientRect()
        rendTip.style.left = r.left + r.width / 2 + "px"
        rendTip.style.top = r.bottom + 6 + "px"
        rendTip.classList.add("avTooltipVisible")
    })

    document.addEventListener("mouseout", (e) => {
        if (!e.target.closest?.(".metricBox[data-rend-eur]")) return
        rendTip.classList.remove("avTooltipVisible")
    })
}

async function loadPage(page, contentArea = document.getElementById("dynamicContent")) {
    if (!contentArea) {
        return
    }

    // Paneles se abre a pantalla completa y su botón de salir vuelve aquí.
    if (window._paginaActual !== page && typeof closePersistentToasts === "function") closePersistentToasts()
    if (window._paginaActual !== page) window._paginaAnterior = window._paginaActual
    window._paginaActual = page
    recordarPaginaActual(page)

    try {
        if (typeof window._hmResizeCleanup === "function") {
            window._hmResizeCleanup()
            window._hmResizeCleanup = null
        }

        if (typeof window._smResizeCleanup === "function") {
            window._smResizeCleanup()
            window._smResizeCleanup = null
        }

        if (typeof window._pnCleanup === "function") {
            window._pnCleanup()
            window._pnCleanup = null
        }

        if (typeof window._metricasCleanup === "function") {
            window._metricasCleanup()
            window._metricasCleanup = null
        }

        if (typeof window.flushPendingPageChanges === "function") {
            try {
                await window.flushPendingPageChanges()
            } catch (flushError) {
                console.error("No se pudieron guardar los cambios pendientes antes de cambiar de página:", flushError)
            } finally {
                window.flushPendingPageChanges = null
            }
        }

        await prepararAnioEnCurso()

        // Sin "no-store": el servidor ya manda estos fragmentos con
        // Cache-Control: no-cache (ETag/Last-Modified), así que el navegador
        // revalida solo y, si no cambiaron, la respuesta es un 304 sin cuerpo
        // en vez de repetir la descarga completa en cada cambio de sección.
        // Tras la primera vez sale de memoria (ver core/cache-paginas.js).
        const htmlContent = await CachePaginas.obtener(pageHtmlUrl(page))
        document.querySelectorAll(".csBodyMenu").forEach((m) => m.remove())
        contentArea.innerHTML = htmlContent
        aplicarI18n(contentArea)

        const mainContent = document.querySelector(".mainContent")
        if (mainContent) {
            // Páginas que ocupan el alto de la ventana en vez de crecer con su
            // contenido. El mapa de calor es una de ellas: sin altura firme en
            // la cadena, su contenedor se queda en el min-height y el treemap
            // se dibuja en una franja de 360 px con el resto en negro.
            const gridPages = ["activos", "seguimiento", "heatmap"]
            mainContent.classList.toggle("gridPageActive", gridPages.includes(page))
            // Páginas cuyo contenido cabe en la ventana si sus tablas hacen
            // scroll dentro en vez de alargar mainContent (ver base.css).
            const fitPages = [
                "vistaGeneral",
                "cuentaRemunerada",
                "gastos",
                "mensualidades",
                "ingresos",
                "ingresosRecurrentes",
                "pagosFraccionados",
                "calendario",
                "movimientosCuentas",
                "ventas",
                "operaciones",
                "operacionesBolsa",
                "transacciones",
                "walletsSeguimiento",
                "conversiones",
                "Trading",
                "bonos",
                "privateMarket",
                "fundamentales"
            ]
            mainContent.classList.toggle("fitPageActive", fitPages.includes(page))
        }

        if (page === "vistaGeneral") {
            await initVistaGeneralLogic()
        } else if (page === "vistaPatrimonio") {
            await initVistaPatrimonioLogic()
        } else if (page === "intereses") {
            await initInteresesLogic()
        } else if (page === "dividendos") {
            await initDividendosLogic()
        } else if (page === "gastos") {
            await initGastosLogic()
        } else if (page === "mensualidades") {
            await initGastosLogic({ soloMensualidades: true })
        } else if (page === "ingresos") {
            await initIngresosLogic()
        } else if (page === "ingresosRecurrentes") {
            await initIngresosLogic({ soloRecurrentes: true })
        } else if (page === "pagosFraccionados") {
            await initPagosFraccionadosLogic()
        } else if (page === "ventas") {
            await initVentasLogic()
        } else if (page === "stablecoins") {
            await initStablecoinsLogic()
        } else if (page === "transacciones") {
            await initTransaccionesLogic()
        } else if (page === "operaciones") {
            await initOperacionesLogic()
        } else if (page === "operacionesBolsa") {
            await initOperacionesBolsaLogic()
        } else if (page === "Trading") {
            await initTradingJournalLogic()
        } else if (page === "Staking") {
            await initStakingLogic()
        } else if (page === "Earn") {
            await initEarnLogic()
        } else if (page === "walletsSeguimiento") {
            await initWalletsSeguimientoLogic()
        } else if (page === "conversiones") {
            await initConversionesLogic()
        } else if (page === "herramientas") {
            await initHerramientasLogic()
        } else if (page === "bonos") {
            await initBonosLogic()
        } else if (page === "metricas") {
            await initMetricasLogic()
        } else if (page === "metricasDinero") {
            await initMetricasLogic({ soloDinero: true })
        } else if (page === "activos") {
            await initActivosPageLogic()
        } else if (page === "heatmap") {
            await initHeatmapLogic()
        } else if (page === "fundamentales") {
            await initFundamentalesLogic()
        } else if (page === "noticiasActivos") {
            await initNoticiasActivosLogic()
        } else if (page === "sentimiento") {
            await initSentimientoLogic()
        } else if (page === "paneles") {
            await initPanelesLogic()
        } else if (page === "seguimiento") {
            await initSeguimientoLogic()
        } else if (page === "privateMarket") {
            await initPrivateMarketLogic()
        } else if (page === "ahorro") {
            await initAhorroLogic()
        } else if (page === "cuentaAhorro") {
            await initCuentaAhorroLogic()
        } else if (page === "cuentaRemunerada") {
            await initCuentaRemuneradaLogic()
        } else if (page === "cuentas") {
            await initCuentasLogic()
        } else if (page === "patrimonio") {
            await initPatrimonioLogic()
        } else if (page === "hipotecas") {
            await initHipotecasLogic()
        } else if (page === "financiadas") {
            await initFinanciadasLogic()
        } else if (page === "microcreditos") {
            await initMicrocreditosLogic()
        } else if (page === "movimientosCuentas") {
            await initMovimientosCuentasLogic()
        } else if (page === "calendario") {
            await initCalendarioLogic()
        } else if (page === "planesInversion") {
            await initPlanesInversionLogic()
        } else if (page === "resumenAnual") {
            await initResumenAnualLogic()
        } else if (page === "estacionales") {
            await initEstacionalesLogic()
        } else if (page === "alertas") {
            await initAlertasPageLogic()
        } else if (page === "alertasAvisos") {
            await initAlertasAvisosLogic()
        }
    } catch (error) {
        console.error(error)
        const details = error instanceof Error ? error.message : "Error desconocido"
        contentArea.innerHTML = `<div class="pageError">Error de carga: no se pudo abrir ${escapeHtml(page)}.html<br><small>${escapeHtml(details)}</small></div>`
    }
}

async function initInteresesLogic() {
    currentInteresesYear = null
    await renderInteresesTable()

    const interesesBody = document.getElementById("interesesBody")
    const addRowButton = document.getElementById("addRowBtn")
    const addYearButton = document.getElementById("addInteresesYearBtn")
    const deleteYearButton = document.getElementById("deleteInteresesYearBtn")

    if (interesesBody && !interesesBody.dataset.bound) {
        interesesBody.dataset.bound = "true"
        interesesBody.addEventListener("click", handleInteresesRowActionClick)
    }

    if (addRowButton && !addRowButton.dataset.bound) {
        addRowButton.dataset.bound = "true"
        addRowButton.addEventListener("click", () => addNewInteresesRow())
    }

    if (addYearButton && !addYearButton.dataset.bound) {
        addYearButton.dataset.bound = "true"
        addYearButton.addEventListener("click", () => {
            closeInteresesMenu()
            addInteresesYear()
        })
    }

    if (deleteYearButton && !deleteYearButton.dataset.bound) {
        deleteYearButton.dataset.bound = "true"
        deleteYearButton.addEventListener("click", () => {
            closeInteresesMenu()
            deleteCurrentInteresesYear()
        })
    }

    const menuBtn = document.getElementById("interesesMenuBtn")
    const menuDrop = document.getElementById("interesesMenuDropdown")
    if (menuBtn && menuDrop && !menuBtn.dataset.bound) {
        menuBtn.dataset.bound = "true"
        menuBtn.addEventListener("click", (e) => {
            e.stopPropagation()
            menuDrop.classList.toggle("hidden")
        })
    }

    bindCuentasSidebarActions()

    const interesesTable = document.querySelector(".interesesTable")
    if (interesesTable) bindTableSort(interesesTable, "intereses")
}

function closeInteresesMenu() {
    const d = document.getElementById("interesesMenuDropdown")
    if (d) d.classList.add("hidden")
}

document.addEventListener("click", (e) => {
    if (
        !e.target.closest("#interesesMenuWrapper") &&
        !e.target.closest("#interesesMenuBtn") &&
        !e.target.closest("#interesesMenuDropdown")
    ) {
        closeInteresesMenu()
    }
})

async function refreshTopDividendosIntereses() {
    const _MONTH_KEYS = [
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
    try {
        const year = new Date().getFullYear().toString()
        const [
            interesesData,
            dividendosData,
            bonosResp,
            rfResp,
            gastosData,
            ingresosData,
            tradingData,
            stakingData,
            pmData
        ] = await Promise.all([
            loadInteresesData(),
            loadDividendosData(),
            fetch("/api/bonos")
                .then((r) => r.json())
                .catch(() => ({ rows: [] })),
            fetch("/api/rentafija")
                .then((r) => r.json())
                .catch(() => ({ rows: [] })),
            fetch(`/api/gastos/${year}`)
                .then((r) => r.json())
                .catch(() => null),
            fetch(`/api/ingresos/${year}`)
                .then((r) => r.json())
                .catch(() => null),
            fetch("/api/trading")
                .then((r) => r.json())
                .catch(() => ({ rows: [] })),
            fetch("/api/staking")
                .then((r) => r.json())
                .catch(() => ({ rows: [] })),
            fetch("/api/privatemarket")
                .then((r) => r.json())
                .catch(() => ({ rows: [] }))
        ])

        const allInteresesRows = (Array.isArray(interesesData?.cuentas) ? interesesData.cuentas : []).flatMap((c) =>
            Array.isArray(c.rows) ? c.rows : []
        )
        const totalInteres = allInteresesRows.reduce(
            (sum, row) => sum + (parseEuroNumber(row.acumulado) - parseEuroNumber(row.impuestos)),
            0
        )

        const totalDividendos = (Array.isArray(dividendosData?.rows) ? dividendosData.rows : []).reduce(
            (sum, row) => sum + parseEuroNumber(row.total),
            0
        )

        const totalBonos = (Array.isArray(bonosResp?.rows) ? bonosResp.rows : []).reduce(
            (sum, r) => sum + parseEuroNumber(r.interesAcumulado) - parseEuroNumber(r.impuestos),
            0
        )

        const totalRentaFija = (Array.isArray(rfResp?.rows) ? rfResp.rows : []).reduce(
            (sum, r) => sum + parseEuroNumber(r.interesAcumulado) - parseEuroNumber(r.impuestos),
            0
        )

        let totalGastos = 0
        if (gastosData?.months) {
            _MONTH_KEYS.forEach((m) => {
                ;(gastosData.months[m]?.rows || []).forEach((r) => {
                    totalGastos += parseEuroNumber(r.cantidad || "")
                })
            })
        }

        let totalIngresos = 0
        if (ingresosData?.months) {
            _MONTH_KEYS.forEach((m) => {
                ;(ingresosData.months[m]?.rows || []).forEach((r) => {
                    totalIngresos += parseEuroNumber(r.cantidad || "")
                })
            })
        }

        let totalTradingPnL = 0
        ;(tradingData?.rows || []).forEach((r) => {
            const val = parseFloat(
                String(r.ganancia_neta || "")
                    .replace(",", ".")
                    .trim()
            )
            if (!isNaN(val) && (r.capital_currency || "EUR") === "EUR") totalTradingPnL += val
        })

        let totalStaking = 0
        ;(stakingData?.rows || []).forEach((r) => {
            const qty = parseFloat(String(r.cantidad || "").replace(",", "."))
            const precio = parseEuroNumber(r.precio || "")
            if (!isNaN(qty)) totalStaking += qty * precio
        })

        const totalMercadoPrivado = (Array.isArray(pmData?.rows) ? pmData.rows : []).reduce(
            (sum, r) => sum + parseEuroNumber(r.valorActual || ""),
            0
        )

        const set = (id, val) => {
            const el = document.getElementById(id)
            if (el) el.textContent = val
        }
        set("topTotalInteres", formatEuro(totalInteres))
        set("topTotalDividendos", formatEuro(totalDividendos))
        set("topTotalRentaFija", formatEuro(totalBonos + totalRentaFija))
        set("topGastosAnio", formatEuro(totalGastos))
        set("topIngresosAnio", formatEuro(totalIngresos))
        set("topTradingPnL", (totalTradingPnL >= 0 ? "+" : "") + formatEuro(totalTradingPnL))
        set("topStaking", formatEuro(totalStaking))
        set("topMercadoPrivado", formatEuro(totalMercadoPrivado))
        applyTopMetricsVisibility()
    } catch (error) {
        console.error("Error actualizando métricas de dividendos/intereses:", error)
    }
}

function initResizeHandles() {
    const SIDE_MIN = 220
    const SIDE_MAX = 600
    const DETAIL_MIN = 80
    // La ficha ahora lleva gráfico TradingView + 8 tarjetas de stats: a 520px
    // se quedaba corta y el gráfico salía cortado a media altura. Con 720px
    // cabe todo sin desplazar, para quien quiera arrastrar hasta el tope.
    const DETAIL_MAX = 720

    const sideWrapper = document.getElementById("sideWrapper")
    const sideHandle = document.getElementById("sideResizeHandle")
    const detailView = document.getElementById("assetDetailView")
    const detailHandle = document.getElementById("detailResizeHandle")
    const sidePanel = document.getElementById("sidePanel")

    if (sideWrapper && sideHandle) {
        let startX,
            startW,
            rafId = null

        sideHandle.addEventListener("mousedown", (e) => {
            e.preventDefault()
            startX = e.clientX
            startW = sideWrapper.getBoundingClientRect().width
            sideHandle.classList.add("dragging")
            sideWrapper.classList.add("is-resizing")
            document.body.style.cursor = "col-resize"
            document.body.style.userSelect = "none"

            function onMove(e) {
                if (rafId) return
                rafId = requestAnimationFrame(() => {
                    const delta = startX - e.clientX
                    const newW = Math.min(SIDE_MAX, Math.max(SIDE_MIN, startW + delta))
                    sideWrapper.style.width = newW + "px"
                    sideWrapper.style.minWidth = newW + "px"
                    document.documentElement.style.setProperty("--sidebar-width", newW + "px")
                    rafId = null
                })
            }

            function onUp() {
                if (rafId) {
                    cancelAnimationFrame(rafId)
                    rafId = null
                }
                sideHandle.classList.remove("dragging")
                sideWrapper.classList.remove("is-resizing")
                document.body.style.cursor = ""
                document.body.style.userSelect = ""
                document.removeEventListener("mousemove", onMove)
                document.removeEventListener("mouseup", onUp)
            }

            document.addEventListener("mousemove", onMove)
            document.addEventListener("mouseup", onUp)
        })
    }

    if (detailView && detailHandle && sidePanel) {
        let startY, startH

        detailHandle.addEventListener("mousedown", (e) => {
            e.preventDefault()
            startY = e.clientY
            startH = detailView.getBoundingClientRect().height
            detailHandle.classList.add("dragging")
            document.body.style.cursor = "row-resize"
            document.body.style.userSelect = "none"

            function onMove(e) {
                const delta = startY - e.clientY
                const newH = Math.min(DETAIL_MAX, Math.max(DETAIL_MIN, startH + delta))
                detailView.style.flex = `0 0 ${newH}px`
            }

            function onUp() {
                detailHandle.classList.remove("dragging")
                document.body.style.cursor = ""
                document.body.style.userSelect = ""
                document.removeEventListener("mousemove", onMove)
                document.removeEventListener("mouseup", onUp)
            }

            document.addEventListener("mousemove", onMove)
            document.addEventListener("mouseup", onUp)
        })
    }
}

function initMoneyToggle() {
    const btn = document.getElementById("toggleMoneyBtn")
    if (!btn) return

    const ocultarAlInicio = localStorage.getItem("portfolioOcultarInicio") === "1"
    const hidden = ocultarAlInicio || localStorage.getItem("moneyHidden") === "1"

    if (hidden) {
        document.body.classList.add("money-hidden")
        btn.classList.add("money-hidden-active")
        btn.title = t("menu.mostrarValores")
        btn.innerHTML = iconoHtml("OjoTachado")
        if (ocultarAlInicio) localStorage.setItem("moneyHidden", "1")
    }
    btn.addEventListener("click", () => {
        const isHidden = document.body.classList.toggle("money-hidden")
        btn.classList.toggle("money-hidden-active", isHidden)
        btn.title = t(isHidden ? "menu.mostrarValores" : "menu.ocultarValores")
        btn.innerHTML = iconoHtml(isHidden ? "OjoTachado" : "Ojo")
        localStorage.setItem("moneyHidden", isHidden ? "1" : "0")
    })
}

function applyDensidadSidebar(val) {
    if (val === "compact") {
        document.documentElement.dataset.density = "compact"
    } else {
        delete document.documentElement.dataset.density
    }
}

/* --- Rotación automática del detalle de activo --- */
let _assetRotationTimer = null
let _assetRotationBusy = false
let _assetRotationBound = false

function getAssetRotationConfig() {
    const seconds = Number(localStorage.getItem("assetRotationSeconds"))
    return {
        enabled: localStorage.getItem("assetRotationEnabled") === "1",
        seconds: Number.isFinite(seconds) && seconds >= 3 ? seconds : 10
    }
}

function applyAssetRotation() {
    const { enabled, seconds } = getAssetRotationConfig()

    if (_assetRotationTimer) {
        clearInterval(_assetRotationTimer)
        _assetRotationTimer = null
    }

    document.body.classList.toggle("asset-rotation-on", enabled)
    document.documentElement.style.setProperty("--rotation-duration", `${seconds}s`)

    if (!enabled) {
        document.body.classList.remove("asset-rotation-paused")
        return
    }

    initAssetRotationPause()
    restartAssetRotationBar()
    _assetRotationTimer = setInterval(() => {
        rotateAssetDetailStep().catch((error) => console.error("Rotación de activos:", error))
    }, seconds * 1000)
}

function initAssetRotationPause() {
    if (_assetRotationBound) return
    _assetRotationBound = true

    const sidePanel = document.getElementById("sidePanel")
    if (!sidePanel) return

    sidePanel.addEventListener("mouseenter", () => document.body.classList.add("asset-rotation-paused"))
    sidePanel.addEventListener("mouseleave", () => document.body.classList.remove("asset-rotation-paused"))
}

function isAssetRotationBlocked() {
    if (document.hidden) return true
    if (document.body.classList.contains("asset-rotation-paused")) return true
    if (document.getElementById("sideWrapper")?.classList.contains("collapsed")) return true
    if (document.querySelector(".modalOverlay:not(.hidden)")) return true
    // La ficha de un activo trabaja sobre currentAssetId: no lo cambiamos bajo los pies del usuario.
    if (document.querySelector(".assetTablePage")) return true
    return false
}

function restartAssetRotationBar() {
    const bar = document.getElementById("detailRotationBar")?.firstElementChild
    if (!bar) return
    bar.style.animation = "none"
    void bar.offsetWidth
    bar.style.animation = ""
}

async function rotateAssetDetailStep() {
    const blocked = isAssetRotationBlocked()
    document.body.classList.toggle("asset-rotation-halted", blocked)
    if (_assetRotationBusy || blocked) return

    const buttons = [...document.querySelectorAll("#assetsList .assetBtn:not(.assetBtnSegCustom)")].filter(
        (button) => button.dataset.assetId
    )

    if (buttons.length < 2) return

    const currentIndex = buttons.findIndex((button) => button.dataset.assetId === currentAssetId)
    const nextButton = buttons[(currentIndex + 1) % buttons.length]
    const nextAssetId = nextButton.dataset.assetId

    _assetRotationBusy = true
    try {
        const assetData = await loadAssetData(nextAssetId)
        currentAssetId = nextAssetId
        await updateAssetDetail(assetData)
        buttons.forEach((button) => button.classList.toggle("selected", button === nextButton))
        nextButton.scrollIntoView({ block: "nearest" })

        const detailView = document.getElementById("assetDetailView")
        if (detailView) {
            detailView.classList.remove("detailFadeIn")
            void detailView.offsetWidth
            detailView.classList.add("detailFadeIn")
        }
        restartAssetRotationBar()
    } finally {
        _assetRotationBusy = false
    }
}

let _inactivityTimer = null
function applyBloqueoInactividad(minutes) {
    if (_inactivityTimer) {
        clearTimeout(_inactivityTimer)
        _inactivityTimer = null
    }
    if (!minutes || minutes <= 0) return

    const ms = minutes * 60 * 1000
    const events = ["mousemove", "keydown", "click", "scroll", "touchstart"]

    function resetTimer() {
        if (_inactivityTimer) clearTimeout(_inactivityTimer)
        _inactivityTimer = setTimeout(() => {
            // POST: /logout ya no cierra la sesión por GET (lo podía provocar
            // cualquier web). csrf.js añade el token a esta petición.
            fetch("/logout", { method: "POST", redirect: "manual" })
                .catch(() => {})
                .finally(() => {
                    window.location.href = "/login"
                })
        }, ms)
    }

    events.forEach((ev) => document.addEventListener(ev, resetTimer, { passive: true }))
    resetTimer()
}

// Crosshair global: línea vertical (en el punto activo) y horizontal (a la
// altura del cursor) en todos los gráficos con ejes cartesianos. Los gráficos
// que ya traen su propio plugin de crosshair se saltan para no dibujarlo doble.
if (typeof Chart !== "undefined") {
    const crosshairState = new WeakMap()
    const hasOwnCrosshair = (chart) => (chart.config.plugins || []).some((p) => /crosshair/i.test(p?.id || ""))
    const isCartesian = (chart) =>
        chart.scales?.x && chart.scales?.y && chart.options?.indexAxis !== "y" && chart.config.type !== "bar"

    Chart.register({
        id: "globalCrosshair",
        afterEvent(chart, args) {
            if (hasOwnCrosshair(chart)) return
            const e = args.event
            const prev = crosshairState.get(chart)
            if (e.type === "mouseout") {
                if (prev != null) {
                    crosshairState.delete(chart)
                    args.changed = true
                }
                return
            }
            if (e.type !== "mousemove") return
            crosshairState.set(chart, e.y)
            args.changed = true
        },
        afterDraw(chart) {
            if (hasOwnCrosshair(chart) || !isCartesian(chart)) return
            const { ctx, chartArea, tooltip } = chart
            const active = tooltip?.getActiveElements?.() || []
            if (!active.length) return
            const x = active[0].element.x
            const y = crosshairState.get(chart)
            ctx.save()
            ctx.lineWidth = 1
            ctx.strokeStyle = "rgba(200,210,255,0.25)"
            ctx.setLineDash([4, 4])
            ctx.beginPath()
            ctx.moveTo(x, chartArea.top)
            ctx.lineTo(x, chartArea.bottom)
            ctx.stroke()
            if (y != null && y >= chartArea.top && y <= chartArea.bottom) {
                ctx.beginPath()
                ctx.moveTo(chartArea.left, y)
                ctx.lineTo(chartArea.right, y)
                ctx.stroke()
            }
            ctx.restore()
        }
    })
}
