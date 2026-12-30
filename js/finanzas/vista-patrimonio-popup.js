// Popups de «Vista patrimonio»: los datos de cada ventana sin salir de la vista.
//
// Son de solo lectura; para editar está «Abrir ventana». Las entradas de VP_POPUPS
// con `datos` preparan filas y porciones con el mismo criterio que los totales de
// la página (vista-patrimonio.js), así que las cifras cuadran con las tarjetas. Las
// que llevan `iniciar` enseñan la propia ventana, que ya solo consulta.

let vpPopup = null

// Si el círculo enseña todos los conceptos en vez de juntar los pequeños en «Otras».
const VP_TODAS_PREF = "vistaPatrimonioPopupTodas"

const vpTexto = (texto) => ({ texto: String(texto ?? "").trim() || "—" })
const vpEuro = (importe, clase = "") => ({ importe, clase })
const vpEuroSigno = (importe) => vpEuro(importe, vpClaseSigno(importe))

function vpMesesDelPeriodo(periodo) {
    return periodo === VP_ANIO ? vpDatos.meses : vpDatos.meses.filter((m) => m.key === periodo)
}

function vpIndiceMes(key) {
    return GASTOS_MONTHS.findIndex((m) => m.key === key)
}

/** Día en que se cobra una mensualidad o un recurrente en un mes, o «—» sin día. */
function vpFechaFija(fila, key) {
    const dia = Number(fila.diasCobro?.[key] || fila.diaCobro || 0)
    return dia ? formatGastoCargoDate(buildMensualidadDate(vpDatos.year, vpIndiceMes(key), dia)) : ""
}

/**
 * Apuntes del periodo, del más reciente al más antiguo: los cargos de las filas
 * fijas y los movimientos, sin pagos fraccionados (igual que vpImportesDelMes).
 */
function vpApuntes(data, fijas, etiquetaFijas, periodo) {
    return vpMesesDelPeriodo(periodo)
        .flatMap(({ key }) => [
            ...fijas.map((fila) => ({
                fecha: vpFechaFija(fila, key),
                mes: vpIndiceMes(key),
                nombre: fila.nombre,
                tipo: etiquetaFijas,
                cuenta: fila.cuentasCobro?.[key] || fila.cuenta,
                importe: parseEuroNumber(fila.meses?.[key] || "")
            })),
            ...(data?.months?.[key]?.rows || [])
                .filter((row) => !mismoTipoGasto(row.tipo, TIPO_GASTO_FRACCIONADO))
                .map((row) => ({
                    fecha: String(row.fecha || ""),
                    mes: vpIndiceMes(key),
                    nombre: row.nombre,
                    tipo: String(row.tipo || "").trim() || "Sin categoría",
                    cuenta: row.cuenta,
                    importe: parseEuroNumber(row.cantidad || "")
                }))
        ])
        .filter((a) => a.importe)
        .sort((a, b) => b.mes - a.mes || (calFinParseFecha(b.fecha)?.day || 0) - (calFinParseFecha(a.fecha)?.day || 0))
}

const vpFijasGastos = () => (vpDatos.gastos?.mensualidades || []).map(normalizeMensualidad)
const vpFijasIngresos = () => (vpDatos.ingresos?.recurrentes || []).map(normalizeRecurrente)

/** Cuántos apuntes junta una porción; `claves` es el concepto de cada apunte. */
function vpContarApuntes(parte, claves) {
    return claves.filter((clave) => parte.nombres.includes(clave)).length
}

/**
 * Con `parte` (una porción del gráfico de la página) solo salen los apuntes de sus
 * conceptos, y el círculo los reparte por nombre, uniendo las formas de escribir el
 * mismo (Conceptos.agrupar); si junta varios, por concepto.
 */
