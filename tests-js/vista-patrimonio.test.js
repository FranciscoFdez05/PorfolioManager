// Vista patrimonio (js/finanzas/vista-patrimonio.js): qué entra en los totales
// de cada mes, qué se anuncia como próximo y que un fallo no deje la página vacía.
import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { runInThisContext } from "node:vm"
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

import { cargarScript } from "./cargar.js"

beforeAll(() => {
    cargarScript("js/core/dom.js")
    cargarScript("js/core/shared-utils.js")
    cargarScript("js/core/conceptos.js")
    cargarScript("js/core/app-core.js")
    cargarScript("js/finanzas/gastos.js")
    cargarScript("js/finanzas/ingresos.js")
    cargarScript("js/finanzas/prestamos-comun.js")
    cargarScript("js/finanzas/patrimonio.js")
    cargarScript("js/finanzas/calendario.js")
    cargarScript("js/finanzas/cuentas-graficos.js")
    cargarScript("js/finanzas/ahorro-calculos.js")
    cargarScript("js/finanzas/vista-patrimonio.js")
    cargarScript("js/finanzas/vista-patrimonio-popup.js")
})

// `let` de primer nivel del script: solo se ve evaluando en el mismo contexto.
const vpDatosDePrueba = () => runInThisContext("vpDatos")

const GASTOS = {
    year: "2026",
    mensualidades: [
        { nombre: "Luz", diaCobro: "20", meses: { mayo: "50,00", junio: "60,00", julio: "70,00" } },
        { nombre: "Pausada", diaCobro: "21", activa: false, meses: { junio: "5,00" } },
        { nombre: "Sin día", meses: { julio: "9,00" } }
    ],
    months: {
        junio: {
            rows: [
                { fecha: "02-06-2026", nombre: "Súper", tipo: "Comida", cantidad: "100,00" },
                { fecha: "03-06-2026", nombre: "Cena (parte de otros)", tipo: "Pagos fraccionados", cantidad: "40,00" },
                { fecha: "25-06-2026", nombre: "<b>Seguro</b>", tipo: "Coche", cantidad: "35,00" }
            ]
        }
    }
}
const INGRESOS = {
    year: "2026",
    recurrentes: [{ nombre: "Nómina", diaCobro: "28", meses: { mayo: "1000,00", junio: "1000,00" } }],
    months: { junio: { rows: [{ nombre: "Cena (Ana)", tipo: "Pagos fraccionados", cantidad: "40,00" }] } }
}
const HOY = new Date(2026, 5, 15, 10, 30)

describe("vpResumenMeses", () => {
    it("suma mensualidades y recurrentes, sin pagos fraccionados ni meses futuros", () => {
        const meses = vpResumenMeses(GASTOS, INGRESOS, 5)
        expect(meses).toHaveLength(6)
        expect(meses[5]).toMatchObject({ key: "junio", ingresos: 1000, gastos: 200, balance: 800 })
        expect(Object.fromEntries(meses[5].categorias)).toEqual({ Mensualidades: 65, Comida: 100, Coche: 35 })
        expect(meses[4].balance).toBe(950)
    })

    it("un año sin datos da ceros", () => {
        expect(vpResumenMeses(null, null, 0)[0]).toMatchObject({ ingresos: 0, gastos: 0, balance: 0 })
    })
})

describe("vpPartes", () => {
    const anio = new Map(Array.from({ length: 10 }, (_, i) => [`C${i}`, 100 - i]))

    it("cada concepto conserva su color aunque cambie el periodo", () => {
        const color = (importes) => vpPartes(new Map(importes), anio).find((p) => p.etiqueta === "C3").color
        expect(color([["C3", 5]])).toBe(color([...anio]))
    })

    it("junta en gris lo que no cabe en la paleta sin perder importe", () => {
        const partes = vpPartes(anio, anio)
        expect(partes).toHaveLength(9)
        expect(partes[8]).toMatchObject({ etiqueta: "Otras 2", importe: 183, detalle: "C8, C9" })
        expect(partes.reduce((suma, p) => suma + p.importe, 0)).toBe(955)
    })
})

