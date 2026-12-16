"""HTTPS gobernado desde Ajustes, con Caddy delante como quien termina el TLS.

**Por qué no lo hace la propia aplicación.** Gunicorn sabe servir TLS, pero lee
el certificado al arrancar: activar el HTTPS desde la interfaz obligaría a
reiniciar el contenedor en mitad de la petición que lo activa. Y generar los
certificados a mano trae detrás toda la cola: renovarlos antes de que caduquen
(iOS rechaza los de más de 398 días), volver a emitirlos cuando cambia una IP,
y una CA propia que mantener. Caddy ya hace las tres cosas.

**Por qué no se arranca Caddy desde aquí.** Sería `docker compose up` desde
dentro del contenedor, y eso exige montarle el socket de Docker a la
aplicación: cualquier fallo de esta pasaría a ser root en el host. Un agujero
peor que el que veníamos a tapar. Así que Caddy está **siempre levantado** y lo
que hace este módulo es *reconfigurarlo en caliente* por su API de admin, que
vive en la red interna de Compose y no se publica al host.

El flujo completo de activar el HTTPS son **dos pulsaciones**, y ahí está el
motivo de casi todo lo que sigue: emitir el certificado y encender el TLS no
pueden ser la misma. Si lo fueran, al volver la respuesta el puerto ya solo
hablaría TLS con un certificado que el aparato todavía no reconoce; el navegador
corta ahí, y corta justo antes de que diera tiempo a descargar lo único que le
habría dejado entrar.

    1. Preparar ──POST /load (claro + página de prueba en PUERTO_HTTPS)─> caddy:2019
                                              └─ emite el certificado y crea la CA
       Ajustes  ──GET /pki/ca/local─────────> raíz de la CA, se instala en cada aparato
                                              (la conexión sigue en claro y por el
                                               mismo puerto: no se ha movido nada)

    2. Activar  ──POST /load (text/caddyfile)─> caddy:2019
                                              └─ abre el HTTPS en PUERTO_HTTPS; el
                                                 principal sigue en claro

**Dónde vive el estado.** En `data/tls/estado.json`, no en config.ini: es una
decisión del usuario tomada desde la interfaz, y config.ini está versionado y se
sobrescribe en cada `git pull`. `[server] https_activado` sigue existiendo como
override de despliegue —para el caso de un dominio público con Let's Encrypt,
que se configura por .env— y cuando está puesto manda sobre el fichero.

**Dos puertos.** El principal (`[server] port`, 5080 de fábrica) sirve siempre en
claro, también con el HTTPS activo: así un certificado que deja de valer no deja
a nadie fuera. El HTTPS va en su propio puerto (`PUERTO_HTTPS`, 5443 de
fábrica), que se elige en Ajustes y publica docker-update.sh. Antes de activarlo,
ese puerto sirve solo la página de prueba. Por el puerto en
claro la sesión es aparte (cookies con sufijo `_http`, ver `seguridad_app`).
"""

import http.client
import ipaddress
import json
import logging
import os
import re
import socket
import ssl
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import UTC, datetime

from cryptography import x509
from cryptography.hazmat.primitives import hashes
from cryptography.x509.oid import NameOID

from core import paths, settings
from core.escritura import escribirJsonAtomico

log = logging.getLogger(__name__)

# Directorio propio y no data/JSON/: ahí viven las preferencias de la interfaz,
# que se exportan e importan con el portfolio. Esto es configuración de la
# máquina —qué nombres tiene este servidor— y no debe viajar en un export.
TLS_DIR = paths.DATA_DIR / "tls"
ESTADO_FILE = TLS_DIR / "estado.json"

# Dirección de la API de admin de Caddy dentro de la red de Compose. No se
# publica al host en ningún caso: quien la alcanza puede reconfigurar el proxy
# entero, así que el único que debe verla es este contenedor.
CADDY_ADMIN = os.environ.get("CADDY_ADMIN_URL", "http://caddy:2019").rstrip("/")

# Corto a propósito. Estas llamadas ocurren dentro de una petición del navegador
# y Caddy está a un salto de red; si no contesta en unos segundos, lo que hay es
# un problema, no lentitud.
TIMEOUT = 10

# El identificador que Caddy da a su CA interna. Es fijo.
CA_INTERNA = "local"

# Puerto en el que se sirve el HTTPS, aparte del principal. El principal sigue
# siempre en claro: si el certificado deja de valer (volumen de Caddy borrado,
# un aparato que deja de fiarse), por ahí se sigue entrando como siempre.
#
# Este es el puerto que Docker publica AHORA (`CADDY_HTTPS_PORT`). El que se
# elige en Ajustes se guarda en estado.json y lo publica docker-update.sh al
# ejecutarse: Docker solo abre puertos al crear el contenedor, y recrearlo desde
# aquí exigiría montar el socket de Docker, que es ser root en el host.
#
# Antes de activar, este mismo puerto sirve solo la página de prueba con el
# certificado ya emitido: así «Comprobar en este aparato» pregunta por el mismo
# puerto que se va a usar, y no hace falta publicar otro.
PUERTO_HTTPS_POR_DEFECTO = 5443
try:
    PUERTO_HTTPS = int(os.environ.get("CADDY_HTTPS_PORT") or PUERTO_HTTPS_POR_DEFECTO)
except ValueError:
    PUERTO_HTTPS = PUERTO_HTTPS_POR_DEFECTO

# Por debajo de 1024 el contenedor necesitaría privilegios para escuchar.
PUERTO_MIN = 1024
PUERTO_MAX = 65535

# Reintentos al arrancar, solo para la convergencia inicial. Suman 8 segundos en
# el peor caso; el arranque de gunicorn tiene 120 s de margen.
_REINTENTOS_ARRANQUE = 5
_ESPERA_REINTENTO = 2

# `puertoHttps` a None: no se ha elegido ninguno y vale el publicado.
_ESTADO_POR_DEFECTO = {"activado": False, "nombres": [], "actualizado": None, "puertoHttps": None}


# ── Estado ────────────────────────────────────────────────────────────────────

def leerEstado() -> dict:
    """Estado guardado, o los valores por defecto si aún no hay fichero.

    Nunca lanza: esto lo consulta `seguridad_app` en cada respuesta para decidir
    si la cookie lleva `Secure`, y un JSON corrupto no puede tumbar la
    aplicación entera. Un fichero ilegible se trata como «HTTPS desactivado»,
    que es el estado que siempre funciona.
    """
    try:
        datos = json.loads(ESTADO_FILE.read_text("utf-8"))
    except FileNotFoundError:
        return dict(_ESTADO_POR_DEFECTO)
    except (OSError, ValueError) as e:
        log.warning("[tls] estado.json ilegible (%s); se asume HTTPS desactivado", e)
        return dict(_ESTADO_POR_DEFECTO)

    if not isinstance(datos, dict):
        return dict(_ESTADO_POR_DEFECTO)

    return {
        "activado": bool(datos.get("activado")),
        "nombres": [str(n) for n in datos.get("nombres", []) if str(n).strip()],
        "actualizado": datos.get("actualizado"),
        # Un valor raro (editado a mano) se ignora: vale el puerto publicado.
        "puertoHttps": _puertoValido(datos.get("puertoHttps")),
    }


