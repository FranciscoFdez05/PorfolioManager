// ===== CUENTAS · PASO A PASO =====
// Pestaña «Paso a paso» de la ventana de una cuenta: sigue el saldo movimiento a
// movimiento, del más antiguo al más reciente. Cada paso dice de dónde viene, cuánto
// suma o resta y dibuja el tramo que recorre el saldo; el siguiente empieza donde
// acabó el anterior.
//
// Los datos son los mismos de las demás pestañas (/api/cuentas/<id>/movimientos).

const CNT_PASOS_ANIO_ENTERO = "todo"

/**
 * El saldo antes y después de cada movimiento, en orden cronológico.
 *
 * En una cuenta reiniciada, lo anterior a su inicio ya está en el saldo inicial: se
 * descuenta de la partida para que el recorrido pase por ese saldo el día del inicio.
 * @param {Array<object>} movimientos Los de /api/cuentas/<id>/movimientos.
 * @param {number} saldoInicial
 * @returns {Array<{mov: object, dia: string, importe: number, antes: number, despues: number}>}
 */
function cntPasos(movimientos, saldoInicial) {
    const conSigno = (m) => (m.kind === "entrada" ? 1 : -1) * importeEnCentimos(m.cantidad)
    const lista = cntUnirFraccionados(movimientos || [])
        // Sin día y en una cuenta con inicio no se sabe de cuándo es: no cuenta.
        .filter((m) => !(m.anterior && !m.dia))
        .sort((a, b) => a.orden - b.orden)
    // En céntimos: sumar cientos de importes en coma flotante arrastra error.
    let saldo = Math.round(saldoInicial * 100)
    lista.filter((m) => m.anterior).forEach((m) => (saldo -= conSigno(m)))
    return lista.map((mov) => {
        const antes = saldo
        saldo += conSigno(mov)
        return { mov, dia: mov.dia || "", importe: (saldo - antes) / 100, antes: antes / 100, despues: saldo / 100 }
    })
}

/**
 * Resumen de los pasos de un periodo.
 * @param {Array<object>} pasos Todos los de la cuenta (cntPasos).
 * @param {string} periodo «aaaa» o «aaaa-mm»; vacío es lo que no tiene fecha.
 * @returns {{pasos: Array<object>, inicio: number, final: number, previsto: number,
 *     entradas: number, salidas: number}} `final` es sin lo pendiente; `previsto`, con ello.
 */
function cntPasosDelPeriodo(pasos, periodo) {
    const dentro = pasos.filter((p) => (periodo ? p.dia.startsWith(periodo) : !p.dia))
    const ocurridos = dentro.filter((p) => !p.mov.pendiente)
    const suma = (signo) => ocurridos.reduce((s, p) => s + Math.max(0, signo * Math.round(p.importe * 100)), 0) / 100
    const inicio = dentro.length ? dentro[0].antes : 0
    return {
        pasos: dentro,
        inicio,
        final: ocurridos.length ? ocurridos[ocurridos.length - 1].despues : inicio,
        previsto: dentro.length ? dentro[dentro.length - 1].despues : inicio,
        entradas: suma(1),
        salidas: suma(-1)
    }
}

/**
 * Escala común de las barras de un periodo, en % del ancho.
 * @param {Array<{antes: number, despues: number}>} pasos
 * @returns {(valor: number) => number}
 */
function cntPasosEscala(pasos) {
    const saldos = pasos.flatMap((p) => [p.antes, p.despues])
    const min = Math.min(...saldos)
    const tramo = Math.max(...saldos) - min
    // Un margen a cada lado para que el punto final no se corte.
    return (valor) => (tramo ? 3 + ((valor - min) / tramo) * 94 : 50)
}

// Mes con el que se abre un año: el último en que ya ha pasado algo.
function cntPasosMesPorDefecto(pasos, year) {
    const delAnio = pasos.filter((p) => p.dia.startsWith(year))
    const ultimo = delAnio.filter((p) => !p.mov.pendiente).pop() || delAnio[0]
    return ultimo ? CNT_MESES_CLAVE[Number(ultimo.dia.slice(5, 7)) - 1] : CNT_PASOS_ANIO_ENTERO
}

