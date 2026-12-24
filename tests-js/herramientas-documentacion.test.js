// Documentación de las herramientas: botón de cada una y guía completa.
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import { cargarScript } from "./cargar.js"

const CATEGORIAS = [
    {
        ancla: "cartera",
        titulo: "Cartera",
        html: "<p>Intro</p>",
        herramientas: [
            { ancla: "cartera-precio-medio", titulo: "Precio medio", html: '<p><a href="#cartera-otra">Otra</a></p>' },
            { ancla: "cartera-otra", titulo: "Otra", html: "<p>Otra</p>" }
        ]
    }
]

beforeAll(() => {
    cargarScript("js/core/shared-utils.js")
    cargarScript("js/analisis/herramientas.js")
    cargarScript("js/analisis/herramientas-extra.js")
    cargarScript("js/analisis/herramientas-propias.js")
    cargarScript("js/analisis/herramientas-documentacion.js")
    Element.prototype.scrollIntoView = () => {}
})

beforeEach(async () => {
    document.body.innerHTML = `
        <div class="herramientasPage">
            <div class="herramientaCategorias"><button class="herramientaCatBtn active" data-cat="cartera"></button></div>
            <div class="herramientaLista">
                <button class="herramientaBtn active" data-cat="cartera" data-tool="precioMedio">Precio Medio</button>
            </div>
            <div id="herramientasContent">
                <div class="herramientaPanel active" id="toolPrecioMedio"><div class="hPanelHead"></div></div>
            </div>
        </div>`
    globalThis.fetch = vi.fn(async () => ({ ok: true, json: async () => ({ categorias: CATEGORIAS }) }))
    await hCargarDocumentacion()
})

describe("documentación de las herramientas", () => {
    it("el ancla sale de la categoría y del data-tool", () => {
        expect(hDocAncla("mercado", "ratioAB")).toBe("mercado-ratio-a-b")
        expect(hDocAncla("proyeccion", "regla72")).toBe("proyeccion-regla72")
    })

    it("el botón de la cabecera despliega y pliega el apartado", () => {
        const boton = document.querySelector("#toolPrecioMedio .hDocBtn")
        const apartado = document.getElementById("hDoc-cartera-precio-medio")
        expect(apartado.hidden).toBe(true)
        boton.click()
        expect(apartado.hidden).toBe(false)
        expect(boton.getAttribute("aria-expanded")).toBe("true")
        boton.click()
        expect(apartado.hidden).toBe(true)
    })

    it("un enlace interno abre la guía y desde ella se vuelve a la herramienta", () => {
        document.querySelector("#toolPrecioMedio .hDoc a").click()
        const guia = document.getElementById("toolGuia")
        const panel = document.getElementById("toolPrecioMedio")
        expect(guia.classList.contains("active")).toBe(true)
        expect(panel.classList.contains("hidden")).toBe(true)
        expect(guia.querySelectorAll("article")).toHaveLength(2)

        guia.querySelector("#hGuia-cartera-precio-medio button").click()
        expect(guia.classList.contains("hidden")).toBe(true)
        expect(panel.classList.contains("active")).toBe(true)
        expect(document.querySelector(".herramientaBtn").classList.contains("hidden")).toBe(false)
    })
})
