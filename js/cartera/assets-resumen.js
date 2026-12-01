// Vista general: desglose por divisa, métricas superiores, lotes y tabla resumen.
//
// Separado de js/cartera/assets.js, que pasaba de 6.000 líneas. Es código
// de nivel superior que comparte el ámbito global con el resto de trozos
// (index.html los carga seguidos y en este orden); no ha cambiado.

let _divisaBatchCache = null

async function fetchDivisaBatch({ forzar = false } = {}) {
    if (_divisaBatchCache && !forzar) {
        return _divisaBatchCache
    }
    try {
        const res = await fetch("/api/activos/rendimiento-batch")
        _divisaBatchCache = res.ok ? await res.json() : {}
    } catch {
        // Un fallo aquí no puede impedir que se vea la ficha: el desglose es
        // información adicional, no el dato principal de la pantalla.
        _divisaBatchCache = {}
    }
    return _divisaBatchCache
}

// La respuesta cambia al guardar un activo o una venta: quien sepa que la base
// ha cambiado la descarta para que la siguiente lectura sea fresca.
function invalidarRendimientoBatch() {
    _divisaBatchCache = null
}

/**
 * Texto del aviso de salidas que pedían más participaciones de las que había.
 *
 * La posición ya descuenta solo lo disponible (como en el servidor); el aviso
 * explica por qué la cantidad puede no ser la esperada. Ventas marca esas
 * mismas ventas con incidencia.
 *
 * @param {Array<{fecha: string, cantidad: number, faltan: number, comision: boolean}>} salidas
 *     `salidasSinExistencias` de /api/activos/rendimiento-batch.
 * @returns {string} Texto para el `title` del aviso; vacío si no hay ninguna.
 */
function textoAvisoExistencias(salidas) {
    if (!Array.isArray(salidas) || !salidas.length) return ""
    const primera = salidas[0]
    const [anio, mes, dia] = String(primera.fecha || "").split("-")
    const cuando = dia ? `el ${dia}-${mes}-${anio}` : "con fecha ilegible"
    const faltan = Number(primera.faltan || 0).toLocaleString("es-ES", { maximumFractionDigits: 10 })
    const cuantas = salidas.length === 1 ? "Una venta o salida pide" : `${salidas.length} ventas o salidas piden`
    return (
        `${cuantas} más participaciones de las que había (la primera ${cuando}: faltan ${faltan}). ` +
        "La cantidad solo descuenta lo disponible. Revisa las compras o la cantidad vendida."
    )
}

async function renderAssetAvisoExistencias(assetId) {
    const marca = document.getElementById("assetStatAvisoExistencias")
    if (!marca) return
    const texto = textoAvisoExistencias((await fetchDivisaBatch())[assetId]?.salidasSinExistencias)
    marca.classList.toggle("hidden", !texto)
    marca.title = texto
}

async function renderAssetDivisaBreakdown(assetId) {
    const contenedor = document.getElementById("assetStatDivisa")
    if (!contenedor) return

    const datos = (await fetchDivisaBatch())[assetId]?.divisa
    // Un activo en euros no tiene efecto divisa que separar: la línea sobra.
    if (!datos || datos.moneda === "EUR") {
        contenedor.classList.add("hidden")
        contenedor.innerHTML = ""
        return
    }

    const activo = Number(datos.efectoActivo)
    const divisa = Number(datos.efectoDivisa)
    const signo = (v) => (v >= 0 ? "+" : "")
    const clase = (v) => (v > 0 ? "assetStatPositive" : v < 0 ? "assetStatNegative" : "")

    // El aviso importa: sin el tipo de cambio del día de cada compra, el
    // reparto entre los dos efectos es una aproximación y presentarlo como
    // exacto sería peor que no darlo.
    const aviso = datos.completo
        ? ""
        : `<span class="assetStatDivisaAviso" title="Faltan tipos de cambio históricos de algunas compras. Complétalos desde Ajustes → Tipos de cambio.">aprox.</span>`

    contenedor.classList.remove("hidden")
    contenedor.innerHTML = `
        <span class="assetStatDivisaItem">
            <span class="assetStatDivisaLabel">Activo</span>
            <span class="${clase(activo)}">${signo(activo)}${formatMoney(activo, "EUR")}</span>
        </span>
        <span class="assetStatDivisaItem">
            <span class="assetStatDivisaLabel">Divisa (${escapeHtml(datos.moneda)})</span>
            <span class="${clase(divisa)}">${signo(divisa)}${formatMoney(divisa, "EUR")}</span>
        </span>
        ${aviso}
    `
}

function calculateYieldPercent(invertidoNeto, rendimiento) {
    if (!invertidoNeto) {
        return 0
    }

    return (rendimiento / invertidoNeto) * 100
}

function createEmptyTopMetrics() {
    return {
        totalCuenta: 0,
        invertido: 0,
        rendimiento: 0,
        tipos: {
            cripto: { netoActual: 0, invertido: 0, rendimiento: 0 },
            acciones: { netoActual: 0, invertido: 0, rendimiento: 0 },
            etfs: { netoActual: 0, invertido: 0, rendimiento: 0 },
            comoditis: { netoActual: 0, invertido: 0, rendimiento: 0 }
        }
    }
}

function updateTopMetricElement(elementId, value, colorize = false) {
    const element = document.getElementById(elementId)
    if (!element) return
    element.textContent = value
    if (colorize) {
        const isNegative = value.trim().startsWith("-")
        const num = parseFloat(value.replace(/[^0-9.,-]/g, "").replace(",", "."))
        const isZero = isNaN(num) || num === 0
        element.classList.toggle("metricPositive", !isNegative && !isZero)
        element.classList.toggle("metricNegative", isNegative)
    } else {
        element.classList.remove("metricPositive", "metricNegative")
    }
}

// Rendimiento en euros que se ve al pasar el ratón por encima de cada % de la barra superior.
function setTopRendTooltip(suffix, rendimientoEur) {
    const box = document.getElementById(`topPorcentaje${suffix}`)?.closest(".metricBox")
    if (!box) return
    box.dataset.rendEur = (rendimientoEur >= 0 ? "+" : "") + formatEuro(rendimientoEur)
}

function applyTopPortfolioMetrics(metrics) {
    updateTopMetricElement("topTotalCuenta", formatEuro(metrics.totalCuenta))
    updateTopMetricElement(
        "topPorcentajeCuenta",
        formatPercent(calculateYieldPercent(metrics.invertido, metrics.rendimiento)),
        true
    )
    updateTopMetricElement("topInvertido", formatEuro(metrics.invertido))
    updateTopMetricElement("topRendimientoEuros", formatEuro(metrics.rendimiento))
    const numActivosEl = document.getElementById("topNumActivos")
    if (numActivosEl && metrics.numActivos !== undefined) numActivosEl.textContent = metrics.numActivos

    updateTopMetricElement(
        "topPorcentajeCripto",
        formatPercent(calculateYieldPercent(metrics.tipos.cripto.invertido, metrics.tipos.cripto.rendimiento)),
        true
    )
    updateTopMetricElement("topEurosCripto", formatEuro(metrics.tipos.cripto.netoActual))
    setTopRendTooltip("Cripto", metrics.tipos.cripto.rendimiento)
    updateTopMetricElement(
        "topPorcentajeAcciones",
        formatPercent(calculateYieldPercent(metrics.tipos.acciones.invertido, metrics.tipos.acciones.rendimiento)),
        true
    )
    updateTopMetricElement("topEurosAcciones", formatEuro(metrics.tipos.acciones.netoActual))
    setTopRendTooltip("Acciones", metrics.tipos.acciones.rendimiento)
    updateTopMetricElement(
        "topPorcentajeEtf",
        formatPercent(calculateYieldPercent(metrics.tipos.etfs.invertido, metrics.tipos.etfs.rendimiento)),
        true
    )
    updateTopMetricElement("topEurosEtf", formatEuro(metrics.tipos.etfs.netoActual))
    setTopRendTooltip("Etf", metrics.tipos.etfs.rendimiento)
    updateTopMetricElement(
        "topPorcentajeComoditis",
        formatPercent(calculateYieldPercent(metrics.tipos.comoditis.invertido, metrics.tipos.comoditis.rendimiento)),
        true
    )
    updateTopMetricElement("topEurosComoditis", formatEuro(metrics.tipos.comoditis.netoActual))
    setTopRendTooltip("Comoditis", metrics.tipos.comoditis.rendimiento)
    if (typeof applyTopMetricsVisibility === "function") applyTopMetricsVisibility()
}