function cntVistaPasos() {
    return `
        <div class="cntIGBarra"><div class="cntYears"></div></div>
        <div class="cntMeses"></div>
        <div class="cntPasosResumen"></div>
        <div class="cntPasos"><p class="overviewEmpty">Cargando…</p></div>`
}

async function cntMontarPasos(modal, cuenta) {
    let movimientos
    try {
        movimientos = await cntCargarMovimientosCuenta(cuenta.id)
    } catch (error) {
        console.error("Error cargando los movimientos de la cuenta:", error)
        const caja = modal.querySelector(".cntPasos")
        if (caja) caja.innerHTML = '<p class="overviewEmpty">No se pudieron cargar los movimientos de la cuenta.</p>'
        return
    }
    // La pestaña puede haber cambiado mientras llegaba la respuesta.
    if (cntPanel?.vista !== "pasos" || cntPanel.cuentaId !== cuenta.id) return
    cntPanel.pasos = cntPasos(movimientos, parseEuroNumber(cuenta.saldo_inicial))
    // Al pulsar un paso, su detalle se busca aquí, como en las tablas.
    cntPanel.lista = cntPanel.pasos.map((p) => p.mov)
    cntRenderPasos(modal, cuenta)
}

function cntRenderPasos(modal, cuenta) {
    const caja = modal.querySelector(".cntPasos")
    if (!caja) return
    const todos = cntPanel.pasos || []
    const filtros = cntPanel.filtros.pasos
    const years = [...new Set(todos.map((p) => p.dia.slice(0, 4) || CNT_SIN_FECHA))].sort().reverse()
    if (!years.length) {
        caja.innerHTML = '<p class="overviewEmpty">Esta cuenta no tiene movimientos.</p>'
        return
    }
    const actual = String(new Date().getFullYear())
    if (!years.includes(filtros.year)) {
        filtros.year = years.includes(actual) ? actual : years[0]
        filtros.mes = ""
    }
    const sinFecha = filtros.year === CNT_SIN_FECHA
    if (!filtros.mes) filtros.mes = cntPasosMesPorDefecto(todos, filtros.year)

    modal.querySelector(".cntYears").innerHTML = cntSegmento(
        years.map((y) => [y, y === CNT_SIN_FECHA ? "Sin fecha" : y]),
        filtros.year,
        "data-cnt-year",
        "Año"
    )
    const meses = modal.querySelector(".cntMeses")
    meses.innerHTML = sinFecha
        ? ""
        : cntSegmento(
              [[CNT_PASOS_ANIO_ENTERO, "Todo el año"], ...CNT_MESES_CLAVE.map((c, i) => [c, CNT_MESES_CORTOS[i]])],
              filtros.mes,
              "data-cnt-mes",
              "Mes"
          )
    const conPasos = new Set(todos.filter((p) => p.dia.startsWith(filtros.year)).map((p) => Number(p.dia.slice(5, 7))))
    meses.querySelectorAll("[data-cnt-mes]").forEach((b) => {
        const mes = CNT_MESES_CLAVE.indexOf(b.dataset.cntMes) + 1
        b.classList.toggle("cntMesVacio", mes > 0 && !conPasos.has(mes))
    })

    const mes = CNT_MESES_CLAVE.indexOf(filtros.mes) + 1
    const periodo = sinFecha ? "" : filtros.year + (mes ? `-${String(mes).padStart(2, "0")}` : "")
    const datos = cntPasosDelPeriodo(todos, periodo)
    modal.querySelector(".cntPasosResumen").innerHTML = datos.pasos.length ? cntPasosResumenHtml(datos) : ""
    caja.innerHTML = datos.pasos.length
        ? cntPasosHtml(datos.pasos, cuenta)
        : '<p class="overviewEmpty">No hay movimientos en este periodo.</p>'
}

