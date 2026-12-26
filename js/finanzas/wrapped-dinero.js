// Wrapped de ingresos y gastos. Los importes siguen el criterio de Vista patrimonio
// (vpResumenMeses), también su interruptor «Contar la inversión como gasto»: las
// cifras tienen que ser las mismas en las dos. El popup está en core/wrapped.js.

let wrDinero = null

async function wrCargarDinero() {
    const [gastos, ingresos, ajustes] = await Promise.all([
        Api.get("/api/gastos/todos"),
        Api.get("/api/ingresos/todos"),
        Api.get("/api/settings")
    ])
    const inversion = ajustes?.ahorroConfig?.categoriasInversion || []
    const cuenta = !inversion.length || getChartPref(VP_INVERSION_PREF, true)
    const esInversion = AhorroCalculos.detectorDeInversion(inversion)
    const anios = [...new Set([...Object.keys(gastos.years), ...Object.keys(ingresos.years)])]
    wrDinero = new Map(
        anios
            .map((anio) => [
                anio,
                wrDatosDinero(gastos.years[anio] || null, ingresos.years[anio] || null, esInversion, cuenta)
            ])
            .filter(([, datos]) => datos.ingresos || datos.gastos || datos.inversion)
    )
    return [...wrDinero.keys()]
}

/** Totales, meses, conceptos y el gasto suelto más grande de un año entero. */
function wrDatosDinero(gastosTodo, ingresos, esInversion, cuenta) {
    const mesesTodo = vpResumenMeses(gastosTodo, ingresos, GASTOS_MONTHS.length - 1)
    const { gastos, meses } = vpAplicarInversion({ gastosTodo, ingresos, mesesTodo, esInversion }, cuenta)
    const suma = (campo) => meses.reduce((total, m) => total + m[campo], 0)
    const mayorGasto = Object.values(gastos?.months || {})
        .flatMap((mes) => mes.rows || [])
        .filter((row) => !mismoTipoGasto(row.tipo, TIPO_GASTO_FRACCIONADO))
        .map((row) => ({
            nombre: String(row.nombre || row.tipo || "").trim() || "Sin nombre",
            importe: parseEuroNumber(row.cantidad || "")
        }))
        .reduce((mayor, g) => (g.importe > (mayor?.importe || 0) ? g : mayor), null)
    return {
        meses,
        mayorGasto,
        inversionAparte: !cuenta,
        ingresos: suma("ingresos"),
        gastos: suma("gastos"),
        inversion: suma("inversion"),
        balance: suma("balance"),
        categorias: vpAcumular(meses, "categorias"),
        fuentes: vpAcumular(meses, "fuentes")
    }
}

async function wrPintarDinero(anio) {
    return wrHtmlDinero(String(anio), wrDinero.get(String(anio)), wrDinero.get(String(anio - 1)))
}

function wrHtmlDinero(anio, datos, anterior) {
    const { meses, mayorGasto, ingresos, gastos, balance } = datos
    // Subir es bueno en ingresos y malo en gastos.
    const frente = (campo, mejor) => {
        const cambio = anterior ? datos[campo] - anterior[campo] : 0
        if (!anterior?.[campo] || Math.abs(cambio) < 0.005) return ""
        return `<span class="wrFrente ${wrClase(cambio * mejor)}">${cambio > 0 ? "▲" : "▼"} ${patrimonioImporte(Math.abs(cambio))} frente a ${anio - 1}</span>`
    }
    // Un mes sin apuntes no es el peor ni el mejor: no hay datos.
    const conDatos = meses.filter((m) => m.ingresos || m.gastos)
    const extremo = (campo, signo) =>
        conDatos.reduce((mejor, m) => (!mejor || (m[campo] - mejor[campo]) * signo > 0 ? m : mejor), null)
    const deMes = (etiqueta, mes, cifras) => (mes ? wrTarjeta(etiqueta, mes.label, cifras(mes)) : "")
    const ranking = (importes, total) =>
        vpOrden(importes)
            .filter((nombre) => importes.get(nombre) > 0)
            .slice(0, WR_FILAS)
            .map((nombre) => ({
                nombre,
                cifrasHtml:
                    (total > 0
                        ? `<span>${escapeHtml(patrimonioFormatoPct((importes.get(nombre) / total) * 100))}</span>`
                        : "") + patrimonioImporte(importes.get(nombre))
            }))

    return `
        <div class="wrRejilla wrResumen">
            ${wrTarjeta(`Ingresos de ${anio}`, "", patrimonioImporte(ingresos) + frente("ingresos", 1))}
            ${wrTarjeta(`Gastos de ${anio}`, "", patrimonioImporte(gastos) + frente("gastos", -1))}
            ${datos.inversionAparte ? wrTarjeta("Invertido", "", patrimonioImporte(datos.inversion)) : ""}
            ${wrTarjeta("Balance", "", wrEuros(balance) + frente("balance", 1))}
            ${wrTarjeta("Tasa de ahorro", "", `<span>${escapeHtml(vpTasaAhorro(ingresos, balance))}</span>`)}
        </div>
        <div class="wrRejilla">
            ${deMes("Mejor mes", extremo("balance", 1), (m) => wrEuros(m.balance))}
            ${deMes("Peor mes", extremo("balance", -1), (m) => wrEuros(m.balance))}
            ${gastos > 0 ? deMes("Mes con más gasto", extremo("gastos", 1), (m) => patrimonioImporte(m.gastos)) : ""}
            ${mayorGasto ? wrTarjeta("Mayor gasto suelto", mayorGasto.nombre, patrimonioImporte(mayorGasto.importe)) : ""}
        </div>
        <div class="wrColumnas">
            ${wrLista("En qué se fue el dinero", ranking(datos.categorias, gastos), "Sin gastos este año.")}
            ${wrLista("De dónde vino", ranking(datos.fuentes, ingresos), "Sin ingresos este año.")}
        </div>
        ${wrMeses(
            "Balance de cada mes",
            meses.map((m) => (m.ingresos || m.gastos ? m.balance : null))
        )}
        <p class="patrimonioNota">
            Incluye mensualidades e ingresos recurrentes, sin pagos fraccionados, como Vista patrimonio.
        </p>`
}
