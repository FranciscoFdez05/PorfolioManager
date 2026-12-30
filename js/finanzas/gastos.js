const GASTOS_MONTHS = [
    { key: "enero", label: "Enero" },
    { key: "febrero", label: "Febrero" },
    { key: "marzo", label: "Marzo" },
    { key: "abril", label: "Abril" },
    { key: "mayo", label: "Mayo" },
    { key: "junio", label: "Junio" },
    { key: "julio", label: "Julio" },
    { key: "agosto", label: "Agosto" },
    { key: "septiembre", label: "Septiembre" },
    { key: "octubre", label: "Octubre" },
    { key: "noviembre", label: "Noviembre" },
    { key: "diciembre", label: "Diciembre" }
]

let gastosYears = []
let currentGastosYear = null
let currentGastosMonth = "enero"
let currentGastosData = null
// Copia de lo último que se leyó o se guardó en el servidor. Ante un 409 (el
// año cambió desde otro sitio) es la base de la fusión: ver core/fusion-anual.js.
let gastosBaseSnapshot = null
let currentGastosView = "year"
let gastosAutosaveTimeout = null
let gastosPersistenceBound = false
let sharedGastosTypes = []
let _gastosDataLoaded = false
let _gastosHasPendingChanges = false
let gastosModalKeyHandler = null
let gastosDetailKeyHandler = null
let gastosMensualidadesCollapsed = false
// Las mensualidades pausadas se ocultan en la tabla anual salvo que se active
// la opción del menú de la categoría (sus importes siguen contando en el total).
let gastosMostrarPausadas = false
let mensualidadesFilter = "todas"
let mensualidadesSearch = ""
// La vista Mensualidades se ve como tabla o como calendario del año. El día
// seleccionado ("mes-día") es lo que detalla el panel lateral del calendario.
let mensualidadesTab = "tabla"
// Abierta desde Mi dinero › Mensualidades la página solo muestra esa vista:
// cambiar de año no debe devolver a la tabla anual de gastos.
let gastosSoloMensualidades = false
let mensCalendarSelection = null

// Cada frecuencia indica cada cuántos meses se repite el cargo.
const MENSUALIDAD_FRECUENCIAS = [
    { key: "mensual", label: "Mensual", short: "Mensual", meses: 1 },
    { key: "bimestral", label: "Bimestral (cada 2 meses)", short: "Bimestral", meses: 2 },
    { key: "trimestral", label: "Trimestral (cada 3 meses)", short: "Trimestral", meses: 3 },
    { key: "cuatrimestral", label: "Cuatrimestral (cada 4 meses)", short: "Cuatrimestral", meses: 4 },
    { key: "semestral", label: "Semestral (cada 6 meses)", short: "Semestral", meses: 6 },
    { key: "anual", label: "Anual", short: "Anual", meses: 12 }
]

function getMensualidadFrecuencia(key) {
    return MENSUALIDAD_FRECUENCIAS.find((f) => f.key === key) || MENSUALIDAD_FRECUENCIAS[0]
}

function normalizeMensualidad(row = {}) {
    const meses = {}
    GASTOS_MONTHS.forEach((month) => {
        meses[month.key] = String(row.meses?.[month.key] || "")
    })

    return {
        nombre: String(row.nombre || ""),
        importe: String(row.importe || ""),
        frecuencia: getMensualidadFrecuencia(row.frecuencia).key,
        diaCobro: normalizeMensualidadDia(row.diaCobro),
        diasCobro: normalizeMensualidadDias(row.diasCobro),
        mesInicio: GASTOS_MONTHS.some((month) => month.key === row.mesInicio) ? row.mesInicio : "enero",
        activa: row.activa === undefined ? true : Boolean(row.activa),
        nota: String(row.nota || ""),
        // Vacía = cuenta bancaria, como en los gastos.
        cuenta: String(row.cuenta || ""),
        // Pago de una deuda (compra financiada, hipoteca o microcrédito): lo genera
        // el servidor y no se edita aquí.
        financiacionId: String(row.financiacionId || ""),
        origen: String(row.origen || ""),
        // Meses que se cobran con otra cuenta que la habitual: {marzo: "tarjeta"}.
        cuentasCobro: normalizeMensualidadCuentas(row.cuentasCobro),
        meses
    }
}

function normalizeMensualidadCuentas(value) {
    const result = {}
    if (!value || typeof value !== "object") {
        return result
    }
    GASTOS_MONTHS.forEach((month) => {
        const cuenta = String(value[month.key] || "").trim()
        if (cuenta) {
            result[month.key] = cuenta
        }
    })
    return result
}

// Selector de cuenta de un mes. El vacío es «la cuenta base»; la bancaria se
// elige con su identificador, porque la base puede ser otra.
function buildMensualidadMesCuentaSelect(month, actual, baseId) {
    const baseName = nombreDeCuenta(baseId)
    const opciones = window._cuentasDinero
        .map(
            (cuenta) =>
                `<option value="${escapeGastosHtml(cuenta.id)}"${cuenta.id === actual ? " selected" : ""}>${escapeGastosHtml(cuenta.nombre)}</option>`
        )
        .join("")
    return `<select class="assetModalSelect mensMonthAccountSelect" data-mens-account="${month.key}" aria-label="Cuenta de cobro de ${month.label}">
        <option value="" data-mens-base-option${actual ? "" : " selected"}>Base · ${escapeGastosHtml(baseName)}</option>${opciones}</select>`
}

function normalizeMensualidadDia(value) {
    const day = parseInt(String(value ?? "").trim(), 10)
    return Number.isInteger(day) && day >= 1 && day <= 31 ? String(day) : ""
}

// Excepciones al día de renovación, mes a mes. Solo se guardan los meses que se
// salen de la norma: el resto se cobra el día por defecto de la mensualidad, y
// repetirlo doce veces sería inventar un dato que nadie ha escrito.
function normalizeMensualidadDias(value) {
    let source = value

    // La API lo devuelve ya como objeto, pero un export antiguo o una copia
    // pegada a mano pueden traer el JSON crudo de la columna.
    if (typeof source === "string") {
        try {
            source = source.trim() ? JSON.parse(source) : {}
        } catch {
            return {}
        }
    }

    if (!source || typeof source !== "object") {
        return {}
    }

    const dias = {}
    GASTOS_MONTHS.forEach((month) => {
        const day = normalizeMensualidadDia(source[month.key])
        if (day) {
            dias[month.key] = day
        }
    })
    return dias
}

// Día en que se cobra un mes concreto: su excepción si la tiene, y si no el día
// por defecto. Devuelve "" cuando no hay ninguno de los dos.
function getMensualidadDiaMes(row, monthKey) {
    return normalizeMensualidadDia(row.diasCobro?.[monthKey]) || normalizeMensualidadDia(row.diaCobro)
}

// El día se recorta al último del mes: una renovación el 31 se cobra el 28 en
// febrero, no el 3 de marzo.
function buildMensualidadDate(year, monthIndex, day) {
    const lastDay = new Date(year, monthIndex + 1, 0).getDate()
    return new Date(year, monthIndex, Math.min(Math.max(day || 1, 1), lastDay))
}

function getGastosToday() {
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    return today
}

function getMensualidades() {
    return (currentGastosData?.mensualidades || []).map(normalizeMensualidad)
}

// Reparte el importe por los meses del año según la frecuencia, empezando en
// el mes indicado: los anteriores quedan vacíos porque la suscripción aún no
// existía.
function computeMensualidadMeses(importeRaw, frecuenciaKey, startIndex = 0) {
    const step = getMensualidadFrecuencia(frecuenciaKey).meses
    const value = String(importeRaw || "").trim() ? formatCellEuroValue(importeRaw) : ""
    const from = Math.min(Math.max(startIndex, 0), GASTOS_MONTHS.length - 1)

    return Object.fromEntries(
        GASTOS_MONTHS.map((month, index) => {
            const isCharged = value && index >= from && (index - from) % step === 0
            return [month.key, isCharged ? value : ""]
        })
    )
}

// Mes en el que empieza a cobrarse una mensualidad nueva: si el año mostrado es
// el actual, el mes en curso (no se cobró antes de darla de alta); en cualquier
// otro año, enero.
function getMensualidadDefaultStartIndex(year = currentGastosYear) {
    const today = new Date()
    return Number(year) === today.getFullYear() ? today.getMonth() : 0
}

// Importe de un cargo. Si no está guardado, se usa el del último mes cobrado,
// que es el que refleja el precio actual cuando la suscripción sube o baja.
function getMensualidadCargo(row) {
    if (String(row.importe || "").trim()) {
        return parseEuroNumber(row.importe)
    }

    const charged = getMensualidadChargedMonths(row)
    return charged.length ? charged[charged.length - 1].amount : 0
}

// Coste mensual equivalente: el importe del cargo repartido entre los meses
// que abarca su frecuencia (en una mensual coincide con el importe por cargo).
//
// Una pausada cuesta cero. Lo que no se va a cobrar no puede seguir sumando en
// el total de la tabla ni en la media del año: era justo lo que hacía parecer
// que se gastaban 100 € al mes en suscripciones cuando dos estaban paradas.
function getMensualidadMonthlyCost(row) {
    if (!row.activa) {
        return 0
    }

    return getMensualidadCargo(row) / getMensualidadFrecuencia(row.frecuencia).meses
}

// Importe del cargo tal y como se escribe en una celda, para rellenar meses.
function getMensualidadImporteTexto(row) {
    if (String(row.importe || "").trim()) {
        return formatCellEuroValue(row.importe)
    }

    const charged = getMensualidadChargedMonths(row)
    return charged.length ? formatCellEuroValue(row.meses[charged[charged.length - 1].key]) : ""
}

function getMensualidadChargedMonths(row) {
    return GASTOS_MONTHS.map((month, index) => ({
        ...month,
        index,
        amount: parseEuroNumber(row.meses?.[month.key] || "")
    })).filter((month) => month.amount !== 0)
}

function getMensualidadAnnualCost(row) {
    return GASTOS_MONTHS.reduce((sum, month) => sum + parseEuroNumber(row.meses?.[month.key] || ""), 0)
}

// Los cargos del año, uno por mes con importe: cuándo se cobra cada uno y
// cuánto. De aquí salen el próximo cobro y el calendario, así que el día por mes
// se resuelve en un único sitio.
function getMensualidadCargos(row, year = currentGastosYear) {
    const yearNumber = Number(year)
    if (!Number.isInteger(yearNumber)) {
        return []
    }

    return getMensualidadChargedMonths(row).map((month) => {
        const dia = getMensualidadDiaMes(row, month.key)
        return {
            ...month,
            dia,
            // Sin día definido el cargo se ordena como si fuera el 1, pero el
            // calendario lo saca aparte en vez de fingir una fecha exacta.
            sinDia: !dia,
            date: buildMensualidadDate(yearNumber, month.index, Number(dia || 1))
        }
    })
}

// Próxima renovación dentro del año mostrado (o el primer cargo si el año no es el actual).
function getMensualidadNextCharge(row, year = currentGastosYear) {
    const cargos = getMensualidadCargos(row, year)
    if (!cargos.length) {
        return null
    }

    const today = getGastosToday()
    const upcoming = cargos.find((cargo) => cargo.date >= today)
    const date = (upcoming || cargos[0]).date
    const daysLeft = Math.round((date - today) / 86400000)

    return { date, daysLeft, isPast: !upcoming }
}

// Mes a partir del cual una pausa deja de contar. En el año en curso es el mes
// actual, salvo que su cargo ya se haya pasado por el banco: lo que ya se pagó
// no se borra. En un año pasado no queda nada por delante; en uno futuro, todo.
function getMensualidadPauseIndex(row, year = currentGastosYear) {
    const today = getGastosToday()
    const yearNumber = Number(year)

    if (!Number.isInteger(yearNumber) || yearNumber > today.getFullYear()) {
        return 0
    }

    if (yearNumber < today.getFullYear()) {
        return GASTOS_MONTHS.length
    }

    const monthIndex = today.getMonth()
    const dia = Number(getMensualidadDiaMes(row, GASTOS_MONTHS[monthIndex].key) || 0)
    const yaCobrado = dia > 0 && buildMensualidadDate(yearNumber, monthIndex, dia) <= today

    return yaCobrado ? monthIndex + 1 : monthIndex
}

// Pausar no es solo una etiqueta: se vacían los importes de los meses que ya no
// se van a cobrar. Esos importes son lo que leen la tabla anual, Métricas y
// Ahorro, así que dejarlos puestos seguiría contando un gasto que no existe.
function pauseMensualidad(row) {
    const from = getMensualidadPauseIndex(row)
    const meses = { ...row.meses }

    GASTOS_MONTHS.forEach((month, index) => {
        if (index >= from) {
            meses[month.key] = ""
        }
    })

    return { ...row, activa: false, meses }
}

// Reactivar devuelve los cargos desde el mes en curso. La fase se cuenta desde
// el primer cargo que quedó en el año para que una trimestral no se descoloque
// al volver.
function resumeMensualidad(row) {
    const from = getMensualidadPauseIndex(row)
    const value = getMensualidadImporteTexto(row)
    const step = getMensualidadFrecuencia(row.frecuencia).meses
    const charged = getMensualidadChargedMonths(row)
    const phase = charged.length ? charged[0].index : from
    const meses = { ...row.meses }

    if (value) {
        GASTOS_MONTHS.forEach((month, index) => {
            if (index >= from && index >= phase && (index - phase) % step === 0) {
                meses[month.key] = value
            }
        })
    }

    return { ...row, activa: true, meses }
}

/**
 * Mes del primer cargo en otro año, siguiendo la cadencia del último cargo.
 *
 * Todas las frecuencias dividen a 12, así que la fase dentro del año se repite
 * cada año y basta el módulo: una trimestral cobrada en noviembre vuelve en
 * febrero, sea el año siguiente o tres después.
 *
 * Args:
 *     row: Mensualidad normalizada del año de origen.
 *
 * Returns:
 *     Índice (0-11) del mes en que empieza a cobrarse; 0 si no tenía cargos.
 */
function getMensualidadInicioEnOtroAnio(row) {
    const charged = getMensualidadChargedMonths(row)
    if (!charged.length) {
        return 0
    }
    const step = getMensualidadFrecuencia(row.frecuencia).meses
    return (charged[charged.length - 1].index + step) % GASTOS_MONTHS.length
}

/**
 * Copia de una mensualidad lista para otro año.
 *
 * Se conservan nombre, importe, frecuencia, día, cuenta, nota y estado. Las
 * excepciones por mes (otro día u otra cuenta en un mes concreto) no pasan:
 * eran de ese año, no de la suscripción. Una pausada sigue pausada y sin
 * cargos, para poder reactivarla sin volver a escribirla.
 *
 * Args:
 *     rawRow: Mensualidad tal como viene del año de origen.
 *
 * Returns:
 *     Fila con la forma que guarda el formulario de mensualidades.
 */
function copiarMensualidadParaOtroAnio(rawRow) {
    const row = normalizeMensualidad(rawRow)
    const importeTexto = row.activa ? getMensualidadImporteTexto(row) : ""
    return {
        nombre: row.nombre,
        importe: row.importe,
        frecuencia: row.frecuencia,
        diaCobro: row.diaCobro,
        diasCobro: {},
        activa: row.activa,
        nota: row.nota,
        cuenta: row.cuenta,
        cuentasCobro: {},
        meses: computeMensualidadMeses(importeTexto, row.frecuencia, getMensualidadInicioEnOtroAnio(row))
    }
}

/**
 * Mensualidades de otro año que faltan en las de destino.
 *
 * El nombre identifica la mensualidad (es único por año en la base de datos),
 * así que las que ya existen en destino se saltan en vez de duplicarse.
 *
 * Args:
 *     origen: Mensualidades del año del que se copia.
 *     destino: Mensualidades que ya tiene el año al que se copia.
 *
 * Returns:
 *     Objeto con `nuevas` (filas a añadir) y `omitidas` (cuántas ya estaban).
 */
function getMensualidadesParaCopiar(origen, destino) {
    const existentes = new Set((destino || []).map((row) => normalizeComparableGastoText(row?.nombre || "")))
    const nuevas = []
    let omitidas = 0
    ;(origen || []).forEach((row) => {
        const clave = normalizeComparableGastoText(row?.nombre || "")
        // Las cuotas financiadas ya las genera el servidor en cada año.
        if (!clave || row?.financiacionId) {
            return
        }
        if (existentes.has(clave)) {
            omitidas += 1
            return
        }
        existentes.add(clave)
        nuevas.push(copiarMensualidadParaOtroAnio(row))
    })
    return { nuevas, omitidas }
}

/**
 * Año del que copiar las mensualidades: el anterior más cercano y, si no hay
 * ninguno anterior, el posterior más cercano.
 *
 * Args:
 *     destino: Año al que se copia.
 *     years: Años que existen.
 *
 * Returns:
 *     El año de origen como texto, o null si no hay otro año.
 */
function getAnioOrigenMensualidades(destino, years) {
    const destinoNum = Number(destino)
    const otros = (years || []).map(Number).filter((year) => Number.isInteger(year) && year !== destinoNum)
    const anteriores = otros.filter((year) => year < destinoNum)
    if (anteriores.length) {
        return String(Math.max(...anteriores))
    }
    return otros.length ? String(Math.min(...otros)) : null
}

function formatMensualidadDate(date) {
    return `${date.getDate()} ${GASTOS_MONTHS[date.getMonth()].label.toLowerCase()}`
}

// DD-MM-AAAA, el mismo formato con el que se escriben las fechas de los
// movimientos de gastos, para que un CSV de cargos se pegue al lado sin traducir.
function formatGastoCargoDate(date) {
    const day = String(date.getDate()).padStart(2, "0")
    const month = String(date.getMonth() + 1).padStart(2, "0")
    return `${day}-${month}-${date.getFullYear()}`
}

// Las mensualidades se agrupan en la tabla anual y en Métricas bajo esta categoría.
const MENSUALIDADES_CATEGORIA = "Mensualidades"
const MENSUALIDADES_CATEGORIA_NORM = "mensualidades"

// Total del mes para la categoría: las mensualidades más, si existiera, los
// movimientos sueltos etiquetados como "Mensualidades".
function getMensualidadesCategoryTotal(monthKey, expenseTotals) {
    const fromMensualidades = (currentGastosData?.mensualidades || []).reduce(
        (sum, row) => sum + parseEuroNumber(row.meses?.[monthKey] || ""),
        0
    )

    const taggedType = getAvailableGastosTypes().find(
        (type) => normalizeComparableGastoText(type) === MENSUALIDADES_CATEGORIA_NORM
    )

    return fromMensualidades + (taggedType ? expenseTotals?.[taggedType]?.[monthKey] || 0 : 0)
}

function isGastoTipoHidden(type) {
    const hidden = window._gastosHiddenTipos || []
    return hidden.includes(normalizeComparableGastoText(type))
}

async function persistGastosMensualidadesCollapsed(collapsed) {
    const hidden = collapsed ? ["Mensualidades"] : []
    window._gastosHiddenMensualidades = hidden
    try {
        await fetch("/api/settings", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ gastosHiddenMensualidades: hidden })
        })
    } catch (e) {
        console.error("No se pudo guardar el estado de mensualidades:", e)
    }
}

async function persistGastosMostrarPausadas(mostrar) {
    window._gastosMostrarPausadas = mostrar
    try {
        await fetch("/api/settings", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ gastosMostrarPausadas: mostrar })
        })
    } catch (e) {
        console.error("No se pudo guardar la visibilidad de mensualidades pausadas:", e)
    }
}

async function toggleGastoTipoVisibility(type) {
    const hidden = Array.isArray(window._gastosHiddenTipos) ? [...window._gastosHiddenTipos] : []
    const norm = normalizeComparableGastoText(type)
    const idx = hidden.indexOf(norm)
    if (idx >= 0) {
        hidden.splice(idx, 1)
    } else {
        hidden.push(norm)
    }
    window._gastosHiddenTipos = hidden
    try {
        await fetch("/api/settings", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ gastosHiddenTipos: hidden })
        })
    } catch (e) {
        console.error("No se pudo guardar visibilidad de gasto:", e)
    }
}

function sanitizeGastoTypeLabel(value) {
    return String(value || "")
        .trim()
        .replace(/\s+/g, " ")
}

function normalizeComparableGastoText(value) {
    return String(value || "")
        .trim()
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
}

function escapeGastosHtml(value) {
    // Alias del escapeHtml común (js/core/dom.js). Había una copia por
    // módulo y no todas escapaban las comillas, que es lo que importa en
    // un atributo value="…".
    return escapeHtml(value)
}

function ensureGastosDataShape(data) {
    if (!data || typeof data !== "object") {
        return data
    }

    const mergedTypes = []
    const pushMergedType = (value) => {
        const label = sanitizeGastoTypeLabel(value)
        if (!label) {
            return
        }

        if (mergedTypes.some((type) => normalizeComparableGastoText(type) === normalizeComparableGastoText(label))) {
            return
        }

        mergedTypes.push(label)
    }

    ;(Array.isArray(data.gastosTipos) ? data.gastosTipos : []).forEach(pushMergedType)
    ;(Array.isArray(data.customTypes) ? data.customTypes : []).forEach(pushMergedType)

    Object.values(data.months || {}).forEach((monthData) => {
        ;(monthData?.rows || []).forEach((row) => pushMergedType(row?.tipo || ""))
    })

    data.gastosTipos = mergedTypes
    delete data.customTypes

    return data
}

function getAvailableGastosTypes() {
    return Array.isArray(sharedGastosTypes) ? sharedGastosTypes : []
}

function closeGastosCreateModal() {
    document.getElementById("gastosCreateModalOverlay")?.remove()

    if (gastosModalKeyHandler) {
        document.removeEventListener("keydown", gastosModalKeyHandler)
        gastosModalKeyHandler = null
    }
}

