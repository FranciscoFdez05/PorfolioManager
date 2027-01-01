// «Vista patrimonio»: la vista general del dinero, pareja de la de inversiones.
//
// Solo lee y resume. El neto lo calcula el servidor (/api/patrimonio) y los
// gráficos son los de cuentas-graficos.js; los importes de cada mes siguen el criterio
// del TOTAL de las tablas de Gastos e Ingresos (con mensualidades y recurrentes,
// sin pagos fraccionados), y las fechas de lo próximo salen de calendario.js.

const VP_DIAS_PROXIMOS = 30
const VP_COLORES = 8 // Los --vp-s1…8 de vista-patrimonio.css; lo demás va a «Otras».
const VP_ANIO = "anio"
// Anillo grueso y sin redondear, como los de Métricas.
const VP_ESTILO_DONUT = { cutout: "55%", porcion: { borderRadius: 0, spacing: 0, hoverOffset: 10 } }
const VP_NOMBRES_FLUJOS = { neto: "Balance", entradas: "Ingresos", salidas: "Gastos" }
const VP_MAX_PROXIMOS = 10
const VP_INVERSION_PREF = "vistaPatrimonioInversionEsGasto"

let vpGraficos = {}
let vpDatos = null
let vpObservadorTema = null

/** Importes de un mes por concepto: `filasFijas` son mensualidades o recurrentes. */
function vpImportesDelMes(data, monthKey, filasFijas, etiquetaFijas) {
    const importes = new Map()
    const sumar = (nombre, valor) => {
        if (valor) importes.set(nombre, (importes.get(nombre) || 0) + valor)
    }
    ;(filasFijas || []).forEach((row) => sumar(etiquetaFijas, parseEuroNumber(row.meses?.[monthKey] || "")))
    ;(data?.months?.[monthKey]?.rows || []).forEach((row) => {
        if (mismoTipoGasto(row.tipo, TIPO_GASTO_FRACCIONADO)) return
        sumar(String(row.tipo || "").trim() || "Sin categoría", parseEuroNumber(row.cantidad || ""))
    })
    return importes
}

function vpSuma(importes) {
    return [...importes.values()].reduce((suma, valor) => suma + valor, 0)
}

/**
 * Ingresos, gastos y balance de enero al mes `hastaMes` (índice, incluido).
 *
 * Los meses futuros no entran: sus mensualidades ya están escritas pero todavía
 * no se han pagado.
 */
function vpResumenMeses(gastos, ingresos, hastaMes) {
    return GASTOS_MONTHS.slice(0, hastaMes + 1).map(({ key, label }) => {
        const categorias = vpImportesDelMes(gastos, key, gastos?.mensualidades, "Mensualidades")
        const fuentes = vpImportesDelMes(ingresos, key, ingresos?.recurrentes, "Recurrentes")
        const totalGastos = vpSuma(categorias)
        const totalIngresos = vpSuma(fuentes)
        return {
            key,
            label,
            categorias,
            fuentes,
            ingresos: totalIngresos,
            gastos: totalGastos,
            balance: totalIngresos - totalGastos
        }
    })
}

/** Los gastos del año sin lo que va a una categoría marcada como inversión en Ahorro. */
function vpSinInversion(gastos, esInversion) {
    if (!gastos) return gastos
    const months = Object.fromEntries(
        Object.entries(gastos.months || {}).map(([key, mes]) => [
            key,
            { ...mes, rows: (mes.rows || []).filter((row) => !esInversion(row.tipo)) }
        ])
    )
    const mensualidades = (gastos.mensualidades || []).filter((m) => !esInversion(m.categoria))
    return { ...gastos, months, mensualidades }
}

/**
 * Meses y gastos según cuente o no la inversión como gasto.
 *
 * Aparte no resta: el balance es lo que no se ha gastado, invertido o no. En la
 * página Ahorro, en cambio, lo invertido no es ni gasto ni ahorro.
 *
 * @param {object} datos `gastosTodo`, `ingresos`, `mesesTodo` y `esInversion`.
 * @param {boolean} cuenta Si la inversión cuenta como gasto.
 * @returns {{gastos: object|null, meses: object[]}} Cada mes lleva en `inversion` lo apartado.
 */
function vpAplicarInversion({ gastosTodo, ingresos, mesesTodo, esInversion }, cuenta) {
    if (cuenta) return { gastos: gastosTodo, meses: mesesTodo.map((m) => ({ ...m, inversion: 0 })) }
    const gastos = vpSinInversion(gastosTodo, esInversion)
    const meses = vpResumenMeses(gastos, ingresos, mesesTodo.length - 1)
    return { gastos, meses: meses.map((m, i) => ({ ...m, inversion: mesesTodo[i].gastos - m.gastos })) }
}