function vpPopupApuntes(data, fijas, etiquetaFijas, campo, periodo, parte) {
    const apuntesDe = (cual) =>
        vpApuntes(data, fijas, etiquetaFijas, cual).filter((a) => !parte || parte.nombres.includes(a.tipo))
    const apuntes = apuntesDe(periodo)
    // Con el año entero, para que un concepto se llame igual en todos los periodos.
    const grupoDe = Conceptos.agrupar(apuntesDe(VP_ANIO).map((a) => a.nombre))
    const claveDe = (a) => (!parte || parte.nombres.length > 1 ? a.tipo : grupoDe(a.nombre) || "Sin nombre")
    const importesDe = (lista) => vpMapaDe(lista, claveDe, (a) => a.importe)
    const importes = parte ? importesDe(apuntes) : vpAcumular(vpMesesDelPeriodo(periodo), campo)
    const delAnio = parte ? importesDe(apuntesDe(VP_ANIO)) : vpAcumular(vpDatos.mesesTodo, campo)
    return {
        columnas: ["Fecha", "Concepto", campo === "categorias" ? "Categoría" : "Origen", "Cuenta", "Importe"],
        filas: apuntes.map((a) => [
            vpTexto(a.fecha),
            vpTexto(a.nombre),
            vpTexto(a.tipo),
            vpTexto(nombreDeCuenta(a.cuenta)),
            vpEuro(a.importe)
        ]),
        claves: apuntes.map(claveDe),
        contar: true,
        grupoDe,
        importes,
        delAnio,
        sinAgrupar: parte?.nombres.length > 1,
        // El círculo reparte por categoría u origen: se puede entrar en cada una.
        porCategoria: !parte || parte.nombres.length > 1,
        total: vpSuma(importes)
    }
}

/** Mensualidades o recurrentes: una fila por cada uno con lo cobrado en el periodo. */
function vpPopupFijas(fijas, frecuencia, periodo) {
    const nombreDe = (fila) => fila.nombre || "Sin nombre"
    const importesDe = (meses) => {
        const mapa = new Map()
        fijas.forEach((fila) => {
            const suma = meses.reduce((total, { key }) => total + parseEuroNumber(fila.meses?.[key] || ""), 0)
            const nombre = nombreDe(fila)
            mapa.set(nombre, (mapa.get(nombre) || 0) + suma)
        })
        return mapa
    }
    const meses = vpMesesDelPeriodo(periodo)
    const importes = importesDe(meses)
    return {
        columnas: ["Nombre", "Frecuencia", "Día", "Cuenta", "Estado", "Cuota", "En el periodo"],
        filas: fijas.map((fila) => [
            vpTexto(fila.nombre),
            vpTexto(frecuencia(fila.frecuencia).short || frecuencia(fila.frecuencia).label),
            vpTexto(fila.diaCobro),
            vpTexto(nombreDeCuenta(fila.cuenta)),
            vpTexto(fila.activa ? "Activa" : "Pausada"),
            // Sin total: mezcla cuotas mensuales, trimestrales, anuales…
            { ...vpEuro(parseEuroNumber(fila.importe)), sinTotal: true },
            vpEuro(meses.reduce((total, { key }) => total + parseEuroNumber(fila.meses?.[key] || ""), 0))
        ]),
        claves: fijas.map(nombreDe),
        importes,
        delAnio: importesDe(vpDatos.meses),
        total: vpSuma(importes)
    }
}

function vpMapaDe(elementos, nombre, importe) {
    const mapa = new Map()
    elementos.forEach((e) => mapa.set(nombre(e), (mapa.get(nombre(e)) || 0) + importe(e)))
    return mapa
}

