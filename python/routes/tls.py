"""Encender y apagar el HTTPS desde Ajustes, y descargar la CA para instalarla.

Endpoints y ninguna lógica: todo lo que decide algo está en `core/tls.py`, que
es lo que se puede probar sin levantar un proxy.

    GET  /api/tls            estado actual, para pintar el panel
    POST /api/tls/preparar   emitir el certificado sin encender nada todavía
    POST /api/tls            activar o desactivar
    POST /api/tls/comprobacion  levantar el puerto donde se comprueba desde el aparato
    GET  /api/tls/prueba     comprobación real del cifrado, nombre por nombre
    POST /api/tls/puerto     elegir el puerto del HTTPS (lo publica docker-update.sh)
    GET  /api/tls/puerto/prueba  si el puerto del HTTPS escucha y lleva a la aplicación
    GET  /api/tls/ca.crt     certificado raíz, para instalar en cada aparato

**Por qué preparar y activar son dos peticiones.** Porque la respuesta a activar
llega por un puerto que para entonces ya solo habla TLS: si el certificado no
estaba instalado antes, el navegador corta ahí y el usuario se queda fuera sin
haber podido descargarlo. `preparar` emite exactamente lo mismo dejando el
puerto en claro, así que la instalación ocurre con la sesión intacta y activar
pasa a ser el último paso en vez del primero.

**Por qué la descarga pide sesión** aunque un certificado raíz sea público por
definición: quien lo instala está decidiendo confiar en una autoridad para
*todos* los sitios que visite. Servirlo sin autenticar invita a que alguien
enlace a él desde fuera y consiga que se instale una CA que no es la suya.
"""

import logging

from flask import Blueprint, jsonify, make_response, request, session

from core import (
    dos_factores,
    seguridad_app,
    sesion,
    settings,
    telegram_notifier,
    tls,
    tls_aparatos,
    tls_bloqueos,
    tls_gestion,
)
from core.errors import ApiError, ValidationError

log = logging.getLogger(__name__)

tlsBp = Blueprint("tls", __name__)

# Tope de nombres. No hay un límite técnico en Caddy, pero cada nombre es un
# certificado que emitir y una entrada más en el SAN; una lista larga suele ser
# un error de pegado, no una necesidad.
MAX_NOMBRES = 20


def _estadoPublico() -> dict:
    estado = tls.leerEstado()
    proxy = tls.proxyDisponible()
    return {
        "activado": tls.httpsActivo(),
        "nombres": estado["nombres"],
        "actualizado": estado["actualizado"],
        "proxyDisponible": proxy,
        # Si ya hay CA, el panel ofrece el certificado antes de encender nada:
        # es lo que separa «instálalo con calma» de «instálalo desde el otro
        # lado del aviso que acabas de provocar». Se pregunta solo con el proxy
        # en pie porque sin él la respuesta sería que no, pero por otro motivo.
        "caDisponible": proxy and tls.caDisponible(),
        # El puerto donde vive la página de comprobación. Lo necesita el
        # frontend para armar la URL con el nombre por el que ha entrado ESTE
        # aparato, que es el único que sabe el navegador y no el servidor.
        "puertoPrueba": tls.PUERTO_HTTPS,
        # Cuando el HTTPS viene impuesto por .env (dominio público con Let's
        # Encrypt), la interfaz no debe ofrecer un interruptor que machacaría
        # esa configuración. Se lo dice al frontend en vez de dejarle adivinar.
        "gestionadoPorEntorno": _gestionadoPorEntorno(),
        # El nombre por el que ha llegado esta misma petición. Es la mejor
        # sugerencia posible para el certificado: es literalmente lo que el
        # usuario tiene escrito en la barra del navegador, y desde dentro de un
        # contenedor no hay forma de averiguar la IP de la LAN del host.
        "nombreActual": (request.host or "").split(":")[0],
        # Con qué llega relleno el campo cuando aún no hay nada guardado: el
        # nombre de la barra más la IP de la LAN, que es la que se olvida y la
        # que hace falta para entrar desde el móvil.
        "nombresSugeridos": tls.nombresSugeridos(request.host or ""),
        # El certificado que Caddy entrega a quien entra por IP (sin SNI). Solo
        # hay uno, así que una segunda IP en la lista no va a validar: el panel
        # lo avisa y propone usar esta misma IP también por la VPN del router,
        # que ya enruta hacia la LAN. Ver `tls.nombrePorDefecto()`.
        "nombrePorDefecto": tls.nombrePorDefecto(estado["nombres"]),
        "ipLan": tls.ipLan(),
        # El HTTPS va en su propio puerto. `puertoHttps` es el que Docker
        # publica ahora; el pedido, el elegido en el panel, que no se abre hasta
        # ejecutar docker-update.sh (`puertoHttpsPendiente`).
        "puertoHttps": tls.PUERTO_HTTPS,
        "puertoHttpsPedido": tls.puertoHttpsPedido(),
        "puertoHttpsPendiente": tls.puertoHttpsPendiente(),
        # El principal, que sigue en claro: adónde volver al desactivar el
        # HTTPS entrando por el puerto cifrado, que en ese momento se cierra.
        "puertoPrincipal": settings.puerto(),
        "porHttpConHttps": seguridad_app.porHttpConHttps(),
    }