/** Suma por concepto de varios meses. `campo` es «categorias» o «fuentes». */
function vpAcumular(meses, campo) {
    const total = new Map()
    meses.forEach((m) => m[campo].forEach((valor, nombre) => total.set(nombre, (total.get(nombre) || 0) + valor)))
    return total
}

/** Conceptos de mayor a menor importe. */
function vpOrden(importes) {
    return [...importes].sort((a, b) => b[1] - a[1]).map(([nombre]) => nombre)
}

/**
 * Porciones de un gráfico circular.
 *
 * El orden y el color salen del año entero (`delAnio`) y no del periodo elegido:
 * así cada concepto conserva su color al cambiar de mes. Los que no caben en la
 * paleta se juntan en una porción gris.
 *
 * @param {Map<string, number>} importes Importes del periodo.
 * @param {Map<string, number>} delAnio Importes de todo el año.
 * @param {number} [maximo] Conceptos con porción propia; si pasan de VP_COLORES, los colores se repiten.
 * @returns {{etiqueta: string, importe: number, color: string, nombres: string[], detalle?: string}[]}
 *     `nombres` son los conceptos que junta la porción.
 */
function vpPartes(importes, delAnio, maximo = VP_COLORES) {
    const orden = vpOrden(delAnio)
    const conImporte = (nombre) => Math.abs(importes.get(nombre) || 0) >= PATRIMONIO_UMBRAL_CERO
    const partes = orden
        .slice(0, maximo)
        .map((nombre, i) => ({
            etiqueta: nombre,
            importe: importes.get(nombre),
            color: `--vp-s${(i % VP_COLORES) + 1}`,
            nombres: [nombre]
        }))
        .filter((p) => conImporte(p.etiqueta))
    const resto = orden.slice(maximo).filter(conImporte)
    if (resto.length) {
        partes.push({
            etiqueta: resto.length === 1 ? resto[0] : `Otras ${resto.length}`,
            importe: resto.reduce((suma, nombre) => suma + importes.get(nombre), 0),
            color: "--vp-resto",
            nombres: resto,
            detalle: resto.join(", ")
        })
    }
    return partes
}

/** Porciones de un lado del patrimonio, con el color fijo de cada grupo. */
function vpPartesPatrimonio(lado) {
    return patrimonioGruposConPeso(lado).grupos.map((g) => ({
        etiqueta: patrimonioEtiqueta(g.grupo),
        importe: g.total,
        peso: g.peso,
        color: `--pat-c${PATRIMONIO_COLORES[g.grupo] ?? 6}`
    }))
}

/** Parte de los ingresos que no se gasta, o «—» sin ingresos. */
function vpTasaAhorro(ingresos, balance) {
    return ingresos > 0 ? patrimonioFormatoPct((balance / ingresos) * 100) : "—"
}

/**
 * Cobros y pagos con día conocido hasta dentro de VP_DIAS_PROXIMOS. Los pagos
 * cuentan desde hoy; los cobros desde mañana, que el de hoy ya se da por cobrado.
 *
 * @param {{year: number, gastos: object|null, ingresos: object|null}[]} anios Años
 *     que toca el periodo (a final de año son dos).
 * @param {Date} hoy
 */
function vpProximos(anios, hoy) {
    const desde = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate())
    const hasta = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() + VP_DIAS_PROXIMOS)
    return anios
        .flatMap(({ year, gastos, ingresos }) => [
            ...calFinMovimientosApuntes(gastos, "gastos", year),
            ...calFinMensualidadesApuntes(gastos, year),
            ...calFinMovimientosApuntes(ingresos, "ingresos", year),
            ...calFinRecurrentesApuntes(ingresos, year)
        ])
        .filter((a) => a.activa && !a.sinDia && a.date >= desde && a.date <= hasta)
        .filter((a) => a.date > desde || getCalFinTipo(a.tipo).sign < 0)
        .filter((a) => !mismoTipoGasto(a.detalle, TIPO_GASTO_FRACCIONADO))
        .sort((a, b) => a.date - b.date || a.nombre.localeCompare(b.nombre))
}

function vpClaseSigno(valor) {
    return valor < 0 ? "vpNegativo" : "vpPositivo"
}

