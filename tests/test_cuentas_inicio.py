"""Fecha de inicio de las cuentas («Reiniciar cuentas»).

Las cuentas llegaron después que Gastos e Ingresos. Con una fecha de inicio, el
saldo inicial es el del final de ese día y solo lo cambia lo posterior; lo de
antes no se borra: las series lo recorren hacia atrás desde ese saldo.
"""

import datetime
from decimal import Decimal

import pytest
from test_saldos_equivalencia import HOY, _aEuros, _sembrar


@pytest.fixture
def conn(tempDb):
    from core.db import getDb

    conexion = getDb()
    _sembrar(conexion)
    return conexion


def _saldos(conn, hoy=HOY):
    from stores.cuentas_store import saldos

    return saldos(conn, hoy=hoy, aEuros=_aEuros)


def test_sin_fecha_de_inicio_no_cambia_nada(conn):
    from test_saldos_equivalencia import GOLDEN_SALDOS

    assert {c: str(d["saldo"]) for c, d in _saldos(conn).items()} == {
        c: d["saldo"] for c, d in GOLDEN_SALDOS.items()
    }


_FLUJOS = ("entradas", "salidas", "comisiones", "intereses", "dividendos")


def test_el_saldo_solo_lo_cambia_lo_posterior_al_inicio(conn):
    from stores.cuentas_store import reiniciarCuentas

    # Banco tenía 500 al terminar el 01-03-2026. Después, hasta HOY (20-03),
    # solo le llegan los 10 de tarjeta del 20-03. Lo del propio día 1 (la
    # transferencia al broker, la nómina de marzo y las filas de marzo sin
    # fecha) y lo que no tiene fecha ya está en esos 500.
    reiniciarCuentas("01-03-2026", {"banco": "500"})

    banco = _saldos(conn)["banco"]
    assert banco["saldo"] == Decimal("510")


@pytest.mark.parametrize("fecha", ["31-12-2025", "15-02-2026", "20-03-2026"])
def test_reiniciar_solo_cambia_el_saldo(conn, fecha):
    from stores.cuentas_historico import gastosPorCategoria
    from stores.cuentas_store import reiniciarCuentas

    antes = _saldos(conn)
    gastos = gastosPorCategoria(datetime.date(2026, 1, 1), conn, HOY)
    reiniciarCuentas(fecha, dict.fromkeys(antes, "777"))
    despues = _saldos(conn)

    for cuentaId, datos in despues.items():
        assert {c: datos[c] for c in _FLUJOS} == {c: antes[cuentaId][c] for c in _FLUJOS}, cuentaId
        neto = datos["entradas"] - datos["salidas"] - datos["comisiones"] + datos["intereses"] + datos["dividendos"]
        assert datos["inicial"] + neto == datos["saldo"], cuentaId
    assert gastosPorCategoria(datetime.date(2026, 1, 1), conn, HOY) == gastos


def test_el_inicio_de_una_cuenta_no_toca_a_las_demas(conn):
    from stores.cuentas_store import reiniciarCuentas

    antes = _saldos(conn)
    reiniciarCuentas("01-03-2026", {"banco": "500"})
    despues = _saldos(conn)

    for cuentaId in ("ahorro", "broker", "tarjeta"):
        assert despues[cuentaId] == antes[cuentaId], cuentaId


def test_intereses_y_dividendos_anteriores_no_cambian_el_saldo(conn):
    from stores.cuentas_store import reiniciarCuentas

    reiniciarCuentas("28-02-2026", {"ahorro": "0", "broker": "0"})
    resultado = _saldos(conn, hoy=datetime.date(2026, 2, 28))

    # El interés y el dividendo de antes salen en el desglose, pero ya están en el 0.
    assert resultado["ahorro"]["intereses"] > 0
    assert resultado["broker"]["dividendos"] > 0
    assert resultado["ahorro"]["saldo"] == resultado["broker"]["saldo"] == 0