async function vpPopupTransferencias(periodo) {
    const { transferencias } = await Api.get("/api/transferencias")
    const delAnio = transferencias
        .map((t) => ({ ...t, dia: calFinParseFecha(t.fecha) }))
        .filter((t) => t.dia?.year === vpDatos.year)
        .sort((a, b) => b.dia.monthIndex - a.dia.monthIndex || b.dia.day - a.dia.day)
    const elegidas = periodo === VP_ANIO ? delAnio : delAnio.filter((t) => t.dia.monthIndex === vpIndiceMes(periodo))
    const porDestino = (lista) =>
        vpMapaDe(
            lista,
            (t) => t.destino_nombre,
            (t) => parseEuroNumber(t.cantidad)
        )
    const importes = porDestino(elegidas)
    return {
        columnas: ["Fecha", "Origen", "Destino", "Concepto", "Comisión", "Importe"],
        filas: elegidas.map((t) => [
            vpTexto(t.fecha),
            vpTexto(t.origen_nombre),
            vpTexto(t.destino_nombre),
            vpTexto(t.concepto),
            vpEuro(parseEuroNumber(t.comision)),
            vpEuro(parseEuroNumber(t.cantidad))
        ]),
        claves: elegidas.map((t) => t.destino_nombre),
        contar: true,
        importes,
        delAnio: porDestino(delAnio),
        total: vpSuma(importes)
    }
}

async function vpPopupCuentas() {
    const { cuentas } = await Api.get("/api/cuentas")
    const saldos = vpMapaDe(
        cuentas,
        (c) => c.nombre,
        (c) => parseEuroNumber(c.saldo)
    )
    return {
        columnas: ["Cuenta", "Tipo", "Entradas", "Salidas", "Saldo"],
        filas: cuentas.map((c) => [
            vpTexto(c.nombre),
            vpTexto(c.tipo_etiqueta),
            vpEuro(parseEuroNumber(c.entradas)),
            vpEuro(parseEuroNumber(c.salidas)),
            vpEuro(parseEuroNumber(c.saldo))
        ]),
        claves: cuentas.map((c) => c.nombre),
        importes: saldos,
        delAnio: saldos,
        total: vpSuma(saldos)
    }
}

function vpPopupAhorro(periodo) {
    const meses = vpMesesDelPeriodo(periodo)
    const suma = (campo) => meses.reduce((total, m) => total + m[campo], 0)
    const balance = suma("balance")
    const inversion = suma("inversion")
    const aparte = vpDatos.inversionAparte
    return {
        columnas: ["Mes", "Ingresos", "Gastos", ...(aparte ? ["Invertido"] : []), "Ahorrado", "Tasa de ahorro"],
        filas: [...meses]
            .reverse()
            .map((m) => [
                vpTexto(m.label),
                vpEuro(m.ingresos),
                vpEuro(m.gastos),
                ...(aparte ? [vpEuro(m.inversion)] : []),
                vpEuroSigno(m.balance),
                { ...vpTexto(vpTasaAhorro(m.ingresos, m.balance)), numero: true }
            ]),
        partes: [
            { etiqueta: "Gastado", importe: suma("gastos"), color: "--vp-s2" },
            { etiqueta: "Invertido", importe: inversion, color: "--vp-s1" },
            { etiqueta: aparte ? "Ahorrado sin invertir" : "Ahorrado", importe: balance - inversion, color: "--vp-s3" }
        ].filter((p) => p.importe),
        total: balance,
        tituloTotal: "Ahorrado"
    }
}

