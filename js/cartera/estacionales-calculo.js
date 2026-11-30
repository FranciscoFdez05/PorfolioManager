// Planificación > Estacionales: cálculos puros, sin DOM ni red.
//
// La página (estacionales.js) pide a /api/activos/<id>/grafico (rango TODO) la
// serie diaria de cada activo: cuántos euros valía la posición que tenías cada
// día, el precio en euros de ese día y tus compras y ventas con su precio. Aquí
// se convierte en lo que pintan el gráfico de años superpuestos, la tabla
// mensual y la comparativa:
//   - la posición de cada día (cantidad y precio), en un día común a todas las bolsas;
//   - el resultado de cada día de tu dinero: lo que tenías ayer por lo que se
//     movió el precio, más lo que ganaste o perdiste al comprar o vender lejos
//     del cierre; el dinero que metes o sacas no cuenta como ganancia;
//   - ese resultado acumulado por año y por mes, en euros o en %;
//   - el resumen por meses (media, años al alza) y por años.

const EST_SEGUNDOS_DIA = 86400
// El feed fecha la vela diaria en la apertura de la sesión, en UTC: Xetra a las
// 7:00, Nueva York a las 13:30, Tokio a las 0:00, y el oro o las divisas a las
// 21:00-23:00 del día anterior, porque su sesión abre la víspera. Sumar 4 horas
// lleva esas aperturas nocturnas al día que cotizan sin mover las demás (ninguna
// bolsa abre entre las 20:00 y las 24:00 UTC para el mismo día). Así las velas
// de dos mercados del mismo día caen en la misma fecha sin listas por bolsa.
const EST_DESFASE_SESION_SEGUNDOS = 4 * 3600
// Un año cuyo primer día con dinero cae en su primera semana cuenta como entero:
// el 1 de enero es festivo en las bolsas y el primer día hábil puede ser el 2 o
// el 5. Más tarde, el año arrancó a mitad (primera compra) y se marca con *.
const EST_DIAS_GRACIA_INICIO_ANIO = 7
const EST_MODO_EUROS = "eur"
const EST_MODO_PCT = "pct"
const EST_FUENTE_VELAS = "tradingview"
// Puntos que el servidor añade al precio de cada compra o venta, a la hora en que
// se hizo: no son un cierre y moverían el resultado del día dos veces.
const EST_FUENTE_OPERACION = "operacion"

/**
 * Día de sesión de una vela diaria, como número de días desde el 1-1-1970.
 *
 * @param {number} ts Instante de la vela en segundos (apertura de la sesión, UTC).
 * @returns {number} Día de sesión.
 *
 * @example
 * estDiaSesion(Date.UTC(2026, 0, 4, 22) / 1000) // día del 5-1-2026 (abre la víspera)
 */
function estDiaSesion(ts) {
    return Math.floor((ts + EST_DESFASE_SESION_SEGUNDOS) / EST_SEGUNDOS_DIA)
}

/**
 * Instante que representa un día de sesión: su mediodía UTC.
 *
 * @param {number} dia Día de sesión (estDiaSesion).
 * @returns {number} Segundos desde el 1-1-1970.
 */
function estTsDeDia(dia) {
    return dia * EST_SEGUNDOS_DIA + EST_SEGUNDOS_DIA / 2
}

/**
 * Año, mes y día del mes de un día de sesión.
 *
 * @param {number} dia Día de sesión.
 * @returns {{anio: number, mes: number, diaMes: number}} Mes de 0 a 11.
 */
function estFechaDeDia(dia) {
    const fecha = new Date(dia * EST_SEGUNDOS_DIA * 1000)
    return { anio: fecha.getUTCFullYear(), mes: fecha.getUTCMonth(), diaMes: fecha.getUTCDate() }
}

