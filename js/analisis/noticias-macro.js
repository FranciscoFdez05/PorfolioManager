// ── Fundamentales › Macro: calendario económico ─────────────────────────────
//
// Vista "Macro" de la página de Fundamentales (noticias-activos.js): las
// publicaciones macroeconómicas (IPC, PIB, empleo, tipos de interés...) de las
// principales economías, con su importancia y los datos real, previsto y
// anterior, al estilo del calendario económico de Investing. Datos de
// TradingView a través de /api/market/macro.
//
// El periodo, la importancia y los países se filtran aquí; el backend solo
// recibe el intervalo de días y los países, y cambiar la importancia no cuesta
// ninguna petición. Las horas y los días son los locales del navegador.

const _NA_MACRO_PREFS_KEY = "naMacroPrefs"
const _NA_MACRO_CACHE_TTL = 5 * 60 * 1000
const NA_MACRO_PERIODOS = ["ayer", "hoy", "manana", "semana", "proxima"]

const _naMacro = {
    periodo: "semana",
    importancias: new Set([3, 2]),
    paises: null, // null = todos los disponibles
    disponibles: [],
    eventos: [],
    cargando: false,
    error: "",
    clave: "" // intervalo + países de los eventos cargados
}
// { clave: { ts, eventos, disponibles } }: volver a un periodo ya visto no pide nada.
const _naMacroCache = new Map()
// Clave de los datos con los que ya se llevó la tabla a la hora actual.
let _naMacroDesplazadoA = ""

function naMacroInit() {
    naMacroLeerPrefs()

    document.getElementById("naMacroPeriodo")?.addEventListener("click", (e) => {
        const btn = e.target.closest("[data-periodo]")
        if (!btn || !NA_MACRO_PERIODOS.includes(btn.dataset.periodo)) return
        _naMacro.periodo = btn.dataset.periodo
        naMacroGuardarPrefs()
        naMacroMostrar()
    })

    document.getElementById("naMacroImportancia")?.addEventListener("click", (e) => {
        const btn = e.target.closest("[data-importancia]")
        if (!btn) return
        const nivel = Number(btn.dataset.importancia)
        if (_naMacro.importancias.has(nivel)) _naMacro.importancias.delete(nivel)
        else _naMacro.importancias.add(nivel)
        // Sin ninguna marcada la tabla quedaría vacía sin motivo aparente: se vuelve a todas.
        if (!_naMacro.importancias.size) _naMacro.importancias = new Set([1, 2, 3])
        naMacroGuardarPrefs()
        naMacroPintar()
    })

    document.getElementById("naMacroBody")?.addEventListener("click", (e) => {
        // El clic en el propio enlace del título ya lo abre el navegador.
        if (e.target.closest("a")) return
        const fila = e.target.closest("tr.naMacroConEnlace")
        if (fila?.dataset.url) window.open(fila.dataset.url, "_blank", "noopener,noreferrer")
    })

    document.getElementById("naMacroPaises")?.addEventListener("click", (e) => {
        const btn = e.target.closest("[data-pais]")
        if (!btn) return
        naMacroTogglePais(btn.dataset.pais)
        naMacroGuardarPrefs()
        naMacroMostrar()
    })
}

function naMacroLeerPrefs() {
    try {
        const prefs = JSON.parse(localStorage.getItem(_NA_MACRO_PREFS_KEY) || "null")
        if (!prefs) return
        if (NA_MACRO_PERIODOS.includes(prefs.periodo)) _naMacro.periodo = prefs.periodo
        const niveles = (Array.isArray(prefs.importancias) ? prefs.importancias : []).filter((n) =>
            [1, 2, 3].includes(n)
        )
        if (niveles.length) _naMacro.importancias = new Set(niveles)
        if (Array.isArray(prefs.paises) && prefs.paises.length) _naMacro.paises = prefs.paises.map(String)
    } catch {
        /* Preferencias ilegibles: se usan las de por defecto. */
    }
}