function openGastosCreateModal({
    title,
    bodyHtml,
    onSubmit,
    onReady,
    submitLabel = "Guardar",
    modalClass = "",
    dosColumnas = false
}) {
    closeGastosCreateModal()

    const overlay = document.createElement("div")
    overlay.id = "gastosCreateModalOverlay"
    overlay.className = "modalOverlay"

    const modal = document.createElement("div")
    modal.className = `assetModal gastosCreateModal${modalClass ? ` ${modalClass}` : ""}`
    modal.setAttribute("role", "dialog")
    modal.setAttribute("aria-modal", "true")
    modal.setAttribute("aria-labelledby", "gastosCreateModalTitle")

    modal.innerHTML = `
        <h3 class="assetModalTitle" id="gastosCreateModalTitle">${escapeGastosHtml(title)}</h3>
        <div class="gastosCreateModalBody">${bodyHtml}</div>
        <p class="gastosCreateModalFeedback hidden" id="gastosCreateModalFeedback"></p>
        <div class="assetModalActions gastosCreateModalActions">
            <button type="button" class="cancelButton" id="gastosCreateModalCancelBtn">Cancelar</button>
            <button type="button" class="primaryButton" id="gastosCreateModalSaveBtn" data-no-autohide="true">${escapeGastosHtml(submitLabel)}</button>
        </div>
    `

    const setFeedback = (message = "", isError = false) => {
        const feedback = modal.querySelector("#gastosCreateModalFeedback")
        if (!feedback) {
            return
        }

        feedback.textContent = message
        feedback.classList.toggle("hidden", !message)
        feedback.classList.toggle("error", Boolean(message && isError))
    }

    modal.querySelector("#gastosCreateModalCancelBtn")?.addEventListener("click", closeGastosCreateModal)
    let guardando = false
    modal.querySelector("#gastosCreateModalSaveBtn")?.addEventListener("click", async () => {
        // Un segundo clic mientras se guarda crearía otra fila igual.
        if (guardando) return
        guardando = true
        const getValue = (id) => modal.querySelector(`#${id}`)?.value ?? ""

        try {
            const shouldClose = await onSubmit({ getValue, setFeedback, modal })
            if (shouldClose !== false) {
                closeGastosCreateModal()
            }
        } catch (error) {
            console.error(error)
            setFeedback("No se pudo guardar.", true)
        } finally {
            guardando = false
        }
    })

    // Antes de montar el popup, para que los desplegables se creen ya en su casilla.
    if (dosColumnas) {
        ponerModalEnDosColumnas(modal.querySelector(".gastosCreateModalBody"))
    }

    overlay.appendChild(modal)
    document.body.appendChild(overlay)

    gastosModalKeyHandler = (event) => {
        if (event.key === "Escape") {
            closeGastosCreateModal()
        }
    }
    document.addEventListener("keydown", gastosModalKeyHandler)

    onReady?.(modal)

    modal.querySelector("input, select")?.focus()
}

function openGastoTypeModal() {
    openGastosCreateModal({
        title: "Añadir gasto",
        bodyHtml: `
            <label class="assetModalLabel" for="gastosTipoModalInput">Nombre del gasto</label>
            <input id="gastosTipoModalInput" class="assetModalInput" type="text" placeholder="Ej: Comidas/Cenas o Transporte">
        `,
        submitLabel: "Guardar",
        onSubmit: async ({ getValue, setFeedback }) => {
            const label = sanitizeGastoTypeLabel(getValue("gastosTipoModalInput"))

            if (!label) {
                setFeedback("Introduce un nombre para el gasto.", true)
                return false
            }

            syncGastosDataFromTables()
            sharedGastosTypes.push(label)
            sharedGastosTypes = dedupeGastosTypes(sharedGastosTypes)
            await persistSharedGastosTypes()
            renderCurrentGastosView()
            return true
        }
    })
}

function openMensualidadModal() {
    openMensualidadFormModal(-1)
}

function buildMensualidadFormHtml(row) {
    const frecuenciaOptions = MENSUALIDAD_FRECUENCIAS.map(
        (f) => `<option value="${f.key}"${f.key === row.frecuencia ? " selected" : ""}>${f.label}</option>`
    ).join("")

    const diaOptions = Array.from({ length: 31 }, (_, i) => i + 1)
        .map((day) => `<option value="${day}"${String(day) === row.diaCobro ? " selected" : ""}>Día ${day}</option>`)
        .join("")

    const diaPlaceholder = row.diaCobro ? `Día ${row.diaCobro}` : "Día"

    const monthsHtml = GASTOS_MONTHS.map(
        (month) => `
        <div class="mensMonthField">
            <label class="mensMonthLabel" for="gastosMensualidad-${month.key}">${month.label}</label>
            <input id="gastosMensualidad-${month.key}" class="assetModalInput mensMonthInput" data-mens-month="${month.key}"
                   type="text" inputmode="decimal" value="${escapeGastosHtml(row.meses?.[month.key] || "")}" placeholder="—">
            <input class="assetModalInput mensMonthDayInput" data-mens-day="${month.key}" type="text"
                   inputmode="numeric" maxlength="2" aria-label="Día de cobro de ${month.label}"
                   value="${escapeGastosHtml(row.diasCobro?.[month.key] || "")}" placeholder="${escapeGastosHtml(diaPlaceholder)}">
            ${buildMensualidadMesCuentaSelect(month, row.cuentasCobro?.[month.key] || "", row.cuenta || "")}
        </div>
    `
    ).join("")

    return `
        <div class="mensFormGrid">
            <div class="gastosCreateModalField mensFormFieldWide">
                <label class="assetModalLabel" for="gastosMensualidadNombre">Nombre del servicio</label>
                <input id="gastosMensualidadNombre" class="assetModalInput" type="text"
                       value="${escapeGastosHtml(row.nombre || "")}" placeholder="Ej: Alquiler, Spotify o Gimnasio">
            </div>
            <div class="gastosCreateModalField">
                <label class="assetModalLabel" for="gastosMensualidadImporte">Importe por cargo</label>
                <input id="gastosMensualidadImporte" class="assetModalInput" type="text" inputmode="decimal"
                       value="${escapeGastosHtml(row.importe || "")}" placeholder="0,00 €">
            </div>
            <div class="gastosCreateModalField">
                <label class="assetModalLabel" for="gastosMensualidadFrecuencia">Frecuencia</label>
                <select id="gastosMensualidadFrecuencia" class="assetModalSelect">${frecuenciaOptions}</select>
            </div>
            <div class="gastosCreateModalField">
                <label class="assetModalLabel" for="gastosMensualidadDia">Día de renovación</label>
                <select id="gastosMensualidadDia" class="assetModalSelect">
                    <option value="">Sin definir</option>
                    ${diaOptions}
                </select>
            </div>
            <div class="gastosCreateModalField">
                <label class="assetModalLabel" for="gastosMensualidadEstado">Estado</label>
                <select id="gastosMensualidadEstado" class="assetModalSelect">
                    <option value="activa"${row.activa ? " selected" : ""}>Activa</option>
                    <option value="pausada"${row.activa ? "" : " selected"}>Pausada</option>
                </select>
            </div>
            <div class="gastosCreateModalField mensFormFieldWide">
                <label class="assetModalLabel" for="gastosMensualidadCuenta">Se cobra de</label>
                ${construirSelectorCuenta("gastosMensualidadCuenta", row.cuenta || "")}
            </div>
            <div class="gastosCreateModalField mensFormFieldWide">
                <label class="assetModalLabel" for="gastosMensualidadNota">Nota</label>
                <input id="gastosMensualidadNota" class="assetModalInput" type="text"
                       value="${escapeGastosHtml(row.nota || "")}" placeholder="Opcional: plan, forma de pago…">
            </div>
        </div>

        <p class="mensFormPreview" id="gastosMensualidadPreview"></p>

        <div class="mensFormMonths">
            <div class="mensFormMonthsHead">
                <span class="mensFormMonthsTitle">Importes por mes</span>
                <button type="button" class="mensGhostBtn" id="gastosMensualidadRecalcBtn">Recalcular desde el importe</button>
            </div>
            <p class="mensFormMonthsHint">Se rellenan solos con el importe y la frecuencia. Edita un mes para ajustarlo a mano. El primer recuadro pequeño es el día de cobro de ese mes (vacío = el día de renovación) y el segundo, la cuenta con la que se cobra (por defecto, la cuenta base).</p>
            <div class="mensMonthsGrid mensMonthsGridDays">${monthsHtml}</div>
        </div>
    `
}

function bindMensualidadFormModal(modal, { autoFill, startIndex }) {
    const importeInput = modal.querySelector("#gastosMensualidadImporte")
    const frecuenciaSelect = modal.querySelector("#gastosMensualidadFrecuencia")
    const diaSelect = modal.querySelector("#gastosMensualidadDia")
    const estadoSelect = modal.querySelector("#gastosMensualidadEstado")
    const preview = modal.querySelector("#gastosMensualidadPreview")
    const monthInputs = [...modal.querySelectorAll("[data-mens-month]")]
    const dayInputs = [...modal.querySelectorAll("[data-mens-day]")]

    const readMeses = () => Object.fromEntries(monthInputs.map((input) => [input.dataset.mensMonth, input.value]))
    const readDias = () =>
        normalizeMensualidadDias(Object.fromEntries(dayInputs.map((input) => [input.dataset.mensDay, input.value])))

    // Fila a medio escribir, para lo que necesita saber cuándo cae el cargo de
    // un mes sin esperar a que se guarde.
    const readFormRow = () => ({
        importe: importeInput.value,
        frecuencia: frecuenciaSelect.value,
        diaCobro: normalizeMensualidadDia(diaSelect.value),
        diasCobro: readDias(),
        meses: readMeses()
    })

    const updatePreview = () => {
        const meses = readMeses()
        const total = GASTOS_MONTHS.reduce((sum, month) => sum + parseEuroNumber(meses[month.key] || ""), 0)
        const cargos = GASTOS_MONTHS.filter((month) => parseEuroNumber(meses[month.key] || "") !== 0).length

        if (!cargos) {
            preview.textContent =
                estadoSelect.value === "pausada"
                    ? "Pausada: no queda ningún cargo por cobrar este año."
                    : "Sin cargos configurados este año."
            return
        }

        const dia = normalizeMensualidadDia(diaSelect.value)
        const diaText = dia ? ` · se renueva el día ${dia}` : ""
        const excepciones = Object.keys(readDias()).length
        const excepcionesText = excepciones ? ` · ${excepciones} mes${excepciones === 1 ? "" : "es"} con otro día` : ""
        preview.textContent = `${cargos} ${cargos === 1 ? "cargo" : "cargos"} en ${currentGastosYear} · ${formatEuro(total)} al año · ${formatEuro(total / 12)} al mes de media${diaText}${excepcionesText}`
    }

    // El día por defecto se ve como marca de agua en cada mes, así que se
    // refresca al cambiarlo: es lo que se cobra donde no hay excepción.
    const updateDayPlaceholders = () => {
        const dia = normalizeMensualidadDia(diaSelect.value)
        dayInputs.forEach((input) => {
            input.placeholder = dia ? `Día ${dia}` : "Día"
        })
    }

    const refillMonths = ({ force = false, from = 0 } = {}) => {
        const computed = computeMensualidadMeses(importeInput.value, frecuenciaSelect.value, startIndex)
        monthInputs.forEach((input, index) => {
            if (index < from || (!force && input.dataset.mensDirty === "true")) {
                return
            }
            input.value = computed[input.dataset.mensMonth]
            delete input.dataset.mensDirty
        })
        updatePreview()
    }

    // Pausar desde el formulario hace lo mismo que pausar desde la tabla: vacía
    // los cargos que ya no se van a cobrar, a la vista y sin sorpresas.
    const applyEstado = () => {
        const from = getMensualidadPauseIndex(readFormRow())

        if (estadoSelect.value === "pausada") {
            monthInputs.forEach((input, index) => {
                if (index >= from) {
                    input.value = ""
                    delete input.dataset.mensDirty
                }
            })
            updatePreview()
            return
        }

        refillMonths({ force: true, from })
    }

    monthInputs.forEach((input) => {
        if (!autoFill && input.value.trim()) {
            input.dataset.mensDirty = "true"
        }
        input.addEventListener("input", () => {
            input.dataset.mensDirty = "true"
            updatePreview()
        })
        input.addEventListener("blur", () => {
            input.value = input.value.trim() ? formatCellEuroValue(input.value) : ""
            updatePreview()
        })
    })

    dayInputs.forEach((input) => {
        input.addEventListener("input", () => {
            input.value = input.value.replace(/[^0-9]/g, "").slice(0, 2)
            updatePreview()
        })
        input.addEventListener("blur", () => {
            input.value = normalizeMensualidadDia(input.value)
            updatePreview()
        })
    })

    importeInput.addEventListener("input", () => refillMonths())
    frecuenciaSelect.addEventListener("change", () => refillMonths())
    diaSelect.addEventListener("change", () => {
        updateDayPlaceholders()
        updatePreview()
    })
    // La etiqueta «Base · X» de cada mes sigue a la cuenta base del formulario.
    modal.querySelector("#gastosMensualidadCuenta")?.addEventListener("change", (event) => {
        const nombre = escapeGastosHtml(nombreDeCuenta(event.target.value))
        modal.querySelectorAll("[data-mens-base-option]").forEach((option) => {
            option.innerHTML = `Base · ${nombre}`
        })
    })
    estadoSelect.addEventListener("change", applyEstado)
    modal.querySelector("#gastosMensualidadRecalcBtn")?.addEventListener("click", () => refillMonths({ force: true }))

    updateDayPlaceholders()

    if (autoFill) {
        refillMonths()
    } else {
        updatePreview()
    }
}

function openMensualidadFormModal(rowIndex = -1) {
    const isEdit = rowIndex >= 0
    const existing = isEdit ? currentGastosData?.mensualidades?.[rowIndex] : null

    if (isEdit && !existing) {
        return
    }

    const row = normalizeMensualidad(existing || {})
    // Al editar se respeta el mes en el que ya empezaban los cargos, para que
    // "Recalcular desde el importe" no invente cobros anteriores al alta.
    const charged = getMensualidadChargedMonths(row)
    const startIndex = charged.length ? charged[0].index : getMensualidadDefaultStartIndex()

    openGastosCreateModal({
        title: isEdit ? "Editar mensualidad" : "Nueva mensualidad",
        modalClass: "gastosCreateModalWide mensFormModal",
        bodyHtml: buildMensualidadFormHtml(row),
        submitLabel: isEdit ? "Guardar cambios" : "Añadir mensualidad",
        onReady: (modal) => bindMensualidadFormModal(modal, { autoFill: !isEdit, startIndex }),
        onSubmit: async ({ getValue, setFeedback, modal }) => {
            const nombre = sanitizeGastoTypeLabel(getValue("gastosMensualidadNombre"))
            const meses = Object.fromEntries(
                [...modal.querySelectorAll("[data-mens-month]")].map((input) => {
                    const rawValue = String(input.value).trim()
                    return [input.dataset.mensMonth, rawValue ? formatCellEuroValue(rawValue) : ""]
                })
            )
            const hasAnyAmount = GASTOS_MONTHS.some((month) => parseEuroNumber(meses[month.key]) !== 0)

            if (!nombre) {
                setFeedback("Introduce el nombre del servicio.", true)
                return false
            }

            // El nombre identifica la mensualidad en la base de datos: no puede repetirse.
            const isDuplicate = (currentGastosData?.mensualidades || []).some(
                (item, index) =>
                    index !== rowIndex &&
                    normalizeComparableGastoText(item?.nombre || "") === normalizeComparableGastoText(nombre)
            )

            if (isDuplicate) {
                setFeedback("Ya existe una mensualidad con ese nombre.", true)
                return false
            }

            if (!hasAnyAmount) {
                setFeedback("Introduce un importe o rellena al menos un mes.", true)
                return false
            }

            const importeRaw = String(getValue("gastosMensualidadImporte")).trim()
            const diaCobro = normalizeMensualidadDia(getValue("gastosMensualidadDia"))
            // Solo se guardan los meses que se salen del día por defecto:
            // repetirlo en los otros once sería un dato que nadie ha escrito y
            // que dejaría de seguir al día general si se cambia.
            const diasCobro = Object.fromEntries(
                Object.entries(
                    normalizeMensualidadDias(
                        Object.fromEntries(
                            [...modal.querySelectorAll("[data-mens-day]")].map((input) => [
                                input.dataset.mensDay,
                                input.value
                            ])
                        )
                    )
                ).filter(([, dia]) => dia !== diaCobro)
            )
            // Como los días: solo los meses que se salen de la cuenta base. La
            // bancaria es el vacío en la base y «banco» en un mes.
            const cuentaBase = String(getValue("gastosMensualidadCuenta") || "").trim()
            const cuentasCobro = normalizeMensualidadCuentas(
                Object.fromEntries(
                    [...modal.querySelectorAll("[data-mens-account]")].map((select) => [
                        select.dataset.mensAccount,
                        select.value
                    ])
                )
            )
            Object.keys(cuentasCobro).forEach((month) => {
                if (cuentasCobro[month] === (cuentaBase || "banco")) {
                    delete cuentasCobro[month]
                }
            })
            const nextRow = {
                nombre,
                importe: importeRaw ? formatCellEuroValue(importeRaw) : "",
                frecuencia: getMensualidadFrecuencia(getValue("gastosMensualidadFrecuencia")).key,
                diaCobro,
                diasCobro,
                activa: getValue("gastosMensualidadEstado") !== "pausada",
                nota: String(getValue("gastosMensualidadNota")).trim(),
                // La cuenta bancaria es el vacío; las demás, su identificador.
                cuenta: cuentaBase,
                cuentasCobro,
                meses
            }

            syncGastosDataFromTables()

            if (isEdit) {
                currentGastosData.mensualidades[rowIndex] = nextRow
            } else {
                currentGastosData.mensualidades.push(nextRow)
            }

            renderCurrentGastosView()
            await persistCurrentGastosData()
            return true
        }
    })
}

function closeGastoDetailModal() {
    document.getElementById("gastosDetailModalOverlay")?.remove()
    if (gastosDetailKeyHandler) {
        document.removeEventListener("keydown", gastosDetailKeyHandler)
        gastosDetailKeyHandler = null
    }
}

// Detalle de un gasto del mes. Lee de la propia fila (dataset) y no del índice:
// la tabla se pinta ordenada por fecha y el índice puede no coincidir con el
// orden de los datos hasta que se sincronizan.
function openGastoDetailModal(rowElement) {
    closeGastosCreateModal()
    closeGastoDetailModal()

    const rowIndex = Number(rowElement.dataset.rowIndex)
    const nota = String(rowElement.dataset.nota || "").trim()
    const cantidad = rowElement.dataset.cantidad ? formatCellEuroValue(rowElement.dataset.cantidad) : ""

    // Un gasto fraccionado enseña además el total pagado y quién devolvió qué.
    // La «parte de otros» se localiza por contenido, como en la edición.
    const monthRows = currentGastosData?.months?.[currentGastosMonth]?.rows || []
    const filaPropia = {
        fecha: rowElement.dataset.fecha || "",
        nombre: rowElement.dataset.nombre || "",
        cuenta: rowElement.dataset.cuenta || ""
    }
    const indiceOtros = buscarFilaParteOtros(monthRows, filaPropia)
    const otros = indiceOtros >= 0 ? monthRows[indiceOtros] : null
    const fraccionadoHtml = otros
        ? `
            <div class="movDetailItem"><dt>Total pagado</dt><dd>${escapeGastosHtml(formatEuro((importeEnCentimos(cantidad) + importeEnCentimos(otros.cantidad)) / 100))}</dd></div>
            <div class="movDetailItem"><dt>Te devuelven</dt><dd class="movDetailAmountPos">${escapeGastosHtml(formatCellEuroValue(otros.cantidad))}</dd></div>
        `
        : ""

    const overlay = document.createElement("div")
    overlay.id = "gastosDetailModalOverlay"
    overlay.className = "modalOverlay"

    const modal = document.createElement("div")
    modal.className = "assetModal movDetailModal"
    modal.setAttribute("role", "dialog")
    modal.setAttribute("aria-modal", "true")
    modal.setAttribute("aria-labelledby", "gastosDetailModalTitle")
    modal.innerHTML = `
        <h3 class="assetModalTitle" id="gastosDetailModalTitle">Detalle del gasto</h3>
        <dl class="movDetailList">
            <div class="movDetailItem"><dt>Fecha</dt><dd>${escapeGastosHtml(rowElement.dataset.fecha || "—")}</dd></div>
            <div class="movDetailItem"><dt>Concepto</dt><dd>${escapeGastosHtml(rowElement.dataset.nombre || "—")}</dd></div>
            <div class="movDetailItem"><dt>Tipo</dt><dd>${escapeGastosHtml(rowElement.dataset.tipo || "—")}</dd></div>
            <div class="movDetailItem"><dt>Pagado con</dt><dd>${escapeGastosHtml(nombreDeCuenta(rowElement.dataset.cuenta || ""))}</dd></div>
            ${fraccionadoHtml}
            <div class="movDetailItem"><dt>${otros ? "Tu parte" : "Cantidad"}</dt><dd class="movDetailAmount">${escapeGastosHtml(cantidad || "—")}</dd></div>
        </dl>
        ${otros ? '<div class="movDetailCharges" id="gastosDetailDevoluciones"><span class="movDetailNoteLabel">Devoluciones</span><p class="movDetailChargesEmpty">Cargando…</p></div>' : ""}
        <div class="movDetailNote${nota ? "" : " movDetailNoteEmpty"}">
            <span class="movDetailNoteLabel">Nota</span>
            <p class="movDetailNoteText">${nota ? escapeGastosHtml(nota) : "Sin nota"}</p>
        </div>
        <div class="assetModalActions">
            <button type="button" class="cancelButton" id="gastosDetailCloseBtn">Cerrar</button>
            <button type="button" class="primaryButton" id="gastosDetailEditBtn">Editar</button>
        </div>
    `

    modal.querySelector("#gastosDetailCloseBtn")?.addEventListener("click", closeGastoDetailModal)
    modal.querySelector("#gastosDetailEditBtn")?.addEventListener("click", () => {
        closeGastoDetailModal()
        openGastoMovementModal(rowIndex)
    })

    overlay.appendChild(modal)
    document.body.appendChild(overlay)

    gastosDetailKeyHandler = (event) => {
        if (event.key === "Escape") {
            closeGastoDetailModal()
        }
    }
    document.addEventListener("keydown", gastosDetailKeyHandler)
    modal.querySelector("#gastosDetailCloseBtn")?.focus()

    if (otros) {
        rellenarDevolucionesDelDetalle(modal, filaPropia)
    }
}

