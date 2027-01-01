from datetime import date

from flask import Blueprint, current_app, jsonify

from core.cache_foto import CachePorFoto
from core.db import getDb
from core.validation import conAnioEnCurso, jsonBody
from stores import revisiones
from stores.gastos_store import (
    createDefaultGastosYear,
    deleteGastosYear as borrarAnioGastos,
    listGastosYears,
    normalizeYear,
    readGastosTypes,
    readGastosYear,
    sanitizeGastosPayload,
    sanitizeGastosTypes,
    writeGastosTypes,
    writeGastosYear,
)

gastosBp = Blueprint("gastos", __name__)

_cacheTodos = CachePorFoto(maxEntradas=1)


@gastosBp.route("/api/gastos", methods=["GET"])
def getGastosYears():
    # El año en curso se ofrece siempre, sin crearlo: la lectura no escribe, y
    # el año se guarda la primera vez que el usuario guarda.
    years = conAnioEnCurso(listGastosYears())

    return jsonify({"years": years})


@gastosBp.route("/api/gastos-tipos", methods=["GET"])
def getGastosTipos():
    return jsonify({"types": readGastosTypes()})


@gastosBp.route("/api/gastos-tipos", methods=["POST"])
def saveGastosTipos():
    requestData = jsonBody(required=False)
    types = sanitizeGastosTypes(requestData.get("types", []))
    writeGastosTypes(types)
    return jsonify({"ok": True, "types": types})


@gastosBp.route("/api/gastos", methods=["POST"])
def createGastosYear():
    requestData = jsonBody(required=False)
    year = normalizeYear(requestData.get("year"))

    if not year:
        return jsonify({"ok": False, "error": "Año inválido"}), 400

    if readGastosYear(year) is not None:
        return jsonify({"ok": False, "error": "Ese año ya existe"}), 409

    payload = createDefaultGastosYear(year)
    writeGastosYear(year, payload)
    return jsonify({"ok": True, "year": year, "data": payload}), 201


@gastosBp.route("/api/gastos/todos", methods=["GET"])
def getGastosTodos():
    """Todos los años guardados con su contenido, en una sola respuesta.

    Es lo que necesita el resumen anual de Métricas: antes pedía
    `/api/gastos/<año>` una vez por año. Cada valor es idéntico a lo que
    devuelve `GET /api/gastos/<año>`.
    """
    def construir():
        years = {}
        for year in listGastosYears():
            data = readGastosYear(year)
            if data is not None:
                years[year] = data
        return jsonify({"years": years}).get_data(), None

    # Son ~200 lecturas por año: el cuerpo ya serializado se guarda mientras la
    # base no cambie (core/cache_foto.py) y se invalida con cualquier escritura.
    cuerpo = _cacheTodos.obtener(getDb(), "todos", construir)
    return current_app.response_class(cuerpo, mimetype="application/json")


@gastosBp.route("/api/gastos/<year>", methods=["GET"])
def getGastosYear(year):
    data = readGastosYear(year)

    if data is None and normalizeYear(year) == str(date.today().year):
        # El año en curso todavía sin guardar: vacío, sin persistirlo.
        data = createDefaultGastosYear(year)
        data["gastosTipos"] = readGastosTypes()
        data["revision"] = revisiones.actual("gastos", data["year"])

    if data is None:
        return jsonify({"ok": False, "error": "Año no encontrado"}), 404

    return jsonify(data)


@gastosBp.route("/api/gastos/<year>", methods=["POST"])
def saveGastosYear(year):
    requestData = jsonBody(required=False)
    payload, error = sanitizeGastosPayload(requestData, year)

    if error:
        return jsonify({"ok": False, "error": error}), 400

    try:
        esperada = revisiones.revisionDePeticion(requestData)
    except ValueError as e:
        return jsonify({"ok": False, "error": str(e)}), 400

    try:
        nueva = writeGastosYear(year, payload, revisionEsperada=esperada)
    except revisiones.ConflictoRevision as conflicto:
        return jsonify({
            "ok": False, "conflicto": True, "revision": conflicto.actual,
            "error": "Este año ha cambiado desde otro sitio (otra pestaña, otro dispositivo o el Atajo)",
        }), 409
    return jsonify({"ok": True, "revision": nueva})


@gastosBp.route("/api/gastos/<year>", methods=["DELETE"])
def deleteGastosYear(year):
    normalizedYear = normalizeYear(year)

    if not normalizedYear:
        return jsonify({"ok": False, "error": "Año inválido"}), 400

    # El año en curso se ofrece aunque no esté guardado: borrarlo vacío no es un error.
    if not borrarAnioGastos(normalizedYear) and normalizedYear != str(date.today().year):
        return jsonify({"ok": False, "error": "Año no encontrado"}), 404

    return jsonify({"ok": True, "years": conAnioEnCurso(listGastosYears())})
