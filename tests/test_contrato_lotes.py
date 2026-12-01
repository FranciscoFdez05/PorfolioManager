"""Contrato de lotes entre el FIFO fiscal y la posición del servidor.

El reparto en lotes existe tres veces: el FIFO fiscal (`core.fifo`, vía
`stores.ventas_fifo`), la posición de la cartera en el servidor
(`stores.rendimiento_activo`) y la del navegador (`buildRemainingAssetLots`).
El caso vive en `tests-js/lotes-mismo-dia.json` y lo lee también Vitest
(`tests-js/contrato-lotes.test.js`): si las tres no dejan la misma cantidad y el
mismo coste vivo, Cartera y Ventas enseñan cifras que no cuadran.
"""

import json
from decimal import Decimal
from pathlib import Path

import pytest

from stores import asset_store, ventas_fifo

_CASO = Path(__file__).resolve().parent.parent / "tests-js" / "lotes-mismo-dia.json"


@pytest.fixture
def caso(tempDb):
    datos = json.loads(_CASO.read_text(encoding="utf-8"))
    asset_store.writeAssetFile(datos["asset"]["id"], datos["asset"])
    return datos


def testElFifoFiscalAplicaLaCompraAntesQueLaVentaDelMismoDia(caso):
    lotes = ventas_fifo.calcularTodo()["lotes_vivos"][caso["asset"]["id"]]

    assert sum((lote.restante for lote in lotes), Decimal("0")) == Decimal(caso["cantidadEsperada"])
    assert sum((lote.costeUnitario * lote.restante for lote in lotes), Decimal("0")) == Decimal(caso["costeEsperado"])


def testLaPosicionDelServidorCoincideConElFifoFiscal(caso):
    posicion = ventas_fifo.carteraViva()[caso["asset"]["id"]]

    assert posicion["cantidad"] == Decimal(caso["cantidadEsperada"])
    assert posicion["coste"] == Decimal(caso["costeEsperado"])