/** Lista «quién devolvió qué, y a qué cuenta» de un gasto fraccionado. */
function htmlDevolucionesDetalle(devoluciones) {
    if (!devoluciones.length) {
        return '<span class="movDetailNoteLabel">Devoluciones</span><p class="movDetailChargesEmpty">Sin ingresos de devoluciones registrados.</p>'
    }

    const items = devoluciones
        .map(
            (devolucion) => `
            <li class="movDetailCharge">
                <span>${escapeGastosHtml(devolucion.nombre || "Sin nombre")}</span>
                <span class="movDetailChargeAccount">${escapeGastosHtml(nombreDeCuenta(devolucion.cuenta))}</span>
                <span class="movDetailChargeAmount">${escapeGastosHtml(formatCellEuroValue(devolucion.cantidad))}</span>
            </li>`
        )
        .join("")
    return `
        <span class="movDetailNoteLabel">Devoluciones (${devoluciones.length})</span>
        <ul class="movDetailChargesList">${items}</ul>
    `
}

async function rellenarDevolucionesDelDetalle(modal, filaPropia) {
    const bloque = modal.querySelector("#gastosDetailDevoluciones")
    if (!bloque) return

    try {
        const devoluciones = await leerDevolucionesGuardadas(
            currentGastosYear,
            currentGastosMonth,
            filaPropia.fecha,
            conceptoFraccionado(filaPropia.nombre)
        )
        // El usuario pudo cerrar el detalle mientras llegaba la respuesta.
        if (bloque.isConnected) bloque.innerHTML = htmlDevolucionesDetalle(devoluciones)
    } catch (error) {
        console.error("No se pudieron leer las devoluciones:", error)
        if (bloque.isConnected) {
            bloque.innerHTML =
                '<span class="movDetailNoteLabel">Devoluciones</span><p class="movDetailChargesEmpty">No se pudieron cargar.</p>'
        }
    }
}

/**
 * Lista de los cargos del año de una mensualidad para su popup de detalle.
 *
 * Cada cargo lleva su fecha real (con el día de ese mes, que puede ser una
 * excepción) y la cuenta con la que se cobra ese mes. Lo ya pasado se apaga y
 * el próximo se resalta, igual que en la tabla.
 *
 * Args:
 *     row: Mensualidad normalizada.
 *
 * Returns:
 *     HTML del bloque «Cargos de <año>».
 */
function buildMensualidadDetailCargosHtml(row) {
    const cargos = getMensualidadCargos(row)
    const today = getGastosToday()
    const nextCargo = cargos.find((cargo) => cargo.date >= today)

    const itemsHtml = cargos
        .map((cargo) => {
            const classes = ["movDetailCharge"]
            if (cargo === nextCargo) {
                classes.push("movDetailChargeNext")
            } else if (cargo.date < today) {
                classes.push("movDetailChargeDone")
            }
            const fecha = cargo.sinDia ? cargo.label : formatMensualidadDate(cargo.date)
            const cuenta = nombreDeCuenta(row.cuentasCobro?.[cargo.key] || row.cuenta)
            return `
                <li class="${classes.join(" ")}">
                    <span class="movDetailChargeDate">${escapeGastosHtml(fecha)}</span>
                    <span class="movDetailChargeAccount">${escapeGastosHtml(cuenta)}</span>
                    <span class="movDetailChargeAmount">${formatEuro(cargo.amount)}</span>
                </li>
            `
        })
        .join("")

    return `
        <div class="movDetailCharges">
            <span class="movDetailNoteLabel">Cargos de ${escapeGastosHtml(currentGastosYear)} (${cargos.length})</span>
            ${
                cargos.length
                    ? `<ul class="movDetailChargesList">${itemsHtml}</ul>`
                    : '<p class="movDetailChargesEmpty">Sin cargos este año.</p>'
            }
        </div>
    `
}

/**
 * Abre el popup con el detalle de una mensualidad al pulsar su fila.
 *
 * Args:
 *     index: Posición de la mensualidad en `currentGastosData.mensualidades`.
 */
function openMensualidadDetailModal(index) {
    const rawRow = currentGastosData?.mensualidades?.[index]
    if (!rawRow) {
        return
    }

    closeGastosCreateModal()
    closeGastoDetailModal()

    const row = normalizeMensualidad(rawRow)
    const frecuencia = getMensualidadFrecuencia(row.frecuencia)
    const cargo = getMensualidadCargo(row)
    const next = getMensualidadNextCharge(row)
    const nextText =
        next && !next.isPast
            ? `${formatMensualidadDate(next.date)} (${next.daysLeft === 0 ? "hoy" : `en ${next.daysLeft} d`})`
            : "—"
    const nota = row.nota.trim()

    const overlay = document.createElement("div")
    overlay.id = "gastosDetailModalOverlay"
    overlay.className = "modalOverlay"

    const modal = document.createElement("div")
    modal.className = "assetModal movDetailModal movDetailModalWide"
    modal.setAttribute("role", "dialog")
    modal.setAttribute("aria-modal", "true")
    modal.setAttribute("aria-labelledby", "gastosDetailModalTitle")
    modal.innerHTML = `
        <h3 class="assetModalTitle" id="gastosDetailModalTitle">${escapeGastosHtml(row.nombre || "Mensualidad")}</h3>
        <dl class="movDetailList">
            <div class="movDetailItem"><dt>Cuenta</dt><dd>${escapeGastosHtml(nombreDeCuenta(row.cuenta))}</dd></div>
            <div class="movDetailItem"><dt>Importe</dt><dd class="movDetailAmount">${cargo ? formatEuro(cargo) : "—"}</dd></div>
            <div class="movDetailItem"><dt>Frecuencia</dt><dd>${escapeGastosHtml(frecuencia.short)}</dd></div>
            <div class="movDetailItem"><dt>Renovación</dt><dd>${row.diaCobro ? `Día ${escapeGastosHtml(row.diaCobro)}` : "—"}</dd></div>
            <div class="movDetailItem"><dt>Próximo cobro</dt><dd>${escapeGastosHtml(nextText)}</dd></div>
            <div class="movDetailItem"><dt>Estado</dt><dd>${row.activa ? "Activa" : "Pausada"}</dd></div>
            <div class="movDetailItem"><dt>Coste mensual</dt><dd>${row.activa ? formatEuro(getMensualidadMonthlyCost(row)) : "—"}</dd></div>
            <div class="movDetailItem"><dt>Coste ${escapeGastosHtml(currentGastosYear)}</dt><dd>${formatEuro(getMensualidadAnnualCost(row))}</dd></div>
            <div class="movDetailItem"><dt>Empieza en</dt><dd>${escapeGastosHtml(GASTOS_MONTHS.find((month) => month.key === row.mesInicio)?.label || "—")}</dd></div>
        </dl>
        ${buildMensualidadDetailCargosHtml(row)}
        <div class="movDetailNote${nota ? "" : " movDetailNoteEmpty"}">
            <span class="movDetailNoteLabel">Nota</span>
            <p class="movDetailNoteText">${nota ? escapeGastosHtml(nota) : "Sin nota"}</p>
        </div>
        <div class="assetModalActions">
            <button type="button" class="cancelButton" id="gastosDetailCloseBtn">Cerrar</button>
            <button type="button" class="primaryButton" id="gastosDetailEditBtn">Editar</button>
        </div>
    `

    modal.querySelector("#gastosDetailCloseBtn")?.addEventListener("click", closeGastoDetailModal)
    modal.querySelector("#gastosDetailEditBtn")?.addEventListener("click", () => {
        closeGastoDetailModal()
        openMensualidadFormModal(index)
    })

    overlay.appendChild(modal)
    document.body.appendChild(overlay)

    gastosDetailKeyHandler = (event) => {
        if (event.key === "Escape") {
            closeGastoDetailModal()
        }
    }
    document.addEventListener("keydown", gastosDetailKeyHandler)
    modal.querySelector("#gastosDetailCloseBtn")?.focus()
}

// --- Conceptos frecuentes ---
//
// El concepto es texto libre: si cada vez se escribe distinto («Amazon»,
// «amazon.es», «Compra Amazon»), el desglose por concepto de Métricas no puede
// agruparlos. Sugerir los que ya se usan en el mismo tipo hace que se repitan
// escritos igual.

/** Conceptos que se ofrecen en la lista desplegable al escribir. */
const MAX_CONCEPTOS_SUGERIDOS = 30

/** Conceptos que se muestran como botones bajo el campo, sin escribir nada. */
const MAX_CONCEPTOS_A_LA_VISTA = 6

/**
 * Conceptos más repetidos entre los gastos del año, opcionalmente de un tipo.
 *
 * Se agrupan sin distinguir mayúsculas ni tildes y se devuelve la primera
 * forma escrita de cada uno. La fila «parte de otros» de un gasto fraccionado
 * repite el concepto con un sufijo y no cuenta.
 *
 * @param {object} meses Mapa mes -> { rows } de los gastos del año.
 * @param {string} [tipo] Tipo de gasto; vacío para todos.
 * @param {number} [limite] Número máximo de conceptos devueltos.
 * @returns {string[]} Conceptos de más a menos usados (empate: orden alfabético).
 * @example
 * conceptosFrecuentes(currentGastosData.months, "Compras") // ["Amazon", "Mercadona"]
 */
function conceptosFrecuentes(meses, tipo = "", limite = MAX_CONCEPTOS_SUGERIDOS) {
    return conceptosFrecuentesConVeces(meses, tipo, limite).map((entrada) => entrada.concepto)
}

/**
 * Igual que conceptosFrecuentes, pero con las veces que se ha usado cada uno.
 *
 * @param {object} meses Mapa mes -> { rows } de los gastos del año.
 * @param {string} [tipo] Tipo de gasto; vacío para todos.
 * @param {number} [limite] Número máximo de conceptos devueltos.
 * @returns {{concepto: string, veces: number}[]} De más a menos usados.
 */
function conceptosFrecuentesConVeces(meses, tipo = "", limite = MAX_CONCEPTOS_SUGERIDOS) {
    const tipoBuscado = normalizeComparableGastoText(tipo)
    const conteo = new Map()

    Object.values(meses || {}).forEach((mes) => {
        ;(mes?.rows || []).forEach((row) => {
            const concepto = sanitizeGastoTypeLabel(row?.nombre)
            if (!concepto || esFilaParteOtros(row)) return
            if (tipoBuscado && normalizeComparableGastoText(row.tipo) !== tipoBuscado) return

            const clave = normalizeComparableGastoText(concepto)
            const entrada = conteo.get(clave)
            if (entrada) {
                entrada.veces += 1
            } else {
                conteo.set(clave, { concepto, veces: 1 })
            }
        })
    })

    return [...conteo.values()]
        .sort((a, b) => b.veces - a.veces || a.concepto.localeCompare(b.concepto, "es"))
        .slice(0, Math.max(0, limite))
}

/**
 * Filtra los conceptos sugeridos por lo que se lleva escrito (sin mayúsculas ni
 * tildes). Si lo escrito ya es exactamente uno de ellos, no queda nada que sugerir.
 *
 * @param {{concepto: string, veces: number}[]} conceptos Sugerencias del tipo.
 * @param {string} texto Lo escrito en el campo.
 * @returns {{concepto: string, veces: number}[]}
 */
function filtrarConceptosSugeridos(conceptos, texto) {
    const consulta = normalizeComparableGastoText(texto)
    if (!consulta) return conceptos
    if (conceptos.some((entrada) => normalizeComparableGastoText(entrada.concepto) === consulta)) return []
    return conceptos.filter((entrada) => normalizeComparableGastoText(entrada.concepto).includes(consulta))
}

/** Texto «1 vez» / «N veces». */
function textoVecesConcepto(veces) {
    return veces === 1 ? "1 vez" : `${veces} veces`
}

/**
 * Añade al campo de concepto de un formulario las sugerencias del tipo elegido:
 * un desplegable al escribir y los más usados como botones debajo. Se
 * recalculan al cambiar el tipo.
 *
 * @param {HTMLElement} modal Popup ya montado.
 * @param {string} inputId Id del campo de concepto.
 * @param {string} selectId Id del desplegable de tipo.
 * @returns {void}
 */
function activarSugerenciasConcepto(modal, inputId, selectId) {
    const input = modal.querySelector(`#${inputId}`)
    if (!input) return
    const select = modal.querySelector(`#${selectId}`)
    const obtenerConceptos = () => conceptosFrecuentesConVeces(currentGastosData?.months, select?.value || "")

    const wrap = montarComboConcepto(input, obtenerConceptos)
    const botones = document.createElement("div")
    botones.className = "gastosConceptoSugerencias"
    wrap.after(botones)

    const pintarBotones = () => pintarBotonesConcepto(botones, obtenerConceptos(), input.value)
    botones.addEventListener("click", (event) => {
        const boton = event.target.closest("[data-concepto]")
        if (!boton) return
        input.value = boton.dataset.concepto
        pintarBotones()
    })
    input.addEventListener("input", pintarBotones)
    select?.addEventListener("change", pintarBotones)
    pintarBotones()
}

/**
 * Pinta los conceptos más usados como botones, marcando el que coincide con lo escrito.
 *
 * @param {HTMLElement} contenedor Caja de los botones.
 * @param {{concepto: string, veces: number}[]} conceptos Sugerencias del tipo.
 * @param {string} textoActual Lo escrito en el campo de concepto.
 * @returns {void}
 */
function pintarBotonesConcepto(contenedor, conceptos, textoActual) {
    const actual = normalizeComparableGastoText(textoActual)
    contenedor.replaceChildren(
        ...conceptos.slice(0, MAX_CONCEPTOS_A_LA_VISTA).map(({ concepto, veces }) => {
            const boton = document.createElement("button")
            boton.type = "button"
            boton.className = "gastosConceptoSugerencia"
            boton.classList.toggle("active", normalizeComparableGastoText(concepto) === actual)
            boton.dataset.concepto = concepto
            boton.title = textoVecesConcepto(veces)
            const nombre = document.createElement("span")
            nombre.className = "gastosConceptoSugerenciaNombre"
            nombre.textContent = concepto
            const contador = document.createElement("span")
            contador.className = "gastosConceptoSugerenciaVeces"
            contador.textContent = String(veces)
            boton.append(nombre, contador)
            return boton
        })
    )
    contenedor.hidden = !conceptos.length
}

/**
 * Convierte el campo de concepto en un desplegable editable con el aspecto de
 * los desplegables de la aplicación (csMenu): lista las sugerencias filtradas
 * por lo que se teclea y deja escribir uno nuevo.
 *
 * El menú cuelga de body, como los de _buildCustomSelect, para que el scroll
 * del popup no lo recorte; se registra con _csTrigger/_csClose para que el
 * cierre global y la limpieza de menús huérfanos lo traten como a los demás.
 *
 * @param {HTMLInputElement} input Campo de concepto.
 * @param {() => {concepto: string, veces: number}[]} obtenerConceptos Sugerencias actuales.
 * @returns {HTMLElement} Envoltorio del campo.
 */
function montarComboConcepto(input, obtenerConceptos) {
    const wrap = document.createElement("div")
    wrap.className = "gastosConceptoCombo"
    input.before(wrap)
    wrap.appendChild(input)
    input.setAttribute("autocomplete", "off")
    input.setAttribute("role", "combobox")
    input.setAttribute("aria-expanded", "false")

    const flecha = document.createElement("button")
    flecha.type = "button"
    flecha.className = "gastosConceptoFlecha"
    flecha.tabIndex = -1
    flecha.setAttribute("aria-label", "Ver conceptos usados")
    flecha.textContent = "▾"
    wrap.appendChild(flecha)

    let menu = null
    let opciones = []
    let activa = -1

    const cerrar = () => {
        menu?.remove()
        menu = null
        activa = -1
        wrap.classList.remove("gastosConceptoComboOpen")
        input.setAttribute("aria-expanded", "false")
    }

    const marcarActiva = (indice) => {
        if (!menu || !opciones.length) return
        activa = (indice + opciones.length) % opciones.length
        menu.querySelectorAll(".csOption").forEach((item, i) => item.classList.toggle("csActive", i === activa))
        menu.children[activa]?.scrollIntoView({ block: "nearest" })
    }

    const elegir = (indice) => {
        const opcion = opciones[indice]
        if (!opcion) return
        input.value = opcion.concepto
        input.dispatchEvent(new Event("input", { bubbles: true }))
        cerrar()
    }

    const abrir = () => {
        opciones = filtrarConceptosSugeridos(obtenerConceptos(), input.value)
        if (!opciones.length) {
            cerrar()
            return
        }
        if (!menu) {
            menu = document.createElement("div")
            menu.className = "csMenu csBodyMenu csOpen gastosConceptoMenu"
            menu.setAttribute("role", "listbox")
            menu._csTrigger = input
            menu._csClose = cerrar
            document.body.appendChild(menu)
        }
        menu.replaceChildren(...opciones.map((opcion, i) => crearOpcionConcepto(opcion, () => elegir(i))))
        activa = -1
        wrap.classList.add("gastosConceptoComboOpen")
        input.setAttribute("aria-expanded", "true")
        posicionarMenuConcepto(menu, input)
    }

    input.addEventListener("focus", abrir)
    input.addEventListener("input", () => (document.activeElement === input ? abrir() : null))
    input.addEventListener("blur", cerrar)
    flecha.addEventListener("mousedown", (event) => {
        // Sin preventDefault el botón se lleva el foco y el blur cierra el menú.
        event.preventDefault()
        if (menu) {
            cerrar()
        } else if (document.activeElement === input) {
            abrir()
        } else {
            input.focus()
        }
    })
    input.addEventListener("keydown", (event) => {
        if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault()
            if (!menu) abrir()
            marcarActiva(activa + (event.key === "ArrowDown" ? 1 : -1))
        } else if (event.key === "Enter" && menu && activa >= 0) {
            event.preventDefault()
            elegir(activa)
        } else if (event.key === "Escape" && menu) {
            // Que el Escape cierre solo el menú y no el popup entero.
            event.stopPropagation()
            cerrar()
        }
    })
    return wrap
}

/**
 * Una opción del desplegable de conceptos: el nombre y las veces usado.
 *
 * @param {{concepto: string, veces: number}} opcion Sugerencia.
 * @param {() => void} alElegir Acción al pulsarla.
 * @returns {HTMLElement}
 */
function crearOpcionConcepto({ concepto, veces }, alElegir) {
    const item = document.createElement("div")
    item.className = "csOption"
    item.setAttribute("role", "option")
    const nombre = document.createElement("span")
    nombre.className = "gastosConceptoMenuNombre"
    nombre.textContent = concepto
    const detalle = document.createElement("span")
    detalle.className = "gastosConceptoMenuVeces"
    detalle.textContent = textoVecesConcepto(veces)
    item.append(nombre, detalle)
    // mousedown y no click: con click el campo pierde el foco antes y el blur
    // cierra el menú sin que la opción llegue a elegirse.
    item.addEventListener("mousedown", (event) => {
        event.preventDefault()
        alElegir()
    })
    return item
}

/** Coloca el menú bajo el campo, o encima si abajo no cabe. */
function posicionarMenuConcepto(menu, input) {
    const rect = input.getBoundingClientRect()
    menu.style.left = `${Math.round(rect.left)}px`
    menu.style.width = `${Math.round(rect.width)}px`
    const alto = Math.min(menu.scrollHeight, 240)
    const cabeDebajo = window.innerHeight - rect.bottom - 8 >= alto
    menu.style.top = `${Math.round(cabeDebajo || rect.top < alto ? rect.bottom + 4 : rect.top - alto - 4)}px`
}

/**
 * Comprueba la fecha y el importe de un movimiento antes de guardarlo. La usan
 * los formularios de Gastos y de Ingresos.
 *
 * Una fecha de otro mes no es un error: hay cargos que se apuntan a propósito en
 * el mes al que corresponden. Se devuelve como `aviso` para que se confirme.
 *
 * @param {object} datos
 * @param {string} datos.fecha Fecha tecleada; vacía es válida.
 * @param {string} datos.cantidad Importe tecleado; vacío es válido.
 * @param {string} datos.year Año abierto en la pantalla.
 * @param {string} datos.month Clave del mes abierto ("enero"…).
 * @param {string} [datos.fechaOriginal] Al editar, la que tenía: si no cambia no se
 *     revisa, para poder corregir otros datos de una fila antigua.
 * @returns {{fecha: string, error?: string, aviso?: string}} La fecha en dd-mm-aaaa.
 */
function revisarMovimiento({ fecha, cantidad, year, month, fechaOriginal = "" }) {
    if (cantidad && parseDecimalStrict(cantidad) === null) {
        return { fecha, error: `«${cantidad}» no es un importe válido. Escríbelo así: 1234,56` }
    }
    if (!fecha || fecha === fechaOriginal) return { fecha }

    const europea = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(fecha)
    const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(fecha)
    if (!europea && !iso) return { fecha, error: "La fecha debe tener el formato dd-mm-aaaa." }

    const [dia, mes, anio] = (europea ? europea.slice(1) : iso.slice(1).reverse()).map(Number)
    const real = new Date(anio, mes - 1, dia)
    if (real.getFullYear() !== anio || real.getMonth() !== mes - 1 || real.getDate() !== dia) {
        return { fecha, error: `La fecha ${fecha} no existe.` }
    }

    const normalizada = `${String(dia).padStart(2, "0")}-${String(mes).padStart(2, "0")}-${anio}`
    if (String(anio) !== String(year) || GASTOS_MONTHS[mes - 1].key !== month) {
        return {
            fecha: normalizada,
            aviso: `La fecha ${normalizada} no es de ${month} de ${year}. Si es correcto, pulsa Guardar otra vez.`
        }
    }
    return { fecha: normalizada }
}

