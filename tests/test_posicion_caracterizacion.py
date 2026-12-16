"""Caracterización del motor de posición de cartera (golden master).

Fija, con igualdad exacta, lo que devuelve `stores.rendimiento_activo` para
cientos de carteras ficticias generadas con semilla fija. Se generó una vez
sobre el commit `ec6612b`, antes de la refactorización de 2026-12 (ver
`auditoria/PROPUESTA_REFACTORIZACION.md`), y se regeneró el 2026-12-16 con un
cambio deliberado: una fila sin cantidad ya no descuenta su comisión en cripto.
No debe regenerarse para que un cambio pase: si este test falla, el cambio ha
alterado cifras de la cartera.

Solo se regenera ante un cambio de comportamiento **deliberado** y anotado en
el CHANGELOG, con:

    python tests/test_posicion_caracterizacion.py

El generador fuerza lo que más fácil se rompe al reorganizar el módulo: varios
movimientos de fuentes distintas el mismo día (el orden dentro del día lo da la
fuente y su posición), comisiones en cripto que generan un evento aparte,
conversiones repetidas entre la tabla y la ficha, canjes con lotes heredados,
fechas ilegibles, importes ilegibles y divisas sin tipo de cambio.
"""

import json
import random
import sqlite3
import sys
from dataclasses import asdict
from datetime import date
from decimal import Decimal
from pathlib import Path

import pytest

_PYTHON_DIR = Path(__file__).resolve().parent.parent / "python"
if str(_PYTHON_DIR) not in sys.path:
    sys.path.insert(0, str(_PYTHON_DIR))

from stores import canjes_store, eventos_posicion, rendimiento_activo  # noqa: E402

RUTA_GOLDEN = Path(__file__).resolve().parent / "datos" / "posicion_golden.json"
NUMERO_CASOS = 300

_FECHAS = ("01-01-2024", "15-03-2024", "2024-03-15", "15/03/2024", "02-01-2025", "10-06-2025", "31-12-2025")
_FECHAS_RARAS = ("", "31-02-2025", "abc")
_CANTIDADES = ("1", "2", "0,5", "10", "3,25", "0,00000493", "100", "0", "", "abc", "1.000", "7")
_IMPORTES = ("100", "250,50", "0", "", "1.234,56", "99,99", "abc", "10")
_COMISIONES = ("0", "", "1,5", "0,25", "3")
_COMISIONES_CRIPTO = ("0", "", "0,01", "0,5")
_DIVISAS = ("EUR", "USD", "", "GBP")


def tipoFijo(desde: str, hacia: str) -> Decimal | None:
    """Tipo de cambio determinista; None para los pares que no conoce (GBP)."""
    tabla = {("USD", "EUR"): Decimal("0.92"), ("EUR", "USD"): Decimal("1.087")}
    return tabla.get((desde, hacia))


def _fecha(rng: random.Random) -> str:
    return rng.choice(_FECHAS_RARAS) if rng.random() < 0.06 else rng.choice(_FECHAS)


def _filaFicha(rng: random.Random) -> dict:
    tipo = rng.choice(("Compra", "Compra", "Compra", "Venta", "venta", "BTC convertidos", "Convertidos a ETH"))
    return {
        "tipo_operacion": tipo,
        "fecha_operacion": _fecha(rng),
        "participaciones": rng.choice(_CANTIDADES),
        "precio_participacion": rng.choice(_IMPORTES),
        "capital_invertido_bruto": rng.choice(_IMPORTES),
        "comisiones": rng.choice(_COMISIONES),
        "comisiones_fiat": rng.choice(_COMISIONES),
        "comisiones_cripto": rng.choice(_COMISIONES_CRIPTO),
        "currency": rng.choice(_DIVISAS),
        "fx_rate": rng.choice(("", "0,92", "1,1")),
    }


