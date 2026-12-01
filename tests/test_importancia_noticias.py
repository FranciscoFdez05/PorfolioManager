"""Importancia estimada de las noticias (stores.importancia_noticias).

Los casos son titulares reales de TradingView (diciembre de 2026), incluidos
los que una regla ingenua clasificaba mal.
"""

import pytest

from stores import fundamentales_activos, importancia_noticias as imp


@pytest.mark.parametrize(
    ("titulo", "nivel", "motivo"),
    [
        ("OpenAI presenta una demanda contra Apple por el robo de secretos comerciales", 3, "Problemas legales o regulatorios"),
        ("Fiscalía antimonopolio de Chile pide medidas correctivas y multa 80 millones de dólares", 3, "Problemas legales o regulatorios"),
        ("Datos clave: Coca-Cola eleva sus proyecciones; Elkins sucederá a Murphy como CFO", 3, "Previsiones de la empresa"),
        ("Apple supera las estimaciones en sus resultados trimestrales", 3, "Resultados"),
        ("Nvidia beats estimates as data center revenue soars", 3, "Resultados"),
        ("Santander lanza una OPA sobre Sabadell", 3, "OPA, fusión o adquisición"),
        ("Iberdrola recorta el dividendo a cuenta", 3, "Recorte del dividendo"),
        ("El consejero delegado de Tesla dimite", 3, "Cambio en la dirección"),
        ("Exchange hackeado: roban 200 millones en ether", 3, "Hackeo o fallo de seguridad"),
        ("El COO de Apple vendió acciones por más de $38 millones", 2, "Operaciones de directivos"),
        ("GLJ Research mantiene a Tesla en «vender» y su precio objetivo en $24.86", 2, "Analistas"),
        ("Banco Santander plantea a los sindicatos 2.308 despidos en el ERE", 2, "Empleo"),
        ("Coca-Cola designa a David V. Elkins como sucesor de John Murphy en el cargo de CFO", 2, "Nombramientos en la dirección"),
        ("Salidas de ETFs de Bitcoin alcanzan récord de $6.2B en noviembre", 2, "Movimiento fuerte del precio"),
        ("Iberdrola cierra la compra de la comercializadora Contigo Energía", 2, "Compra o venta de negocios"),
        ("Iberdrola invertirá 14.500 millones en redes en el Reino Unido", 2, "Inversiones y financiación"),
        ("El CEO de Nvidia comparece ante un panel del Congreso", 2, "Aranceles y regulación"),
        ("Las ventas de Tesla en Portugal se duplicaron con creces en noviembre", 1, "Sin señales de impacto"),
    ],
)
def testClasificaTitularesReales(titulo, nivel, motivo):
    assert imp.clasificar(titulo) == {"importancia": nivel, "motivo": motivo}


def testDemandaDeCompradoresNoEsUnPleito():
    resultado = imp.clasificar("Iberdrola coloca 1.000 millones en un bono híbrido con una demanda seis veces superior")
    assert resultado["motivo"] != "Problemas legales o regulatorios"


def testMencionarElCargoNoEsUnNombramiento():
    resultado = imp.clasificar(
        "La directora financiera de Nvidia afirma que las restricciones a la exportación no afectan a sus planes"
    )
    assert resultado == {"importancia": 2, "motivo": "Aranceles y regulación"}


def testLosResumenesSonDeImportanciaBajaAunqueNombrenResultados():
    resultado = imp.clasificar("Resumen semanal: La ganancia aumenta un 20% y RBC eleva su precio objetivo")
    assert resultado == {"importancia": 1, "motivo": "Resumen o análisis"}


def testUnaNoticiaDeMuchosActivosEsGeneral():
    titulo = "Las acciones de Cerebras se disparan tras el acuerdo con Nvidia"
    assert imp.clasificar(titulo, simbolos=imp.SIMBOLOS_NOTICIA_GENERAL)["motivo"] == "Noticia general de mercado"
    assert imp.clasificar(titulo, simbolos=1)["importancia"] == 2


def testUltimaHoraEsCritica():
    assert imp.clasificar("Cualquier cosa", urgente=True) == {"importancia": 3, "motivo": "Última hora"}


def testPalabrasCompletasYSinAcentos():
    # "sec" no debe encajar dentro de "sector", ni "ere" dentro de "quiere".
    assert imp.clasificar("El sector quiere más ayudas")["importancia"] == 1
    # Sin acento también cuenta.
    assert imp.clasificar("Anuncian la fusion de los dos bancos")["importancia"] == 3


@pytest.mark.parametrize("titulo", ["", None])
def testTitularVacio(titulo):
    assert imp.clasificar(titulo)["importancia"] == 1


def testElStoreAnadeLaImportanciaATitulares():
    titulares = [
        {"id": "a", "titulo": "Apple presenta resultados", "simbolos": 1, "urgente": False},
        {"id": "b", "titulo": "Wall Street sube", "simbolos": 12, "urgente": False},
    ]

    def fetch(ticker, lang, limite):
        return titulares

    fundamentales_activos.vaciarCache()
    datos = fundamentales_activos.fundamentalesDeActivos(["NASDAQ:AAPL"], "es", lambda t: {}, fetch)
    fundamentales_activos.vaciarCache()

    noticias = datos["NASDAQ:AAPL"]["noticias"]
    assert [(n["importancia"], n["motivo"]) for n in noticias] == [(3, "Resultados"), (1, "Noticia general de mercado")]
    # No modifica los dicts que devolvió el proveedor.
    assert "importancia" not in titulares[0]