/**
 * Nota de una tarjeta: la media mensual al ver el año, o el cambio frente al mes
 * anterior al ver un mes.
 *
 * @param {object[]} meses Todos los meses del año.
 * @param {string} periodo VP_ANIO o la clave de un mes.
 * @param {string} campo Campo del mes.
 * @param {number} mejor 1 si subir es bueno, -1 si es malo, 0 si no es ni lo uno ni lo otro.
 * @returns {{nota: string, clase: string}}
 */
function vpComparacion(meses, periodo, campo, mejor) {
    if (periodo === VP_ANIO) {
        const media = meses.reduce((suma, m) => suma + m[campo], 0) / meses.length
        return { nota: `Media al mes: ${formatEuro(media)}`, clase: "" }
    }
    const indice = meses.findIndex((m) => m.key === periodo)
    const anterior = meses[indice - 1]
    if (!anterior) return { nota: "Primer mes del año", clase: "" }
    const cambio = meses[indice][campo] - anterior[campo]
    const frente = `frente a ${anterior.label.toLowerCase()}`
    if (Math.abs(cambio) < PATRIMONIO_UMBRAL_CERO) return { nota: `Igual ${frente}`, clase: "" }
    const signo = cambio * mejor
    return {
        nota: `${cambio > 0 ? "▲" : "▼"} ${formatEuro(Math.abs(cambio))} ${frente}`,
        clase: signo > 0 ? "vpMejor" : signo < 0 ? "vpPeor" : ""
    }
}

function vpPintarTarjetas({ patrimonio, meses, year, inversionAparte }, periodo) {
    const contenedor = document.getElementById("vpTarjetas")
    if (!contenedor) return
    const elegidos = periodo === VP_ANIO ? meses : meses.filter((m) => m.key === periodo)
    const suma = (campo) => elegidos.reduce((total, m) => total + m[campo], 0)
    const cuando = periodo === VP_ANIO ? String(year) : elegidos[0].label.toLowerCase()
    const tarjeta = (titulo, campo, mejor, clase = "") => {
        const comparacion = vpComparacion(meses, periodo, campo, mejor)
        return patrimonioTarjeta(titulo, patrimonioImporte(suma(campo), clase), comparacion.nota, comparacion.clase)
    }
    const tarjetas = []
    if (patrimonio) {
        const signo = patrimonio.neto >= 0 ? "positivo" : "negativo"
        tarjetas.push(
            patrimonioTarjeta(
                "Patrimonio neto hoy",
                patrimonioImporte(patrimonio.neto),
                "Activos menos deudas",
                `patrimonioCardNeto ${signo}`
            )
        )
    }
    tarjetas.push(tarjeta(`Ingresos de ${cuando}`, "ingresos", 1), tarjeta(`Gastos de ${cuando}`, "gastos", -1))
    if (inversionAparte) tarjetas.push(tarjeta(`Invertido en ${cuando}`, "inversion", 0))
    tarjetas.push(
        tarjeta(`Balance de ${cuando}`, "balance", 1, vpClaseSigno(suma("balance"))),
        patrimonioTarjeta(
            "Tasa de ahorro",
            `<span class="patrimonioImporte">${escapeHtml(vpTasaAhorro(suma("ingresos"), suma("balance")))}</span>`,
            "Balance sobre ingresos",
            "vpNotaFija"
        )
    )
    contenedor.innerHTML = tarjetas.join("")
}

function vpFilaMes(nombre, { key, ingresos, gastos, inversion, balance }, aparte) {
    const celda = key
        ? `<button type="button" class="vpMes" data-vp-mes="${key}">${escapeHtml(nombre)}</button>`
        : escapeHtml(nombre)
    return `<tr>
        <td>${celda}</td>
        <td>${patrimonioImporte(ingresos)}</td>
        <td>${patrimonioImporte(gastos)}</td>
        ${aparte ? `<td>${patrimonioImporte(inversion)}</td>` : ""}
        <td>${patrimonioImporte(balance, vpClaseSigno(balance))}</td>
        <td><span class="patrimonioImporte">${escapeHtml(vpTasaAhorro(ingresos, balance))}</span></td>
    </tr>`
}