def _puertoValido(valor) -> int | None:
    """El puerto como entero si está en rango, o None.

    Args:
        valor: lo que haya en el JSON o llegue de la interfaz.

    Returns:
        El puerto, o None si no es un entero entre PUERTO_MIN y PUERTO_MAX.
    """
    if isinstance(valor, bool):
        return None
    try:
        puerto = int(valor)
    except (TypeError, ValueError):
        return None
    return puerto if PUERTO_MIN <= puerto <= PUERTO_MAX else None


def _escribir(estado: dict) -> dict:
    # Escritura atómica: un corte de corriente a medias dejaría un JSON truncado,
    # y este fichero decide si las cookies salen con Secure. Temporal único por
    # proceso e hilo (core.escritura), no un `.json.tmp` fijo.
    escribirJsonAtomico(ESTADO_FILE, estado)
    return estado


def guardarEstado(activado: bool, nombres: list[str]) -> dict:
    """Guarda si el HTTPS está activo y para qué nombres, de forma atómica.

    Conserva el puerto elegido: emitir, activar o desactivar no lo tocan.

    Args:
        activado: si Caddy sirve el HTTPS.
        nombres: direcciones que cubre el certificado.

    Returns:
        El estado tal y como ha quedado escrito.
    """
    return _escribir({
        "activado": bool(activado),
        "nombres": list(nombres),
        "actualizado": datetime.now(UTC).isoformat(timespec="seconds"),
        "puertoHttps": leerEstado()["puertoHttps"],
    })


def guardarPuertoHttps(puerto: int) -> dict:
    """Guarda el puerto elegido para el HTTPS.

    No lo abre: lo publica docker-update.sh la próxima vez que se ejecute,
    leyéndolo de estado.json. Hasta entonces sigue valiendo `PUERTO_HTTPS`.

    Args:
        puerto: el puerto pedido, ya validado por quien llama.

    Returns:
        El estado tal y como ha quedado escrito.
    """
    estado = leerEstado()
    estado["puertoHttps"] = int(puerto)
    estado["actualizado"] = datetime.now(UTC).isoformat(timespec="seconds")
    return _escribir(estado)


def puertoHttpsPedido() -> int:
    """El puerto que se ha elegido para el HTTPS, o el publicado si no hay elección.

    Returns:
        El puerto que estará publicado tras el próximo docker-update.sh.
    """
    return leerEstado()["puertoHttps"] or PUERTO_HTTPS


def puertoHttpsPendiente() -> bool:
    """¿Se ha elegido un puerto que Docker todavía no publica?

    Returns:
        True hasta que docker-update.sh recree el proxy con el puerto nuevo.
    """
    return puertoHttpsPedido() != PUERTO_HTTPS


def httpsActivo() -> bool:
    """¿Se está sirviendo por HTTPS ahora mismo?

    Es la pregunta que hacen las cookies (`Secure`) y la cabecera HSTS. El
    override de despliegue gana al fichero: quien pone `HTTPS_ENABLED=true` en
    .env tiene un proxy propio delante (o el Caddy con dominio público y Let's
    Encrypt) y no pasa por esta interfaz.
    """
    return settings.httpsActivado() or leerEstado()["activado"]


def conviveConHttp() -> bool:
    """¿Se sirven a la vez HTTP (puerto principal) y HTTPS (`PUERTO_HTTPS`)?

    Es lo que pasa siempre con el HTTPS gestionado desde Ajustes y con nombres,
    que es cuando `construirCaddyfile` monta de verdad el TLS. Con
    `HTTPS_ENABLED` en .env el proxy es ajeno y solo hay HTTPS.

    Returns:
        True si el puerto principal sigue en claro junto al HTTPS.
    """
    if settings.httpsActivado():
        return False
    estado = leerEstado()
    return estado["activado"] and bool(estado["nombres"])


# ── Nombres ───────────────────────────────────────────────────────────────────

def normalizarNombres(nombres) -> list[str]:
    """Limpia la lista que llega de la interfaz y quita duplicados.

    Los nombres importan más de lo que parece: el certificado solo vale para los
    que se declaren aquí. Entrar por una IP que no esté en la lista da un aviso
    del navegador aunque la CA esté instalada, porque el nombre no coincide.
    """
    limpios = []
    for bruto in nombres or []:
        nombre = str(bruto).strip().lower().rstrip(".")
        # Se acepta que peguen una URL entera: es lo que tiene el usuario en la
        # barra del navegador, y exigirle que la desmonte solo genera errores.
        for prefijo in ("https://", "http://"):
            if nombre.startswith(prefijo):
                nombre = nombre[len(prefijo):]
        nombre = nombre.split("/")[0]
        # El puerto lo pone la configuración, no el usuario: dejarlo aquí haría
        # que Caddy montase un sitio en un puerto que no está publicado.
        if nombre.count(":") == 1:
            nombre = nombre.split(":")[0]
        nombre = nombre.strip("[]")
        # Lista blanca y no negra: el nombre acaba escrito tal cual en el
        # Caddyfile, y filtrar solo espacios, comillas y llaves dejaba pasar
        # saltos de línea, «#» y cualquier otra cosa que Caddy interprete.
        if not _esNombreValido(nombre):
            continue
        if nombre not in limpios:
            limpios.append(nombre)
    return limpios


# Etiquetas de un nombre de host (letras, dígitos y guion; el guion bajo se
# admite porque hay nombres de LAN que lo usan), opcionalmente con un comodín
# delante («*.casa.lan»), que Caddy entiende.
_RE_NOMBRE_HOST = re.compile(
    r"^(\*\.)?(?=.{1,253}$)[a-z0-9_](?:[a-z0-9_-]{0,61}[a-z0-9_])?(?:\.[a-z0-9_](?:[a-z0-9_-]{0,61}[a-z0-9_])?)*$"
)


def _esNombreValido(nombre: str) -> bool:
    """Una IP (v4 o v6) o un nombre de host bien formado."""
    if not nombre:
        return False
    try:
        ipaddress.ip_address(nombre)
        return True
    except ValueError:
        return bool(_RE_NOMBRE_HOST.match(nombre))


def cubre(nombres: list[str], nombre: str) -> bool:
    """¿Serviría el certificado emitido para `nombres` a quien entre por `nombre`?

    Cuenta con que localhost y 127.0.0.1 van siempre en el certificado, así que
    la respuesta es la misma que dará el navegador. Sin nombre que comprobar
    devuelve `True`: no hay nada que objetar, no es que esté cubierto.
    """
    objetivo = normalizarNombres([nombre])
    if not objetivo:
        return True
    return objetivo[0] in _conLocalhost(normalizarNombres(nombres))


