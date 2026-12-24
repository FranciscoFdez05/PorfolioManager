// Análisis > Herramientas: documentación de cada herramienta y guía completa.
//
// Trozo de js/analisis/herramientas.js. Comparte con el resto de herramientas-*.js el
// ámbito global y se carga detrás de herramientas-propias.js, del que usa el
// identificador del panel del editor.
//
// El texto vive en docs/herramientas.md. El servidor lo pasa a HTML, con todo
// escapado (python/core/documentacion.py), y aquí se reparte: cada herramienta
// recibe un botón «Documentación» en su cabecera que despliega su apartado
// encima del formulario, y «Guía completa» los enseña todos con un índice.

const H_DOC_API = "/api/herramientas/documentacion"
const H_DOC_PANEL_GUIA = "toolGuia"

// La guía no cambia mientras la página está abierta: se pide una vez.
let _hDocCategorias = null

/**
 * Ancla del apartado de una herramienta en docs/herramientas.md.
 *
 * @param {string} categoria data-cat de su pestaña.
 * @param {string} herramienta data-tool de su pestaña.
 * @returns {string}
 *
 * @example
 * hDocAncla("cartera", "precioMedio") // "cartera-precio-medio"
 */
function hDocAncla(categoria, herramienta) {
    return `${categoria}-${herramienta.replace(/[A-Z]/g, (letra) => "-" + letra.toLowerCase())}`
}

/**
 * Pestaña de la herramienta que documenta un ancla.
 *
 * @param {string} ancla
 * @returns {HTMLButtonElement|null} null si ninguna herramienta la usa.
 */
function hDocPestana(ancla) {
    return (
        [...document.querySelectorAll(".herramientaLista .herramientaBtn")].find((boton) => {
            const { cat, tool, panel = "" } = boton.dataset
            if (tool) return hDocAncla(cat, tool) === ancla
            if (panel === H_PROPIA_EDITOR) return ancla === `${cat}-nueva-herramienta`
            // Las de fichero: solo la de ejemplo que trae la aplicación tiene apartado.
            return panel.startsWith("toolExtra-") && ancla === `${cat}-${panel.slice("toolExtra-".length)}`
        }) || null
    )
}

function hDocPanelDe(pestana) {
    const { panel, tool } = pestana.dataset
    return document.getElementById(panel || "tool" + tool.charAt(0).toUpperCase() + tool.slice(1))
}

async function hCargarDocumentacion() {
    if (!_hDocCategorias) {
        try {
            const respuesta = await fetch(H_DOC_API)
            if (!respuesta.ok) throw new Error(`HTTP ${respuesta.status}`)
            _hDocCategorias = (await respuesta.json()).categorias || []
        } catch (error) {
            // Sin documentación las herramientas funcionan igual: no salen los
            // botones, y la próxima visita lo vuelve a intentar.
            console.error("No se pudo cargar la documentación de las herramientas:", error)
            return
        }
    }
    if (!_hDocCategorias.length) return

    _hDocCategorias.forEach((categoria) => (categoria.herramientas || []).forEach(hDocMontarBoton))
    hDocMontarGuia()
}

function hDocMontarBoton(seccion) {
    const pestana = hDocPestana(seccion.ancla)
    const cabecera = pestana && hDocPanelDe(pestana)?.querySelector(".hPanelHead")
    if (!cabecera || cabecera.querySelector(".hDocBtn")) return

    const apartado = document.createElement("section")
    apartado.className = "hCard hDoc"
    apartado.id = `hDoc-${seccion.ancla}`
    apartado.hidden = true
    apartado.setAttribute("aria-label", `Documentación de ${seccion.titulo}`)
    // Viene del servidor con todo el texto del .md ya escapado.
    apartado.innerHTML = seccion.html
    apartado.addEventListener("click", hDocSeguirEnlace)

    const boton = document.createElement("button")
    boton.type = "button"
    boton.className = "herramientaSecBtn hDocBtn"
    boton.textContent = "Documentación"
    boton.setAttribute("aria-expanded", "false")
    boton.setAttribute("aria-controls", apartado.id)
    boton.addEventListener("click", () => {
        apartado.hidden = !apartado.hidden
        boton.setAttribute("aria-expanded", String(!apartado.hidden))
    })

    // Junto a los botones que la herramienta ya tenga en su cabecera.
    let acciones = cabecera.querySelector(".hPanelActions")
    if (!acciones) {
        acciones = document.createElement("div")
        acciones.className = "hPanelActions"
        cabecera.appendChild(acciones)
    }
    acciones.appendChild(boton)
    cabecera.after(apartado)
}

// ── Guía completa ──────────────────────────────────────────────────────────