describe("vpTasaAhorro", () => {
    it("sin ingresos no hay tasa", () => {
        expect(vpTasaAhorro(0, -50)).toBe("—")
        expect(vpTasaAhorro(1000, 250)).toContain("25")
    })
})

describe("vpProximos", () => {
    it("de hoy a 30 días, sin pausadas ni apuntes sin día", () => {
        const nombres = vpProximos([{ year: 2026, gastos: GASTOS, ingresos: INGRESOS }], HOY).map((a) => a.nombre)
        expect(nombres).toEqual(["Luz", "<b>Seguro</b>", "Nómina"])
    })

    it("cruza al año siguiente", () => {
        const enero = { mensualidades: [{ nombre: "Alquiler", diaCobro: "5", meses: { enero: "700,00" } }] }
        const anios = [
            { year: 2026, gastos: null, ingresos: null },
            { year: 2027, gastos: enero, ingresos: null }
        ]
        expect(vpProximos(anios, new Date(2026, 11, 23)).map((a) => a.nombre)).toEqual(["Alquiler"])
    })

    it("el cobro de hoy no está por cobrar, el pago de hoy sí está por pagar", () => {
        const gastos = { mensualidades: [{ nombre: "Alquiler", diaCobro: "25", meses: { diciembre: "700,00" } }] }
        const ingresos = {
            recurrentes: [
                { nombre: "Hoy", diaCobro: "25", meses: { diciembre: "50,00" } },
                { nombre: "Mañana", diaCobro: "26", meses: { diciembre: "60,00" } }
            ]
        }
        const nombres = vpProximos([{ year: 2026, gastos, ingresos }], new Date(2026, 11, 25)).map((a) => a.nombre)
        expect(nombres).toEqual(["Alquiler", "Mañana"])
    })
})