def _filaCanje(rng: random.Random, indice: int) -> dict:
    """Fila de canje como las que genera `_incorporarCanjes`."""
    heredada = rng.random() < 0.6
    return {
        "tipo_operacion": rng.choice(("Compra", "Venta")),
        "fecha_operacion": rng.choice(_FECHAS),
        "participaciones": rng.choice(("1", "2", "5")),
        "precio_participacion": "",
        "capital_invertido_bruto": rng.choice(("100", "0", "40,5")),
        "comisiones": "",
        "comisiones_fiat": "",
        "comisiones_cripto": "",
        "currency": rng.choice(("EUR", "USD")),
        "fx_rate": "",
        "canje": f"canje{indice}",
        "fecha_antiguedad": date(2023, rng.randint(1, 12), 1) if heredada else None,
        "canje_descuento": Decimal(rng.choice(("0", "5", "12,5".replace(",", ".")))),
        "canje_moneda": rng.choice(("EUR", "USD")),
    }


def _operacion(rng: random.Random) -> dict:
    return {
        "orden": rng.choice(("compra", "Compra", "venta", "Venta")),
        "fecha_apertura": _fecha(rng),
        "cantidad": rng.choice(_CANTIDADES),
        "precio_orden": rng.choice(("", "10", "25,5", "0")),
        "precio_currency": rng.choice(_DIVISAS),
        "comisiones_cripto": rng.choice(_COMISIONES_CRIPTO),
        "comisiones_fiat": rng.choice(_COMISIONES),
        "total": rng.choice(_IMPORTES),
        "currency": rng.choice(_DIVISAS),
        "fx_rate": rng.choice(("", "0,92")),
    }


def _venta(rng: random.Random) -> dict:
    return {"fecha": _fecha(rng), "cantidad": rng.choice(_CANTIDADES)}


def _transaccion(rng: random.Random) -> dict:
    return {
        "fecha_operacion": _fecha(rng),
        "total": rng.choice(_CANTIDADES),
        "comision_red": rng.choice(_COMISIONES_CRIPTO),
        "wallet_tipo": rng.choice(("entre_wallet", "enviada", "recibida", "otra", "")),
    }


def _conversion(rng: random.Random, filas: list) -> dict:
    antiguas = [f for f in filas if "convertidos" in f["tipo_operacion"].lower()]
    if antiguas and rng.random() < 0.5:
        # La misma conversión en la tabla y en la ficha: debe contar una vez.
        origen = rng.choice(antiguas)
        return {"fecha": origen["fecha_operacion"], "par": "", "tipo": origen["tipo_operacion"],
                "cantidad": origen["participaciones"]}
    return {
        "fecha": _fecha(rng),
        "par": rng.choice(("", "BTC/ETH", "ETH/BTC")),
        "tipo": rng.choice(("BTC convertidos", "Convertidos a BTC", "ETH convertidos")),
        "cantidad": rng.choice(_CANTIDADES),
    }


def generarCaso(semilla: int) -> dict:
    """Cartera ficticia de un activo, reproducible a partir de la semilla."""
    rng = random.Random(semilla)
    filas = [_filaFicha(rng) for _ in range(rng.randint(0, 7))]
    for indice in range(rng.choice((0, 0, 0, 1, 2))):
        filas.insert(rng.randint(0, len(filas)), _filaCanje(rng, indice))
    return {
        "filas": filas,
        "operaciones": [_operacion(rng) for _ in range(rng.randint(0, 4))],
        "ventas": [_venta(rng) for _ in range(rng.randint(0, 3))],
        "transacciones": [_transaccion(rng) for _ in range(rng.randint(0, 3))],
        "conversiones": [_conversion(rng, filas) for _ in range(rng.randint(0, 3))],
        "esCripto": rng.random() < 0.6,
        "moneda": rng.choice(("EUR", "USD")),
        "conTipo": rng.random() < 0.8,
        "precio": rng.choice(("0", "12,5", "100", "")),
        "hasta": rng.choice((None, date(2024, 12, 31), date(2025, 6, 10))),
    }


# ── Casos de borde con nombre (además de los aleatorios) ─────────────────────

