"""Al cambiar de año, el nuevo sale solo en Gastos, Ingresos y Ventas."""
from datetime import date

import pytest

ACTUAL = str(date.today().year)
ANTERIOR = str(date.today().year - 1)
AMBITOS = ["gastos", "ingresos", "ventas"]


@pytest.fixture
def cliente(clienteAutenticado, tempDb, datosAislados, monkeypatch):
    from routes.ajustes import ajustesBp
    from routes.gastos import gastosBp
    from routes.ingresos import ingresosBp
    from routes.ventas import ventasBp

    monkeypatch.setenv("ESCRITURAS_POR_MINUTO", "0")
    client, cabeceras, _app = clienteAutenticado(gastosBp, ingresosBp, ventasBp, ajustesBp)
    return client, cabeceras


def _crearAnterior(client, cabeceras):
    for ambito in ("gastos", "ventas"):
        assert client.post(f"/api/{ambito}/{ANTERIOR}", json={"rows": []}, headers=cabeceras).status_code == 200
    respuesta = client.post(f"/api/ingresos/{ANTERIOR}", headers=cabeceras, json={
        "recurrentes": [{"nombre": "Nómina", "meses": {"enero": "100,00 €"}}],
    })
    assert respuesta.status_code == 200


@pytest.mark.parametrize("ambito", AMBITOS)
def testElAnioEnCursoSaleAunqueSoloHayaAnteriores(cliente, ambito):
    client, cabeceras = cliente
    _crearAnterior(client, cabeceras)

    assert client.get(f"/api/{ambito}").get_json()["years"] == [ANTERIOR, ACTUAL]
    respuesta = client.get(f"/api/{ambito}/{ACTUAL}")
    assert respuesta.status_code == 200
    assert respuesta.get_json()["revision"] == 0


@pytest.mark.parametrize("ambito", AMBITOS)
def testBorrarElAnioEnCursoLoDejaVacioYSePuedeVolverAGuardar(cliente, ambito):
    client, cabeceras = cliente
    _crearAnterior(client, cabeceras)
    client.post(f"/api/{ambito}", json={"year": ACTUAL}, headers=cabeceras)

    for _ in range(2):  # la segunda vez ya no hay nada guardado
        respuesta = client.delete(f"/api/{ambito}/{ACTUAL}", headers=cabeceras)
        assert respuesta.status_code == 200
        assert respuesta.get_json()["years"] == [ANTERIOR, ACTUAL]

    datos = client.get(f"/api/{ambito}/{ACTUAL}").get_json()
    assert client.post(f"/api/{ambito}/{ACTUAL}", json=datos, headers=cabeceras).status_code == 200


def testElAnioHeredadoSeGuardaYSeValida(cliente):
    client, cabeceras = cliente
    assert client.get("/api/settings").get_json()["anioHeredado"] == ""

    client.post("/api/settings", json={"anioHeredado": ACTUAL}, headers=cabeceras)
    client.post("/api/settings", json={"anioHeredado": "x"}, headers=cabeceras)

    assert client.get("/api/settings").get_json()["anioHeredado"] == ACTUAL