function openGastoMovementModal(rowIndex = -1) {
    const currentRows = currentGastosData?.months?.[currentGastosMonth]?.rows || []
    const isEdit = rowIndex >= 0
    const rowData = isEdit ? { ...currentRows[rowIndex] } : {}

    // Un gasto fraccionado se edita con su propio formulario (total y devoluciones).
    if (isEdit && buscarFilaParteOtros(currentRows, rowData) >= 0) {
        openGastoFraccionadoModal(rowIndex)
        return
    }

    const availableTypes = getAvailableGastosTypes()
    const typeOptions = availableTypes
        .map((type) => {
            const isSelected = normalizeComparableGastoText(rowData.tipo || "") === normalizeComparableGastoText(type)
            return `<option value="${escapeGastosHtml(type)}"${isSelected ? " selected" : ""}>${escapeGastosHtml(type)}</option>`
        })
        .join("")

    // La fecha de otro mes que ya se ha avisado: el segundo Guardar la acepta.
    let fechaAvisada = ""

    openGastosCreateModal({
        title: isEdit ? "Editar gasto" : "Añadir gasto",
        bodyHtml: `
            <label class="assetModalLabel" for="gastosMovimientoFecha">Fecha</label>
            <input id="gastosMovimientoFecha" class="assetModalInput" type="text" value="${escapeGastosHtml(rowData.fecha || "")}" placeholder="dd-mm-aaaa">

            <label class="assetModalLabel" for="gastosMovimientoNombre">Concepto</label>
            <input id="gastosMovimientoNombre" class="assetModalInput" type="text" value="${escapeGastosHtml(rowData.nombre || "")}" placeholder="Ej: Cena Mercadona">

            <label class="assetModalLabel" for="gastosMovimientoTipo">Tipo</label>
            <select id="gastosMovimientoTipo" class="assetModalSelect">
                <option value=""></option>
                ${typeOptions}
            </select>

            <label class="assetModalLabel" for="gastosMovimientoCuenta">Pagado con</label>
            ${construirSelectorCuenta("gastosMovimientoCuenta", rowData.cuenta || "")}

            <label class="assetModalLabel" for="gastosMovimientoCantidad">Cantidad</label>
            <input id="gastosMovimientoCantidad" class="assetModalInput" type="text" inputmode="decimal" value="${escapeGastosHtml(rowData.cantidad || "")}" placeholder="0,00">

            <label class="assetModalLabel" for="gastosMovimientoNota">Nota <span class="assetModalLabelHint">opcional</span></label>
            <textarea id="gastosMovimientoNota" class="assetModalInput movNotaInput" rows="3" maxlength="300" placeholder="Solo se ve al pulsar el gasto en la tabla">${escapeGastosHtml(rowData.nota || "")}</textarea>
        `,
        submitLabel: "Guardar",
        modalClass: "gastosCreateModalWide",
        dosColumnas: true,
        onReady: (modal) => activarSugerenciasConcepto(modal, "gastosMovimientoNombre", "gastosMovimientoTipo"),
        onSubmit: async ({ getValue, setFeedback }) => {
            const fechaRaw = String(getValue("gastosMovimientoFecha")).trim()
            const nombre = String(getValue("gastosMovimientoNombre")).trim()
            const tipo = normalizeGastoTipo(getValue("gastosMovimientoTipo"))
            // La cuenta bancaria es el vacío; las demás, su identificador.
            const cuenta = String(getValue("gastosMovimientoCuenta") || "")
            const cantidadRaw = String(getValue("gastosMovimientoCantidad")).trim()
            const cantidad = cantidadRaw ? formatCellEuroValue(cantidadRaw) : ""
            const nota = String(getValue("gastosMovimientoNota")).trim().slice(0, 300)

            if (!fechaRaw && !nombre && !tipo && !cantidad) {
                setFeedback("Introduce al menos un dato para el gasto.", true)
                return false
            }

            const revision = revisarMovimiento({
                fecha: fechaRaw,
                cantidad: cantidadRaw,
                year: currentGastosYear,
                month: currentGastosMonth,
                fechaOriginal: rowData.fecha
            })
            if (revision.error) {
                setFeedback(revision.error, true)
                return false
            }
            if (revision.aviso && fechaAvisada !== revision.fecha) {
                fechaAvisada = revision.fecha
                setFeedback(revision.aviso, true)
                return false
            }
            const fecha = revision.fecha

            // La sincronización reconstruye las filas en el orden de la tabla (que puede
            // estar ordenada) y descarta las vacías: el índice de antes ya no vale.
            // Se localiza la fila editada por su contenido original.
            const original = isEdit ? currentRows[rowIndex] : null
            syncGastosDataFromTables()
            if (!currentGastosData.months[currentGastosMonth]) {
                currentGastosData.months[currentGastosMonth] = { rows: [] }
            }

            const nextRow = {
                fecha,
                nombre,
                tipo,
                cantidad,
                nota,
                cuenta
            }

            const rowsNow = currentGastosData.months[currentGastosMonth].rows
            const editIndex = original
                ? rowsNow.findIndex(
                      (r) =>
                          (r.fecha || "") === (original.fecha || "") &&
                          (r.nombre || "") === (original.nombre || "") &&
                          normalizeGastoTipo(r.tipo || "") === normalizeGastoTipo(original.tipo || "") &&
                          (r.cantidad || "") === (original.cantidad || "") &&
                          (r.nota || "") === (original.nota || "") &&
                          (r.cuenta || "") === (original.cuenta || "")
                  )
                : -1

            if (editIndex >= 0) {
                rowsNow[editIndex] = nextRow
            } else {
                currentGastosData.months[currentGastosMonth].rows.push(nextRow)
            }

            renderCurrentGastosView()
            await persistCurrentGastosData()
            return true
        }
    })
}

// --- Gasto fraccionado ---
//
// Un pago compartido (90 € entre tres) cuesta 90 € a la cuenta con la que se paga,
// pero solo 30 € a la categoría. Una fila de gasto tiene una única cantidad, que
// sirve a la vez para el saldo y para la categoría, así que se registra en dos:
// tu parte en su categoría y lo adelantado en un tipo aparte. Lo que te devuelven
// entra como un ingreso por persona, en la cuenta donde llegó.

const TIPO_GASTO_FRACCIONADO = "Pagos fraccionados"

const SUFIJO_PARTE_OTROS = " (parte de otros)"
const CONCEPTO_FRACCIONADO_POR_DEFECTO = "Gasto fraccionado"

function conceptoFraccionado(nombre) {
    return String(nombre || "").trim() || CONCEPTO_FRACCIONADO_POR_DEFECTO
}

function mismoTipoGasto(a, b) {
    return normalizeComparableGastoText(a || "") === normalizeComparableGastoText(b || "")
}

/** Si la fila es la que guarda lo adelantado a los demás (la que no se enseña). */
function esFilaParteOtros(row) {
    return mismoTipoGasto(row?.tipo, TIPO_GASTO_FRACCIONADO) && String(row?.nombre || "").endsWith(SUFIJO_PARTE_OTROS)
}

/**
 * Índice de la fila «parte de otros» que acompaña a la fila propia `row`.
 *
 * No hay un id que las una (el esquema no lo tiene): se emparejan por concepto,
 * fecha y cuenta, que es como las crea construirFilasFraccionado.
 *
 * @param {object[]} rows Filas del mes.
 * @param {object} row Fila propia.
 * @returns {number} Índice en `rows`, o -1 si la fila no es de un gasto fraccionado.
 */
function buscarFilaParteOtros(rows, row) {
    if (!row || esFilaParteOtros(row)) return -1
    const nombre = conceptoFraccionado(row.nombre) + SUFIJO_PARTE_OTROS
    return rows.findIndex(
        (r) =>
            esFilaParteOtros(r) &&
            r.nombre === nombre &&
            (r.fecha || "") === (row.fecha || "") &&
            (r.cuenta || "") === (row.cuenta || "")
    )
}

/** Índices de las filas «parte de otros» que tienen fila propia: son las que se ocultan. */
function indicesParteOtrosOcultas(rows) {
    const ocultas = new Set()
    rows.forEach((row) => {
        const indice = buscarFilaParteOtros(rows, row)
        if (indice >= 0) ocultas.add(indice)
    })
    return ocultas
}

function mismaFilaGasto(a, b) {
    return ["fecha", "nombre", "tipo", "cantidad", "nota", "cuenta"].every(
        (campo) => (a[campo] || "") === (b[campo] || "")
    )
}

/** Sin paréntesis: el nombre de quien devuelve va entre ellos y se lee de vuelta al editar. */
function limpiarNombrePersona(persona) {
    return String(persona || "")
        .replace(/[()]/g, "")
        .trim()
        .slice(0, 40)
}

/** Concepto del ingreso de una devolución: «Devolución: Cena (Parte Antonio)». */
function nombreDevolucion(concepto, persona) {
    const nombre = limpiarNombrePersona(persona)
    return nombre ? `Devolución: ${concepto} (${nombre})` : `Devolución: ${concepto}`
}

/** Quién devolvió, leído del concepto de un ingreso de devolución ("" si no lleva nombre). */
function personaDeDevolucion(ingreso, concepto) {
    const base = `Devolución: ${concepto}`
    const resto = String(ingreso?.nombre || "").slice(base.length)
    return resto.startsWith(" (") && resto.endsWith(")") ? resto.slice(2, -1) : ""
}

function esDevolucionDe(ingreso, fecha, concepto) {
    const base = `Devolución: ${concepto}`
    const nombre = String(ingreso?.nombre || "")
    return (
        mismoTipoGasto(ingreso?.tipo, TIPO_GASTO_FRACCIONADO) &&
        (ingreso.fecha || "") === (fecha || "") &&
        (nombre === base || (nombre.startsWith(`${base} (`) && nombre.endsWith(")")))
    )
}

/**
 * Junta en un solo movimiento los dos gastos de un pago fraccionado.
 *
 * En el historial de una cuenta salían como dos pagos (tu parte y «parte de
 * otros») cuando en el banco fue uno solo. Se deja uno con la categoría de tu
 * parte y el total que salió de la cuenta, marcado con `fraccionado`. Una fila
 * «parte de otros» sin fila propia se deja como está.
 *
 * @param {object[]} movimientos Movimientos de una cuenta (`origen`, `nombre`, `fecha`, `contraparte`, `cantidad`).
 * @returns {object[]} Copia sin las filas «parte de otros» que se han absorbido.
 */
function unirGastosFraccionados(movimientos) {
    const gastos = movimientos.filter((m) => m.origen === "gasto")
    const absorbidos = new Set()
    const unidos = new Map()

    gastos
        .filter((m) => !esFilaParteOtros({ tipo: m.contraparte, nombre: m.nombre }))
        .forEach((propio) => {
            const nombre = conceptoFraccionado(propio.nombre) + SUFIJO_PARTE_OTROS
            const otro = gastos.find(
                (m) =>
                    !absorbidos.has(m) &&
                    esFilaParteOtros({ tipo: m.contraparte, nombre: m.nombre }) &&
                    m.nombre === nombre &&
                    m.fecha === propio.fecha
            )
            if (!otro) return
            absorbidos.add(otro)
            const total = (importeEnCentimos(propio.cantidad) + importeEnCentimos(otro.cantidad)) / 100
            unidos.set(propio, { ...propio, cantidad: formatEuro(total), fraccionado: true })
        })

    return movimientos.filter((m) => !absorbidos.has(m)).map((m) => unidos.get(m) || m)
}

function importeEnCentimos(valor) {
    return Math.round(parseEuroNumber(valor) * 100)
}

/**
 * Reparte un pago compartido entre lo que te toca a ti y lo que te devuelven.
 *
 * Trabaja en céntimos para que 100 - 33,33 - 33,33 no arrastre error de coma
 * flotante.
 *
 * @param {string} total Importe pagado, tal como lo escribió el usuario.
 * @param {string[]} devoluciones Importe de cada devolución.
 * @returns {{error: string}|{parte: number, devuelto: number, total: number}} Céntimos.
 */
function calcularRepartoFraccionado(total, devoluciones) {
    const totalCentimos = importeEnCentimos(total)
    const importes = devoluciones.map(importeEnCentimos).filter((importe) => importe > 0)

    if (totalCentimos <= 0) {
        return { error: "Introduce el total pagado." }
    }
    if (importes.length === 0) {
        return { error: "Añade al menos una devolución con su importe." }
    }

    const devuelto = importes.reduce((suma, importe) => suma + importe, 0)
    if (devuelto > totalCentimos) {
        return { error: "Lo devuelto no puede superar el total pagado." }
    }

    return { parte: totalCentimos - devuelto, devuelto, total: totalCentimos }
}

/**
 * Filas de gasto e ingreso que genera un pago fraccionado.
 *
 * @param {{fecha: string, nombre: string, tipo: string, cuenta: string, nota: string,
 *          total: string, devoluciones: {cantidad: string, cuenta: string}[]}} datos
 * @returns {{error: string}|{gastos: object[], ingresos: object[]}}
 */
function construirFilasFraccionado(datos) {
    const reparto = calcularRepartoFraccionado(
        datos.total,
        datos.devoluciones.map((devolucion) => devolucion.cantidad)
    )
    if (reparto.error) {
        return reparto
    }

    const concepto = conceptoFraccionado(datos.nombre)

    // La fila propia se crea siempre, aunque te lo devuelvan todo (0 €): es la
    // única que se ve en la tabla y desde la que se edita o elimina el conjunto.
    const gastos = [
        {
            fecha: datos.fecha,
            nombre: concepto,
            tipo: datos.tipo,
            cantidad: formatEuro(reparto.parte / 100),
            nota: datos.nota,
            cuenta: datos.cuenta
        }
    ]
    gastos.push({
        fecha: datos.fecha,
        nombre: concepto + SUFIJO_PARTE_OTROS,
        tipo: TIPO_GASTO_FRACCIONADO,
        cantidad: formatEuro(reparto.devuelto / 100),
        nota: datos.nota,
        cuenta: datos.cuenta
    })

    const ingresos = datos.devoluciones
        .filter((devolucion) => importeEnCentimos(devolucion.cantidad) > 0)
        .map((devolucion) => ({
            fecha: datos.fecha,
            nombre: nombreDevolucion(concepto, devolucion.nombre),
            tipo: TIPO_GASTO_FRACCIONADO,
            cantidad: formatEuro(importeEnCentimos(devolucion.cantidad) / 100),
            nota: "",
            cuenta: devolucion.cuenta
        }))

    return { gastos, ingresos }
}

/**
 * Cambia las filas de ingreso de un mes sin pasar por la pantalla de Ingresos.
 *
 * Lee el año, aplica `transformar` y guarda con la revisión leída: si otra
 * pestaña lo cambió entre medias el servidor responde 409 y el error sube, en
 * vez de pisar nada.
 *
 * @param {string} year Año del ingreso.
 * @param {string} month Clave del mes ("enero"...).
 * @param {(filas: object[]) => object[]} transformar Recibe las filas del mes y devuelve las nuevas.
 * @throws {ApiError} Si falla la lectura o el guardado.
 */
async function modificarIngresosDelMes(year, month, transformar) {
    const ruta = `/api/ingresos/${encodeURIComponent(year)}`
    let datos
    try {
        datos = await Api.get(ruta)
    } catch (error) {
        if (error?.status !== 404) throw error
        // Año de ingresos sin crear: se crea vacío y se vuelve a leer para tener su revisión.
        await Api.post("/api/ingresos", { year })
        datos = await Api.get(ruta)
    }

    const meses = datos.months || {}
    const filasDelMes = Array.isArray(meses[month]?.rows) ? meses[month].rows : []
    meses[month] = { rows: transformar(filasDelMes) }
    await Api.post(ruta, { ...datos, months: meses })
}

async function anadirIngresosAlMes(year, month, filas) {
    await modificarIngresosDelMes(year, month, (existentes) => [...existentes, ...filas])
}

/**
 * Ingresos de las devoluciones de un gasto fraccionado, tal como se guardaron.
 *
 * Lectura pura: un año de ingresos que no existe es «sin devoluciones», no se crea.
 *
 * @returns {Promise<{cantidad: string, cuenta: string}[]>}
 * @throws {ApiError} Si la lectura falla por otra causa que un año inexistente.
 */
async function leerDevolucionesGuardadas(year, month, fecha, concepto) {
    let datos
    try {
        datos = await Api.get(`/api/ingresos/${encodeURIComponent(year)}`)
    } catch (error) {
        if (error?.status === 404) return []
        throw error
    }
    const filas = Array.isArray(datos?.months?.[month]?.rows) ? datos.months[month].rows : []
    return filas
        .filter((ingreso) => esDevolucionDe(ingreso, fecha, concepto))
        .map((ingreso) => ({
            nombre: personaDeDevolucion(ingreso, concepto),
            cantidad: ingreso.cantidad || "",
            cuenta: ingreso.cuenta || ""
        }))
}

async function quitarDevolucionesGuardadas(year, month, fecha, concepto) {
    await modificarIngresosDelMes(year, month, (existentes) =>
        existentes.filter((ingreso) => !esDevolucionDe(ingreso, fecha, concepto))
    )
}

// Primer paso de «Añadir gasto»: elegir entre un gasto normal y uno fraccionado.
// Usa el id del popup de gastos para que abrir el siguiente lo cierre solo.
function openGastoElegirTipoModal() {
    closeGastosCreateModal()

    const overlay = document.createElement("div")
    overlay.id = "gastosCreateModalOverlay"
    overlay.className = "modalOverlay"

    const modal = document.createElement("div")
    modal.className = "assetModal gastosCreateModal gastosElegirModal"
    modal.setAttribute("role", "dialog")
    modal.setAttribute("aria-modal", "true")
    modal.setAttribute("aria-labelledby", "gastosElegirTipoTitle")
    modal.setAttribute("aria-describedby", "gastosElegirTipoSubtitulo")
    modal.innerHTML = `
        <h3 class="assetModalTitle" id="gastosElegirTipoTitle">Añadir gasto</h3>
        <p class="gastosElegirSubtitulo" id="gastosElegirTipoSubtitulo">¿Lo pagas tú solo o lo compartes?</p>
        <div class="gastosElegirOpciones">
            <button type="button" class="gastosElegirOpcion" id="gastosElegirNormalBtn" data-no-autohide="true">
                <span class="gastosElegirIcono">${iconoHtml("Billete")}</span>
                <span class="gastosElegirTexto">
                    <strong class="gastosElegirNombre">Gasto normal</strong>
                    <span class="gastosElegirDescripcion">Un pago que asumes entero, con su tipo y su cuenta.</span>
                    <span class="gastosElegirEjemplo">Ej: la compra del súper</span>
                </span>
            </button>
            <button type="button" class="gastosElegirOpcion" id="gastosElegirFraccionadoBtn" data-no-autohide="true">
                <span class="gastosElegirIcono">${iconoHtml("Usuario")}</span>
                <span class="gastosElegirTexto">
                    <strong class="gastosElegirNombre">Gasto fraccionado</strong>
                    <span class="gastosElegirDescripcion">Pagas el total y otros te devuelven su parte a las cuentas que elijas.</span>
                    <span class="gastosElegirEjemplo">Ej: una cena entre tres</span>
                </span>
            </button>
        </div>
        <div class="assetModalActions gastosElegirAcciones">
            <button type="button" class="cancelButton" id="gastosElegirCancelarBtn">Cancelar</button>
        </div>
    `

    modal.querySelector("#gastosElegirNormalBtn").addEventListener("click", () => openGastoMovementModal())
    modal.querySelector("#gastosElegirFraccionadoBtn").addEventListener("click", () => openGastoFraccionadoModal())
    modal.querySelector("#gastosElegirCancelarBtn").addEventListener("click", closeGastosCreateModal)

    overlay.appendChild(modal)
    document.body.appendChild(overlay)

    gastosModalKeyHandler = (event) => {
        if (event.key === "Escape") {
            closeGastosCreateModal()
        }
    }
    document.addEventListener("keydown", gastosModalKeyHandler)
    modal.querySelector("#gastosElegirNormalBtn").focus()
}

function htmlDevolucionFraccionado(indice, devolucion = {}) {
    return `
        <div class="fraccionadoDevolucion">
            <input class="assetModalInput fraccionadoNombre" type="text" maxlength="40"
                   placeholder="Nombre (ej: Parte Antonio)" aria-label="Nombre de quien devuelve" value="${escapeGastosHtml(devolucion.nombre || "")}">
            <input class="assetModalInput fraccionadoImporte" type="text" inputmode="decimal"
                   placeholder="0,00" aria-label="Importe devuelto" value="${escapeGastosHtml(devolucion.cantidad || "")}">
            ${construirSelectorCuenta(`gastosFraccionadoCuenta${indice}`, devolucion.cuenta || "")}
            <button type="button" class="cancelButton fraccionadoQuitar" aria-label="Quitar devolución">Quitar</button>
        </div>
    `
}

function leerDevolucionesFraccionado(modal) {
    return [...modal.querySelectorAll(".fraccionadoDevolucion")].map((fila) => ({
        nombre: fila.querySelector(".fraccionadoNombre")?.value ?? "",
        cantidad: fila.querySelector(".fraccionadoImporte")?.value ?? "",
        cuenta: fila.querySelector("select")?.value ?? ""
    }))
}

/**
 * Formulario del gasto fraccionado, para crearlo o para editar uno existente.
 *
 * Al editar se parte de la fila propia (`rowIndex`): su «parte de otros» y los
 * ingresos de las devoluciones se localizan y, al guardar, se sustituyen por los
 * nuevos. Si los ingresos no se pueden leer se aborta: guardar sin ellos
 * dejaría los antiguos duplicados.
 *
 * @param {number} rowIndex Índice de la fila propia en los datos del mes, o -1 para crear.
 */