async function refreshTopPortfolioMetrics(assets = null) {
    const baseAssets = Array.isArray(assets) ? assets : await loadAssetsList()

    if (!baseAssets.length) {
        applyTopPortfolioMetrics(createEmptyTopMetrics())
        return
    }

    const metrics = createEmptyTopMetrics()
    const fullAssets = await Promise.all(baseAssets.map((asset) => loadAssetData(asset.id)))
    const metricResults = await Promise.allSettled(
        fullAssets.map(async (asset) => {
            const summary = await buildOverviewRow(asset)
            const euroMetrics = await buildSummaryMetricsInEuros(summary)

            return { summary, euroMetrics, assetId: asset.id }
        })
    )
    metricResults
        .filter((r) => r.status === "rejected")
        .forEach((r) => console.error("Error calculando métricas de activo:", r.reason))
    const metricSummaries = metricResults.filter((r) => r.status === "fulfilled").map((r) => r.value)

    metricSummaries.forEach(({ summary, euroMetrics }) => {
        metrics.totalCuenta += euroMetrics.netoActualEur
        metrics.invertido += euroMetrics.invertidoBrutoEur
        metrics.rendimiento += euroMetrics.rendimientoEur

        if (metrics.tipos[summary.assetType]) {
            metrics.tipos[summary.assetType].netoActual += euroMetrics.netoActualEur
            metrics.tipos[summary.assetType].invertido += euroMetrics.invertidoBrutoEur
            metrics.tipos[summary.assetType].rendimiento += euroMetrics.rendimientoEur
        }
    })

    metrics.numActivos = baseAssets.length
    window._lastPortfolioMetrics = { totalCuenta: metrics.totalCuenta, invertido: metrics.invertido }
    window._assetsSnapshotData = metricSummaries
        .filter((r) => r.euroMetrics.netoActualEur > 0)
        .map((r) => ({
            id: r.assetId,
            netoEur: r.euroMetrics.netoActualEur,
            costEur: r.euroMetrics.invertidoBrutoEur || 0
        }))
    applyTopPortfolioMetrics(metrics)
}

let _ovShowHidden = false

async function initVistaGeneralLogic() {
    const filtersContainer = document.getElementById("overviewFilters")
    const refreshOverviewMarketButton = document.getElementById("refreshOverviewMarketBtn")
    const showHiddenBtn = document.getElementById("overviewShowHiddenBtn")
    const exportOverviewBtn = document.getElementById("downloadOverviewCsvBtn")
    const informeBtn = document.getElementById("overviewInformeBtn")
    const menuTrigger = document.querySelector("#overviewActionsMenu .pageActionsMenuTrigger")
    const menuDropdown = document.getElementById("overviewActionsDropdown")

    if (menuTrigger && menuDropdown && !menuTrigger.dataset.bound) {
        menuTrigger.dataset.bound = "true"
        menuTrigger.addEventListener("click", (e) => {
            e.stopPropagation()
            menuDropdown.classList.toggle("open")
        })
        // El listener es del documento, que sobrevive a la página: se retira solo
        // en cuanto el menú ya no está en pantalla.
        const cerrarMenu = () => {
            if (!menuDropdown.isConnected) {
                document.removeEventListener("click", cerrarMenu)
                return
            }
            menuDropdown.classList.remove("open")
        }
        document.addEventListener("click", cerrarMenu)
        menuDropdown.addEventListener("click", () => menuDropdown.classList.remove("open"))
    }

    if (showHiddenBtn && !showHiddenBtn.dataset.bound) {
        showHiddenBtn.dataset.bound = "true"
        const syncShowHiddenLabel = () => {
            showHiddenBtn.textContent = _ovShowHidden ? "Esconder ocultos" : "Mostrar ocultos"
        }
        syncShowHiddenLabel()
        showHiddenBtn.addEventListener("click", () => {
            _ovShowHidden = !_ovShowHidden
            syncShowHiddenLabel()
            renderVistaGeneralTable()
        })
    }

    if (informeBtn && !informeBtn.dataset.bound) {
        informeBtn.dataset.bound = "true"
        informeBtn.addEventListener("click", () => descargarInformePortfolio(informeBtn))
    }

    const scroller = document.getElementById("overviewExtremes")
    if (scroller && !scroller.dataset.bound) {
        scroller.dataset.bound = "true"
        let startX = 0
        let startScroll = 0
        let pressed = false
        let moved = false
        // Los de window solo existen mientras dura el arrastre: esta función corre
        // en cada visita y dejarlos puestos acumulaba dos por cada una.
        const alMover = (e) => {
            if (!pressed) return
            const dx = e.clientX - startX
            if (!moved && Math.abs(dx) < 5) return
            moved = true
            scroller.classList.add("dragging")
            scroller.scrollLeft = startScroll - dx
        }
        const alSoltar = () => {
            pressed = false
            scroller.classList.remove("dragging")
            window.removeEventListener("pointermove", alMover)
            window.removeEventListener("pointerup", alSoltar)
        }
        scroller.addEventListener("pointerdown", (e) => {
            if (e.button !== 0 || e.target.closest("input[type='text']")) return
            // Agarrar la barra de desplazamiento ya la mueve el navegador; si además
            // arrastráramos el contenido los dos gestos se pelearían.
            if (e.clientY > scroller.getBoundingClientRect().top + scroller.clientHeight) return
            pressed = true
            moved = false
            startX = e.clientX
            startScroll = scroller.scrollLeft
            window.addEventListener("pointermove", alMover)
            window.addEventListener("pointerup", alSoltar)
        })
        // Tras arrastrar, el soltar no debe contar como clic en un filtro.
        scroller.addEventListener(
            "click",
            (e) => {
                if (!moved) return
                moved = false
                e.preventDefault()
                e.stopPropagation()
            },
            true
        )
    }

    _ovSearch = ""
    const searchBox = document.getElementById("overviewSearch")
    const searchBtn = document.getElementById("overviewSearchBtn")
    const searchInput = document.getElementById("overviewSearchInput")
    if (searchBox && searchBtn && searchInput && !searchBtn.dataset.bound) {
        searchBtn.dataset.bound = "true"
        searchBtn.addEventListener("click", () => {
            const abrir = searchInput.hidden
            searchInput.hidden = !abrir
            searchBox.classList.toggle("open", abrir)
            if (abrir) {
                searchInput.focus()
            } else {
                searchInput.value = ""
                _ovSearch = ""
                renderOverviewRows(_ovRows)
            }
        })
        searchInput.addEventListener("input", () => {
            _ovSearch = searchInput.value
            renderOverviewRows(_ovRows)
        })
        searchInput.addEventListener("keydown", (e) => {
            if (e.key === "Escape") searchBtn.click()
        })
    }

    if (filtersContainer && !filtersContainer.dataset.bound) {
        filtersContainer.dataset.bound = "true"
        filtersContainer.addEventListener("change", (e) => {
            const changed = e.target
            const todosInput = filtersContainer.querySelector('input[value="todos"]')
            const individualInputs = [
                ...filtersContainer.querySelectorAll('input[type="checkbox"]:not([value="todos"])')
            ]

            if (changed.value === "todos") {
                // Todos siempre activa todo (no se puede desmarcar directamente)
                changed.checked = true
                individualInputs.forEach((cb) => {
                    cb.checked = true
                })
            } else if (todosInput?.checked) {
                // Había Todos activo → selección exclusiva del pulsado
                todosInput.checked = false
                individualInputs.forEach((cb) => {
                    cb.checked = cb === changed
                })
                changed.checked = true
            } else {
                // Toggle individual normal; si todos marcados → activar Todos
                if (todosInput) {
                    todosInput.checked = individualInputs.every((cb) => cb.checked)
                }
            }
            renderVistaGeneralTable()
        })
    }

    if (refreshOverviewMarketButton && !refreshOverviewMarketButton.dataset.bound) {
        refreshOverviewMarketButton.dataset.bound = "true"
        refreshOverviewMarketButton.addEventListener("click", async () => {
            await refreshOverviewMarketData(refreshOverviewMarketButton)
        })
    }

    if (exportOverviewBtn && !exportOverviewBtn.dataset.bound) {
        exportOverviewBtn.dataset.bound = "true"
        exportOverviewBtn.addEventListener("click", downloadVistaGeneralCsv)
    }

    await renderVistaGeneralTable()
}

