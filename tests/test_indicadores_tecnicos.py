"""Técnico calculado con velas diarias (stores.indicadores_tecnicos).

Los valores de referencia se han calculado a mano o con las definiciones de
Pine de TradingView; las comparaciones contra el scanner real se hicieron al
escribir el módulo y no se repiten aquí porque necesitan red.
"""

from datetime import UTC, datetime

import pytest

from stores import indicadores_tecnicos as it

DIA = 86400
INICIO = int(datetime(2024, 1, 1, tzinfo=UTC).timestamp())


def _velas(cierres: list[float], inicio: int = INICIO) -> list[tuple[int, float, float, float, float]]:
    """Velas diarias consecutivas con máximo y mínimo a un 1 % del cierre."""
    return [(inicio + i * DIA, c, c * 1.01, c * 0.99, c) for i, c in enumerate(cierres)]


def testSmaEsperaAQueLaVentanaEsteCompleta():
    assert it.sma([1.0, 2.0, 3.0, 4.0], 3) == [None, None, 2.0, 3.0]


def testSmaConUnHuecoNoInventaValor():
    assert it.sma([1.0, None, 3.0, 4.0, 5.0], 2) == [None, None, None, 3.5, 4.5]


def testEmaArrancaEnElPrimerValor():
    resultado = it.ema([10.0, 20.0], 3)
    assert resultado == [10.0, 15.0]


def testRmaArrancaConLaMediaSimple():
    resultado = it.rma([2.0, 4.0, 6.0, 8.0], 2)
    assert resultado[:2] == [None, 3.0]
    assert resultado[2] == pytest.approx(4.5)
    assert resultado[3] == pytest.approx(6.25)


def testWmaPesaMasLoReciente():
    assert it.wma([1.0, 2.0, 3.0], 3)[-1] == pytest.approx((1 + 4 + 9) / 6)


def testRsiDeUnaSerieQueSoloSubeEs100():
    assert it.rsi([float(i) for i in range(1, 30)], 14)[-1] == 100.0


def testRsiDeUnaSerieQueSoloBajaEs0():
    assert it.rsi([float(i) for i in range(30, 1, -1)], 14)[-1] == 0.0


def testCciDeUnaSeriePlanaNoDivideEntreCero():
    assert it.cci([5.0] * 25, 20)[-1] is None


def testConPocasVelasNoHayTecnico():
    assert it.calcularTecnico(_velas([100.0] * (it.VELAS_MINIMAS - 1))) is None


def testTendenciaAlcistaDaRatingDeCompra():
    cierres = [100.0 * 1.003**i for i in range(400)]
    tecnico = it.calcularTecnico(_velas(cierres))

    assert tecnico["close"] == pytest.approx(cierres[-1])
    # Las 12 SMA/EMA votan compra; Ichimoku solo vota en retrocesos y queda neutral.
    assert tecnico["Recommend.MA"] >= 12 / 14
    assert tecnico["Recommend.All"] > 0
    assert tecnico["SMA200"] < tecnico["SMA20"] < tecnico["close"]


def testTendenciaBajistaDaRatingDeVenta():
    cierres = [100.0 * 0.997**i for i in range(400)]
    tecnico = it.calcularTecnico(_velas(cierres))

    # Las 12 SMA/EMA votan venta; Hull casi no tiene retraso y puede quedar bajo el precio.
    assert tecnico["Recommend.MA"] <= -10 / 14
    assert tecnico["Recommend.All"] < 0


def testRatingSiempreEntreMenosUnoYUno():
    cierres = [100.0 + (i % 7) * 3 - (i % 3) * 2 for i in range(300)]
    tecnico = it.calcularTecnico(_velas(cierres))

    for columna in ("Recommend.All", "Recommend.MA", "Recommend.Other"):
        assert -1 <= tecnico[columna] <= 1


def testRendimientoSemanalUsaLaVelaAnteriorALaFechaLimite():
    # 100 velas a 100 y la última a 110: la de hace 7 días exactos no cuenta,
    # la referencia es la anterior.
    cierres = [100.0] * 100 + [110.0]
    tecnico = it.calcularTecnico(_velas(cierres))

    assert tecnico["Perf.W"] == pytest.approx(10.0)


def testSinUnAnioDeVelasNoHayRendimientoAnualNiRango52Semanas():
    tecnico = it.calcularTecnico(_velas([100.0 + i for i in range(200)]))

    assert tecnico["Perf.Y"] is None
    assert tecnico["price_52_week_high"] is None
    assert tecnico["Perf.1M"] is not None


def testRango52SemanasConUnAnioDeVelas():
    cierres = [100.0 + i for i in range(400)]
    tecnico = it.calcularTecnico(_velas(cierres))

    assert tecnico["price_52_week_high"] == pytest.approx(cierres[-1] * 1.01)


def testRendimientoDelAnioArrancaEnElCierreDelAnioAnterior():
    inicio = int(datetime(2023, 10, 1, tzinfo=UTC).timestamp())
    cierres = [100.0] * 92 + [120.0] * 30  # 92 días hasta el 1 de enero
    tecnico = it.calcularTecnico(_velas(cierres, inicio))

    assert tecnico["Perf.YTD"] == pytest.approx(20.0)


def testRestarMesesAjustaAlUltimoDiaDelMes():
    fecha = datetime(2024, 3, 31, tzinfo=UTC)
    assert it._restarMeses(fecha, 1) == datetime(2024, 2, 29, tzinfo=UTC)
    assert it._restarMeses(fecha, 12) == datetime(2023, 3, 31, tzinfo=UTC)