/**
 * Día de un punto de la serie del gráfico de la ficha.
 *
 * Las velas van fechadas en la apertura de su sesión (estDiaSesion). Los
 * snapshots propios son el último de cada día natural UTC, así que su día es
 * el de su instante: sumarles 4 horas pasaría los de última hora al siguiente.
 *
 * @param {{ts: number, fuente?: string}} punto Punto de /api/activos/<id>/grafico.
 * @returns {number} Día de sesión.
 */
function estDiaDePunto(punto) {
    return punto.fuente === EST_FUENTE_VELAS ? estDiaSesion(punto.ts) : Math.floor(punto.ts / EST_SEGUNDOS_DIA)
}

/**
 * Fecha natural a la que corresponde la cantidad de un punto.
 *
 * El servidor calcula la cantidad de una vela con la fecha local de su
 * instante, no con su sesión: la vela del oro que abre a las 22:00 UTC del
 * domingo lleva la cantidad del domingo aunque su cierre sea el del lunes. Se
 * lee con la hora local del navegador, que es la del servidor en una
 * instalación propia. Los snapshots guardan el valor real de su momento.
 *
 * @param {{ts: number, fuente?: string}} punto Punto de /api/activos/<id>/grafico.
 * @returns {number} Día (días desde el 1-1-1970).
 */
function estDiaDeCantidad(punto) {
    if (punto.fuente !== EST_FUENTE_VELAS) return estDiaDePunto(punto)
    const fecha = new Date(punto.ts * 1000)
    return Date.UTC(fecha.getFullYear(), fecha.getMonth(), fecha.getDate()) / (EST_SEGUNDOS_DIA * 1000)
}

/**
 * Día de una operación a partir de su fecha «dd-mm-aaaa».
 *
 * @param {string} texto Fecha de la operación.
 * @returns {number|null} Día, o null si no se entiende.
 */
function estDiaDeFecha(texto) {
    const partes = /^(\d{2})-(\d{2})-(\d{4})$/.exec(String(texto || ""))
    if (!partes) return null
    return Date.UTC(Number(partes[3]), Number(partes[2]) - 1, Number(partes[1])) / (EST_SEGUNDOS_DIA * 1000)
}

/**
 * Compras y ventas con precio, por día y con la cantidad con signo.
 *
 * @param {Array<{tipo: string, fecha: string, cantidad: number, precioEur: number|null}>|null} operaciones
 *     Operaciones de /api/activos/<id>/grafico.
 * @returns {{dia: number, cantidad: number, precio: number|null}[]} En orden de
 *     fecha; la cantidad es positiva en las compras y negativa en las ventas.
 */
function estOperacionesPorDia(operaciones) {
    return (operaciones || [])
        .map((operacion) => {
            const signo = operacion?.tipo === "compra" ? 1 : operacion?.tipo === "venta" ? -1 : 0
            const cantidad = Number(operacion?.cantidad)
            const precio = Number(operacion?.precioEur)
            return {
                dia: estDiaDeFecha(operacion?.fecha),
                cantidad: signo * (Number.isFinite(cantidad) ? cantidad : 0),
                precio: Number.isFinite(precio) && precio > 0 ? precio : null
            }
        })
        .filter((operacion) => operacion.dia !== null && operacion.cantidad !== 0)
        .sort((a, b) => a.dia - b.dia)
}

/**
 * Posición de un activo cada día: precio en euros, cantidad que tenías y lo
 * que movieron ese día tus compras y ventas.
 *
 * La cantidad sale de dividir el valor de la posición entre el precio, que es
 * como lo da el servidor (valor = cantidad × precio), y se coloca en su fecha
 * natural (estDiaDeCantidad). Las operaciones se apuntan en el primer día con
 * precio desde su fecha:
 *   - `ajuste`: lo que ganaste o perdiste por comprar o vender a un precio
 *     distinto del cierre del día (cantidad × (cierre − precio pagado));
 *   - `entrada`: el dinero que metiste ese día, que también trabaja ese día.
 *
 * @param {Array<{ts: number, valor: number, precio: number|null, fuente?: string}>|null} puntos
 *     Puntos de /api/activos/<id>/grafico.
 * @param {object[]|null} [operaciones] Operaciones de la misma respuesta.
 * @returns {Map<number, {precio: number, cantidad: number, ajuste: number, entrada: number}>}
 *     Día -> posición, en orden de fecha. Con dos puntos el mismo día queda el último.
 */