async function openGastoFraccionadoModal(rowIndex = -1) {
    const isEdit = rowIndex >= 0
    const filasMes = currentGastosData?.months?.[currentGastosMonth]?.rows || []
    const propia = isEdit ? { ...filasMes[rowIndex] } : {}
    const indiceOtros = isEdit ? buscarFilaParteOtros(filasMes, propia) : -1
    const otros = indiceOtros >= 0 ? { ...filasMes[indiceOtros] } : null
    let devolucionesIniciales = []

    if (isEdit && otros) {
        try {
            devolucionesIniciales = await leerDevolucionesGuardadas(
                currentGastosYear,
                currentGastosMonth,
                propia.fecha,
                conceptoFraccionado(propia.nombre)
            )
        } catch (error) {
            showError("No se pudieron leer las devoluciones de este gasto", error)
            return
        }
    }

    const totalInicial = otros
        ? formatEuro((importeEnCentimos(propia.cantidad) + importeEnCentimos(otros.cantidad)) / 100)
        : ""
    const tipoOpciones = getAvailableGastosTypes()
        .filter((tipo) => !mismoTipoGasto(tipo, TIPO_GASTO_FRACCIONADO))
        .map(
            (tipo) =>
                `<option value="${escapeGastosHtml(tipo)}"${mismoTipoGasto(tipo, propia.tipo) ? " selected" : ""}>${escapeGastosHtml(tipo)}</option>`
        )
        .join("")
    let contadorDevoluciones = 0
    let fechaAvisada = ""

    openGastosCreateModal({
        title: isEdit ? "Editar gasto fraccionado" : "Añadir gasto fraccionado",
        bodyHtml: `
            <label class="assetModalLabel" for="gastosFraccionadoFecha">Fecha</label>
            <input id="gastosFraccionadoFecha" class="assetModalInput" type="text" placeholder="dd-mm-aaaa" value="${escapeGastosHtml(propia.fecha || "")}">

            <label class="assetModalLabel" for="gastosFraccionadoNombre">Concepto</label>
            <input id="gastosFraccionadoNombre" class="assetModalInput" type="text" placeholder="Ej: Cena de cumpleaños" value="${escapeGastosHtml(propia.nombre || "")}">

            <label class="assetModalLabel" for="gastosFraccionadoTipo">Tipo (para tu parte)</label>
            <select id="gastosFraccionadoTipo" class="assetModalSelect">
                <option value=""></option>
                ${tipoOpciones}
            </select>

            <label class="assetModalLabel" for="gastosFraccionadoCuenta">Pagado con</label>
            ${construirSelectorCuenta("gastosFraccionadoCuenta", propia.cuenta || "")}

            <label class="assetModalLabel" for="gastosFraccionadoTotal">Total pagado</label>
            <input id="gastosFraccionadoTotal" class="assetModalInput" type="text" inputmode="decimal" placeholder="0,00" value="${escapeGastosHtml(totalInicial)}">

            <span class="assetModalLabel">Lo que te devuelven</span>
            <div id="gastosFraccionadoDevoluciones" class="fraccionadoDevoluciones"></div>
            <button type="button" class="cancelButton" id="gastosFraccionadoAnadir">Añadir devolución</button>
            <p class="assetModalLabelHint" id="gastosFraccionadoResumen"></p>

            <label class="assetModalLabel" for="gastosFraccionadoNota">Nota <span class="assetModalLabelHint">opcional</span></label>
            <textarea id="gastosFraccionadoNota" class="assetModalInput movNotaInput" rows="2" maxlength="300">${escapeGastosHtml(propia.nota || "")}</textarea>
        `,
        submitLabel: "Guardar",
        modalClass: "gastosCreateModalWide",
        onReady: (modal) => {
            activarSugerenciasConcepto(modal, "gastosFraccionadoNombre", "gastosFraccionadoTipo")
            const lista = modal.querySelector("#gastosFraccionadoDevoluciones")
            const resumen = modal.querySelector("#gastosFraccionadoResumen")

            const actualizarResumen = () => {
                const reparto = calcularRepartoFraccionado(
                    modal.querySelector("#gastosFraccionadoTotal").value,
                    leerDevolucionesFraccionado(modal).map((devolucion) => devolucion.cantidad)
                )
                resumen.textContent = reparto.error
                    ? ""
                    : `Tu parte: ${formatEuro(reparto.parte / 100)} · Te devuelven: ${formatEuro(reparto.devuelto / 100)}`
            }

            const anadirDevolucion = (devolucion = {}) => {
                contadorDevoluciones += 1
                lista.insertAdjacentHTML("beforeend", htmlDevolucionFraccionado(contadorDevoluciones, devolucion))
            }

            modal.querySelector("#gastosFraccionadoAnadir").addEventListener("click", () => anadirDevolucion())
            lista.addEventListener("click", (event) => {
                const quitar = event.target.closest(".fraccionadoQuitar")
                if (!quitar) return
                quitar.closest(".fraccionadoDevolucion")?.remove()
                actualizarResumen()
            })
            modal.addEventListener("input", actualizarResumen)
            if (devolucionesIniciales.length) {
                devolucionesIniciales.forEach(anadirDevolucion)
            } else {
                anadirDevolucion()
            }
            actualizarResumen()
        },
        onSubmit: async ({ getValue, setFeedback, modal }) => {
            const fechaRaw = String(getValue("gastosFraccionadoFecha")).trim()
            const cantidadRaw = String(getValue("gastosFraccionadoTotal")).trim()
            const devoluciones = leerDevolucionesFraccionado(modal)
            const revision = revisarMovimiento({
                fecha: fechaRaw,
                cantidad: cantidadRaw,
                year: currentGastosYear,
                month: currentGastosMonth,
                fechaOriginal: propia.fecha
            })
            if (revision.error) {
                setFeedback(revision.error, true)
                return false
            }
            if (revision.aviso && fechaAvisada !== revision.fecha) {
                fechaAvisada = revision.fecha
                setFeedback(revision.aviso, true)
                return false
            }
            const fecha = revision.fecha
            const ilegible = devoluciones
                .map((devolucion) => revisarMovimiento({ fecha: "", cantidad: devolucion.cantidad.trim() }))
                .find((revisada) => revisada.error)
            if (ilegible) {
                setFeedback(ilegible.error, true)
                return false
            }

            const filas = construirFilasFraccionado({
                fecha,
                nombre: String(getValue("gastosFraccionadoNombre")).trim(),
                tipo: normalizeGastoTipo(getValue("gastosFraccionadoTipo")),
                cuenta: String(getValue("gastosFraccionadoCuenta") || ""),
                nota: String(getValue("gastosFraccionadoNota")).trim().slice(0, 300),
                total: cantidadRaw,
                devoluciones
            })

            if (filas.error) {
                setFeedback(filas.error, true)
                return false
            }

            syncGastosDataFromTables()
            if (!currentGastosData.months[currentGastosMonth]) {
                currentGastosData.months[currentGastosMonth] = { rows: [] }
            }
            const rowsNow = currentGastosData.months[currentGastosMonth].rows

            // Al editar, las filas antiguas se localizan por contenido (la sincronización
            // reordena y reconstruye las filas) y las nuevas ocupan el sitio de la propia.
            let posicion = rowsNow.length
            if (isEdit) {
                const indices = [propia, otros]
                    .filter(Boolean)
                    .map((vieja) => rowsNow.findIndex((r) => mismaFilaGasto(r, vieja)))
                    .filter((indice) => indice >= 0)
                    .sort((a, b) => b - a)
                posicion = indices.length ? indices[indices.length - 1] : rowsNow.length
                indices.forEach((indice) => rowsNow.splice(indice, 1))
            }
            rowsNow.splice(posicion, 0, ...filas.gastos)
            sharedGastosTypes = dedupeGastosTypes([...sharedGastosTypes, TIPO_GASTO_FRACCIONADO])

            renderCurrentGastosView()
            await persistCurrentGastosData()

            // Los gastos ya están guardados: si los ingresos fallan, se avisa en vez
            // de deshacer, y el usuario puede corregirlos a mano en Ingresos.
            try {
                const conceptoViejo = conceptoFraccionado(propia.nombre)
                await modificarIngresosDelMes(currentGastosYear, currentGastosMonth, (existentes) => [
                    ...(isEdit
                        ? existentes.filter((i) => !esDevolucionDe(i, propia.fecha, conceptoViejo))
                        : existentes),
                    ...filas.ingresos
                ])
            } catch (error) {
                showError("El gasto se guardó, pero no se pudieron añadir los ingresos de las devoluciones", error)
            }
            return true
        }
    })
}

// Acceso a la API vía Api.* (js/api.js): timeout, reintento de las lecturas,
// redirección al login si la sesión ha caducado y mensaje de error real del
// servidor en lugar de "HTTP 500: <html>…".

async function loadGastosYears() {
    const data = await Api.get("/api/gastos")
    return Array.isArray(data?.years) ? ordenarAniosRecientesPrimero(data.years) : []
}

async function loadGastosYear(year) {
    return await Api.get(`/api/gastos/${encodeURIComponent(year)}`)
}

async function loadSharedGastosTypes() {
    const data = await Api.get("/api/gastos-tipos")
    return Array.isArray(data?.types) ? data.types : []
}

async function saveSharedGastosTypes(types) {
    const data = await Api.post("/api/gastos-tipos", { types })
    return Array.isArray(data?.types) ? data.types : []
}

async function createGastosYear(year) {
    return await Api.post("/api/gastos", { year })
}

async function saveGastosYear(year, payload, options = {}) {
    // keepalive: el guardado al cerrar la pestaña debe sobrevivir a la
    // descarga de la página, así que va por fetch directo (Api usa
    // AbortController, incompatible con keepalive en ese escenario).
    if (options.keepalive) {
        const response = await fetch(`/api/gastos/${encodeURIComponent(year)}`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
            keepalive: true
        })
        if (!response.ok) {
            const error = new Error(`No se pudo guardar el año de gastos (HTTP ${response.status})`)
            error.status = response.status
            throw error
        }
        return await response.json().catch(() => null)
    }

    return await Api.post(`/api/gastos/${encodeURIComponent(year)}`, payload)
}

// Tras un guardado correcto: la revisión nueva y la base para la próxima fusión
// son las de lo que se acaba de mandar, no las de lo que haya ahora en pantalla
// (el usuario puede haber seguido editando mientras volvía la respuesta).
function anotarGuardadoGastos(enviado, respuesta) {
    if (!Number.isInteger(respuesta?.revision)) {
        return
    }
    enviado.revision = respuesta.revision
    gastosBaseSnapshot = enviado
    if (currentGastosData && currentGastosData.year === enviado.year) {
        currentGastosData.revision = respuesta.revision
    }
}

async function guardarGastosConRevision(options = {}) {
    const year = currentGastosYear
    const enviado = clonarDatosAnuales(currentGastosData)

    try {
        anotarGuardadoGastos(enviado, await saveGastosYear(year, enviado, options))
    } catch (error) {
        // Con keepalive la página puede estar cerrándose: no hay tiempo de
        // fusionar. La revisión no avanza, así que el próximo guardado volverá a
        // chocar y fusionará entonces; en el servidor no se ha borrado nada.
        if (error?.status !== 409 || options.keepalive) {
            throw error
        }

        const servidor = ensureGastosDataShape(await loadGastosYear(year))
        // Lo que hay ahora en pantalla, no lo enviado: el usuario puede haber
        // seguido editando mientras volvía el 409. Si cambió de año, se fusiona
        // lo enviado y no se toca el año que tiene abierto ahora.
        const sigueAbierto = currentGastosData?.year === year
        if (sigueAbierto) syncGastosDataFromTables()
        const local = sigueAbierto ? currentGastosData : enviado
        const fusionado = fusionarAnioTresVias(gastosBaseSnapshot, local, servidor, "mensualidades", "gastosTipos")
        gastosBaseSnapshot = clonarDatosAnuales(servidor)
        if (sigueAbierto) currentGastosData = fusionado

        const aEnviar = clonarDatosAnuales(fusionado)
        anotarGuardadoGastos(aEnviar, await saveGastosYear(year, aEnviar))
        if (sigueAbierto) renderCurrentGastosView()
        showToast("Este año había cambiado desde otro sitio (el Atajo, otra pestaña…). Se han combinado los cambios.", {
            type: "warning"
        })
    }
}

async function deleteGastosYearRequest(year) {
    return await Api.del(`/api/gastos/${encodeURIComponent(year)}`)
}

async function initGastosLogic({ soloMensualidades = false } = {}) {
    gastosSoloMensualidades = soloMensualidades
    gastosYears = await loadGastosYears()
    sharedGastosTypes = await loadSharedGastosTypes()
    await cargarCuentasDinero()
    currentGastosYear = gastosYears[0] || "2026"
    currentGastosMonth = "enero"
    currentGastosView = getGastosVistaPorDefecto()
    document.getElementById("gastosMensualidadesTabBtn")?.classList.toggle("hidden", soloMensualidades)
    mensualidadesFilter = "todas"
    mensualidadesSearch = ""
    mensualidadesTab = "tabla"
    mensCalendarSelection = null
    gastosMensualidadesCollapsed = (window._gastosHiddenMensualidades || []).includes("Mensualidades")
    gastosMostrarPausadas = Boolean(window._gastosMostrarPausadas)
    bindGastosPersistenceGuards()
    window.flushPendingPageChanges = flushGastosPendingChanges
    await renderGastosYear(currentGastosYear)
    bindGastosEvents()
    bindMensualidadesViewEvents()

    const annualBody = document.getElementById("gastosAnnualBody")
    const movementsBody = document.getElementById("gastosMovementsBody")

    if (annualBody && !annualBody.dataset.bound) {
        annualBody.dataset.bound = "true"
        annualBody.addEventListener("click", handleGastosAnnualDeleteClick)
        annualBody.addEventListener("click", handleGastosAnnualEditClick)
        annualBody.addEventListener("click", handleGastosEyeClick)
        annualBody.addEventListener("click", handleGastosMensualidadesToggleClick)
        annualBody.addEventListener("click", handleGastosAnnualMoveClick)
        annualBody.addEventListener("blur", handleGastosAnnualBlur, true)
    }

    if (movementsBody && !movementsBody.dataset.bound) {
        movementsBody.dataset.bound = "true"
        movementsBody.addEventListener("click", handleGastosMovementActionClick)
    }

    const gastosMovementsTable = document.querySelector(".gastosMovementsTable")
    if (gastosMovementsTable) bindTableSort(gastosMovementsTable, "gastos")
}

/**
 * Vista a la que vuelve la página al abrirse o al cambiar de año.
 *
 * Returns:
 *     "mensualidades" si se abrió desde su entrada del menú; "year" en Gastos.
 */
function getGastosVistaPorDefecto() {
    return gastosSoloMensualidades ? "mensualidades" : "year"
}

// El año que lo normal es crear: el actual si aún no existe y, si ya está, el
// siguiente al más reciente.
function getGastosAnioSugerido() {
    const actual = String(new Date().getFullYear())
    if (!gastosYears.includes(actual)) {
        return actual
    }
    return String(Math.max(...gastosYears.map(Number).filter(Number.isInteger)) + 1)
}

/**
 * Añade al año abierto las mensualidades de otro año que le falten y guarda.
 *
 * Args:
 *     origen: Año del que se copian.
 *
 * Returns:
 *     Lo que devuelve getMensualidadesParaCopiar: filas añadidas y omitidas.
 */
async function copiarMensualidadesAlAnioActual(origen) {
    const datosOrigen = await loadGastosYear(origen)
    syncGastosDataFromTables()
    const resultado = getMensualidadesParaCopiar(datosOrigen?.mensualidades, currentGastosData.mensualidades)
    if (resultado.nuevas.length) {
        currentGastosData.mensualidades.push(...resultado.nuevas)
        renderCurrentGastosView()
        await persistCurrentGastosData()
    }
    return resultado
}

function avisarMensualidadesCopiadas({ nuevas, omitidas }, origen) {
    if (!nuevas.length) {
        showToast(
            omitidas ? `Las mensualidades de ${origen} ya estaban en este año.` : `${origen} no tiene mensualidades.`,
            { type: "warning" }
        )
        return
    }
    const copiadas = nuevas.length === 1 ? "1 mensualidad" : `${nuevas.length} mensualidades`
    const extra = omitidas ? ` (${omitidas} ya estaban)` : ""
    showToast(`Copiadas ${copiadas} de ${origen}${extra}.`, { type: "success" })
}

function openGastosAddYearModal() {
    const sugerido = getGastosAnioSugerido()

    openGastosCreateModal({
        title: "Añadir año",
        submitLabel: "Crear año",
        bodyHtml: `
            <label class="assetModalLabel" for="gastosNuevoAnioInput">Año</label>
            <input id="gastosNuevoAnioInput" class="assetModalInput" type="text" inputmode="numeric" maxlength="4" autocomplete="off" value="${sugerido}">
        `,
        onReady: (modal) => {
            const input = modal.querySelector("#gastosNuevoAnioInput")
            input?.addEventListener("keydown", (event) => {
                if (event.key === "Enter") modal.querySelector("#gastosCreateModalSaveBtn")?.click()
            })
            input?.select()
        },
        onSubmit: async ({ getValue, setFeedback }) => {
            const year = String(getValue("gastosNuevoAnioInput")).trim()
            if (!/^\d{4}$/.test(year)) {
                setFeedback("Escribe un año de 4 cifras, por ejemplo 2027.", true)
                return false
            }
            if (gastosYears.includes(year)) {
                setFeedback(`${year} ya existe.`, true)
                return false
            }

            // Las mensualidades se viven como globales: el año nuevo hereda
            // siempre las del más cercano (crear 2024 con 2025 ya creado copia
            // de 2025), sin preguntar.
            const origen = getAnioOrigenMensualidades(year, gastosYears)

            try {
                await persistCurrentGastosData()
                await createGastosYear(year)
                gastosYears = await loadGastosYears()
                currentGastosYear = year
                await renderGastosYear(year)
            } catch (error) {
                console.error(error)
                setFeedback("No se pudo crear el año.", true)
                return false
            }

            // El año ya existe aunque falle la copia: se cierra el popup y se
            // avisa, para no invitar a crearlo otra vez.
            if (origen) {
                try {
                    // Sin nada que copiar no se avisa: la copia ya no la pide el
                    // usuario y un "no tiene mensualidades" solo despistaría.
                    const resultado = await copiarMensualidadesAlAnioActual(origen)
                    if (resultado.nuevas.length) avisarMensualidadesCopiadas(resultado, origen)
                } catch (error) {
                    console.error(error)
                    showToast(`${year} se ha creado, pero no se pudieron copiar las mensualidades.`, { type: "error" })
                }
            }
            return true
        }
    })
}

function bindGastosEvents() {
    const menuTrigger = document.querySelector("#gastosActionsMenu .pageActionsMenuTrigger")
    const menuDropdown = document.getElementById("gastosActionsDropdown")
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

    const addYearButton = document.getElementById("addGastosYearBtn")
    const deleteYearButton = document.getElementById("deleteGastosYearBtn")
    const addRowButton = document.getElementById("addGastoRowBtn")
    const addMensualidadRowButton = document.getElementById("addMensualidadRowBtn")
    const addGastoTypeRowButton = document.getElementById("addGastoTypeRowBtn")
    const saveButton = document.getElementById("saveGastosBtn")
    const exportButton = document.getElementById("downloadGastosCsvBtn")

    if (addYearButton && !addYearButton.dataset.bound) {
        addYearButton.dataset.bound = "true"
        addYearButton.addEventListener("click", openGastosAddYearModal)
    }

    if (deleteYearButton && !deleteYearButton.dataset.bound) {
        deleteYearButton.dataset.bound = "true"
        deleteYearButton.addEventListener("click", () => {
            openConfirmModal({
                title: "Eliminar año",
                message: `Vas a eliminar el año ${currentGastosYear} con todos sus gastos. Esto no se puede deshacer.`,
                confirmLabel: "Eliminar",
                confirmSide: "right",
                requireText: String(currentGastosYear),
                onConfirm: async () => {
                    const response = await deleteGastosYearRequest(currentGastosYear)
                    gastosYears = Array.isArray(response.years)
                        ? ordenarAniosRecientesPrimero(response.years)
                        : await loadGastosYears()
                    currentGastosYear = gastosYears[0]
                    currentGastosView = getGastosVistaPorDefecto()
                    currentGastosMonth = "enero"
                    await renderGastosYear(currentGastosYear)
                }
            })
        })
    }

    const sortByDateButton = document.getElementById("sortGastosByDateBtn")
    if (sortByDateButton && !sortByDateButton.dataset.bound) {
        sortByDateButton.dataset.bound = "true"
        sortByDateButton.addEventListener("click", sortGastosByDate)
    }

    if (addRowButton && !addRowButton.dataset.bound) {
        addRowButton.dataset.bound = "true"
        addRowButton.addEventListener("click", openGastoElegirTipoModal)
    }

    if (addMensualidadRowButton && !addMensualidadRowButton.dataset.bound) {
        addMensualidadRowButton.dataset.bound = "true"
        addMensualidadRowButton.addEventListener("click", () => {
            openMensualidadModal()
        })
    }

    if (addGastoTypeRowButton && !addGastoTypeRowButton.dataset.bound) {
        addGastoTypeRowButton.dataset.bound = "true"
        addGastoTypeRowButton.addEventListener("click", () => {
            openGastoTypeModal()
        })
    }

    if (saveButton && !saveButton.dataset.bound) {
        saveButton.dataset.bound = "true"
        saveButton.addEventListener("click", async () => {
            try {
                await persistCurrentGastosData()
                alert(`Datos guardados en gastos/gastos${currentGastosYear}.json`)
            } catch (error) {
                console.error(error)
                alert("No se pudieron guardar los gastos.")
            }
        })
    }

    if (exportButton && !exportButton.dataset.bound) {
        exportButton.dataset.bound = "true"
        exportButton.addEventListener("click", downloadGastosCsv)
    }

    const informeButton = document.getElementById("gastosInformeBtn")
    if (informeButton && !informeButton.dataset.bound) {
        informeButton.dataset.bound = "true"
        informeButton.addEventListener("click", () => descargarInformeFinanzas(currentGastosYear, informeButton))
    }
}

async function renderGastosYear(year) {
    _gastosDataLoaded = false
    _gastosHasPendingChanges = false
    currentGastosData = ensureGastosDataShape(await loadGastosYear(year))
    gastosBaseSnapshot = clonarDatosAnuales(currentGastosData)
    currentGastosYear = currentGastosData.year
    _gastosDataLoaded = true

    renderGastosYearButtons()
    renderGastosMonthTabs()
    renderCurrentGastosView()
}