function naMacroGuardarPrefs() {
    try {
        localStorage.setItem(
            _NA_MACRO_PREFS_KEY,
            JSON.stringify({
                periodo: _naMacro.periodo,
                importancias: [..._naMacro.importancias],
                paises: _naMacro.paises
            })
        )
    } catch {
        /* Sin localStorage (modo privado lleno): el filtro vale para esta visita. */
    }
}

function naMacroTogglePais(pais) {
    const todos = _naMacro.disponibles
    const actuales = new Set(_naMacro.paises || todos)
    if (actuales.has(pais)) actuales.delete(pais)
    else actuales.add(pais)
    // Ninguno o todos es lo mismo: todos, sin lista guardada.
    _naMacro.paises =
        actuales.size === 0 || actuales.size === todos.length ? null : todos.filter((p) => actuales.has(p))
}

// ── Periodo ──────────────────────────────────────────────────────────────

function naMacroDiaLocal(fecha) {
    const y = fecha.getFullYear()
    const m = String(fecha.getMonth() + 1).padStart(2, "0")
    const d = String(fecha.getDate()).padStart(2, "0")
    return `${y}-${m}-${d}`
}

/**
 * Primer y último día (locales) de un periodo del filtro.
 *
 * Args:
 *     periodo: "ayer", "hoy", "manana", "semana" o "proxima".
 *     ahora: Fecha de referencia.
 *
 * Returns:
 *     `{ desde, hasta }` como "AAAA-MM-DD"; las semanas van de lunes a domingo.
 */
function naMacroRango(periodo, ahora = new Date()) {
    const dia = (desplazamiento) => {
        const f = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate() + desplazamiento)
        return naMacroDiaLocal(f)
    }
    const lunes = -((ahora.getDay() + 6) % 7)
    switch (periodo) {
        case "ayer":
            return { desde: dia(-1), hasta: dia(-1) }
        case "hoy":
            return { desde: dia(0), hasta: dia(0) }
        case "manana":
            return { desde: dia(1), hasta: dia(1) }
        case "proxima":
            return { desde: dia(lunes + 7), hasta: dia(lunes + 13) }
        default:
            return { desde: dia(lunes), hasta: dia(lunes + 6) }
    }
}

// ── Datos ────────────────────────────────────────────────────────────────

function naMacroClave() {
    const { desde, hasta } = naMacroRango(_naMacro.periodo)
    return `${desde}|${hasta}|${(_naMacro.paises || []).join(",")}`
}

async function naMacroCargar(forzar = false) {
    const clave = naMacroClave()
    const cacheada = _naMacroCache.get(clave)
    if (!forzar && cacheada && Date.now() - cacheada.ts < _NA_MACRO_CACHE_TTL) {
        Object.assign(_naMacro, { eventos: cacheada.eventos, disponibles: cacheada.disponibles, clave, error: "" })
        return
    }

    const { desde, hasta } = naMacroRango(_naMacro.periodo)
    const params = new URLSearchParams({ desde, hasta })
    if (_naMacro.paises) params.set("paises", _naMacro.paises.join(","))
    if (forzar) params.set("refresh", "1")

    _naMacro.cargando = true
    naMacroPintar()
    try {
        const res = await fetch(`/api/market/macro?${params}`)
        const data = await res.json()
        if (!data.ok) throw new Error(data.error || `HTTP ${res.status}`)
        // Otro filtro pudo cambiar el periodo mientras llegaba la respuesta.
        if (clave !== naMacroClave()) return
        const disponibles = Array.isArray(data.paisesDisponibles) ? data.paisesDisponibles : []
        const eventos = Array.isArray(data.eventos) ? data.eventos : []
        _naMacroCache.set(clave, { ts: Date.now(), eventos, disponibles })
        Object.assign(_naMacro, { eventos, disponibles, clave, error: "" })
    } catch (err) {
        if (clave !== naMacroClave()) return
        // Un país guardado que ya no existe dejaría la vista en error para siempre: se olvida.
        if (_naMacro.paises && /País no disponible/.test(err.message)) {
            _naMacro.paises = null
            naMacroGuardarPrefs()
            _naMacro.cargando = false
            await naMacroCargar(forzar)
            return
        }
        Object.assign(_naMacro, { eventos: [], clave, error: err.message })
    } finally {
        if (clave === naMacroClave()) _naMacro.cargando = false
    }
}