// Arriba, el periodo en una frase: con cuánto empezó, qué entró, qué salió y cómo acabó.
function cntPasosResumenHtml({ inicio, final, previsto, entradas, salidas, pasos }) {
    const bloque = (titulo, valor, clase = "") =>
        `<div class="cntPasosBloque"><span>${titulo}</span><strong class="${clase}">${valor}</strong></div>`
    const signo = (texto) => `<span class="cntPasosSigno" aria-hidden="true">${texto}</span>`
    const negativo = (valor) => (valor < 0 ? "cuentasNeg" : "")
    return [
        bloque("Empezó con", formatEuro(inicio), negativo(inicio)),
        signo("+"),
        bloque("Entró", formatEuro(entradas), "cuentasPos"),
        signo("−"),
        bloque("Salió", formatEuro(salidas), "cuentasNeg"),
        signo("="),
        bloque(pasos.some((p) => p.mov.pendiente) ? "Tiene hoy" : "Acabó con", formatEuro(final), negativo(final)),
        pasos.some((p) => p.mov.pendiente)
            ? signo("→") + bloque("Previsto", formatEuro(previsto), negativo(previsto))
            : ""
    ].join("")
}

function cntPasosHtml(pasos, cuenta) {
    const x = cntPasosEscala(pasos)
    const marca = (texto) => `<li class="cntPasoMarca"><span>${escapeGastosHtml(texto)}</span></li>`
    const html = []
    let diaPrevio = null
    pasos.forEach((paso, i) => {
        const previo = pasos[i - 1]
        // Aquí se cruza el día del reinicio: el saldo es el que se escribió.
        if (previo?.mov.anterior && !paso.mov.anterior)
            html.push(
                marca(`Reinicio del ${cntFechaInicioTexto(cuenta.inicio)} · saldo real ${formatEuro(paso.antes)}`)
            )
        if (paso.mov.pendiente && !previo?.mov.pendiente) html.push(marca("Hoy · lo siguiente aún no ha llegado"))
        if (paso.dia !== diaPrevio)
            html.push(`<li class="cntPasoDia">${escapeGastosHtml(cntPasoDiaTexto(paso.dia))}</li>`)
        diaPrevio = paso.dia
        html.push(cntPasoHtml(paso, x))
    })
    return `<ol class="cntPasosLista">${html.join("")}</ol>`
}

function cntPasoDiaTexto(dia) {
    if (!dia) return "Sin fecha"
    const [anio, mes, numero] = dia.split("-").map(Number)
    return new Date(anio, mes - 1, numero).toLocaleDateString(uiLocale(), {
        weekday: "short",
        day: "numeric",
        month: "long",
        year: "numeric"
    })
}

function cntPasoHtml({ mov, importe, antes, despues }, x) {
    const sube = importe >= 0
    const origen = CNT_ORIGENES[mov.origen]?.etiqueta || mov.origen
    const esTransferencia = mov.origen === "transferencia" || mov.origen === "comision"
    const contraparte = mov.contraparte
        ? (esTransferencia ? (mov.kind === "entrada" ? "desde " : "hacia ") : "") + mov.contraparte
        : ""
    const desde = Math.min(x(antes), x(despues))
    const ancho = Math.abs(x(despues) - x(antes))
    const clases = ["cntPaso", sube ? "cntPasoSube" : "cntPasoBaja", mov.pendiente ? "cntPasoPendiente" : ""]
    return `
        <li>
            <button type="button" class="${clases.filter(Boolean).join(" ")}" data-orden="${mov.orden}" title="Ver el detalle">
                <span class="cntPasoPunto" aria-hidden="true">${sube ? "+" : "−"}</span>
                <span class="cntPasoTexto">
                    <span class="cntPasoNombre">${escapeGastosHtml(mov.nombre || origen)}</span>
                    <span class="cntPasoOrigen">${escapeGastosHtml([origen, contraparte, mov.pendiente ? "pendiente" : ""].filter(Boolean).join(" · "))}</span>
                </span>
                <span class="cntPasoBarra" aria-hidden="true">
                    <span class="cntPasoTramo" style="left:${desde.toFixed(2)}%;width:${ancho.toFixed(2)}%"></span>
                    <span class="cntPasoFin" style="left:${x(despues).toFixed(2)}%"></span>
                </span>
                <span class="cntPasoImporte ${sube ? "cuentasPos" : "cuentasNeg"}">${cntSigned(importe)}</span>
                <span class="cntPasoSaldo"><span class="cntPasoSaldoTitulo">Queda</span><span class="${despues < 0 ? "cuentasNeg" : ""}">${formatEuro(despues)}</span></span>
            </button>
        </li>`
}