@pytest.mark.parametrize(("fecha", "suma"), [("03-2026", "0"), ("15-03-2026", "0"), ("16-03-2026", "7")])
def test_apuntar_despues_un_interes_o_dividendo_anterior_no_sube_el_saldo(conn, fecha, suma):
    from stores.cuentas_store import reiniciarCuentas

    reiniciarCuentas("15-03-2026", {"ahorro": "1000", "broker": "1000"})
    antes = _saldos(conn)
    conn.execute("INSERT INTO intereses_v2 (cuenta_id, fecha, acumulado) VALUES ('rem', ?, '7')", (fecha,))
    conn.execute(
        "INSERT INTO dividendos (fecha, instrumento, total, moneda_total, cuenta) VALUES (?, 'X', '7', 'EUR', 'broker')",
        (fecha,),
    )
    despues = _saldos(conn)

    for cuentaId, campo in (("ahorro", "intereses"), ("broker", "dividendos")):
        assert despues[cuentaId][campo] == antes[cuentaId][campo] + 7
        assert despues[cuentaId]["saldo"] == antes[cuentaId]["saldo"] + Decimal(suma)


def _serie(conn, cuentaId, hoy=HOY):
    from stores.cuentas_historico import historicoSaldos

    return historicoSaldos(conn, hoy=hoy, aEuros=_aEuros)[cuentaId]


def _saldoEl(serie, dia):
    """Saldo al terminar `dia` según la serie (la partida, si es anterior a todo)."""
    return next((p["saldo"] for p in reversed(serie) if p["fecha"] <= dia), serie[0]["saldo"])


def test_historico_pasa_por_el_saldo_del_inicio_y_acaba_en_el_de_hoy(conn):
    from stores.cuentas_store import reiniciarCuentas

    reiniciarCuentas("01-03-2026", {"banco": "500"})
    serie = _serie(conn, "banco")

    assert _saldoEl(serie, datetime.date(2026, 3, 1)) == Decimal("500")
    assert serie[-1]["saldo"] == _saldos(conn)["banco"]["saldo"]


def test_un_reinicio_a_mitad_de_anio_conserva_los_flujos_del_anio(conn):
    from stores.cuentas_store import reiniciarCuentas

    def flujos(serie):
        return {p["fecha"]: (p["entradas"], p["salidas"]) for p in serie if p["entradas"] or p["salidas"]}

    antes = _serie(conn, "banco")
    reiniciarCuentas("15-02-2026", {"banco": "500"})
    despues = _serie(conn, "banco")

    assert flujos(despues) == flujos(antes)
    finDeAnio = datetime.date(2025, 12, 31)
    assert despues[-1]["saldo"] - _saldoEl(despues, finDeAnio) == antes[-1]["saldo"] - _saldoEl(antes, finDeAnio)


def test_sin_movimientos_anteriores_la_serie_empieza_en_el_inicio(tempDb):
    from core.db import getDb
    from stores.cuentas_store import reiniciarCuentas

    reiniciarCuentas("01-03-2026", {"ahorro": "50"})
    serie = _serie(getDb(), "ahorro")
    assert [(p["fecha"], p["saldo"]) for p in serie] == [
        (datetime.date(2026, 3, 1), Decimal("50")), (HOY, Decimal("50")),
    ]


@pytest.mark.parametrize("inicio", ["31-12-2025", "01-01-2026", "15-02-2026", "01-03-2026", "20-03-2026"])
def test_todas_las_vistas_cuadran_tras_reiniciar(conn, inicio):
    """Saldo, histórico, Métricas y lista de la cuenta cuentan el mismo dinero."""
    from stores.cuentas_historico import movimientosDetallados
    from stores.cuentas_store import reiniciarCuentas, saldosDelMes

    reiniciarCuentas(inicio, {"banco": "500", "ahorro": "-20,5", "broker": "0"})
    saldos = _saldos(conn)
    for cuentaId in saldos:
        serie = _serie(conn, cuentaId)
        assert serie[-1]["saldo"] == saldos[cuentaId]["saldo"], cuentaId
        contados = [m for m in movimientosDetallados(cuentaId, conn, hoy=HOY, aEuros=_aEuros)
                    if not m["anterior"] and not m["pendiente"]]
        if contados:
            assert Decimal(contados[-1]["saldo"]) == pytest.approx(saldos[cuentaId]["saldo"], abs=Decimal("0.01"))
        for mes, vispera in (("enero", (2025, 12, 31)), ("febrero", (2026, 1, 31)), ("marzo", (2026, 2, 28))):
            inicial = saldosDelMes("2026", mes, conn, aEuros=_aEuros)[cuentaId]["inicial"]
            assert _saldoEl(serie, datetime.date(*vispera)) == inicial, (cuentaId, mes)


