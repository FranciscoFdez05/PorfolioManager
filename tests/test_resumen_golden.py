"""Golden master del resumen de un activo (stores/resumen_activo.py).

Fija las cifras de las carteras ficticias de `test_posicion_caracterizacion.py`
y de unos casos con nombre. El 2026-12-16, antes de retirar el cálculo del
navegador, se comprobó que `buildOverviewRow` daba estas mismas cifras en todos
los casos salvo los de datos defectuosos (auditoria/FASE0_DIVERGENCIAS.md).

Se regenera solo ante un cambio de comportamiento deliberado:

    python tests/test_resumen_golden.py
"""

import json
import sys
from decimal import Decimal
from pathlib import Path

import pytest

_RAIZ = Path(__file__).resolve().parent.parent
for _ruta in (_RAIZ / "python", _RAIZ):
    if str(_ruta) not in sys.path:
        sys.path.insert(0, str(_ruta))

from stores.eventos_posicion import Posicion  # noqa: E402
from stores.resumen_activo import resumir  # noqa: E402
from tests.test_posicion_caracterizacion import (  # noqa: E402
    CASOS_DE_BORDE,
    NUMERO_CASOS,
    _casoBase,
    _compra,
    generarCaso,
)

RUTA_GOLDEN = _RAIZ / "tests" / "datos" / "resumen_golden.json"

# Euros por unidad. `test_posicion_caracterizacion` deja GBP sin tipo; aquí lo tiene.
EUROS = {"EUR": Decimal("1"), "USD": Decimal("0.92"), "GBP": Decimal("1.15")}


def tipoDeCambio(desde: str, hacia: str) -> Decimal | None:
    """Cambio entre dos divisas de `EUROS`, pasando por el euro."""
    if desde not in EUROS or hacia not in EUROS:
        return None
    return EUROS[desde] / EUROS[hacia]


def _operacion(**cambios) -> dict:
    return {"orden": "compra", "fecha_apertura": "02-01-2025", "cantidad": "1", "precio_orden": "100",
            "precio_currency": "EUR", "comisiones_cripto": "", "comisiones_fiat": "", "total": "",
            "currency": "EUR", "fx_rate": "", **cambios}


def _transaccion(**cambios) -> dict:
    return {"fecha_operacion": "03-01-2025", "total": "1", "comision_red": "0,1", "wallet_tipo": "enviada", **cambios}


# Situaciones normales de una cartera, con datos limpios.
CASOS_LIMPIOS = {
    "accionConComision": _casoBase(
        esCripto=False, filas=[_compra("01-01-2025", "10", "1000", comisiones="5"), _compra("01-02-2025", "5", "600")],
        ventas=[{"fecha": "01-03-2025", "cantidad": "12"}]),
    "criptoEnDolares": _casoBase(
        filas=[_compra("01-01-2025", "0,5", "20000", currency="USD", comisiones_fiat="10", comisiones_cripto="0,001")]),
    "operacionEnDolares": _casoBase(
        operaciones=[_operacion(precio_orden="60000", precio_currency="USD", cantidad="0,1", comisiones_fiat="3")]),
    "envioConComisionDeRed": _casoBase(
        filas=[_compra("01-01-2025", "4", "400")], transacciones=[_transaccion()]),
    "entreWallets": _casoBase(
        filas=[_compra("01-01-2025", "4", "400")], transacciones=[_transaccion(wallet_tipo="entre_wallet")]),
    "ventaConComisionEnCripto": _casoBase(
        filas=[_compra("01-01-2025", "4", "400"),
               {**_compra("05-01-2025", "1", "150"), "tipo_operacion": "Venta", "comisiones_cripto": "0,1"}]),
    "conversionDeSalida": _casoBase(
        filas=[_compra("01-01-2025", "4", "400")],
        conversiones=[{"fecha": "05-01-2025", "par": "BTC/ETH", "tipo": "BTC convertidos", "cantidad": "1"}]),
    "posicionCerrada": _casoBase(
        esCripto=False, filas=[_compra("01-01-2025", "10", "1000", comisiones="5")],
        ventas=[{"fecha": "01-03-2025", "cantidad": "10"}]),
}


def resumenDelServidor(caso: dict) -> dict:
    """El resumen de un caso, como lo recibe el navegador."""
    datos = Posicion(caso["filas"], caso["operaciones"], caso["esCripto"], caso["ventas"],
                     caso["transacciones"], caso["conversiones"], caso["moneda"])
    return resumir(datos, caso["precio"], tipoDeCambio).paraJson()


def generarGolden() -> dict:
    """Resumen de todos los casos, por nombre."""
    casos = {**CASOS_LIMPIOS, **CASOS_DE_BORDE, **{f"aleatorio{i}": generarCaso(i) for i in range(NUMERO_CASOS)}}
    return {nombre: resumenDelServidor(caso) for nombre, caso in casos.items()}


@pytest.fixture(scope="module")
def golden() -> dict:
    return json.loads(RUTA_GOLDEN.read_text(encoding="utf-8"))


def testElResumenEsIdenticoAlGolden(golden):
    assert generarGolden() == golden


if __name__ == "__main__":
    RUTA_GOLDEN.write_text(json.dumps(generarGolden(), ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"Golden escrito en {RUTA_GOLDEN}")