/**
 * Pide cotizaciones nuevas al servidor, activo por activo.
 *
 * `respetarPausa` solo lo activa el refresco automático: es el que tiene que
 * ahorrar cuota mientras los mercados están cerrados. Pulsar «Actualizar
 * cotizaciones» pide precios igualmente —quien pulsa quiere el dato ahora, no
 * una explicación de por qué no—, que es como se comportaba antes de que la
 * pausa existiera.
 */
async function refreshOverviewMarketData(buttonElement = null, { respetarPausa = false, maxEdadSegundos = null } = {}) {
    // El botón de la Vista general lleva icono y texto aparte: solo cambia el
    // texto, para que el icono siga ahí (y gire) mientras dura.
    const labelElement = buttonElement?.querySelector(".overviewRefreshTexto") || buttonElement
    const originalLabel = labelElement?.textContent || ""
    let actualizados = 0
    let fallidos = 0

    if (buttonElement) {
        buttonElement.disabled = true
        buttonElement.setAttribute("aria-busy", "true")
        labelElement.textContent = "Actualizando..."
    }

    try {
        const assets = await loadAssetsList()
        const assetsWithTicker = assets.filter((asset) =>
            String(asset.marketSymbol || asset.finnhubSymbol || "").trim()
        )
        const pendientes = respetarPausa
            ? assetsWithTicker.filter((asset) => !tipoEnPausa(asset.type))
            : assetsWithTicker

        // Varias a la vez en vez de una tras otra: en serie, 33 activos eran
        // ~7 s de espera al abrir la aplicación. Se piden las mismas
        // cotizaciones; solo se solapan. El tope queda por debajo de las 6
        // conexiones por servidor del navegador, para que el resto de la
        // interfaz no se quede esperando turno.
        const cotizacionesEnParalelo = 4
        const cola = [...pendientes]
        const trabajador = async () => {
            while (cola.length) {
                const asset = cola.shift()
                try {
                    // Solo el botón (acción explícita del usuario) fuerza un precio
                    // nuevo; la carga y el refresco automáticos admiten la caché.
                    await refreshAssetMarketDataOnServer(asset.id, { usarCache: !buttonElement, maxEdadSegundos })
                    _falloApiPorActivo.delete(asset.id)
                    actualizados++
                } catch (error) {
                    fallidos++
                    // Se guarda para que el sidebar pueda marcarlo con ⚠ y decir de
                    // qué se queja el proveedor. Antes solo iba a la consola, donde
                    // no lo veía nadie sin abrir las herramientas del navegador.
                    _falloApiPorActivo.set(asset.id, _mensajeDeFalloApi(error))
                    console.error(`No se pudo actualizar ${asset.name || asset.symbol || asset.id}:`, error)
                }
            }
        }
        await Promise.all(Array.from({ length: Math.min(cotizacionesEnParalelo, cola.length) }, trabajador))

        await refreshAssetsSidebar(currentAssetId, false)
        await renderVistaGeneralTable()
        if (typeof segRefreshCustomPrices === "function") {
            try {
                await segRefreshCustomPrices()
            } catch {}
        }
        if (typeof refreshOperationsTickerPrices === "function") {
            try {
                await refreshOperationsTickerPrices()
            } catch {}
        }
        // Solo quien pulsa el botón espera respuesta; el refresco automático
        // no avisa de nada cada X minutos.
        if (buttonElement && typeof showToast === "function") {
            const aviso = resumenActualizacionCotizaciones({
                actualizados,
                fallidos,
                sinTicker: assets.length - assetsWithTicker.length
            })
            showToast(aviso.mensaje, { type: aviso.tipo })
        }
    } finally {
        if (buttonElement) {
            buttonElement.disabled = false
            buttonElement.removeAttribute("aria-busy")
            labelElement.textContent = originalLabel
        }
    }
}

/**
 * Texto y tipo del aviso que cierra «Actualizar cotizaciones».
 *
 * Los activos sin ticker no se piden (no hay a quién preguntar) y se cuentan
 * aparte para que no parezcan fallos. Un proveedor pausado en Ajustes > API
 * no se llega a consultar: el servidor lo salta y contesta con error, así que
 * ese activo cuenta como fallido y la barra lateral dice el motivo.
 *
 * @param {{actualizados: number, fallidos: number, sinTicker: number}} cuentas
 * @returns {{mensaje: string, tipo: "success" | "warning" | "error" | "info"}}
 */