def nombresSugeridos(hostActual: str = "") -> list[str]:
    """Con qué nombres llega relleno el campo del certificado.

    Este campo es donde se falla, y se falla en silencio: el certificado solo
    vale para lo que se declare, así que quien activa el HTTPS entrando por
    `localhost` se queda con uno que no cubre la IP por la que entra desde el
    móvil. El navegador sigue avisando, la CA ya está instalada y no hay nada
    que sugiera que lo que falta es una línea en esta lista.

    Se juntan las dos únicas pistas fiables: el nombre por el que ha llegado
    esta petición —lo que el usuario tiene escrito en la barra— y la IP de la
    LAN del servidor. La segunda no se puede averiguar desde dentro del
    contenedor (ahí solo se ve la red de Compose), así que la pone
    `docker-up.sh`, que sí corre en el host, en PORTFOLIO_LAN_IP.
    """
    return normalizarNombres([hostActual, os.environ.get("PORTFOLIO_LAN_IP", "")])


# ── Configuración de Caddy ────────────────────────────────────────────────────

def _conLocalhost(nombres: list[str]) -> list[str]:
    """La lista del usuario más localhost y 127.0.0.1, que van SIEMPRE.

    Caddy rechaza la conexión si el nombre pedido no tiene sitio, y por
    localhost entran dos cosas que no se ven: el healthcheck del contenedor y la
    comprobación de docker-update.sh, que al fallar da la actualización por mala
    y vuelve atrás sola. No añaden riesgo: solo valen desde el propio host.
    """
    efectivos = list(nombres)
    for fijo in ("localhost", "127.0.0.1"):
        if fijo not in efectivos:
            efectivos.append(fijo)
    return efectivos


# Lo que contesta el sitio de comprobación. Va dentro de un token entrecomillado
# del Caddyfile, así que aquí no puede haber ni comillas dobles ni llaves: las
# primeras cerrarían el token y las segundas serían marcadores de Caddy. De ahí
# las comillas simples en los atributos y el CSS en línea.
_PAGINA_PRUEBA = (
    "<!doctype html><html lang='es'><head><meta charset='utf-8'>"
    "<meta name='viewport' content='width=device-width,initial-scale=1'>"
    "<title>El certificado funciona</title></head>"
    "<body style='font-family:system-ui,sans-serif;max-width:32em;margin:12vh auto;"
    "padding:0 1.5em;line-height:1.6;color:#1a1a1a;background:#fff'>"
    "<h1 style='font-size:1.35em;margin-bottom:.6em'>El certificado funciona en este aparato</h1>"
    "<p>Est&aacute;s viendo esta p&aacute;gina cifrada y sin ning&uacute;n aviso del navegador, "
    "as&iacute; que la autoridad de tu servidor est&aacute; instalada y es de "
    "confianza aqu&iacute;.</p>"
    "<p>Cierra esta pesta&ntilde;a y activa el HTTPS con tranquilidad: "
    "es el mismo certificado.</p>"
    "</body></html>"
)


def _sitioDePrueba(nombres: list[str]) -> str:
    """Un HTTPS con el mismo certificado, en un puerto aparte, que solo dice que
    funciona.

    Existe para poder contestar desde el propio aparato la única pregunta que no
    se puede contestar desde el servidor: **¿se fía este móvil del certificado?**
    Eso no lo sabe nadie más que el móvil, y la forma de preguntárselo sin
    apostarse la sesión es darle un TLS que no sea el de la puerta principal.

    No hace `reverse_proxy` a nada: no es una segunda entrada a la aplicación,
    solo una página fija. Si el navegador la abre sin protestar, el certificado
    está bien instalado ahí; si protesta, protestaría igual con el HTTPS puesto,
    y esto se ha averiguado sin haberlo puesto.
    """
    sitios = ", ".join(f"https://{n}:{PUERTO_HTTPS}" for n in nombres)
    return (
        f"{sitios} {{\n"
        "\ttls internal\n"
        '\theader Content-Type "text/html; charset=utf-8"\n'
        # Para que el panel pueda pedir esta página con fetch y enterarse de si
        # el navegador se ha fiado. Sin la cabecera la respuesta llega opaca, y
        # entonces «no se fía» y «no llega» se confunden. Lo que se expone es
        # una frase fija: no hay nada que un origen ajeno pueda sacar de aquí.
        '\theader Access-Control-Allow-Origin "*"\n'
        f'\trespond "{_PAGINA_PRUEBA}" 200\n'
        "}\n"
    )


def ipLan() -> str | None:
    """IP del servidor en la LAN, tal como la calcula docker-up.sh en el host.

    Returns:
        La IP normalizada, o None si la variable no está o no es válida.
    """
    normalizada = normalizarNombres([os.environ.get("PORTFOLIO_LAN_IP", "")])
    return normalizada[0] if normalizada else None


def nombrePorDefecto(nombres: list[str]) -> str | None:
    """Nombre cuyo certificado se entrega cuando el cliente no dice cuál quiere.

    Quien entra por IP (`https://192.168.1.50:5000`) no manda SNI: el estándar
    lo prohíbe para direcciones IP. Caddy busca entonces el certificado por la IP
    local de la conexión, y dentro de Docker esa es la del contenedor (172.x),
    no la de la LAN que se escribió en Ajustes, así que corta el handshake con
    «no certificate available». Se prefiere la IP de la LAN que pone
    docker-up.sh porque es justo por la que entran el móvil y el portátil; si no
    está en la lista, la primera IP; y si no hay ninguna, el primer nombre.

    Args:
        nombres: Nombres declarados por el usuario, ya normalizados.

    Returns:
        El nombre elegido, o None si la lista está vacía.

    Example:
        >>> nombrePorDefecto(["portfolio.casa", "192.168.1.50"])
        '192.168.1.50'
    """
    if not nombres:
        return None

    direccionLan = ipLan()
    if direccionLan and direccionLan in nombres:
        return direccionLan

    for nombre in nombres:
        try:
            ipaddress.ip_address(nombre)
            return nombre
        except ValueError:
            continue
    return nombres[0]


def _opcionesTlsGlobales(nombres: list[str]) -> str:
    """Opciones globales que solo tienen sentido cuando Caddy sirve TLS.

    - `default_sni`: certificado para clientes sin SNI (entradas por IP). Ver
      `nombrePorDefecto()`.
    - `fallback_sni`: certificado para un SNI que no tiene sitio. El vigilante
      sondea `https://caddy:<puerto>` y `caddy` no está en el certificado; sin
      esto el handshake fallaba, el reintento en `http://` lo rechaza un puerto
      que solo habla TLS, y avisaba por Telegram de una caída que no existía.
      Solo cambia qué certificado se presenta: el navegador sigue validando el
      nombre, así que no amplía a qué nombres sirve el HTTPS.
    - `skip_install_trust`: Caddy intenta meter su CA en el almacén del propio
      contenedor, que no la usa nadie, y al no encontrar `certutil` ni Java
      llena el log de avisos que parecen fallos de instalación del
      certificado. La CA se instala en los aparatos, desde Ajustes.

    Args:
        nombres: Nombres declarados por el usuario, ya normalizados.

    Returns:
        Líneas tabuladas para el bloque global del Caddyfile.
    """
    lineas = "\tskip_install_trust\n"
    porDefecto = nombrePorDefecto(nombres)
    if porDefecto:
        lineas += f"\tdefault_sni {porDefecto}\n\tfallback_sni {porDefecto}\n"
    return lineas