function renderGastosYearButtons() {
    const list = document.getElementById("gastosYearList")

    if (!list) {
        return
    }

    list.innerHTML = ""

    gastosYears.forEach((year) => {
        const button = document.createElement("button")
        button.type = "button"
        button.className = `gastosYearBtn${year === currentGastosYear ? " active" : ""}${year === currentGastosYear && currentGastosView === "year" ? " yearViewActive" : ""}`
        button.textContent = year
        button.addEventListener("click", async () => {
            await persistCurrentGastosData()
            currentGastosYear = year
            currentGastosView = getGastosVistaPorDefecto()
            await renderGastosYear(year)
        })
        list.appendChild(button)
    })

    activarArrastreHorizontal(list)
    list.querySelector(".gastosYearBtn.active")?.scrollIntoView({ block: "nearest", inline: "nearest" })
}

function buildMonthlyExpenseTotals() {
    const totals = {}
    const availableTypes = getAvailableGastosTypes()

    availableTypes.forEach((type) => {
        totals[type] = {}
        GASTOS_MONTHS.forEach((month) => {
            totals[type][month.key] = 0
        })
    })

    GASTOS_MONTHS.forEach((month) => {
        const rows = currentGastosData?.months?.[month.key]?.rows || []
        rows.forEach((row) => {
            const type = String(row.tipo || "").trim()
            if (!availableTypes.includes(type)) {
                return
            }

            totals[type][month.key] += parseEuroNumber(row.cantidad || "")
        })
    })

    return totals
}

function downloadGastosCsv() {
    if (!currentGastosData) {
        alert("No hay datos de gastos para exportar.")
        return
    }

    const rows = []
    const expenseTotals = buildMonthlyExpenseTotals()
    const availableTypes = getAvailableGastosTypes()

    if (currentGastosView === "month") {
        const monthRows = [...(currentGastosData.months?.[currentGastosMonth]?.rows || [])].sort(
            (a, b) => gastoParseDate(a.fecha) - gastoParseDate(b.fecha)
        )

        monthRows.forEach((row) => {
            rows.push({
                Fecha: row.fecha || "",
                Concepto: row.nombre || "",
                Tipo: normalizeGastoTipo(row.tipo || ""),
                Cantidad: parseEuroNumber(row.cantidad || ""),
                Nota: row.nota || ""
            })
        })

        const filename = `gastos-${currentGastosYear}-${currentGastosMonth}.csv`
        downloadCsvFile(filename, rows)
        return
    }

    if (currentGastosView === "mensualidades") {
        // Desde el calendario se baja un cargo por línea, con su fecha: es lo
        // que se está mirando, y lo que sirve para cuadrar con el banco.
        if (mensualidadesTab === "calendario") {
            getMensualidadesCargosDelAno().forEach((cargo) => {
                rows.push({
                    Fecha: cargo.sinDia ? "" : formatGastoCargoDate(cargo.date),
                    Mes: GASTOS_MONTHS[cargo.monthIndex].label,
                    Servicio: cargo.nombre,
                    Importe: cargo.amount,
                    Estado: cargo.activa ? "Activa" : "Pausada"
                })
            })

            downloadCsvFile(`cargos-mensualidades-${currentGastosYear}.csv`, rows)
            return
        }

        getMensualidades().forEach((row) => {
            const anual = getMensualidadAnnualCost(row)
            rows.push({
                Nombre: row.nombre,
                Importe: getMensualidadCargo(row),
                Frecuencia: getMensualidadFrecuencia(row.frecuencia).short,
                "Día de renovación": row.diaCobro,
                "Días por mes": GASTOS_MONTHS.filter((month) => row.diasCobro?.[month.key])
                    .map((month) => `${month.label}: ${row.diasCobro[month.key]}`)
                    .join(" · "),
                "Coste mensual": getMensualidadMonthlyCost(row),
                "Coste anual": anual,
                Estado: row.activa ? "Activa" : "Pausada",
                Nota: row.nota
            })
        })

        downloadCsvFile(`mensualidades-${currentGastosYear}.csv`, rows)
        return
    }

    currentGastosData.mensualidades.forEach((row) => {
        const monthlyData = { Sección: "Mensualidades", Nombre: row.nombre || "" }
        GASTOS_MONTHS.forEach((month) => {
            monthlyData[month.label] = parseEuroNumber(row.meses?.[month.key] || "")
        })
        rows.push(monthlyData)
    })

    availableTypes.forEach((type) => {
        const monthlyData = { Sección: "Gastos", Tipo: type }
        GASTOS_MONTHS.forEach((month) => {
            monthlyData[month.label] = expenseTotals[type]?.[month.key] || 0
        })
        rows.push(monthlyData)
    })

    const filename = `gastos-${currentGastosYear}.csv`
    downloadCsvFile(filename, rows)
}

function renderGastosAnnualTable() {
    const annualBody = document.getElementById("gastosAnnualBody")
    const yearLabel = document.getElementById("gastosAnnualYearLabel")

    if (!annualBody || !yearLabel || !currentGastosData) {
        return
    }

    yearLabel.textContent = currentGastosData.year
    annualBody.innerHTML = ""

    const expenseTotals = buildMonthlyExpenseTotals()
    // "Mensualidades" es una categoría propia: si además existe como tipo de
    // gasto suelto, sus movimientos se suman a esa categoría en vez de duplicar fila.
    const visibleTypes = getAvailableGastosTypes().filter(
        (type) => normalizeComparableGastoText(type) !== MENSUALIDADES_CATEGORIA_NORM
    )

    const mensualidadesMonthTotals = Object.fromEntries(
        GASTOS_MONTHS.map((month) => [month.key, getMensualidadesCategoryTotal(month.key, expenseTotals)])
    )

    const pausadasCount = currentGastosData.mensualidades.filter(
        (rawRow) => !normalizeMensualidad(rawRow).activa
    ).length

    const mensualidadesRow = document.createElement("tr")
    mensualidadesRow.className = "gastosCategoryRow"
    const mensSectionHidden = isGastoTipoHidden(MENSUALIDADES_CATEGORIA)
    mensualidadesRow.innerHTML = `
        <td class="gastosSectionToggle" data-gastos-toggle-mens="1">${gastosMensualidadesCollapsed ? "▾" : "▴"} ${MENSUALIDADES_CATEGORIA}</td>
        ${GASTOS_MONTHS.map((month) => `<td>${mensualidadesMonthTotals[month.key] ? formatEuro(mensualidadesMonthTotals[month.key]) : "- €"}</td>`).join("")}
        <td class="rowActionsCell">
            <div class="rowMenu">
                <button type="button" class="rowMenuTrigger" title="Opciones">···</button>
                <div class="rowMenuDropdown">
                    <button type="button" class="rowMenuItem gastosEyeBtn${mensSectionHidden ? "" : " active"}" data-gastos-eye-mens="1">${iconoHtml(mensSectionHidden ? "Ojo" : "OjoTachado")} ${mensSectionHidden ? "Mostrar" : "Ocultar"}</button>
                    <button type="button" class="rowMenuItem" data-gastos-toggle-pausadas="1"${pausadasCount ? "" : " disabled"}>${iconoHtml(gastosMostrarPausadas ? "OjoTachado" : "Pausa")} ${gastosMostrarPausadas ? "Ocultar" : "Mostrar"} pausadas${pausadasCount ? ` (${pausadasCount})` : ""}</button>
                </div>
            </div>
        </td>`
    annualBody.appendChild(mensualidadesRow)

    if (!gastosMensualidadesCollapsed) {
        const totalMensualidades = currentGastosData.mensualidades.length
        currentGastosData.mensualidades.forEach((rawRow, rowIndex) => {
            const row = normalizeMensualidad(rawRow)
            if (!row.activa && !gastosMostrarPausadas) {
                return
            }
            const meta = [
                row.financiacionId ? origenDeudaDeFila(row).etiqueta : getMensualidadFrecuencia(row.frecuencia).short,
                row.diaCobro ? `día ${row.diaCobro}` : ""
            ]
                .filter(Boolean)
                .join(" · ")
            const tr = document.createElement("tr")
            tr.classList.add("gastosMensualidadDetail")
            if (!row.activa) {
                tr.classList.add("gastosMensualidadPaused")
            }
            tr.innerHTML = `
                <td class="mensNameCell">
                    <span class="mensNameMain">${escapeGastosHtml(row.nombre || "")}</span>
                    <span class="mensNameMeta">${escapeGastosHtml(meta)}${row.activa ? "" : " · pausada"}</span>
                </td>
                ${GASTOS_MONTHS.map(
                    (month) => `
                    <td>${formatEuro(parseEuroNumber(row.meses?.[month.key] || ""))}</td>
                `
                ).join("")}
                <td class="rowActionsCell">
                    <div class="rowMenu">
                        <button type="button" class="rowMenuTrigger" title="Opciones">···</button>
                        <div class="rowMenuDropdown">
                            ${
                                row.financiacionId
                                    ? `<button type="button" class="rowMenuItem" data-mens-ir-deuda="${origenDeudaDeFila(row).pagina}">Ver en ${origenDeudaDeFila(row).ventana}</button>`
                                    : `<button type="button" class="rowMenuItem" data-gastos-move-manual-row="${rowIndex}" data-gastos-move-dir="up" ${rowIndex === 0 ? "disabled" : ""}>▲ Subir</button>
                            <button type="button" class="rowMenuItem" data-gastos-move-manual-row="${rowIndex}" data-gastos-move-dir="down" ${rowIndex === totalMensualidades - 1 ? "disabled" : ""}>▼ Bajar</button>
                            <hr>
                            <button type="button" class="rowMenuItem assetRowEditBtn gastosAnnualEditBtn" data-annual-edit-manual="${rowIndex}">Editar</button>
                            <hr>
                            <button type="button" class="rowMenuItem rowMenuItemDanger assetRowDeleteBtn" data-gastos-delete-manual-row="${rowIndex}">Eliminar</button>`
                            }
                        </div>
                    </div>
                </td>
            `
            annualBody.appendChild(tr)
        })
    }

    // La cabecera "Gastos" va debajo del bloque de mensualidades y encima de los tipos.
    const gastosRow = document.createElement("tr")
    gastosRow.className = "gastosSectionRow"
    gastosRow.innerHTML = `<td colspan="14">Gastos</td>`
    annualBody.appendChild(gastosRow)

    // «Pagos fraccionados» ni se enseña ni suma: lo adelantado a otros no es un
    // gasto tuyo (tu parte ya está en su categoría) y se consulta en su página.
    const shownTypes = visibleTypes.filter((type) => !mismoTipoGasto(type, TIPO_GASTO_FRACCIONADO))
    const typesWithData = shownTypes.filter((type) => GASTOS_MONTHS.some((month) => expenseTotals[type][month.key] > 0))
    const typesEmpty = shownTypes.filter((type) => GASTOS_MONTHS.every((month) => !expenseTotals[type][month.key]))

    // Los índices de las acciones apuntan a la lista completa de tipos guardados.
    const storedTypes = getAvailableGastosTypes()
    const totalTypes = storedTypes.length
    const renderTypeRow = (type, posicion) => {
        const rowIndex = storedTypes.indexOf(type)
        const isHidden = isGastoTipoHidden(type)
        const isEmpty = GASTOS_MONTHS.every((month) => !expenseTotals[type][month.key])
        const tr = document.createElement("tr")
        if (isEmpty) tr.classList.add("gastosTypeEmpty")
        // La primera categoría vacía marca el corte con las que sí tienen datos.
        // Es un borde y no una fila separadora: la tabla fuerza 42px de alto a
        // todas sus filas, así que una fila vacía se vería como un hueco roto.
        if (isEmpty && posicion === 0) tr.classList.add("gastosTypeEmptyFirst")
        tr.innerHTML = `
            <td>${escapeGastosHtml(type)}</td>
            ${GASTOS_MONTHS.map((month) => `<td>${expenseTotals[type][month.key] ? formatEuro(expenseTotals[type][month.key]) : "- €"}</td>`).join("")}
            <td class="rowActionsCell">
                <div class="rowMenu">
                    <button type="button" class="rowMenuTrigger" title="Opciones">···</button>
                    <div class="rowMenuDropdown">
                        <button type="button" class="rowMenuItem" data-gastos-move-type-row="${rowIndex}" data-gastos-move-dir="up" ${rowIndex === 0 ? "disabled" : ""}>▲ Subir</button>
                        <button type="button" class="rowMenuItem" data-gastos-move-type-row="${rowIndex}" data-gastos-move-dir="down" ${rowIndex === totalTypes - 1 ? "disabled" : ""}>▼ Bajar</button>
                        <hr>
                        <button type="button" class="rowMenuItem gastosEyeBtn${isHidden ? "" : " active"}" data-gastos-eye-type="${rowIndex}">${iconoHtml(isHidden ? "Ojo" : "OjoTachado")} ${isHidden ? "Mostrar" : "Ocultar"}</button>
                        <button type="button" class="rowMenuItem assetRowEditBtn gastosAnnualEditBtn" data-annual-edit-type="${rowIndex}">Editar</button>
                        <hr>
                        <button type="button" class="rowMenuItem rowMenuItemDanger assetRowDeleteBtn" data-gastos-delete-type-row="${rowIndex}">Eliminar</button>
                    </div>
                </div>
            </td>
        `
        annualBody.appendChild(tr)
    }

    typesWithData.forEach(renderTypeRow)

    typesEmpty.forEach(renderTypeRow)

    // Botón temporal: solo existe mientras no haya ninguna categoría.
    if (!shownTypes.length) {
        const emptyRow = document.createElement("tr")
        emptyRow.className = "categoriasVaciasRow"
        emptyRow.innerHTML = `<td colspan="14"><button type="button" class="catAddBtn catAddBtnTabla" data-abrir-categorias="gasto">Añadir categorías</button></td>`
        annualBody.appendChild(emptyRow)
    }

    // Las mensualidades son una categoría más, así que el total del año ya las incluye.
    const grandTotalRow = document.createElement("tr")
    grandTotalRow.className = "gastosTotalRow"
    grandTotalRow.innerHTML = `
        <td>TOTAL</td>
        ${GASTOS_MONTHS.map((month) => {
            const totalGastos = shownTypes.reduce((sum, type) => sum + expenseTotals[type][month.key], 0)
            return `<td>${formatEuro(mensualidadesMonthTotals[month.key] + totalGastos)}</td>`
        }).join("")}
        <td></td>
    `
    annualBody.appendChild(grandTotalRow)
}

function openMensualidadEditModal(rowIndex) {
    openMensualidadFormModal(rowIndex)
}

function openGastoTypeRenameModal(rowIndex) {
    const currentName = sharedGastosTypes?.[rowIndex]
    if (!currentName) return

    openGastosCreateModal({
        title: "Renombrar gasto",
        bodyHtml: `
            <label class="assetModalLabel" for="gastosTipoModalInput">Nombre del gasto</label>
            <input id="gastosTipoModalInput" class="assetModalInput" type="text" value="${escapeGastosHtml(currentName)}" placeholder="Ej: Comidas/Cenas">
        `,
        submitLabel: "Guardar",
        onSubmit: async ({ getValue, setFeedback }) => {
            const label = sanitizeGastoTypeLabel(getValue("gastosTipoModalInput"))
            if (!label) {
                setFeedback("Introduce un nombre para el gasto.", true)
                return false
            }
            const normalizedNew = normalizeComparableGastoText(label)
            const normalizedCurrent = normalizeComparableGastoText(currentName)
            const isDuplicate = sharedGastosTypes.some(
                (type, idx) => idx !== rowIndex && normalizeComparableGastoText(type) === normalizedNew
            )
            if (isDuplicate) {
                setFeedback("Ya existe un gasto con ese nombre.", true)
                return false
            }
            if (normalizedNew !== normalizedCurrent) {
                Object.values(currentGastosData.months || {}).forEach((monthData) => {
                    ;(monthData?.rows || []).forEach((row) => {
                        if (normalizeComparableGastoText(row?.tipo || "") === normalizedCurrent) {
                            row.tipo = label
                        }
                    })
                })
            }
            sharedGastosTypes[rowIndex] = label
            if (currentGastosData) currentGastosData.gastosTipos = [...sharedGastosTypes]
            await persistSharedGastosTypes()
            renderCurrentGastosView()
            await persistCurrentGastosData()
            return true
        }
    })
}

function handleGastosMensualidadesToggleClick(event) {
    if (!event.target.closest("[data-gastos-toggle-mens]")) return
    gastosMensualidadesCollapsed = !gastosMensualidadesCollapsed
    persistGastosMensualidadesCollapsed(gastosMensualidadesCollapsed)
    renderGastosAnnualTable()
}

function handleGastosEyeClick(event) {
    if (event.target.closest("[data-gastos-toggle-pausadas]")) {
        gastosMostrarPausadas = !gastosMostrarPausadas
        persistGastosMostrarPausadas(gastosMostrarPausadas)
        renderGastosAnnualTable()
        return
    }
    if (event.target.closest("[data-gastos-eye-mens]")) {
        toggleGastoTipoVisibility("Mensualidades").then(() => renderGastosAnnualTable())
        return
    }
    const eyeBtn = event.target.closest("[data-gastos-eye-type]")
    if (!eyeBtn) return
    const rowIndex = Number(eyeBtn.dataset.gastosEyeType)
    const type = sharedGastosTypes?.[rowIndex]
    if (!type) return
    toggleGastoTipoVisibility(type).then(() => renderGastosAnnualTable())
}

function handleGastosAnnualEditClick(event) {
    const irDeudaBtn = event.target.closest("[data-mens-ir-deuda]")
    if (irDeudaBtn) {
        irAVentanaDeDeuda(irDeudaBtn.dataset.mensIrDeuda)
        return
    }
    const editManualBtn = event.target.closest("[data-annual-edit-manual]")
    if (editManualBtn) {
        openMensualidadEditModal(Number(editManualBtn.dataset.annualEditManual))
        return
    }
    const editTypeBtn = event.target.closest("[data-annual-edit-type]")
    if (editTypeBtn) {
        openGastoTypeRenameModal(Number(editTypeBtn.dataset.annualEditType))
    }
}

function handleGastosAnnualDeleteClick(event) {
    const deleteButton = event.target.closest("[data-gastos-delete-manual-row]")

    if (deleteButton) {
        const rowIndex = Number(deleteButton.dataset.gastosDeleteManualRow)
        const rowData = currentGastosData?.mensualidades?.[rowIndex]

        if (!rowData) {
            return
        }

        const hasContent = Boolean(
            ((rowData.nombre || "").trim() && (rowData.nombre || "").trim().toLowerCase() !== "mensualidad") ||
            GASTOS_MONTHS.some((month) => parseEuroNumber(rowData.meses?.[month.key] || "") !== 0)
        )

        const removeRow = () => {
            currentGastosData.mensualidades.splice(rowIndex, 1)
            renderCurrentGastosView()
            scheduleGastosAutosave()
        }

        if (!hasContent) {
            removeRow()
            return
        }

        openConfirmModal({
            title: "Eliminar mensualidad",
            message: "Esta fila de mensualidades tiene contenido. ¿Quieres eliminarla?",
            confirmLabel: "Eliminar",
            confirmSide: "right",
            onConfirm: async () => {
                removeRow()
            }
        })
        return
    }

    const deleteTypeButton = event.target.closest("[data-gastos-delete-type-row]")
    if (!deleteTypeButton) {
        return
    }

    const rowIndex = Number(deleteTypeButton.dataset.gastosDeleteTypeRow)
    const typeLabel = sharedGastosTypes?.[rowIndex]

    if (!typeLabel) {
        return
    }

    const normalizedType = normalizeComparableGastoText(typeLabel)
    const typeInUse = Object.values(currentGastosData.months || {}).some((monthData) =>
        (monthData?.rows || []).some((row) => normalizeComparableGastoText(row?.tipo || "") === normalizedType)
    )

    if (typeInUse) {
        alert("No puedes eliminar este gasto porque ya se esta usando en movimientos.")
        return
    }

    sharedGastosTypes.splice(rowIndex, 1)
    if (currentGastosData) currentGastosData.gastosTipos = [...sharedGastosTypes]
    persistSharedGastosTypes()
        .then(() => {
            renderCurrentGastosView()
            scheduleGastosAutosave()
        })
        .catch((error) => {
            console.error(error)
            alert("No se pudo guardar la lista global de gastos.")
        })
}

function handleGastosAnnualMoveClick(event) {
    const moveManualBtn = event.target.closest("[data-gastos-move-manual-row]")
    if (moveManualBtn) {
        const rowIndex = Number(moveManualBtn.dataset.gastosMoveManualRow)
        const dir = moveManualBtn.dataset.gastosMoveDir
        const arr = currentGastosData.mensualidades
        if (dir === "up" && rowIndex > 0) {
            ;[arr[rowIndex - 1], arr[rowIndex]] = [arr[rowIndex], arr[rowIndex - 1]]
        } else if (dir === "down" && rowIndex < arr.length - 1) {
            ;[arr[rowIndex], arr[rowIndex + 1]] = [arr[rowIndex + 1], arr[rowIndex]]
        } else {
            return
        }
        renderCurrentGastosView()
        scheduleGastosAutosave()
        return
    }

    const moveTypeBtn = event.target.closest("[data-gastos-move-type-row]")
    if (!moveTypeBtn) return
    const rowIndex = Number(moveTypeBtn.dataset.gastosMoveTypeRow)
    const dir = moveTypeBtn.dataset.gastosMoveDir
    if (dir === "up" && rowIndex > 0) {
        ;[sharedGastosTypes[rowIndex - 1], sharedGastosTypes[rowIndex]] = [
            sharedGastosTypes[rowIndex],
            sharedGastosTypes[rowIndex - 1]
        ]
    } else if (dir === "down" && rowIndex < sharedGastosTypes.length - 1) {
        ;[sharedGastosTypes[rowIndex], sharedGastosTypes[rowIndex + 1]] = [
            sharedGastosTypes[rowIndex + 1],
            sharedGastosTypes[rowIndex]
        ]
    } else {
        return
    }
    if (currentGastosData) currentGastosData.gastosTipos = [...sharedGastosTypes]
    persistSharedGastosTypes().then(() => {
        renderCurrentGastosView()
        scheduleGastosAutosave()
    })
}