const VP_POPUPS = {
    ingresos: {
        titulo: "Ingresos",
        periodo: true,
        apuntes: (periodo) => vpApuntes(vpDatos.ingresos, vpFijasIngresos(), "Recurrentes", periodo),
        datos: (periodo, parte) =>
            vpPopupApuntes(vpDatos.ingresos, vpFijasIngresos(), "Recurrentes", "fuentes", periodo, parte)
    },
    gastos: {
        titulo: "Gastos",
        periodo: true,
        apuntes: (periodo) => vpApuntes(vpDatos.gastos, vpFijasGastos(), "Mensualidades", periodo),
        datos: (periodo, parte) =>
            vpPopupApuntes(vpDatos.gastos, vpFijasGastos(), "Mensualidades", "categorias", periodo, parte)
    },
    movimientosCuentas: { titulo: "Movimientos entre cuentas", periodo: true, datos: vpPopupTransferencias },
    mensualidades: {
        titulo: "Mensualidades",
        periodo: true,
        datos: (periodo) => {
            // Todas, también las que sean inversión: es la lista de lo que se paga.
            const fijas = (vpDatos.gastosTodo?.mensualidades || []).map(normalizeMensualidad)
            return vpPopupFijas(fijas, getMensualidadFrecuencia, periodo)
        }
    },
    ingresosRecurrentes: {
        titulo: "Ingresos recurrentes",
        periodo: true,
        datos: (periodo) => vpPopupFijas(vpFijasIngresos(), getRecurrenteFrecuencia, periodo)
    },
    calendario: { titulo: "Calendario", iniciar: () => initCalendarioLogic() },
    cuentas: { titulo: "Cuentas", datos: vpPopupCuentas },
    ahorro: { titulo: "Ahorro", periodo: true, datos: vpPopupAhorro },
    patrimonio: { titulo: "Desglose del patrimonio", iniciar: () => initPatrimonioLogic() }
}

function vpCeldaHtml(celda) {
    if (celda.importe !== undefined) {
        return `<td class="vpNumero">${patrimonioImporte(celda.importe, celda.clase)}</td>`
    }
    if (celda.numero) {
        return `<td class="vpNumero"><span class="patrimonioImporte">${escapeHtml(celda.texto)}</span></td>`
    }
    return `<td>${escapeHtml(celda.texto)}</td>`
}

const vpSumable = (celda) => celda.importe !== undefined && !celda.sinTotal

/** La primera columna numera las filas a la vista (contador en CSS) y el pie lo rellena vpPintarPie. */
function vpTablaHtml({ columnas, filas }) {
    if (!filas.length) return '<p class="patrimonioVacio">No hay datos en este periodo.</p>'
    const esNumero = (i) => filas[0][i].importe !== undefined || filas[0][i].numero
    const cabecera = columnas
        .map(
            (c, i) =>
                `<th class="mThSort${esNumero(i) ? " vpNumero" : ""}" data-sortkey="${i + 1}">${escapeHtml(c)} <span class="mSortArrow"></span></th>`
        )
        .join("")
    const cuerpo = filas
        .map((fila) => `<tr><td class="vpNumeroFila"></td>${fila.map(vpCeldaHtml).join("")}</tr>`)
        .join("")
    return `<table class="vpTabla vpPopupTabla"><thead><tr><th class="vpNumeroFila">#</th>${cabecera}</tr></thead><tbody>${cuerpo}</tbody><tfoot></tfoot></table>`
}

/** Suma de las columnas de importe, solo con las filas que deja ver el buscador. */
function vpPintarPie(filas) {
    const pie = vpPopup.querySelector(".vpPopupTabla tfoot")
    if (!pie) return
    const visibles = filas.filter((fila) => !fila.classList.contains("hidden"))
    // La primera columna de datos nunca es un importe: su hueco lo ocupa «Total».
    const celdas = filas[0]._celdas.slice(1).map((celda, i) => {
        if (!vpSumable(celda)) return "<td></td>"
        const suma = visibles.reduce((total, fila) => total + fila._celdas[i + 1].importe, 0)
        return vpCeldaHtml(vpEuro(suma))
    })
    pie.innerHTML = `<tr><td colspan="2">Total</td>${celdas.join("")}</tr>`
}

function vpFiltrarPopup() {
    const texto = vpPopup.querySelector(".gtPopupSearch").value
    const filas = [...vpPopup.querySelectorAll(".vpPopupTabla tbody tr")]
    const { columna, grupoDe } = vpPopup._busqueda
    const datos = filas.map((fila) => {
        const celdas = [...fila.cells].map((celda) => celda.textContent)
        const concepto = columna < 0 ? "" : celdas.splice(columna, 1)[0]
        return { concepto, resto: celdas.join(" | ") }
    })
    const visibles = Conceptos.buscar(datos, texto, grupoDe)
    filas.forEach((fila, i) => fila.classList.toggle("hidden", !visibles[i]))
    vpPintarPie(filas)
}

