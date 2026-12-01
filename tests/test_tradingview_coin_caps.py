"""Capitalización y categorías de criptos en lote (tradingview_client.fetchCoinData), sin red."""

from providers import tradingview_client as tv


def testPideTodasLasMonedasEnUnaPeticionYSeQuedaConLaMayor(monkeypatch):
    llamadas = []

    def screener(filtros, columnas, **kwargs):
        llamadas.append((filtros, kwargs))
        return {
            "data": [
                {"s": "CRYPTO:BTCUSD", "d": ["BTC", 1.2e12, "USD", ["cryptocurrencies", "layer-1"]]},
                {"s": "OTRO:BTCUSD", "d": ["BTC", 5.0, "USD", []]},
                {"s": "CRYPTO:XRPUSD", "d": ["XRP", None, "USD", None]},
            ]
        }

    monkeypatch.setattr(tv, "fetchScreener", screener)

    monedas = tv.fetchCoinData(["btc", "XRP", "BTC", ""])

    assert monedas == {
        "BTC": {"cap": 1.2e12, "currency": "USD", "categories": ["cryptocurrencies", "layer-1"]},
        "XRP": {"cap": None, "currency": "USD", "categories": []},
    }
    assert len(llamadas) == 1
    assert llamadas[0][0][0]["right"] == ["BTC", "XRP"]
    assert llamadas[0][1]["market"] == "coin"


def testSinMonedasNoHacePeticion(monkeypatch):
    monkeypatch.setattr(tv, "fetchScreener", lambda *a, **k: (_ for _ in ()).throw(AssertionError("no debía llamar")))

    assert tv.fetchCoinData([]) == {}