function estPosicionPorDia(puntos, operaciones = null) {
    const validos = (puntos || [])
        .filter(
            (punto) =>
                punto &&
                punto.fuente !== EST_FUENTE_OPERACION &&
                Number.isFinite(punto.ts) &&
                Number.isFinite(punto.precio) &&
                punto.precio > 0
        )
        .sort((a, b) => a.ts - b.ts)
    const precios = new Map()
    const cantidades = new Map()
    validos.forEach((punto) => {
        const valor = Number(punto.valor)
        precios.set(estDiaDePunto(punto), punto.precio)
        cantidades.set(estDiaDeCantidad(punto), Number.isFinite(valor) && valor > 0 ? valor / punto.precio : 0)
    })

    const diasCantidad = [...cantidades.keys()].sort((a, b) => a - b)
    const pendientes = estOperacionesPorDia(operaciones)
    const posicion = new Map()
    let indiceCantidad = -1
    let indiceOperacion = 0
    ;[...precios.keys()]
        .sort((a, b) => a - b)
        .forEach((dia) => {
            while (indiceCantidad + 1 < diasCantidad.length && diasCantidad[indiceCantidad + 1] <= dia) {
                indiceCantidad++
            }
            const precio = precios.get(dia)
            let ajuste = 0
            let entrada = 0
            while (indiceOperacion < pendientes.length && pendientes[indiceOperacion].dia <= dia) {
                const { cantidad, precio: pagado } = pendientes[indiceOperacion++]
                // Sin precio se toma el cierre: no suma ajuste, pero sí entra el dinero.
                const efectivo = pagado ?? precio
                ajuste += cantidad * (precio - efectivo)
                if (cantidad > 0) entrada += cantidad * efectivo
            }
            const diaCantidad = indiceCantidad >= 0 ? diasCantidad[indiceCantidad] : -Infinity
            // La cantidad sabida puede ser de unos días antes (la vela del oro del
            // viernes lleva la del jueves y la siguiente es la del domingo): las
            // operaciones de entre medias aún no están en ella y se suman aquí.
            const sinContar = pendientes
                .filter((operacion) => operacion.dia > diaCantidad && operacion.dia <= dia)
                .reduce((total, operacion) => total + operacion.cantidad, 0)
            posicion.set(dia, {
                precio,
                cantidad: Math.max(0, (indiceCantidad >= 0 ? cantidades.get(diaCantidad) : 0) + sinContar),
                ajuste,
                entrada
            })
        })
    return posicion
}

/**
 * Si un activo llegó a estar en cartera algún día de su serie.
 *
 * @param {Map<number, {cantidad: number}>} posicion Salida de estPosicionPorDia.
 * @returns {boolean} true si algún día tuvo cantidad.
 */
function estTuvoPosicion(posicion) {
    return [...(posicion?.values() || [])].some((dia) => dia.cantidad > 0)
}

/**
 * Resultado diario en euros de un conjunto de posiciones reales.
 *
 * Cada día, cada activo con precio gana lo que tenías el día anterior por lo
 * que se movió su precio: cantidad de ayer × (precio de hoy − precio de ayer),
 * más lo que ganaste o perdiste al comprar o vender por encima o por debajo
 * del cierre (el `ajuste` de estPosicionPorDia). El dinero que metes o sacas no
 * es ganancia. El capital del día es lo que valía todo lo que tenías al cierre
 * anterior, también lo de los mercados que hoy no abren (cuentan como 0 % y su
 * dinero sigue invertido), más lo que metiste ese día; es la base del %.
 *
 * @param {Map<number, {precio: number, cantidad: number, ajuste?: number, entrada?: number}>[]} posiciones
 *     Una por activo (estPosicionPorDia).
 * @returns {{dia: number, resultado: number, capital: number}[]} Solo los días con
 *     dinero invertido, en orden de fecha.
 *
 * @example
 * estDiarioDinero([new Map([[1, { precio: 10, cantidad: 2 }], [2, { precio: 11, cantidad: 2 }]])])
 * // [{ dia: 2, resultado: 2, capital: 20 }]
 */