function vpPintarMeses(meses, year, aparte) {
    const cuerpo = document.getElementById("vpMeses")
    if (!cuerpo) return
    document.getElementById("vpMesesTitulo").textContent = `Mes a mes · ${year}`
    // «Invertido» se quita, no se oculta: la app iguala las columnas por posición
    // y una celda oculta las descoloca.
    const columnas = ["Mes", "Ingresos", "Gastos", ...(aparte ? ["Invertido"] : []), "Balance", "Ahorro"]
    document.getElementById("vpMesesCabeza").innerHTML =
        `<tr>${columnas.map((columna) => `<th>${columna}</th>`).join("")}</tr>`
    // El mes en curso arriba, que es el que se viene a mirar.
    cuerpo.innerHTML = [...meses]
        .reverse()
        .map((m) => vpFilaMes(m.label, m, aparte))
        .join("")
    cuerpo.onclick = (event) => {
        const fila = event.target.closest("tr")?.querySelector("[data-vp-mes]")
        if (fila) vpElegirPeriodo(fila.dataset.vpMes)
    }
    const suma = (campo) => meses.reduce((total, m) => total + m[campo], 0)
    const total = {
        ingresos: suma("ingresos"),
        gastos: suma("gastos"),
        inversion: suma("inversion"),
        balance: suma("balance")
    }
    const media = Object.fromEntries(Object.entries(total).map(([campo, valor]) => [campo, valor / meses.length]))
    document.getElementById("vpMesesPie").innerHTML =
        vpFilaMes("Media al mes", media, aparte) + vpFilaMes("Total", total, aparte)
}

function vpFila(nombre, detalle, importeHtml) {
    return `<li>
        <span class="vpFilaNombre" title="${escapeAttr(nombre)}">${escapeHtml(nombre)}</span>
        <span class="vpFilaDetalle">${escapeHtml(detalle)}</span>
        ${importeHtml}
    </li>`
}

function vpVacio(texto) {
    return `<li class="patrimonioVacio">${escapeHtml(texto)}</li>`
}

// El interior de una tarjeta .vpDonut; en la página está escrito en el HTML.
function vpDonutCuerpoHtml() {
    return `<div class="vpDonutCuerpo">
        <div class="vpDonutCirculo">
            <canvas role="img" aria-label="Gráfico circular"></canvas>
            <div class="vpDonutCentro" aria-hidden="true"></div>
        </div>
        <ul class="vpLeyenda"></ul>
    </div>`
}

function vpApuntesTexto(numero) {
    return `${numero} ${numero === 1 ? "apunte" : "apuntes"}`
}

function vpLeyendaFila(parte, base, pulsable) {
    // Un importe negativo (una devolución, un descubierto) no ocupa porción.
    const pct = parte.valor > 0 ? cntPorcentajeTexto(parte.valor, base) : ""
    const titulo = escapeAttr(parte.detalle || parte.etiqueta)
    const nombre = pulsable
        ? `<button type="button" class="vpMes vpFilaNombre" title="${titulo}">${escapeHtml(parte.etiqueta)}</button>`
        : `<span class="vpFilaNombre" title="${titulo}">${escapeHtml(parte.etiqueta)}</span>`
    const veces = `<span class="vpLeyendaVeces" title="${vpApuntesTexto(parte.apuntes)}">×${parte.apuntes}</span>`
    return `<li data-etiqueta="${escapeAttr(parte.etiqueta)}"${pulsable ? ' class="vpPulsable"' : ""}>
        <span class="vpPunto" style="background:var(${parte.color})" aria-hidden="true"></span>
        ${parte.apuntes ? `<span class="vpLeyendaNombre">${nombre}${veces}</span>` : nombre}
        ${patrimonioImporte(parte.importe)}
        <span class="vpLeyendaPct">${escapeHtml(pct)}</span>
    </li>`
}

/**
 * Gráfico circular con el total en el centro y la leyenda al lado.
 *
 * @param {string} id Id de la tarjeta (.vpDonut).
 * @param {{etiqueta: string, importe: number, peso?: number, color: string, pulsable?: boolean, apuntes?: number}[]} partes
 *     `peso` es lo que ocupa en el círculo cuando no coincide con el importe. Con
 *     `pulsable` a false la porción no responde aunque haya `alPulsar`. Con `apuntes`
 *     se enseña cuántos junta la porción.
 * @param {number} total Cifra del centro.
 * @param {string} vacio Texto cuando no hay nada que dibujar.
 * @param {string} [tituloTotal] Qué es la cifra del centro.
 * @param {(parte: object, boton: HTMLElement|null) => void} [alPulsar] Al pulsar una
 *     porción o su fila de la leyenda.
 */
