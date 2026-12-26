// ===== CUENTAS DE AHORRO =====
// Una cuenta de ahorro es una cuenta de dinero más (ventana «Cuentas») que se ha
// elegido como de ahorro: aquí no se crean cuentas, se escogen de las que hay. Sus
// movimientos son las transferencias desde y hacia otras cuentas, los ingresos
// cobrados en ella y los gastos pagados con ella; esta ventana los lee de
// /api/cuenta-ahorro. Meter dinero en ahorro no es un gasto: es una transferencia.

const CUENTA_AHORRO_MONTH_KEYS = [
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
const CUENTA_AHORRO_MONTH_LABELS = ["E", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"]
// Meses que se promedian para estimar cuándo se alcanza el objetivo.
const CUENTA_AHORRO_MESES_RITMO = 6
const CUENTA_AHORRO_PRINCIPAL = "ahorro"

let cuentaAhorroYear = null
let cuentaAhorroYears = []
let cuentaAhorroTab = "movimientos"
let cuentaAhorroCuenta = CUENTA_AHORRO_PRINCIPAL
let cuentaAhorroCuentas = []
let cuentaAhorroTodas = []
let cuentaAhorroMovs = []
let cuentaAhorroRemuneradas = []
let cuentaAhorroDividendos = []
let cuentaAhorroDivEur = []
let cuentaAhorroConfig = { cuentas: [] }
let cuentaAhorroBanco = { ingresos: 0, gastos: 0 }
let cuentaAhorroChartData = null
// Orden de cada tabla; se mantiene al cambiar de año, de cuenta o de pestaña.
const cuentaAhorroSort = {
    movimientos: { key: "fecha", dir: "desc" },
    gastos: { key: "fecha", dir: "desc" },
    rendimientos: { key: "fecha", dir: "desc" }
}

async function initCuentaAhorroLogic() {
    try {
        const [movs, todas, gasYears, ingYears, settings, intereses, dividendos] = await Promise.all([
            Api.get("/api/cuenta-ahorro"),
            Api.get("/api/cuentas").catch(() => ({ cuentas: [] })),
            Api.get("/api/gastos").catch(() => ({ years: [] })),
            Api.get("/api/ingresos").catch(() => ({ years: [] })),
            Api.get("/api/settings").catch(() => ({})),
            Api.get("/api/intereses").catch(() => ({ cuentas: [] })),
            Api.get("/api/dividendos").catch(() => ({ rows: [] }))
        ])

        applyCuentaAhorroData(movs)
        cuentaAhorroTodas = Array.isArray(todas?.cuentas) ? todas.cuentas : []
        cuentaAhorroRemuneradas = Array.isArray(intereses?.cuentas) ? intereses.cuentas : []
        cuentaAhorroDividendos = Array.isArray(dividendos?.rows) ? dividendos.rows : []
        cuentaAhorroConfig = normalizeCuentaAhorroConfig(settings?.cuentaAhorroConfig)

        const thisYear = String(new Date().getFullYear())
        const years = new Set([
            thisYear,
            String(Number(thisYear) + 1),
            ...(gasYears?.years || []),
            ...(ingYears?.years || []),
            ...cuentaAhorroMovs.map((m) => m.year).filter(Boolean)
        ])
        cuentaAhorroYears = [...years].sort()
        cuentaAhorroYear = cuentaAhorroYears.includes(cuentaAhorroYear) ? cuentaAhorroYear : thisYear
        cuentaAhorroTab = "movimientos"

        bindCuentaAhorroEvents()
        await refreshCuentaAhorro()
    } catch (error) {
        console.error("Error inicializando la cuenta de ahorro:", error)
        showError("No se pudo cargar la cuenta de ahorro", error)
    }
}

// ── Cuentas y configuración ──────────────────────────────────────────────

function applyCuentaAhorroData(data) {
    cuentaAhorroMovs = Array.isArray(data?.movimientos) ? data.movimientos : []
    cuentaAhorroCuentas = Array.isArray(data?.cuentas) ? data.cuentas : []
    if (!cuentaAhorroCuentas.some((c) => c.id === cuentaAhorroCuenta)) {
        cuentaAhorroCuenta = cuentaAhorroCuentas[0]?.id || CUENTA_AHORRO_PRINCIPAL
    }
}

function getCuentaAhorroActual() {
    return cuentaAhorroCuentas.find((c) => c.id === cuentaAhorroCuenta) || cuentaAhorroCuentas[0] || null
}

// Nombre con el que se guarda la configuración de la cuenta (la principal, vacío).
function getCuentaAhorroClave(cuenta = getCuentaAhorroActual()) {
    return cuenta?.clave ?? ""
}

function sameCuentaAhorro(a, b) {
    return String(a || "").toLowerCase() === String(b || "").toLowerCase()
}

function emptyCuentaAhorroCfg(nombre = "") {
    return {
        nombre,
        objetivo: "",
        recurrente: { activa: false, importe: "", dia: 1, desde: "" }
    }
}

function normalizeCuentaAhorroCfg(raw, nombre) {
    const base = emptyCuentaAhorroCfg(nombre)
    const rec = raw?.recurrente || {}
    return {
        nombre,
        objetivo: String(raw?.objetivo || ""),
        recurrente: {
            activa: Boolean(rec.activa),
            importe: String(rec.importe || ""),
            dia: Number(rec.dia) || base.recurrente.dia,
            desde: String(rec.desde || "")
        }
    }
}

// Acepta la forma antigua (una sola cuenta, sin lista). Las remuneradas y los
// dividendos ya no están aquí: son de la cuenta, en la base, y entran en su saldo.
function normalizeCuentaAhorroConfig(raw) {
    const entradas = Array.isArray(raw?.cuentas) ? raw.cuentas : [{ nombre: "" }]
    return { cuentas: entradas.map((e) => normalizeCuentaAhorroCfg(e, String(e?.nombre || ""))) }
}

function getCuentaAhorroCfg(clave = getCuentaAhorroClave()) {
    const found = cuentaAhorroConfig.cuentas.find((c) => sameCuentaAhorro(c.nombre, clave))
    return found || emptyCuentaAhorroCfg(clave)
}

function setCuentaAhorroCfg(cfg) {
    const index = cuentaAhorroConfig.cuentas.findIndex((c) => sameCuentaAhorro(c.nombre, cfg.nombre))
    if (index >= 0) cuentaAhorroConfig.cuentas[index] = cfg
    else cuentaAhorroConfig.cuentas.push(cfg)
}

async function saveCuentaAhorroConfig() {
    await Api.post("/api/settings", { cuentaAhorroConfig })
}

function getCuentaAhorroMovs() {
    return cuentaAhorroMovs.filter((m) => m.cuenta === cuentaAhorroCuenta)
}

/**
 * Saldo con el que empieza la historia de la cuenta. Con fecha de inicio, el
 * inicial es el de ese día y ya incluye lo anterior: se descuenta, para que
 * cada año cuente lo suyo sin que cambie el saldo de hoy.
 * @param {Array<{importe: number, anterior: boolean}>} flows De buildCuentaAhorroFlows.
 * @param {string} [saldoInicial]
 * @returns {number}
 */
function getCuentaAhorroSaldoInicial(flows, saldoInicial = getCuentaAhorroActual()?.saldo_inicial) {
    return flows.filter((f) => f.anterior).reduce((saldo, f) => saldo - f.importe, parseEuroNumber(saldoInicial || ""))
}

// ── Datos ────────────────────────────────────────────────────────────────

/**
 * Cuenta con la que se cobra una mensualidad o un recurrente en `month`: la
 * excepción de ese mes si la tiene, o la habitual de la fila.
 * @param {{cuenta?: string, cuentasCobro?: Object<string, string>}} row
 * @param {string} month Clave del mes («marzo»).
 * @returns {string} Identificador de la cuenta; vacío es la bancaria.
 */
function cuentaAhorroCuentaDelMes(row, month) {
    const excepciones = row?.cuentasCobro || {}
    return Object.hasOwn(excepciones, month) ? excepciones[month] || "" : row?.cuenta || ""
}

// Como en el servidor: vacío, la propia bancaria o una cuenta que ya no existe
// (borrada) es la bancaria.
function cuentaAhorroEsBancaria(cuentaId) {
    return !cuentaId || cuentaId === "banco" || !cuentaAhorroTodas.some((c) => c.id === cuentaId)
}

async function loadCuentaAhorroBanco(year) {
    // Solo lo que pasa por la cuenta bancaria: lo pagado o cobrado con otra
    // cuenta no mueve su saldo, y las mensualidades y recurrentes sí.
    const sumYear = (data, recurrentesKey) => {
        if (!data) return 0
        let total = 0
        CUENTA_AHORRO_MONTH_KEYS.forEach((month) => {
            ;(data.months?.[month]?.rows || []).forEach((row) => {
                if (!row.cuenta) total += parseEuroNumber(row.cantidad || "")
            })
            ;(data[recurrentesKey] || []).forEach((row) => {
                if (cuentaAhorroEsBancaria(cuentaAhorroCuentaDelMes(row, month)))
                    total += parseEuroNumber(row.meses?.[month] || "")
            })
        })
        return total
    }

    const [ingresos, gastos] = await Promise.all([
        Api.get(`/api/ingresos/${encodeURIComponent(year)}`).catch(() => null),
        Api.get(`/api/gastos/${encodeURIComponent(year)}`).catch(() => null)
    ])

    cuentaAhorroBanco = {
        ingresos: sumYear(ingresos, "recurrentes"),
        gastos: sumYear(gastos, "mensualidades")
    }
}

const _cuentaAhorroRates = new Map()

function getCuentaAhorroRateToEur(from) {
    const code = String(from || "EUR").toUpperCase()
    if (code === "EUR") return Promise.resolve(1)
    if (!_cuentaAhorroRates.has(code)) {
        _cuentaAhorroRates.set(
            code,
            Api.get(`/api/exchange-rate?from=${encodeURIComponent(code)}&to=EUR`)
                .then((data) => (data?.ok && data.rate ? Number(data.rate) : 1))
                .catch(() => 1)
        )
    }
    return _cuentaAhorroRates.get(code)
}

// Los dividendos se cobran en cualquier divisa; la cuenta de ahorro es en euros.
async function loadCuentaAhorroDividendos() {
    if (!getCuentaAhorroActual()) {
        cuentaAhorroDivEur = []
        return
    }

    // Cada dividendo va a la cuenta que trae apuntada; los que no la tienen (o la
    // tienen de una cuenta borrada) van a la primera que cobra los dividendos.
    const actual = getCuentaAhorroActual()
    const porDefecto = cuentaAhorroTodas.find((c) => c.dividendos)
    // Un reinvertido se gasta en comprar participaciones: no llega a la cuenta.
    const esDeEsta = (row) =>
        !row.reinvertido &&
        (cuentaAhorroTodas.some((c) => c.id === row.cuenta) ? row.cuenta === actual.id : porDefecto?.id === actual.id)

    cuentaAhorroDivEur = await Promise.all(
        cuentaAhorroDividendos.filter(esDeEsta).map(async (row) => {
            const rate = await getCuentaAhorroRateToEur(row.monedaTotal)
            return { row, importe: (parseLooseNumber(row.total || "") ?? 0) * rate }
        })
    )
}

function splitCuentaAhorroFecha(fecha) {
    const parts = splitDividendoFecha(fecha)
    const month = Number(parts?.mes)
    if (!parts || !/^\d{4}$/.test(parts.anio) || !(month >= 1 && month <= 12)) return null
    return { year: parts.anio, month: month - 1, day: Number(parts.dia) || 0 }
}

function parseCuentaAhorroSortKey(fecha) {
    const p = splitCuentaAhorroFecha(fecha)
    return p ? new Date(Number(p.year), p.month, p.day || 1).getTime() : 0
}

// La cuenta remunerada vinculada a la cuenta seleccionada (como lista: 0 o 1).
function getCuentaAhorroRemuneradasVinculadas() {
    const id = getCuentaAhorroActual()?.remunerada
    return id ? cuentaAhorroRemuneradas.filter((cuenta) => cuenta.id === id) : []
}

/**
 * ¿Ya ha llegado el día de un interés o un dividendo? Sin día cuenta desde el 1
 * de su mes, como el saldo que calcula el servidor (`cuentas_store.saldos`).
 * @param {{year: string, month: number, day: number}} p De splitCuentaAhorroFecha.
 * @param {Date} [hoy]
 * @returns {boolean}
 */
function cuentaAhorroYaOcurrido(p, hoy = new Date()) {
    return new Date(Number(p.year), p.month, p.day || 1).getTime() <= hoy.getTime()
}

/**
 * ¿Es de antes de la fecha de inicio de la cuenta (o de ese mismo día)? Su
 * saldo inicial ya lo incluye, como en el servidor.
 * @param {{year: string, month: number, day: number}} p De splitCuentaAhorroFecha.
 * @param {string} [inicio] Fecha de inicio de la cuenta, aaaa-mm-dd.
 * @returns {boolean}
 */
function cuentaAhorroAntesDelInicio(p, inicio = getCuentaAhorroActual()?.inicio) {
    const [anio, mes, dia] = String(inicio || "")
        .split("-")
        .map(Number)
    if (!anio || !mes || !dia) return false
    return new Date(Number(p.year), p.month, p.day || 1).getTime() <= new Date(anio, mes - 1, dia).getTime()
}

// Todo lo que entra o sale de la cuenta seleccionada, con su año y mes. Lo de
// antes de su fecha de inicio va marcado: ya está en el saldo inicial.
function buildCuentaAhorroFlows() {
    const flows = []

    getCuentaAhorroMovs().forEach((m) => {
        const month = CUENTA_AHORRO_MONTH_KEYS.indexOf(m.month)
        // Lo que aún no ha llegado su día no está todavía en la cuenta.
        if (month < 0 || m.pendiente) return
        const sign = m.kind === "salida" ? -1 : 1
        flows.push({
            type: "aporte",
            year: m.year,
            month,
            importe: sign * parseEuroNumber(m.cantidad || ""),
            anterior: Boolean(m.anterior)
        })
    })

    getCuentaAhorroRemuneradasVinculadas().forEach((cuenta) => {
        ;(cuenta.rows || []).forEach((row) => {
            const p = splitCuentaAhorroFecha(row.fecha)
            if (!p || !cuentaAhorroYaOcurrido(p)) return
            flows.push({
                type: "remunerada",
                year: p.year,
                month: p.month,
                importe: parseEuroNumber(row.acumulado || "") - parseEuroNumber(row.impuestos || ""),
                anterior: cuentaAhorroAntesDelInicio(p)
            })
        })
    })

    cuentaAhorroDivEur.forEach(({ row, importe }) => {
        const p = splitCuentaAhorroFecha(row.fecha)
        if (!p || !cuentaAhorroYaOcurrido(p)) return
        flows.push({
            type: "dividendo",
            year: p.year,
            month: p.month,
            importe,
            anterior: cuentaAhorroAntesDelInicio(p)
        })
    })

    return flows
}

// ── Pintado ──────────────────────────────────────────────────────────────

async function refreshCuentaAhorro() {
    await Promise.all([loadCuentaAhorroBanco(cuentaAhorroYear), loadCuentaAhorroDividendos()])
    renderCuentaAhorroCuentas()
    renderCuentaAhorroYears()
    renderCuentaAhorroTabs()
    renderCuentaAhorroTable()
    renderCuentaAhorroSummary()
}

function renderCuentaAhorroCuentas() {
    const bar = document.getElementById("cuentaAhorroCuentas")
    if (bar) {
        bar.hidden = cuentaAhorroCuentas.length < 2
        bar.innerHTML = ""
        cuentaAhorroCuentas.forEach((cuenta) => {
            const btn = document.createElement("button")
            btn.type = "button"
            btn.className = `interesesYearBtn${cuenta.id === cuentaAhorroCuenta ? " active" : ""}`
            btn.textContent = cuenta.nombre
            btn.addEventListener("click", async () => {
                cuentaAhorroCuenta = cuenta.id
                await refreshCuentaAhorro()
            })
            bar.appendChild(btn)
        })
    }

    // La cuenta de ahorro principal no se quita.
    const principal = cuentaAhorroCuenta === CUENTA_AHORRO_PRINCIPAL
    const borrar = document.getElementById("cuentaAhorroDeleteBtn")
    if (borrar) borrar.style.display = principal ? "none" : ""
}

function renderCuentaAhorroYears() {
    const list = document.getElementById("cuentaAhorroYearList")
    if (!list) return
    list.innerHTML = ""
    // Como en Intereses: el más reciente a la izquierda. `cuentaAhorroYears`
    // sigue ascendente porque el resto del código lo da por hecho.
    ;[...cuentaAhorroYears].reverse().forEach((year) => {
        const btn = document.createElement("button")
        btn.type = "button"
        btn.className = `interesesYearBtn${year === cuentaAhorroYear ? " active" : ""}`
        btn.textContent = year
        btn.addEventListener("click", async () => {
            cuentaAhorroYear = year
            await refreshCuentaAhorro()
        })
        list.appendChild(btn)
    })
    refrescarTiraPestanas(list)
}

function renderCuentaAhorroTabs() {
    document.querySelectorAll("[data-cuenta-ahorro-tab]").forEach((btn) => {
        btn.classList.toggle("active", btn.dataset.cuentaAhorroTab === cuentaAhorroTab)
    })
    const actions = document.getElementById("cuentaAhorroAddRowBtn")
    if (actions) actions.classList.toggle("hidden", cuentaAhorroTab !== "movimientos")
}

function formatCuentaAhorroSigned(value) {
    return (value > 0 ? "+" : "") + formatEuro(value)
}

// Transferencias entre cuentas (y sus comisiones) o gastos e ingresos pagados y cobrados en la cuenta.
function esCuentaAhorroGastoIngreso(m) {
    return ["gasto", "ingreso", "mensualidad", "recurrente"].includes(m.origen)
}

const CUENTA_AHORRO_ORIGENES = {
    gasto: "Gasto",
    ingreso: "Ingreso",
    mensualidad: "Mensualidad",
    recurrente: "Ingreso recurrente"
}

function getCuentaAhorroMovimientosDelAnio(gastos = cuentaAhorroTab === "gastos") {
    return getCuentaAhorroMovs()
        .filter((m) => m.year === cuentaAhorroYear && esCuentaAhorroGastoIngreso(m) === gastos)
        .sort((a, b) => parseCuentaAhorroSortKey(b.fecha) - parseCuentaAhorroSortKey(a.fecha) || b.id - a.id)
}

// De dónde viene o a dónde va un movimiento, en una frase.
function describeCuentaAhorroMovimiento(m) {
    // Lo que no cuenta en el saldo lo dice al final, sea del origen que sea.
    const estado = m.anterior ? " · antes del inicio" : m.pendiente ? " · pendiente" : ""
    if (m.origen === "transferencia") return `${m.kind === "salida" ? "Hacia" : "Desde"} ${m.contraparte}${estado}`
    if (m.origen === "comision") return `Comisión · hacia ${m.contraparte}${estado}`
    const tipo = CUENTA_AHORRO_ORIGENES[m.origen] || "Ingreso"
    return `${tipo}${estado}${m.contraparte ? " · " + m.contraparte : ""}`
}

// Cabecera con columnas ordenables: la activa lleva una flecha con el sentido.
function buildCuentaAhorroHead(columnas, extra = "") {
    const sort = cuentaAhorroSort[cuentaAhorroTab]
    const celdas = columnas
        .map(({ key, label, num }) => {
            const activa = sort.key === key
            const flecha = activa ? (sort.dir === "asc" ? "▲" : "▼") : ""
            return `<th class="mThSort${activa ? " mThActive" : ""}${num ? " numCol" : ""}" data-cuenta-ahorro-sort="${key}" title="Ordenar por ${label.toLowerCase()}">${label}<span class="mSortArrow">${flecha}</span></th>`
        })
        .join("")
    return `<tr>${celdas}${extra}</tr>`
}

function sortCuentaAhorroRows(rows, valores) {
    const { key, dir } = cuentaAhorroSort[cuentaAhorroTab]
    const valor = valores[key]
    const signo = dir === "asc" ? 1 : -1
    return [...rows].sort((a, b) => {
        const x = valor(a)
        const y = valor(b)
        const cmp = typeof x === "string" ? x.localeCompare(y, "es", { sensitivity: "base" }) : x - y
        // Con valores iguales, el más reciente va primero salga el orden que salga.
        return cmp * signo || parseCuentaAhorroSortKey(b.fecha) - parseCuentaAhorroSortKey(a.fecha)
    })
}

function toggleCuentaAhorroSort(key) {
    const sort = cuentaAhorroSort[cuentaAhorroTab]
    if (sort.key === key) sort.dir = sort.dir === "asc" ? "desc" : "asc"
    else {
        sort.key = key
        sort.dir = key === "fecha" || key === "cantidad" ? "desc" : "asc"
    }
    renderCuentaAhorroTable()
}

function renderCuentaAhorroTable() {
    const head = document.getElementById("cuentaAhorroHead")
    const body = document.getElementById("cuentaAhorroBody")
    const empty = document.getElementById("cuentaAhorroEmpty")
    if (!head || !body || !empty) return

    // Sin filas solo se ve el aviso: ni cabecera ni marco de tabla.
    const syncEmpty = (isEmpty) =>
        empty.closest(".cuentaAhorroTableWrapper")?.classList.toggle("cuentaAhorroVacio", isEmpty)

    if (cuentaAhorroTab === "movimientos" || cuentaAhorroTab === "gastos") {
        const gastosTab = cuentaAhorroTab === "gastos"
        head.innerHTML = buildCuentaAhorroHead(
            [
                { key: "fecha", label: "Fecha" },
                { key: "nombre", label: "Concepto" },
                { key: "detalle", label: "Detalle" },
                { key: "cantidad", label: "Cantidad", num: true }
            ],
            '<th class="rowActionHeader"></th>'
        )

        const rows = sortCuentaAhorroRows(getCuentaAhorroMovimientosDelAnio(), {
            fecha: (m) => parseCuentaAhorroSortKey(m.fecha),
            nombre: (m) => m.nombre || "",
            detalle: (m) => describeCuentaAhorroMovimiento(m),
            cantidad: (m) => (m.kind === "salida" ? -1 : 1) * parseEuroNumber(m.cantidad || "")
        })

        body.innerHTML = rows
            .map((m) => {
                const salida = m.kind === "salida"
                const importe = parseEuroNumber(m.cantidad || "")
                const editable = m.origen === "transferencia"
                // Los gastos y los ingresos se editan donde se apuntaron.
                const menu = editable
                    ? `<div class="rowMenu">
                                <button type="button" class="rowMenuTrigger" title="Opciones">···</button>
                                <div class="rowMenuDropdown">
                                    <button type="button" class="rowMenuItem" data-cuenta-ahorro-edit>Editar</button>
                                    <hr>
                                    <button type="button" class="rowMenuItem rowMenuItemDanger" data-cuenta-ahorro-delete>Eliminar</button>
                                </div>
                            </div>`
                    : ""
                return `
                    <tr class="movDetailRow" data-origen="${m.origen}" data-id="${m.id}" data-kind="${m.kind}" data-contraparte="${escapeGastosHtml(m.contraparte_id || "")}" data-fecha="${escapeGastosHtml(m.fecha)}" data-cantidad="${escapeGastosHtml(m.cantidad)}" data-comision="${escapeGastosHtml(m.comision || "")}" data-nombre="${escapeGastosHtml(m.nombre)}" data-nota="${escapeGastosHtml(m.nota)}">
                        <td>${escapeGastosHtml(m.fecha)}</td>
                        <td title="${escapeGastosHtml(m.nota)}">${m.nombre ? escapeGastosHtml(m.nombre) : '<span class="cuentaAhorroSinConcepto">Sin concepto</span>'}</td>
                        <td>${escapeGastosHtml(describeCuentaAhorroMovimiento(m))}</td>
                        <td class="numCell ${salida ? "cuentaAhorroNeg" : "cuentaAhorroPos"}">${formatCuentaAhorroSigned(salida ? -importe : importe)}</td>
                        <td class="rowActionsCell">${menu}</td>
                    </tr>`
            })
            .join("")

        empty.textContent = gastosTab
            ? `No hay gastos ni ingresos de esta cuenta en ${cuentaAhorroYear}.`
            : `No hay movimientos entre cuentas en ${cuentaAhorroYear}.`
        empty.classList.toggle("hidden", rows.length > 0)
        syncEmpty(rows.length === 0)
        return
    }

    head.innerHTML = buildCuentaAhorroHead([
        { key: "fecha", label: "Fecha" },
        { key: "origen", label: "Origen" },
        { key: "cantidad", label: "Cantidad", num: true }
    ])

    const rows = []
    getCuentaAhorroRemuneradasVinculadas().forEach((cuenta) => {
        ;(cuenta.rows || []).forEach((row) => {
            if (splitCuentaAhorroFecha(row.fecha)?.year !== cuentaAhorroYear) return
            rows.push({
                fecha: row.fecha,
                origen: cuenta.nombre || "Cuenta remunerada",
                importe: parseEuroNumber(row.acumulado || "") - parseEuroNumber(row.impuestos || "")
            })
        })
    })
    cuentaAhorroDivEur.forEach(({ row, importe }) => {
        if (splitCuentaAhorroFecha(row.fecha)?.year !== cuentaAhorroYear) return
        rows.push({ fecha: row.fecha, origen: `Dividendo · ${row.instrumento || "—"}`, importe })
    })

    const ordenadas = sortCuentaAhorroRows(rows, {
        fecha: (r) => parseCuentaAhorroSortKey(r.fecha),
        origen: (r) => r.origen,
        cantidad: (r) => r.importe
    })

    body.innerHTML = ordenadas
        .map(
            (r) => `
                <tr class="movDetailRow">
                    <td>${escapeGastosHtml(r.fecha)}</td>
                    <td>${escapeGastosHtml(r.origen)}</td>
                    <td class="numCell cuentaAhorroPos">${formatCuentaAhorroSigned(r.importe)}</td>
                </tr>`
        )
        .join("")

    const actual = getCuentaAhorroActual()
    const sinVincular = !actual?.remunerada && !actual?.dividendos && !cuentaAhorroDivEur.length
    empty.textContent = sinVincular
        ? "No hay cuentas vinculadas. Elígelas en ··· › Configurar cuenta."
        : `No hay ingresos de cuenta remunerada ni dividendos en ${cuentaAhorroYear}.`
    empty.classList.toggle("hidden", rows.length > 0)
    syncEmpty(rows.length === 0)
}

function renderCuentaAhorroSummary() {
    const set = (id, text) => {
        const node = document.getElementById(id)
        if (node) node.textContent = text
    }
    const show = (id, visible) => document.getElementById(id)?.classList.toggle("hidden", !visible)
    const year = Number(cuentaAhorroYear)
    const cfg = getCuentaAhorroCfg()

    const bancoYear = document.getElementById("cuentaAhorroBancoYear")
    if (bancoYear) bancoYear.textContent = cuentaAhorroYear
    const bancoNombre = document.getElementById("cuentaAhorroBancoNombre")
    if (bancoNombre)
        bancoNombre.textContent = cuentaAhorroTodas.find((c) => c.id === "banco")?.nombre || "Cuenta bancaria"

    const balance = cuentaAhorroBanco.ingresos - cuentaAhorroBanco.gastos
    set("cuentaAhorroIngresos", formatEuro(cuentaAhorroBanco.ingresos))
    set("cuentaAhorroGastos", formatEuro(cuentaAhorroBanco.gastos))
    set("cuentaAhorroBalance", formatEuro(balance))
    const balanceNode = document.getElementById("cuentaAhorroBalance")
    balanceNode?.classList.toggle("cuentaAhorroPos", balance >= 0)
    balanceNode?.classList.toggle("cuentaAhorroNeg", balance < 0)

    const flows = buildCuentaAhorroFlows()
    const sum = (list) => list.reduce((acc, f) => acc + f.importe, 0)
    const hastaAnio = flows.filter((f) => Number(f.year) <= year)
    const delAnio = flows.filter((f) => Number(f.year) === year)

    const saldoInicial = getCuentaAhorroSaldoInicial(flows)
    const saldo = saldoInicial + sum(hastaAnio.filter((f) => f.type === "aporte"))
    const anadido = sum(delAnio.filter((f) => f.type === "aporte" && f.importe > 0))
    const retirado = -sum(delAnio.filter((f) => f.type === "aporte" && f.importe < 0))
    const remunerada = sum(delAnio.filter((f) => f.type === "remunerada"))
    const dividendos = sum(delAnio.filter((f) => f.type === "dividendo"))
    const rendimientos = sum(hastaAnio.filter((f) => f.type !== "aporte"))
    // La cifra principal es todo lo que hay: lo que se ha metido y sacado más lo
    // que han rendido las cuentas vinculadas.
    const total = saldo + rendimientos

    set("cuentaAhorroTitulo", getCuentaAhorroActual()?.nombre || "Cuenta de ahorro")
    set("cuentaAhorroSaldo", formatEuro(total))
    set("cuentaAhorroAnadidoLabel", `Entradas en ${cuentaAhorroYear}`)
    set("cuentaAhorroAnadido", formatCuentaAhorroSigned(anadido))
    set("cuentaAhorroRetirado", formatEuro(-retirado))
    show("cuentaAhorroRetiradoRow", retirado > 0)
    set("cuentaAhorroRemunerada", formatCuentaAhorroSigned(remunerada))
    set("cuentaAhorroDividendos", formatCuentaAhorroSigned(dividendos))
    show("cuentaAhorroDividendosRow", Boolean(getCuentaAhorroActual()?.dividendos) || cuentaAhorroDivEur.length > 0)

    renderCuentaAhorroObjetivo(cfg, total, flows, year)
    renderCuentaAhorroChart(flows, year, saldoInicial)
}

// Barra de progreso hacia el objetivo y una estimación de cuándo se alcanza.
function renderCuentaAhorroObjetivo(cfg, total, flows, year) {
    const box = document.getElementById("cuentaAhorroObjetivo")
    if (!box) return

    const objetivo = parseEuroNumber(cfg.objetivo)
    box.hidden = !(objetivo > 0)
    if (!(objetivo > 0)) return

    const pct = Math.max(0, Math.min(100, (total / objetivo) * 100))
    document.getElementById("cuentaAhorroObjetivoTexto").textContent = `Objetivo: ${formatEuro(objetivo)}`
    document.getElementById("cuentaAhorroObjetivoPct").textContent = `${Math.floor((total / objetivo) * 100)}%`
    const barra = document.getElementById("cuentaAhorroBarra")
    barra.style.width = `${pct}%`
    barra.classList.toggle("cuentaAhorroBarraCompleta", total >= objetivo)

    const nota = document.getElementById("cuentaAhorroObjetivoNota")
    if (total >= objetivo) {
        nota.textContent = "Objetivo alcanzado."
        return
    }

    const falta = objetivo - total
    // La estimación mira hacia delante desde hoy: en otro año no tiene sentido.
    if (year !== new Date().getFullYear()) {
        nota.textContent = `Faltan ${formatEuro(falta)}.`
        return
    }

    const now = new Date()
    const mesesAtras = (f) => (now.getFullYear() - Number(f.year)) * 12 + (now.getMonth() - f.month)
    const reciente = flows.filter(
        (f) => f.type === "aporte" && mesesAtras(f) >= 0 && mesesAtras(f) < CUENTA_AHORRO_MESES_RITMO
    )
    const ritmo = reciente.reduce((acc, f) => acc + f.importe, 0) / CUENTA_AHORRO_MESES_RITMO

    if (!(ritmo > 0)) {
        nota.textContent = `Faltan ${formatEuro(falta)}. Sin aportaciones recientes para estimar cuándo.`
        return
    }

    const meses = Math.ceil(falta / ritmo)
    const fecha = new Date(now.getFullYear(), now.getMonth() + meses, 1).toLocaleDateString(
        window._numLocale || "es-ES",
        { month: "long", year: "numeric" }
    )
    nota.textContent =
        `Faltan ${formatEuro(falta)}. Al ritmo de ${formatEuro(ritmo)} al mes ` +
        `(media de los últimos ${CUENTA_AHORRO_MESES_RITMO} meses) llegarás en ${meses} ${meses === 1 ? "mes" : "meses"} (${fecha}).`
}

// Saldo con rendimientos y lo aportado al cierre de cada mes del año seleccionado.
function renderCuentaAhorroChart(flows, year, saldoInicial = 0) {
    const svg = document.getElementById("cuentaAhorroChart")
    if (!svg) return

    const now = new Date()
    const lastMonth = year < now.getFullYear() ? 11 : year === now.getFullYear() ? now.getMonth() : -1
    const upTo = (i, filter) =>
        flows
            .filter((f) => filter(f) && (Number(f.year) < year || (Number(f.year) === year && f.month <= i)))
            .reduce((acc, f) => acc + f.importe, 0)

    const added = CUENTA_AHORRO_MONTH_KEYS.map((_, i) =>
        flows.filter((f) => Number(f.year) === year && f.month === i).reduce((acc, f) => acc + f.importe, 0)
    )
    const values = CUENTA_AHORRO_MONTH_KEYS.map((_, i) => (i > lastMonth ? null : saldoInicial + upTo(i, () => true)))
    const aportado = CUENTA_AHORRO_MONTH_KEYS.map((_, i) =>
        i > lastMonth ? null : saldoInicial + upTo(i, (f) => f.type === "aporte")
    )

    const W = 300
    const H = 110
    const padX = 8
    const top = 8
    const bottom = 20
    const known = [...values, ...aportado].filter((v) => v !== null)
    const min = Math.min(...known, 0)
    const max = Math.max(...known, 0)
    const span = max - min || 1
    const x = (i) => padX + (i * (W - padX * 2)) / 11
    const y = (v) => top + (1 - (v - min) / span) * (H - top - bottom)

    cuentaAhorroChartData = { values, aportado, added, W, padX, x }

    const labels = CUENTA_AHORRO_MONTH_LABELS.map(
        (l, i) =>
            `<text x="${x(i).toFixed(1)}" y="${H - 6}" text-anchor="middle" class="cuentaAhorroChartLabel">${l}</text>`
    ).join("")

    if (!known.length || known.every((v) => v === 0)) {
        svg.innerHTML = `${labels}<text x="${W / 2}" y="${(H - bottom) / 2 + 4}" text-anchor="middle" class="cuentaAhorroChartLabel">Sin datos</text>`
        return
    }

    const toPoints = (serie) =>
        serie
            .map((v, i) => (v === null ? null : `${x(i).toFixed(1)},${y(v).toFixed(1)}`))
            .filter(Boolean)
            .join(" ")

    const points = values.map((v, i) => (v === null ? null : [x(i), y(v)])).filter(Boolean)
    const base = (H - bottom).toFixed(1)
    const area = `${points[0][0].toFixed(1)},${base} ${toPoints(values)} ${points[points.length - 1][0].toFixed(1)},${base}`
    const dots = values
        .map((v, i) =>
            v === null
                ? ""
                : `<circle cx="${x(i).toFixed(1)}" cy="${y(v).toFixed(1)}" r="2.5" class="cuentaAhorroChartDot" data-i="${i}"></circle>`
        )
        .join("")

    svg.innerHTML = `
        <line class="cuentaAhorroChartGuide" id="cuentaAhorroGuide" x1="0" x2="0" y1="${top}" y2="${H - bottom}" visibility="hidden"></line>
        <polygon points="${area}" class="cuentaAhorroChartArea"></polygon>
        <polyline points="${toPoints(aportado)}" class="cuentaAhorroChartLineAportado" fill="none"></polyline>
        <polyline points="${toPoints(values)}" class="cuentaAhorroChartLine" fill="none"></polyline>
        ${dots}${labels}`
}

// ── Acciones ─────────────────────────────────────────────────────────────

async function reloadCuentaAhorroMovs() {
    const [movs, todas] = await Promise.all([
        Api.get("/api/cuenta-ahorro"),
        Api.get("/api/cuentas").catch(() => ({ cuentas: cuentaAhorroTodas }))
    ])
    applyCuentaAhorroData(movs)
    cuentaAhorroTodas = Array.isArray(todas?.cuentas) ? todas.cuentas : cuentaAhorroTodas
}

// Con `edit` (los datos de la fila) el modal edita esa transferencia en vez de crear una.
function openCuentaAhorroMovimientoModal(edit = null) {
    const actual = getCuentaAhorroActual()
    if (!actual) return

    const saliendo = edit?.kind === "salida"
    const otras = cuentaAhorroTodas.filter((c) => c.id !== actual.id)
    const contraparteActual = edit?.contraparte || "banco"
    const opcionesCuenta = otras
        .map(
            (c) =>
                `<option value="${escapeGastosHtml(c.id)}"${c.id === contraparteActual ? " selected" : ""}>${escapeGastosHtml(c.nombre)} (${escapeGastosHtml(c.tipo_etiqueta || c.tipo)})</option>`
        )
        .join("")

    openGastosCreateModal({
        title: edit ? "Editar transferencia" : `Añadir movimiento · ${actual.nombre}`,
        // Dos columnas, como el modal de Mensualidades y el de transferencias de Cuentas.
        modalClass: "gastosCreateModalWide mensFormModal",
        bodyHtml: `
            <div class="mensFormGrid">
                <div class="gastosCreateModalField">
                    <label class="assetModalLabel" for="cuentaAhorroMovKind">Operación</label>
                    <select id="cuentaAhorroMovKind" class="assetModalSelect">
                        <option value="entrada"${saliendo ? "" : " selected"}>Ingresar dinero en esta cuenta</option>
                        <option value="salida"${saliendo ? " selected" : ""}>Retirar dinero de esta cuenta</option>
                    </select>
                </div>
                <div class="gastosCreateModalField">
                    <label class="assetModalLabel" for="cuentaAhorroMovContraparte">Con la cuenta</label>
                    <select id="cuentaAhorroMovContraparte" class="assetModalSelect">${opcionesCuenta}</select>
                </div>
                <div class="gastosCreateModalField">
                    <label class="assetModalLabel" for="cuentaAhorroMovFecha">Fecha</label>
                    <input id="cuentaAhorroMovFecha" class="assetModalInput" type="text" value="${escapeGastosHtml(edit?.fecha || todayDateString())}" placeholder="dd-mm-aaaa">
                </div>
                <div class="gastosCreateModalField">
                    <label class="assetModalLabel" for="cuentaAhorroMovCantidad">Cantidad</label>
                    <input id="cuentaAhorroMovCantidad" class="assetModalInput" type="text" inputmode="decimal" value="${escapeGastosHtml(edit?.cantidad || "")}" placeholder="0,00">
                </div>
                <div class="gastosCreateModalField">
                    <label class="assetModalLabel" for="cuentaAhorroMovComision">Comisión <span class="assetModalLabelHint">opcional · la paga el origen</span></label>
                    <input id="cuentaAhorroMovComision" class="assetModalInput" type="text" inputmode="decimal" value="${escapeGastosHtml(edit?.comision || "")}" placeholder="0,00">
                </div>
                <div class="gastosCreateModalField">
                    <label class="assetModalLabel" for="cuentaAhorroMovNombre">Concepto <span class="assetModalLabelHint">opcional</span></label>
                    <input id="cuentaAhorroMovNombre" class="assetModalInput" type="text" maxlength="120" value="${escapeGastosHtml(edit?.nombre || "")}" placeholder="Ej: Ahorro de octubre">
                </div>
                <div class="gastosCreateModalField mensFormFieldWide">
                    <label class="assetModalLabel" for="cuentaAhorroMovNota">Nota <span class="assetModalLabelHint">opcional</span></label>
                    <textarea id="cuentaAhorroMovNota" class="assetModalInput movNotaInput" rows="2" maxlength="300" placeholder="Opcional: motivo del movimiento…">${escapeGastosHtml(edit?.nota || "")}</textarea>
                </div>
            </div>
        `,
        submitLabel: "Guardar",
        onSubmit: async ({ getValue, setFeedback }) => {
            const entra = getValue("cuentaAhorroMovKind") === "entrada"
            const contraparte = getValue("cuentaAhorroMovContraparte") || "banco"
            const cuerpo = {
                origen: entra ? contraparte : actual.id,
                destino: entra ? actual.id : contraparte,
                fecha: getValue("cuentaAhorroMovFecha").trim(),
                concepto: getValue("cuentaAhorroMovNombre").trim(),
                cantidad: getValue("cuentaAhorroMovCantidad").trim(),
                comision: getValue("cuentaAhorroMovComision").trim(),
                nota: getValue("cuentaAhorroMovNota").trim()
            }

            try {
                const res = edit
                    ? await Api.put(`/api/transferencias/${Number(edit.id)}`, cuerpo)
                    : await Api.post("/api/transferencias", cuerpo)

                await reloadCuentaAhorroMovs()
                const year = res?.transferencia?.year
                if (year && !cuentaAhorroYears.includes(year)) {
                    cuentaAhorroYears = [...cuentaAhorroYears, year].sort()
                }
                if (year) cuentaAhorroYear = year
                cuentaAhorroTab = "movimientos"
                await refreshCuentaAhorro()
                return true
            } catch (error) {
                setFeedback(error?.message || "No se pudo guardar el movimiento.", true)
                return false
            }
        }
    })
}

function deleteCuentaAhorroMovimiento(row) {
    openConfirmModal({
        title: "Eliminar transferencia",
        message: "Se borrará también de la ventana Cuentas, donde está registrada. No se puede deshacer.",
        confirmLabel: "Eliminar",
        onConfirm: async () => {
            try {
                await Api.del(`/api/transferencias/${Number(row.dataset.id)}`)
            } catch (error) {
                showError("No se pudo eliminar el movimiento", error)
            }
            await reloadCuentaAhorroMovs()
            await refreshCuentaAhorro()
        }
    })
}

function downloadCuentaAhorroCsv() {
    const rows = getCuentaAhorroMovimientosDelAnio().map((m) => {
        const importe = parseEuroNumber(m.cantidad || "")
        return {
            Fecha: m.fecha,
            Concepto: m.nombre,
            Detalle: describeCuentaAhorroMovimiento(m),
            Cantidad: m.kind === "salida" ? -importe : importe,
            Nota: m.nota || ""
        }
    })
    const cuenta = (getCuentaAhorroActual()?.nombre || "ahorro").toLowerCase().replace(/[^a-z0-9áéíóúñü]+/gi, "-")
    downloadCsvFile(`cuenta-ahorro-${cuenta}-${cuentaAhorroYear}.csv`, rows)
}

// Casilla con aspecto de tarjeta. `bloqueadaPor` explica por qué no se puede marcar.
function buildCuentaAhorroCheck({ attrs, checked, label, bloqueadaPor = "" }) {
    return `
        <label class="cuentaAhorroCheck${bloqueadaPor ? " cuentaAhorroCheckBloqueada" : ""}">
            <input type="checkbox" ${attrs} ${checked ? "checked" : ""} ${bloqueadaPor ? "disabled" : ""}>
            <span>${escapeGastosHtml(label)}</span>
            ${bloqueadaPor ? `<small>Ya cuenta en «${escapeGastosHtml(bloqueadaPor)}»</small>` : ""}
        </label>`
}

// El servidor guarda los importes con punto ("12000.00"); en pantalla, como se escriben.
function toCuentaAhorroInput(valor) {
    return String(valor || "")
        .replace(".", ",")
        .replace(/,00$/, "")
}

function openCuentaAhorroConfigModal() {
    const actual = getCuentaAhorroActual()
    if (!actual) return
    const clave = getCuentaAhorroClave(actual)
    const cfg = getCuentaAhorroCfg(clave)
    // Que la cuenta sea remunerada se decide en Finanzas › Cuenta Remunerada,
    // eligiéndola allí: aquí solo se dice si lo es.
    const lista = actual.remunerada
        ? `<p class="cuentaAhorroHint">«${escapeGastosHtml(actual.nombre)}» es una cuenta remunerada: sus intereses (Finanzas › Cuenta Remunerada) entran en ella.</p>`
        : `<p class="cuentaAhorroHint">«${escapeGastosHtml(actual.nombre)}» no es remunerada. Para que lo sea, elígela en Finanzas › Cuenta Remunerada.</p>`

    const rec = cfg.recurrente

    openGastosCreateModal({
        title: `Configurar · ${actual.nombre}`,
        modalClass: "cuentaAhorroConfigModal",
        bodyHtml: `
            <p class="assetModalLabel">Objetivo de ahorro</p>
            <input id="cuentaAhorroCfgObjetivo" class="assetModalInput" type="text" inputmode="decimal" value="${escapeGastosHtml(toCuentaAhorroInput(cfg.objetivo))}" placeholder="Sin objetivo (€)">

            <p class="assetModalLabel">Aportación mensual automática</p>
            ${buildCuentaAhorroCheck({ attrs: 'id="cuentaAhorroCfgRecActiva"', checked: rec.activa, label: "Transferir una cantidad fija cada mes desde la cuenta bancaria" })}
            <div class="cuentaAhorroRecCampos">
                <label class="assetModalLabel" for="cuentaAhorroCfgRecImporte">Cantidad</label>
                <input id="cuentaAhorroCfgRecImporte" class="assetModalInput" type="text" inputmode="decimal" value="${escapeGastosHtml(toCuentaAhorroInput(rec.importe))}" placeholder="0,00">
                <label class="assetModalLabel" for="cuentaAhorroCfgRecDia">Día del mes</label>
                <input id="cuentaAhorroCfgRecDia" class="assetModalInput" type="number" min="1" max="31" value="${Number(rec.dia) || 1}">
            </div>
            <p class="cuentaAhorroHint">Se registra sola como transferencia al abrir esta ventana, desde el mes en que la activas. Si borras una, no vuelve a crearse.</p>

            <p class="assetModalLabel">Cuenta remunerada</p>
            ${lista}
            <p class="assetModalLabel">Dividendos</p>
            ${buildCuentaAhorroCheck({
                attrs: 'id="cuentaAhorroCfgDividendos"',
                checked: Boolean(actual.dividendos),
                label: "Cobrar en esta cuenta los dividendos de mis activos"
            })}
        `,
        submitLabel: "Guardar",
        onSubmit: async ({ modal, setFeedback }) => {
            const activa = Boolean(modal.querySelector("#cuentaAhorroCfgRecActiva")?.checked)
            const importe = modal.querySelector("#cuentaAhorroCfgRecImporte")?.value.trim() || ""
            if (activa && !(parseEuroNumber(importe) > 0)) {
                setFeedback("Indica la cantidad de la aportación mensual.", true)
                return false
            }

            const now = new Date()
            const mesActual = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`
            const dia = Math.max(1, Math.min(31, Number(modal.querySelector("#cuentaAhorroCfgRecDia")?.value) || 1))

            const next = {
                nombre: clave,
                objetivo: modal.querySelector("#cuentaAhorroCfgObjetivo")?.value.trim() || "",
                recurrente: {
                    activa,
                    importe,
                    dia,
                    // Al activarla (o reactivarla) empieza este mes: no rellena el pasado.
                    desde: activa && (!rec.activa || !rec.desde) ? mesActual : rec.desde
                }
            }

            const dividendos = Boolean(modal.querySelector("#cuentaAhorroCfgDividendos")?.checked)

            try {
                // Primero lo que es de la cuenta (los dividendos): si el servidor
                // lo rechaza no se guarda nada.
                if (dividendos !== Boolean(actual.dividendos)) {
                    await Api.put(`/api/cuentas/${encodeURIComponent(actual.id)}`, { dividendos })
                }
                setCuentaAhorroCfg(next)
                await saveCuentaAhorroConfig()
                // Abrir la lista es lo que crea las aportaciones automáticas.
                await reloadCuentaAhorroMovs()
            } catch (error) {
                setCuentaAhorroCfg(cfg)
                setFeedback(error?.message || "No se pudo guardar la configuración.", true)
                return false
            }

            await refreshCuentaAhorro()
            return true
        }
    })
}

function openCuentaAhorroNombreModal({ title, valor = "", onSubmit }) {
    openGastosCreateModal({
        title,
        bodyHtml: `
            <label class="assetModalLabel" for="cuentaAhorroNombreInput">Nombre de la cuenta</label>
            <input id="cuentaAhorroNombreInput" class="assetModalInput" type="text" maxlength="60" value="${escapeGastosHtml(valor)}" placeholder="Ej: Viaje, Coche, Emergencias">
        `,
        submitLabel: "Guardar",
        onSubmit: async ({ getValue, setFeedback }) => {
            const nombre = getValue("cuentaAhorroNombreInput").trim()
            if (!nombre) {
                setFeedback("Escribe un nombre para la cuenta.", true)
                return false
            }
            try {
                await onSubmit(nombre)
                return true
            } catch (error) {
                setFeedback(error?.message || "No se pudo guardar la cuenta.", true)
                return false
            }
        }
    })
}

// Una cuenta de ahorro se escoge entre las de «Cuentas» que todavía no lo son.
function addCuentaAhorro() {
    const libres = cuentaAhorroTodas.filter((c) => !c.ahorro)
    const opciones = libres
        .map((c) => `<option value="${escapeGastosHtml(c.id)}">${escapeGastosHtml(c.nombre)}</option>`)
        .join("")
    openGastosCreateModal({
        title: "Añadir cuenta de ahorro",
        bodyHtml: libres.length
            ? `
            <label class="assetModalLabel" for="cuentaAhorroElegir">Cuenta</label>
            <select id="cuentaAhorroElegir" class="assetModalSelect">${opciones}</select>
            <p class="cuentaAhorroHint">Una de tus cuentas de Finanzas › Cuentas. Para una cuenta nueva, créala antes allí.</p>`
            : `<p class="cuentaAhorroHint">Todas tus cuentas son ya de ahorro. Crea otra en Finanzas › Cuentas.</p>`,
        submitLabel: "Añadir",
        onSubmit: async ({ getValue, setFeedback }) => {
            const id = getValue("cuentaAhorroElegir")
            if (!libres.some((c) => c.id === id)) {
                setFeedback("Elige una cuenta.", true)
                return false
            }
            try {
                await Api.put(`/api/cuentas/${encodeURIComponent(id)}`, { ahorro: true })
                await reloadCuentaAhorroMovs()
            } catch (error) {
                setFeedback(error?.message || "No se pudo añadir la cuenta.", true)
                return false
            }
            cuentaAhorroCuenta = id
            await refreshCuentaAhorro()
            return true
        }
    })
}

function renameCuentaAhorro() {
    const actual = getCuentaAhorroActual()
    if (!actual) return
    openCuentaAhorroNombreModal({
        title: "Renombrar cuenta",
        valor: actual.nombre,
        onSubmit: async (nombre) => {
            await Api.put(`/api/cuentas/${encodeURIComponent(actual.id)}`, { nombre })
            // El servidor mueve la configuración de la cuenta al nombre nuevo: se vuelve a leer.
            const settings = await Api.get("/api/settings").catch(() => ({}))
            cuentaAhorroConfig = normalizeCuentaAhorroConfig(settings?.cuentaAhorroConfig)
            await reloadCuentaAhorroMovs()
            await refreshCuentaAhorro()
        }
    })
}

// Quitarla de aquí no borra la cuenta ni sus movimientos: sigue en «Cuentas».
// Su configuración (objetivo, aportación) se guarda por si se vuelve a añadir;
// la aportación automática deja de crearse mientras no sea de ahorro.
function deleteCuentaAhorro() {
    const actual = getCuentaAhorroActual()
    if (!actual || actual.id === CUENTA_AHORRO_PRINCIPAL) return
    openConfirmModal({
        title: "Quitar cuenta de ahorro",
        message: `«${actual.nombre}» dejará de salir aquí. La cuenta y sus movimientos siguen en Cuentas.`,
        confirmLabel: "Quitar",
        onConfirm: async () => {
            try {
                await Api.put(`/api/cuentas/${encodeURIComponent(actual.id)}`, { ahorro: false })
            } catch (error) {
                showError("No se pudo quitar la cuenta", error)
                return
            }

            cuentaAhorroCuenta = CUENTA_AHORRO_PRINCIPAL
            await reloadCuentaAhorroMovs()
            await refreshCuentaAhorro()
        }
    })
}

function bindCuentaAhorroEvents() {
    const menuTrigger = document.querySelector("#cuentaAhorroActionsMenu .pageActionsMenuTrigger")
    const menuDropdown = document.getElementById("cuentaAhorroActionsDropdown")
    if (menuTrigger && menuDropdown) {
        menuTrigger.addEventListener("click", (e) => {
            e.stopPropagation()
            menuDropdown.classList.toggle("open")
        })
        menuDropdown.addEventListener("click", () => menuDropdown.classList.remove("open"))
        // El listener es del documento, que sobrevive a la página: se retira solo
        // en cuanto el menú ya no está en pantalla.
        const closeOnOutsideClick = () => {
            if (!menuDropdown.isConnected) {
                document.removeEventListener("click", closeOnOutsideClick)
                return
            }
            menuDropdown.classList.remove("open")
        }
        document.addEventListener("click", closeOnOutsideClick)
    }

    const on = (id, handler) => document.getElementById(id)?.addEventListener("click", handler)
    on("cuentaAhorroAddRowBtn", () => openCuentaAhorroMovimientoModal())
    on("cuentaAhorroConfigBtn", openCuentaAhorroConfigModal)
    on("cuentaAhorroCsvBtn", downloadCuentaAhorroCsv)
    on("cuentaAhorroInformeBtn", (e) => descargarInformeFinanzas(cuentaAhorroYear, e.currentTarget))
    on("cuentaAhorroNewAccountBtn", addCuentaAhorro)
    on("cuentaAhorroRenameBtn", renameCuentaAhorro)
    on("cuentaAhorroDeleteBtn", deleteCuentaAhorro)

    document.querySelectorAll("[data-cuenta-ahorro-tab]").forEach((btn) => {
        btn.addEventListener("click", () => {
            cuentaAhorroTab = btn.dataset.cuentaAhorroTab
            renderCuentaAhorroTabs()
            renderCuentaAhorroTable()
        })
    })

    bindCuentaAhorroChartHover()

    // La cabecera se vuelve a pintar al cambiar de pestaña: el evento va en el <thead>.
    document.getElementById("cuentaAhorroHead")?.addEventListener("click", (event) => {
        const th = event.target.closest("[data-cuenta-ahorro-sort]")
        if (th) toggleCuentaAhorroSort(th.dataset.cuentaAhorroSort)
    })

    document.getElementById("cuentaAhorroBody")?.addEventListener("click", (event) => {
        const row = event.target.closest("tr")
        if (!row) return
        if (event.target.closest("[data-cuenta-ahorro-edit]")) openCuentaAhorroMovimientoModal({ ...row.dataset })
        else if (event.target.closest("[data-cuenta-ahorro-delete]")) deleteCuentaAhorroMovimiento(row)
    })
}

// Al pasar el ratón por la gráfica: el mes más cercano, el saldo a final de ese
// mes, lo aportado, lo que han rendido y lo que se añadió (o retiró) durante él.
function bindCuentaAhorroChartHover() {
    const svg = document.getElementById("cuentaAhorroChart")
    const tip = document.getElementById("cuentaAhorroTooltip")
    if (!svg || !tip) return

    const hide = () => {
        tip.classList.add("hidden")
        document.getElementById("cuentaAhorroGuide")?.setAttribute("visibility", "hidden")
        svg.querySelectorAll(".cuentaAhorroChartDot.active").forEach((d) => d.classList.remove("active"))
    }

    svg.addEventListener("mouseleave", hide)
    svg.addEventListener("mousemove", (event) => {
        const data = cuentaAhorroChartData
        if (!data) return

        const rect = svg.getBoundingClientRect()
        const vx = ((event.clientX - rect.left) / rect.width) * data.W
        const step = (data.W - data.padX * 2) / 11
        const i = Math.max(0, Math.min(11, Math.round((vx - data.padX) / step)))
        if (data.values[i] === null) return hide()

        const guide = document.getElementById("cuentaAhorroGuide")
        guide?.setAttribute("x1", data.x(i))
        guide?.setAttribute("x2", data.x(i))
        guide?.setAttribute("visibility", "visible")
        svg.querySelectorAll(".cuentaAhorroChartDot").forEach((d) =>
            d.classList.toggle("active", Number(d.dataset.i) === i)
        )

        const delta = data.added[i]
        const rendimiento = data.values[i] - data.aportado[i]
        const mes = CUENTA_AHORRO_MONTH_KEYS[i]
        const cls = delta < 0 ? "cuentaAhorroNeg" : delta > 0 ? "cuentaAhorroPos" : ""
        tip.innerHTML = `
            <strong>${mes.charAt(0).toUpperCase() + mes.slice(1)} ${cuentaAhorroYear}</strong>
            <span>Saldo: ${formatEuro(data.values[i])}</span>
            <span>Aportado: ${formatEuro(data.aportado[i])}</span>
            <span>Rendimientos: ${formatCuentaAhorroSigned(rendimiento)}</span>
            <span class="${cls}">Movimiento del mes: ${formatCuentaAhorroSigned(delta)}</span>`
        tip.classList.remove("hidden")

        const wrap = svg.parentElement.getBoundingClientRect()
        const px = rect.left - wrap.left + (data.x(i) / data.W) * rect.width
        tip.style.left = `${Math.max(0, Math.min(wrap.width - tip.offsetWidth, px - tip.offsetWidth / 2))}px`
    })
}