function estDiarioDinero(posiciones) {
    const validas = (posiciones || []).filter((posicion) => posicion?.size)
    const dias = [...new Set(validas.flatMap((posicion) => [...posicion.keys()]))].sort((a, b) => a - b)
    const ultimos = validas.map(() => null)
    const diario = []
    dias.forEach((dia) => {
        let resultado = 0
        let capital = 0
        validas.forEach((posicion, i) => {
            const previo = ultimos[i]
            if (previo && previo.cantidad > 0) capital += previo.cantidad * previo.precio
            const hoy = posicion.get(dia)
            if (!hoy) return
            if (previo && previo.cantidad > 0) resultado += previo.cantidad * (hoy.precio - previo.precio)
            resultado += hoy.ajuste || 0
            capital += hoy.entrada || 0
            ultimos[i] = hoy
        })
        if (capital > 0) diario.push({ dia, resultado, capital })
    })
    return diario
}

/**
 * Suma un día al acumulado, en euros o en % compuesto.
 *
 * El % encadena la rentabilidad de cada día sobre el capital de ese día, así
 * que mide cómo trabajó tu dinero sin que pese cuánto metiste o sacaste.
 *
 * @param {number} acumulado Lo acumulado hasta ayer (euros, o % si modo es "pct").
 * @param {{resultado: number, capital: number}} registro Un día de estDiarioDinero.
 * @param {"eur"|"pct"} modo Euros o %.
 * @returns {number} Lo acumulado con el día.
 */
function estAcumular(acumulado, registro, modo) {
    if (modo !== EST_MODO_PCT) return acumulado + registro.resultado
    return ((1 + acumulado / 100) * (1 + registro.resultado / registro.capital) - 1) * 100
}

/**
 * Agrupa el diario por año natural.
 *
 * @param {{dia: number}[]} diario Salida de estDiarioDinero.
 * @returns {Map<number, object[]>} Año -> sus días, en orden de fecha.
 */
function estDiarioPorAnio(diario) {
    const porAnio = new Map()
    ;(diario || []).forEach((registro) => {
        const { anio } = estFechaDeDia(registro.dia)
        if (!porAnio.has(anio)) porAnio.set(anio, [])
        porAnio.get(anio).push(registro)
    })
    return porAnio
}

/**
 * Si un año arrancó sin dinero y se empezó a invertir a mitad.
 *
 * @param {{dia: number}[]} delAnio Días del año con dinero, en orden.
 * @returns {boolean} true si el primero cae pasada la primera semana.
 */
function estAnioParcial(delAnio) {
    const { mes, diaMes } = estFechaDeDia(delAnio[0].dia)
    return mes > 0 || diaMes > EST_DIAS_GRACIA_INICIO_ANIO
}

/**
 * Resultado acumulado desde el 1 de enero, día a día, de cada año.
 *
 * Mismo formato que assetGraficoSeriesEstacionales (assets-grafico-modos.js),
 * para pintarlo con el mismo gráfico de la ficha.
 *
 * @param {{dia: number, resultado: number, capital: number}[]} diario Salida de estDiarioDinero.
 * @param {"eur"|"pct"} modo Euros o %.
 * @returns {{anio: number, valores: (number|null)[], precios: null[], parcial: boolean,
 *     ultimo: number, ultimoDia: number}[]} Del año más antiguo al más reciente.
 */