function renderGastosMonthTabs() {
    const tabsContainer = document.getElementById("gastosMonthTabs")

    if (!tabsContainer) {
        return
    }

    tabsContainer.innerHTML = ""

    GASTOS_MONTHS.forEach((month) => {
        const button = document.createElement("button")
        button.type = "button"
        button.className = `gastosMonthTab${month.key === currentGastosMonth && currentGastosView === "month" ? " active" : ""}`
        button.textContent = month.label
        button.addEventListener("click", async () => {
            await persistCurrentGastosData()
            currentGastosMonth = month.key
            currentGastosView = "month"
            renderGastosMonthTabs()
            renderGastosYearButtons()
            renderCurrentGastosView()
        })
        tabsContainer.appendChild(button)
    })

    document
        .getElementById("gastosMensualidadesTabBtn")
        ?.classList.toggle("active", currentGastosView === "mensualidades")
}

function renderCurrentGastosView() {
    const annualWrapper = document.getElementById("gastosAnnualWrapper")
    const movementsWrapper = document.getElementById("gastosMovementsWrapper")
    const mensualidadesWrapper = document.getElementById("gastosMensualidadesWrapper")
    const monthHeader = document.getElementById("gastosMonthHeader")
    const actions = document.getElementById("gastosActions")

    if (!annualWrapper || !movementsWrapper || !monthHeader || !actions) {
        return
    }

    const monthBar = document.getElementById("gastosMonthBar")

    const showView = (view) => {
        // En Mensualidades solo queda el selector de año: los meses no pintan nada ahí.
        monthBar?.classList.toggle("hidden", view === "mensualidades")
        annualWrapper.classList.toggle("hidden", view !== "year")
        movementsWrapper.classList.toggle("hidden", view !== "month")
        mensualidadesWrapper?.classList.toggle("hidden", view !== "mensualidades")
        monthHeader.classList.toggle("hidden", view !== "month")
        actions.classList.toggle("hidden", view !== "month")
    }

    if (currentGastosView === "mensualidades") {
        renderMensualidadesView()
        showView("mensualidades")
        return
    }

    if (currentGastosView === "year") {
        renderGastosAnnualTable()
        showView("year")
        return
    }

    renderGastosMonthTable()
    showView("month")
}

// ── Vista Mensualidades ─────────────────────────────────────────────────────

function renderMensualidadesView() {
    renderMensualidadesSummary()
    renderMensualidadesList()
}

// Tabla y calendario miran los mismos datos con los mismos filtros: solo cambia
// la forma. Un único sitio decide cuál se ve para que el buscador y los chips
// no tengan que saberlo.
function renderMensualidadesList() {
    const table = document.getElementById("mensTableWrapper")
    const calendar = document.getElementById("mensCalendar")
    const isCalendar = mensualidadesTab === "calendario"

    table?.classList.toggle("hidden", isCalendar)
    calendar?.classList.toggle("hidden", !isCalendar)

    if (isCalendar) {
        renderMensualidadesCalendar()
        return
    }

    renderMensualidadesTable()
}

function renderMensualidadesSummary() {
    const container = document.getElementById("mensSummary")

    if (!container) {
        return
    }

    const rows = getMensualidades()
    const activas = rows.filter((row) => row.activa)
    // Dos números distintos y los dos ciertos: lo que se paga ahora (una pausada
    // cuesta cero) y lo que ha costado el año (una pausada sí cobró antes de
    // pararse). Mezclarlos era lo que inflaba el coste mensual.
    const mensualActual = rows.reduce((sum, row) => sum + getMensualidadMonthlyCost(row), 0)
    const totalAnual = rows.reduce((sum, row) => sum + getMensualidadAnnualCost(row), 0)

    const nextCharges = activas
        .map((row) => ({ row, next: getMensualidadNextCharge(row) }))
        .filter((item) => item.next && !item.next.isPast)
        .sort((a, b) => a.next.date - b.next.date)

    const nextItem = nextCharges[0]
    const nextValue = nextItem ? formatMensualidadDate(nextItem.next.date) : "—"
    const nextHint = nextItem
        ? `${nextItem.row.nombre} · ${nextItem.next.daysLeft === 0 ? "hoy" : `en ${nextItem.next.daysLeft} día${nextItem.next.daysLeft === 1 ? "" : "s"}`}`
        : "Sin cargos pendientes"

    const pausadas = rows.length - activas.length
    const cards = [
        {
            label: "Coste mensual",
            value: formatEuro(mensualActual),
            hint: pausadas ? `Solo lo activo · ${pausadas} sin contar` : "Lo que se cobra cada mes"
        },
        {
            label: "Coste del año",
            value: formatEuro(totalAnual),
            hint: `Cargos de ${currentGastosYear} · ${formatEuro(totalAnual / 12)} al mes de media`
        },
        {
            label: "Suscripciones activas",
            value: String(activas.length),
            hint: `${pausadas} pausada${pausadas === 1 ? "" : "s"}`
        },
        { label: "Próxima renovación", value: nextValue, hint: nextHint }
    ]

    container.innerHTML = cards
        .map(
            (card) => `
        <article class="mensCard">
            <p class="mensCardLabel">${escapeGastosHtml(card.label)}</p>
            <p class="mensCardValue">${escapeGastosHtml(card.value)}</p>
            <p class="mensCardHint">${escapeGastosHtml(card.hint)}</p>
        </article>
    `
        )
        .join("")
}

function getFilteredMensualidades() {
    const search = normalizeComparableGastoText(mensualidadesSearch)

    return getMensualidades()
        .map((row, index) => ({ row, index }))
        .filter(({ row }) => {
            if (mensualidadesFilter === "activas" && !row.activa) {
                return false
            }

            if (mensualidadesFilter === "pausadas" && row.activa) {
                return false
            }

            if (!search) {
                return true
            }

            return normalizeComparableGastoText(row.nombre).includes(search)
        })
}

function renderMensualidadesTable() {
    const body = document.getElementById("mensTableBody")
    const foot = document.getElementById("mensTableFoot")

    if (!body || !foot) {
        return
    }

    const items = getFilteredMensualidades()
    const totalRows = (currentGastosData?.mensualidades || []).length

    if (!items.length) {
        const message = totalRows
            ? "Ninguna mensualidad coincide con el filtro."
            : "Aún no hay mensualidades. Añade la primera para llevar el control de tus suscripciones."
        // Un año recién creado sin copiar: el atajo para traerlas va aquí mismo.
        const origen = totalRows ? null : getAnioOrigenMensualidades(currentGastosYear, gastosYears)
        const copiarHtml = origen
            ? `<div class="mensEmptyActions"><button type="button" class="primaryButton" data-mens-copiar data-no-autohide="true">Copiar las de ${escapeGastosHtml(origen)}</button></div>`
            : ""
        body.innerHTML = `<tr class="mensEmptyRow"><td colspan="10">${message}${copiarHtml}</td></tr>`
        body.querySelector("[data-mens-copiar]")?.addEventListener("click", async (event) => {
            event.currentTarget.disabled = true
            try {
                avisarMensualidadesCopiadas(await copiarMensualidadesAlAnioActual(origen), origen)
            } catch (error) {
                console.error(error)
                showToast("No se pudieron copiar las mensualidades.", { type: "error" })
                renderMensualidadesTable()
            }
        })
        foot.innerHTML = ""
        return
    }

    body.innerHTML = items
        .map(({ row, index }, position) => {
            // Se intercambia con el vecino VISIBLE, no con el contiguo del array:
            // con un filtro activo, mover contra una fila oculta parecería que el
            // botón no hace nada.
            const prevIndex = position > 0 ? items[position - 1].index : null
            const nextIndex = position < items.length - 1 ? items[position + 1].index : null
            const anual = getMensualidadAnnualCost(row)
            const frecuencia = getMensualidadFrecuencia(row.frecuencia)
            const next = getMensualidadNextCharge(row)
            const nextText = next && !next.isPast ? formatMensualidadDate(next.date) : "—"
            const nextHint = next && !next.isPast ? (next.daysLeft === 0 ? "hoy" : `en ${next.daysLeft} d`) : ""
            const cargo = getMensualidadCargo(row)
            // Los meses con un día distinto se resumen aquí: la columna dice el
            // día habitual y avisa de cuántas veces no se cumple.
            const diasDistintos = GASTOS_MONTHS.filter((month) => row.diasCobro?.[month.key])
            const renovacionText = row.diaCobro ? `Día ${escapeGastosHtml(row.diaCobro)}` : "—"
            const excepciones = diasDistintos.length
                ? `${diasDistintos.length} mes${diasDistintos.length === 1 ? "" : "es"} aparte`
                : ""
            const excepcionesTitle = diasDistintos
                .map((month) => `${month.label}: día ${row.diasCobro[month.key]}`)
                .join(" · ")

            const mesesConOtraCuenta = GASTOS_MONTHS.filter((month) => row.cuentasCobro?.[month.key])
            const cuentasAparte = mesesConOtraCuenta.length
            const cuentasTitle = mesesConOtraCuenta
                .map((month) => `${month.label}: ${nombreDeCuenta(row.cuentasCobro[month.key])}`)
                .join(" · ")

            return `
            <tr class="movDetailRow${row.activa ? "" : " mensRowPaused"}" data-mens-index="${index}">
                <td class="mensColName">
                    <span class="mensNameMain">${escapeGastosHtml(row.nombre)}${row.financiacionId ? ` <span class="mensBadge mensBadge-financiada">${origenDeudaDeFila(row).etiqueta}</span>` : ""}</span>
                    ${row.nota ? `<span class="mensNameNote" title="${escapeGastosHtml(row.nota)}">${escapeGastosHtml(row.nota)}</span>` : ""}
                </td>
                <td title="${escapeGastosHtml(cuentasTitle)}">${escapeGastosHtml(nombreDeCuenta(row.cuenta))}${cuentasAparte ? `<span class="mensNextHint">${cuentasAparte} mes${cuentasAparte === 1 ? "" : "es"} aparte</span>` : ""}</td>
                <td>${cargo ? formatEuro(cargo) : "—"}</td>
                <td><span class="mensBadge mensBadge-${frecuencia.key}">${frecuencia.short}</span></td>
                <td>${renovacionText}${excepciones ? `<span class="mensNextHint" title="${escapeGastosHtml(excepcionesTitle)}">${excepciones}</span>` : ""}</td>
                <td>${escapeGastosHtml(nextText)}${nextHint ? `<span class="mensNextHint">${nextHint}</span>` : ""}</td>
                <td>${row.activa ? formatEuro(getMensualidadMonthlyCost(row)) : "—"}</td>
                <td>${formatEuro(anual)}</td>
                <td><span class="mensState ${row.activa ? "mensStateActive" : "mensStatePaused"}">${row.activa ? "Activa" : "Pausada"}</span></td>
                <td class="rowActionsCell">
                    <div class="rowMenu">
                        <button type="button" class="rowMenuTrigger" title="Opciones">···</button>
                        <div class="rowMenuDropdown">
                            ${
                                row.financiacionId
                                    ? `<button type="button" class="rowMenuItem" data-mens-ir-deuda="${origenDeudaDeFila(row).pagina}">Ver en ${origenDeudaDeFila(row).ventana}</button>`
                                    : `<button type="button" class="rowMenuItem" data-mens-edit="${index}">Editar</button>
                            <button type="button" class="rowMenuItem" data-mens-move="${index}" data-mens-swap="${prevIndex ?? ""}" ${prevIndex === null ? "disabled" : ""}>▲ Subir</button>
                            <button type="button" class="rowMenuItem" data-mens-move="${index}" data-mens-swap="${nextIndex ?? ""}" ${nextIndex === null ? "disabled" : ""}>▼ Bajar</button>
                            <button type="button" class="rowMenuItem" data-mens-toggle="${index}">${row.activa ? "Pausar" : "Reactivar"}</button>
                            <button type="button" class="rowMenuItem" data-mens-duplicate="${index}">Duplicar</button>
                            <hr>
                            <button type="button" class="rowMenuItem rowMenuItemDanger" data-mens-delete="${index}">Eliminar</button>`
                            }
                        </div>
                    </div>
                </td>
            </tr>
        `
        })
        .join("")

    const visibleAnual = items.reduce((sum, { row }) => sum + getMensualidadAnnualCost(row), 0)
    // El coste mensual de una pausada es cero, así que el total ya solo suma lo
    // que se sigue cobrando. El anual sí cuenta lo pausado: es dinero que salió.
    const visibleMensual = items.reduce((sum, { row }) => sum + getMensualidadMonthlyCost(row), 0)
    const pausadas = items.filter(({ row }) => !row.activa).length
    foot.innerHTML = `
        <tr class="mensFootRow">
            <td colspan="6">Total (${items.length} ${items.length === 1 ? "mensualidad" : "mensualidades"})${pausadas ? `<span class="mensFootHint">${pausadas} pausada${pausadas === 1 ? "" : "s"}, fuera del coste mensual</span>` : ""}</td>
            <td class="numCell">${formatEuro(visibleMensual)}</td>
            <td class="numCell">${formatEuro(visibleAnual)}</td>
            <td colspan="2"></td>
        </tr>
    `
}

// ── Calendario del año ──────────────────────────────────────────────────────

// La semana empieza en lunes, como los calendarios de aquí.
const MENS_CAL_WEEKDAYS = ["L", "M", "X", "J", "V", "S", "D"]

// Todos los cargos del año que pasan el filtro, con su fecha y su importe.
// Es la lista que se pinta y de la que salen los totales de cada mes.
function getMensualidadesCargosDelAno() {
    const cargos = []

    getFilteredMensualidades().forEach(({ row, index }) => {
        getMensualidadCargos(row).forEach((cargo) => {
            cargos.push({
                index,
                nombre: row.nombre,
                activa: row.activa,
                frecuencia: row.frecuencia,
                monthIndex: cargo.index,
                monthKey: cargo.key,
                dia: cargo.dia,
                sinDia: cargo.sinDia,
                date: cargo.date,
                amount: cargo.amount
            })
        })
    })

    return cargos.sort((a, b) => a.date - b.date || a.nombre.localeCompare(b.nombre))
}

function mensCalDayKey(monthIndex, day) {
    return `${monthIndex}-${day}`
}

function buildMensCalMonth(monthIndex, cargosDelMes, today, yearNumber) {
    const month = GASTOS_MONTHS[monthIndex]
    const conDia = cargosDelMes.filter((cargo) => !cargo.sinDia)
    const sinDia = cargosDelMes.filter((cargo) => cargo.sinDia)
    const total = cargosDelMes.reduce((sum, cargo) => sum + cargo.amount, 0)

    const porDia = new Map()
    conDia.forEach((cargo) => {
        const day = cargo.date.getDate()
        porDia.set(day, [...(porDia.get(day) || []), cargo])
    })

    const diasDelMes = new Date(yearNumber, monthIndex + 1, 0).getDate()
    // getDay() cuenta desde el domingo; aquí la semana empieza en lunes.
    const hueco = (new Date(yearNumber, monthIndex, 1).getDay() + 6) % 7

    const celdas = Array.from({ length: hueco }, () => '<span class="mensCalDay mensCalDayBlank"></span>')

    for (let day = 1; day <= diasDelMes; day += 1) {
        const delDia = porDia.get(day) || []
        const fecha = new Date(yearNumber, monthIndex, day)
        const esHoy = fecha.getTime() === today.getTime()
        const classes = ["mensCalDay"]

        if (esHoy) {
            classes.push("mensCalDayToday")
        }

        if (!delDia.length) {
            celdas.push(
                `<span class="${classes.join(" ")} mensCalDayEmpty"><span class="mensCalDayNum">${day}</span></span>`
            )
            continue
        }

        const key = mensCalDayKey(monthIndex, day)
        const importe = delDia.reduce((sum, cargo) => sum + cargo.amount, 0)
        classes.push("mensCalDayCharged")
        classes.push(fecha <= today ? "mensCalDayPast" : "mensCalDayNext")

        if (mensCalendarSelection === key) {
            classes.push("mensCalDaySelected")
        }

        const detalle = delDia.map((cargo) => `${cargo.nombre}: ${formatEuro(cargo.amount)}`).join(" · ")

        celdas.push(`
            <button type="button" class="${classes.join(" ")}" data-mens-cal-day="${key}"
                    title="${escapeGastosHtml(`${day} de ${month.label.toLowerCase()} · ${detalle}`)}">
                <span class="mensCalDayNum">${day}</span>
                <span class="mensCalDayAmount">${formatEuro(importe)}</span>
                ${delDia.length > 1 ? `<span class="mensCalDayCount">${delDia.length}</span>` : ""}
            </button>
        `)
    }

    return `
        <article class="mensCalMonth${cargosDelMes.length ? "" : " mensCalMonthEmpty"}">
            <header class="mensCalMonthHead">
                <span class="mensCalMonthName">${month.label}</span>
                <span class="mensCalMonthTotal">${cargosDelMes.length ? formatEuro(total) : "—"}</span>
            </header>
            <div class="mensCalWeekdays">${MENS_CAL_WEEKDAYS.map((d) => `<span>${d}</span>`).join("")}</div>
            <div class="mensCalDays">${celdas.join("")}</div>
            ${
                sinDia.length
                    ? `<p class="mensCalNoDay">Sin día: ${escapeGastosHtml(sinDia.map((cargo) => cargo.nombre).join(", "))}</p>`
                    : ""
            }
        </article>
    `
}

function buildMensCalDetalle(cargos, today) {
    if (mensCalendarSelection) {
        const [monthIndex, day] = mensCalendarSelection.split("-").map(Number)
        const delDia = cargos.filter(
            (cargo) => !cargo.sinDia && cargo.monthIndex === monthIndex && cargo.date.getDate() === day
        )

        if (delDia.length) {
            const total = delDia.reduce((sum, cargo) => sum + cargo.amount, 0)
            const fecha = delDia[0].date
            const cobrado = fecha <= today

            return `
                <p class="mensCalSideLabel">${cobrado ? "Cobrado" : "Previsto"}</p>
                <p class="mensCalSideTitle">${day} de ${GASTOS_MONTHS[monthIndex].label.toLowerCase()}</p>
                <ul class="mensCalSideList">
                    ${delDia
                        .map(
                            (cargo) => `
                        <li class="mensCalSideItem${cargo.activa ? "" : " mensCalSideItemPaused"}">
                            <span class="mensCalSideName">${escapeGastosHtml(cargo.nombre)}</span>
                            <span class="mensCalSideAmount">${formatEuro(cargo.amount)}</span>
                        </li>
                    `
                        )
                        .join("")}
                </ul>
                <p class="mensCalSideTotal"><span>Total del día</span><span>${formatEuro(total)}</span></p>
            `
        }
    }

    // Sin día elegido, el panel cuenta el año: lo ya cobrado y lo que viene.
    const cobrados = cargos.filter((cargo) => cargo.date <= today)
    const pendientes = cargos.filter((cargo) => cargo.date > today)
    const totalCobrado = cobrados.reduce((sum, cargo) => sum + cargo.amount, 0)
    const totalPendiente = pendientes.reduce((sum, cargo) => sum + cargo.amount, 0)

    return `
        <p class="mensCalSideLabel">Histórico de ${currentGastosYear}</p>
        <p class="mensCalSideTitle">${cargos.length} ${cargos.length === 1 ? "cargo" : "cargos"}</p>
        <p class="mensCalSideTotal"><span>Cobrado</span><span>${formatEuro(totalCobrado)}</span></p>
        <p class="mensCalSideTotal"><span>Por cobrar</span><span>${formatEuro(totalPendiente)}</span></p>
        <p class="mensCalSideLabel mensCalSideLabelSpaced">Lo que viene</p>
        ${
            pendientes.length
                ? `<ul class="mensCalSideList">
                        ${pendientes
                            .slice(0, 6)
                            .map(
                                (cargo) => `
                            <li class="mensCalSideItem">
                                <span class="mensCalSideName">${escapeGastosHtml(cargo.nombre)}</span>
                                <span class="mensCalSideDate">${cargo.sinDia ? GASTOS_MONTHS[cargo.monthIndex].label.toLowerCase() : formatMensualidadDate(cargo.date)}</span>
                                <span class="mensCalSideAmount">${formatEuro(cargo.amount)}</span>
                            </li>
                        `
                            )
                            .join("")}
                   </ul>`
                : '<p class="mensCalSideEmpty">No queda ningún cargo este año.</p>'
        }
        <p class="mensCalSideHint">Pulsa un día para ver qué se cobró.</p>
    `
}

function renderMensualidadesCalendar() {
    const container = document.getElementById("mensCalendar")

    if (!container) {
        return
    }

    const yearNumber = Number(currentGastosYear)
    const cargos = Number.isInteger(yearNumber) ? getMensualidadesCargosDelAno() : []

    if (!cargos.length) {
        const totalRows = (currentGastosData?.mensualidades || []).length
        container.innerHTML = `<p class="mensCalEmpty">${
            totalRows
                ? "Ninguna mensualidad con cargos coincide con el filtro."
                : "Aún no hay mensualidades. Añade la primera para ver el calendario de cobros."
        }</p>`
        return
    }

    const today = getGastosToday()
    const porMes = GASTOS_MONTHS.map((month, index) => cargos.filter((cargo) => cargo.monthIndex === index))

    container.innerHTML = `
        <div class="mensCalGrid">
            ${GASTOS_MONTHS.map((month, index) => buildMensCalMonth(index, porMes[index], today, yearNumber)).join("")}
        </div>
        <aside class="mensCalSide">${buildMensCalDetalle(cargos, today)}</aside>
    `
}

// Los pagos de las deudas solo se cambian desde su ventana: aquí se regeneran en
// cada guardado, así que cualquier edición se perdería.
function esMensualidadFinanciada(index) {
    return Boolean(currentGastosData?.mensualidades?.[index]?.financiacionId)
}

const GASTOS_ORIGENES_DEUDA = {
    financiada: {
        etiqueta: "Financiada",
        pagina: "financiadas",
        ventana: "Compras financiadas",
        tipo: "Compra financiada"
    },
    hipoteca: { etiqueta: "Hipoteca", pagina: "hipotecas", ventana: "Hipotecas", tipo: "Hipoteca" },
    microcredito: { etiqueta: "Microcrédito", pagina: "microcreditos", ventana: "Microcréditos", tipo: "Microcrédito" }
}