def _gestionadoPorEntorno() -> bool:
    from core import settings

    return settings.httpsActivado()


def _validarNombres(nombres: list[str]) -> None:
    """Las dos condiciones que tiene que cumplir la lista para emitir con ella.

    Vale igual para preparar y para activar: el certificado que se emite es el
    mismo, y lo que se rechace en el primer paso no puede colarse en el segundo.
    """
    if not nombres:
        raise ValidationError(
            "Hace falta al menos un nombre o dirección IP: el certificado "
            "solo vale para los nombres que se declaren.",
            field="nombres",
        )
    if len(nombres) > MAX_NOMBRES:
        raise ValidationError(
            f"Demasiados nombres (máximo {MAX_NOMBRES}).", field="nombres",
        )


def _validarQueNoTeDejaFuera(nombres: list[str]) -> None:
    """No se activa el HTTPS para una lista que no cubra por dónde estás entrando.

    Es la única forma de quedarse fuera, y no puede ser lo que nadie quería: al
    saltar a `https://` por esa misma dirección, el certificado no la cubre, el
    navegador corta, y la pantalla desde la que se arregla queda justo detrás
    del aviso. Emitir un certificado que no vale para la dirección con la que
    entras no es una preferencia discutible, es el error de siempre —el que
    convierte «activar el HTTPS» en «perder el acceso»—, así que se rechaza.

    localhost y 127.0.0.1 no hace falta escribirlos: van siempre.
    """
    actual = (request.host or "").split(":")[0]
    if tls.cubre(nombres, actual):
        return

    raise ValidationError(
        f"Estás entrando por «{actual}» y el certificado no cubriría esa "
        f"dirección: al activar el HTTPS, tu propio navegador rechazaría la "
        f"conexión y esta pantalla quedaría detrás del aviso. Añade «{actual}» "
        f"a la lista y vuelve a emitir el certificado.",
        field="nombres",
    )


def _validarQueNoCambianLosNombres(nombres: list[str]) -> None:
    """Con el HTTPS ya activo, la lista de nombres no se cambia.

    El certificado, los aparatos que lo tienen instalado y el Atajo ya usan
    esos nombres: cambiarlos en caliente deja a alguno llamando a una dirección
    que el certificado no cubre. Se cambia desactivando antes el HTTPS.

    Args:
        nombres: la lista pedida, ya normalizada.

    Raises:
        ApiError: 409 si el HTTPS está activo y la lista es distinta.
    """
    if not tls.httpsActivo():
        return
    if set(nombres) != set(tls.leerEstado()["nombres"]):
        raise ApiError(
            "Con el HTTPS activo no se cambian los nombres ni las direcciones. "
            "Desactívalo antes, cambia la lista y vuelve a emitir el certificado.",
            statusCode=409,
        )


