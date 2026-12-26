// «Wrapped»: el resumen de un año, en los menús ··· de Vista inversiones, Vista
// patrimonio, Gastos e Ingresos. Aquí está lo común (qué años se enseñan, el popup y
// sus piezas); el contenido, en wrapped-inversiones.js y wrapped-dinero.js.
//
// El de cada año sale el 20 de diciembre y se queda para siempre. No hay nada que
// programar: los años salen de los datos y la fecha solo decide cuáles se enseñan.

const WR_DIA_SALIDA = 20 // de diciembre
const WR_FILAS = 5

// Con flechas porque los otros dos ficheros se cargan después que este.
// Cada tipo: `titulo`, `cargar()` → años con datos y `pintar(anio)` → HTML.
const WR_TIPOS = {
    inversiones: {
        titulo: "Wrapped de inversiones",
        cargar: () => wrCargarInversiones(),
        pintar: (anio) => wrPintarInversiones(anio)
    },
    dinero: {
        titulo: "Wrapped de ingresos y gastos",
        cargar: () => wrCargarDinero(),
        pintar: (anio) => wrPintarDinero(anio)
    }
}

let wrPopup = null

/** Años cuyo wrapped ya ha salido, del más reciente al más antiguo. */
function wrAniosDisponibles(anios, hoy = new Date()) {
    return [...new Set(anios.map(Number))]
        .filter((anio) => hoy >= new Date(anio, 11, WR_DIA_SALIDA))
        .sort((a, b) => b - a)
}

// ── Piezas ───────────────────────────────────────────────────────────────────

function wrClase(valor) {
    if (Math.abs(valor) < 0.005) return ""
    return valor > 0 ? "vpPositivo" : "vpNegativo"
}

/** Importe con signo y color; se tapa con el modo privacidad. */
function wrEuros(valor) {
    const signo = valor >= 0.005 ? "+" : ""
    return `<span class="patrimonioImporte ${wrClase(valor)}">${escapeHtml(signo + formatEuro(valor))}</span>`
}

function wrPorcentaje(valor) {
    const signo = valor >= 0.005 ? "+" : ""
    return `<span class="${wrClase(valor)}">${escapeHtml(signo + formatPercent(valor))}</span>`
}

/** Tarjeta: qué es, a quién le toca (texto) y las cifras (HTML). */
function wrTarjeta(etiqueta, texto, cifrasHtml = "") {
    return `<div class="wrTarjeta">
        <span class="wrEtiqueta">${escapeHtml(etiqueta)}</span>
        ${texto ? `<strong class="wrTexto" title="${escapeAttr(texto)}">${escapeHtml(texto)}</strong>` : ""}
        <span class="wrCifras">${cifrasHtml}</span>
    </div>`
}

/** Clasificación numerada. `filas`: [{ nombre, cifrasHtml }]. */
function wrLista(titulo, filas, vacio) {
    const cuerpo = filas
        .map(
            ({ nombre, cifrasHtml }) => `<li>
            <span class="wrNombre" title="${escapeAttr(nombre)}">${escapeHtml(nombre)}</span>
            <span class="wrCifras">${cifrasHtml}</span>
        </li>`
        )
        .join("")
    return `<section class="wrPanel">
        <h3>${escapeHtml(titulo)}</h3>
        ${cuerpo ? `<ol class="wrLista">${cuerpo}</ol>` : `<p class="patrimonioVacio">${escapeHtml(vacio)}</p>`}
    </section>`
}

/** Una barra por mes, hacia arriba o hacia abajo. `importes`: 12 valores, null sin datos. */
function wrMeses(titulo, importes) {
    const maximo = Math.max(...importes.map((v) => Math.abs(v || 0)), 0.01)
    const columnas = importes.map((valor, i) => {
        const alto = (Math.abs(valor || 0) / maximo) * 50
        const lado = valor < 0 ? "wrBarraBaja" : "wrBarraSube"
        return `<li>
            <span class="wrBarraCaja" aria-hidden="true"><span class="${lado}" style="height:${alto.toFixed(1)}%"></span></span>
            <span class="wrMes">${escapeHtml(GASTOS_MONTHS[i].label.slice(0, 3))}</span>
            <span class="wrMesImporte">${valor === null ? "—" : wrEuros(valor)}</span>
        </li>`
    })
    return `<section class="wrPanel"><h3>${escapeHtml(titulo)}</h3><ol class="wrMeses">${columnas.join("")}</ol></section>`
}