function hDocMontarGuia() {
    const categorias = document.querySelector(".herramientaCategorias")
    const contenido = document.getElementById("herramientasContent")
    if (!categorias || !contenido || document.getElementById(H_DOC_PANEL_GUIA)) return

    const boton = document.createElement("button")
    boton.type = "button"
    boton.className = "herramientaCatBtn hDocGuiaBtn"
    boton.textContent = "Guía completa"
    boton.addEventListener("click", (e) => {
        // Comparte aspecto con las categorías, pero no lo es: sin esto, la
        // delegación de hConectarPagina abriría una categoría inexistente.
        e.stopPropagation()
        hDocAbrirGuia()
    })
    categorias.appendChild(boton)

    const panel = document.createElement("div")
    panel.className = "herramientaPanel hidden"
    panel.id = H_DOC_PANEL_GUIA
    panel.addEventListener("click", hDocSeguirEnlace)
    contenido.appendChild(panel)
}

/**
 * Abre la guía completa, en un apartado concreto si se indica.
 *
 * @param {string} [ancla]
 */
function hDocAbrirGuia(ancla) {
    const panel = document.getElementById(H_DOC_PANEL_GUIA)
    if (!panel) return
    // Se pinta al abrirla por primera vez: son casi treinta apartados que la
    // mayoría de las visitas no va a mirar.
    if (!panel.childElementCount) hDocPintarGuia(panel)

    document.querySelectorAll(".herramientaCatBtn").forEach((boton) => {
        boton.classList.toggle("active", boton.classList.contains("hDocGuiaBtn"))
    })
    document.querySelectorAll(".herramientaLista .herramientaBtn").forEach((boton) => {
        boton.classList.remove("active")
        boton.classList.add("hidden")
    })
    document.querySelectorAll(".herramientaPanel").forEach((otro) => {
        otro.classList.toggle("active", otro === panel)
        otro.classList.toggle("hidden", otro !== panel)
    })
    if (ancla) document.getElementById(`hGuia-${ancla}`)?.scrollIntoView({ block: "start" })
}

function hDocPintarGuia(panel) {
    const indice = document.createElement("nav")
    indice.className = "hCard hDocIndice"
    indice.setAttribute("aria-label", "Índice de la guía")
    const cuerpo = document.createElement("div")
    cuerpo.className = "hDocCuerpo"

    _hDocCategorias.forEach((categoria) => {
        const rotulo = document.createElement("div")
        rotulo.className = "hCardTitle"
        rotulo.textContent = categoria.titulo
        const lista = document.createElement("ul")
        indice.append(rotulo, lista)

        const titulo = document.createElement("h2")
        titulo.id = `hGuia-${categoria.ancla}`
        titulo.textContent = categoria.titulo
        const intro = document.createElement("div")
        intro.className = "hDoc"
        intro.innerHTML = categoria.html
        cuerpo.append(titulo, intro)
        ;(categoria.herramientas || []).forEach((seccion) => {
            const elemento = document.createElement("li")
            elemento.appendChild(hDocEnlace(seccion.titulo, seccion.ancla))
            lista.appendChild(elemento)
            cuerpo.appendChild(hDocArticulo(seccion))
        })
    })

    const marco = document.createElement("div")
    marco.className = "hDocGuia"
    marco.append(indice, cuerpo)
    panel.appendChild(marco)
}

function hDocArticulo(seccion) {
    const articulo = document.createElement("article")
    articulo.className = "hCard hDoc"
    articulo.id = `hGuia-${seccion.ancla}`

    const cabecera = document.createElement("header")
    cabecera.className = "hDocCabecera"
    const titulo = document.createElement("h3")
    titulo.textContent = seccion.titulo
    cabecera.appendChild(titulo)

    const pestana = hDocPestana(seccion.ancla)
    if (pestana) {
        const abrir = document.createElement("button")
        abrir.type = "button"
        abrir.className = "herramientaSecBtn"
        abrir.textContent = "Abrir herramienta"
        abrir.addEventListener("click", () => {
            hAbrirCategoria(pestana.dataset.cat)
            hAbrirHerramienta(pestana)
            document.querySelector(".herramientasPage")?.scrollIntoView({ block: "start" })
        })
        cabecera.appendChild(abrir)
    }

    const cuerpo = document.createElement("div")
    cuerpo.innerHTML = seccion.html
    articulo.append(cabecera, cuerpo)
    return articulo
}

function hDocEnlace(texto, ancla) {
    const enlace = document.createElement("a")
    enlace.href = `#${ancla}`
    enlace.textContent = texto
    return enlace
}

// Las anclas del .md no existen como id en la página: se llevan a la guía.
function hDocSeguirEnlace(e) {
    const enlace = e.target.closest('a[href^="#"]')
    if (!enlace) return
    e.preventDefault()
    hDocAbrirGuia(enlace.getAttribute("href").slice(1))
}