def _validarPuertoHttps(valor) -> int:
    """El puerto pedido para el HTTPS, si se puede usar.

    Args:
        valor: lo que manda la interfaz.

    Returns:
        El puerto como entero.

    Raises:
        ValidationError: fuera de rango, o igual que el principal, que ya
            ocupa el propio Caddy en claro.
    """
    puerto = tls._puertoValido(valor)
    if puerto is None:
        raise ValidationError(
            f"El puerto tiene que ser un número entre {tls.PUERTO_MIN} y {tls.PUERTO_MAX}.",
            field="puertoHttps",
        )
    if puerto == settings.puerto():
        raise ValidationError(
            f"El {puerto} ya es el principal, que sigue en http://: el HTTPS necesita uno propio.",
            field="puertoHttps",
        )
    return puerto


@tlsBp.route("/api/tls", methods=["GET"])
def getTls():
    return jsonify({"ok": True, **_estadoPublico()})


@tlsBp.route("/api/tls/preparar", methods=["POST"])
def postPreparar():
    """Emite el certificado y deja la CA lista para descargar, sin encender nada.

    Al terminar, la conexión sigue exactamente igual que estaba —mismo puerto,
    mismo esquema, misma sesión—: lo único que ha cambiado es que ya hay algo
    que instalar en el móvil y en el portátil.
    """
    if _gestionadoPorEntorno():
        raise ApiError(
            "El HTTPS está fijado por la configuración del servidor "
            "(HTTPS_ENABLED en .env). Cámbialo allí, no desde aquí.",
            statusCode=409,
        )
    if tls.httpsActivo():
        raise ApiError(
            "El HTTPS ya está activo: el certificado se descarga directamente "
            "desde este mismo panel.",
            statusCode=409,
        )

    datos = request.get_json(silent=True) or {}
    nombres = tls.normalizarNombres(datos.get("nombres"))
    _validarNombres(nombres)

    try:
        tls.preparar(nombres)
    except tls.ErrorCaddy as e:
        raise ApiError(str(e), statusCode=502) from e

    # Se guardan los nombres pero NO se enciende. Así el panel los recuerda si se
    # recarga la página entre instalar el certificado y pulsar «Activar» —que es
    # justo lo que se va a hacer, porque instalar la CA lleva a Ajustes del
    # móvil y de vuelta—, y el estado sigue diciendo la verdad: esto todavía va
    # en claro, y las cookies siguen saliendo sin `Secure`.
    tls.guardarEstado(False, nombres)

    log.info(
        "[tls] certificado preparado para %s; el HTTPS sigue sin activar",
        ", ".join(nombres),
    )

    return jsonify({"ok": True, **_estadoPublico()})


@tlsBp.route("/api/tls", methods=["POST"])
def setTls():
    if _gestionadoPorEntorno():
        raise ApiError(
            "El HTTPS está fijado por la configuración del servidor "
            "(HTTPS_ENABLED en .env). Cámbialo allí, no desde aquí.",
            statusCode=409,
        )

    datos = request.get_json(silent=True) or {}
    activar = bool(datos.get("activado"))
    nombres = tls.normalizarNombres(datos.get("nombres"))

    if activar:
        _validarNombres(nombres)
        _validarQueNoTeDejaFuera(nombres)
        _validarQueNoCambianLosNombres(nombres)

    try:
        tls.aplicar(activar, nombres)
    except tls.ErrorCaddy as e:
        # 502 y no 500: el fallo es del proxy, no de esta aplicación, y el
        # mensaje ya dice qué mirar.
        raise ApiError(str(e), statusCode=502) from e

    # Solo se guarda si Caddy ha aceptado la configuración. Al revés, un estado
    # que dijera «HTTPS activo» sobre un proxy sirviendo en claro haría que las
    # cookies salieran con `Secure` y nadie pudiera iniciar sesión.
    estado = tls.guardarEstado(activar, nombres)

    # Las banderas de la cookie se leen de app.config en cada respuesta, así que
    # actualizarlas aquí surte efecto inmediato: la propia respuesta a esta
    # petición ya sale con la política nueva, sin reiniciar nada.
    from flask import current_app

    seguridad_app.aplicarConfiguracionSesion(current_app)

    log.info(
        "[tls] HTTPS %s desde Ajustes para %s",
        "activado" if activar else "desactivado",
        ", ".join(nombres) or "(sin nombres)",
    )

    return jsonify({"ok": True, **_estadoPublico(), "estado": estado})