# Cabeceras con las que Caddy pasa a la aplicación los datos del handshake, y el
# placeholder de Caddy del que sale cada una. Se definen aquí, junto al
# Caddyfile que las monta, y `core/tls_aparatos.py` las lee de aquí: si los dos
# lados tuvieran su propia lista, renombrar una dejaría la otra leyendo vacío.
CABECERAS_TLS = {
    "versionTls": ("X-Tls-Version", "http.request.tls.version"),
    "cifrado": ("X-Tls-Cipher", "http.request.tls.cipher_suite"),
    "sni": ("X-Tls-Server-Name", "http.request.tls.server_name"),
    "alpn": ("X-Tls-Proto", "http.request.tls.proto"),
}


# Segundos que Caddy guarda una conexión ociosa con la aplicación. Tiene que ser
# menor que `[gunicorn] keep_alive` (5 s): con los 2 minutos que trae Caddy por
# defecto, reutilizaba conexiones que gunicorn estaba cerrando, y los POST, que
# no se reintentan solos, acababan en 502. El Caddyfile de arranque lleva el mismo
# valor.
KEEPALIVE_PROXY = 3

_TRANSPORTE_PROXY = f"\t\ttransport http {{\n\t\t\tkeepalive {KEEPALIVE_PROXY}s\n\t\t}}\n"


def _proxyConDatosTls(puerto: int) -> str:
    """Bloque `reverse_proxy` del sitio cifrado, con los datos del handshake.

    Args:
        puerto: Puerto de la aplicación dentro de la red de Compose.

    Returns:
        Líneas tabuladas listas para ir dentro del bloque del sitio.
    """
    cabeceras = "".join(
        f"\t\theader_up {cabecera} {{{marcador}}}\n" for cabecera, marcador in CABECERAS_TLS.values()
    )
    return f"\treverse_proxy porfoliomanager:{puerto} {{\n{cabeceras}{_TRANSPORTE_PROXY}\t}}\n"


def construirCaddyfile(activado: bool, nombres: list[str], preparando: bool = False) -> str:
    """Configuración completa de Caddy para el estado pedido.

    Se genera un Caddyfile y no el JSON nativo porque la API de admin sabe
    adaptarlo (`Content-Type: text/caddyfile`) y esto se puede leer: el JSON
    equivalente son ochenta líneas anidadas en las que un error no se ve.

    `preparando` es el estado intermedio, el que existe para que el certificado
    se pueda instalar antes de que haga falta: el puerto de siempre sigue en
    claro —quien está mirando el panel no nota nada— y en paralelo se monta un
    sitio TLS en el puerto del HTTPS con esos mismos nombres que solo sirve la
    página de prueba: obliga a Caddy a emitir el certificado y, con él, la CA
    que hay que instalar.

    Con el HTTPS activo, el puerto principal **sigue en claro** y el HTTPS va
    aparte, en `PUERTO_HTTPS`. Así un certificado que deja de valer no deja a
    nadie fuera: el puerto de siempre funciona igual que antes de activarlo.
    """
    puerto = settings.puerto()
    admin = """{
	admin :2019 {
		origins caddy:2019 localhost:2019 127.0.0.1:2019
	}
"""

    proxy = f"\treverse_proxy porfoliomanager:{puerto} {{\n{_TRANSPORTE_PROXY}\t}}\n"

    if activado and nombres:
        # Solo el sitio cifrado le cuenta a la aplicación cómo ha ido el
        # handshake: es lo que alimenta la lista de aparatos de Ajustes
        # (`core/tls_aparatos.py`). `header_up` sustituye lo que mande el
        # cliente con el mismo nombre, así que no se puede falsificar.
        proxyTls = _proxyConDatosTls(puerto)
        # disable_redirects: el redirector automático de Caddy escucha en el 80,
        # que aquí no se publica. Sin esto, el log se llena de avisos por un
        # puerto que nadie puede alcanzar.
        sitios = ", ".join(f"https://{n}:{PUERTO_HTTPS}" for n in _conLocalhost(nombres))
        return (
            admin
            + "\tauto_https disable_redirects\n"
            + _opcionesTlsGlobales(nombres)
            + "}\n\n"
            # El `http://` explícito impide que Caddy le aplique HTTPS
            # automático: con nombres declarados intentaría cifrarlo.
            + f"http://:{puerto} {{\n"
            + proxy
            + "}\n\n"
            + f"{sitios} {{\n"
            + "\ttls internal\n"
            + proxyTls
            + "}\n"
            # Sin sitio de prueba aparte: va en el mismo puerto, y un aparato
            # nuevo se comprueba contra la propia aplicación.
        )

    if preparando and nombres:
        # El `http://` va escrito a propósito. Aquí el HTTPS automático está
        # encendido —hace falta para que se emita el certificado— y el esquema
        # explícito es lo que garantiza que este puerto, por el que el usuario
        # está entrando ahora mismo, no cambie bajo sus pies. Un sitio sin
        # nombre tampoco cambiaría, pero esto no depende de saberlo.
        return (
            admin
            + "\tauto_https disable_redirects\n"
            + _opcionesTlsGlobales(nombres)
            + "}\n\n"
            + f"http://:{puerto} {{\n"
            + proxy
            + "}\n\n"
            + _sitioDePrueba(_conLocalhost(nombres))
        )

    # Sin nombres no hay certificado posible, así que se sirve en claro aunque
    # el estado dijera lo contrario: mejor accesible y avisando que un proxy que
    # rechaza todo y deja al usuario fuera de su propia app.
    return (
        admin
        + "\tauto_https off\n}\n\n"
        + f":{puerto} {{\n"
        + proxy
        + "}\n"
    )


def _admin(ruta: str, datos: bytes | None = None, tipo: str | None = None) -> bytes:
    peticion = urllib.request.Request(f"{CADDY_ADMIN}{ruta}", data=datos)
    if tipo:
        peticion.add_header("Content-Type", tipo)
    with urllib.request.urlopen(peticion, timeout=TIMEOUT) as respuesta:
        return respuesta.read()


class ErrorCaddy(RuntimeError):
    """El proxy no ha aceptado la configuración, o no responde."""


