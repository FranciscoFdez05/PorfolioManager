"""Criterios fiscales configurables y caché de la liquidación.

Cubre la ventana de la regla de los dos meses para criptomonedas (ajuste
`[fiscal] antiaplicacion_cripto_meses`), que llegue al informe de la Renta, y
que la caché de `ventas_fifo.calcularTodo` no mezcle bases de datos distintas.
"""

from decimal import Decimal

import pytest

from core import db, fifo, fiscal_es, informe_renta
from core.fifo import ADQUISICION, TRANSMISION, Operacion
from stores import ventas_fifo
from stores.asset_store import writeAssetFile
from stores.ventas_store import readVentasYear, sanitizeVentasPayload, validarParaGuardar, writeVentasYear


def _op(ref, fecha, tipo, cantidad, importe):
    return Operacion(
        ref=ref, activoId="btc", fecha=fifo.parseFecha(fecha), tipo=tipo,
        cantidad=Decimal(cantidad), importe=Decimal(importe),
        origen="ficha" if tipo == ADQUISICION else "ventas", fiscal=tipo == TRANSMISION,
    )


def _perdidaConRecompra():
    """Compra a 1.000, venta a 600 y recompra a los diez días: pérdida de 400."""
    return [
        _op("c1", "01-01-2025", ADQUISICION, "1", "1000"),
        _op("v1", "01-03-2025", TRANSMISION, "1", "600"),
        _op("c2", "11-03-2025", ADQUISICION, "1", "600"),
    ]


class TestVentanaCripto:
    @pytest.mark.parametrize(("tipo", "esperada"), [
        ("cripto", 12), ("crypto", 12), ("accion", 2), ("etf", 2), ("no cotizado", 12),
    ])
    def testVentanaPorDefecto(self, tipo, esperada):
        assert fiscal_es.ventanaAntiaplicacion(tipo) == esperada

    @pytest.mark.parametrize("meses", [0, 2, 12])
    def testLaVentanaDeCriptoEsConfigurable(self, meses):
        assert fiscal_es.ventanaAntiaplicacion("cripto", meses) == meses

    def testLaVentanaDeCriptoNoAfectaAOtrosTipos(self):
        assert fiscal_es.ventanaAntiaplicacion("accion", 0) == 2
        assert fiscal_es.ventanaAntiaplicacion("no cotizado", 0) == 12

    def testConDoceMesesLaRecompraBloqueaLaPerdida(self):
        resultados, _ = fiscal_es.calcularConNormativa(_perdidaConRecompra(), "cripto", ventanaCripto=12)
        assert resultados[0].perdidaNoComputable == Decimal("400")

    def testConCeroLaPerdidaSeComputaEntera(self):
        resultados, _ = fiscal_es.calcularConNormativa(_perdidaConRecompra(), "cripto", ventanaCripto=0)
        assert resultados[0].perdidaNoComputable == Decimal("0")
        assert resultados[0].gananciaComputable == Decimal("-400")

    def testConCeroTampocoBloqueaUnaRecompraDelMismoDia(self):
        # Una ventana de cero meses sigue cubriendo el día de la venta: sin el
        # corte explícito, recomprar ese mismo día bloqueaba la pérdida.
        operaciones = [
            _op("c1", "01-01-2025", ADQUISICION, "1", "1000"),
            _op("v1", "01-03-2025", TRANSMISION, "1", "600"),
            _op("c2", "01-03-2025", ADQUISICION, "1", "600"),
        ]
        resultados, _ = fiscal_es.calcularConNormativa(operaciones, "cripto", ventanaCripto=0)
        assert resultados[0].perdidaNoComputable == Decimal("0")

    def testDescripcionDelCriterio(self):
        assert "12 meses" in fiscal_es.descripcionCriterioCripto(12)
        assert "no se ha aplicado" in fiscal_es.descripcionCriterioCripto(0)
        assert "33.5.e" in fiscal_es.descripcionCriterioCripto(12, soloPosteriores=True)


