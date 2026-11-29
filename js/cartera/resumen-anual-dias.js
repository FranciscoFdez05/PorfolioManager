// Planificación > Resumen anual: días y velas diarias extremos de la cartera.
//
// Las clasificaciones y la serie de velas llegan hechas de
// /api/portfolio/dias-extremos (core/dias_extremos.py). Aquí se elige qué
// clasificación enseñar (año o histórico, € o %), se pintan las tablas y, al
// pulsar una fila, el gráfico de velas alrededor de ese día con su vela
// destacada. Comparte el estado (_raDias, _raAnio...) con resumen-anual.js.

// Velas a cada lado de la elegida: dos meses de contexto se leen sin que cada
// vela se quede en un par de píxeles.
const RA_VELAS_RADIO = 30
// Opacidad (hex) de las velas que no son la elegida: siguen leyéndose pero no
// compiten con ella.
const RA_VELAS_ALFA_RESTO = "55"
const RA_VELAS_BORDE_ELEGIDA = "#ffffff"
const RA_VELAS_FONDO_ELEGIDA = "rgba(255, 255, 255, 0.06)"
// Grosores en píxeles: la mecha fija para que no engorde con pocas velas y el
// cuerpo con tope para que tampoco se convierta en un bloque.
const RA_VELAS_MECHA = 2
const RA_VELAS_CUERPO_MAX = 16
// Aire arriba y abajo del eje Y, en fracción del rango de precios a la vista.
const RA_VELAS_MARGEN_EJE = 0.06
const RA_FILAS_POR_LISTA = ["raDiasMejores", "raDiasPeores", "raVelasMejores", "raVelasPeores"]

// Día cuya vela se está enseñando en el gráfico (ISO), o null si está cerrado.
let _raDiaElegido = null

function raEnlazarSelectoresDias() {
    const enlazar = (id, atributo, actual, alElegir) => {
        const grupo = document.getElementById(id)
        if (!grupo) return
        grupo
            .querySelectorAll(".mToggleBtn")
            .forEach((b) => b.classList.toggle("active", b.dataset[atributo] === actual))
        if (grupo.dataset.bound) return
        grupo.dataset.bound = "true"
        grupo.addEventListener("click", (e) => {
            const btn = e.target.closest(`[data-${atributo}]`)
            if (!btn) return
            grupo.querySelectorAll(".mToggleBtn").forEach((b) => b.classList.toggle("active", b === btn))
            alElegir(btn.dataset[atributo])
            raPintarDias()
        })
    }
    enlazar("raDiasAmbito", "raambito", _raAmbito, (valor) => {
        _raAmbito = valor
        setChartPref(RA_PREF_AMBITO, valor)
    })
    enlazar("raDiasMedida", "ramedida", _raMedida, (valor) => {
        _raMedida = valor
        setChartPref(RA_PREF_MEDIDA, valor)
    })

    const seccion = document.getElementById("raSectionDias")
    if (seccion && !seccion.dataset.boundFilas) {
        seccion.dataset.boundFilas = "true"
        seccion.addEventListener("click", (e) => {
            if (e.target.closest("#raVelaCerrar")) return raCerrarVela()
            const fila = e.target.closest("tr[data-radia]")
            if (fila) raElegirDia(fila.dataset.radia)
        })
        seccion.addEventListener("keydown", (e) => {
            const fila = e.target.closest("tr[data-radia]")
            if (!fila || (e.key !== "Enter" && e.key !== " ")) return
            e.preventDefault()
            raElegirDia(fila.dataset.radia)
        })
    }
}

/**
 * Bloque de extremos que toca enseñar según el ámbito y el año elegidos.
 *
 * @param {{anios: Object<string, object>, todo: object}|null} dias Extremos.
 * @param {"anio"|"todo"} ambito Año elegido o histórico.
 * @param {string|null} anio Año elegido.
 * @returns {object|null} Bloque `{dias, velas, numDias}` o null si no hay datos.
 */
function raBloqueDias(dias, ambito, anio) {
    if (!dias) return null
    if (ambito === "todo") return dias.todo || null
    return dias.anios?.[anio] || null
}

/**
 * Fecha ISO (AAAA-MM-DD) como «lun, 02/03/2026», leída en hora local.
 *
 * `new Date("2026-03-02")` la tomaría como medianoche UTC y en América saldría
 * el día anterior.
 *
 * @param {string} iso Fecha.
 * @param {object} [opciones] Opciones de `toLocaleDateString`.
 * @returns {string}
 */
function raFormatearDia(iso, opciones = { weekday: "short", day: "2-digit", month: "2-digit", year: "numeric" }) {
    const [y, m, d] = String(iso).split("-").map(Number)
    if (!y || !m || !d) return String(iso)
    return new Date(y, m - 1, d).toLocaleDateString(uiLocale(), opciones)
}