def aplicar(activado: bool, nombres: list[str], preparando: bool = False) -> None:
    """Carga la configuración en Caddy. Lanza ErrorCaddy si no la acepta.

    Que Caddy valide antes de aplicar es lo que hace segura la activación desde
    la interfaz: si el Caddyfile generado no es válido, responde 400, no toca su
    configuración en marcha y el usuario sigue conectado como estaba.
    """
    caddyfile = construirCaddyfile(activado, nombres, preparando)
    try:
        _admin("/load", caddyfile.encode("utf-8"), "text/caddyfile")
    except urllib.error.HTTPError as e:
        detalle = e.read().decode("utf-8", "replace").strip()[:400]
        raise ErrorCaddy(f"Caddy rechazó la configuración ({e.code}): {detalle}") from e
    except OSError as e:
        raise ErrorCaddy(
            f"No se puede hablar con el proxy en {CADDY_ADMIN}: {e}. "
            "Comprueba que el contenedor 'caddy' está en marcha."
        ) from e


def raizDeLaCa() -> str:
    """Certificado raíz de la CA interna de Caddy, en PEM.

    Se pide por la API de admin y no leyendo el volumen de Caddy: ese volumen
    pertenece a root y la aplicación corre sin privilegios, así que montarlo
    solo funcionaría según qué permisos deje Caddy a sus ficheros. La API lo
    devuelve siempre y sin depender de eso.
    """
    try:
        datos = json.loads(_admin(f"/pki/ca/{CA_INTERNA}"))
    except urllib.error.HTTPError as e:
        raise ErrorCaddy(
            f"El proxy no ha devuelto la CA ({e.code}). Si acabas de activar el "
            "HTTPS, espera unos segundos: se genera en la primera emisión."
        ) from e
    except OSError as e:
        raise ErrorCaddy(f"No se puede hablar con el proxy en {CADDY_ADMIN}: {e}") from e

    raiz = (datos or {}).get("root_certificate", "")
    if not raiz.strip():
        raise ErrorCaddy(
            "El proxy responde pero aún no ha generado su CA. Activa el HTTPS "
            "primero: la autoridad se crea al emitir el primer certificado."
        )
    return raiz


def proxyDisponible() -> bool:
    """¿Contesta la API de admin? Para poder decirlo en la interfaz antes de
    ofrecer un botón que no va a funcionar."""
    try:
        _admin("/config/")
        return True
    except (OSError, ValueError):
        return False


def caDisponible() -> bool:
    """¿Hay ya una CA que descargar e instalar?

    Es lo que decide si el panel puede ofrecer el certificado **antes** de
    encender el HTTPS, que es el único orden en el que se puede instalar sin
    quedarse fuera. La hay en cuanto Caddy ha emitido algo con ella: después de
    preparar, y también si el HTTPS estuvo activo alguna vez aunque luego se
    apagara, porque la raíz vive en el volumen de Caddy y no se regenera.
    """
    try:
        raizDeLaCa()
        return True
    except (ErrorCaddy, ValueError):
        return False


# Lo que se espera a que la CA aparezca tras pedir la preparación. Caddy emite
# durante la carga de la configuración, así que en la práctica ya está cuando
# contesta al /load; el margen es para la primera vez, que además tiene que
# generar la raíz y la intermedia.
_INTENTOS_CA = 6
_ESPERA_CA = 1


def preparar(nombres: list[str]) -> str:
    """Emite el certificado sin tocar el puerto por el que estás entrando.

    Es el paso que faltaba. Emitir y encender eran la misma pulsación, y en ese
    orden no puede salir bien: cuando vuelve la respuesta, el puerto ya solo
    habla TLS con un certificado que el aparato todavía no reconoce, así que el
    navegador corta y deja al usuario fuera **antes** de haber podido descargar
    lo que le habría dejado entrar. Ahí no queda interfaz desde la que
    arreglarlo; queda saltarse un aviso de seguridad, o el SSH.

    Aquí se le pide a Caddy que emita exactamente los mismos certificados, pero
    en el puerto del HTTPS, que de momento solo sirve una página de prueba. El
    puerto de siempre sigue en
    claro y la sesión no se entera. Lo que cambia es que a partir de este
    momento la CA existe y se puede instalar en cada aparato con calma.

    Devuelve la raíz en PEM, y por eso espera a tenerla: mientras no la haya,
    ofrecer el botón de descarga sería ofrecer un 502.
    """
    aplicar(False, nombres, preparando=True)

    ultimo = None
    for intento in range(_INTENTOS_CA):
        try:
            return raizDeLaCa()
        except ErrorCaddy as e:
            ultimo = e
            if intento < _INTENTOS_CA - 1:
                time.sleep(_ESPERA_CA)

    raise ErrorCaddy(
        "El proxy ha aceptado la configuración pero no ha llegado a emitir el "
        f"certificado. {ultimo}"
    )


# ── Comprobación ──────────────────────────────────────────────────────────────

# Segundos que se le dan a cada handshake. Es una conexión a un contenedor
# vecino: si tarda más, no está lento, está roto.
TIMEOUT_PRUEBA = 5


def _hostDelProxy() -> str:
    """Dónde escucha Caddy visto desde esta aplicación.

    Sale de la misma variable que la API de admin para que no haya dos sitios
    que puedan discrepar: quien cambia uno cambia el otro.
    """
    return urllib.parse.urlsplit(CADDY_ADMIN).hostname or "caddy"


def probarPuertoHttps() -> dict:
    """Comprueba si el puerto del HTTPS está abierto y lleva a la aplicación.

    Abre TLS contra Caddy por `PUERTO_HTTPS`, dentro de la red de Compose, y
    pide `/api/health`. Se presenta como `localhost`, que va siempre en el
    certificado, y se valida contra la CA del propio Caddy: es una prueba del
    puerto, no de los nombres (eso lo hace `probar()`), pero sin desactivar la
    verificación. Lo que no puede ver es si Docker lo publica en el host: eso
    solo se sabe abriéndolo desde fuera.

    Returns:
        `puerto`, `puertoPedido`, `pendiente`, `esperado` (si según el estado
        debería estar abierto), `escucha`, `llegaALaApp` y `error`.
    """
    salida = {
        "puerto": PUERTO_HTTPS,
        "puertoPedido": puertoHttpsPedido(),
        "pendiente": puertoHttpsPendiente(),
        "esperado": conviveConHttp(),
        "escucha": False,
        "llegaALaApp": False,
        "error": None,
    }
    try:
        bruto = socket.create_connection((_hostDelProxy(), PUERTO_HTTPS), timeout=TIMEOUT_PRUEBA)
    except OSError as e:
        salida["error"] = str(e) or e.__class__.__name__
        return salida

    salida["escucha"] = True
    conexion = http.client.HTTPConnection("localhost", PUERTO_HTTPS, timeout=TIMEOUT_PRUEBA)
    try:
        conexion.sock = _contextoDeConfianza().wrap_socket(bruto, server_hostname="localhost")
        conexion.request("GET", "/api/health")
        cuerpo = conexion.getresponse().read(4096)
        try:
            datos = json.loads(cuerpo)
        except ValueError:
            datos = None
        # `version` solo la manda /api/health de esta aplicación: un 200 de otra
        # cosa escuchando en el mismo puerto no cuenta.
        salida["llegaALaApp"] = isinstance(datos, dict) and "version" in datos
    except ErrorCaddy as e:
        salida["error"] = str(e)
    except ssl.SSLError as e:
        salida["error"] = f"Escucha, pero el TLS no levanta: {e.reason or e}"
    except (OSError, http.client.HTTPException) as e:
        salida["error"] = f"Escucha, pero no responde como la aplicación: {e.__class__.__name__}"
    finally:
        conexion.close()
        bruto.close()
    return salida