function vpPintarDonut(id, partes, total, vacio, tituloTotal = "Total", alPulsar = null) {
    const tarjeta = document.getElementById(id)
    if (!tarjeta) return
    vpGraficos[id]?.destroy()
    const estilos = getComputedStyle(tarjeta)
    const datos = partes.map((p) => ({
        ...p,
        valor: Math.max(0, p.peso ?? p.importe),
        relleno: estilos.getPropertyValue(p.color).trim()
    }))
    const base = datos.reduce((suma, p) => suma + p.valor, 0)
    const leyenda = tarjeta.querySelector(".vpLeyenda")
    const centro = tarjeta.querySelector(".vpDonutCentro")

    const resaltar = (parte) => {
        const pie = parte ? [cntPorcentajeTexto(parte.valor, base), parte.apuntes && vpApuntesTexto(parte.apuntes)] : []
        centro.innerHTML = `<span class="vpDonutTitulo">${escapeHtml(parte ? parte.etiqueta : tituloTotal)}</span>
            ${patrimonioImporte(parte ? parte.importe : total, "vpDonutValor")}
            <span class="vpDonutPct">${escapeHtml(pie.filter(Boolean).join(" · "))}</span>`
        leyenda
            .querySelectorAll("li")
            .forEach((fila) => fila.classList.toggle("activa", fila.dataset.etiqueta === parte?.etiqueta))
    }

    tarjeta.querySelector(".vpDonutCirculo").classList.toggle("hidden", base <= 0)
    leyenda.innerHTML =
        datos.map((p) => vpLeyendaFila(p, base, Boolean(alPulsar) && p.pulsable !== false)).join("") || vpVacio(vacio)
    resaltar(null)
    const grafico = cntPintarDonut(
        tarjeta.querySelector("canvas"),
        datos.map((p) => ({ ...p, color: p.relleno })),
        resaltar,
        // Una sola porción es un anillo entero: el borde le haría un corte.
        {
            ...VP_ESTILO_DONUT,
            porcion: {
                ...VP_ESTILO_DONUT.porcion,
                ...(datos.filter((p) => p.valor > 0).length === 1 ? { borderWidth: 0 } : {})
            },
            alPulsar: alPulsar && ((parte) => alPulsar(parte, null))
        }
    )
    vpGraficos[id] = grafico

    // Pasar por la leyenda resalta la porción, como pasar por el círculo.
    // Propiedades y no addEventListener: se repinta y se acumularían.
    leyenda.onmouseover = (event) => {
        const etiqueta = event.target.closest("li")?.dataset.etiqueta
        const parte = datos.find((p) => p.etiqueta === etiqueta)
        if (!parte) return
        cntResaltarPorcion(grafico, parte.valor > 0 ? etiqueta : null)
        resaltar(parte)
    }
    leyenda.onmouseleave = () => {
        cntResaltarPorcion(grafico, null)
        resaltar(null)
    }
    leyenda.onclick = (event) => {
        const fila = event.target.closest("li")
        const parte = datos.find((p) => p.etiqueta === fila?.dataset.etiqueta)
        if (parte && parte.pulsable !== false) alPulsar?.(parte, fila.querySelector("button"))
    }
}

// Elegir en la tabla el mes que ya se está viendo vuelve al año entero.
function vpElegirPeriodo(key) {
    const select = document.getElementById("vpPeriodo")
    if (!select) return
    select.value = select.value === key ? VP_ANIO : key
    select.dispatchEvent(new Event("change", { bubbles: true }))
}

function vpTextoPeriodo(periodo, { meses, year }) {
    if (periodo !== VP_ANIO) return `${meses.find((m) => m.key === periodo).label} de ${year}`
    if (meses.length === 1) return `${meses[0].label} de ${year}`
    return `De enero a ${meses[meses.length - 1].label.toLowerCase()} de ${year}`
}