function resumenActualizacionCotizaciones({ actualizados, fallidos, sinTicker }) {
    const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`
    const partes = []

    if (actualizados + fallidos === 0) {
        partes.push("Ningún activo tiene ticker de mercado: no hay cotizaciones que pedir.")
    } else {
        partes.push(`Cotizaciones actualizadas: ${actualizados} de ${actualizados + fallidos}.`)
        if (fallidos) {
            partes.push(
                `${plural(fallidos, "ha fallado", "han fallado")}; el motivo sale junto al activo en la barra lateral.`
            )
        }
    }
    if (sinTicker && actualizados + fallidos > 0) {
        partes.push(`${plural(sinTicker, "activo sin ticker no se pide", "activos sin ticker no se piden")}.`)
    }

    let tipo = "success"
    if (actualizados + fallidos === 0) tipo = "info"
    else if (fallidos && !actualizados) tipo = "error"
    else if (fallidos) tipo = "warning"

    return { mensaje: partes.join(" "), tipo }
}

// Valor del menú de la barra lateral para «Portfolio»; no choca con un id de lista (`l…`).
const SIDEBAR_VALOR_PORTFOLIO = "__portfolio"

/**
 * Pone al día el desplegable de la barra lateral: enseña «Portfolio» o el nombre
 * de la lista de Seguimiento elegida y, si esa lista ya no existe (se borró o es
 * de otro portfolio), la barra vuelve a Portfolio.
 *
 * @returns {boolean} Si la barra cambió de filtro y hay que repintar la lista.
 */
function sidebarActualizarListas() {
    const btn = document.getElementById("sidebarListaBtn")
    if (!btn) return false
    const listas = typeof segListasLeer === "function" ? segListasLeer() : []
    const actual = listas.find((l) => l.id === _sidebarLista)
    let cambio = false
    if (_sidebarFilter === "lista" && !actual) {
        _sidebarFilter = "portfolio"
        cambio = true
    }
    const nombre = _sidebarFilter === "lista" && actual ? actual.nombre : "Portfolio"
    btn.textContent = `${nombre} ▾`
    btn.title = _sidebarFilter === "lista" ? `Lista de Seguimiento: ${nombre}` : "Elegir qué activos se muestran"
    return cambio
}

function initSidebarFilterBar() {
    const bar = document.getElementById("sidebarFilterBar")
    if (!bar || bar.dataset.bound) return
    bar.dataset.bound = "true"
    const repintar = async () => {
        const assets = await loadAssetsList()
        await renderAssetsList(assets)
    }
    document.getElementById("sidebarListaBtn")?.addEventListener("click", (e) => {
        if (typeof pnMenu !== "function") return
        const listas = typeof segListasLeer === "function" ? segListasLeer() : []
        const items = [{ valor: SIDEBAR_VALOR_PORTFOLIO, texto: "Portfolio", activo: _sidebarFilter !== "lista" }]
        if (listas.length) {
            items.push(
                { cabecera: "Listas de seguimiento" },
                ...listas.map((l) => ({
                    valor: l.id,
                    texto: l.nombre,
                    activo: _sidebarFilter === "lista" && l.id === _sidebarLista
                }))
            )
        }
        pnMenu(
            e.currentTarget,
            items,
            async (valor) => {
                if (valor === SIDEBAR_VALOR_PORTFOLIO) {
                    _sidebarFilter = "portfolio"
                } else {
                    _sidebarLista = valor
                    _sidebarFilter = "lista"
                }
                sidebarActualizarListas()
                await repintar()
            },
            { igualarAncho: true }
        )
    })
    // Crear, renombrar o borrar listas, o cambiar sus activos, desde Seguimiento.
    window.addEventListener("seguimiento:listas", async () => {
        const volvioAPortfolio = sidebarActualizarListas()
        if (volvioAPortfolio || _sidebarFilter === "lista") await repintar()
    })
    sidebarActualizarListas()
    bar.style.display = window._viewAllPortfolios ? "none" : ""
}

function getSelectedOverviewTypes() {
    const todosInput = document.querySelector('#overviewFilters input[value="todos"]')
    if (todosInput?.checked) return ["cripto", "acciones", "etfs", "comoditis", "indices"]
    return [...document.querySelectorAll('#overviewFilters input[type="checkbox"]:checked')]
        .map((input) => input.value)
        .filter((v) => v !== "todos")
}

// Mismo criterio que el servidor (ver shared-utils.js): el punto es decimal.
// Antes quitaba todos los puntos y "0.5" participaciones se contaban como 5.
function parseParticipationNumber(value) {
    return parseLooseNumber(value) ?? 0
}

function getCryptoRowCommissionCrypto(row = {}) {
    return row.comisionesCripto ?? row.comisionesSatoshis ?? row.comisiones ?? ""
}

function getCryptoRowCommissionFiat(row = {}) {
    return row.comisionesFiat ?? ""
}

// Comisión en € de una operación spot (Cripto › Operaciones). Siempre va en
// euros, sea cual sea el par: así la etiqueta el formulario.
function getOperationRowFiatCommission(row = {}) {
    return Math.max(0, parseLooseNumber(row.comisionesFiat || "") || 0)
}

function deriveAssetBaseSymbolFromData(assetOrDataset = {}) {
    const marketSymbol = String(
        assetOrDataset.marketSymbol ||
            assetOrDataset.finnhubSymbol ||
            assetOrDataset.assetMarketSymbol ||
            assetOrDataset.assetFinnhubSymbol ||
            ""
    )
        .trim()
        .toUpperCase()
    const fallbackSymbol = String(
        assetOrDataset.symbol || assetOrDataset.assetSymbol || assetOrDataset.name || assetOrDataset.assetName || ""
    )
        .trim()
        .toUpperCase()

    if (marketSymbol.includes(":")) {
        const symbolPart = marketSymbol.split(":").pop() || ""
        const basePart = symbolPart.split("/")[0].split("-")[0].split("_")[0] || ""
        const stablecoinSuffixes = [
            "USDT",
            "USDC",
            "BUSD",
            "DAI",
            "FDUSD",
            "PYUSD",
            "TUSD",
            "USDE",
            "EURC",
            "USD",
            "EUR"
        ]

        for (const suffix of stablecoinSuffixes) {
            if (basePart.endsWith(suffix)) {
                return basePart.slice(0, -suffix.length) || fallbackSymbol
            }
        }

        return basePart || fallbackSymbol
    }

    if (marketSymbol.includes("/")) {
        return marketSymbol.split("/")[0] || fallbackSymbol
    }

    return fallbackSymbol
}

function getConvertedInOperationLabel(baseSymbol) {
    return `Convertidos a ${baseSymbol}`
}

function getConvertedOutOperationLabel(baseSymbol) {
    return `${baseSymbol} convertidos`
}

function isConvertedOutOperationType(operationType = "") {
    const normalized = String(operationType || "")
        .trim()
        .toLowerCase()
    return normalized.includes(" convertidos") || normalized === "convertidos"
}

function isConvertedInOperationType(operationType = "") {
    const normalized = String(operationType || "")
        .trim()
        .toLowerCase()
    return normalized.includes("convertidos a")
}

function createConversionRowId() {
    return `conversion-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

function normalizeAssetConversionTypeLabel(value, assetData = {}) {
    const baseSymbol = deriveAssetBaseSymbolFromData(assetData)
    const convertedInLabel = getConvertedInOperationLabel(baseSymbol)
    const convertedOutLabel = getConvertedOutOperationLabel(baseSymbol)
    const normalizedValue = String(value || "")
        .trim()
        .toLowerCase()

    if (normalizedValue === convertedOutLabel.toLowerCase() || isConvertedOutOperationType(normalizedValue)) {
        return convertedOutLabel
    }

    return convertedInLabel
}

function getPrimaryAssetRows(asset = {}) {
    return Array.isArray(asset.rows)
        ? asset.rows.filter((row) => {
              const operationType = String(row?.tipoOperacion || "").trim()
              return !isConvertedInOperationType(operationType) && !isConvertedOutOperationType(operationType)
          })
        : []
}

function getAssetConversionRows(asset = {}) {
    const explicitRows = Array.isArray(asset.conversionRows) ? asset.conversionRows : []
    const legacyRows = Array.isArray(asset.rows)
        ? asset.rows
              .filter((row) => {
                  const operationType = String(row?.tipoOperacion || "").trim()
                  return isConvertedInOperationType(operationType) || isConvertedOutOperationType(operationType)
              })
              .map((row, index) => ({
                  id: createConversionRowId(),
                  fecha: String(row.fechaOperacion || "").trim(),
                  par: String(row.par || "").trim(),
                  tipo: normalizeAssetConversionTypeLabel(row.tipoOperacion || "", asset),
                  cantidad: String(row.participaciones || "").trim(),
                  legacyOrder: index
              }))
        : []

    const mergedRows = [...explicitRows, ...legacyRows]
    const uniqueRows = []
    const seenKeys = new Set()

    mergedRows.forEach((row, index) => {
        const normalizedRow = {
            id: String(row.id || createConversionRowId()).trim() || createConversionRowId(),
            fecha: String(row.fecha || row.fechaOperacion || "").trim(),
            par: String(row.par || "").trim(),
            tipo: normalizeAssetConversionTypeLabel(row.tipo || row.tipoOperacion || "", asset),
            cantidad: String(row.cantidad || row.participaciones || "").trim(),
            // Hay que copiarla aquí: estas filas son también las que se vuelven a
            // guardar desde la ficha del activo, y lo que no esté se borraría.
            cantidadContraparte: String(row.cantidadContraparte || "").trim(),
            comision: String(row.comision || "").trim(),
            comisionMoneda: String(row.comisionMoneda || "").trim(),
            valorEur: String(row.valorEur || "").trim(),
            sortIndex: index
        }
        const dedupeKey = [normalizedRow.fecha, normalizedRow.par, normalizedRow.tipo, normalizedRow.cantidad].join("|")

        if (seenKeys.has(dedupeKey)) {
            return
        }

        seenKeys.add(dedupeKey)
        uniqueRows.push(normalizedRow)
    })

    uniqueRows.sort((left, right) => {
        const leftDate = parseAssetOperationDate(left.fecha)
        const rightDate = parseAssetOperationDate(right.fecha)

        if (leftDate === rightDate) {
            return (left.sortIndex || 0) - (right.sortIndex || 0)
        }

        return leftDate - rightDate
    })

    return uniqueRows.map(({ sortIndex, ...row }) => row)
}

function parseAssetOperationDate(value) {
    const text = String(value || "").trim()

    if (!text) {
        return Number.POSITIVE_INFINITY
    }

    if (/^\d{4}-\d{2}-\d{2}$/.test(text)) {
        return new Date(`${text}T00:00:00`).getTime()
    }

    const match = text.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/)

    if (!match) {
        return Number.POSITIVE_INFINITY
    }

    const [, day, month, year] = match
    return new Date(`${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}T00:00:00`).getTime()
}

function getRowGrossAmount(row) {
    const capitalInvertidoBruto = parseLooseNumber(row.capitalInvertidoBruto || "")
    return capitalInvertidoBruto || 0
}