/**
 * Texto que explica qué periodo se está viendo.
 *
 * Con un solo año de histórico, «Año» e «Histórico» enseñan lo mismo: se dice
 * para que no parezca que el selector no hace nada.
 *
 * @param {{anios: Object<string, object>, todo: object}|null} dias Extremos.
 * @param {"anio"|"todo"} ambito Año elegido o histórico.
 * @param {string|null} anio Año elegido.
 * @returns {string}
 */
function raResumenPeriodo(dias, ambito, anio) {
    const bloque = raBloqueDias(dias, ambito, anio)
    const aniosConDatos = Object.keys(dias?.anios || {})
    const numDias = bloque?.numDias ?? 0
    const base =
        ambito === "todo"
            ? `Histórico: ${raPlural(numDias, "día", "días")} con datos`
            : `${anio ?? "---"}: ${raPlural(numDias, "día", "días")} con datos`
    if (aniosConDatos.length === 1)
        return `${base}. Solo hay histórico de ${aniosConDatos[0]}, así que año e histórico coinciden.`
    return `${base}.`
}

function raPintarDias() {
    const bloque = raBloqueDias(_raDias, _raAmbito, _raAnio)
    document.getElementById("raDiasYearToggle")?.classList.toggle("hidden", _raAmbito === "todo")
    const resumen = document.getElementById("raDiasResumen")
    if (resumen) resumen.textContent = _raDias ? raResumenPeriodo(_raDias, _raAmbito, _raAnio) : ""

    const clasif = (tipo, lado) => bloque?.[tipo]?.[`${lado}${_raMedida}`] || []
    raPintarListaDias("raDiasMejores", clasif("dias", "mejores"))
    raPintarListaDias("raDiasPeores", clasif("dias", "peores"))
    raPintarListaVelas("raVelasMejores", clasif("velas", "mejores"))
    raPintarListaVelas("raVelasPeores", clasif("velas", "peores"))
    raMarcarFilasElegidas()
}

function raMarcaEstimado(fila) {
    return fila.estimado ? `<span class="raEstimado" title="Flujo estimado con el cambio del invertido">*</span>` : ""
}

function raCeldasVariacion(fila) {
    const clase = raClaseSigno(fila.eur, "mCellPos", "mCellNeg")
    return `
        <td class="raMoney ${clase}">${formatEuro(fila.eur)}</td>
        <td class="${clase}">${raCeldaPorcentaje(fila.pct)}</td>`
}

function raAtributosFila(fila) {
    return `data-radia="${escapeHtml(fila.dia)}" tabindex="0" title="Ver la vela de este día"`
}

function raCeldaDia(fila, posicion) {
    const tramo = fila.dias > 1 ? ` <span class="raTramo">${fila.dias} días</span>` : ""
    return `
        <td class="raRango">${posicion + 1}</td>
        <td class="raCeldaDia">${raFormatearDia(fila.dia)}${raMarcaEstimado(fila)}${tramo}</td>`
}

function raPintarListaDias(id, filas) {
    const caja = document.getElementById(id)
    if (!caja) return
    if (!filas.length) {
        caja.innerHTML = `<div class="raSinDatos">Sin días en este periodo.</div>`
        return
    }
    caja.innerHTML = `
        <table class="metricasTable raTablaDias">
            <thead><tr><th>#</th><th>Día</th><th>Variación</th><th>%</th></tr></thead>
            <tbody>${filas
                .map(
                    (f, i) => `
                <tr ${raAtributosFila(f)}>
                    ${raCeldaDia(f, i)}
                    ${raCeldasVariacion(f)}
                </tr>`
                )
                .join("")}</tbody>
        </table>`
}

function raPintarListaVelas(id, filas) {
    const caja = document.getElementById(id)
    if (!caja) return
    if (!filas.length) {
        caja.innerHTML = `<div class="raSinDatos">Sin velas en este periodo.</div>`
        return
    }
    caja.innerHTML = `
        <table class="metricasTable raTablaDias raTablaVelas">
            <thead><tr><th>#</th><th>Día</th><th>Apertura</th><th>Máximo</th><th>Mínimo</th><th>Cierre</th><th>Variación</th><th>%</th></tr></thead>
            <tbody>${filas
                .map(
                    (f, i) => `
                <tr ${raAtributosFila(f)}>
                    ${raCeldaDia(f, i)}
                    <td class="raMoney">${formatEuro(f.apertura)}</td>
                    <td class="raMoney">${formatEuro(f.maximo)}</td>
                    <td class="raMoney">${formatEuro(f.minimo)}</td>
                    <td class="raMoney">${formatEuro(f.cierre)}</td>
                    ${raCeldasVariacion(f)}
                </tr>`
                )
                .join("")}</tbody>
        </table>`
}