def test_detallados_marcan_lo_anterior_y_cuadran(conn):
    from stores.cuentas_historico import movimientosDetallados
    from stores.cuentas_store import reiniciarCuentas

    reiniciarCuentas("01-03-2026", {"banco": "500"})
    movimientos = movimientosDetallados("banco", conn, hoy=HOY, aEuros=_aEuros)

    anteriores = [m for m in movimientos if m["anterior"]]
    contados = [m for m in movimientos if not m["anterior"] and not m["pendiente"]]
    assert anteriores and all(m["saldo"] == "" and not m["pendiente"] for m in anteriores)
    assert Decimal(contados[-1]["saldo"]) == _saldos(conn)["banco"]["saldo"]


def test_reiniciar_valida_todo_antes_de_guardar(conn):
    from stores.cuentas_store import CuentaInvalida, obtenerCuenta, reiniciarCuentas

    with pytest.raises(CuentaInvalida):
        reiniciarCuentas("01-03-2026", {"banco": "500", "nada": "1"})
    with pytest.raises(CuentaInvalida):
        reiniciarCuentas("01-03-2026", {"banco": "abc"})
    with pytest.raises(CuentaInvalida):
        reiniciarCuentas("", {"banco": "1"})
    with pytest.raises(CuentaInvalida):
        reiniciarCuentas((datetime.date.today() + datetime.timedelta(days=1)).strftime("%d-%m-%Y"), {"banco": "1"})

    assert obtenerCuenta("banco", conn)["inicio"] == ""


@pytest.mark.parametrize("saldoEnviado", [None, "500", "500,00"])
def test_quitar_la_fecha_cuenta_la_historia_sin_duplicarla(conn, saldoEnviado):
    from stores.cuentas_store import modificarCuenta, reiniciarCuentas

    # El formulario manda siempre el saldo inicial, aunque no se haya tocado.
    entradas = _saldos(conn)["banco"]["entradas"]
    reiniciarCuentas("01-03-2026", {"banco": "500"})
    antes = _saldos(conn)["banco"]["saldo"]
    modificarCuenta("banco", inicio="", saldoInicial=saldoEnviado)

    banco = _saldos(conn)["banco"]
    assert banco["saldo"] == antes
    assert banco["entradas"] == entradas


def test_reiniciar_con_lo_calculado_y_quitar_la_fecha_deja_todo_igual(conn):
    from stores.cuentas_store import modificarCuenta, reiniciarCuentas

    antes = _saldos(conn)["banco"]
    calculado = _saldos(conn, hoy=datetime.date(2026, 2, 15))["banco"]["saldo"]
    reiniciarCuentas("15-02-2026", {"banco": str(calculado)})
    modificarCuenta("banco", inicio="")

    assert _saldos(conn)["banco"] == antes


def test_quitar_la_fecha_con_otro_saldo_inicial_usa_el_escrito(conn):
    from stores.cuentas_store import modificarCuenta, reiniciarCuentas

    antes = _saldos(conn)["banco"]["saldo"]
    reiniciarCuentas("01-03-2026", {"banco": "500"})
    modificarCuenta("banco", inicio="", saldoInicial="1.500,25")

    assert _saldos(conn)["banco"]["saldo"] == antes


@pytest.mark.parametrize("vacio", ["", "  ", None])
def test_reiniciar_no_toma_un_saldo_vacio_por_cero(conn, vacio):
    from stores.cuentas_store import CuentaInvalida, obtenerCuenta, reiniciarCuentas

    with pytest.raises(CuentaInvalida, match="Cuenta bancaria"):
        reiniciarCuentas("01-03-2026", {"ahorro": "10", "banco": vacio})
    assert obtenerCuenta("ahorro", conn)["inicio"] == ""