function getRowTotalCostForLot(row) {
    const capitalInvertidoBruto = parseLooseNumber(row.capitalInvertidoBruto || "")
    if (capitalInvertidoBruto !== null && capitalInvertidoBruto > 0) {
        return capitalInvertidoBruto
    }
    const participaciones = parseParticipationNumber(row.participaciones)
    if (participaciones > 0) {
        const precioParticipacion = parseLooseNumber(row.precioParticipacion || "")
        if (precioParticipacion !== null && precioParticipacion > 0) {
            return precioParticipacion * participaciones
        }
    }
    return 0
}

async function convertCryptoRowMoneyToAssetCurrency(amount, row, assetCurrency) {
    const numericAmount = Number(amount) || 0
    const sourceCurrency = normalizeAssetRowCurrency(row?.currency, assetCurrency)
    return await convertAmountForDisplay(numericAmount, sourceCurrency, assetCurrency)
}

async function buildRemainingAssetLots(asset, targetCurrency = asset?.currency || "EUR") {
    const rows = [...getPrimaryAssetRows(asset)]
    const conversionRows = getAssetConversionRows(asset)
    const completedOperationsImpact = getCompletedOperationsCryptoImpact(asset)
    const transaccionesImpact = getTransaccionesCryptoImpact(asset)
    const ventasRows = getAssetVentasRows(asset)

    const lots = []
    const timelineEvents = []

    for (const row of rows) {
        timelineEvents.push({
            kind: "assetRow",
            date: parseAssetOperationDate(row.fechaOperacion || ""),
            row
        })
    }

    for (const operationRow of completedOperationsImpact.rows) {
        timelineEvents.push({
            kind: "operacion",
            date: parseAssetOperationDate(
                operationRow.fechaApertura || operationRow.fecha || operationRow.fechaCierre || ""
            ),
            row: operationRow
        })
    }

    for (const ventaRow of ventasRows) {
        timelineEvents.push({
            kind: "ventaExterna",
            date: parseAssetOperationDate(ventaRow.fecha || ""),
            row: ventaRow
        })
    }

    for (const transaccionRow of transaccionesImpact.rows) {
        timelineEvents.push({
            kind: "transaccion",
            date: parseAssetOperationDate(transaccionRow.fechaOperacion || ""),
            row: transaccionRow
        })
    }

    for (const conversionRow of conversionRows) {
        timelineEvents.push({
            kind: "conversion",
            date: parseAssetOperationDate(conversionRow.fecha || ""),
            row: conversionRow
        })
    }

    for (const canjeRow of getAssetCanjesRows(asset)) {
        timelineEvents.push({
            kind: "canje",
            date: parseAssetOperationDate(canjeRow.fecha || ""),
            row: canjeRow
        })
    }

    // Un canje se ejecuta al cierre del día: va detrás de lo demás de su fecha,
    // igual que en el servidor (stores/rendimiento_activo.py).
    // Dentro del día, las entradas antes que las salidas, como el FIFO fiscal:
    // una venta apuntada antes que la compra del mismo día dejaba otra
    // posición que la de Ventas (tests-js/lotes-mismo-dia.json). `sort` es
    // estable, así que el resto conserva el orden de sus fuentes.
    timelineEvents.sort(
        (left, right) =>
            left.date - right.date ||
            (left.kind === "canje") - (right.kind === "canje") ||
            esSalidaDeLotes(left) - esSalidaDeLotes(right)
    )

    let fechaEventoAnterior = null
    for (const event of timelineEvents) {
        // Cada lote apunta la fecha en que entró, para que los heredados de un
        // canje puedan colocarse por su antigüedad delante de los posteriores.
        marcarAntiguedadLotes(lots, fechaEventoAnterior)
        fechaEventoAnterior = event.date

        if (event.kind === "canje") {
            await aplicarMovimientoCanje(lots, event.row, targetCurrency)
            continue
        }

        if (event.kind === "assetRow") {
            const row = event.row
            const operationType = String(row.tipoOperacion || "")
                .trim()
                .toLowerCase()
            const participaciones = parseParticipationNumber(row.participaciones)
            const cryptoCommission = isCryptoAssetType(asset.type)
                ? Math.max(0, parseLooseNumber(getCryptoRowCommissionCrypto(row)) || 0)
                : 0

            if (participaciones <= 0) {
                continue
            }

            if (operationType.includes("venta")) {
                consumeAssetLots(lots, participaciones)
                consumeAssetLots(lots, cryptoCommission, true)
                continue
            }

            const netParticipaciones = Math.max(0, participaciones - cryptoCommission)

            if (netParticipaciones <= 0) {
                continue
            }

            let totalCost = getRowTotalCostForLot(row)

            if (isCryptoAssetType(asset.type)) {
                totalCost = await convertCryptoRowMoneyToAssetCurrency(totalCost, row, targetCurrency)
            }

            lots.push({
                origen: "spot",
                remaining: netParticipaciones,
                priceQuantity: netParticipaciones,
                unitCost: netParticipaciones > 0 ? totalCost / netParticipaciones : 0,
                displayUnitPrice: netParticipaciones > 0 ? totalCost / netParticipaciones : 0,
                totalCost
            })
            continue
        }

        if (event.kind === "operacion") {
            const operationRow = event.row
            const operationType = String(operationRow.orden || "")
                .trim()
                .toLowerCase()
            const quantity = parseLooseNumber(operationRow.cantidad || "") || 0
            const cryptoCommission = Math.max(
                0,
                parseLooseNumber(operationRow.comisionesCripto || operationRow.comisiones || "") || 0
            )

            if (quantity <= 0) {
                continue
            }

            if (operationType === "venta") {
                consumeAssetLots(lots, quantity)
                consumeAssetLots(lots, cryptoCommission, true)
                continue
            }

            const netParticipaciones = Math.max(0, quantity - cryptoCommission)

            if (netParticipaciones <= 0) {
                continue
            }

            const executionPrice = await convertAmountForDisplay(
                parseLooseNumber(operationRow.precioOrden || "") || 0,
                normalizeCurrencyCode(operationRow.precioCurrency || operationRow.currency || targetCurrency),
                targetCurrency
            )
            // El "Total" de Operaciones se teclea a mano y unas veces lleva la
            // comisión en € dentro y otras no, así que no sirve de base: el lote
            // vale precio de orden × cantidad más la comisión en €, igual que una
            // compra spot. La comisión se descuenta después para el neto, y el
            // precio medio queda en el precio de ejecución. Sin precio se
            // recurre al Total.
            const fiatCommission = await convertAmountForDisplay(
                getOperationRowFiatCommission(operationRow),
                "EUR",
                targetCurrency
            )
            const operationTotal =
                executionPrice > 0
                    ? 0
                    : await convertAmountForDisplay(
                          parseLooseNumber(operationRow.total || "") || 0,
                          normalizeCurrencyCode(operationRow.currency || operationRow.precioCurrency || targetCurrency),
                          targetCurrency
                      )
            const totalCost = (executionPrice > 0 ? executionPrice * quantity : operationTotal) + fiatCommission

            lots.push({
                origen: "operacion",
                remaining: netParticipaciones,
                priceQuantity: quantity,
                unitCost: netParticipaciones > 0 ? totalCost / netParticipaciones : 0,
                displayUnitPrice: executionPrice,
                totalCost
            })
            continue
        }

        if (event.kind === "ventaExterna") {
            const quantity = parseLooseNumber(event.row.cantidad || "") || 0

            if (quantity > 0) {
                consumeAssetLots(lots, quantity)
            }
            continue
        }

        if (event.kind === "transaccion") {
            const transaccionRow = event.row
            const walletType = String(transaccionRow.walletTipo || "")
                .trim()
                .toLowerCase()
            const quantity = parseLooseNumber(transaccionRow.total || "") || 0
            const networkFee = Math.max(0, parseLooseNumber(transaccionRow.comisionRed || "") || 0)

            if (quantity <= 0) {
                continue
            }

            if (walletType === "entre_wallet") {
                if (networkFee > 0) consumeAssetLots(lots, networkFee, true)
                continue
            }

            if (walletType === "enviada") {
                consumeAssetLots(lots, quantity)
                consumeAssetLots(lots, networkFee, true)
                continue
            }

            if (walletType === "recibida") {
                lots.push({
                    origen: "transaccion",
                    remaining: quantity,
                    priceQuantity: quantity,
                    unitCost: 0,
                    displayUnitPrice: 0,
                    totalCost: 0
                })
            }
            continue
        }

        if (event.kind === "conversion") {
            const conversionRow = event.row
            const quantity = parseLooseNumber(conversionRow.cantidad || "") || 0
            const conversionType = String(conversionRow.tipo || "").trim()

            if (quantity <= 0) {
                continue
            }

            if (isConvertedOutOperationType(conversionType)) {
                consumeAssetLots(lots, quantity)
                continue
            }

            lots.push({
                origen: "conversion",
                remaining: quantity,
                priceQuantity: quantity,
                unitCost: 0,
                displayUnitPrice: 0,
                totalCost: 0
            })
        }
    }

    return lots
}

