// Wrapped de inversiones: qué dio cada activo dentro del año. Las cifras llegan
// hechas del servidor (stores/wrapped_inversiones.py); el popup está en core/wrapped.js.

async function wrCargarInversiones() {
    return (await Api.get("/api/portfolio/wrapped")).anios
}

async function wrPintarInversiones(anio) {
    return wrHtmlInversiones(await Api.get(`/api/portfolio/wrapped/${anio}`))
}

function wrDiaTexto(iso) {
    const [anio, mes, dia] = iso.split("-").map(Number)
    return new Date(anio, mes - 1, dia).toLocaleDateString(uiLocale(), { day: "numeric", month: "long" })
}

function wrHtmlInversiones({ anio, desde, hasta, total, activos, meses, mejorDia, peorDia }) {
    const cifras = (a) => wrPorcentaje(a.rendimientoPct) + wrEuros(a.rendimiento)
    // Llegan ordenados por %; por euros el orden puede ser otro.
    const porEuros = [...activos].sort((a, b) => b.rendimiento - a.rendimiento)
    const deActivo = (etiqueta, activo, vale) => (vale ? wrTarjeta(etiqueta, activo.nombre, cifras(activo)) : "")
    const deDia = (etiqueta, dia) =>
        dia
            ? wrTarjeta(
                  etiqueta,
                  wrDiaTexto(dia.dia),
                  (dia.pct === null ? "" : wrPorcentaje(dia.pct)) + wrEuros(dia.eur)
              )
            : ""
    const mejorPct = activos[0]
    const peorPct = activos.at(-1)
    const masGano = porEuros[0]
    const masPerdio = porEuros.at(-1)
    const { mejores, peores } = raExtremosActivos(activos, WR_FILAS)
    const filas = (lista) => lista.map((a) => ({ nombre: a.nombre, cifrasHtml: cifras(a) }))
    const porMes = GASTOS_MONTHS.map((_mes, i) => meses.find((m) => m.mes === i + 1)?.eur ?? null)
    const cerrado = hasta === `${anio}-12-31`

    return `
        <div class="wrRejilla wrResumen">
            ${wrTarjeta(`Resultado de ${anio}`, "", cifras(total))}
            ${wrTarjeta("Comprado en el año", "", patrimonioImporte(total.comprado))}
            ${wrTarjeta("Realizado con ventas", "", wrEuros(total.realizado))}
            ${wrTarjeta(cerrado ? "Valor al cierre" : `Valor el ${wrDiaTexto(hasta)}`, "", patrimonioImporte(total.valorFinal))}
        </div>
        <div class="wrRejilla wrTres">
            ${deActivo("Mejor rendimiento", mejorPct, mejorPct.rendimientoPct > 0)}
            ${deActivo("La que más ganó", masGano, masGano.rendimiento > 0)}
            ${deDia("Mejor día", mejorDia)}
            ${deActivo("Peor rendimiento", peorPct, peorPct.rendimientoPct < 0)}
            ${deActivo("La que más perdió", masPerdio, masPerdio.rendimiento < 0)}
            ${deDia("Peor día", peorDia)}
        </div>
        <div class="wrColumnas">
            ${wrLista("Mejores inversiones", filas(mejores), "Sin inversiones este año.")}
            ${wrLista("Peores inversiones", filas(peores), "No hay más inversiones que comparar.")}
        </div>
        ${wrMeses("Resultado de cada mes", porMes)}
        <p class="patrimonioNota">
            Cuenta solo lo que ganó o perdió cada inversión dentro del año, no desde que la compraste. El % es sobre lo
            que valía al empezar más lo comprado en el año. Sin dividendos.
            ${desde ? `El histórico empieza el ${wrDiaTexto(desde)}: lo que ya tenías se mide desde el primer dato.` : ""}
        </p>`
}