def _compra(fecha, cantidad, coste, **extra) -> dict:
    return {"tipo_operacion": "Compra", "fecha_operacion": fecha, "participaciones": cantidad,
            "capital_invertido_bruto": coste, "precio_participacion": "", "comisiones": "",
            "comisiones_fiat": "", "comisiones_cripto": "", "currency": "EUR", "fx_rate": "", **extra}


def _casoBase(**cambios) -> dict:
    caso = {"filas": [], "operaciones": [], "ventas": [], "transacciones": [], "conversiones": [],
            "esCripto": True, "moneda": "EUR", "conTipo": True, "precio": "100", "hasta": None}
    caso.update(cambios)
    return caso


CASOS_DE_BORDE = {
    "ventaMayorQueLoDisponible": _casoBase(
        filas=[_compra("01-01-2025", "1", "100")], ventas=[{"fecha": "02-01-2025", "cantidad": "5"}]),
    "ventaYRecepcionElMismoDia": _casoBase(
        filas=[_compra("01-01-2025", "1", "100")], ventas=[{"fecha": "02-01-2025", "cantidad": "2"}],
        transacciones=[{"fecha_operacion": "02-01-2025", "total": "1", "comision_red": "0",
                        "wallet_tipo": "recibida"}]),
    "conversionRepetidaEnTablaYFicha": _casoBase(
        filas=[_compra("01-01-2025", "3", "300"),
               {**_compra("05-01-2025", "1", ""), "tipo_operacion": "BTC convertidos"}],
        conversiones=[{"fecha": "05-01-2025", "par": "", "tipo": "BTC convertidos", "cantidad": "1"}]),
    "loteHeredadoAnteriorAComprasExistentes": _casoBase(
        filas=[_compra("01-06-2025", "2", "200"),
               {**_compra("10-06-2025", "4", "80"), "canje": "c1", "fecha_antiguedad": date(2024, 1, 1),
                "canje_descuento": Decimal("0"), "canje_moneda": "EUR"}],
        ventas=[{"fecha": "11-06-2025", "cantidad": "3"}]),
    "comisionDeRedMayorQueLaPosicion": _casoBase(
        filas=[_compra("01-01-2025", "0,5", "50")],
        transacciones=[{"fecha_operacion": "02-01-2025", "total": "1", "comision_red": "2",
                        "wallet_tipo": "entre_wallet"}]),
    "ventaDeOperacionesConComisionEnCripto": _casoBase(
        filas=[_compra("01-01-2025", "4", "400")],
        operaciones=[{"orden": "venta", "fecha_apertura": "03-01-2025", "cantidad": "1", "precio_orden": "",
                      "precio_currency": "", "comisiones_cripto": "0,1", "comisiones_fiat": "",
                      "total": "", "currency": "", "fx_rate": ""}]),
    "fechaIlegibleAlFinal": _casoBase(
        filas=[_compra("01-01-2025", "2", "200"), _compra("31-02-2025", "1", "50")],
        ventas=[{"fecha": "02-01-2025", "cantidad": "1"}], hasta=date(2025, 12, 31)),
}


# ── Serialización ────────────────────────────────────────────────────────────

def _valor(valor):
    """Forma JSON exacta de un valor: `Decimal` y `date` como texto."""
    if isinstance(valor, (Decimal, date)):
        return str(valor)
    if isinstance(valor, dict):
        return {clave: _valor(v) for clave, v in valor.items()}
    if isinstance(valor, (list, tuple)):
        return [_valor(v) for v in valor]
    return valor


# El golden es anterior al `origen` de eventos y lotes: se compara sin él.
CAMPOS_DEL_GOLDEN = 9


def _sinOrigen(lotes: list) -> list:
    return [{clave: valor for clave, valor in lote.items() if clave != "origen"} for lote in lotes]