/**
 * Indica si un evento de la línea temporal saca participaciones de los lotes.
 *
 * Sirve para ordenar dentro de un mismo día: las entradas se aplican antes que
 * las salidas. Los canjes no cuentan aquí porque ya van al cierre del día.
 *
 * @param {{kind: string, row: object}} event Evento de `buildRemainingAssetLots`.
 * @returns {boolean} `true` si es una venta, un envío, una comisión entre wallets
 *     o una conversión de salida.
 */
function esSalidaDeLotes(event) {
    const row = event.row || {}
    if (event.kind === "ventaExterna") return true
    if (event.kind === "assetRow") {
        return String(row.tipoOperacion || "")
            .trim()
            .toLowerCase()
            .includes("venta")
    }
    if (event.kind === "operacion") {
        return (
            String(row.orden || "")
                .trim()
                .toLowerCase() === "venta"
        )
    }
    if (event.kind === "transaccion") {
        const walletType = String(row.walletTipo || "")
            .trim()
            .toLowerCase()
        return walletType === "enviada" || walletType === "entre_wallet"
    }
    if (event.kind === "conversion") {
        return isConvertedOutOperationType(String(row.tipo || "").trim())
    }
    return false
}

function marcarAntiguedadLotes(lots, fecha) {
    for (const lot of lots) {
        if (lot.antiguedad === undefined) lot.antiguedad = fecha
    }
}

// Movimiento de un canje de valores ya resuelto por el servidor: una salida del
// activo entregado, o un lote del recibido con el coste y la fecha de
// adquisición que hereda. El coste viene en la moneda del activo entregado y la
// compensación en dinero en la del canje; las dos se pasan a la del activo.
async function aplicarMovimientoCanje(lots, row, targetCurrency) {
    const quantity = parseLooseNumber(row.cantidad || "") || 0
    if (quantity <= 0) return

    if (String(row.tipo || "").toLowerCase() === "venta") {
        consumeAssetLots(lots, quantity)
        return
    }

    const coste = await convertAmountForDisplay(
        parseLooseNumber(row.coste || "") || 0,
        normalizeCurrencyCode(row.moneda || targetCurrency),
        targetCurrency
    )
    const descuento = await convertAmountForDisplay(
        parseLooseNumber(row.descuento || "") || 0,
        normalizeCurrencyCode(row.monedaDescuento || targetCurrency),
        targetCurrency
    )
    const totalCost = Math.max(0, coste - descuento)
    const antiguedad = row.fechaAntiguedad
        ? parseAssetOperationDate(row.fechaAntiguedad)
        : parseAssetOperationDate(row.fecha || "")
    const lot = {
        origen: "canje",
        remaining: quantity,
        priceQuantity: quantity,
        unitCost: totalCost / quantity,
        displayUnitPrice: totalCost / quantity,
        totalCost,
        antiguedad
    }
    const posicion = row.fechaAntiguedad ? lots.findIndex((existente) => existente.antiguedad > antiguedad) : -1
    if (posicion === -1) {
        lots.push(lot)
    } else {
        lots.splice(posicion, 0, lot)
    }
}

// Con `esComisionCripto`, cada lote apunta lo que costó la cripto que se fue en
// comisiones: ese dinero ya no está en la posición, pero salió del bolsillo.
function consumeAssetLots(lots, quantityToSell, esComisionCripto = false) {
    let remainingToSell = quantityToSell

    for (const lot of lots) {
        if (remainingToSell <= 0) {
            break
        }

        const quantityFromLot = Math.min(lot.remaining, remainingToSell)

        if (quantityFromLot <= 0) {
            continue
        }

        lot.remaining -= quantityFromLot
        if (esComisionCripto) {
            lot.costeComisionCripto = (lot.costeComisionCripto || 0) + quantityFromLot * lot.unitCost
        }
        if (typeof lot.priceQuantity === "number") {
            lot.priceQuantity = Math.max(0, lot.priceQuantity - quantityFromLot)
        }
        remainingToSell -= quantityFromLot
    }
}

async function buildOverviewRow(asset) {
    const rows = Array.isArray(asset.rows) ? asset.rows : []
    const isCrypto = isCryptoAssetType(asset.type)
    // El activo tiene una sola moneda: precio, invertido y rendimiento van en
    // ella. Las compras anotadas en otra moneda se convierten al agregarlas.
    const assetCurrency = normalizeCurrencyCode(asset.currency || "EUR")
    const remainingLots = await buildRemainingAssetLots(asset, assetCurrency)
    const rawParticipaciones = remainingLots.reduce((total, lot) => total + lot.remaining, 0)
    const completedOperationsImpact = getCompletedOperationsCryptoImpact(asset)
    const transaccionesImpact = getTransaccionesCryptoImpact(asset)
    const participacionesSinTransacciones = Math.max(0, rawParticipaciones)
    const participaciones = participacionesSinTransacciones
    const invertidoBruto = remainingLots.reduce((total, lot) => total + lot.remaining * lot.unitCost, 0)
    const costeComisionesCripto = remainingLots.reduce((total, lot) => total + (lot.costeComisionCripto || 0), 0)
    // `invertidoBruto` es el coste de lo que sigue en cartera y coincide con el
    // del servidor. Lo que se enseña suma además la cripto perdida en comisiones,
    // que sale por «Comisiones», así que el neto y el precio medio no cambian. Sin
    // posición no suma: un activo ya vaciado debe seguir contando como sin invertir.
    const invertidoBrutoVisible = invertidoBruto + (participaciones > 0 ? costeComisionesCripto : 0)
    const comisionesCripto = isCrypto
        ? rows.reduce((total, row) => total + (parseLooseNumber(getCryptoRowCommissionCrypto(row)) || 0), 0) +
          completedOperationsImpact.commissionTotal +
          transaccionesImpact.commissionTotal
        : 0
    // Las comisiones € de las operaciones completadas cuentan como las de
    // cualquier compra, en todos los tipos de activo: su lote las lleva sumadas
    // al Total en el coste bruto y aquí se descuentan para el neto y el precio
    // medio. El invertido neto es siempre el importe sin comisiones.
    const comisionesFiatOperaciones = (
        await Promise.all(
            completedOperationsImpact.rows
                .filter(
                    (row) =>
                        String(row.orden || "")
                            .trim()
                            .toLowerCase() === "compra"
                )
                .map((row) => convertAmountForDisplay(getOperationRowFiatCommission(row), "EUR", assetCurrency))
        )
    ).reduce((total, value) => total + value, 0)
    const comisionesFiat = isCrypto
        ? (
              await Promise.all(
                  rows.map(async (row) => {
                      const feeAmount = parseLooseNumber(getCryptoRowCommissionFiat(row)) || 0
                      return await convertCryptoRowMoneyToAssetCurrency(feeAmount, row, assetCurrency)
                  })
              )
          ).reduce((total, value) => total + value, 0) + comisionesFiatOperaciones
        : rows.reduce((total, row) => total + (parseLooseNumber(row.comisiones || "") || 0), 0) +
          comisionesFiatOperaciones
    const invertidoNeto = invertidoBruto - comisionesFiat
    const comisionesTotales = comisionesFiat + costeComisionesCripto
    const valorActual = parseLooseNumber(asset.price || "") || 0
    const netoActual = participaciones * valorActual
    const promedioCompra = participaciones > 0 ? invertidoNeto / participaciones : 0
    const rendimiento = netoActual - invertidoNeto

    return {
        nombre: asset.name || asset.symbol || "Activo",
        tipo: buildAssetTypeLabel(asset.type),
        assetType: asset.type,
        participacionesSinTransacciones,
        participaciones,
        promedioCompra,
        valorActual,
        currency: assetCurrency,
        invertidoBruto,
        invertidoBrutoVisible,
        comisiones: comisionesTotales,
        comisionesFiat: comisionesTotales,
        comisionesCripto,
        costeComisionesCripto,
        invertidoNeto,
        netoActual,
        rendimiento
    }
}

