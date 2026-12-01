"""Importancia estimada de una noticia a partir de su titular.

El servicio de noticias de TradingView trae un campo `urgency`, pero en la
práctica llega igual (2) en todas las noticias de empresa, así que no sirve
para separar lo importante de lo accesorio. Esta estimación lo hace con reglas
sobre el titular, en español y en inglés, que valen para cualquier activo: no
hay listas por empresa, bolsa ni divisa.

Niveles (los que pinta la página):

* 3, crítica: cambia la tesis de inversión (resultados, previsiones, OPA o
  fusión, quiebra, investigaciones y multas, recorte del dividendo, salida del
  CEO, suspensión de cotización, hackeos).
* 2, media: conviene saberlo (analistas, operaciones de directivos, dividendo,
  recompras, contratos, despidos, aranceles y regulación).
* 1, baja: el resto, y siempre los resúmenes y las noticias generales de
  mercado que mencionan muchos activos a la vez.

Es una estimación: la página la presenta como tal y enseña el motivo.
"""

import re
import unicodedata

NIVEL_BAJO = 1
NIVEL_MEDIO = 2
NIVEL_CRITICO = 3

# Una noticia que menciona tantos activos o más es de mercado en general, no
# de la empresa (p. ej. "Wall Street alcanza máximos...").
SIMBOLOS_NOTICIA_GENERAL = 4

# (nivel, motivo, patrones). Los patrones se buscan como palabras completas en
# el titular sin acentos y en minúsculas. Gana el nivel más alto que encaje.
_REGLAS = (
    (NIVEL_CRITICO, "Resultados", (
        r"resultados", r"cuentas trimestrales", r"beneficio (?:neto|trimestral)", r"ganancias trimestrales",
        r"earnings", r"quarterly (?:results|profit|revenue)", r"(?:beats|misses|tops) (?:estimates|expectations)",
        r"supera (?:las )?(?:estimaciones|previsiones)",
    )),
    (NIVEL_CRITICO, "Previsiones de la empresa", (
        r"guidance", r"profit warning",
        r"(?:eleva|rebaja|recorta|mejora|empeora|mantiene) (?:sus? )?(?:previsiones|pronosticos?|proyecciones)",
        r"(?:raises|cuts|lowers|boosts) (?:its )?(?:forecast|outlook|guidance)",
    )),
    (NIVEL_CRITICO, "OPA, fusión o adquisición", (
        r"opa", r"fusion", r"adquisicion", r"adquirir", r"adquiere", r"absorcion",
        r"merger", r"acquisition", r"acquires?", r"takeover", r"buyout",
    )),
    (NIVEL_CRITICO, "Problemas legales o regulatorios", (
        r"quiebra", r"bancarrota", r"concurso de acreedores", r"bankruptcy", r"chapter 11",
        # "demanda" a secas es también la de compradores ("un bono con una
        # demanda seis veces superior"): solo cuenta la judicial.
        r"investigacion", r"investigation", r"probe", r"sec",
        r"(?:presenta|interpone) (?:una )?(?:contra)?demanda", r"demanda contra", r"demandad[oa]s?",
        r"contrademanda", r"lawsuit", r"sues?",
        r"multa", r"fined?", r"antimonopolio", r"antitrust", r"fraude", r"fraud",
    )),
    (NIVEL_CRITICO, "Recorte del dividendo", (
        r"(?:recorta|suspende|elimina|cancela) (?:el )?dividendo", r"dividend (?:cut|suspension)",
        r"(?:cuts|suspends|scraps) (?:its )?dividend",
    )),
    (NIVEL_CRITICO, "Cambio en la dirección", (
        r"dimite", r"dimision", r"destituye", r"destitucion", r"resigns?", r"steps down", r"ousted",
        r"nuevo (?:consejero delegado|ceo)", r"new ceo",
    )),
    (NIVEL_CRITICO, "Suspensión de cotización", (
        r"suspension de (?:la )?cotizacion", r"suspende (?:su )?cotizacion", r"exclusion de bolsa",
        r"delisting", r"delisted", r"trading halt", r"halted",
    )),
    (NIVEL_CRITICO, "Hackeo o fallo de seguridad", (
        r"hackeo", r"hackeado", r"hack", r"hacked", r"exploit", r"brecha de seguridad", r"data breach",
    )),
    # Con verbo de nombrar o suceder: mencionar el cargo ("la directora
    # financiera afirma...") no es un nombramiento.
    (NIVEL_MEDIO, "Nombramientos en la dirección", (
        r"sucesor", r"sucedera", r"nombra", r"designa", r"ficha a", r"appoints", r"names new",
        r"como (?:nuevo |nueva )?(?:cfo|director financiero|directora financiera|consejero delegado)",
    )),
    (NIVEL_MEDIO, "Compra o venta de negocios", (
        r"(?:cierra|completa|culmina) la (?:compra|venta)", r"venta de (?:una|su) participacion",
        r"participacion mayoritaria", r"stake", r"divests?", r"desinversion",
    )),
    (NIVEL_MEDIO, "Movimiento fuerte del precio", (
        r"record", r"maximos? historicos?", r"se desploma", r"desplome", r"se hunde", r"se dispara",
        r"peor (?:caida|perdida|mes|semana)", r"mayor (?:caida|liquidacion|subida)",
        r"all-time high", r"plunges?", r"soars?", r"tumbles?",
    )),
    (NIVEL_MEDIO, "Inversiones y financiación", (
        r"invertira", r"plan de inversion", r"emision de bonos", r"bonos? hibridos?", r"ampliacion de capital",
        r"bond (?:sale|issue)", r"capital increase",
    )),
    (NIVEL_MEDIO, "Analistas", (
        r"precio objetivo", r"recomendacion", r"price target", r"downgrades?", r"upgrades?",
        r"(?:eleva|rebaja|mejora|empeora) (?:la )?(?:valoracion|calificacion)", r"rating",
    )),
    (NIVEL_MEDIO, "Operaciones de directivos", (
        r"vendio acciones", r"compro acciones", r"vende acciones", r"insider", r"sold shares", r"bought shares",
    )),
    (NIVEL_MEDIO, "Dividendo o recompra", (
        r"dividendos?", r"dividends?", r"recompra", r"buyback", r"share repurchase", r"split",
    )),
    (NIVEL_MEDIO, "Contratos y acuerdos", (
        r"acuerdo", r"contrato", r"alianza", r"deal", r"contract", r"partnership", r"agreement",
    )),
    (NIVEL_MEDIO, "Empleo", (
        r"despidos?", r"ere", r"ajuste laboral", r"recorte de (?:empleo|plantilla)", r"layoffs?", r"job cuts",
    )),
    (NIVEL_MEDIO, "Aranceles y regulación", (
        r"aranceles?", r"tariffs?", r"regulador", r"regulator", r"sanciones", r"sanctions",
        r"congreso", r"senado", r"congress", r"senate",
        r"restricciones a la exportacion", r"export (?:curbs|controls|restrictions)",
    )),
)