// De qué deuda viene una mensualidad generada, o null si es una normal. Sin
// `origen` (servidor antiguo) se trata como compra financiada, que era lo único.
function origenDeudaDeFila(row) {
    if (!row?.financiacionId) return null
    return GASTOS_ORIGENES_DEUDA[row.origen] || GASTOS_ORIGENES_DEUDA.financiada
}

function irAVentanaDeDeuda(pagina) {
    document.querySelector(`.navBtn[data-page="${pagina}"]`)?.click()
}

function handleMensualidadesActionClick(event) {
    const irDeudaBtn = event.target.closest("[data-mens-ir-deuda]")
    if (irDeudaBtn) {
        irAVentanaDeDeuda(irDeudaBtn.dataset.mensIrDeuda)
        return
    }

    const editBtn = event.target.closest("[data-mens-edit]")
    if (editBtn) {
        if (esMensualidadFinanciada(Number(editBtn.dataset.mensEdit))) {
            return
        }
        openMensualidadFormModal(Number(editBtn.dataset.mensEdit))
        return
    }

    const moveBtn = event.target.closest("[data-mens-move]")
    if (moveBtn) {
        const from = Number(moveBtn.dataset.mensMove)
        const to = Number(moveBtn.dataset.mensSwap)
        const rows = currentGastosData?.mensualidades

        // dataset.mensSwap va vacío en los extremos de la lista visible.
        if (!Array.isArray(rows) || !Number.isInteger(to) || !rows[from] || !rows[to]) {
            return
        }

        ;[rows[from], rows[to]] = [rows[to], rows[from]]
        renderCurrentGastosView()
        scheduleGastosAutosave()
        return
    }

    const toggleBtn = event.target.closest("[data-mens-toggle]")
    if (toggleBtn) {
        const index = Number(toggleBtn.dataset.mensToggle)
        const row = currentGastosData?.mensualidades?.[index]
        if (!row || row.financiacionId) {
            return
        }

        const normalized = normalizeMensualidad(row)
        currentGastosData.mensualidades[index] = normalized.activa
            ? pauseMensualidad(normalized)
            : resumeMensualidad(normalized)
        renderCurrentGastosView()
        scheduleGastosAutosave()
        return
    }

    const duplicateBtn = event.target.closest("[data-mens-duplicate]")
    if (duplicateBtn) {
        const index = Number(duplicateBtn.dataset.mensDuplicate)
        const row = currentGastosData?.mensualidades?.[index]
        if (!row || row.financiacionId) {
            return
        }

        const copy = normalizeMensualidad(row)
        const taken = (currentGastosData.mensualidades || []).map((item) =>
            normalizeComparableGastoText(item?.nombre || "")
        )
        let candidate = `${copy.nombre} (copia)`
        let counter = 2
        while (taken.includes(normalizeComparableGastoText(candidate))) {
            candidate = `${copy.nombre} (copia ${counter})`
            counter += 1
        }
        copy.nombre = candidate
        currentGastosData.mensualidades.splice(index + 1, 0, copy)
        renderCurrentGastosView()
        scheduleGastosAutosave()
        return
    }

    const deleteBtn = event.target.closest("[data-mens-delete]")
    if (!deleteBtn) {
        // Pulsar la fila (fuera del menú de acciones) abre su detalle.
        if (event.target.closest(".rowActionsCell")) {
            return
        }
        const rowElement = event.target.closest("tr[data-mens-index]")
        if (rowElement) {
            openMensualidadDetailModal(Number(rowElement.dataset.mensIndex))
        }
        return
    }

    const index = Number(deleteBtn.dataset.mensDelete)
    const row = currentGastosData?.mensualidades?.[index]

    if (!row || row.financiacionId) {
        return
    }

    openConfirmModal({
        title: "Eliminar mensualidad",
        message: `Vas a eliminar "${normalizeMensualidad(row).nombre}" y su historial de cobros. Esto no se puede deshacer.`,
        confirmLabel: "Eliminar",
        confirmSide: "right",
        requireText: normalizeMensualidad(row).nombre,
        onConfirm: async () => {
            currentGastosData.mensualidades.splice(index, 1)
            renderCurrentGastosView()
            scheduleGastosAutosave()
        }
    })
}

function bindMensualidadesViewEvents() {
    const tabButton = document.getElementById("gastosMensualidadesTabBtn")
    if (tabButton && !tabButton.dataset.bound) {
        tabButton.dataset.bound = "true"
        tabButton.addEventListener("click", async () => {
            await persistCurrentGastosData()
            currentGastosView = "mensualidades"
            renderGastosMonthTabs()
            renderGastosYearButtons()
            renderCurrentGastosView()
        })
    }

    const addButton = document.getElementById("mensAddBtn")
    if (addButton && !addButton.dataset.bound) {
        addButton.dataset.bound = "true"
        addButton.addEventListener("click", () => openMensualidadFormModal(-1))
    }

    const searchInput = document.getElementById("mensSearchInput")
    if (searchInput && !searchInput.dataset.bound) {
        searchInput.dataset.bound = "true"
        searchInput.addEventListener("input", () => {
            mensualidadesSearch = searchInput.value
            renderMensualidadesList()
        })
    }

    const filterGroup = document.getElementById("mensFilterGroup")
    if (filterGroup && !filterGroup.dataset.bound) {
        filterGroup.dataset.bound = "true"
        filterGroup.addEventListener("click", (event) => {
            const chip = event.target.closest("[data-mens-filter]")
            if (!chip) {
                return
            }

            mensualidadesFilter = chip.dataset.mensFilter
            filterGroup.querySelectorAll("[data-mens-filter]").forEach((item) => {
                item.classList.toggle("active", item === chip)
            })
            renderMensualidadesList()
        })
    }

    const viewGroup = document.getElementById("mensViewGroup")
    if (viewGroup && !viewGroup.dataset.bound) {
        viewGroup.dataset.bound = "true"
        viewGroup.addEventListener("click", (event) => {
            const chip = event.target.closest("[data-mens-view]")
            if (!chip) {
                return
            }

            mensualidadesTab = chip.dataset.mensView
            viewGroup.querySelectorAll("[data-mens-view]").forEach((item) => {
                item.classList.toggle("active", item === chip)
            })
            renderMensualidadesList()
        })
    }

    const calendar = document.getElementById("mensCalendar")
    if (calendar && !calendar.dataset.bound) {
        calendar.dataset.bound = "true"
        calendar.addEventListener("click", (event) => {
            const dayButton = event.target.closest("[data-mens-cal-day]")
            if (!dayButton) {
                return
            }

            // Volver a pulsar el día abierto lo cierra: el panel vuelve al
            // resumen del año, que es lo que se ve al entrar.
            const key = dayButton.dataset.mensCalDay
            mensCalendarSelection = mensCalendarSelection === key ? null : key
            renderMensualidadesCalendar()
        })
    }

    const tableBody = document.getElementById("mensTableBody")
    if (tableBody && !tableBody.dataset.bound) {
        tableBody.dataset.bound = "true"
        tableBody.addEventListener("click", handleMensualidadesActionClick)
    }
}

function renderGastosMonthTable() {
    const body = document.getElementById("gastosMovementsBody")

    if (!body || !currentGastosData) {
        return
    }

    body.innerHTML = ""

    // El índice de cada fila es el de los datos sin ordenar: Editar y Eliminar
    // lo usan sobre currentGastosData, no sobre el orden en que se pinta.
    const monthRows = currentGastosData.months?.[currentGastosMonth]?.rows || []
    // La «parte de otros» de un gasto fraccionado no se enseña ni suma aquí (solo
    // se ve tu parte), pero sigue en la tabla oculta: el guardado reconstruye las
    // filas desde el DOM y, si no estuviera, se perdería.
    const ocultas = indicesParteOtrosOcultas(monthRows)
    const indexed = monthRows
        .map((row, index) => ({ row, index }))
        .sort((a, b) => gastoParseDate(a.row.fecha) - gastoParseDate(b.row.fecha))
    const rows = indexed.filter(({ index }) => !ocultas.has(index)).map(({ row }) => row)

    // Los cargos de las mensualidades se intercalan por fecha, solo para verlos:
    // no son filas del mes (no se guardan) y no entran en el total ni en los
    // resúmenes de al lado, porque esos importes ya cuentan como mensualidades.
    const lineas = [
        ...indexed.map(({ row, index }) => ({ dia: gastoParseDate(row.fecha), row, index })),
        ...getMensualidadesDelMes(currentGastosMonth)
    ].sort((a, b) => a.dia - b.dia)

    lineas.forEach((linea) => {
        if (linea.cargo) {
            body.appendChild(buildMensualidadCargoRow(linea.cargo))
            return
        }
        const tr = buildGastoMovementRow(linea.row, linea.index)
        // Estilo en línea: ni el filtro de búsqueda ni las hojas de estilo lo vuelven a mostrar.
        if (ocultas.has(linea.index)) tr.style.display = "none"
        body.appendChild(tr)
    })

    const total = rows.reduce((sum, row) => sum + parseEuroNumber(row.cantidad || ""), 0)
    const totalTr = document.createElement("tr")
    totalTr.className = "gastosTotalRow"
    totalTr.dataset.isTotal = "true"
    totalTr.innerHTML = `<td colspan="4">Total</td><td class="numCell">${formatEuro(total)}</td><td class="rowActionsCell"></td>`
    body.appendChild(totalTr)

    renderGastosMonthSide(rows)
}

// Cargos de las mensualidades que caen en un mes, con su día y su cuenta.
// Sin día definido el cargo va al final y sin fecha, en vez de inventar una.
function getMensualidadesDelMes(monthKey) {
    return (currentGastosData?.mensualidades || []).map(normalizeMensualidad).flatMap((row) =>
        getMensualidadCargos(row)
            .filter((cargo) => cargo.key === monthKey)
            .map((cargo) => ({
                dia: cargo.sinDia ? Infinity : cargo.date.getTime(),
                cargo: {
                    fecha: cargo.sinDia ? "" : formatGastoCargoDate(cargo.date),
                    nombre: row.nombre,
                    tipo: row.categoria || origenDeudaDeFila(row)?.tipo || "Mensualidad",
                    deuda: origenDeudaDeFila(row),
                    importe: row.meses[monthKey],
                    cuenta: row.cuentasCobro[monthKey] || row.cuenta,
                    activa: row.activa,
                    realizada: !cargo.sinDia && cargo.date.getTime() <= Date.now()
                }
            }))
    )
}

function buildMensualidadCargoRow(cargo) {
    const tr = document.createElement("tr")
    tr.className = cargo.realizada ? "gastosMensualidadRow isRealizada" : "gastosMensualidadRow"
    // Que ni el guardado ni la ordenación la tomen por un gasto del mes.
    tr.dataset.mensualidad = "true"
    tr.title = cargo.deuda
        ? `${cargo.deuda.tipo}: se gestiona en ${cargo.deuda.ventana} y no suma al total del mes`
        : "Mensualidad: se gestiona en la pestaña Mensualidades y no suma al total del mes"
    tr.innerHTML = `
        <td data-field="fecha">${escapeGastosHtml(cargo.fecha)}</td>
        <td data-field="cuenta">${escapeGastosHtml(nombreDeCuenta(cargo.cuenta))}</td>
        <td data-field="nombre">${escapeGastosHtml(cargo.nombre)}<span class="gastosMensualidadTag${cargo.deuda ? " esFinanciada" : ""}">${cargo.deuda ? cargo.deuda.etiqueta : "Mensualidad"}</span></td>
        <td data-field="tipo">${escapeGastosHtml(cargo.tipo)}</td>
        <td data-field="cantidad">${formatCellEuroValue(cargo.importe)}</td>
        <td class="rowActionsCell"></td>
    `
    return tr
}

// Al lado de la tabla del mes: en qué se ha gastado y con qué cuenta se ha pagado.
function renderGastosMonthSide(rows) {
    const lado = document.getElementById("gastosResumenLado")
    if (!lado) return
    const mes = GASTOS_MONTHS.find((m) => m.key === currentGastosMonth)?.label || ""
    lado.innerHTML =
        buildDistribucionHtml(
            `Gastos por tipo · ${mes}`,
            agruparImportes(rows, (row) => row.tipo)
        ) +
        buildDistribucionHtml(
            "Gastos por cuenta",
            agruparImportes(rows, (row) => nombreDeCuenta(row.cuenta))
        )
}

function sortGastosByDate() {
    const body = document.getElementById("gastosMovementsBody")
    if (!body) return
    const rows = [...body.querySelectorAll("tr")]
    rows.sort((a, b) => {
        const da = gastoParseDate(a.querySelector('[data-field="fecha"]')?.textContent.trim())
        const db = gastoParseDate(b.querySelector('[data-field="fecha"]')?.textContent.trim())
        return da - db
    })
    rows.forEach((tr) => body.appendChild(tr))
    syncGastosDataFromTables()
    renderCurrentGastosView()
    scheduleGastosAutosave()
}

function gastoParseDate(str) {
    if (!str) return Infinity
    const p = str.split("-")
    if (p.length === 3) return new Date(p[2], p[1] - 1, p[0]).getTime()
    return Infinity
}

function buildGastoMovementRow(row = {}, rowIndex = -1) {
    const tr = document.createElement("tr")
    tr.className = "movDetailRow"
    tr.dataset.rowIndex = String(rowIndex)
    tr.dataset.fecha = String(row.fecha || "")
    tr.dataset.nombre = String(row.nombre || "")
    tr.dataset.tipo = String(normalizeGastoTipo(row.tipo || ""))
    tr.dataset.cantidad = String(row.cantidad || "")
    // La nota no tiene columna: se guarda en la fila y se enseña en el detalle.
    tr.dataset.nota = String(row.nota || "")
    // Vacía = cuenta bancaria. Se conserva al guardar: la fila se reconstruye de aquí.
    tr.dataset.cuenta = String(row.cuenta || "")

    tr.innerHTML = `
        <td data-field="fecha">${escapeGastosHtml(row.fecha || "")}</td>
        <td data-field="cuenta">${escapeGastosHtml(nombreDeCuenta(row.cuenta))}</td>
        <td data-field="nombre">${escapeGastosHtml(row.nombre || "")}</td>
        <td data-field="tipo">${escapeGastosHtml(normalizeGastoTipo(row.tipo || ""))}</td>
        <td data-field="cantidad">${formatCellEuroValue(row.cantidad || "")}</td>
        <td class="rowActionsCell">
            <div class="rowMenu">
                <button type="button" class="rowMenuTrigger" title="Opciones">···</button>
                <div class="rowMenuDropdown">
                    <button type="button" class="rowMenuItem assetRowEditBtn gastosRowEditBtn" data-row-index="${rowIndex}">Editar</button>
                    <hr>
                    <button type="button" class="rowMenuItem rowMenuItemDanger assetRowDeleteBtn gastosRowDeleteBtn" data-row-index="${rowIndex}">Eliminar</button>
                </div>
            </div>
        </td>
    `
    return tr
}

function handleGastosMovementActionClick(event) {
    const editButton = event.target.closest(".gastosRowEditBtn")
    if (editButton) {
        const rowIndex = Number(editButton.dataset.rowIndex)
        openGastoMovementModal(rowIndex)
        return
    }

    const deleteButton = event.target.closest(".gastosRowDeleteBtn")
    if (!deleteButton) {
        // Pulsar la fila (fuera del menú de acciones) abre el detalle con la nota.
        if (event.target.closest(".rowActionsCell")) {
            return
        }
        const row = event.target.closest("tr.movDetailRow")
        if (row) {
            openGastoDetailModal(row)
        }
        return
    }

    const rowIndex = Number(deleteButton.dataset.rowIndex)
    const monthRows = currentGastosData?.months?.[currentGastosMonth]?.rows || []
    const row = monthRows[rowIndex]
    const isEmpty = !row || (!row.fecha && !row.nombre && !row.tipo && parseEuroNumber(row.cantidad || "") === 0)

    // En un gasto fraccionado se va todo el conjunto: su «parte de otros», que no
    // se ve en la tabla, y los ingresos de las devoluciones.
    const indiceOtros = buscarFilaParteOtros(monthRows, row)
    const esFraccionado = indiceOtros >= 0

    const removeRow = () => {
        const year = currentGastosYear
        const month = currentGastosMonth
        const fecha = row?.fecha
        const concepto = conceptoFraccionado(row?.nombre)

        ;[rowIndex, indiceOtros]
            .filter((indice) => indice >= 0)
            .sort((a, b) => b - a)
            .forEach((indice) => monthRows.splice(indice, 1))
        renderCurrentGastosView()
        scheduleGastosAutosave()

        if (esFraccionado) {
            quitarDevolucionesGuardadas(year, month, fecha, concepto).catch((error) =>
                showError("Se eliminó el gasto, pero no se pudieron quitar los ingresos de las devoluciones", error)
            )
        }
    }

    if (isEmpty) {
        removeRow()
        return
    }

    openConfirmModal({
        title: "Eliminar fila",
        message: esFraccionado
            ? "Es un gasto fraccionado: se eliminará también la parte de otros y los ingresos de las devoluciones. ¿Quieres eliminarlo?"
            : "Esta fila tiene contenido. ¿Quieres eliminarla?",
        confirmLabel: "Eliminar",
        onConfirm: async () => {
            removeRow()
        }
    })
}

function handleGastosAnnualBlur(event) {
    const cell = event.target.closest('td[contenteditable="true"]')
    if (!cell) {
        return
    }

    if (cell.dataset.gastosManualMonth) {
        const value = parseEuroNumber(cell.textContent)
        cell.textContent = cell.textContent.trim() === "" ? "" : formatEuro(value)
    }

    syncGastosDataFromTables()
    renderGastosAnnualTable()
    scheduleGastosAutosave()
}

function syncGastosDataFromTables() {
    if (!currentGastosData || !_gastosDataLoaded) {
        return
    }

    if (!document.querySelector(".gastosPage")) {
        return
    }

    if (currentGastosView === "month") {
        const bodyRows = [...document.querySelectorAll("#gastosMovementsBody tr")]
        if (!currentGastosData.months[currentGastosMonth]) {
            currentGastosData.months[currentGastosMonth] = { rows: [] }
        }
        currentGastosData.months[currentGastosMonth].rows = bodyRows
            .filter((tr) => !tr.dataset.isTotal && !tr.dataset.mensualidad)
            .map((rowElement) => {
                return {
                    fecha:
                        rowElement.dataset.fecha ||
                        rowElement.querySelector('[data-field="fecha"]')?.textContent.trim() ||
                        "",
                    nombre:
                        rowElement.dataset.nombre ||
                        rowElement.querySelector('[data-field="nombre"]')?.textContent.trim() ||
                        "",
                    tipo: normalizeGastoTipo(
                        rowElement.dataset.tipo ||
                            rowElement.querySelector('[data-field="tipo"]')?.textContent.trim() ||
                            ""
                    ),
                    cantidad:
                        rowElement.dataset.cantidad ||
                        rowElement.querySelector('[data-field="cantidad"]')?.textContent.trim() ||
                        "",
                    nota: rowElement.dataset.nota || "",
                    cuenta: rowElement.dataset.cuenta || ""
                }
            })
            .filter((row) => row.fecha || row.nombre || row.tipo || parseEuroNumber(row.cantidad) !== 0)
    }
}

function normalizeGastoTipo(value) {
    const label = sanitizeGastoTypeLabel(value)
    const normalized = normalizeComparableGastoText(label)
    const found = getAvailableGastosTypes().find((type) => normalizeComparableGastoText(type) === normalized)
    return found || label
}

function dedupeGastosTypes(values) {
    return values.filter(
        (type, index, array) =>
            array.findIndex((item) => normalizeComparableGastoText(item) === normalizeComparableGastoText(type)) ===
            index
    )
}

async function persistSharedGastosTypes() {
    sharedGastosTypes = await saveSharedGastosTypes(dedupeGastosTypes(sharedGastosTypes))
}

function scheduleGastosAutosave(delay = 500) {
    _gastosHasPendingChanges = true
    window.clearTimeout(gastosAutosaveTimeout)
    gastosAutosaveTimeout = window.setTimeout(async () => {
        try {
            await persistCurrentGastosData()
        } catch (error) {
            // Antes solo se registraba en consola: el usuario seguía editando
            // creyendo que sus cambios estaban guardados.
            showError("No se pudieron guardar los gastos", error)
        }
    }, delay)
}

async function persistCurrentGastosData(options = {}) {
    if (!currentGastosYear || !currentGastosData || !_gastosDataLoaded) {
        return
    }

    syncGastosDataFromTables()
    currentGastosData.gastosTipos = [...sharedGastosTypes]
    window.clearTimeout(gastosAutosaveTimeout)
    gastosAutosaveTimeout = null
    _gastosHasPendingChanges = false
    await persistSharedGastosTypes()
    await guardarGastosConRevision(options)
}

async function flushGastosPendingChanges() {
    if (!_gastosHasPendingChanges) {
        return
    }
    if (!document.getElementById("gastosAnnualBody") && !document.getElementById("gastosMovementsBody")) {
        return
    }

    await persistCurrentGastosData({ keepalive: true })
}

function resetGastosStateForPortfolioSwitch() {
    _gastosDataLoaded = false
    _gastosHasPendingChanges = false
    currentGastosData = null
    gastosBaseSnapshot = null
}

function bindGastosPersistenceGuards() {
    if (gastosPersistenceBound) {
        return
    }

    gastosPersistenceBound = true

    window.addEventListener("beforeunload", () => {
        if (!_gastosHasPendingChanges || !currentGastosYear || !currentGastosData || !_gastosDataLoaded) {
            return
        }

        syncGastosDataFromTables()
        guardarGastosConRevision({ keepalive: true }).catch((error) => {
            console.error("Error al guardar gastos al cerrar la ventana:", error)
        })
    })

    document.addEventListener("visibilitychange", () => {
        if (
            !_gastosHasPendingChanges ||
            document.visibilityState !== "hidden" ||
            !currentGastosYear ||
            !currentGastosData ||
            !_gastosDataLoaded
        ) {
            return
        }

        syncGastosDataFromTables()
        guardarGastosConRevision({ keepalive: true }).catch((error) => {
            console.error("Error al guardar gastos al cambiar de ventana:", error)
        })
    })
}