// Un filtro de tipo sin ningún activo detrás no aporta nada: se
// oculta. Se usa display y no `hidden` porque la clase del chip fija su propio
// display y el atributo no ganaría.
function updateOverviewFilterVisibility(assets) {
    const countByType = {}
    assets.forEach((asset) => {
        countByType[asset.type] = (countByType[asset.type] || 0) + 1
    })

    document.querySelectorAll('#overviewFilters input[type="checkbox"]').forEach((input) => {
        if (input.value === "todos") return
        const label = input.closest("label")
        if (label) label.style.display = countByType[input.value] ? "" : "none"
    })
}

let _ovSortKey = "sidebarOrder"
let _ovSortDir = "asc"
let _ovRows = []
let _ovSearch = ""

function downloadVistaGeneralCsv() {
    if (!Array.isArray(_ovRows) || !_ovRows.length) {
        alert("No hay activos para exportar.")
        return
    }

    const rows = _ovRows.map((row) => ({
        Nombre: row.nombre || "",
        Tipo: row.tipo || "",
        Posición: row.participaciones ?? "",
        "P. medio": row.promedioCompra ?? "",
        "Valor actual": row.overviewCurrentPrice ?? row.valorActual ?? "",
        "Inv. bruto": row.invertidoBruto ?? "",
        "Comis.": row.comisionesFiat ?? row.comisiones ?? "",
        "Inv. neto": row.invertidoNeto ?? "",
        "Neto actual": row.overviewCurrentValue ?? "",
        "Rend. €": row.overviewYieldValue ?? row.rendimiento ?? "",
        "Rend. %":
            row.invertidoBruto > 0 ? ((row.overviewYieldValue ?? row.rendimiento ?? 0) / row.invertidoBruto) * 100 : ""
    }))

    const filename = `vista-general-${new Date().toISOString().slice(0, 10)}.csv`
    const exported = downloadCsvFile(filename, rows)
    if (!exported) {
        alert("No hay activos para exportar.")
    }
}

function _ovSortRows(rows) {
    return [...rows].sort((a, b) => {
        let va = a[_ovSortKey] ?? 0
        let vb = b[_ovSortKey] ?? 0
        if (typeof va === "string") va = va.toLowerCase()
        if (typeof vb === "string") vb = vb.toLowerCase()
        if (va < vb) return _ovSortDir === "asc" ? -1 : 1
        if (va > vb) return _ovSortDir === "asc" ? 1 : -1
        return 0
    })
}

function _ovUpdateSortArrows() {
    document.querySelectorAll("#overviewTable .mThSort").forEach((th) => {
        const arrow = th.querySelector(".mSortArrow")
        if (!arrow) return
        if (th.dataset.sortkey === _ovSortKey) {
            arrow.textContent = _ovSortDir === "asc" ? " ▲" : " ▼"
            th.classList.add("mThActive")
        } else {
            arrow.textContent = ""
            th.classList.remove("mThActive")
        }
    })
}

function _ovBindSort() {
    document.querySelectorAll("#overviewTable .mThSort").forEach((th) => {
        th.addEventListener("click", () => {
            const key = th.dataset.sortkey
            if (_ovSortKey === key) {
                _ovSortDir = _ovSortDir === "asc" ? "desc" : "asc"
            } else {
                _ovSortKey = key
                _ovSortDir = key === "sidebarOrder" || key === "nombre" ? "asc" : "desc"
            }
            renderOverviewRows(_ovRows)
        })
    })
}

// Tarjetas de mejor y peor activo según el rendimiento % de las filas visibles.
function renderOverviewExtremes(rows) {
    const bestCard = document.getElementById("overviewBestCard")
    const worstCard = document.getElementById("overviewWorstCard")
    if (!bestCard || !worstCard) return

    const ranked = rows
        .filter((r) => !r._isOculto && r.invertidoBruto > 0)
        .map((r) => ({ row: r, pct: ((r.overviewYieldValue ?? 0) / r.invertidoBruto) * 100 }))
        .sort((a, b) => b.pct - a.pct)

    const fill = (card, label, entry) => {
        if (!entry) {
            card.innerHTML = `<span class="overviewExtremeLabel">${label}</span><span class="overviewExtremeValue">—</span>`
            return
        }
        const { row, pct } = entry
        const yieldVal = row.overviewYieldValue ?? 0
        const sign = yieldVal >= 0 ? "+" : ""
        card.innerHTML = `
            <span class="overviewExtremeLabel" title="${escapeHtml(row.nombre)}">${label} · ${escapeHtml(row.nombre)}</span>
            <span class="overviewExtremeRow">
                <span class="overviewExtremeValue ${yieldVal >= 0 ? "mCellPos" : "mCellNeg"}">${sign}${formatMoney(yieldVal, row.currency)}</span>
                ${overviewPctLine(pct)}
            </span>
        `
    }

    const bestPct = ranked[0] || null
    const worstPct = ranked.length > 1 ? ranked[ranked.length - 1] : null

    // Mayor ganancia y mayor pérdida en dinero; solo se muestran si el activo
    // es distinto al de mejor/peor porcentaje.
    const byMoney = [...ranked].sort((a, b) => (b.row.overviewYieldValue ?? 0) - (a.row.overviewYieldValue ?? 0))
    const bestMoney = byMoney[0] || null
    const worstMoney = byMoney.length > 1 ? byMoney[byMoney.length - 1] : null

    const showBestMoney = bestMoney && bestPct && bestMoney.row !== bestPct.row
    const showWorstMoney = worstMoney && worstPct && worstMoney.row !== worstPct.row

    // Mismo cuadro: si el activo difiere entre % y €, se apilan dos líneas.
    const fillDual = (card, label, byPct, byMoneyEntry, differs) => {
        card.classList.add("overviewExtremeCardDual")
        if (!byPct) return fill(card, label, null)
        const line = (tag, entry) => {
            const { row, pct } = entry
            const v = row.overviewYieldValue ?? 0
            return `<span class="overviewExtremeLine" title="${escapeHtml(row.nombre)}">
                <span class="overviewExtremeLabel">${tag ? `${label} ${tag}` : label} · ${escapeHtml(row.nombre)}</span>
                <span class="overviewExtremeValue ${v >= 0 ? "mCellPos" : "mCellNeg"}">${v >= 0 ? "+" : ""}${formatMoney(v, row.currency)}</span>
                ${overviewPctLine(pct)}
            </span>`
        }
        card.innerHTML = differs ? line("%", byPct) + line("€", byMoneyEntry) : line("", byPct)
    }

    fillDual(bestCard, "Mejor", bestPct, bestMoney, showBestMoney)
    fillDual(worstCard, "Peor", worstPct, worstMoney, showWorstMoney)
}

function overviewPctLine(pct) {
    const up = pct >= 0
    return `<span class="overviewExtremePct ${up ? "mCellPos" : "mCellNeg"}">${up ? "▲" : "▼"} ${Math.abs(pct).toFixed(2)}%</span>`
}

