// Qué conceptos escritos a mano son el mismo y cuáles no.
//
// El concepto es texto libre. No hay listas de comercios, ciudades ni palabras: decide
// la forma de escribirlo y lo que hay en los demás apuntes. Dos conceptos se unen si
//
//   - solo cambian mayúsculas, tildes, espacios, plural, plazo («1/3») o una errata;
//   - uno es el otro con algo detrás, y es lo único que se le añade («X» y «X Centro»).
//     Si la base tiene varias continuaciones («X», «X A», «X B») es una familia, y lo
//     que va detrás es justo lo que distingue a cada uno: quedan separados;
//   - uno es el otro con una sola palabra corta delante («The X»), también la única.
//
// Compartir palabras en cualquier otra posición no une.
;(function () {
    "use strict"

    // Hasta aquí una palabra delante del nombre se toma por artículo y no por parte de él.
    const MAX_LETRAS_ARTICULO = 3
    // Un nombre más corto que esto no basta para reconocerlo dentro de otro.
    const MIN_LETRAS_BASE = 3

    function normalizar(texto) {
        return String(texto ?? "")
            .toLowerCase()
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .trim()
    }

    const palabrasDe = (texto) => normalizar(texto).match(/[\p{L}\p{N}]+/gu) || []

    /** Las palabras sin la corta de delante, o null si no empieza por una. */
    function sinArticulo(palabras) {
        const [primera, ...resto] = palabras
        if (!resto.length || primera.length > MAX_LETRAS_ARTICULO || /\d/.test(primera)) return null
        return resto.join("").length > primera.length ? resto : null
    }

    /** Las palabras que identifican un concepto, sin plazo («1/3») ni plural. */
    function palabrasClave(concepto) {
        const sinPlazo = palabrasDe(normalizar(concepto).replace(/(^|\s)\d+\s*\/\s*\d+(?=\s|$)/g, " "))
        return (sinPlazo.length ? sinPlazo : palabrasDe(concepto)).map((p) =>
            p.length >= 5 ? p.replace(/s+$/, "") : p
        )
    }

    /**
     * Si dos palabras largas difieren en una sola letra (de más, de menos, cambiada o
     * bailada). La primera y la última han de coincidir: «Antonio» y «Antonia» son dos
     * personas. Las cortas y las que llevan cifras quedan fuera: «BTC» y «ETC», «R6» y «R7».
     */
    function esErrata(a, b) {
        if (a.length > b.length) [a, b] = [b, a]
        if (a.length < 5 || b.length < 6 || b.length - a.length > 1 || /\d/.test(a + b)) return false
        if (a[0] !== b[0] || a[a.length - 1] !== b[b.length - 1]) return false
        let i = 0
        while (i < a.length && a[i] === b[i]) i++
        if (a.length < b.length) return a.slice(i) === b.slice(i + 1)
        if (a.slice(i + 1) === b.slice(i + 1)) return true
        return a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2)
    }

    /** Mismas palabras, con una errata como mucho en cada una. */
    function difierenEnErratas(a, b) {
        return a.length === b.length && a.every((palabra, i) => palabra === b[i] || esErrata(palabra, b[i]))
    }

    /** Une las formas que solo difieren en la escritura: [{ clave, palabras, formas }]. */
    function unirEscrituras(formas) {
        const conceptos = []
        const porClave = new Map()
        formas.forEach((forma) => {
            const palabras = palabrasClave(forma)
            // Pegadas, para que dé igual dónde se pongan los espacios.
            const clave = palabras.join("")
            // Se compara con quien fundó cada grupo, no en cadena: A≈B y B≈C no une A con C.
            let concepto = porClave.get(clave) || conceptos.find((c) => difierenEnErratas(c.palabras, palabras))
            if (!concepto) {
                concepto = { clave, palabras, formas: [] }
                conceptos.push(concepto)
            }
            porClave.set(clave, concepto)
            concepto.formas.push(forma)
        })
        return conceptos
    }

    /**
     * De qué otro concepto es variante cada uno: el más largo que quede al quitarle
     * palabras de detrás o la corta de delante, si nadie más lo amplía por ese lado.
     */
    function variantes(conceptos) {
        const porClave = new Map(conceptos.map((c) => [c.clave, c]))
        const base = (palabras) => {
            const clave = palabras.join("")
            return clave.length >= MIN_LETRAS_BASE ? porClave.get(clave) : undefined
        }
        const detras = new Map()
        const delante = new Map()
        const anotar = (mapa, concepto, palabra) => {
            if (concepto) mapa.set(concepto, (mapa.get(concepto) || new Set()).add(palabra))
        }
        conceptos.forEach(({ palabras }) => {
            for (let n = 1; n < palabras.length; n++) {
                anotar(detras, base(palabras.slice(0, n)), palabras[n])
                anotar(delante, base(palabras.slice(n)), palabras[n - 1])
            }
        })
        const esUnica = (mapa, concepto) => mapa.get(concepto)?.size === 1

        const padres = new Map()
        conceptos.forEach((concepto) => {
            const { palabras } = concepto
            for (let n = palabras.length - 1; n > 0; n--) {
                const previo = base(palabras.slice(0, n))
                if (!previo) continue
                if (esUnica(detras, previo)) padres.set(concepto, previo)
                break
            }
            const resto = !padres.has(concepto) && sinArticulo(palabras)
            const nombre = resto && base(resto)
            if (nombre && esUnica(delante, nombre)) padres.set(concepto, nombre)
        })
        return padres
    }

    /**
     * Junta las formas de escribir un mismo concepto.
     *
     * @param {string[]} conceptos Todos los apuntes, con repetidos: de ellos sale qué
     *     distingue a cada uno, y la forma más usada da nombre al grupo (a igualdad, la
     *     más corta).
     * @returns {(concepto: string) => string} Nombre del grupo de cada concepto.
     */
    function agrupar(conceptos) {
        const veces = new Map()
        conceptos.forEach((c) => {
            const forma = String(c ?? "").trim()
            veces.set(forma, (veces.get(forma) || 0) + 1)
        })
        const formas = [...veces.keys()].sort(
            (a, b) => veces.get(b) - veces.get(a) || a.length - b.length || (a < b ? -1 : 1)
        )
        const unidos = unirEscrituras(formas)
        const padres = variantes(unidos)
        const raizDe = new Map()
        unidos.forEach((concepto) => {
            let raiz = concepto
            // Cada padre tiene menos palabras o letras que su variante: no hay ciclos.
            while (padres.has(raiz)) raiz = padres.get(raiz)
            concepto.formas.forEach((forma) => raizDe.set(forma, raiz))
        })
        const nombres = new Map()
        formas.forEach((forma) => {
            const raiz = raizDe.get(forma)
            if (!nombres.has(raiz)) nombres.set(raiz, forma)
        })
        return (concepto) => {
            const forma = String(concepto ?? "").trim()
            return nombres.get(raizDe.get(forma)) ?? forma
        }
    }

    /**
     * Qué filas responden a una búsqueda.
     *
     * En el concepto gana lo que mejor encaja: si alguno empieza por lo escrito salen
     * solo esos (con las demás formas de su grupo), y «migas» no trae «Pan Ke Migas».
     * Si ninguno empieza así, vale cualquier palabra («btc» → «Bitvavo BTC»), luego un
     * trozo de palabra y por último una errata. Lo que coincide por otra columna
     * (categoría, cuenta, fecha, importe) sale siempre.
     *
     * @param {{concepto: string, resto: string}[]} filas `resto`: las demás columnas.
     * @param {string} texto Lo escrito en el buscador.
     * @param {(concepto: string) => string} [grupoDe] Lo que devuelve `agrupar`.
     * @returns {boolean[]} Una por fila.
     */
    function buscar(filas, texto, grupoDe = agrupar(filas.map((f) => f.concepto))) {
        const literal = normalizar(texto)
        if (!literal) return filas.map(() => true)
        const buscadas = palabrasDe(texto)
        const datos = filas.map(({ concepto, resto }) => {
            const palabras = palabrasDe(concepto)
            return {
                concepto,
                palabras,
                delResto: palabrasDe(resto),
                conceptoLiteral: normalizar(concepto),
                restoLiteral: normalizar(resto)
            }
        })
        const literales = () =>
            datos.map((d) => d.conceptoLiteral.includes(literal) || d.restoLiteral.includes(literal))
        if (!buscadas.length) return literales()

        // Fechas e importes se buscan tal cual: «11,25» no son las palabras «11» y «25».
        const terminos = literal.split(/\s+/).map((termino) => ({
            termino,
            palabras: /\d/.test(termino) ? [] : palabrasDe(termino)
        }))
        const encaja = (textoLiteral, palabras) =>
            terminos.every(({ termino, palabras: suyas }) =>
                suyas.length
                    ? suyas.every((b) => palabras.some((p) => p.startsWith(b)))
                    : textoLiteral.includes(termino)
            )
        const porResto = datos.map((d) => encaja(d.restoLiteral, d.delResto))

        const inicio = buscadas.join("")
        const empieza = (d) =>
            [d.palabras, sinArticulo(d.palabras)].some((palabras) => palabras?.join("").startsWith(inicio))
        const grupos = new Set(datos.filter(empieza).map((d) => grupoDe(d.concepto)))
        if (grupos.size) return datos.map((d, i) => porResto[i] || grupos.has(grupoDe(d.concepto)))

        const porPalabra = datos.map((d) =>
            encaja(`${d.conceptoLiteral} | ${d.restoLiteral}`, [...d.palabras, ...d.delResto])
        )
        if (porPalabra.includes(true)) return porPalabra
        const porTrozo = literales()
        if (porTrozo.includes(true)) return porTrozo
        return datos.map((d) => {
            const palabras = [...d.palabras, ...d.delResto]
            return buscadas.every((b) => palabras.some((p) => p.startsWith(b) || esErrata(b, p)))
        })
    }

    window.Conceptos = { agrupar, buscar }
})()