async function naMacroMostrar() {
    if (_naMacro.clave !== naMacroClave() || !_naMacro.eventos) {
        naMacroPintar()
        await naMacroCargar(false)
    }
    naMacroPintar()
}

// ── Filtro ───────────────────────────────────────────────────────────────

/**
 * Eventos que se ven con los filtros actuales, en orden de hora.
 *
 * Args:
 *     eventos: Eventos de /api/market/macro (traen un día de margen a cada lado).
 *     rango: `{ desde, hasta }` locales del periodo.
 *     importancias: Niveles (1 a 3) que se muestran.
 *     busqueda: Texto del buscador de la página, en minúsculas.
 *
 * Returns:
 *     Los eventos del periodo en hora local que pasan los filtros.
 */
function naMacroFiltrar(eventos, rango, importancias, busqueda = "") {
    return eventos.filter((ev) => {
        const fecha = new Date(ev.fecha)
        if (isNaN(fecha)) return false
        const dia = naMacroDiaLocal(fecha)
        if (dia < rango.desde || dia > rango.hasta) return false
        if (!importancias.has(ev.importancia)) return false
        if (!busqueda) return true
        return `${ev.titulo} ${ev.pais} ${naMacroNombrePais(ev.pais)} ${ev.divisa}`.toLowerCase().includes(busqueda)
    })
}

// ── Render ───────────────────────────────────────────────────────────────

function naMacroPintar() {
    naMacroPintarFiltros()
    const estado = document.getElementById("naMacroEstado")
    const wrap = document.getElementById("naMacroWrap")
    const tbody = document.getElementById("naMacroBody")
    if (!estado || !wrap || !tbody) return

    const rango = naMacroRango(_naMacro.periodo)
    const visibles = naMacroFiltrar(_naMacro.eventos || [], rango, _naMacro.importancias, _naSearch)
    const cargandoSinDatos = _naMacro.cargando && _naMacro.clave !== naMacroClave()

    let aviso = ""
    if (cargandoSinDatos) aviso = "Cargando calendario económico..."
    else if (_naMacro.error) aviso = `No se pudo cargar el calendario económico (${_naMacro.error}).`
    else if (!visibles.length) aviso = "No hay publicaciones con estos filtros."
    estado.textContent = aviso
    estado.classList.toggle("hidden", !aviso)
    wrap.classList.toggle("hidden", Boolean(aviso))
    tbody.innerHTML = aviso ? "" : naMacroFilasHtml(visibles)

    // Solo al abrir la vista o al cambiar de datos (periodo, países): al
    // escribir en el buscador o tocar la importancia no se mueve lo que se lee.
    if (!aviso && _naMacroDesplazadoA !== _naMacro.clave) {
        _naMacroDesplazadoA = _naMacro.clave
        requestAnimationFrame(() => naMacroIrAAhora(wrap))
    }
}

/**
 * Desplaza la tabla hasta la próxima publicación (la marcada con naMacroProximo).
 *
 * Queda justo debajo de la cabecera de columnas y de la del día, que son
 * sticky. Sin próxima (todo el periodo ya pasó) la tabla se queda arriba.
 *
 * Args:
 *     wrap: Contenedor con scroll de la tabla.
 */
function naMacroIrAAhora(wrap) {
    const fila = wrap.querySelector("tr.naMacroProximo")
    if (!fila) {
        wrap.scrollTop = 0
        return
    }
    const cabecera = wrap.querySelector("thead")?.offsetHeight || 0
    const cabeceraDia = wrap.querySelector("tr.naMacroDia")?.offsetHeight || 0
    const desplazamiento = fila.getBoundingClientRect().top - wrap.getBoundingClientRect().top
    wrap.scrollTop = Math.max(0, wrap.scrollTop + desplazamiento - cabecera - cabeceraDia)
}