function raMarcarFilasElegidas() {
    RA_FILAS_POR_LISTA.forEach((id) => {
        document.querySelectorAll(`#${id} tr[data-radia]`).forEach((tr) => {
            const elegida = tr.dataset.radia === _raDiaElegido
            tr.classList.toggle("raFilaElegida", elegida)
            tr.setAttribute("aria-selected", elegida ? "true" : "false")
        })
    })
}

// ── Gráfico de velas ─────────────────────────────────────────────────────────

/**
 * Velas alrededor de un día: hasta `radio` a cada lado.
 *
 * @param {object[]} serie Velas diarias en orden de fecha.
 * @param {string} dia Día elegido (ISO).
 * @param {number} radio Velas a cada lado.
 * @returns {{velas: object[], indice: number}} Ventana e índice del día dentro
 *     de ella (-1 si ese día no tiene vela).
 */
function raVentanaVelas(serie, dia, radio = RA_VELAS_RADIO) {
    const lista = Array.isArray(serie) ? serie : []
    const posicion = lista.findIndex((v) => v.dia === dia)
    if (posicion === -1) return { velas: [], indice: -1 }
    const desde = Math.max(0, posicion - radio)
    return { velas: lista.slice(desde, posicion + radio + 1), indice: posicion - desde }
}

/**
 * Enseña el gráfico de velas centrado en un día y marca sus filas.
 *
 * @param {string} dia Día (ISO).
 */
function raElegirDia(dia) {
    _raDiaElegido = dia
    raMarcarFilasElegidas()
    const tarjeta = document.getElementById("raVelaTarjeta")
    tarjeta?.classList.remove("hidden")
    raPintarGraficoVelas(dia)
    tarjeta?.scrollIntoView?.({ behavior: "smooth", block: "nearest" })
}

function raCerrarVela() {
    _raDiaElegido = null
    raMarcarFilasElegidas()
    document.getElementById("raVelaTarjeta")?.classList.add("hidden")
    mDestroyChart("raChartVelas")
}

/**
 * Quita de cada vela el dinero que entró o salió entre ella y el día elegido.
 *
 * Sin esto una compra de 1.000 € sube todas las velas siguientes de golpe y el
 * gráfico enseña un escalón que no es mercado. Se ancla al día elegido: esa
 * vela conserva sus valores reales (los de la tabla) y las demás se desplazan
 * lo que haya entrado o salido entre medias.
 *
 * @param {object[]} velas Velas con `flujoPrevio` (flujo acumulado a su apertura).
 * @param {number} indice Posición de la vela elegida.
 * @returns {object[]} Velas nuevas con apertura, máximo, mínimo y cierre desplazados.
 */
function raVelasAncladas(velas, indice) {
    const ancla = velas[indice]?.flujoPrevio ?? 0
    return velas.map((v) => {
        const desplazamiento = (v.flujoPrevio ?? ancla) - ancla
        return {
            ...v,
            desplazamiento,
            apertura: v.apertura - desplazamiento,
            maximo: v.maximo - desplazamiento,
            minimo: v.minimo - desplazamiento,
            cierre: v.cierre - desplazamiento
        }
    })
}

/**
 * Límites del eje Y con un margen, para que la vela más alta no toque el borde.
 *
 * @param {object[]} velas Velas a pintar.
 * @returns {{min: number, max: number}}
 */
function raLimitesEje(velas) {
    const minimo = Math.min(...velas.map((v) => v.minimo))
    const maximo = Math.max(...velas.map((v) => v.maximo))
    const margen = Math.max((maximo - minimo) * RA_VELAS_MARGEN_EJE, Math.abs(maximo) * 0.005, 1)
    return { min: minimo - margen, max: maximo + margen }
}