def test_una_transferencia_no_puede_redondear_a_cero(tempDb):
    from stores.cuentas_store import CuentaInvalida, crearTransferencia

    with pytest.raises(CuentaInvalida):
        crearTransferencia("banco", "ahorro", "01-03-2026", "0,001")
    assert crearTransferencia("banco", "ahorro", "01-03-2026", "5", comision="0,001")["comision"] == ""


_MESES_METRICAS = [("2025", "diciembre"), ("2026", "enero"), ("2026", "febrero"), ("2026", "marzo"), ("2026", "abril")]


def _mesesDeMetricas(conn, cuentas):
    from stores.cuentas_store import saldosDelMes

    return {
        (year, month): {c: saldosDelMes(year, month, conn, aEuros=_aEuros)[c] for c in cuentas}
        for year, month in _MESES_METRICAS
    }


def test_metricas_no_cambian_si_el_reinicio_casa_con_lo_calculado(conn):
    from stores.cuentas_store import reiniciarCuentas

    # Broker y tarjeta no tienen movimientos sin fecha, que con fecha de inicio
    # dejan de contar: así el reinicio con el saldo calculado es neutro.
    cuentas = ("broker", "tarjeta")
    antes = _mesesDeMetricas(conn, cuentas)
    calculados = _saldos(conn, hoy=datetime.date(2026, 2, 15))
    reiniciarCuentas("15-02-2026", {c: str(calculados[c]["saldo"]) for c in cuentas})

    assert _mesesDeMetricas(conn, cuentas) == antes


def test_metricas_de_meses_anteriores_parten_del_saldo_real(conn):
    from stores.cuentas_store import reiniciarCuentas, saldosDelMes

    antes = saldosDelMes("2026", "enero", conn, aEuros=_aEuros)["broker"]
    calculado = _saldos(conn, hoy=datetime.date(2026, 2, 15))["broker"]["saldo"]
    reiniciarCuentas("15-02-2026", {"broker": str(calculado + 100)})
    despues = saldosDelMes("2026", "enero", conn, aEuros=_aEuros)["broker"]

    # Un mes anterior al reinicio no arranca en el saldo nuevo: arranca en lo
    # que había entonces, desplazado solo por la diferencia con lo calculado.
    assert despues["inicial"] == antes["inicial"] + 100
    assert despues["rendimientos"] == antes["rendimientos"]


def test_la_migracion_42_anade_la_columna(tempDb):
    from core import db

    conexion = db.getDb()
    columnas = {fila[1] for fila in conexion.execute("PRAGMA table_info(cuentas)")}
    assert "inicio" in columnas
    assert db.ESQUEMA_VERSION >= 42


# ── HTTP ─────────────────────────────────────────────────────────────────────


@pytest.fixture
def cliente(clienteAutenticado, datosAislados, tempDb):
    from routes.cuentas import cuentasBp

    client, cabeceras, _app = clienteAutenticado(cuentasBp)
    return client, cabeceras


def test_post_reiniciar_y_editar_inicio(cliente):
    client, cabeceras = cliente

    res = client.post("/api/cuentas/reiniciar", json={"fecha": "01-01-2026", "saldos": {"banco": "100,50"}}, headers=cabeceras)
    assert res.status_code == 200
    banco = next(c for c in client.get("/api/cuentas").get_json()["cuentas"] if c["id"] == "banco")
    assert banco["inicio"] == "2026-01-01"
    assert banco["saldo_inicial"] == "100.50"

    res = client.put("/api/cuentas/banco", json={"inicio": ""}, headers=cabeceras)
    assert res.status_code == 200
    assert res.get_json()["cuenta"]["inicio"] == ""


@pytest.mark.parametrize("year", ["0000", "0001", "9999", "99999", "²"])
def test_saldos_mes_rechaza_anios_imposibles(cliente, year):
    client, _cabeceras = cliente
    assert client.get("/api/cuentas/saldos-mes", query_string={"year": year, "month": "enero"}).status_code == 400


def test_post_reiniciar_rechaza_datos_malos(cliente):
    client, cabeceras = cliente

    res = client.post("/api/cuentas/reiniciar", json={"fecha": "32-01-2026", "saldos": {"banco": "1"}}, headers=cabeceras)
    assert res.status_code == 400