/**
 * Lo que enseña el popup o, con `enOtras`, solo los conceptos que junta su porción
 * «Otras», con sus filas y su total. Dentro de «Otras» cada concepto tiene su
 * porción, para no encadenar otra «Otras».
 *
 * @param {object} datos Lo que devuelve `datos` en VP_POPUPS: `claves` es el concepto
 *     de cada fila; `importes` y `delAnio`, lo que recibe vpPartes. Los que traen sus
 *     `partes` hechas no tienen «Otras». `sinAgrupar`: ya se viene de una «Otras».
 *     `contar`: cada fila es un apunte y las porciones dicen cuántos juntan.
 * @param {boolean} enOtras
 */
function vpVistaPopup(datos, enOtras) {
    if (datos.partes) return datos
    const { filas, claves, importes, delAnio } = datos
    if (!enOtras) return { ...datos, partes: vpPartes(importes, delAnio, datos.sinAgrupar ? Infinity : VP_COLORES) }
    const nombres = new Set(vpOrden(delAnio).slice(VP_COLORES))
    const deOtras = (mapa) => new Map([...mapa].filter(([nombre]) => nombres.has(nombre)))
    const importesOtras = deOtras(importes)
    return {
        ...datos,
        filas: filas.filter((_fila, i) => nombres.has(claves[i])),
        partes: vpPartes(importesOtras, deOtras(delAnio), Infinity),
        total: vpSuma(importesOtras)
    }
}

/** Lo que va sobre el círculo: volver a lo anterior y, con «Otras», elegir si se agrupa o salen todas. */
function vpControlesDonutHtml(volver, hayOtras, todas) {
    if (!volver && !hayOtras) return ""
    const opcion = (valor, texto) =>
        `<button type="button" class="vpAcceso" data-vp-todas="${valor}" aria-pressed="${valor === todas}">${texto}</button>`
    return `<div class="vpDonutControles">
        ${volver ? '<button type="button" class="vpAcceso vpVolver">← Volver</button>' : ""}
        ${
            hayOtras
                ? `<div class="vpAccesos" role="group" aria-label="Porciones del círculo">
            ${opcion(false, "Agrupar en Otras")}${opcion(true, "Mostrar todas")}
        </div>`
                : ""
        }
    </div>`
}