# Resúmenes, agendas y piezas de opinión: aunque nombren resultados o
# analistas, repasan lo ya publicado o lo que puede pasar.
_RESUMEN = re.compile(
    r"\b(?:resumen (?:semanal|diario|del dia)|weekly (?:recap|summary)|lo que ocurrio|que vigilar|"
    r"a que (?:habra que )?estar atentos|claves (?:de|para)|what to watch|"
    r"comprar o vender|buy or sell|perspectiva de)\b"
)

_COMPILADAS = tuple(
    (nivel, motivo, re.compile(r"\b(?:" + "|".join(patrones) + r")\b")) for nivel, motivo, patrones in _REGLAS
)


def _normalizar(texto: str) -> str:
    """Minúsculas y sin acentos, para que "adquisición" y "adquisicion" encajen igual."""
    descompuesto = unicodedata.normalize("NFKD", str(texto or "").lower())
    return "".join(c for c in descompuesto if not unicodedata.combining(c))


def clasificar(titulo: str, simbolos: int = 1, urgente: bool = False) -> dict:
    """Importancia estimada de un titular.

    Args:
        titulo: Titular de la noticia, en cualquier idioma (las reglas cubren
            español e inglés).
        simbolos: Cuántos activos menciona la noticia.
        urgente: Si el proveedor la marca como de última hora (urgencia 1).

    Returns:
        `{"importancia": 1..3, "motivo": str}`; el motivo explica el nivel.

    Example:
        >>> clasificar("Apple supera las estimaciones en sus resultados")["importancia"]
        3
    """
    if urgente:
        return {"importancia": NIVEL_CRITICO, "motivo": "Última hora"}

    texto = _normalizar(titulo)
    if _RESUMEN.search(texto):
        return {"importancia": NIVEL_BAJO, "motivo": "Resumen o análisis"}
    if simbolos >= SIMBOLOS_NOTICIA_GENERAL:
        return {"importancia": NIVEL_BAJO, "motivo": "Noticia general de mercado"}

    for nivel, motivo, patron in _COMPILADAS:
        if patron.search(texto):
            # Las reglas van de más a menos importante: la primera que encaja es la de nivel más alto.
            return {"importancia": nivel, "motivo": motivo}
    return {"importancia": NIVEL_BAJO, "motivo": "Sin señales de impacto"}