@tlsBp.route("/api/tls/comprobacion", methods=["POST"])
def postComprobacion():
    """Deja en pie el puerto de comprobación, para que se pueda abrir desde aquí.

    Hace falta porque ese sitio no sobrevive a un reinicio: al arrancar se
    reaplica el estado guardado, y con el HTTPS apagado ahí no hay ningún TLS.
    Sin esto, «Probar en este aparato» lleva a una conexión rechazada, que es el
    peor mensaje posible: parece que el certificado está mal cuando lo que pasa
    es que no hay nada escuchando, y manda a revisar lo que no toca.

    Con el HTTPS ya activo no hay nada que levantar: el sitio de comprobación va
    en la misma configuración que sirve la aplicación.
    """
    if tls.httpsActivo():
        return jsonify({"ok": True, "listo": True, "puerto": tls.PUERTO_HTTPS})

    estado = tls.leerEstado()
    if not estado["nombres"]:
        raise ApiError(
            "Todavía no hay ningún certificado que comprobar. Pulsa «Emitir el "
            "certificado».",
            statusCode=409,
        )

    try:
        if not tls.sitioDePruebaLevantado():
            tls.aplicar(False, estado["nombres"], preparando=True)
    except tls.ErrorCaddy as e:
        raise ApiError(str(e), statusCode=502) from e

    return jsonify({"ok": True, "listo": True, "puerto": tls.PUERTO_HTTPS})


@tlsBp.route("/api/tls/prueba", methods=["GET"])
def getPrueba():
    """¿Está el cifrado como el usuario cree que está?

    Vale en los dos estados: con el HTTPS puesto comprueba el puerto de siempre
    y, antes de encenderlo, el de preparación, que sirve el mismo certificado.
    Eso convierte la comprobación en algo que se puede hacer **antes** de
    apostarse la sesión, en vez de en un diagnóstico póstumo.

    No devuelve error aunque la comprobación salga mal: que un nombre no esté
    cubierto es un resultado, no un fallo de la petición, y la interfaz necesita
    pintarlo entero (qué nombre falla y por qué) en vez de un 500 sin detalle.
    Solo el proxy caído o la CA ausente llenan `error`, y también con 200.
    """
    return jsonify({"ok": True, "puertoPrueba": tls.PUERTO_HTTPS, **tls.probar()})


@tlsBp.route("/api/tls/puerto", methods=["POST"])
def postPuertoHttps():
    """Guarda el puerto elegido para el HTTPS.

    No lo abre: Docker solo publica puertos al crear el contenedor, así que el
    cambio se aplica al ejecutar ./docker-update.sh, que lo lee de estado.json.
    La respuesta lo dice con `puertoHttpsPendiente`.
    """
    if _gestionadoPorEntorno():
        raise ApiError(
            "El HTTPS está fijado por la configuración del servidor "
            "(HTTPS_ENABLED en .env). Cámbialo allí, no desde aquí.",
            statusCode=409,
        )
    if tls.httpsActivo():
        # Con el HTTPS puesto, los aparatos y el Atajo ya apuntan a este puerto:
        # cambiarlo los dejaría llamando a uno que desaparece al actualizar.
        raise ApiError(
            "Con el HTTPS activo el puerto no se puede cambiar. Desactívalo antes "
            "y elige otro.",
            statusCode=409,
        )
    datos = request.get_json(silent=True) or {}
    puerto = _validarPuertoHttps(datos.get("puertoHttps"))
    tls.guardarPuertoHttps(puerto)
    log.info("[tls] Puerto del HTTPS elegido: %d (publicado ahora: %d)", puerto, tls.PUERTO_HTTPS)
    return jsonify({"ok": True, **_estadoPublico()})


