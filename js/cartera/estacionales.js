// Planificación > Estacionales: cuánto ha ganado o perdido tu dinero cada año y
// cada mes, con las posiciones que tenías de verdad en cada momento, para todos
// los activos, un tipo (Cripto, Acciones…) o los que elijas.
//
// Datos: la lista de activos sale de /api/activos y la serie diaria de cada uno
// de /api/activos/<id>/grafico con el rango TODO, la misma que el gráfico de la
// ficha: valor de la posición de cada día y precio en euros, desde las velas de
// TradingView o, sin ticker, desde el histórico propio, y las compras y ventas
// con el precio al que se hicieron. Se piden una vez al
// entrar; elegir activos o cambiar de euros a % solo recalcula. Los cálculos
// viven en estacionales-calculo.js; el gráfico y el aspecto de la tabla son los
// de los estacionales de la ficha (assets-grafico-modos.js y
// assets-detalle-mercado.js), que index.html carga siempre.

const EST_PREF_SELECCION = "estacionalesSeleccion"
const EST_PREF_MODO = "estacionalesModo"
const EST_PREF_ESCALA = "estacionalesEscala"
// Clave propia y no la de la versión con precios: aquí por defecto se ven todos los
// años, y una elección guardada antes (los cinco últimos) los recortaría.
const EST_PREF_ANIOS = "estacionalesAniosElegidos"
const EST_PREF_PLEGADOS = "estacionalesPlegados"
// Valor guardado cuando están todos elegidos: así un activo o un año nuevo entra solo.
const EST_SELECCION_TODOS = "*"
const EST_TIPO_TODOS = "*"
const EST_RANGO_SERIE = "TODO"
// Las series son diarias: media hora sin volver a pedirlas basta, como en la ficha.
const EST_SERIE_TTL_MS = 30 * 60 * 1000
// Peticiones a la vez. Cada una puede abrir una sesión con el feed en el
// servidor: con decenas de activos, sin tope se dispararían todas de golpe.
const EST_PETICIONES_A_LA_VEZ = 4

// Id -> { ts, puntos } (también las que no traen puntos, para no repetir).
const _estSeries = new Map()
// Activos que alguna vez tuviste: { id, nombre, simbolo, tipo, ticker, posicion, valorActual }.
let _estActivos = []
let _estFallidos = 0
let _estChart = null
let _estToken = 0
let _estSeleccionGuardada = null
const _estEstado = { elegidos: new Set(), modo: EST_MODO_EUROS, escala: "lineal" }
// Último cálculo pintado: los botones de año repintan desde aquí sin recalcular.
let _estUltimo = null
let _estOyenteFuera = false

/**
 * Entrada de la página: carga las series de todos los activos y pinta.
 *
 * @returns {Promise<void>}
 */
async function initEstacionalesLogic() {
    estDestruirChart()
    _estUltimo = null
    estLeerPreferencias()
    estAplicarPlegados()
    estEnlazarControles()
    const token = ++_estToken

    let fallo = false
    try {
        await estCargarActivos()
    } catch (error) {
        console.error("[estacionales] activos", error)
        _estActivos = []
        fallo = true
    }
    // Se ha salido de la página (o se ha vuelto a entrar) mientras llegaban las series.
    if (token !== _estToken || !document.getElementById("estCanvas")) return
    if (fallo) {
        // Un fallo no es «no tienes posiciones»: se dice lo que ha pasado.
        estPonerTexto("estVacioTitulo", "No se pudieron cargar las posiciones")
        estPonerTexto("estVacioTexto", "Vuelve a abrir la página en un momento.")
    }
    document.getElementById("estLoading")?.classList.add("hidden")
    const hay = _estActivos.length > 0
    document.getElementById("estVacio")?.classList.toggle("hidden", hay)
    document.getElementById("estSeccion")?.classList.toggle("hidden", !hay)
    if (!hay) return

    estAplicarSeleccionGuardada()
    estMontarListaActivos()
    estPintarTodo()
}

function estLeerPreferencias() {
    const seleccion = getChartPref(EST_PREF_SELECCION, null)
    _estSeleccionGuardada = typeof seleccion === "string" ? seleccion : null
    _estEstado.modo = getChartPref(EST_PREF_MODO, EST_MODO_EUROS) === EST_MODO_PCT ? EST_MODO_PCT : EST_MODO_EUROS
    _estEstado.escala = getChartPref(EST_PREF_ESCALA, "lineal") === "log" ? "log" : "lineal"
}

// ── Datos ───────────────────────────────────────────────────────────────────

async function estPedirJson(url) {
    const respuesta = await fetch(url)
    if (!respuesta.ok) throw new Error(`${url}: HTTP ${respuesta.status}`)
    return respuesta.json()
}

function estTickerDe(activo) {
    if (typeof buildTVSymbol !== "function") return ""
    try {
        return String(buildTVSymbol(activo) || "").trim()
    } catch (error) {
        // Sin ticker la serie sale igual, del histórico propio.
        console.error(`[estacionales] ticker de ${activo?.id}`, error)
        return ""
    }
}