// Beneficio realizado: ganancia o pérdida patrimonial de las ventas (FIFO del
// servidor) de los activos que se ven con los filtros actuales. El % es sobre
// el coste de adquisición de lo vendido.
async function renderOverviewRealized(assetIds) {
    const card = document.getElementById("overviewRealizedCard")
    if (!card) return

    let ventas = []
    try {
        ventas = await loadVentasRowsForAssets()
    } catch (error) {
        console.error("Error cargando ventas para beneficio realizado:", error)
    }

    const propias = ventas.filter((v) => assetIds.has(v.assetId) && !v.incidencia)
    const num = (campo) => propias.reduce((total, v) => total + (parseLooseNumber(v[campo]) || 0), 0)
    const ganancia = num("dineroDeclarar")
    const coste = num("costeAdquisicion")

    if (!propias.length) {
        card.innerHTML = `<span class="overviewExtremeLabel">Beneficio realizado</span><span class="overviewExtremeValue">—</span>`
        return
    }

    card.innerHTML = `
        <span class="overviewExtremeLabel" title="Ganancia o pérdida de las ventas hechas (FIFO)">Beneficio realizado</span>
        <span class="overviewExtremeRow">
            <span class="overviewExtremeValue ${ganancia >= 0 ? "mCellPos" : "mCellNeg"}">${ganancia >= 0 ? "+" : ""}${formatMoney(ganancia, "EUR")}</span>
            ${coste > 0 ? overviewPctLine((ganancia / coste) * 100) : ""}
        </span>
    `
}

function renderOverviewRows(rows) {
    _ovRows = rows
    renderOverviewExtremes(rows)
    const tableBody = document.getElementById("overviewTableBody")
    const emptyState = document.getElementById("overviewEmptyState")

    if (!tableBody) {
        return
    }

    tableBody.innerHTML = ""

    if (!rows.length) {
        if (emptyState) {
            emptyState.classList.remove("hidden")
        }
        return
    }

    if (emptyState) {
        emptyState.classList.add("hidden")
    }

    const OV_TYPE_COLORS = {
        cripto: "#f7931a",
        acciones: "#3a7bd5",
        etfs: "#2ecc71",
        comoditis: "#e0c068",
        indices: "#e8618c"
    }
    const consulta = _ovSearch.trim().toLowerCase()
    const visibles = consulta
        ? rows.filter((r) =>
              String(r.nombre || "")
                  .toLowerCase()
                  .includes(consulta)
          )
        : rows
    if (!visibles.length) {
        emptyState?.classList.remove("hidden")
        return
    }
    const sorted = _ovSortRows(visibles)

    sorted.forEach((row, idx) => {
        const tr = document.createElement("tr")
        if (row._isOculto) tr.classList.add("overviewTrHidden")
        const yieldVal = row.overviewYieldValue ?? 0
        const rClass = yieldVal >= 0 ? "mCellPos" : "mCellNeg"
        const sign = yieldVal >= 0 ? "+" : ""
        const overviewCommissions = formatMoney(row.comisionesFiat ?? row.comisiones, row.currency)
        const typeColor = OV_TYPE_COLORS[row.assetType] || "#888"
        const typeBadge = `<span class="mTypeBadge" style="background:${typeColor}22;color:${typeColor};border-color:${typeColor}44">${row.tipo}</span>`
        const yieldEur = formatMoney(yieldVal, row.currency)
        const yieldPct = row.invertidoBruto > 0 ? sign + ((yieldVal / row.invertidoBruto) * 100).toFixed(2) + " %" : "—"

        tr.innerHTML = `
            <td class="mTdRank">${idx + 1}</td>
            <td class="mTdName">${escapeHtml(row.nombre)}${
                row._avisoExistencias
                    ? ` <span class="ventasIncidenciaMarca" title="${escapeAttr(row._avisoExistencias)}">!</span>`
                    : ""
            }</td>
            <td>${typeBadge}</td>
            <td>${formatAssetParticipationValue(row.participaciones, row.assetType)}</td>
            <td>${formatMoney(row.promedioCompra, row.currency)}</td>
            <td><strong>${formatMoney(row.overviewCurrentPrice ?? row.valorActual, row.currency)}</strong></td>
            <td>${formatMoney(row.invertidoBruto, row.currency)}</td>
            <td>${overviewCommissions}</td>
            <td>${formatMoney(row.invertidoNeto, row.currency)}</td>
            <td>${formatMoney(row.overviewCurrentValue, row.currency)}</td>
            <td class="${rClass}">${sign}${yieldEur}</td>
            <td class="${rClass}">${yieldPct}</td>
        `

        if (row.id) {
            tr.style.cursor = "pointer"
            tr.addEventListener("click", async () => {
                clearNavSelection()
                await selectAsset(row.id)
            })
        }

        tableBody.appendChild(tr)
    })

    _ovUpdateSortArrows()
}

async function renderVistaGeneralTable() {
    const tableBody = document.getElementById("overviewTableBody")

    if (!tableBody) {
        return
    }

    _ovSortKey = "sidebarOrder"
    _ovSortDir = "asc"

    try {
        const assets = await loadAssetsList()
        updateOverviewFilterVisibility(assets)
        const selectedTypes = new Set(getSelectedOverviewTypes())

        if (!selectedTypes.size) {
            renderOverviewRows([])
            return
        }

        const loadResults = await Promise.allSettled(assets.map((asset) => loadAssetData(asset.id)))
        loadResults
            .filter((r) => r.status === "rejected")
            .forEach((r) => console.error("Error cargando datos de activo:", r.reason))
        const fullAssets = loadResults.filter((r) => r.status === "fulfilled").map((r) => r.value)

        const visibleAssets = fullAssets.filter((asset) => selectedTypes.has(asset.type))
        renderOverviewRealized(new Set(visibleAssets.map((asset) => asset.id)))

        const results = await Promise.allSettled(visibleAssets.map((asset) => buildOverviewDisplayRow(asset)))
        results
            .filter((r) => r.status === "rejected")
            .forEach((r) => console.error("Error procesando activo en vista general:", r.reason))
        const allRows = results.filter((r) => r.status === "fulfilled").map((r) => r.value)

        // Fresco en cada carga de la tabla: una venta guardada desde Ventas no
        // pasa por la ficha y dejaría el aviso desfasado.
        const batch = await fetchDivisaBatch({ forzar: true })
        const rows = allRows
            .map((r) => ({
                ...r,
                _isOculto: r.hidden || (r.participaciones === 0 && r.invertidoBruto === 0),
                _avisoExistencias: textoAvisoExistencias(batch[r.id]?.salidasSinExistencias)
            }))
            .filter((r) => _ovShowHidden || !r._isOculto)

        renderOverviewRows(rows)
        _ovBindSort()
    } catch (error) {
        console.error("Error cargando vista general:", error)
        renderOverviewRows([])
    }
}

function _assetSortRows(rows) {
    if (!_assetSortKey) return rows.map((r, i) => ({ ...r, _origIdx: i }))
    return rows
        .map((r, i) => ({ ...r, _origIdx: i }))
        .sort((a, b) => {
            let va = a[_assetSortKey] ?? ""
            let vb = b[_assetSortKey] ?? ""
            const na = parseFloat(String(va).replace(/\./g, "").replace(",", "."))
            const nb = parseFloat(String(vb).replace(/\./g, "").replace(",", "."))
            if (!isNaN(na) && !isNaN(nb)) {
                va = na
                vb = nb
            } else {
                va = String(va).toLowerCase()
                vb = String(vb).toLowerCase()
            }
            if (va < vb) return _assetSortDir === "asc" ? -1 : 1
            if (va > vb) return _assetSortDir === "asc" ? 1 : -1
            return 0
        })
}

function _assetUpdateSortArrows() {
    document.querySelectorAll(".assetOperationsTable .mThSort").forEach((th) => {
        const arrow = th.querySelector(".mSortArrow")
        if (!arrow) return
        if (th.dataset.sortkey === _assetSortKey) {
            arrow.textContent = _assetSortDir === "asc" ? " ▲" : " ▼"
            th.classList.add("mThActive")
        } else {
            arrow.textContent = ""
            th.classList.remove("mThActive")
        }
    })
}

function _assetBindSort(assetId) {
    document.querySelectorAll(".assetOperationsTable .mThSort").forEach((th) => {
        th.addEventListener("click", () => {
            const key = th.dataset.sortkey
            if (_assetSortKey === key) {
                _assetSortDir = _assetSortDir === "asc" ? "desc" : "asc"
            } else {
                _assetSortKey = key
                _assetSortDir = "asc"
            }
            try {
                localStorage.setItem(`tableSort_${assetId}`, JSON.stringify({ key: _assetSortKey, dir: _assetSortDir }))
            } catch {}
            renderAssetRows(_assetDisplayRows)
        })
    })
}
