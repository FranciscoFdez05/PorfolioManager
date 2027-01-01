// Cambio de año: pasa al año en curso las mensualidades y los ingresos
// recurrentes del anterior, sin que haya que crearlo con «Añadir año».
//
// Se hace una sola vez por año y cartera. Lo recuerda el ajuste `anioHeredado`,
// y no el hecho de que el año exista: el Atajo de iOS puede crearlo antes con un
// gasto suelto, y quien borre después sus mensualidades no quiere que vuelvan.

let _anioNuevoEnCurso = null

/**
 * Copia a `actual` las filas fijas del año anterior más cercano.
 *
 * Si el año ya tiene filas propias no se toca: se creó a mano.
 *
 * @param {string} ruta "/api/gastos" o "/api/ingresos".
 * @param {string} campo "mensualidades" o "recurrentes".
 * @param {(origen: object[], destino: object[]) => {nuevas: object[]}} elegir
 * @param {string} actual Año en curso.
 * @returns {Promise<number>} Cuántas filas se han copiado.
 */
async function heredarFilasDelAnioAnterior(ruta, campo, elegir, actual) {
    const { years } = await Api.get(ruta)
    const anteriores = (years || []).map(Number).filter((year) => year < Number(actual))
    if (!anteriores.length) return 0

    const destino = await Api.get(`${ruta}/${actual}`)
    const filas = destino[campo] || []
    // Las cuotas de deudas las genera el servidor: no cuentan como propias.
    if (filas.some((fila) => !fila.financiacionId)) return 0

    const origen = await Api.get(`${ruta}/${Math.max(...anteriores)}`)
    const { nuevas } = elegir(origen[campo], filas)
    // Un año sin guardar se guarda aunque no herede nada: es lo que hace que el
    // servidor le ponga las cuotas de las deudas.
    if (!nuevas.length && destino.revision) return 0
    await Api.post(`${ruta}/${actual}`, { ...destino, [campo]: [...filas, ...nuevas] })
    return nuevas.length
}

async function _heredarAnio(actual) {
    const mensualidades = await heredarFilasDelAnioAnterior(
        "/api/gastos",
        "mensualidades",
        getMensualidadesParaCopiar,
        actual
    )
    const recurrentes = await heredarFilasDelAnioAnterior(
        "/api/ingresos",
        "recurrentes",
        getRecurrentesParaCopiar,
        actual
    )
    await Api.post("/api/settings", { anioHeredado: actual })
    window._anioHeredado = actual

    const partes = []
    if (mensualidades) partes.push(mensualidades === 1 ? "1 mensualidad" : `${mensualidades} mensualidades`)
    if (recurrentes) partes.push(recurrentes === 1 ? "1 ingreso recurrente" : `${recurrentes} ingresos recurrentes`)
    if (partes.length) showToast(`Año ${actual} preparado con ${partes.join(" y ")}.`, { type: "success" })
}

/**
 * Prepara el año en curso si todavía no se ha hecho. Se llama al abrir cada
 * página, así que también cubre una pestaña que pasa abierta la Nochevieja.
 *
 * Nunca falla: si algo va mal, la página se abre igual y se reintenta en la
 * siguiente. Sin los ajustes cargados no hace nada, porque no se sabría si ya
 * se hizo.
 *
 * @returns {Promise<void>}
 */
async function prepararAnioEnCurso() {
    const actual = String(new Date().getFullYear())
    if (window._anioHeredado === undefined || window._anioHeredado >= actual) return
    _anioNuevoEnCurso ??= _heredarAnio(actual)
        .catch((error) => console.error("No se pudo preparar el año en curso:", error))
        .finally(() => {
            _anioNuevoEnCurso = null
        })
    await _anioNuevoEnCurso
}