/**
 * Serie diaria de la posición de un activo y sus operaciones, las del gráfico de su ficha.
 *
 * @param {{id: string, ticker: string}} activo Activo con su ticker de TradingView.
 * @returns {Promise<{puntos: object[], operaciones: object[]}|null>} Lo que da
 *     /api/activos/<id>/grafico, o null si la petición falla (no se guarda: el
 *     siguiente intento puede ir bien).
 */
async function estPedirSerie(activo) {
    const guardada = _estSeries.get(activo.id)
    if (guardada && Date.now() - guardada.ts < EST_SERIE_TTL_MS) return guardada.serie
    const parametros = new URLSearchParams({ rango: EST_RANGO_SERIE })
    if (activo.ticker) parametros.set("tv", activo.ticker)
    try {
        const cuerpo = await estPedirJson(`/api/activos/${encodeURIComponent(activo.id)}/grafico?${parametros}`)
        if (!cuerpo?.ok) throw new Error(cuerpo?.error || "Respuesta no válida")
        const serie = {
            puntos: Array.isArray(cuerpo.puntos) ? cuerpo.puntos : [],
            operaciones: Array.isArray(cuerpo.operaciones) ? cuerpo.operaciones : []
        }
        _estSeries.set(activo.id, { ts: Date.now(), serie })
        return serie
    } catch (error) {
        console.error(`[estacionales] serie de ${activo.id}`, error)
        return null
    }
}

/**
 * Ejecuta tareas asíncronas con un tope de cuántas van a la vez.
 *
 * @template T
 * @param {Array<() => Promise<T>>} tareas Funciones que lanzan cada tarea.
 * @param {number} limite Cuántas a la vez como mucho.
 * @returns {Promise<T[]>} Resultados en el mismo orden que las tareas.
 */
async function estEnParalelo(tareas, limite) {
    const resultados = new Array(tareas.length)
    let siguiente = 0
    const trabajador = async () => {
        while (siguiente < tareas.length) {
            const indice = siguiente++
            resultados[indice] = await tareas[indice]()
        }
    }
    await Promise.all(Array.from({ length: Math.min(limite, tareas.length) }, trabajador))
    return resultados
}

/**
 * Carga todos los activos con su posición diaria y se queda con los que alguna
 * vez tuviste, también los ya vendidos: cada año cuenta lo que tenías entonces.
 *
 * Deja en _estActivos los activos en el orden de la Vista general (el del
 * sidebar, `order`) y en _estFallidos cuántos no se pudieron cargar.
 *
 * @returns {Promise<void>}
 * @throws {Error} Si falla la lista de activos.
 */
async function estCargarActivos() {
    const lista = ((await estPedirJson("/api/activos"))?.assets || []).map((activo) => ({
        id: activo.id,
        nombre: String(activo.name || activo.symbol || activo.id),
        simbolo: String(activo.symbol || ""),
        tipo: String(activo.type || ""),
        ticker: estTickerDe(activo),
        orden: Number(activo.order) || 0
    }))
    let hechos = 0
    const series = await estEnParalelo(
        lista.map((activo) => async () => {
            const serie = await estPedirSerie(activo)
            hechos += 1
            estPonerTexto("estLoading", `Cargando posiciones… ${hechos} de ${lista.length}`)
            return serie
        }),
        EST_PETICIONES_A_LA_VEZ
    )
    _estFallidos = series.filter((serie) => serie === null).length
    _estActivos = lista
        .map((activo, i) => {
            const posicion = estPosicionPorDia(series[i]?.puntos, series[i]?.operaciones)
            const ultimo = [...posicion.values()].pop()
            return { ...activo, posicion, valorActual: ultimo ? ultimo.cantidad * ultimo.precio : 0 }
        })
        .filter((activo) => estTuvoPosicion(activo.posicion))
        .sort((a, b) => a.orden - b.orden || a.nombre.localeCompare(b.nombre))
}

// ── Selección ───────────────────────────────────────────────────────────────

function estIdsTodos() {
    return _estActivos.map((activo) => activo.id)
}

function estTodosElegidos() {
    return _estActivos.every((activo) => _estEstado.elegidos.has(activo.id))
}

function estAplicarSeleccionGuardada() {
    const todos = estIdsTodos()
    const guardada = _estSeleccionGuardada
    if (guardada === null || guardada === EST_SELECCION_TODOS) {
        _estEstado.elegidos = new Set(todos)
        return
    }
    const existentes = new Set(todos)
    const elegidos = guardada.split(",").filter((id) => existentes.has(id))
    // Si ya no queda ninguno de los guardados (vendidos y borrados), se ve todo.
    _estEstado.elegidos = new Set(elegidos.length ? elegidos : todos)
}

/**
 * Cambia los activos elegidos, guarda la elección y repinta.
 *
 * @param {Iterable<string>} ids Ids elegidos.
 */
function estElegir(ids) {
    _estEstado.elegidos = new Set(ids)
    _estSeleccionGuardada = estTodosElegidos() ? EST_SELECCION_TODOS : [..._estEstado.elegidos].join(",")
    setChartPref(EST_PREF_SELECCION, _estSeleccionGuardada)
    estPintarTodo()
}

function estEtiquetaTipo(tipo) {
    if (!tipo) return "Sin tipo"
    return typeof buildAssetTypeLabel === "function" ? buildAssetTypeLabel(tipo) : tipo
}