// Lo que sigue al periodo elegido, un mes o todo lo que va de año: las tarjetas,
// los dos círculos y el mes marcado en la tabla.
function vpPintarPeriodo() {
    const { meses, mesesTodo } = vpDatos
    const periodo = document.getElementById("vpPeriodo")?.value || VP_ANIO
    vpPintarTarjetas(vpDatos, periodo)
    const subtitulo = document.getElementById("vpSubtitulo")
    if (subtitulo) subtitulo.textContent = vpTextoPeriodo(periodo, vpDatos)
    document.querySelectorAll("#vpMeses [data-vp-mes]").forEach((boton) => {
        const elegido = boton.dataset.vpMes === periodo
        boton.closest("tr").classList.toggle("vpMesElegido", elegido)
        boton.setAttribute("aria-pressed", String(elegido))
    })
    const elegidos = periodo === VP_ANIO ? meses : meses.filter((m) => m.key === periodo)
    const pintar = (id, campo, vacio, pagina) => {
        const importes = vpAcumular(elegidos, campo)
        // Los mismos apuntes que lista el popup, para que los números cuadren.
        const claves = VP_POPUPS[pagina].apuntes(periodo).map((a) => a.tipo)
        const partes = vpPartes(importes, vpAcumular(mesesTodo, campo)).map((p) => ({
            ...p,
            apuntes: vpContarApuntes(p, claves)
        }))
        // Como los accesos: un módulo apagado en Ajustes no abre su popup.
        const alPulsar = paginaVisible(pagina) ? (parte, boton) => vpAbrirPopup(pagina, boton, parte) : null
        vpPintarDonut(id, partes, vpSuma(importes), vacio, "Total", alPulsar)
    }
    pintar("vpDonutGastos", "categorias", "Sin gastos en este periodo.", "gastos")
    pintar("vpDonutIngresos", "fuentes", "Sin ingresos en este periodo.", "ingresos")
}

function vpPrepararPeriodo(meses, year) {
    const select = document.getElementById("vpPeriodo")
    if (!select) return
    // Abre con el año: a principio de mes el mes en curso apenas tiene apuntes.
    const opciones = [...meses].reverse().map((m) => [m.key, `${m.label} ${year}`])
    const anterior = select.value
    select.innerHTML = [[VP_ANIO, `Todo ${year}`], ...opciones]
        .map(([valor, texto]) => `<option value="${valor}">${escapeHtml(texto)}</option>`)
        .join("")
    // Al cambiar de año se sigue en el mismo mes, si ese año lo tiene.
    select.value = meses.some((m) => m.key === anterior) ? anterior : VP_ANIO
    select.onchange = vpPintarPeriodo
}

/** Años que se pueden ver, del más reciente al más antiguo: el actual y los anteriores con datos. */
function vpAniosDisponibles(listas, actual) {
    const anteriores = listas
        .flat()
        .map(Number)
        .filter((year) => year < actual)
    return [...new Set([actual, ...anteriores])].sort((a, b) => b - a)
}

function vpPrepararAnios(years, year) {
    const select = document.getElementById("vpAnio")
    if (!select) return
    select.innerHTML = years.map((y) => `<option value="${y}">${y}</option>`).join("")
    select.value = String(year)
    select.onchange = vpCambiarAnio
}

/** Pone en `datos` los apuntes de un año: los pasados van enteros y el actual, hasta hoy. */
function vpPonerAnio(datos, { year, gastos, ingresos }, hoy) {
    const hastaMes = year < hoy.getFullYear() ? GASTOS_MONTHS.length - 1 : hoy.getMonth()
    Object.assign(datos, {
        year,
        gastosTodo: gastos,
        ingresos,
        mesesTodo: vpResumenMeses(gastos, ingresos, hastaMes)
    })
    vpPrepararPeriodo(datos.mesesTodo, year)
}

function vpPintarErrores(errores) {
    const errorEl = document.getElementById("vpError")
    if (!errorEl) return
    errorEl.textContent = errores.join(" · ")
    errorEl.classList.toggle("hidden", !errores.length)
}

// El patrimonio y lo próximo son siempre de hoy: no cambian con el año.
async function vpCambiarAnio(event) {
    const select = event.target
    const datos = vpDatos
    const year = Number(select.value)
    if (!datos || year === datos.year) return
    // Mientras llegaba se pudo salir de la página o elegir otro año.
    const caducado = () => vpDatos !== datos || Number(select.value) !== year
    try {
        const anio = await vpCargarAnio(year)
        if (caducado()) return
        vpCerrarPopup()
        vpPonerAnio(datos, anio, new Date())
        vpPintarErrores(datos.errores)
        vpPintarCuentas()
        vpPintarGraficos()
    } catch (error) {
        if (caducado()) return
        vpPintarErrores([...datos.errores, `No se pudo cargar ${year}: ${error.message}`])
        // Con el evento, para que el desplegable también cambie su texto.
        select.value = String(datos.year)
        select.dispatchEvent(new Event("change", { bubbles: true }))
    }
}

function vpPintarEvolucion(meses, year) {
    const canvas = document.getElementById("vpEvolucion")
    vpGraficos.evolucion?.destroy()
    vpGraficos.evolucion = cntPintarFlujosMes(
        canvas,
        meses.map((m, i) => ({ t: new Date(year, i, 1).getTime(), entradas: m.ingresos, salidas: m.gastos })),
        VP_NOMBRES_FLUJOS
    )
}