class TestSoloRecomprasPosteriores:
    """Variante de la letra e): solo bloquea la recompra del año siguiente."""

    def _compraPreviaYVentaConPerdida(self):
        # Compra en enero y otra en febrero; la venta de marzo consume la de
        # enero con pérdida. La de febrero es anterior a la venta.
        return [
            _op("c1", "01-01-2025", ADQUISICION, "1", "1000"),
            _op("c2", "01-02-2025", ADQUISICION, "1", "900"),
            _op("v1", "01-03-2025", TRANSMISION, "1", "600"),
        ]

    def testUnaCompraAnteriorNoBloqueaConLaLetraE(self):
        resultados, _ = fiscal_es.calcularConNormativa(
            self._compraPreviaYVentaConPerdida(), "cripto", ventanaCripto=12, criptoSoloPosteriores=True,
        )
        assert resultados[0].perdidaNoComputable == Decimal("0")

    def testLaMismaCompraAnteriorSiBloqueaConDoceMesesAntesYDespues(self):
        resultados, _ = fiscal_es.calcularConNormativa(
            self._compraPreviaYVentaConPerdida(), "cripto", ventanaCripto=12,
        )
        assert resultados[0].perdidaNoComputable == Decimal("400")

    def testUnaRecompraPosteriorBloqueaConLaLetraE(self):
        resultados, _ = fiscal_es.calcularConNormativa(
            _perdidaConRecompra(), "cripto", ventanaCripto=12, criptoSoloPosteriores=True,
        )
        assert resultados[0].perdidaNoComputable == Decimal("400")
        assert "siguientes a la venta" in resultados[0].notaAntiaplicacion

    def testLaRecompraDelMismoDiaNoCuentaComoPosterior(self):
        operaciones = [
            _op("c1", "01-01-2025", ADQUISICION, "1", "1000"),
            _op("v1", "01-03-2025", TRANSMISION, "1", "600"),
            _op("c2", "01-03-2025", ADQUISICION, "1", "600"),
        ]
        resultados, _ = fiscal_es.calcularConNormativa(
            operaciones, "cripto", ventanaCripto=12, criptoSoloPosteriores=True,
        )
        assert resultados[0].perdidaNoComputable == Decimal("0")

    def testNoAfectaALasAcciones(self):
        operaciones = [
            _op("c1", "01-01-2025", ADQUISICION, "1", "1000"),
            _op("c2", "15-02-2025", ADQUISICION, "1", "900"),
            _op("v1", "01-03-2025", TRANSMISION, "1", "600"),
        ]
        resultados, _ = fiscal_es.calcularConNormativa(
            operaciones, "accion", ventanaCripto=12, criptoSoloPosteriores=True,
        )
        assert resultados[0].perdidaNoComputable == Decimal("400")

    def testElAjusteSeLeeYLlegaALaLiquidacion(self, tempDb, monkeypatch):
        from core import settings

        _crearCripto()
        _guardarVenta()
        monkeypatch.setenv("FISCAL_ANTIAPLICACION_CRIPTO_MESES", "12-posterior")

        assert settings.fiscalAntiaplicacionCriptoMeses() == 12
        assert settings.fiscalAntiaplicacionCriptoSoloPosteriores() is True
        # La recompra de `_crearCripto` (11-03) es posterior a la venta (01-03).
        assert ventas_fifo.calcularTodo()["liquidaciones"]["2025"].perdidasNoComputables == Decimal("400")


class TestInformeRenta:
    def testElCriterioSaleEnElCsvYEnElHtml(self):
        criterio = fiscal_es.descripcionCriterioCripto(0)
        informe = informe_renta.construir("2025", [], {}, criterios=(criterio,))

        assert criterio in informe_renta.aCsv(informe)
        assert "no se ha aplicado la regla" in informe_renta.aHtml(informe)

    def testSinCriteriosQuedanLasAdvertenciasDeSiempre(self):
        informe = informe_renta.construir("2025", [], {})
        assert informe["advertencias"] == informe_renta.ADVERTENCIAS


# ── Integración con la base de datos ─────────────────────────────────────────

def _crearCripto(assetId="btc"):
    writeAssetFile(assetId, {
        "name": assetId.upper(), "symbol": assetId.upper(), "type": "cripto", "currency": "EUR",
        "rows": [
            {"fechaOperacion": "01-01-2025", "tipoOperacion": "Compra", "participaciones": "1",
             "precioParticipacion": "1000", "comisiones": "0"},
            {"fechaOperacion": "11-03-2025", "tipoOperacion": "Compra", "participaciones": "1",
             "precioParticipacion": "600", "comisiones": "0"},
        ],
    })


def _guardarVenta(assetId="btc"):
    filas = [{"id": "v1", "fecha": "01-03-2025", "assetId": assetId, "cantidad": "1",
              "valorVenta": "600", "comisionVenta": ""}]
    payload, error = sanitizeVentasPayload({"year": "2025", "rows": filas}, "2025")
    assert error is None, error
    validarParaGuardar(payload)
    writeVentasYear("2025", payload)


def testElAjusteLlegaALaLiquidacion(tempDb, monkeypatch):
    _crearCripto()
    _guardarVenta()

    monkeypatch.setenv("FISCAL_ANTIAPLICACION_CRIPTO_MESES", "12")
    conDoce = ventas_fifo.calcularTodo()["liquidaciones"]["2025"]
    # Cambiar el ajuste sin tocar la base tiene que invalidar la caché.
    monkeypatch.setenv("FISCAL_ANTIAPLICACION_CRIPTO_MESES", "0")
    conCero = ventas_fifo.calcularTodo()["liquidaciones"]["2025"]

    assert conDoce.perdidasNoComputables == Decimal("400")
    assert conCero.perdidasNoComputables == Decimal("0")
    assert conCero.perdidas == Decimal("400")


def testLaCacheNoMezclaBasesDistintas(tempDb, tmp_path):
    _crearCripto()
    _guardarVenta()
    assert readVentasYear("2025")["rows"]
    conVentas = ventas_fifo.calcularTodo()
    assert "2025" in conVentas["liquidaciones"]

    # Otra base, vacía, en el mismo hilo: antes podía heredar la entrada de
    # caché de la primera si la conexión nueva reutilizaba su dirección.
    otra = tmp_path / "otra.db"
    db.setActiveDbPath(otra)
    db.initDb()
    try:
        assert "2025" not in ventas_fifo.calcularTodo()["liquidaciones"]
    finally:
        db.setActiveDbPath(tempDb)
        db.invalidateAllConnections()