/**
 * Activos agrupados por tipo, con los tipos de más a menos valor hoy.
 *
 * @param {object[]} activos Activos de _estActivos (ya ordenados por valor).
 * @returns {{tipo: string, activos: object[], valorActual: number}[]}
 */
function estGruposPorTipo(activos) {
    const grupos = new Map()
    activos.forEach((activo) => {
        if (!grupos.has(activo.tipo)) grupos.set(activo.tipo, { tipo: activo.tipo, activos: [], valorActual: 0 })
        const grupo = grupos.get(activo.tipo)
        grupo.activos.push(activo)
        grupo.valorActual += activo.valorActual
    })
    return [...grupos.values()].sort((a, b) => b.valorActual - a.valorActual)
}

/**
 * Nombre de lo elegido para la cabecera: toda la cartera, un activo, unos tipos
 * enteros o cuántos activos.
 *
 * @returns {string}
 */
function estEtiquetaSeleccion() {
    const elegidos = _estActivos.filter((activo) => _estEstado.elegidos.has(activo.id))
    if (estTodosElegidos()) return "Toda la cartera"
    if (elegidos.length === 1) return elegidos[0].nombre
    const grupos = estGruposPorTipo(_estActivos)
    const tiposEnteros = grupos.filter((grupo) => grupo.activos.every((a) => _estEstado.elegidos.has(a.id)))
    const cubiertos = tiposEnteros.reduce((total, grupo) => total + grupo.activos.length, 0)
    if (tiposEnteros.length && cubiertos === elegidos.length) {
        return tiposEnteros.map((grupo) => estEtiquetaTipo(grupo.tipo)).join(" + ")
    }
    return `${elegidos.length} activos`
}

// ── Formato ─────────────────────────────────────────────────────────────────

/**
 * Cifra con signo en la unidad elegida.
 *
 * @param {number|null} valor Euros o %.
 * @param {"eur"|"pct"} modo Unidad.
 * @returns {string}
 */
function estFormatear(valor, modo) {
    if (valor === null || valor === undefined || !Number.isFinite(valor)) return "—"
    if (modo === EST_MODO_PCT) return fnPercentSigned(valor)
    return `${valor > 0 ? "+" : ""}${formatEuro(valor)}`
}

// Eje del gráfico en euros: sin decimales, que con importes de miles solo estorban.
function estFormatearEjeEuros(valor) {
    return `${valor > 0 ? "+" : ""}${Math.round(valor).toLocaleString(_nl())} €`
}

// ── Pintado ─────────────────────────────────────────────────────────────────

function estPonerHtml(id, html) {
    const elemento = document.getElementById(id)
    if (elemento) elemento.innerHTML = html
}

function estPonerTexto(id, texto) {
    const elemento = document.getElementById(id)
    if (elemento) elemento.textContent = texto
}

/**
 * Recalcula lo elegido y pinta cifras, gráfico, tabla, comparativa y nota.
 */
function estPintarTodo() {
    estPintarControles()
    const elegidos = _estActivos.filter((activo) => _estEstado.elegidos.has(activo.id))
    if (!elegidos.length) {
        _estUltimo = null
        estPintarCabecera(null, null, "Ningún activo")
        estMensajeGrafico("Elige al menos un activo.")
        estPonerHtml("estTabla", `<p class="detMkEmpty">Elige al menos un activo.</p>`)
        document.getElementById("estComparativa")?.replaceChildren()
        estPonerTexto("estNota", "")
        return
    }
    const modo = _estEstado.modo
    const diario = estDiarioDinero(elegidos.map((activo) => activo.posicion))
    const tabla = estTablaMensual(diario, modo)
    const totales = estTotales(diario, modo)
    _estUltimo = { series: estSeriesAnuales(diario, modo), modo }
    estPintarCabecera(tabla, totales, estEtiquetaSeleccion())
    estPintarGrafico()
    estPonerHtml("estTabla", estHtmlTabla(tabla, modo))
    estPintarComparativa(elegidos, totales)
    estPintarNota()
}

function estMarcar(selector, atributo, valor) {
    document.querySelectorAll(selector).forEach((boton) => {
        const activo = boton.dataset[atributo] === valor
        boton.classList.toggle("active", activo)
        boton.setAttribute("aria-pressed", String(activo))
    })
}

function estPintarControles() {
    estMarcar("#estModo [data-est-modo]", "estModo", _estEstado.modo)
    estMarcar("#estEscala [data-est-escala]", "estEscala", _estEstado.escala)
    // Log no tiene sentido con euros, que pueden ser negativos.
    document.getElementById("estEscala")?.classList.toggle("hidden", _estEstado.modo !== EST_MODO_PCT)
    estPonerTexto(
        "estGraficoTitulo",
        _estEstado.modo === EST_MODO_PCT ? "Rentabilidad acumulada de cada año" : "Resultado acumulado de cada año"
    )
    estPintarTipos()
    estMarcarListaActivos()
}

/**
 * Botones de tipo: «Todo» y uno por cada tipo con activos. Un tipo va marcado
 * si están elegidos todos sus activos (y no toda la cartera) y a medias si solo
 * algunos.
 */