describe("initVistaPatrimonioLogic", () => {
    const lado = { total: 0, grupos: [] }

    beforeEach(() => {
        vi.useFakeTimers({ now: HOY })
        window._modulosConfig = {}
        document.body.innerHTML = readFileSync(resolve(process.cwd(), "html/finanzas/vista-patrimonio.html"), "utf-8")
    })

    afterEach(() => {
        vi.useRealTimers()
        vi.unstubAllGlobals()
    })

    const conApi = (patrimonio) =>
        vi.stubGlobal("Api", {
            get: vi.fn(async (url) => {
                if (url === "/api/patrimonio") return patrimonio()
                return url.includes("gastos") ? GASTOS : INGRESOS
            })
        })

    it("pinta las cifras y escapa el texto del usuario", async () => {
        conApi(() => ({ activos: lado, pasivos: lado, neto: 1234, avisos: [] }))
        await initVistaPatrimonioLogic()
        expect(document.querySelectorAll("#vpTarjetas .patrimonioCard")).toHaveLength(5)
        expect(document.querySelectorAll("#vpMeses tr")).toHaveLength(6)
        expect(document.querySelector("#vpProximos b")).toBeNull()
        expect(document.getElementById("vpError").classList.contains("hidden")).toBe(true)
    })

    it("los círculos siguen el periodo elegido", async () => {
        conApi(() => ({ activos: lado, pasivos: lado, neto: 0, avisos: [] }))
        await initVistaPatrimonioLogic()
        const total = () => document.querySelector("#vpDonutGastos .vpDonutValor").textContent
        const filas = () => document.querySelectorAll("#vpDonutGastos .vpLeyenda li")
        expect(total()).toBe(formatEuro(250))

        const periodo = document.getElementById("vpPeriodo")
        periodo.value = "junio"
        periodo.dispatchEvent(new Event("change"))
        expect(total()).toBe(formatEuro(200))
        expect(filas()).toHaveLength(3)

        periodo.value = "enero"
        periodo.dispatchEvent(new Event("change"))
        expect(document.querySelector("#vpDonutGastos .vpLeyenda").textContent).toContain("Sin gastos")
    })

    it("la leyenda dice cuántos apuntes junta cada porción en el periodo", async () => {
        conApi(() => ({ activos: lado, pasivos: lado, neto: 0, avisos: [] }))
        await initVistaPatrimonioLogic()
        const veces = (id, etiqueta) =>
            document.querySelector(`#${id} [data-etiqueta="${etiqueta}"] .vpLeyendaVeces`).textContent
        expect(veces("vpDonutGastos", "Mensualidades")).toBe("×3")
        expect(veces("vpDonutGastos", "Comida")).toBe("×1")
        expect(veces("vpDonutIngresos", "Recurrentes")).toBe("×2")

        const periodo = document.getElementById("vpPeriodo")
        periodo.value = "junio"
        periodo.dispatchEvent(new Event("change"))
        expect(veces("vpDonutGastos", "Mensualidades")).toBe("×2")
        expect(veces("vpDonutIngresos", "Recurrentes")).toBe("×1")
    })

    it("las tarjetas siguen el periodo y la tabla lo elige", async () => {
        conApi(() => ({ activos: lado, pasivos: lado, neto: 0, avisos: [] }))
        await initVistaPatrimonioLogic()
        const tarjetas = () => document.getElementById("vpTarjetas").textContent
        expect(tarjetas()).toContain(`Media al mes: ${formatEuro(250 / 6)}`)

        const junio = () => document.querySelector('[data-vp-mes="junio"]')
        junio().click()
        expect(document.getElementById("vpPeriodo").value).toBe("junio")
        expect(tarjetas()).toContain("Gastos de junio")
        expect(tarjetas()).toContain(`▲ ${formatEuro(150)} frente a mayo`)
        expect(document.querySelector("#vpTarjetas .vpPeor").textContent).toContain("Gastos")
        expect(junio().getAttribute("aria-pressed")).toBe("true")

        junio().click()
        expect(document.getElementById("vpPeriodo").value).toBe("anio")
    })

    describe("años anteriores", () => {
        const GASTOS_2025 = {
            months: { diciembre: { rows: [{ fecha: "02-12-2025", nombre: "Regalo", tipo: "Ocio", cantidad: "75,00" }] } }
        }
        const elegirAnio = (valor) => {
            const select = document.getElementById("vpAnio")
            select.value = valor
            select.dispatchEvent(new Event("change"))
        }
        const titulo = () => document.getElementById("vpMesesTitulo").textContent

        beforeEach(async () => {
            vi.stubGlobal("Api", {
                get: vi.fn(async (url) => {
                    if (url === "/api/patrimonio") return { activos: lado, pasivos: lado, neto: 0, avisos: [] }
                    if (url === "/api/gastos") return { years: ["2024", "2025", "2026", "2027"] }
                    if (url === "/api/ingresos") return { years: ["2026"] }
                    if (url === "/api/gastos/2025") return GASTOS_2025
                    if (url === "/api/ingresos/2025") throw Object.assign(new Error("no existe"), { status: 404 })
                    if (url.endsWith("/2024")) throw new Error("sin conexión")
                    return url.includes("gastos") ? GASTOS : INGRESOS
                })
            })
            await initVistaPatrimonioLogic()
        })

        it("ofrece el actual y los anteriores, sin los futuros", () => {
            const opciones = [...document.getElementById("vpAnio").options].map((o) => o.value)
            expect(opciones).toEqual(["2026", "2025", "2024"])
            expect(document.getElementById("vpAnio").value).toBe("2026")
        })

        it("un año pasado sale entero y se puede volver al actual", async () => {
            elegirAnio("2025")
            await vi.waitFor(() => expect(titulo()).toContain("2025"))
            expect(document.querySelectorAll("#vpMeses tr")).toHaveLength(12)
            expect(document.getElementById("vpTarjetas").textContent).toContain("Gastos de 2025")
            expect(document.querySelector("#vpDonutGastos .vpDonutValor").textContent).toBe(formatEuro(75))
            expect(document.getElementById("vpPeriodo").options[0].textContent).toBe("Todo 2025")
            elegirAnio("2026")
            await vi.waitFor(() => expect(titulo()).toContain("2026"))
            expect(document.querySelectorAll("#vpMeses tr")).toHaveLength(6)
        })

        it("conserva el mes elegido solo si el otro año lo tiene", async () => {
            elegirAnio("2025")
            await vi.waitFor(() => expect(titulo()).toContain("2025"))
            document.getElementById("vpPeriodo").value = "diciembre"
            elegirAnio("2026")
            await vi.waitFor(() => expect(titulo()).toContain("2026"))
            expect(document.getElementById("vpPeriodo").value).toBe(VP_ANIO)
        })

        it("si el año no carga, avisa y se queda en el que estaba", async () => {
            elegirAnio("2024")
            await vi.waitFor(() => expect(document.getElementById("vpError").textContent).toContain("sin conexión"))
            expect(document.getElementById("vpAnio").value).toBe("2026")
            expect(titulo()).toContain("2026")
        })

        it("si se cambia de idea mientras carga, manda la última elección", async () => {
            elegirAnio("2025")
            elegirAnio("2026")
            await vi.advanceTimersByTimeAsync(10)
            expect(titulo()).toContain("2026")
        })
    })

    it("si falla el neto sigue enseñando ingresos y gastos", async () => {
        conApi(() => Promise.reject(new Error("fallo")))
        await initVistaPatrimonioLogic()
        expect(document.getElementById("vpError").textContent).toContain("fallo")
        expect(document.querySelectorAll("#vpTarjetas .patrimonioCard")).toHaveLength(4)
    })

    it("no ofrece accesos de un módulo apagado", async () => {
        window._modulosConfig = { misFinanzas: false }
        conApi(() => ({ activos: lado, pasivos: lado, neto: 0, avisos: [] }))
        await initVistaPatrimonioLogic()
        expect(document.querySelector('[data-vp-popup="cuentas"]').classList.contains("hidden")).toBe(true)
        expect(document.querySelector('[data-vp-popup="gastos"]').classList.contains("hidden")).toBe(false)
    })

    describe("contar la inversión como gasto", () => {
        const conInversion = async (categoriasInversion) => {
            vi.stubGlobal("Api", {
                get: vi.fn(async (url) => {
                    if (url === "/api/patrimonio") return { activos: lado, pasivos: lado, neto: 0, avisos: [] }
                    if (url === "/api/settings") return { ahorroConfig: { categoriasInversion } }
                    return url.includes("gastos") ? GASTOS : INGRESOS
                })
            })
            await initVistaPatrimonioLogic()
        }
        const interruptor = () => document.getElementById("vpInversionEsGasto")
        const totalGastos = () => document.querySelector("#vpDonutGastos .vpDonutValor").textContent
        const color = () =>
            document.querySelector('#vpDonutGastos [data-etiqueta="Mensualidades"] .vpPunto').getAttribute("style")

        afterEach(() => setChartPref(VP_INVERSION_PREF, null))

        it("al desactivarlo la aparta, sube el balance y se recuerda", async () => {
            await conInversion(["comida"])
            expect(interruptor().checked).toBe(true)
            expect(totalGastos()).toBe(formatEuro(250))
            const antes = color()

            interruptor().click()
            expect(totalGastos()).toBe(formatEuro(150))
            expect(color()).toBe(antes)
            expect(document.getElementById("vpTarjetas").textContent).toContain("Invertido en 2026")
            expect(vpDatosDePrueba().meses[5]).toMatchObject({ gastos: 100, inversion: 100, balance: 900 })

            document.body.innerHTML = readFileSync(
                resolve(process.cwd(), "html/finanzas/vista-patrimonio.html"),
                "utf-8"
            )
            await conInversion(["comida"])
            expect(interruptor().checked).toBe(false)
            expect(totalGastos()).toBe(formatEuro(150))
        })

        it("aparta también una mensualidad de una categoría de inversión", () => {
            const gastos = { mensualidades: [{ categoria: "Fondo", meses: { enero: "50,00" } }], months: {} }
            const esInversion = AhorroCalculos.detectorDeInversion(["fondo"])
            const mesesTodo = vpResumenMeses(gastos, null, 0)
            const { meses } = vpAplicarInversion({ gastosTodo: gastos, ingresos: null, mesesTodo, esInversion }, false)
            expect(meses[0]).toMatchObject({ gastos: 0, inversion: 50, balance: 0 })
        })

        it("sin categorías marcadas no se puede tocar", async () => {
            await conInversion([])
            expect(interruptor().disabled).toBe(true)
            expect(interruptor().checked).toBe(true)
        })
    })

    describe("popups", () => {
        const TRANSFERENCIAS = [
            { fecha: "10-06-2026", origen_nombre: "Banco", destino_nombre: "Ahorro", cantidad: "30,00", comision: "" },
            { fecha: "10-06-2025", origen_nombre: "Banco", destino_nombre: "Ahorro", cantidad: "99,00", comision: "" }
        ]
        const CUENTAS = [{ nombre: "Banco", saldo: "12,00", entradas: "20,00", salidas: "8,00" }]
        const activos = {
            total: 12,
            grupos: [{ grupo: "cuentas", total: 12, partidas: [{ nombre: "Banco", importe: 12 }] }]
        }

        beforeEach(async () => {
            vi.stubGlobal("Api", {
                get: vi.fn(async (url) => {
                    if (url === "/api/patrimonio") return { activos, pasivos: lado, neto: 12, avisos: [] }
                    if (url === "/api/transferencias") return { transferencias: TRANSFERENCIAS }
                    if (url === "/api/cuentas") return { cuentas: CUENTAS }
                    return url.includes("gastos") ? GASTOS : INGRESOS
                })
            })
            await initVistaPatrimonioLogic()
        })

        afterEach(() => vpCerrarPopup())

        const popup = () => document.querySelector(".vpPopup")
        const filas = () => popup().querySelectorAll("tbody tr")
        const abrir = async (pagina) => {
            document.querySelector(`[data-vp-popup="${pagina}"]`).click()
            await vi.waitFor(() => expect(popup().textContent).not.toContain("Cargando"))
        }

        it.each([
            ["ingresos", 2, 2000],
            ["gastos", 5, 250],
            ["movimientosCuentas", 1, 30],
            ["mensualidades", 3, 115],
            ["ingresosRecurrentes", 1, 2000],
            ["cuentas", 1, 12],
            ["ahorro", 6, 1750]
        ])("%s enseña sus filas y su total", async (pagina, numero, total) => {
            await abrir(pagina)
            expect(filas()).toHaveLength(numero)
            expect(popup().querySelector(".gtPopupTotal").textContent).toContain(formatEuro(total))
        })

        const pulsarLeyenda = async (id, etiqueta) => {
            document.querySelector(`#${id} [data-etiqueta="${etiqueta}"] button`).click()
            await vi.waitFor(() => expect(popup().textContent).not.toContain("Cargando"))
        }
        const titulo = () => popup().querySelector(".gtPopupTitle").textContent
        const totalPopup = () => popup().querySelector(".gtPopupTotal").textContent

        it.each([
            ["vpDonutGastos", "Comida", "Gastos · Comida", 1, 100],
            ["vpDonutGastos", "Mensualidades", "Gastos · Mensualidades", 3, 115],
            ["vpDonutIngresos", "Recurrentes", "Ingresos · Recurrentes", 2, 2000]
        ])("%s: pulsar %s enseña solo sus apuntes", async (id, etiqueta, esperado, numero, total) => {
            await pulsarLeyenda(id, etiqueta)
            expect(titulo()).toBe(esperado)
            expect(filas()).toHaveLength(numero)
            expect(totalPopup()).toContain(formatEuro(total))
        })

        it("el filtro por concepto se mantiene al cambiar de periodo en el popup", async () => {
            await pulsarLeyenda("vpDonutGastos", "Mensualidades")
            const select = popup().querySelector("select")
            select.value = "mayo"
            select.dispatchEvent(new Event("change"))
            await vi.waitFor(() => expect(filas()).toHaveLength(1))
            expect(totalPopup()).toContain(formatEuro(50))
        })

        it("en Gastos completo, pulsar una categoría enseña solo la suya y se puede volver", async () => {
            await abrir("gastos")
            const todas = filas().length
            const total = totalPopup()
            popup().querySelector('.vpLeyenda [data-etiqueta="Comida"] button').click()
            await vi.waitFor(() => expect(titulo()).toBe("Gastos · Comida"))
            await vi.waitFor(() => expect(filas()).toHaveLength(1))
            expect(totalPopup()).toContain(formatEuro(100))

            // El filtro sigue al cambiar de periodo.
            const select = popup().querySelector("select")
            select.value = "mayo"
            select.dispatchEvent(new Event("change"))
            await vi.waitFor(() => expect(filas()).toHaveLength(0))
            expect(titulo()).toBe("Gastos · Comida")
            select.value = VP_ANIO
            select.dispatchEvent(new Event("change"))
            await vi.waitFor(() => expect(filas()).toHaveLength(1))

            popup().querySelector(".vpVolver").click()
            await vi.waitFor(() => expect(filas()).toHaveLength(todas))
            expect(titulo()).toBe("Gastos")
            expect(totalPopup()).toBe(total)
            expect(popup().querySelector(".vpVolver")).toBeNull()
            expect(document.activeElement.closest("li").dataset.etiqueta).toBe("Comida")
        })

        it("desde «Otras» se entra en una categoría y «Volver» deshace paso a paso", async () => {
            const rows = Array.from({ length: 12 }, (_, i) => ({
                fecha: "02-06-2026",
                nombre: `n${i}`,
                tipo: `T${i}`,
                cantidad: `${100 - i},00`
            }))
            vpDatosDePrueba().gastos = { months: { junio: { rows } } }
            await vpAbrirPopup("gastos", null, { etiqueta: "Otras 12", nombres: rows.map((r) => r.tipo) })
            popup().querySelector('.vpLeyenda [data-etiqueta="T3"] button').click()
            await vi.waitFor(() => expect(filas()).toHaveLength(1))
            expect(titulo()).toBe("Gastos · T3")
            popup().querySelector(".vpVolver").click()
            await vi.waitFor(() => expect(filas()).toHaveLength(12))
            expect(titulo()).toBe("Gastos · Otras 12")
        })

        it("una porción que junta varios conceptos enseña los de todos", async () => {
            await vpAbrirPopup("gastos", null, { etiqueta: "Otras 2", nombres: ["Comida", "Coche"] })
            expect(filas()).toHaveLength(2)
            expect(totalPopup()).toContain(formatEuro(135))
            expect(popup().querySelector('.vpLeyenda [data-etiqueta="Comida"]')).not.toBeNull()
        })

        const conVeinteCompras = () => {
            const rows = Array.from({ length: 20 }, (_, i) => ({
                fecha: "02-06-2026",
                nombre: `N${i}`,
                tipo: "Compras",
                cantidad: `${100 - i},00`
            }))
            vpDatosDePrueba().gastos = { months: { junio: { rows } } }
        }

        it("pulsar «Otras» reparte en el círculo lo que junta, y se puede volver", async () => {
            conVeinteCompras()
            await vpAbrirPopup("gastos", null, { etiqueta: "Compras", nombres: ["Compras"] })
            const etiquetas = () => [...popup().querySelectorAll(".vpLeyenda li")].map((li) => li.dataset.etiqueta)
            const entrar = async (etiqueta) => {
                popup().querySelector(`.vpLeyenda [data-etiqueta="${etiqueta}"] button`).click()
                await vi.waitFor(() => expect(etiquetas()).not.toContain(etiqueta))
            }
            // Las porciones de un solo concepto no se pulsan.
            expect(popup().querySelectorAll(".vpLeyenda button")).toHaveLength(1)

            await entrar("Otras 12")
            // Salen las doce, sin otra «Otras» dentro.
            expect(etiquetas()).toEqual(Array.from({ length: 12 }, (_, i) => `N${i + 8}`))
            expect(popup().querySelectorAll(".vpLeyenda button")).toHaveLength(0)
            expect(filas()).toHaveLength(12)
            expect(totalPopup()).toContain(formatEuro(1038))

            popup().querySelector(".vpVolver").click()
            expect(etiquetas()).toContain("Otras 12")
            expect(filas()).toHaveLength(20)
            expect(popup().querySelector(".vpVolver")).toBeNull()
        })

        it("cada porción dice cuántos apuntes junta, también «Otras»", async () => {
            conVeinteCompras()
            vpDatos.gastos.months.junio.rows.push({
                fecha: "03-06-2026",
                nombre: "N0",
                tipo: "Compras",
                cantidad: "1,00"
            })
            await vpAbrirPopup("gastos", null, { etiqueta: "Compras", nombres: ["Compras"] })
            const veces = (etiqueta) =>
                popup().querySelector(`.vpLeyenda [data-etiqueta="${etiqueta}"] .vpLeyendaVeces`).textContent
            expect(veces("N0")).toBe("×2")
            expect(veces("N1")).toBe("×1")
            expect(veces("Otras 12")).toBe("×12")

            const fila = popup().querySelector('.vpLeyenda [data-etiqueta="N0"]')
            fila.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }))
            expect(popup().querySelector(".vpDonutPct").textContent).toContain("2 apuntes")
        })

        it("las cuentas no llevan número de apuntes", async () => {
            await abrir("cuentas")
            expect(popup().querySelector(".vpLeyendaVeces")).toBeNull()
        })

        it("desde la «Otras» de la página salen todos sus conceptos sin volver a agrupar", async () => {
            const nombres = Array.from({ length: 12 }, (_, i) => `T${i}`)
            const rows = nombres.map((tipo, i) => ({
                fecha: "02-06-2026",
                nombre: "x",
                tipo,
                cantidad: `${100 - i},00`
            }))
            vpDatosDePrueba().gastos = { months: { junio: { rows } } }
            await vpAbrirPopup("gastos", null, { etiqueta: "Otras 12", nombres })
            const etiquetas = [...popup().querySelectorAll(".vpLeyenda li")].map((li) => li.dataset.etiqueta)
            expect(etiquetas).toEqual(nombres)
            expect(popup().querySelector("[data-vp-todas]")).toBeNull()
        })

        it("el círculo y el buscador unen las formas de un concepto y separan los distintos", async () => {
            const nombres = ["The NolGruss", "Nolgruss", "Pan Ke Migas", "Pan ke migas", "Migas", "Migas", "Migas Centro"]
            const rows = nombres.map((nombre) => ({ fecha: "02-06-2026", nombre, tipo: "Cenas", cantidad: "10,00" }))
            vpDatosDePrueba().gastos = { months: { junio: { rows } } }
            await vpAbrirPopup("gastos", null, { etiqueta: "Cenas", nombres: ["Cenas"] })
            const etiquetas = [...popup().querySelectorAll(".vpLeyenda li")].map((li) => li.dataset.etiqueta)
            expect(etiquetas.sort()).toEqual(["Migas", "Nolgruss", "Pan Ke Migas"])

            const buscador = popup().querySelector(".gtPopupSearch")
            buscador.value = "migas"
            buscador.dispatchEvent(new Event("input"))
            const visibles = [...filas()].filter((f) => !f.classList.contains("hidden")).map((f) => f.cells[2].textContent)
            expect(visibles.sort()).toEqual(["Migas", "Migas", "Migas Centro"])
        })

        it("«Mostrar todas» da una porción a cada concepto y se recuerda", async () => {
            conVeinteCompras()
            const abrirCompras = () => vpAbrirPopup("gastos", null, { etiqueta: "Compras", nombres: ["Compras"] })
            const porciones = () => popup().querySelectorAll(".vpLeyenda li").length
            await abrirCompras()
            expect(porciones()).toBe(9)

            popup().querySelector('[data-vp-todas="true"]').click()
            expect(porciones()).toBe(20)
            expect(filas()).toHaveLength(20)
            await abrirCompras()
            expect(porciones()).toBe(20)

            popup().querySelector('[data-vp-todas="false"]').click()
            expect(porciones()).toBe(9)
            setChartPref(VP_TODAS_PREF, null)
        })

        it("sin porción «Otras» no se ofrece elegir", async () => {
            await abrir("gastos")
            expect(popup().querySelector("[data-vp-todas]")).toBeNull()
        })

        it("pulsar la porción del círculo abre el popup y pulsar fuera no", async () => {
            let opciones
            vi.stubGlobal(
                "Chart",
                class {
                    constructor(_canvas, config) {
                        if (config.data.labels?.includes("Comida")) opciones = { ...config.options, ...config.data }
                    }
                    destroy() {}
                }
            )
            vpPintarPeriodo()
            opciones.onClick({}, [])
            expect(popup()).toBeNull()
            opciones.onClick({}, [{ index: opciones.labels.indexOf("Comida") }])
            await vi.waitFor(() => expect(filas()).toHaveLength(1))
            expect(titulo()).toBe("Gastos · Comida")
        })

        it("Calendario y Desglose enseñan la propia ventana", async () => {
            const leer = (url) => readFileSync(resolve(process.cwd(), url.split("?")[0]), "utf-8")
            vi.stubGlobal("CachePaginas", { obtener: async (url) => leer(url) })
            vi.stubGlobal("aplicarI18n", () => {})
            Element.prototype.scrollIntoView = () => {} // jsdom no lo implementa
            await abrir("calendario")
            await vi.waitFor(() => expect(popup().querySelectorAll(".calFinMonth")).toHaveLength(12))
            vpCerrarPopup()
            await abrir("patrimonio")
            await vi.waitFor(() => expect(popup().querySelectorAll(".patrimonioPartida")).toHaveLength(1))
        })

        it("hereda el periodo, escapa el texto, busca y se cierra con Escape", async () => {
            const periodo = document.getElementById("vpPeriodo")
            periodo.value = "junio"
            await abrir("gastos")
            expect(popup().querySelector("select").value).toBe("junio")
            expect(filas()).toHaveLength(4)
            expect(popup().querySelector("td b")).toBeNull()

            const buscador = popup().querySelector(".gtPopupSearch")
            buscador.value = "súper"
            buscador.dispatchEvent(new Event("input"))
            expect(popup().querySelectorAll("tbody tr:not(.hidden)")).toHaveLength(1)

            // El pie suma solo lo que se ve, también con la tabla reordenada.
            const pie = () => popup().querySelector("tfoot").textContent
            expect(pie()).toBe(`Total${formatEuro(100)}`)
            popup().querySelector('th[data-sortkey="5"]').click()
            buscador.value = "seguro"
            buscador.dispatchEvent(new Event("input"))
            expect(pie()).toBe(`Total${formatEuro(35)}`)
            buscador.value = ""
            buscador.dispatchEvent(new Event("input"))
            expect(pie()).toBe(`Total${formatEuro(200)}`)

            document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }))
            expect(popup()).toBeNull()
        })
    })
})