function vpPintarPopup(datos, enOtras = false) {
    const visible = vpVistaPopup(datos, enOtras)
    // Sin porción «Otras» no hay nada que elegir.
    const hayOtras = enOtras || visible.partes.some((p) => p.nombres?.length > 1)
    const todas = hayOtras && getChartPref(VP_TODAS_PREF, false)
    if (todas) visible.partes = vpPartes(datos.importes, datos.delAnio, Infinity)
    const { filas, total } = visible
    const tituloTotal = enOtras ? "Total otras" : datos.tituloTotal || "Total"
    // Se entra en cada categoría; entre conceptos, solo en la porción que junta varios.
    const partes = visible.partes.map((p) => ({
        ...p,
        pulsable: datos.porCategoria || p.nombres?.length > 1,
        apuntes: datos.contar ? vpContarApuntes(p, datos.claves) : undefined
    }))
    const dentroDeParte = vpPopup._ruta.length > 1
    vpPopup.querySelector(".gtPopupTotal").innerHTML =
        `${escapeHtml(tituloTotal)}: ${patrimonioImporte(total)} · ${filas.length} ${filas.length === 1 ? "fila" : "filas"}`
    vpPopup.querySelector(".vpPopupCuerpo").innerHTML = `
        <section class="vpDonut vpDonutVertical" id="vpPopupDonut">
            ${vpControlesDonutHtml(enOtras || dentroDeParte, hayOtras, todas)}
            ${vpDonutCuerpoHtml()}
        </section>
        <div class="vpTablaCaja">${vpTablaHtml(visible)}</div>`
    // Aplazado: repintar destruye el gráfico, que aún está atendiendo la pulsación.
    const entrar = (parte) =>
        queueMicrotask(() => {
            if (datos.porCategoria) return vpEntrarEnParte(parte)
            vpPintarPopup(datos, true)
            vpPopup.querySelector(".vpVolver").focus()
        })
    vpPintarDonut("vpPopupDonut", partes, total, "Nada que dibujar en este periodo.", tituloTotal, entrar)
    vpPopup.querySelectorAll("[data-vp-todas]").forEach((boton) =>
        boton.addEventListener("click", () => {
            const { vpTodas } = boton.dataset
            setChartPref(VP_TODAS_PREF, vpTodas === "true")
            vpPintarPopup(datos)
            vpPopup.querySelector(`[data-vp-todas="${vpTodas}"]`).focus()
        })
    )
    vpPopup.querySelector(".vpVolver")?.addEventListener("click", () => {
        if (!enOtras) return vpSalirDeParte()
        vpPintarPopup(datos)
        vpPopup.querySelector(".vpLeyenda button")?.focus()
    })
    // Cada fila lleva sus datos: al ordenar la tabla cambian de sitio.
    vpPopup.querySelectorAll(".vpPopupTabla tbody tr").forEach((fila, i) => (fila._celdas = filas[i]))
    bindTableSort(vpPopup.querySelector(".vpPopupTabla"), null)
    // Dónde está el texto libre; las tablas sin él se buscan por todas sus columnas igual.
    const columna = datos.columnas.findIndex((c) => c === "Concepto" || c === "Nombre")
    vpPopup._busqueda = {
        // En la tabla va una más allá, por la de los números de fila.
        columna: columna < 0 ? -1 : columna + 1,
        grupoDe: datos.grupoDe || Conceptos.agrupar(datos.filas.map((fila) => fila[columna]?.texto))
    }
    vpFiltrarPopup()
}

/** Enseña en el mismo popup solo los apuntes de una porción. */
async function vpEntrarEnParte(parte) {
    const popup = vpPopup
    if (!popup) return
    popup._ruta.push(parte)
    await vpCargarPopup(popup._pagina)
    popup.querySelector(".vpVolver")?.focus()
}

async function vpSalirDeParte() {
    const popup = vpPopup
    const { etiqueta } = popup._ruta.pop()
    await vpCargarPopup(popup._pagina)
    const filas = [...popup.querySelectorAll(".vpLeyenda li")]
    const fila = filas.find((li) => li.dataset.etiqueta === etiqueta) || filas[0]
    fila?.querySelector("button")?.focus()
}

function vpTituloPopup(pagina, parte) {
    const { titulo } = VP_POPUPS[pagina]
    return parte ? `${titulo} · ${parte.etiqueta}` : titulo
}

async function vpCargarVentana(pagina) {
    const popup = vpPopup
    const html = await CachePaginas.obtener(pageHtmlUrl(pagina))
    if (vpPopup !== popup) return
    const cuerpo = popup.querySelector(".vpPopupCuerpo")
    cuerpo.innerHTML = html
    aplicarI18n(cuerpo)
    await VP_POPUPS[pagina].iniciar()
}

async function vpCargarPopup(pagina) {
    const popup = vpPopup
    const parte = popup._ruta.at(-1)
    const titulo = vpTituloPopup(pagina, parte)
    popup.querySelector(".gtPopupTitle").textContent = titulo
    popup.querySelector(".vpPopup").setAttribute("aria-label", titulo)
    const periodo = popup.querySelector("select")?.value || VP_ANIO
    try {
        if (VP_POPUPS[pagina].iniciar) return await vpCargarVentana(pagina)
        // Para enseñar el nombre de cada cuenta y no su id.
        if (!window._cuentasDinero.length) await cargarCuentasDinero()
        const datos = await VP_POPUPS[pagina].datos(periodo, parte)
        // Mientras llegaban los datos se pudo cerrar o elegir otra porción u otro periodo.
        if (vpPopup !== popup || popup._ruta.at(-1) !== parte) return
        if ((popup.querySelector("select")?.value || VP_ANIO) !== periodo) return
        vpPintarPopup(datos)
    } catch (error) {
        if (vpPopup !== popup) return
        popup.querySelector(".vpPopupCuerpo").innerHTML =
            `<p class="patrimonioError">${escapeHtml(`No se pudieron cargar los datos: ${error.message}`)}</p>`
    }
}