function estPintarTipos() {
    const contenedor = document.getElementById("estTipos")
    if (!contenedor) return
    const todos = estTodosElegidos()
    const crear = (valor, texto, activo, parcial) => {
        const boton = document.createElement("button")
        boton.type = "button"
        boton.className = `mToggleBtn${activo ? " active" : ""}${parcial ? " estParcial" : ""}`
        boton.dataset.estTipo = valor
        boton.setAttribute("aria-pressed", String(activo))
        boton.textContent = texto
        return boton
    }
    const botones = [crear(EST_TIPO_TODOS, "Todo", todos, false)]
    estGruposPorTipo(_estActivos).forEach(({ tipo, activos }) => {
        const elegidos = activos.filter((activo) => _estEstado.elegidos.has(activo.id)).length
        const entero = elegidos === activos.length
        botones.push(
            crear(
                tipo,
                `${estEtiquetaTipo(tipo)} (${activos.length})`,
                !todos && entero,
                !todos && elegidos > 0 && !entero
            )
        )
    })
    contenedor.replaceChildren(...botones)
}

/**
 * Monta la lista de casillas del desplegable «Activos», agrupada por tipo. Se
 * monta una vez por visita: repintarla en cada clic perdería el scroll.
 */
function estMontarListaActivos() {
    const lista = document.getElementById("estActivosLista")
    if (!lista) return
    const casilla = (atributo, valor) => {
        const entrada = document.createElement("input")
        entrada.type = "checkbox"
        entrada.dataset[atributo] = valor
        return entrada
    }
    const bloques = estGruposPorTipo(_estActivos).map(({ tipo, activos }) => {
        const grupo = document.createElement("div")
        grupo.className = "estActivosGrupo"
        const cabecera = document.createElement("label")
        cabecera.className = "estActivosTipo"
        cabecera.append(casilla("estGrupo", tipo), ` ${estEtiquetaTipo(tipo)}`)
        grupo.appendChild(cabecera)
        activos.forEach((activo) => {
            const fila = document.createElement("label")
            fila.className = "estActivosItem"
            const nombre = document.createElement("span")
            nombre.textContent = activo.nombre
            fila.append(casilla("estActivo", activo.id), nombre)
            if (activo.valorActual <= 0) {
                const vendido = document.createElement("span")
                vendido.className = "estActivosVendido"
                vendido.textContent = "vendido"
                fila.appendChild(vendido)
            }
            grupo.appendChild(fila)
        })
        return grupo
    })
    lista.replaceChildren(...bloques)
}

function estMarcarListaActivos() {
    document.querySelectorAll("#estActivosLista [data-est-activo]").forEach((entrada) => {
        entrada.checked = _estEstado.elegidos.has(entrada.dataset.estActivo)
    })
    const grupos = estGruposPorTipo(_estActivos)
    document.querySelectorAll("#estActivosLista [data-est-grupo]").forEach((entrada) => {
        const grupo = grupos.find((g) => g.tipo === entrada.dataset.estGrupo)
        const elegidos = grupo ? grupo.activos.filter((a) => _estEstado.elegidos.has(a.id)).length : 0
        entrada.checked = Boolean(grupo) && elegidos === grupo.activos.length
        entrada.indeterminate = elegidos > 0 && !entrada.checked
    })
    const total = _estActivos.length
    const elegidos = _estActivos.filter((activo) => _estEstado.elegidos.has(activo.id)).length
    estPonerTexto(
        "estActivosBoton",
        elegidos === total ? `Activos: todos (${total})` : `Activos: ${elegidos} de ${total}`
    )
}

function estAbrirPanelActivos(abrir) {
    document.getElementById("estActivosPanel")?.classList.toggle("hidden", !abrir)
    document.getElementById("estActivosBoton")?.setAttribute("aria-expanded", String(abrir))
}

/**
 * Pinta las cifras de cabecera.
 *
 * @param {object|null} tabla Salida de estTablaMensual, o null sin nada elegido.
 * @param {{total: number|null, desde: number|null}|null} totales Salida de estTotales.
 * @param {string} etiqueta Nombre de lo elegido.
 */