// Las que cargan sus propios datos no dependen de los apuntes de la página.
function vpHabilitarPopups() {
    document.querySelectorAll("[data-vp-popup]").forEach((boton) => {
        const pagina = boton.dataset.vpPopup
        boton.disabled = !vpDatos.meses && !VP_POPUPS[pagina].iniciar && pagina !== "cuentas"
    })
}

// Todo lo que depende de si la inversión cuenta como gasto.
function vpPintarCuentas() {
    const interruptor = document.getElementById("vpInversionEsGasto")
    const cuenta = !vpDatos.hayInversion || getChartPref(VP_INVERSION_PREF, true)
    if (interruptor) {
        interruptor.checked = cuenta
        interruptor.disabled = !vpDatos.hayInversion
        interruptor.closest(".vpInterruptor").title = vpDatos.hayInversion
            ? "Desactivado, lo invertido sale aparte y no resta en el balance ni en la tasa de ahorro"
            : "Marca antes qué categorías son inversión, en Ahorro › Presupuesto"
    }
    Object.assign(vpDatos, vpAplicarInversion(vpDatos, cuenta), { inversionAparte: !cuenta })
    vpPintarMeses(vpDatos.meses, vpDatos.year, !cuenta)
}

function vpCambiarInversion(event) {
    setChartPref(VP_INVERSION_PREF, event.target.checked)
    vpPintarCuentas()
    vpPintarGraficos()
}

// Todo lo que lleva color dentro de un canvas; se repite al cambiar de tema.
function vpPintarGraficos() {
    if (!vpDatos || !document.getElementById("vpDonutGastos")) return
    const { patrimonio, meses, year } = vpDatos
    if (patrimonio) {
        const { activos } = patrimonio
        vpPintarDonut(
            "vpDonutActivos",
            vpPartesPatrimonio(activos),
            activos.total,
            "Sin cuentas ni inversiones.",
            "Tengo"
        )
        vpPintarNeto(patrimonio)
    }
    if (meses) {
        vpPintarPeriodo()
        vpPintarEvolucion(meses, year)
    }
}

function vpPintarProximos(proximos) {
    const lista = document.getElementById("vpProximos")
    if (!lista) return
    const importe = (a) => getCalFinTipo(a.tipo).sign * a.amount
    const sumaDe = (signo) =>
        proximos
            .map(importe)
            .filter((valor) => valor * signo > 0)
            .reduce((suma, valor) => suma + valor, 0)
    const prevision = (texto, valor) =>
        `<div><span>${texto}</span>${patrimonioImporte(Math.abs(valor), valor ? vpClaseSigno(valor) : "")}</div>`
    document.getElementById("vpPrevision").innerHTML =
        prevision("Por cobrar", sumaDe(1)) + prevision("Por pagar", sumaDe(-1))

    const filas = proximos.slice(0, VP_MAX_PROXIMOS).map((a) => {
        const html = `<span class="patrimonioImporte ${vpClaseSigno(importe(a))}">${escapeHtml(formatCalFinSigned(importe(a)))}</span>`
        return vpFila(a.nombre, formatMensualidadDate(a.date), html)
    })
    const resto = proximos.length - filas.length
    if (resto > 0) filas.push(vpVacio(`y ${resto} más en Calendario`))
    lista.innerHTML = filas.join("") || vpVacio("Nada previsto con día de cobro o pago.")
}

// Bajo el círculo de lo que se tiene, lo que se debe y lo que queda.
function vpPintarNeto({ pasivos, neto }) {
    const lista = document.getElementById("vpNeto")
    if (!lista) return
    const deudas = pasivos.grupos
        .filter((g) => Math.abs(g.total) >= PATRIMONIO_UMBRAL_CERO)
        .map((g) => vpFila(patrimonioEtiqueta(g.grupo), "", patrimonioImporte(-g.total, "vpNegativo")))
    lista.innerHTML =
        (deudas.join("") || vpFila("Deudas", "", patrimonioImporte(0))) +
        vpFila("Patrimonio neto", "", patrimonioImporte(neto, vpClaseSigno(neto)))
}