@tlsBp.route("/api/tls/puerto/prueba", methods=["GET"])
def getPruebaPuertoHttps():
    """¿Está abierto el puerto del HTTPS y lleva a la aplicación?

    Como `/api/tls/prueba`, siempre 200: que esté cerrado es un resultado (y
    con el HTTPS apagado, el esperado), no un fallo de la petición.
    """
    return jsonify({"ok": True, **tls.probarPuertoHttps()})


def _registrando() -> bool:
    """¿Se están apuntando los aparatos que entran por HTTPS?

    Hace falta un proxy declarado: sin él, ni `request.is_secure` ni las
    cabeceras del handshake son de fiar (ver `core/tls_aparatos.py`).
    """
    return bool(settings.proxySaltos()) and tls.httpsActivo()


@tlsBp.after_app_request
def anotarAparatoTls(respuesta):
    """Apunta el aparato de cada petición que llega cifrada.

    En `after_app_request` y no en un `before_request` para saber ya si la
    petición traía sesión, y porque así ni un fallo al guardar ni el bloqueo
    del fichero retrasan el trabajo de la propia petición. Corre para todas las
    rutas de la aplicación, no solo las de este blueprint.
    """
    if not (settings.proxySaltos() and request.is_secure):
        return respuesta
    try:
        datos = tls_aparatos.datosDePeticion(
            request.remote_addr or "",
            request.headers.get("User-Agent", ""),
            request.headers,
            bool(session.get("logged_in")),
            # Con el HTTPS de .env el proxy no es el nuestro: nadie garantiza
            # que limpie las X-Tls-* que mande el cliente.
            fiarseDelProxy=not _gestionadoPorEntorno(),
            sid=session.get(sesion.SID),
        )
        tls_aparatos.anotar(datos)
    except (OSError, ValueError) as e:
        # Es una lista informativa: que no se pueda apuntar no puede convertir
        # la respuesta en un 500.
        log.warning("[tls] No se ha podido apuntar el aparato: %s", e)
    return respuesta


@tlsBp.route("/api/tls/certificados", methods=["GET"])
def getCertificados():
    """CA interna y certificados que sirve el proxy para cada nombre.

    Como `/api/tls/prueba`, siempre 200: que aún no haya CA o que un nombre no
    valide es un resultado que la interfaz pinta, no un fallo de la petición.
    """
    return jsonify({"ok": True, **tls.inventarioCertificados()})


# Endpoints a los que no se aplica el bloqueo por IP. Solo el de salud: no
# devuelve datos, y es lo que mira el healthcheck de Docker. Si una IP de la red
# de Compose acabase en la lista, sin esto el contenedor se reiniciaría en bucle.
_LIBRES_DE_BLOQUEO = frozenset({"salud.getHealth"})


@tlsBp.before_app_request
def rechazarIpBloqueada():
    """403 a todo lo que llegue de una IP bloqueada en Ajustes › HTTPS.

    Se aplica a toda la aplicación, login incluido, y por los dos puertos: el
    aparato bloqueado no puede volver a entrar por el puerto en claro. La IP es
    la de ProxyFix, la misma con la que se cuentan los intentos de login.
    """
    if request.endpoint in _LIBRES_DE_BLOQUEO:
        return None
    if not tls_bloqueos.estaBloqueada(request.remote_addr):
        return None
    log.info("[tls] Petición rechazada de la IP bloqueada %s: %s %s",
             request.remote_addr, request.method, request.path)
    if request.path.startswith("/api/") or request.is_json:
        return jsonify({"ok": False, "error": "Acceso bloqueado desde esta dirección."}), 403
    return make_response("Acceso bloqueado desde esta dirección.", 403, {"Content-Type": "text/plain; charset=utf-8"})