function estPintarCabecera(tabla, totales, etiqueta) {
    estPonerTexto("estKpiEtiqueta", etiqueta || "---")
    const tarjetas = ["estKpiTotal", "estKpiYtd", "estKpiMedia", "estKpiAlza", "estKpiMejor", "estKpiPeor"]
    tarjetas.forEach((id) => {
        estPintarValor(id, "---", null)
        estPonerTexto(`${id}Sub`, "")
    })
    if (!tabla) return

    const modo = _estEstado.modo
    const anioActual = new Date().getFullYear()
    if (totales?.total !== null && totales?.total !== undefined) {
        estPintarValor("estKpiTotal", estFormatear(totales.total, modo), totales.total)
        const desde = new Date(estTsDeDia(totales.desde) * 1000)
        estPonerTexto(
            "estKpiTotalSub",
            `desde ${desde.toLocaleDateString(_nl(), { month: "short", year: "numeric", timeZone: "UTC" })}`
        )
    }
    const resumen = estResumenCabecera(tabla, anioActual)
    if (resumen.ytd !== null) {
        estPintarValor("estKpiYtd", estFormatear(resumen.ytd, modo), resumen.ytd)
        estPonerTexto("estKpiYtdSub", String(anioActual))
    }
    if (resumen.mediaAnual !== null) {
        estPintarValor("estKpiMedia", estFormatear(resumen.mediaAnual, modo), resumen.mediaAnual)
        estPonerTexto(
            "estKpiMediaSub",
            `${resumen.aniosCerrados} año${resumen.aniosCerrados === 1 ? "" : "s"} cerrado${resumen.aniosCerrados === 1 ? "" : "s"}`
        )
    }
    if (resumen.aniosCerrados) {
        const pct = (resumen.aniosAlza / resumen.aniosCerrados) * 100
        estPintarValor("estKpiAlza", `${resumen.aniosAlza} de ${resumen.aniosCerrados}`, null)
        estPonerTexto("estKpiAlzaSub", `${pct.toLocaleString(_nl(), { maximumFractionDigits: 0 })} % de los años`)
    }
    const columnas = estResumenColumnas(tabla, anioActual)
    ;[
        ["estKpiMejor", resumen.mejorMes],
        ["estKpiPeor", resumen.peorMes]
    ].forEach(([id, mes]) => {
        if (!mes) return
        estPintarValor(id, DET_MK_MESES_TABLA[mes.mes], mes.media)
        const { subidas, total } = columnas[mes.mes]
        estPonerTexto(`${id}Sub`, `${estFormatear(mes.media, modo)} de media · ${subidas} de ${total} al alza`)
    })
}

// El color dice el signo; sin valor (texto como «3 de 5») va sin color.
function estPintarValor(id, texto, valor) {
    const elemento = document.getElementById(id)
    if (!elemento) return
    elemento.textContent = texto
    elemento.classList.toggle("mPositive", valor !== null && valor > 0)
    elemento.classList.toggle("mNegative", valor !== null && valor < 0)
}

function estDestruirChart() {
    _estChart?.destroy()
    _estChart = null
}

function estMensajeGrafico(texto) {
    estDestruirChart()
    document.getElementById("estLienzo")?.classList.add("hidden")
    document.getElementById("estAnios")?.replaceChildren()
    estPonerTexto("estAniosResumen", "Años")
    const vacio = document.getElementById("estGraficoVacio")
    if (!vacio) return
    vacio.textContent = texto
    vacio.classList.toggle("hidden", !texto)
}

/**
 * Configuración del gráfico de años: la de los estacionales de la ficha, con el
 * eje y el tooltip en euros cuando toca.
 *
 * @param {object[]} series Años que se ven (estSeriesAnuales).
 * @param {string[]} colores Color de cada año.
 * @param {{texto: string, rejilla: string}} estilo Colores del tema.
 * @returns {object} Configuración para `new Chart`.
 */
function estConfigGrafico(series, colores, estilo) {
    const esPct = _estEstado.modo === EST_MODO_PCT
    const config = assetGraficoConfigEstacional(
        series,
        colores,
        estilo,
        null,
        esPct && _estEstado.escala === "log" ? "log" : "lineal"
    )
    if (esPct) return config
    config.options.scales.y.ticks.callback = (valor) => estFormatearEjeEuros(valor)
    config.options.plugins.tooltip.callbacks.label = (contexto) =>
        `${contexto.dataset.label}: ${estFormatear(contexto.raw.pct, EST_MODO_EUROS)}`
    return config
}

/**
 * Gráfico de años superpuestos con sus botones de año.
 */
function estPintarGrafico() {
    if (!_estUltimo) return
    if (typeof Chart === "undefined" || typeof assetGraficoConfigEstacional !== "function") {
        estMensajeGrafico("El gráfico no está disponible.")
        return
    }
    const todas = _estUltimo.series
    if (!todas.length) {
        estMensajeGrafico("Sin días con dinero invertido en lo elegido.")
        return
    }

    const disponibles = todas.map((serie) => serie.anio)
    const seleccionados = estAniosElegidos(disponibles)
    estPonerTexto(
        "estAniosResumen",
        seleccionados.length === disponibles.length
            ? `Años: todos (${disponibles.length})`
            : `Años: ${seleccionados.length} de ${disponibles.length}`
    )
    const pagina = document.querySelector(".estacionalesPage") || document.body
    const estilos = getComputedStyle(pagina)
    const color = (variable) => estilos.getPropertyValue(variable).trim()
    // Como en la ficha: el color va por la distancia al último año con datos,
    // así cada año conserva el suyo al marcar o desmarcar otros.
    const ultimoDisponible = disponibles[disponibles.length - 1]
    const colorDe = (anio) => assetGraficoColorAnio(ultimoDisponible - anio, color("--accent"))
    const ultimoDe = new Map(todas.map((serie) => [serie.anio, serie.ultimo]))
    const botones = detMkEstBotonesAnios(todas, seleccionados, colorDe).map((boton) => ({
        ...boton,
        valor: estFormatear(ultimoDe.get(boton.anio), _estUltimo.modo)
    }))
    estPintarBotonesAnios(botones)

    const series = todas.filter((serie) => seleccionados.includes(serie.anio))
    estDestruirChart()
    const vacio = document.getElementById("estGraficoVacio")
    if (!series.length) {
        document.getElementById("estLienzo")?.classList.add("hidden")
        if (vacio) {
            vacio.textContent = "Elige al menos un año."
            vacio.classList.remove("hidden")
        }
        return
    }
    vacio?.classList.add("hidden")
    document.getElementById("estLienzo")?.classList.remove("hidden")
    _estChart = new Chart(
        document.getElementById("estCanvas"),
        estConfigGrafico(
            series,
            series.map((serie) => colorDe(serie.anio)),
            { texto: color("--text-muted"), rejilla: color("--border-soft") }
        )
    )
}

