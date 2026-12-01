"""Velas OHLC de Yahoo (yahoo_finance_client.fetchOhlcSeries), sin red."""

from urllib.error import HTTPError

from providers import yahoo_finance_client as yahoo


def _payload(marcas, aperturas, altos, bajos, cierres):
    return {
        "chart": {
            "result": [
                {
                    "timestamp": marcas,
                    "indicators": {"quote": [{"open": aperturas, "high": altos, "low": bajos, "close": cierres}]},
                }
            ]
        }
    }


def testDevuelveVelasOrdenadasYDescartaLasIncompletas(monkeypatch):
    payload = _payload([300, 100, 200], [3.0, 1.0, None], [3.5, 1.5, 2.5], [2.5, 0.5, 1.5], [3.2, 1.2, 2.2])
    monkeypatch.setattr(yahoo, "_fetchJson", lambda url, params=None, timeout=None: payload)

    velas, error = yahoo.fetchOhlcSeries("aeme.pa", 0, 400)

    assert error is None
    assert velas == [(100, 1.0, 1.5, 0.5, 1.2), (300, 3.0, 3.5, 2.5, 3.2)]


def testSimboloVacioEsError():
    velas, error = yahoo.fetchOhlcSeries(" ", 0, 1)

    assert velas == []
    assert "obligatorio" in error


def testHttpErrorSeDevuelveComoMotivo(monkeypatch):
    def falla(url, params=None, timeout=None):
        raise HTTPError(url, 404, "Not Found", {}, None)

    monkeypatch.setattr(yahoo, "_fetchJson", falla)

    velas, error = yahoo.fetchOhlcSeries("NOEXISTE", 0, 1)

    assert velas == []
    assert error == "Yahoo Finance devolvió HTTP 404"


def testRespuestaSinHistoricoEsError(monkeypatch):
    monkeypatch.setattr(yahoo, "_fetchJson", lambda url, params=None, timeout=None: {"chart": {"result": None}})

    velas, error = yahoo.fetchOhlcSeries("X", 0, 1)

    assert velas == []
    assert "histórico" in error