function estSeriesAnuales(diario, modo) {
    const porAnio = estDiarioPorAnio(diario)
    return [...porAnio.keys()]
        .sort((a, b) => a - b)
        .map((anio) => {
            const delAnio = porAnio.get(anio)
            const valores = new Array(assetGraficoDiasEstacional).fill(null)
            let acumulado = 0
            let ultimoDia = 0
            delAnio.forEach((registro) => {
                acumulado = estAcumular(acumulado, registro, modo)
                const { mes, diaMes } = estFechaDeDia(registro.dia)
                ultimoDia = assetGraficoDiaEstacional(mes, diaMes)
                valores[ultimoDia] = acumulado
            })
            return {
                anio,
                valores,
                precios: valores.map(() => null),
                parcial: estAnioParcial(delAnio),
                ultimo: acumulado,
                ultimoDia
            }
        })
}

/**
 * Tabla de resultado mensual por años.
 *
 * Mismo formato que detMkTablaMensual (assets-detalle-mercado.js). Un mes sin
 * ningún día con dinero queda en null: no tener nada invertido no es un 0 %.
 *
 * @param {{dia: number, resultado: number, capital: number}[]} diario Salida de estDiarioDinero.
 * @param {"eur"|"pct"} modo Euros o %.
 * @returns {{anyos: Array<{anyo: number, meses: Array<number|null>, total: number, parcial: boolean}>}}
 *     Del año más reciente al más antiguo.
 */
function estTablaMensual(diario, modo) {
    const porAnio = estDiarioPorAnio(diario)
    const anyos = [...porAnio.keys()]
        .sort((a, b) => b - a)
        .map((anyo) => {
            const delAnio = porAnio.get(anyo)
            const meses = Array(12).fill(null)
            let total = 0
            delAnio.forEach((registro) => {
                const { mes } = estFechaDeDia(registro.dia)
                meses[mes] = estAcumular(meses[mes] ?? 0, registro, modo)
                total = estAcumular(total, registro, modo)
            })
            return { anyo, meses, total, parcial: estAnioParcial(delAnio) }
        })
    return { anyos }
}

/**
 * Resultado de cada año y de todo el periodo.
 *
 * @param {{dia: number, resultado: number, capital: number}[]} diario Salida de estDiarioDinero.
 * @param {"eur"|"pct"} modo Euros o %.
 * @returns {{porAnio: Map<number, number>, total: number|null, desde: number|null}}
 *     `total` y `desde` (primer día con dinero) son null sin ningún día.
 */
function estTotales(diario, modo) {
    const porAnio = new Map()
    let total = 0
    ;(diario || []).forEach((registro) => {
        const { anio } = estFechaDeDia(registro.dia)
        porAnio.set(anio, estAcumular(porAnio.get(anio) ?? 0, registro, modo))
        total = estAcumular(total, registro, modo)
    })
    const hay = Boolean(diario?.length)
    return { porAnio, total: hay ? total : null, desde: hay ? diario[0].dia : null }
}

/**
 * Años cerrados de la tabla mensual: todos menos el que está en curso.
 *
 * Un año en que empezaste a invertir a mitad cuenta: es lo que ganó o perdió tu
 * dinero ese año. El año en curso no, porque aún no ha terminado.
 *
 * @param {{anyos: Array<{anyo: number, total: number|null}>}} tabla Salida de estTablaMensual.
 * @param {number} anioActual Año natural en curso.
 * @returns {Array<{anyo: number, total: number}>} Filas de los años cerrados.
 */
function estAniosCerrados(tabla, anioActual) {
    return (tabla?.anyos || []).filter((fila) => fila.total !== null && fila.anyo !== anioActual)
}

/**
 * Media y años al alza de cada columna de la tabla mensual.
 *
 * Los meses cuentan todos los años que los tienen. La columna del año cuenta
 * solo los años cerrados (estAniosCerrados), igual que la cabecera.
 *
 * @param {{anyos: Array<{anyo: number, meses: Array<number|null>, total: number|null}>}} tabla
 *     Salida de estTablaMensual.
 * @param {number} anioActual Año natural en curso.
 * @returns {{media: number|null, subidas: number, caidas: number, total: number}[]}
 *     Trece columnas: los doce meses y el año.
 */