/** Hace que el próximo pintado vuelva a llevar la tabla a la hora actual (al entrar en la vista). */
function naMacroReiniciarDesplazamiento() {
    _naMacroDesplazadoA = ""
}

function naMacroPintarFiltros() {
    document.querySelectorAll("#naMacroPeriodo [data-periodo]").forEach((b) => {
        const on = b.dataset.periodo === _naMacro.periodo
        b.classList.toggle("active", on)
        b.setAttribute("aria-pressed", String(on))
    })
    document.querySelectorAll("#naMacroImportancia [data-importancia]").forEach((b) => {
        const on = _naMacro.importancias.has(Number(b.dataset.importancia))
        b.classList.toggle("active", on)
        b.setAttribute("aria-pressed", String(on))
    })

    const paisesEl = document.getElementById("naMacroPaises")
    if (!paisesEl || !_naMacro.disponibles.length) return
    const activos = new Set(_naMacro.paises || _naMacro.disponibles)
    paisesEl.innerHTML = _naMacro.disponibles
        .map(
            (p) =>
                `<button type="button" class="naVistaBtn naPaisBtn ${activos.has(p) ? "active" : ""}" data-pais="${escapeHtml(p)}" aria-pressed="${activos.has(p)}" title="${escapeHtml(naMacroNombrePais(p))}">${escapeHtml(p)}</button>`
        )
        .join("")
}

/**
 * Filas de la tabla: una cabecera por día y una fila por publicación.
 *
 * La primera publicación aún por llegar se marca, como la línea de "ahora" de
 * Investing, para ver de un vistazo qué es lo siguiente.
 *
 * Args:
 *     eventos: Eventos ya filtrados y en orden de hora.
 *     ahoraMs: Instante de referencia en milisegundos.
 *
 * Returns:
 *     HTML de las filas.
 */
function naMacroFilasHtml(eventos, ahoraMs = Date.now()) {
    const proximo = eventos.find((ev) => new Date(ev.fecha).getTime() >= ahoraMs)
    let diaActual = ""
    return eventos
        .map((ev) => {
            const fecha = new Date(ev.fecha)
            const dia = naMacroDiaLocal(fecha)
            let cabecera = ""
            if (dia !== diaActual) {
                diaActual = dia
                const texto = fecha.toLocaleDateString(uiLocale(), { weekday: "long", day: "numeric", month: "long" })
                cabecera = `<tr class="tableGroupRow naMacroDia"><td colspan="7">${escapeHtml(texto)}</td></tr>`
            }
            return cabecera + naMacroFilaHtml(ev, fecha, ev === proximo)
        })
        .join("")
}

function naMacroFilaHtml(ev, fecha, esProximo) {
    const horaTexto = fecha.toLocaleTimeString(uiLocale(), { hour: "2-digit", minute: "2-digit" })
    const periodo = ev.periodo ? `<span class="fnSectorSub">${escapeHtml(ev.periodo)}</span>` : ""
    const destino = naMacroDestino(ev)
    // El título es un enlace de verdad (teclado, clic central, copiar enlace);
    // pulsar en cualquier otro punto de la fila lleva al mismo sitio.
    const titulo = destino
        ? `<a class="naMacroTitulo" href="${escapeHtml(destino.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(ev.titulo)}<span class="naMacroIrIcono" aria-hidden="true">↗</span></a>`
        : `<span class="naMacroTitulo">${escapeHtml(ev.titulo)}</span>`
    const atributosEnlace = destino ? ` data-url="${escapeHtml(destino.url)}" title="${escapeHtml(destino.texto)}"` : ""
    return `
        <tr class="naMacroFila ${esProximo ? "naMacroProximo" : ""} ${destino ? "naMacroConEnlace" : ""}" data-importancia="${ev.importancia}"${atributosEnlace}>
            <td class="naMacroHora">${escapeHtml(horaTexto)}</td>
            <td class="naMacroPais" title="${escapeHtml(naMacroNombrePais(ev.pais))}">
                <span class="naPaisCodigo">${escapeHtml(ev.pais)}</span>
                <span class="naPaisNombre">${escapeHtml(naMacroNombrePais(ev.pais))}</span>
            </td>
            <td>${naMacroImportanciaHtml(ev.importancia)}</td>
            <td class="naMacroEvento">
                ${titulo}
                ${periodo}
            </td>
            <td class="fnColNum"><span class="${naMacroClaseReal(ev)}">${escapeHtml(naMacroValor(ev.real, ev))}</span></td>
            <td class="fnColNum">${escapeHtml(naMacroValor(ev.prevision, ev))}</td>
            <td class="fnColNum naEstimado">${escapeHtml(naMacroValor(ev.anterior, ev))}</td>
        </tr>`
}