def _estadoAparatos() -> dict:
    """Lo que necesita el panel de aparatos para pintarse y ofrecer las acciones."""
    return {
        "registrando": _registrando(),
        "maximo": tls_aparatos.MAX_APARATOS,
        "aparatos": tls_aparatos.listar(),
        "bloqueadas": tls_bloqueos.lista(),
        # El panel no ofrece bloquear la IP propia; el servidor lo rechaza igual.
        "ipActual": tls_bloqueos.normalizarIp(request.remote_addr),
        # Para pedir el código de Telegram de entrada, en vez de descubrirlo con
        # un 403 después de escribir la contraseña.
        "dosFactores": dos_factores.activa(),
    }


@tlsBp.route("/api/tls/aparatos", methods=["GET"])
def getAparatos():
    """Aparatos que han entrado por el puerto HTTPS, del más reciente al más antiguo."""
    return jsonify({"ok": True, **_estadoAparatos()})


@tlsBp.route("/api/tls/aparatos", methods=["DELETE"])
def deleteAparatos():
    """Vacía la lista de aparatos. No echa a nadie: solo olvida quién entró."""
    if not tls_aparatos.olvidar():
        raise ApiError("No se ha podido vaciar la lista de aparatos.", statusCode=500)
    log.info("[tls] Lista de aparatos vaciada desde Ajustes")
    return jsonify({"ok": True, **_estadoAparatos()})


# ── Gestión con verificación ──────────────────────────────────────────────────
# Cerrar la sesión de otro aparato y bloquear o desbloquear una IP piden lo
# mismo que desactivar la 2FA: la contraseña actual y, si la 2FA está activa,
# un código enviado por Telegram o la frase de recuperación. Una cookie robada
# no basta para echar al dueño ni para desbloquearse a sí misma. Los fallos
# cuentan en el mismo contador por IP que el login.

_RETO_TLS = "reto2faTls"


def _pedirVerificacion(mensaje: str):
    """403 con `requiereVerificacion`, para que el panel pida lo que falta."""
    return jsonify({
        "ok": False,
        "requiereVerificacion": True,
        "dosFactores": dos_factores.activa(),
        "error": mensaje,
    }), 403


def _verificarIdentidad(datos: dict):
    """Contraseña actual y, con 2FA, código o frase. None si todo es correcto.

    Comprueba primero que vienen todos los datos y solo después los valida:
    así una petición incompleta no gasta un intento de contraseña.

    Args:
        datos: Cuerpo de la petición.

    Returns:
        None, o la respuesta de error con su estado.
    """
    # Importado aquí, como en routes/wallets.py: auth importa medio servidor.
    from routes import auth

    bloqueado = auth._rechazarSiBloqueado()
    if bloqueado:
        return bloqueado

    contrasena = auth._texto(datos.get("currentPassword"))
    codigo = auth._texto(datos.get("codigo")).strip()
    frase = auth._texto(datos.get("frase")).strip()
    conDosFactores = dos_factores.activa()
    if not contrasena:
        return _pedirVerificacion("Confirma la acción con tu contraseña actual.")
    if conDosFactores and not (codigo or frase):
        return _pedirVerificacion(
            "Con la verificación en dos pasos activa, confirma también con el código que se envía "
            "por Telegram o con la frase de recuperación."
        )

    rechazo = auth._comprobarContrasenaActual(contrasena, "gestionar los aparatos del HTTPS")
    if rechazo:
        return rechazo

    ip = auth._clientIp()
    if conDosFactores:
        if frase:
            if not dos_factores.fraseGuardadaCoincide(frase):
                auth._falloSegundoPaso(ip, "Frase de recuperación")
                return auth._errorJson("La frase de recuperación no es correcta")
        else:
            try:
                dos_factores.comprobarCodigo(session.get(_RETO_TLS, ""), "tls", codigo)
            except dos_factores.CodigoIncorrecto:
                auth._falloSegundoPaso(ip, "Código")
                return auth._errorJson("Código incorrecto")
            except dos_factores.RetoInvalido as error:
                session.pop(_RETO_TLS, None)
                return auth._errorJson(f"{error} Pide otro código.")
        session.pop(_RETO_TLS, None)

    auth._clearFailures(ip)
    return None