// ── Popup ────────────────────────────────────────────────────────────────────

function wrTecla(event) {
    if (event.key === "Escape") wrCerrar()
}

function wrCerrar() {
    if (!wrPopup) return
    document.removeEventListener("keydown", wrTecla)
    wrPopup.remove()
    wrPopup._abridoPor?.focus()
    wrPopup = null
}

async function wrElegirAnio(tipo, anio) {
    const popup = wrPopup
    popup.dataset.anio = anio
    popup
        .querySelectorAll("[data-wr-anio]")
        .forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.wrAnio === String(anio))))
    const html = await WR_TIPOS[tipo].pintar(anio)
    // Mientras llegaban los datos se pudo cerrar o elegir otro año.
    if (wrPopup !== popup || popup.dataset.anio !== String(anio)) return
    popup.querySelector(".wrCuerpo").innerHTML = html
}

function wrMostrarError(popup, error) {
    if (wrPopup !== popup) return
    popup.querySelector(".wrCuerpo").innerHTML =
        `<p class="patrimonioError">${escapeHtml(`No se pudo cargar el wrapped: ${error.message}`)}</p>`
}

/**
 * Abre el wrapped más reciente, con un botón por cada año que ya ha salido.
 *
 * @param {string} tipo Clave de WR_TIPOS.
 * @param {HTMLElement} [boton] Quien recupera el foco al cerrar.
 */
async function abrirWrapped(tipo, boton = null) {
    const { titulo, cargar } = WR_TIPOS[tipo]
    wrCerrar()
    const popup = document.createElement("div")
    popup.className = "vpPopupFondo"
    popup._abridoPor = boton
    popup.innerHTML = `
        <div class="gtPopup vpPopup wrPopup" role="dialog" aria-modal="true" aria-label="${escapeAttr(titulo)}">
            <div class="gtPopupHeader">
                <span class="gtPopupTitle">${escapeHtml(titulo)}</span>
                <div class="wrAnios" role="group" aria-label="Año"></div>
                <button type="button" class="gtPopupClose" title="Cerrar" aria-label="Cerrar">${iconoHtml("Cerrar")}</button>
            </div>
            <div class="gtPopupBody wrCuerpo"><p class="patrimonioVacio">Cargando…</p></div>
        </div>`
    wrPopup = popup
    popup.addEventListener("click", (event) => {
        const anio = event.target.closest("[data-wr-anio]")
        if (event.target === popup || event.target.closest(".gtPopupClose")) wrCerrar()
        else if (anio) wrElegirAnio(tipo, anio.dataset.wrAnio).catch((error) => wrMostrarError(popup, error))
    })
    document.addEventListener("keydown", wrTecla)
    document.body.appendChild(popup)
    popup.querySelector(".gtPopupClose").focus()

    try {
        const anios = wrAniosDisponibles(await cargar())
        if (wrPopup !== popup) return
        if (!anios.length) {
            popup.querySelector(".wrCuerpo").innerHTML =
                `<p class="patrimonioVacio">Todavía no hay ninguno. El de cada año sale el ${WR_DIA_SALIDA} de diciembre, si hay datos.</p>`
            return
        }
        popup.querySelector(".wrAnios").innerHTML = anios
            .map((anio) => `<button type="button" class="vpAcceso" data-wr-anio="${anio}">${anio}</button>`)
            .join("")
        await wrElegirAnio(tipo, anios[0])
    } catch (error) {
        wrMostrarError(popup, error)
    }
}

// Un solo listener para todos los menús: las páginas se cargan y se descargan.
document.addEventListener("click", (event) => {
    const opcion = event.target.closest?.("[data-wrapped]")
    if (!opcion) return
    // La opción queda oculta al cerrarse el menú: el foco vuelve al botón ···.
    const menu = opcion.closest(".pageActionsMenu")?.querySelector(".pageActionsMenuTrigger")
    abrirWrapped(opcion.dataset.wrapped, menu || opcion)
})