// Mismo botón que el popup de la ficha: punto de color, año y resultado del año.
function estPintarBotonesAnios(botones) {
    const contenedor = document.getElementById("estAnios")
    if (!contenedor) return
    contenedor.replaceChildren(
        ...botones.map(({ anio, activo, color, etiqueta, valor: texto, positivo }) => {
            const boton = document.createElement("button")
            boton.type = "button"
            boton.className = `mToggleBtn${activo ? " active" : ""}`
            boton.dataset.estAnio = String(anio)
            boton.setAttribute("aria-pressed", String(activo))
            const punto = document.createElement("span")
            punto.className = "assetGraficoPunto"
            punto.style.background = color
            const valor = document.createElement("span")
            valor.className = positivo ? "detMkTablaSube" : "detMkTablaBaja"
            valor.textContent = texto
            boton.append(punto, ` ${etiqueta} `, valor)
            return boton
        })
    )
}

/**
 * Años que se ven en el gráfico. Por defecto todos: desde el de tu primera
 * compra hay pocos y cada uno es un año tuyo.
 *
 * @param {number[]} disponibles Años con datos, de menor a mayor.
 * @returns {number[]} Años que se ven, de menor a mayor.
 */
function estAniosElegidos(disponibles) {
    const guardado = getChartPref(EST_PREF_ANIOS, null)
    if (typeof guardado !== "string" || guardado === EST_SELECCION_TODOS) return disponibles
    return assetGraficoAniosSeleccionados(disponibles, guardado)
}

/**
 * Guarda los años elegidos y repinta el gráfico.
 *
 * @param {number[]} anios Años elegidos.
 * @param {number[]} disponibles Años con datos.
 */
function estGuardarAnios(anios, disponibles) {
    // Cadena vacía y no null: «ninguno» es una elección, no la ausencia de ella.
    const todos = disponibles.every((anio) => anios.includes(anio))
    setChartPref(EST_PREF_ANIOS, todos ? EST_SELECCION_TODOS : anios.join(","))
    estPintarGrafico()
}

/**
 * Marca o desmarca un año del gráfico y guarda la elección.
 *
 * @param {number} anio Año pulsado.
 */
function estAlternarAnio(anio) {
    if (!_estUltimo) return
    const disponibles = _estUltimo.series.map((serie) => serie.anio)
    if (!disponibles.includes(anio)) return
    const actuales = estAniosElegidos(disponibles)
    const siguientes = actuales.includes(anio)
        ? actuales.filter((elegido) => elegido !== anio)
        : [...actuales, anio].sort((a, b) => a - b)
    estGuardarAnios(siguientes, disponibles)
}

/**
 * Abre o cierra cada bloque como se dejó la última vez.
 */
function estAplicarPlegados() {
    const plegados = String(getChartPref(EST_PREF_PLEGADOS, "") || "").split(",")
    document.querySelectorAll(".estacionalesPage [data-est-bloque]").forEach((bloque) => {
        bloque.open = !plegados.includes(bloque.dataset.estBloque)
    })
}

function estGuardarPlegados() {
    const plegados = [...document.querySelectorAll(".estacionalesPage [data-est-bloque]")]
        .filter((bloque) => !bloque.open)
        .map((bloque) => bloque.dataset.estBloque)
    setChartPref(EST_PREF_PLEGADOS, plegados.join(","))
}

// Celda con color por signo; lo que con dos decimales es cero va sin color, como en la ficha.
function estCeldaTabla(valor, modo, clase = "") {
    if (valor === null || valor === undefined) return `<td class="detMkTablaCelda${clase}">—</td>`
    const tono = Math.abs(valor) < 0.005 ? "" : valor > 0 ? " detMkTablaPos" : " detMkTablaNeg"
    return `<td class="detMkTablaCelda${tono}${clase}">${estFormatear(valor, modo)}</td>`
}

/**
 * Tabla de resultado mensual por años, con media y subidas por columna.
 *
 * @param {object} tabla Salida de estTablaMensual.
 * @param {"eur"|"pct"} modo Unidad.
 * @returns {string} HTML de la tabla o un mensaje. Solo lleva cifras y textos fijos.
 */