function vpTeclaPopup(event) {
    if (event.key === "Escape") vpCerrarPopup()
}

function vpCerrarPopup() {
    if (!vpPopup) return
    document.removeEventListener("keydown", vpTeclaPopup)
    vpGraficos.vpPopupDonut?.destroy()
    delete vpGraficos.vpPopupDonut
    vpPopup.remove()
    vpPopup._abridoPor?.focus()
    vpPopup = null
}

/**
 * Abre el popup con los datos de una ventana. El periodo empieza en el que está
 * elegido en la página.
 *
 * @param {string} pagina Clave de VP_POPUPS (el data-page de la ventana).
 * @param {HTMLElement} [boton] Quien lo abre; recupera el foco al cerrar.
 * @param {object} [parte] Porción de vpPartes: enseña solo los apuntes de sus conceptos.
 */
function vpAbrirPopup(pagina, boton = null, parte = null) {
    const config = VP_POPUPS[pagina]
    if (!config) return
    vpCerrarPopup()
    const titulo = vpTituloPopup(pagina, parte)
    const opciones = config.periodo && vpDatos?.meses ? document.getElementById("vpPeriodo") : null

    vpPopup = document.createElement("div")
    vpPopup.className = "vpPopupFondo"
    vpPopup._abridoPor = boton
    vpPopup._pagina = pagina
    // Lo que se ve es la última; las anteriores, a dónde lleva «Volver».
    vpPopup._ruta = [parte]
    vpPopup.innerHTML = `
        <div class="gtPopup vpPopup${config.iniciar ? " vpPopupVentana" : ""}" role="dialog" aria-modal="true" aria-label="${escapeAttr(titulo)}">
            <div class="gtPopupHeader">
                <span class="gtPopupTitle">${escapeHtml(titulo)}</span>
                ${opciones ? `<div class="vpPeriodo"><select aria-label="Periodo">${opciones.innerHTML}</select></div>` : ""}
                ${config.iniciar ? "" : '<input type="text" class="gtPopupSearch" placeholder="Buscar..." aria-label="Buscar en la tabla">'}
                <span class="gtPopupTotal"></span>
                <button type="button" class="vpAcceso" data-vp-abrir>Abrir ventana</button>
                <button type="button" class="gtPopupClose" title="Cerrar" aria-label="Cerrar">${iconoHtml("Cerrar")}</button>
            </div>
            <div class="gtPopupBody vpPopupCuerpo"><p class="patrimonioVacio">Cargando…</p></div>
        </div>`
    const select = vpPopup.querySelector("select")
    if (select) {
        select.value = opciones.value
        select.addEventListener("change", () => vpCargarPopup(pagina))
    }
    vpPopup.addEventListener("click", (event) => {
        if (event.target === vpPopup || event.target.closest(".gtPopupClose")) vpCerrarPopup()
        else if (event.target.closest("[data-vp-abrir]")) {
            vpCerrarPopup()
            irAVentanaDeDeuda(pagina)
        }
    })
    const buscador = vpPopup.querySelector(".gtPopupSearch")
    // Mientras carga no hay tabla que filtrar; al pintarla se aplica lo ya escrito.
    buscador?.addEventListener("input", () => vpPopup._busqueda && vpFiltrarPopup())
    document.addEventListener("keydown", vpTeclaPopup)
    document.body.appendChild(vpPopup)
    ;(buscador || vpPopup.querySelector(".gtPopupClose")).focus()
    return vpCargarPopup(pagina)
}
