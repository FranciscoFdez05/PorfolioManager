"""`cantidadDelSnapshot` con el índice de costes da lo mismo que la búsqueda lineal con `min`.

La bisección sustituye a un `min` sobre todos los tramos por cada snapshot; lo
que no puede cambiar es qué tramo gana, también cuando dos están a la misma
distancia (gana el primero de la lista).
"""

import random
from datetime import date, datetime, time, timedelta
from decimal import Decimal

from stores import grafico_activo
from stores.grafico_activo import _Tramo, cantidadDelSnapshot


def cantidadLineal(ts, costeEur, tramos, dias, tolerancia):
    """Versión anterior: `min` sobre los tramos con posición."""
    import bisect

    from core import dinero

    indice = bisect.bisect_right(dias, date.fromtimestamp(ts)) - 1
    porFecha = tramos[indice] if indice >= 0 and tramos[indice].cantidad > 0 else None
    coste = dinero.aDecimal(costeEur or 0)
    if coste <= 0:
        return porFecha.cantidad if porFecha else None
    margen = tolerancia * coste
    if porFecha and abs(porFecha.costeEur - coste) <= margen:
        return porFecha.cantidad
    conPosicion = [tramo for tramo in tramos if tramo.cantidad > 0]
    if not conPosicion:
        return None
    mejor = min(conPosicion, key=lambda tramo: abs(tramo.costeEur - coste))
    return mejor.cantidad if abs(mejor.costeEur - coste) <= margen else None


def tramosAleatorios(generador: random.Random, cuantos: int) -> list[_Tramo]:
    base = date(2024, 1, 1)
    # Pocos costes distintos para provocar empates entre tramos y entre vecinos.
    costes = [Decimal(generador.choice([0, 100, 100, 150, 200, 250, 300, 1000])) for _ in range(cuantos)]
    return [
        _Tramo(base + timedelta(days=10 * i), Decimal(generador.choice([0, 1, 2, 5])), coste)
        for i, coste in enumerate(costes)
    ]


def testLaBusquedaPorBiseccionCoincideConLaLinealIncluidosLosEmpates():
    generador = random.Random(1234)
    tolerancia = Decimal("0.5")
    for _ in range(300):
        tramos = tramosAleatorios(generador, generador.randint(0, 12))
        dias = [t.dia for t in tramos]
        for _ in range(25):
            ts = int(datetime.combine(date(2023, 12, 1) + timedelta(days=generador.randint(0, 200)), time(12)).timestamp())
            coste = generador.choice([0, 50, 100, 125, 175, 225, 275, 600, 1000, 2000, None])
            esperado = cantidadLineal(ts, coste, tramos, dias, tolerancia)
            sinIndice = cantidadDelSnapshot(ts, coste, tramos, dias, tolerancia)
            conIndice = cantidadDelSnapshot(ts, coste, tramos, dias, tolerancia, grafico_activo._indiceDeCostes(tramos))
            assert sinIndice == esperado
            assert conIndice == esperado


def testElTramoMasCercanoGanaElPrimeroEnUnEmpate():
    tramos = [
        _Tramo(date(2024, 1, 1), Decimal(7), Decimal(300)),
        _Tramo(date(2024, 2, 1), Decimal(9), Decimal(100)),
        _Tramo(date(2024, 3, 1), Decimal(3), Decimal(300)),
    ]
    indice = grafico_activo._indiceDeCostes(tramos)

    # 200 equidista de 100 y 300; entre los dos de 300 manda el primero de la lista.
    assert grafico_activo._tramoMasCercano(indice, Decimal(200)).cantidad == Decimal(7)
    assert grafico_activo._tramoMasCercano(indice, Decimal(120)).cantidad == Decimal(9)
    assert grafico_activo._tramoMasCercano(grafico_activo._indiceDeCostes([]), Decimal(1)) is None