function estHtmlTabla(tabla, modo) {
    if (!tabla?.anyos?.length) return `<p class="detMkEmpty">Sin días con dinero invertido en lo elegido.</p>`
    const cabecera = [...DET_MK_MESES_TABLA, "Año"]
        .map((texto, i) => `<th scope="col"${i === 12 ? ' class="detMkTablaAnyo"' : ""}>${texto}</th>`)
        .join("")
    const filas = tabla.anyos
        .map(
            ({ anyo, meses, total, parcial }) =>
                `<tr><th scope="row">${anyo}${parcial ? " *" : ""}</th>${meses.map((v) => estCeldaTabla(v, modo)).join("")}${estCeldaTabla(total, modo, " detMkTablaAnyo")}</tr>`
        )
        .join("")
    // Mismo criterio que la cabecera: la columna del año cuenta solo años cerrados.
    const columnas = estResumenColumnas(tabla, new Date().getFullYear())
    const media = columnas
        .map(({ media: valor }, i) => estCeldaTabla(valor, modo, i === 12 ? " detMkTablaAnyo" : ""))
        .join("")
    const subidas = columnas
        .map(
            ({ subidas: alza, caidas }) =>
                `<td><span class="detMkTablaSube" title="Subidas">▲${alza}</span> <span class="detMkTablaBaja" title="Caídas">▼${caidas}</span></td>`
        )
        .join("")
    return `
        <div class="detMkTablaScroll">
            <table class="detMkTabla estTablaMensual">
                <thead><tr><th scope="col">Fecha</th>${cabecera}</tr></thead>
                <tbody>${filas}</tbody>
                <tfoot>
                    <tr class="estFilaMedia"><th scope="row">Media</th>${media}</tr>
                    <tr><th scope="row">Subidas y caídas</th>${subidas}</tr>
                </tfoot>
            </table>
        </div>`
}

/**
 * Filas de la comparativa: lo elegido y después cada activo, sin separar por
 * tipo y en el orden de la Vista general.
 *
 * @param {object[]} elegidos Activos elegidos, en el orden de _estActivos.
 * @param {object} totalesSeleccion Salida de estTotales de todo lo elegido.
 * @returns {{etiqueta: string, nivel: number, vendido: boolean, valorActual: number, totales: object}[]}
 */
function estFilasComparativa(elegidos, totalesSeleccion) {
    const modo = _estEstado.modo
    const filas = [
        {
            etiqueta: estEtiquetaSeleccion(),
            nivel: 0,
            vendido: false,
            valorActual: elegidos.reduce((total, activo) => total + activo.valorActual, 0),
            totales: totalesSeleccion
        }
    ]
    // Con uno solo su fila repetiría la de lo elegido.
    if (elegidos.length < 2) return filas
    elegidos.forEach((activo) => {
        filas.push({
            etiqueta: activo.nombre,
            nivel: 1,
            vendido: activo.valorActual <= 0,
            valorActual: activo.valorActual,
            totales: estTotales(estDiarioDinero([activo.posicion]), modo)
        })
    })
    return filas
}

/**
 * Tabla comparativa: una fila por lo elegido y una por activo, una columna por
 * año y el total. Se monta con el DOM: lleva nombres de activos.
 *
 * @param {object[]} elegidos Activos elegidos.
 * @param {object} totalesSeleccion Salida de estTotales de todo lo elegido.
 */
function estPintarComparativa(elegidos, totalesSeleccion) {
    const contenedor = document.getElementById("estComparativa")
    if (!contenedor) return
    const modo = _estEstado.modo
    const filas = estFilasComparativa(elegidos, totalesSeleccion)
    const anios = [...new Set(filas.flatMap((fila) => [...fila.totales.porAnio.keys()]))].sort((a, b) => b - a)

    const celda = (etiqueta, texto, clase = "") => {
        const elemento = document.createElement(etiqueta)
        elemento.textContent = texto
        if (clase) elemento.className = clase
        return elemento
    }
    const celdaValor = (valor) => {
        if (valor === null || valor === undefined) return celda("td", "—", "detMkTablaCelda")
        const tono = Math.abs(valor) < 0.005 ? "" : valor > 0 ? " detMkTablaPos" : " detMkTablaNeg"
        return celda("td", estFormatear(valor, modo), `detMkTablaCelda${tono}`)
    }

    const cabecera = document.createElement("tr")
    cabecera.append(
        celda("th", "Activo"),
        celda("th", "Valor hoy"),
        ...anios.map((anio) => celda("th", String(anio))),
        celda("th", "Total", "detMkTablaAnyo")
    )
    cabecera.querySelectorAll("th").forEach((th) => th.setAttribute("scope", "col"))

    const cuerpo = filas.map((fila) => {
        const tr = document.createElement("tr")
        tr.className = `estComparativaNivel${fila.nivel}`
        const nombre = celda("th", fila.etiqueta)
        nombre.setAttribute("scope", "row")
        if (fila.vendido) nombre.appendChild(celda("span", "vendido", "estActivosVendido"))
        const total = celdaValor(fila.totales.total)
        total.classList.add("detMkTablaAnyo")
        tr.append(
            nombre,
            celda("td", formatEuro(fila.valorActual), "detMkTablaCelda"),
            ...anios.map((anio) => celdaValor(fila.totales.porAnio.get(anio) ?? null)),
            total
        )
        return tr
    })

    const tabla = document.createElement("table")
    tabla.className = "detMkTabla estComparativa"
    const thead = document.createElement("thead")
    thead.appendChild(cabecera)
    const tbody = document.createElement("tbody")
    tbody.append(...cuerpo)
    tabla.append(thead, tbody)
    contenedor.replaceChildren(tabla)
}