def eventosDelCaso(caso: dict, tipo) -> list:
    """Eventos ordenados del caso, cada uno como lista plana de nueve valores.

    `(fecha, orden, esVenta, cantidad, coste, fx, antiguedad, heredado,
    esComision)`. Se aplana aquí para que la comparación no dependa de cómo
    los represente el módulo (tupla y marca aparte, o un solo registro).
    """
    eventos = eventos_posicion.construirEventos(
        caso["filas"], caso["operaciones"], caso["esCripto"], caso["ventas"], caso["transacciones"],
        caso["conversiones"], caso["moneda"], tipo,
    )
    return [list(evento)[:CAMPOS_DEL_GOLDEN] for evento in eventos]


def salidaDelCaso(caso: dict) -> dict:
    """Todo lo que el motor devuelve para un caso, en forma JSON exacta."""
    tipo = tipoFijo if caso["conTipo"] else None
    fuentes = (caso["filas"], caso["operaciones"], caso["esCripto"])
    resto = {"transacciones": caso["transacciones"], "conversiones": caso["conversiones"],
             "moneda": caso["moneda"], "tipo": tipo}
    totales = rendimiento_activo.calcular(*fuentes, caso["precio"], caso["ventas"], **resto)
    dias = [date(2024, 3, 15), date(2025, 1, 2), date(2025, 12, 31), None]
    porDias = rendimiento_activo.posicionPorDias(*fuentes, caso["ventas"], dias, **resto)
    return _valor({
        "eventos": eventosDelCaso(caso, tipo),
        "lotesVivos": _sinOrigen(rendimiento_activo.lotesVivos(*fuentes, caso["ventas"], None, **resto)),
        "lotesVivosHasta": _sinOrigen(
            rendimiento_activo.lotesVivos(*fuentes, caso["ventas"], caso["hasta"], **resto)),
        "posicionPorDias": [[str(dia), list(valor)] for dia, valor in porDias.items()],
        "comprasPorAnio": {str(anio): asdict(datos) for anio, datos in sorted(
            rendimiento_activo.comprasPorAnio(*fuentes, caso["ventas"], **resto).items())},
        "totales": {nombre: getattr(totales, nombre) for nombre in totales.__dataclass_fields__},
        "paraJson": totales.paraJson(),
        "comisionesFiat": rendimiento_activo.comisionesFiat(
            caso["filas"], caso["operaciones"], caso["esCripto"], caso["moneda"], tipo),
    })


# ── Canjes: `_incorporarCanjes` sobre una base mínima en memoria ─────────────

_CANJES = (
    {"id": "neutral", "seq": 1, "fecha": "10-06-2025", "activo_origen": "tsla", "activo_destino": "spacex",
     "cantidad_entregada": "3", "cantidad_recibida": "6", "picos_cantidad": "0,5", "compensacion": "10",
     "regimen": "neutral", "valor_mercado": "", "moneda": "USD", "fx_rate": ""},
    {"id": "gravado", "seq": 2, "fecha": "11-06-2025", "activo_origen": "spacex", "activo_destino": "xai",
     "cantidad_entregada": "2", "cantidad_recibida": "4", "picos_cantidad": "", "compensacion": "",
     "regimen": "gravado", "valor_mercado": "500", "moneda": "EUR", "fx_rate": "0,92"},
    {"id": "gravadoSinRecibidas", "seq": 3, "fecha": "12-06-2025", "activo_origen": "xai",
     "activo_destino": "tsla", "cantidad_entregada": "1", "cantidad_recibida": "0", "picos_cantidad": "",
     "compensacion": "", "regimen": "gravado", "valor_mercado": "50", "moneda": "EUR", "fx_rate": ""},
    {"id": "fechaIlegible", "seq": 4, "fecha": "abc", "activo_origen": "tsla", "activo_destino": "xai",
     "cantidad_entregada": "1", "cantidad_recibida": "1", "picos_cantidad": "", "compensacion": "",
     "regimen": "neutral", "valor_mercado": "", "moneda": "EUR", "fx_rate": ""},
    {"id": "activoInexistente", "seq": 5, "fecha": "12-06-2025", "activo_origen": "nadie",
     "activo_destino": "xai", "cantidad_entregada": "1", "cantidad_recibida": "1", "picos_cantidad": "",
     "compensacion": "", "regimen": "neutral", "valor_mercado": "", "moneda": "EUR", "fx_rate": ""},
)