function raPintarGraficoVelas(dia) {
    const ventana = raVentanaVelas(_raDias?.serie, dia)
    const indice = ventana.indice
    const titulo = document.getElementById("raVelaTitulo")
    if (titulo) titulo.textContent = `Vela del ${raFormatearDia(dia)}`
    raPintarDetalleVela(ventana.velas[indice])

    const vacio = document.getElementById("raVelaVacia")
    const envoltorio = document.getElementById("raVelaWrap")
    vacio?.classList.toggle("hidden", indice !== -1)
    envoltorio?.classList.toggle("hidden", indice === -1)
    if (indice === -1) {
        mDestroyChart("raChartVelas")
        return
    }

    const velas = raVelasAncladas(ventana.velas, indice)
    const { min, max } = raLimitesEje(velas)
    const color = (v, i) => {
        const base = v.cierre >= v.apertura ? RA_COLOR_POS : RA_COLOR_NEG
        return i === indice ? base : base + RA_VELAS_ALFA_RESTO
    }
    const colores = velas.map(color)
    const etiquetas = velas.map((v) => raFormatearDia(v.dia, { day: "2-digit", month: "2-digit" }))
    // Un cuerpo plano (apertura = cierre) no se vería: se le da un grosor mínimo.
    const grosorMinimo = (max - min) * 0.002
    const cuerpo = velas.map((v) =>
        Math.abs(v.cierre - v.apertura) < grosorMinimo
            ? [v.apertura - grosorMinimo / 2, v.apertura + grosorMinimo / 2]
            : [v.apertura, v.cierre]
    )

    mCreateChart("raChartVelas", {
        type: "bar",
        data: {
            labels: etiquetas,
            datasets: [
                {
                    label: "Cuerpo",
                    data: cuerpo,
                    backgroundColor: colores,
                    borderColor: velas.map((v, i) => (i === indice ? RA_VELAS_BORDE_ELEGIDA : colores[i])),
                    borderWidth: velas.map((v, i) => (i === indice ? 1.5 : 0)),
                    borderSkipped: false,
                    borderRadius: 1,
                    barPercentage: 0.65,
                    categoryPercentage: 1,
                    maxBarThickness: RA_VELAS_CUERPO_MAX,
                    grouped: false,
                    order: 1
                },
                {
                    label: "Mecha",
                    data: velas.map((v) => [v.minimo, v.maximo]),
                    backgroundColor: colores,
                    barThickness: RA_VELAS_MECHA,
                    grouped: false,
                    order: 2
                },
                {
                    // Columna de fondo que señala el día elegido de arriba abajo.
                    label: "Elegida",
                    data: velas.map((v, i) => (i === indice ? [min, max] : null)),
                    backgroundColor: RA_VELAS_FONDO_ELEGIDA,
                    barPercentage: 1,
                    categoryPercentage: 1,
                    grouped: false,
                    order: 3
                }
            ]
        },
        options: {
            ...M_CHART_DEFAULTS,
            animation: false,
            interaction: { mode: "index", intersect: false },
            plugins: {
                ...M_CHART_DEFAULTS.plugins,
                legend: { display: false },
                tooltip: {
                    filter: (item) => item.datasetIndex === 0,
                    callbacks: {
                        title: (items) => raFormatearDia(velas[items[0].dataIndex].dia),
                        label: (c) => raLineasTooltipVela(velas[c.dataIndex])
                    }
                }
            },
            scales: {
                x: {
                    ...mAxisX(),
                    grid: { display: false },
                    ticks: { color: "#8899bb", maxRotation: 0, autoSkip: true, maxTicksLimit: 12 }
                },
                y: {
                    ...mAxisY(),
                    min,
                    max,
                    grid: { color: "rgba(255,255,255,0.06)" },
                    ticks: { color: "#ccd6f6", maxTicksLimit: 7, includeBounds: false, callback: (v) => formatEuro(v) }
                }
            }
        }
    })
}

function raLineasTooltipVela(vela) {
    const variacion = vela.cierre - vela.apertura
    const pct = vela.apertura > 0 ? (variacion / vela.apertura) * 100 : null
    return [
        ` Apertura: ${formatEuro(vela.apertura)}`,
        ` Máximo: ${formatEuro(vela.maximo)}`,
        ` Mínimo: ${formatEuro(vela.minimo)}`,
        ` Cierre: ${formatEuro(vela.cierre)}`,
        ` Variación: ${formatEuro(variacion)}${pct === null ? "" : ` (${formatPercent(pct)})`}`,
        ...(Math.abs(vela.desplazamiento ?? 0) >= 0.01
            ? [` Desplazada ${formatEuro(-vela.desplazamiento)} por aportaciones o retiradas`]
            : [])
    ]
}

function raPintarDetalleVela(vela) {
    const detalle = document.getElementById("raVelaDetalle")
    if (!detalle) return
    if (!vela) {
        detalle.innerHTML = ""
        return
    }
    const variacion = vela.cierre - vela.apertura
    const pct = vela.apertura > 0 ? (variacion / vela.apertura) * 100 : null
    const clase = raClaseSigno(variacion, "mCellPos", "mCellNeg")
    const dato = (etiqueta, valor, extra = "") =>
        `<div class="raVelaDato"><span class="raVelaDatoEtiqueta">${etiqueta}</span><span class="raMoney ${extra}">${valor}</span></div>`
    detalle.innerHTML =
        dato("Apertura", formatEuro(vela.apertura)) +
        dato("Máximo", formatEuro(vela.maximo)) +
        dato("Mínimo", formatEuro(vela.minimo)) +
        dato("Cierre", formatEuro(vela.cierre)) +
        dato("Variación", `${formatEuro(variacion)}${pct === null ? "" : ` · ${formatPercent(pct)}`}`, clase)
}