function estPintarNota() {
    const textos = [
        "Es el resultado de tu dinero, con lo que tenías de verdad cada día: cada día cuenta lo que tenías el día anterior por lo que se movió el precio, más lo que ganaste o perdiste al comprar o vender por encima o por debajo del cierre. El dinero que metes o sacas no cuenta como ganancia. Los activos vendidos cuentan en los años en que los tuviste.",
        _estEstado.modo === EST_MODO_PCT
            ? "En %, la rentabilidad de cada día se encadena sobre lo que tenías invertido, así que no pesa cuánto metiste o sacaste."
            : "En euros, cada año y cada mes suman lo que ganó o perdió lo que tenías invertido.",
        "Cada línea del gráfico es un año natural desde el 1 de enero; la fila «Media» de la tabla es la media de los años con ese mes.",
        "Precios en euros de las velas diarias de TradingView (o del histórico propio si el activo no tiene ticker), con el cambio guardado de cada día o, si no lo hay, el de hoy. No incluye comisiones ni dividendos, y lo recibido sin comprar (staking, transferencias) entra como posición, no como ganancia."
    ]
    if (_estUltimo?.series.some((serie) => serie.parcial)) {
        textos.push("* Año en que empezaste a invertir después de la primera semana de enero.")
    }
    if (_estFallidos) {
        textos.push(
            `${_estFallidos} activo${_estFallidos === 1 ? "" : "s"} no se pudo cargar y no entra${_estFallidos === 1 ? "" : "n"} en el cálculo.`
        )
    }
    estPonerTexto("estNota", textos.join(" "))
}

// ── Eventos ─────────────────────────────────────────────────────────────────

/**
 * Engancha los controles. El fragmento se carga de nuevo en cada visita, así que
 * se marca cada elemento para no enganchar dos veces si se repinta sin recargar.
 */
function estEnlazarControles() {
    const enlazar = (id, evento, manejador) => {
        const elemento = document.getElementById(id)
        if (!elemento || elemento.dataset.bound) return
        elemento.dataset.bound = "true"
        elemento.addEventListener(evento, manejador)
    }
    enlazar("estTipos", "click", (event) => {
        const tipo = event.target.closest("[data-est-tipo]")?.dataset.estTipo
        if (tipo === undefined) return
        estElegir(tipo === EST_TIPO_TODOS ? estIdsTodos() : estAlternarTipo(_estActivos, _estEstado.elegidos, tipo))
    })
    enlazar("estActivosBoton", "click", () => {
        estAbrirPanelActivos(document.getElementById("estActivosPanel")?.classList.contains("hidden"))
    })
    enlazar("estActivosPanel", "click", (event) => {
        const todos = event.target.closest("[data-est-todos]")?.dataset.estTodos
        if (todos !== undefined) estElegir(todos === "1" ? estIdsTodos() : [])
    })
    enlazar("estActivosLista", "change", (event) => {
        const entrada = event.target
        const siguiente = new Set(_estEstado.elegidos)
        const ids =
            entrada.dataset.estGrupo !== undefined
                ? _estActivos.filter((a) => a.tipo === entrada.dataset.estGrupo).map((a) => a.id)
                : [entrada.dataset.estActivo]
        ids.forEach((id) => (entrada.checked ? siguiente.add(id) : siguiente.delete(id)))
        estElegir(siguiente)
    })
    // Se cierra al pulsar fuera o con Escape, como los menús de la aplicación. El
    // documento no se recarga entre visitas: su oyente se pone una sola vez.
    if (!_estOyenteFuera) {
        _estOyenteFuera = true
        document.addEventListener("click", (event) => {
            if (!event.target.closest?.("#estActivosMenu")) estAbrirPanelActivos(false)
        })
    }
    enlazar("estActivosMenu", "keydown", (event) => {
        if (event.key !== "Escape") return
        estAbrirPanelActivos(false)
        document.getElementById("estActivosBoton")?.focus()
    })
    const alternador = (atributo, clave, preferencia) => (event) => {
        const valor = event.target.closest(`[data-${atributo}]`)?.getAttribute(`data-${atributo}`)
        if (!valor || valor === _estEstado[clave]) return
        _estEstado[clave] = valor
        setChartPref(preferencia, valor)
        estPintarTodo()
    }
    enlazar("estModo", "click", alternador("est-modo", "modo", EST_PREF_MODO))
    enlazar("estEscala", "click", alternador("est-escala", "escala", EST_PREF_ESCALA))
    enlazar("estAnios", "click", (event) => {
        const boton = event.target.closest("[data-est-anio]")
        if (boton) estAlternarAnio(Number(boton.dataset.estAnio))
    })
    // `toggle` no sube por el DOM: cada bloque lleva el suyo.
    document.querySelectorAll(".estacionalesPage [data-est-bloque]").forEach((bloque) => {
        if (bloque.dataset.bound) return
        bloque.dataset.bound = "true"
        bloque.addEventListener("toggle", () => {
            estGuardarPlegados()
            // Chart.js mide el lienzo al pintarse: cerrado medía cero.
            if (bloque.open && bloque.dataset.estBloque === "grafico") _estChart?.resize()
        })
    })
}