def salidaDeCanjes(monkeypatch) -> dict:
    """Posiciones tras incorporar una cadena de canjes y los lotes resultantes."""
    conn = sqlite3.connect(":memory:")
    conn.row_factory = sqlite3.Row
    conn.execute("CREATE TABLE activos (id TEXT, type TEXT, currency TEXT)")
    conn.executemany("INSERT INTO activos VALUES (?, ?, ?)",
                     [("tsla", "accion", "USD"), ("spacex", "accion", "USD"), ("xai", "accion", "EUR")])
    monkeypatch.setattr(canjes_store, "leerFilas", lambda _conn=None: list(_CANJES))
    posiciones = {"tsla": {
        "filas": [_compra("01-01-2024", "2", "200", currency="USD"), _compra("01-02-2024", "2", "260")],
        "operaciones": [], "ventas": [], "transacciones": [], "conversiones": [],
    }}
    rendimiento_activo._incorporarCanjes(conn, posiciones)
    conn.close()
    lotes = {
        activoId: _sinOrigen(
            rendimiento_activo.lotesVivos(datos["filas"], [], False, (), None, (), (), "USD", tipoFijo))
        for activoId, datos in sorted(posiciones.items())
    }
    return _valor({"filas": {k: v["filas"] for k, v in sorted(posiciones.items())}, "lotes": lotes})


def generarGolden(monkeypatch=None) -> dict:
    """Salida completa del motor para todos los casos, lista para guardar."""
    datos = {
        "aleatorios": [salidaDelCaso(generarCaso(semilla)) for semilla in range(NUMERO_CASOS)],
        "borde": {nombre: salidaDelCaso(caso) for nombre, caso in CASOS_DE_BORDE.items()},
    }
    if monkeypatch is not None:
        datos["canjes"] = salidaDeCanjes(monkeypatch)
    return datos


@pytest.fixture(scope="module")
def golden() -> dict:
    return json.loads(RUTA_GOLDEN.read_text(encoding="utf-8"))


@pytest.mark.parametrize("semilla", range(NUMERO_CASOS))
def testCasoAleatorioIdenticoAlGolden(golden, semilla):
    assert salidaDelCaso(generarCaso(semilla)) == golden["aleatorios"][semilla]


@pytest.mark.parametrize("nombre", sorted(CASOS_DE_BORDE))
def testCasoDeBordeIdenticoAlGolden(golden, nombre):
    assert salidaDelCaso(CASOS_DE_BORDE[nombre]) == golden["borde"][nombre]


def testCanjesIdenticosAlGolden(golden, monkeypatch):
    assert salidaDeCanjes(monkeypatch) == golden["canjes"]


def testElGeneradorCubreLoQueMasFacilSeRompe(golden):
    """Sin esto, un generador que dejara de producir empates no avisaría."""
    eventos = [evento for caso in golden["aleatorios"] for evento in caso["eventos"]]
    claves = [(caso, e[0]) for caso, c in enumerate(golden["aleatorios"]) for e in c["eventos"]]
    assert len(claves) != len(set(claves)), "ningún caso tiene dos eventos el mismo día"
    assert any(e[8] for e in eventos), "ningún evento de comisión"
    assert any(e[7] for e in eventos), "ningún lote heredado"
    assert any(e[0] == str(date.max) for e in eventos), "ninguna fecha ilegible"
    assert any(e[1] >= 10**9 for e in eventos), "ningún evento de canje"


if __name__ == "__main__":
    class _Parche:
        """Sustituto mínimo de `monkeypatch` para generar fuera de pytest."""

        def setattr(self, objeto, nombre, valor):
            setattr(objeto, nombre, valor)

    RUTA_GOLDEN.write_text(json.dumps(generarGolden(_Parche()), ensure_ascii=False, separators=(",", ":")),
                           encoding="utf-8")
    print(f"Golden escrito en {RUTA_GOLDEN}")