function estResumenColumnas(tabla, anioActual) {
    const cerrados = estAniosCerrados(tabla, anioActual)
    return Array.from({ length: 13 }, (_valor, columna) => {
        const valores = (columna < 12 ? tabla?.anyos || [] : cerrados)
            .map((fila) => (columna < 12 ? fila.meses[columna] : fila.total))
            .filter((valor) => valor !== null && Number.isFinite(valor))
        const suma = valores.reduce((acumulado, valor) => acumulado + valor, 0)
        return {
            media: valores.length ? suma / valores.length : null,
            subidas: valores.filter((valor) => valor > 0).length,
            caidas: valores.filter((valor) => valor < 0).length,
            total: valores.length
        }
    })
}

/**
 * Cifras de cabecera: año en curso, media anual, años al alza y mejor y peor mes.
 *
 * @param {{anyos: Array<{anyo: number, meses: Array<number|null>, total: number|null}>}} tabla
 *     Salida de estTablaMensual.
 * @param {number} anioActual Año natural en curso.
 * @returns {{ytd: number|null, mediaAnual: number|null, aniosCerrados: number,
 *     aniosAlza: number, mejorMes: {mes: number, media: number}|null,
 *     peorMes: {mes: number, media: number}|null}}
 */
function estResumenCabecera(tabla, anioActual) {
    const filas = tabla?.anyos || []
    const enCurso = filas.find((fila) => fila.anyo === anioActual)
    const cerrados = estAniosCerrados(tabla, anioActual)
    const suma = cerrados.reduce((acumulado, fila) => acumulado + fila.total, 0)
    const meses = estResumenColumnas(tabla, anioActual)
        .slice(0, 12)
        .map((columna, mes) => ({ mes, media: columna.media }))
        .filter((columna) => columna.media !== null)
    const ordenados = [...meses].sort((a, b) => b.media - a.media)
    return {
        ytd: enCurso?.total ?? null,
        mediaAnual: cerrados.length ? suma / cerrados.length : null,
        aniosCerrados: cerrados.length,
        aniosAlza: cerrados.filter((fila) => fila.total > 0).length,
        mejorMes: ordenados[0] ?? null,
        peorMes: ordenados.length > 1 ? ordenados[ordenados.length - 1] : null
    }
}

/**
 * Qué activos quedan elegidos al pulsar un tipo (Cripto, Acciones…).
 *
 * Con todo elegido, pulsar un tipo deja solo ese tipo. Si no, el tipo se añade
 * o, si ya estaba entero, se quita. Quitar el último deja todo elegido otra vez:
 * no elegir nada no enseña nada.
 *
 * @param {{id: string, tipo: string}[]} activos Todos los activos de la página.
 * @param {Set<string>} elegidos Ids elegidos ahora.
 * @param {string} tipo Tipo pulsado.
 * @returns {Set<string>} Ids elegidos tras pulsar.
 *
 * @example
 * estAlternarTipo([{ id: "a", tipo: "cripto" }, { id: "b", tipo: "etfs" }], new Set(["a", "b"]), "cripto")
 * // Set { "a" }
 */
function estAlternarTipo(activos, elegidos, tipo) {
    const todos = activos.map((activo) => activo.id)
    const delTipo = activos.filter((activo) => activo.tipo === tipo).map((activo) => activo.id)
    if (todos.every((id) => elegidos.has(id))) return new Set(delTipo)
    const siguiente = new Set(elegidos)
    if (delTipo.every((id) => elegidos.has(id))) delTipo.forEach((id) => siguiente.delete(id))
    else delTipo.forEach((id) => siguiente.add(id))
    return siguiente.size ? siguiente : new Set(todos)
}