def _resumenCertificado(cert: dict) -> dict:
    """Lo que importa de un certificado ya validado: qué cubre y hasta cuándo.

    Aparte de `_probarNombre()` porque es la única parte con reglas propias y sí
    se puede probar sin levantar un TLS de verdad.
    """
    nombres = [valor for clave, valor in cert.get("subjectAltName", ()) if clave in ("DNS", "IP Address")]

    caduca, dias = None, None
    bruto = cert.get("notAfter")
    if bruto:
        try:
            fin = ssl.cert_time_to_seconds(bruto)
        except ValueError:
            fin = None
        if fin is not None:
            caduca = datetime.fromtimestamp(fin, UTC).date().isoformat()
            # Hacia abajo: un certificado al que le quedan 29 horas tiene un día,
            # no dos. Redondear al alza aquí sería tranquilizar de más.
            dias = int((fin - time.time()) // 86400)

    return {"cubre": nombres, "caduca": caduca, "dias": dias}


def _contextoDeConfianza() -> ssl.SSLContext:
    """Valida contra la CA interna de Caddy, no contra las del sistema.

    Es lo que convierte la prueba en algo que responde a la pregunta del
    usuario: no basta con que haya TLS, tiene que ser el certificado que firma
    **la misma CA que se descarga desde esta pantalla**, que es la que va a
    instalar en el móvil.
    """
    return ssl.create_default_context(cadata=raizDeLaCa())


def _probarNombre(contexto: ssl.SSLContext, nombre: str, puerto: int) -> dict:
    """Abre una conexión TLS real contra el proxy pidiendo `nombre`.

    Se conecta al proxy por su nombre en la red de Compose, no al que se está
    comprobando: los nombres de la lista son los que valen desde fuera (la IP de
    la LAN, `portfolio.casa`) y dentro del contenedor no tienen por qué
    resolver. Lo que se comprueba es el certificado que Caddy presenta cuando le
    piden ese nombre, que es exactamente lo que verá el navegador.
    """
    salida = {"nombre": nombre, "ok": False, "error": None, "cubre": [], "caduca": None, "dias": None}
    try:
        with (
            socket.create_connection((_hostDelProxy(), puerto), timeout=TIMEOUT_PRUEBA) as bruto,
            contexto.wrap_socket(bruto, server_hostname=nombre) as seguro,
        ):
            salida.update(_resumenCertificado(seguro.getpeercert() or {}))
            salida["ok"] = True
    except ssl.SSLCertVerificationError as e:
        # El caso que de verdad se viene a cazar: hay TLS, pero el certificado no
        # sirve para este nombre (o no lo firma la CA que el usuario instaló).
        salida["error"] = f"El certificado no vale para este nombre: {e.verify_message or e.reason}"
    except ssl.SSLError as e:
        salida["error"] = f"El proxy no ha levantado el TLS: {e}"
    except OSError as e:
        salida["error"] = f"No se puede conectar con el proxy: {e}"
    return salida


def sitioDePruebaLevantado() -> bool:
    """¿Está en pie el puerto de comprobación?

    Se mira en la configuración que Caddy tiene cargada, no en `estado.json`:
    aquí la pregunta es qué está sirviendo el proxy ahora mismo, y las dos cosas
    se separan en cuanto se reinicia algo.
    """
    try:
        cargada = _admin("/config/")
    except (OSError, ValueError):
        return False
    return f":{PUERTO_HTTPS}".encode() in cargada


def probar() -> dict:
    """Comprueba el cifrado de verdad, en vez de repetir lo que dice el estado.

    `estado.json` solo dice lo que se pidió; esto abre una conexión por cada
    nombre declarado y valida el certificado **contra la misma CA que se
    descarga desde Ajustes**. Así el botón responde a la pregunta que de verdad
    tiene el usuario —«¿me va a seguir avisando el navegador?»— y no a «¿quedó
    guardado el interruptor?».

    Funciona en los dos estados, y eso es media respuesta: con el HTTPS puesto
    comprueba el puerto de siempre, y **antes de activarlo** comprueba el puerto
    de preparación, que sirve el mismo certificado. Así lo que se averigua
    después de que el navegador te haya echado se puede averiguar antes.

    Lo que esto contesta es si el certificado está bien emitido y cubre cada
    nombre. Lo que **no** puede contestar desde el servidor es si el aparato que
    tienes en la mano se fía de la CA; para eso está el sitio de comprobación,
    que se abre desde el propio aparato.
    """
    estado = leerEstado()
    activo = httpsActivo()
    salida = {
        "https": activo,
        # Qué se ha comprobado: el HTTPS de verdad, o el certificado antes de
        # encenderlo. La interfaz lo dice con todas las letras, porque «todo
        # correcto» significa cosas distintas en cada caso.
        "modo": "activo" if activo else "previo",
        "proxy": proxyDisponible(),
        "puerto": None,
        "nombres": [],
        "caduca": None,
        "dias": None,
        "error": None,
    }

    if not salida["proxy"]:
        salida["error"] = (
            f"El proxy no responde en {CADDY_ADMIN}. Comprueba que el contenedor "
            "'caddy' está en marcha."
        )
        return salida

    if activo:
        # Con el HTTPS de Ajustes va en su propio puerto; con el de .env, el
        # proxy es ajeno y el TLS está en el principal.
        puerto = settings.puerto() if settings.httpsActivado() else PUERTO_HTTPS
    else:
        if not estado["nombres"]:
            # No es un fallo: es que todavía no se ha emitido nada. Servir en
            # claro es un estado legítimo y la interfaz lo dice sin pintarlo de
            # rojo, pero aquí no hay nada que comprobar.
            salida["error"] = (
                "Todavía no hay ningún certificado que comprobar. Pulsa «Emitir "
                "el certificado» y vuelve a probar."
            )
            return salida
        puerto = PUERTO_HTTPS
        # El sitio de comprobación se cae al reiniciar la aplicación, porque al
        # arrancar se reaplica el estado guardado y ahí el HTTPS está apagado.
        # Volver a levantarlo es gratis y no toca el puerto por el que entras;
        # sin esto, el botón daría «no se puede conectar» al día siguiente y
        # parecería un problema del certificado, que es justo lo que se viene a
        # descartar.
        if not sitioDePruebaLevantado():
            try:
                aplicar(False, estado["nombres"], preparando=True)
            except ErrorCaddy as e:
                salida["error"] = str(e)
                return salida

    salida["puerto"] = puerto

    try:
        contexto = _contextoDeConfianza()
    except ErrorCaddy as e:
        salida["error"] = str(e)
        return salida
    except ssl.SSLError as e:
        # La CA llega por la red y puede volver truncada o vacía. Sin esto, un
        # PEM malformado subía como un 500 sin explicación en vez de como lo que
        # es: una comprobación que no se ha podido hacer.
        salida["error"] = f"La CA que devuelve el proxy no es un certificado legible: {e}"
        return salida

    for nombre in estado["nombres"] or ["localhost"]:
        salida["nombres"].append(_probarNombre(contexto, nombre, puerto))

    # El resumen se queda con el que caduca antes: es el que va a dar el primer
    # susto, y el único plazo que sirve para decidir si hay que renovar.
    plazos = [r["dias"] for r in salida["nombres"] if r["dias"] is not None]
    if plazos:
        pronto = min(salida["nombres"], key=lambda r: r["dias"] if r["dias"] is not None else 10**6)
        salida["caduca"] = pronto["caduca"]
        salida["dias"] = pronto["dias"]

    return salida


# ── Inventario de certificados ────────────────────────────────────────────────

# Las dos piezas de la CA interna en la respuesta de `/pki/ca/<id>`, con el
# nombre con el que las enseña el panel.
_PIEZAS_CA = (("root_certificate", "raiz"), ("intermediate_certificate", "intermedia"))


def _nombreComun(nombre: x509.Name) -> str:
    """El CN de un sujeto o emisor, o el nombre entero si no lleva CN.

    Args:
        nombre: Sujeto o emisor del certificado.

    Returns:
        Texto legible para la interfaz.
    """
    comunes = nombre.get_attributes_for_oid(NameOID.COMMON_NAME)
    if comunes:
        return str(comunes[0].value)
    return nombre.rfc4514_string()


def _nombresCubiertos(cert: x509.Certificate) -> list[str]:
    """Nombres DNS e IP del SAN. Vacío si no lleva la extensión, como una raíz.

    Args:
        cert: Certificado ya cargado.

    Returns:
        Los nombres, en el orden en que los lleva el certificado.
    """
    try:
        san = cert.extensions.get_extension_for_class(x509.SubjectAlternativeName).value
    except x509.ExtensionNotFound:
        return []
    return san.get_values_for_type(x509.DNSName) + [
        str(ip) for ip in san.get_values_for_type(x509.IPAddress)
    ]


def describirCertificado(cert: x509.Certificate, ahora: float | None = None) -> dict:
    """Lo que el panel enseña de un certificado.

    La huella va en SHA-256 y con dos puntos porque es como la enseñan iOS,
    macOS y Windows al instalar el perfil: así se puede comparar a ojo que el
    certificado instalado en el móvil es este y no otro.

    Args:
        cert: Certificado ya cargado (PEM o DER, da igual).
        ahora: Momento de referencia en segundos; por defecto, el actual. Existe
            para que los tests no dependan del reloj.

    Returns:
        `sujeto`, `emisor`, `cubre`, `emitido`, `caduca` (fechas ISO), `dias`
        hasta la caducidad (hacia abajo, como en `_resumenCertificado`), `serie`
        en hexadecimal y `huella`.
    """
    referencia = time.time() if ahora is None else ahora
    fin = cert.not_valid_after_utc
    return {
        "sujeto": _nombreComun(cert.subject),
        "emisor": _nombreComun(cert.issuer),
        "cubre": _nombresCubiertos(cert),
        "emitido": cert.not_valid_before_utc.date().isoformat(),
        "caduca": fin.date().isoformat(),
        "dias": int((fin.timestamp() - referencia) // 86400),
        "serie": format(cert.serial_number, "x"),
        "huella": cert.fingerprint(hashes.SHA256()).hex(":").upper(),
    }


def _certificadosDeLaCa() -> list[dict]:
    """Raíz e intermedia de la CA interna, descritas.

    Raises:
        ErrorCaddy: Si el proxy no responde, aún no hay CA o lo que devuelve no
            es un certificado legible.
    """
    try:
        datos = json.loads(_admin(f"/pki/ca/{CA_INTERNA}"))
    except urllib.error.HTTPError as e:
        raise ErrorCaddy(
            "Todavía no hay ninguna CA: se crea al emitir el primer certificado."
        ) from e
    except (OSError, ValueError) as e:
        raise ErrorCaddy(f"No se puede hablar con el proxy en {CADDY_ADMIN}: {e}") from e

    piezas = []
    for clave, tipo in _PIEZAS_CA:
        pem = (datos or {}).get(clave) or ""
        if not pem.strip():
            continue
        try:
            cert = x509.load_pem_x509_certificate(pem.encode("ascii"))
        except ValueError as e:
            raise ErrorCaddy(f"La CA que devuelve el proxy no es un certificado legible ({tipo}): {e}") from e
        piezas.append({"tipo": tipo, **describirCertificado(cert)})
    return piezas


def _puertoDelInventario(estado: dict) -> int | None:
    """Puerto en el que mirar qué certificado sirve Caddy, o None si no hay.

    Mismo criterio que `probar()`: con el HTTPS puesto, su puerto; antes de
    activarlo, el de comprobación, que sirve el mismo certificado y se vuelve a
    levantar si un reinicio lo ha tumbado.

    Raises:
        ErrorCaddy: Si hacía falta levantar el sitio de comprobación y el proxy
            no lo ha aceptado.
    """
    if httpsActivo():
        return settings.puerto() if settings.httpsActivado() else PUERTO_HTTPS
    if not estado["nombres"]:
        return None
    if not sitioDePruebaLevantado():
        aplicar(False, estado["nombres"], preparando=True)
    return PUERTO_HTTPS


def _certificadoServido(contexto: ssl.SSLContext, nombre: str, puerto: int) -> tuple[bytes | None, str | None]:
    """El certificado que Caddy presenta al pedirle `nombre`, en DER.

    Se valida contra la CA interna igual que en `_probarNombre()`: un
    certificado que no valida se cuenta como error y no se enseña, porque lo
    que se lista aquí es lo que el aparato va a aceptar.

    Returns:
        `(der, None)` si ha ido bien, o `(None, motivo)`.
    """
    try:
        with (
            socket.create_connection((_hostDelProxy(), puerto), timeout=TIMEOUT_PRUEBA) as bruto,
            contexto.wrap_socket(bruto, server_hostname=nombre) as seguro,
        ):
            return seguro.getpeercert(binary_form=True), None
    except ssl.SSLCertVerificationError as e:
        return None, f"El certificado no vale para este nombre: {e.verify_message or e.reason}"
    except ssl.SSLError as e:
        return None, f"El proxy no ha levantado el TLS: {e}"
    except OSError as e:
        return None, f"No se puede conectar con el proxy: {e}"


def agruparServidos(resultados: list[tuple[str, bytes | None, str | None]]) -> tuple[list[dict], list[dict]]:
    """Junta los nombres que reciben el mismo certificado.

    Caddy puede emitir uno por nombre o uno para varios; agrupar por huella
    enseña lo que hay de verdad en vez de repetir el mismo certificado una vez
    por cada nombre que lo recibe.

    Args:
        resultados: `(nombre, der, error)` por cada nombre comprobado.

    Returns:
        `(servidos, fallos)`: los certificados con la lista `nombres` que los
        recibe, y `{"nombre", "error"}` por cada nombre que no ha validado.
    """
    porHuella: dict[str, dict] = {}
    fallos = []
    for nombre, der, error in resultados:
        if der is None:
            fallos.append({"nombre": nombre, "error": error})
            continue
        descrito = describirCertificado(x509.load_der_x509_certificate(der))
        porHuella.setdefault(descrito["huella"], {**descrito, "nombres": []})["nombres"].append(nombre)
    return list(porHuella.values()), fallos


def inventarioCertificados() -> dict:
    """Los certificados TLS que existen ahora mismo: la CA y los que se sirven.

    La CA sale de la API de admin, igual que la descarga. Los certificados de
    cada nombre no se pueden leer del volumen de Caddy (es de root, ver
    `raizDeLaCa()`), así que se piden como los pediría un navegador: un
    handshake por nombre contra el proxy.

    Como `probar()`, nunca lanza: lo que falte va en `error` (sin CA, proxy
    caído) o en `fallos` (un nombre concreto), y la interfaz lo pinta entero.

    Returns:
        `proxy`, `ca` (raíz e intermedia), `servidos`, `fallos`, `puerto` en el
        que se han mirado los servidos (None si no hay ninguno) y `error`.
    """
    salida = {"proxy": proxyDisponible(), "ca": [], "servidos": [], "fallos": [], "puerto": None, "error": None}

    if not salida["proxy"]:
        salida["error"] = (
            f"El proxy no responde en {CADDY_ADMIN}. Comprueba que el contenedor 'caddy' está en marcha."
        )
        return salida

    estado = leerEstado()
    try:
        salida["ca"] = _certificadosDeLaCa()
        puerto = _puertoDelInventario(estado)
        if puerto is None:
            return salida
        contexto = _contextoDeConfianza()
    except ErrorCaddy as e:
        salida["error"] = str(e)
        return salida
    except ssl.SSLError as e:
        salida["error"] = f"La CA que devuelve el proxy no es un certificado legible: {e}"
        return salida

    salida["puerto"] = puerto
    nombres = estado["nombres"] or ["localhost"]
    resultados = [(nombre, *_certificadoServido(contexto, nombre, puerto)) for nombre in nombres]
    salida["servidos"], salida["fallos"] = agruparServidos(resultados)
    return salida


def avisoSinHttps() -> str | None:
    """Recordatorio de que el login viaja en claro, o None si hay HTTPS.

    Fuera de `settings.validar()` a propósito: allí van las configuraciones
    **mal** puestas, y el config.ini que se distribuye tiene que pasar esa
    validación sin un solo aviso. Servir por HTTP no está mal puesto —es el
    estado de fábrica, y en localhost es razonable—, pero sí es lo que hay que
    ver escrito al arrancar si se entra desde otro aparato de la red.
    """
    if httpsActivo():
        return None
    return (
        "HTTPS desactivado: la contraseña del login y la cookie de sesión viajan "
        "en claro. Se activa desde la propia aplicación, en Ajustes > Seguridad > HTTPS; la "
        "dirección no cambia, solo pasa a ser https://."
    )


# ── Arranque ──────────────────────────────────────────────────────────────────

def converger() -> None:
    """Reaplica en Caddy el estado guardado. Se llama al arrancar la aplicación.

    Caddy arranca con un Caddyfile mínimo (proxy en claro) y guarda la última
    configuración cargada, pero las dos pueden separarse: si se recrea su
    contenedor sin volumen de configuración, o si alguien lo levanta a mano,
    volvería a servir en claro con el estado diciendo que hay HTTPS —y entonces
    las cookies saldrían con `Secure` sobre una conexión que no lo es, es decir,
    nadie podría iniciar sesión—. Reaplicarlo al arrancar cierra esa ventana.

    No aborta el arranque si falla: la aplicación tiene que poder levantar y
    contarlo en el log aunque el proxy esté caído, o no habría interfaz desde la
    que arreglarlo.

    Con `proxy_saltos` a 0 (el defecto en la instalación sin Docker, donde no
    hay ningún proxy) no hay Caddy con el que converger: intentarlo de todas
    formas eran hasta 8 s de reintentos contra `http://caddy:2019` en cada
    arranque, un host que en ese despliegue no va a responder nunca. Es la
    misma señal que ya usa `aplicarProxyInverso` para decidir si hay proxy
    delante.
    """
    if not settings.proxySaltos():
        log.info("[tls] Sin proxy delante (proxy_saltos=0): no hay nada que converger")
        return

    estado = leerEstado()
    if settings.httpsActivado():
        # El HTTPS lo lleva un proxy configurado por .env (dominio público,
        # Let's Encrypt). Tocar su configuración desde aquí la machacaría.
        log.info("[tls] https_activado por configuración: no se toca el proxy")
        return

    # Se reintenta porque los dos contenedores arrancan a la vez: `depends_on`
    # espera a que el de la aplicación exista, no a que Caddy esté escuchando,
    # así que el primer intento cae en medio segundo de ventana con bastante
    # frecuencia. Rendirse ahí dejaría el proxy sirviendo en claro con el estado
    # diciendo que hay HTTPS hasta el siguiente reinicio.
    ultimo = None
    for intento in range(_REINTENTOS_ARRANQUE):
        try:
            aplicar(estado["activado"], estado["nombres"])
            break
        except ErrorCaddy as e:
            ultimo = e
            if intento < _REINTENTOS_ARRANQUE - 1:
                time.sleep(_ESPERA_REINTENTO)
    else:
        log.warning("[tls] No se ha podido aplicar la configuración del proxy: %s", ultimo)
        return

    if estado["activado"]:
        log.info("[tls] HTTPS activo para %s", ", ".join(estado["nombres"]))
        log.info(
            "[tls] HTTPS en el puerto %d; el %d sigue en claro", PUERTO_HTTPS, settings.puerto()
        )
        if puertoHttpsPendiente():
            log.warning(
                "[tls] Elegido el puerto %d para el HTTPS, pero Docker publica el %d: "
                "ejecuta ./docker-update.sh para aplicarlo", puertoHttpsPedido(), PUERTO_HTTPS,
            )
    else:
        log.info("[tls] HTTPS desactivado: el proxy sirve en claro")