@tlsBp.route("/api/tls/gestion/codigo", methods=["POST"])
def postCodigoGestion():
    """Manda por Telegram el código que autoriza gestionar aparatos.

    Si ya hay uno pendiente lo reenvía, respetando la espera entre envíos.
    """
    from routes import auth

    if not dos_factores.activa():
        return auth._errorJson("La verificación en dos pasos no está activada: basta con la contraseña.")
    retoId = session.get(_RETO_TLS, "")
    try:
        enviado = dos_factores.reenviar(retoId, "tls")
    except dos_factores.EsperaReenvio as espera:
        respuesta, estado = auth._errorJson(str(espera), 429)
        respuesta.headers["Retry-After"] = str(espera.segundos)
        return respuesta, estado
    except dos_factores.RetoInvalido:
        retoId, enviado = dos_factores.crearReto("tls")
        session[_RETO_TLS] = retoId
    if not enviado:
        return auth._errorJson("No se pudo enviar el código por Telegram. Usa la frase de recuperación.", 502)
    return jsonify({"ok": True})


@tlsBp.route("/api/tls/gestion", methods=["POST"])
def postGestion():
    """Cierra la sesión de un aparato, o bloquea o desbloquea una IP.

    Cuerpo: `accion` (`cerrarSesion`, `bloquear`, `desbloquear`), `objetivo`
    (el id del aparato o la IP), `currentPassword` y, con 2FA, `codigo` o
    `frase`. Lo que se puede rechazar sin credenciales (por ejemplo, bloquear
    la IP propia) se rechaza antes de pedirlas.
    """
    from routes import auth

    datos = auth._cuerpoDict()
    accion = auth._texto(datos.get("accion"))
    objetivo = auth._texto(datos.get("objetivo")).strip()[:100]
    contexto = tls_gestion.Contexto(ipActual=request.remote_addr, sidActual=session.get(sesion.SID))

    try:
        tls_gestion.comprobar(accion, objetivo, contexto)
    except tls_gestion.GestionRechazada as e:
        return auth._errorJson(str(e), e.estado)

    rechazo = _verificarIdentidad(datos)
    if rechazo:
        return rechazo

    try:
        resultado = tls_gestion.ejecutar(accion, objetivo, contexto)
    except tls_gestion.GestionRechazada as e:
        return auth._errorJson(str(e), e.estado)

    ip = auth._clientIp()
    log.warning("[tls] %s (pedido desde %s)", resultado.aviso, ip)
    telegram_notifier.notificar(
        "seguridad", f"{resultado.aviso} Pedido desde {ip}.", gravedad=telegram_notifier.AVISO,
    )
    return jsonify({"ok": True, "mensaje": resultado.mensaje, **_estadoAparatos()})


@tlsBp.route("/api/tls/ca.crt", methods=["GET"])
def getCa():
    """Certificado raíz en PEM, como descarga.

    El tipo es `application/x-x509-ca-cert` porque es el que hace que iOS ofrezca
    instalarlo como perfil en vez de enseñarlo como texto. En Android y en
    escritorio da igual: lo que manda es la extensión `.crt` del nombre.
    """
    try:
        pem = tls.raizDeLaCa()
    except tls.ErrorCaddy as e:
        raise ApiError(str(e), statusCode=502) from e

    respuesta = make_response(pem)
    respuesta.headers["Content-Type"] = "application/x-x509-ca-cert"
    respuesta.headers["Content-Disposition"] = 'attachment; filename="PorfolioManager-CA.crt"'
    respuesta.headers["Cache-Control"] = "no-store"
    return respuesta