// Todos los accesos abren un popup. Un módulo apagado en Ajustes no se ofrece.
function vpActivarAccesos() {
    document.querySelectorAll("[data-vp-popup]").forEach((boton) => {
        const pagina = boton.dataset.vpPopup
        boton.classList.toggle("hidden", !paginaVisible(pagina))
        // Hasta que llegan los datos de la página no hay nada que enseñar.
        boton.disabled = true
        boton.addEventListener("click", () => vpAbrirPopup(pagina, boton))
    })
}

// Los meses del año tal como se ven en la tabla, con el interruptor de la inversión.
function vpDescargarCsv() {
    const { meses, year, inversionAparte } = vpDatos
    const filas = meses.map((m) => ({
        Mes: m.label,
        Ingresos: m.ingresos,
        Gastos: m.gastos,
        ...(inversionAparte ? { Invertido: m.inversion } : {}),
        Balance: m.balance
    }))
    downloadCsvFile(`resumen-dinero-${year}.csv`, filas)
}

function vpActivarMenu() {
    const boton = document.querySelector("#vpActionsMenu .pageActionsMenuTrigger")
    const menu = document.getElementById("vpActionsDropdown")
    if (!boton || !menu) return
    boton.addEventListener("click", (event) => {
        event.stopPropagation()
        menu.classList.toggle("open")
    })
    // El listener es del documento, que sobrevive a la página: se retira solo
    // en cuanto el menú ya no está en pantalla.
    const cerrar = () => {
        menu.classList.remove("open")
        if (!menu.isConnected) document.removeEventListener("click", cerrar)
    }
    document.addEventListener("click", cerrar)
    document.getElementById("vpCsvBtn").addEventListener("click", vpDescargarCsv)
    const informe = document.getElementById("vpInformeBtn")
    informe.addEventListener("click", () => descargarInformeFinanzas(vpDatos?.year, informe))
}

function vpCargarAnio(year) {
    return Promise.all([calFinLoadYear("gastos", year), calFinLoadYear("ingresos", year)]).then(
        ([gastos, ingresos]) => ({ year, gastos, ingresos })
    )
}

async function initVistaPatrimonioLogic() {
    window.flushPendingPageChanges = null
    vpCerrarPopup()
    Object.values(vpGraficos).forEach((grafico) => grafico?.destroy())
    vpGraficos = {}
    vpDatos = null
    if (!vpObservadorTema) {
        vpObservadorTema = new MutationObserver(vpPintarGraficos)
        vpObservadorTema.observe(document.documentElement, { attributeFilter: ["data-theme"] })
    }
    vpActivarAccesos()
    vpActivarMenu()
    document.getElementById("vpInversionEsGasto")?.addEventListener("change", vpCambiarInversion)

    const hoy = new Date()
    const year = hoy.getFullYear()
    const ultimoDia = new Date(year, hoy.getMonth(), hoy.getDate() + VP_DIAS_PROXIMOS)
    const years = ultimoDia.getFullYear() > year ? [year, year + 1] : [year]

    // Por separado: si falla el neto se siguen viendo los ingresos y gastos, y al revés.
    const [patrimonio, anios, ajustes, ...listas] = await Promise.allSettled([
        Api.get("/api/patrimonio"),
        Promise.all(years.map(vpCargarAnio)),
        Api.get("/api/settings"),
        calFinLoadYears("gastos"),
        calFinLoadYears("ingresos")
    ])

    const errores = []
    const datos = { patrimonio: patrimonio.value, meses: null, year, errores }
    if (patrimonio.status === "fulfilled") {
        patrimonioPintarAvisos(patrimonio.value.avisos)
    } else {
        errores.push(`No se pudo calcular el patrimonio: ${patrimonio.reason.message}`)
    }

    if (anios.status === "fulfilled") {
        const [actual] = anios.value
        const categorias = ajustes.value?.ahorroConfig?.categoriasInversion || []
        datos.esInversion = AhorroCalculos.detectorDeInversion(categorias)
        datos.hayInversion = categorias.length > 0
        const disponibles = listas.map((lista) => lista.value || [])
        vpPrepararAnios(vpAniosDisponibles(disponibles, year), year)
        vpPonerAnio(datos, actual, hoy)
        vpPintarProximos(vpProximos(anios.value, hoy))
    } else {
        errores.push(`No se pudieron cargar los ingresos y gastos: ${anios.reason.message}`)
    }

    vpDatos = datos
    if (datos.mesesTodo) vpPintarCuentas()
    vpPintarGraficos()
    vpHabilitarPopups()
    const csv = document.getElementById("vpCsvBtn")
    if (csv) csv.disabled = !datos.meses

    vpPintarErrores(errores)
}