/**
 * Adónde lleva pulsar un evento y qué se enseña al pasar el ratón.
 *
 * La página del indicador en TradingView (histórico, explicación y últimos
 * datos), en español si la interfaz lo está; si el evento no tiene, la web del
 * organismo que publica el dato. Los enlaces ya llegan validados del backend.
 *
 * Args:
 *     ev: Evento de /api/market/macro.
 *
 * Returns:
 *     `{ url, texto }`, o null si el evento no trae ningún enlace.
 */
function naMacroDestino(ev) {
    if (ev?.enlace) {
        const idioma = typeof naIdioma === "function" ? naIdioma() : "es"
        const host = idioma === "en" ? "www" : idioma
        return {
            url: ev.enlace.replace("https://www.tradingview.com", `https://${host}.tradingview.com`),
            texto: "Ver el indicador en TradingView"
        }
    }
    if (ev?.fuenteUrl) return { url: ev.fuenteUrl, texto: `Ir a la fuente${ev.fuente ? `: ${ev.fuente}` : ""}` }
    return null
}

function naMacroImportanciaHtml(nivel) {
    const etiqueta = { 1: "Baja", 2: "Media", 3: "Alta" }[nivel] || ""
    return `<span class="naImportancia" data-nivel="${Number(nivel) || 0}" title="Importancia ${etiqueta.toLowerCase()}" aria-label="Importancia ${etiqueta.toLowerCase()}"><i></i><i></i><i></i></span>`
}

// ── Formato ──────────────────────────────────────────────────────────────

/**
 * Verde si el dato real supera la previsión y rojo si se queda por debajo.
 *
 * Es la misma convención que Investing: compara con lo esperado, no dice si
 * el dato es bueno o malo para la economía (un paro más alto sale en verde).
 *
 * Args:
 *     ev: Evento con `real` y `prevision`.
 *
 * Returns:
 *     "fnPos", "fnNeg" o "".
 */
function naMacroClaseReal(ev) {
    const real = fnToNumber(ev.real)
    const prevision = fnToNumber(ev.prevision)
    if (real === null || prevision === null || real === prevision) return ""
    return real > prevision ? "fnPos" : "fnNeg"
}

function naMacroValor(valor, ev) {
    const num = fnToNumber(valor)
    if (num === null) return "—"
    const texto = num.toLocaleString(_nl(), { maximumFractionDigits: 2 })
    const escala = ev.escala || ""
    if (ev.unidad === "%") return `${texto}${escala} %`
    return `${texto}${escala}${ev.unidad ? ` ${ev.unidad}` : ""}`
}

// Nombre del país en el idioma de la interfaz, sin tabla propia: lo da el
// navegador. "EU" sale como "Unión Europea".
function naMacroNombrePais(codigo) {
    try {
        return new Intl.DisplayNames([uiLocale()], { type: "region" }).of(codigo) || codigo
    } catch {
        return codigo
    }
}
