"""Catálogo único de los ajustes operativos del proyecto.

`core.config_ini` sabe *leer* un fichero .ini; este módulo declara *qué* ajustes
existen. Cada uno se define una sola vez con su tipo, su valor por defecto, su
rango válido y la variable de entorno que lo puede sobrescribir, en vez de
repartir esos datos por constantes de módulo (`_MAX_ATTEMPTS = 8`,
`MAX_BACKUPS = 14`, `timeout=10`…) que había que buscar por todo el código.

Ventajas de tenerlo en una tabla y no en constantes sueltas:

* Añadir un ajuste es una línea, y queda documentado, validado y expuesto en el
  diagnóstico sin tocar nada más.
* `validar()` detecta al arrancar los valores fuera de rango o mal escritos, en
  vez de que aparezcan como un comportamiento raro semanas después.
* `diagnostico()` permite ver la configuración efectiva —con su origen— sin
  entrar por SSH a comparar config.ini con las variables de entorno.

Prioridad de resolución (la de `config_ini`): entorno → config.ini → defecto.

Lo que NO va aquí:

* **Secretos** (claves de API, SECRET_KEY, hashes): config.ini está versionado.
  Van en .env o en API/*.key, cifrados en reposo por `core.secret_store`.
* **Preferencias de usuario** (tema, decimales, moneda base…): son datos de la
  aplicación, se editan desde Ajustes y viven en data/JSON/ajustes.json.
* **Constantes de dominio** (tipos de activo válidos, URLs de los proveedores,
  expresiones regulares de validación): no son ajustes de despliegue. Cambiar
  la URL de un proveedor sin cambiar el parseo de su respuesta no funcionaría,
  así que exponerlas sería ofrecer una palanca rota.
"""

import logging
import os
from dataclasses import dataclass, field
from typing import Any

from core import config_ini

log = logging.getLogger(__name__)

TEXTO = "texto"
ENTERO = "entero"
DECIMAL = "decimal"
BOOLEANO = "booleano"
LISTA = "lista"
OPCION = "opcion"


@dataclass(frozen=True)
class Ajuste:
    """Declaración de un ajuste: dónde vive, qué valores admite y qué significa."""

    seccion: str
    opcion: str
    tipo: str
    defecto: Any
    descripcion: str
    env: str | None = None
    minimo: Any = None
    maximo: Any = None
    permitidos: tuple = field(default_factory=tuple)
    # Solo para listas: si la opción está escrita pero vacía, ¿vale la lista
    # vacía en vez del valor por defecto? Ver config_ini.obtenerLista.
    vaciarEsExplicito: bool = False

    @property
    def nombre(self) -> str:
        return f"{self.seccion}.{self.opcion}"

    def leer(self, usarEntorno: bool = True):
        """Valor efectivo ahora mismo, releyendo config.ini si ha cambiado.

        Con `usarEntorno=False` se ignora la variable de entorno y se devuelve
        lo que dice el fichero (o el defecto). Sirve para poder comparar las dos
        fuentes y avisar cuando no coinciden: ver `sombras()`.
        """
        env = self.env if usarEntorno else None

        if self.tipo == TEXTO:
            return config_ini.obtenerTexto(self.seccion, self.opcion, self.defecto, env=env)
        if self.tipo == ENTERO:
            return config_ini.obtenerEntero(
                self.seccion, self.opcion, self.defecto,
                env=env, minimo=self.minimo, maximo=self.maximo,
            )
        if self.tipo == DECIMAL:
            return config_ini.obtenerDecimal(
                self.seccion, self.opcion, self.defecto,
                env=env, minimo=self.minimo, maximo=self.maximo,
            )
        if self.tipo == BOOLEANO:
            return config_ini.obtenerBooleano(self.seccion, self.opcion, self.defecto, env=env)
        if self.tipo == LISTA:
            return config_ini.obtenerLista(
                self.seccion, self.opcion, self.defecto,
                env=env, vaciarEsExplicito=self.vaciarEsExplicito,
            )
        if self.tipo == OPCION:
            return config_ini.obtenerOpcion(
                self.seccion, self.opcion, self.defecto, self.permitidos, env=env,
            )
        raise ValueError(f"Tipo de ajuste desconocido: {self.tipo!r}")


# ── Catálogo ──────────────────────────────────────────────────────────────────
# Orden y nombres de sección coinciden con los de config.ini, para poder leer
# los dos ficheros en paralelo.

CATALOGO: tuple[Ajuste, ...] = (
    # [server] — el nombre de la sección se mantiene en inglés porque
    # docker-up.sh ya lee de ahí el puerto para el mapeo del contenedor.
    Ajuste("server", "host", TEXTO, "0.0.0.0", env="HOST",
           descripcion="Interfaz en la que escucha el servidor de desarrollo."),
    Ajuste("server", "port", ENTERO, 5080, env="PORT", minimo=1, maximo=65535,
           descripcion="Puerto HTTP. Fuente de verdad del proyecto: docker-up.sh lo lee de aquí."),
    Ajuste("server", "tareas_en_web", BOOLEANO, True, env="PORTFOLIO_TAREAS_EN_WEB",
           descripcion="Si la web arranca los hilos de fondo (copias, snapshots, Telegram, avisos). "
                       "En Docker los lleva el servicio worker y la web lo tiene a false."),
    Ajuste("server", "debug", BOOLEANO, False, env="FLASK_DEBUG",
           descripcion="Modo debug de Flask. Nunca en producción: expone la consola de depuración."),
    Ajuste("server", "https_activado", BOOLEANO, False, env="HTTPS_ENABLED",
           descripcion="Marca las cookies como Secure. Solo con HTTPS delante, o no habrá sesión."),
    Ajuste("server", "cookie_samesite", OPCION, "Lax", env="COOKIE_SAMESITE",
           permitidos=("Lax", "Strict", "None"),
           descripcion="SameSite de la cookie de sesión. 'None' exige https_activado."),
    Ajuste("server", "proxy_saltos", ENTERO, 0, env="PROXY_FIX_HOPS", minimo=0, maximo=10,
           descripcion="Proxies inversos de confianza delante. 0 = ninguno; con Caddy, 1."),
    Ajuste("server", "max_cuerpo_mb", ENTERO, 5, env="MAX_CUERPO_MB", minimo=1, maximo=1024,
           descripcion="Tamaño máximo de una petición normal, en MB."),
    Ajuste("server", "max_subida_mb", ENTERO, 256, env="MAX_SUBIDA_MB", minimo=1, maximo=4096,
           descripcion="Tamaño máximo en los endpoints de importación/restauración, en MB."),

    # [gunicorn] — los lee entrypoint.sh, no el código Python.
    Ajuste("gunicorn", "workers", ENTERO, 2, env="GUNICORN_WORKERS", minimo=1, maximo=64,
           descripcion="Procesos worker de Gunicorn en el contenedor."),
    Ajuste("gunicorn", "threads", ENTERO, 4, env="GUNICORN_THREADS", minimo=1, maximo=256,
           descripcion="Hilos por worker."),
    Ajuste("gunicorn", "timeout", ENTERO, 120, env="GUNICORN_TIMEOUT", minimo=5, maximo=3600,
           descripcion="Segundos antes de que Gunicorn mate un worker atascado."),
    Ajuste("gunicorn", "keep_alive", ENTERO, 5, env="GUNICORN_KEEP_ALIVE", minimo=0, maximo=300,
           descripcion="Segundos que se mantiene abierta una conexión ociosa."),
    # Reciclar workers corta las fugas de memoria lentas antes de que el
    # mem_limit del contenedor mate un proceso a media petición. Alto a propósito:
    # el límite de escrituras (core/rate_limit.py) vive en memoria del worker y
    # se vacía con cada reciclado.
    Ajuste("gunicorn", "max_requests", ENTERO, 10000, env="GUNICORN_MAX_REQUESTS", minimo=0, maximo=10_000_000,
           descripcion="Peticiones tras las que un worker se recicla. 0 no los recicla nunca."),
    Ajuste("gunicorn", "max_requests_jitter", ENTERO, 1000, env="GUNICORN_MAX_REQUESTS_JITTER",
           minimo=0, maximo=1_000_000,
           descripcion="Margen aleatorio sobre max_requests, para que no se reciclen todos a la vez."),
    # El supervisor (python/admin/supervisor_web.py) existe porque Docker no
    # reinicia un contenedor marcado como unhealthy: solo actúa cuando el proceso
    # termina. Sin él, una web con todos los hilos colgados se quedaba así.
    Ajuste("gunicorn", "salud_intervalo_segundos", ENTERO, 30, env="SUPERVISOR_INTERVALO",
           minimo=5, maximo=600,
           descripcion="Cada cuántos segundos el supervisor pregunta a /api/health."),
    Ajuste("gunicorn", "salud_timeout_segundos", ENTERO, 10, env="SUPERVISOR_TIMEOUT",
           minimo=1, maximo=120,
           descripcion="Segundos de espera de cada comprobación antes de darla por fallida."),
    Ajuste("gunicorn", "salud_fallos_para_reiniciar", ENTERO, 6, env="SUPERVISOR_FALLOS",
           minimo=0, maximo=1000,
           descripcion="Comprobaciones fallidas seguidas antes de reiniciar la web. 0 desactiva el "
                       "reinicio (solo se registra en el log)."),
    Ajuste("gunicorn", "salud_gracia_arranque_segundos", ENTERO, 300, env="SUPERVISOR_GRACIA_ARRANQUE",
           minimo=0, maximo=3600,
           descripcion="Margen tras arrancar en el que los fallos no cuentan, salvo que ya haya "
                       "respondido bien: la reparación de la BD al iniciar puede tardar."),

    # [registros]
    Ajuste("registros", "nivel", OPCION, "INFO", env="LOG_NIVEL",
           permitidos=("CRITICAL", "ERROR", "WARNING", "INFO", "DEBUG"),
           descripcion="Nivel mínimo que se escribe en el log."),
    Ajuste("registros", "formato", TEXTO, "%(asctime)s [%(levelname)s] %(name)s - %(message)s",
           env="LOG_FORMATO",
           descripcion="Formato de cada línea de log (estilo %% de logging)."),
    Ajuste("registros", "archivo", BOOLEANO, True, env="LOG_ARCHIVO",
           descripcion="Copia el log de cada proceso (web, worker) en logs/<proceso>.log para verlo "
                       "desde Ajustes. Con rotación; no sustituye a la salida estándar."),

    # [seguridad]
    Ajuste("seguridad", "max_intentos_login", ENTERO, 8, env="MAX_INTENTOS_LOGIN", minimo=1, maximo=1000,
           descripcion="Intentos fallidos por IP antes de bloquear el login."),
    Ajuste("seguridad", "bloqueo_segundos", ENTERO, 300, env="BLOQUEO_SEGUNDOS", minimo=1, maximo=86400,
           descripcion="Duración del bloqueo tras agotar los intentos."),
    Ajuste("seguridad", "max_ips_vigiladas", ENTERO, 1000, env="MAX_IPS_VIGILADAS", minimo=10, maximo=1_000_000,
           descripcion="Tope del registro de intentos en memoria; evita crecer sin fin con IPs falsificadas."),
    Ajuste("seguridad", "hash_iteraciones", ENTERO, 600_000, env="HASH_ITERACIONES",
           minimo=100_000, maximo=10_000_000,
           descripcion="Iteraciones PBKDF2-SHA256 de la contraseña de acceso."),
    # La caducidad por inactividad ya no está aquí: se elige en Ajustes >
    # Seguridad (core/sesion.py la lee de ajustes.json). Este es el tope
    # absoluto, que un despliegue puede querer por encima de lo que elija el
    # usuario; apagado por defecto.
    # Desde la 5.2.0 son 30 días por defecto (auditoría SEC-02): la cookie dura
    # 365 días y, sin tope, una cookie robada en la LAN valía hasta un logout o
    # un cambio de contraseña que podía no llegar nunca.
    Ajuste("seguridad", "sesion_maxima_minutos", ENTERO, 43_200, env="SESION_MAXIMA_MINUTOS",
           minimo=0, maximo=525_600,
           descripcion="Duración máxima de una sesión desde el login, haya actividad o no. "
                       "Por defecto 30 días; 0 lo desactiva."),
    Ajuste("seguridad", "escrituras_por_minuto", ENTERO, 120, env="ESCRITURAS_POR_MINUTO",
           minimo=0, maximo=100_000,
           descripcion="Peticiones de escritura (POST/PUT/PATCH/DELETE) por IP y minuto. 0 desactiva el límite."),
    Ajuste("seguridad", "codigo_2fa_minutos", ENTERO, 5, env="CODIGO_2FA_MINUTOS", minimo=1, maximo=60,
           descripcion="Minutos que vale el código de la verificación en dos pasos enviado por Telegram."),
    Ajuste("seguridad", "intentos_codigo_2fa", ENTERO, 5, env="INTENTOS_CODIGO_2FA", minimo=1, maximo=20,
           descripcion="Códigos incorrectos que admite cada envío antes de anularlo."),
    Ajuste("seguridad", "reenvio_2fa_segundos", ENTERO, 60, env="REENVIO_2FA_SEGUNDOS", minimo=0, maximo=3600,
           descripcion="Espera mínima entre dos envíos del código de la verificación en dos pasos."),
    Ajuste("seguridad", "segundo_paso_minutos", ENTERO, 15, env="SEGUNDO_PASO_MINUTOS", minimo=1, maximo=120,
           descripcion="Minutos que se tiene para completar el segundo paso del login desde que se acierta la contraseña."),
    Ajuste("seguridad", "fallos_2fa_por_hora", ENTERO, 20, env="FALLOS_2FA_POR_HORA", minimo=1, maximo=1000,
           descripcion="Códigos o frases incorrectos por hora, de cualquier IP, que suspenden el segundo paso del login."),
    Ajuste("seguridad", "escrituras_pesadas_por_hora", ENTERO, 30, env="ESCRITURAS_PESADAS_POR_HORA",
           minimo=0, maximo=100_000,
           descripcion="Tope por IP y hora de backup/restore/importación, que copian bases enteras. 0 lo desactiva."),
    Ajuste("seguridad", "csp_activada", BOOLEANO, True, env="CSP_ACTIVADA",
           descripcion="Envía la cabecera Content-Security-Policy. Desactívalo solo para depurar."),
    Ajuste("seguridad", "csp_origenes_scripts", LISTA, (),
           env="CSP_ORIGENES_SCRIPTS", vaciarEsExplicito=True,
           descripcion="Orígenes externos permitidos en script-src. Vacío: Chart.js se sirve desde js/vendor/."),

    # [atajo] — endpoints del Atajo de iOS
    Ajuste("atajo", "activado", BOOLEANO, True, env="MOVIMIENTOS_ACTIVADO",
           descripcion="Con false, los endpoints del Atajo responden 404 como si no existieran."),
    # Los tres rangos privados enteros (RFC 1918), no una /24 concreta: una
    # wifi con varias subredes —invitados, un punto de acceso con su propio
    # DHCP, un router que reparte 172.16.x— dejaba al móvil fuera de fábrica.
    # Ninguno de estos rangos se enruta desde Internet, y la firma sigue
    # siendo la barrera que prueba quién escribe.
    Ajuste("atajo", "redes_permitidas", LISTA, ("192.168.0.0/16", "10.0.0.0/8", "172.16.0.0/12"),
           env="MOVIMIENTOS_REDES_PERMITIDAS", vaciarEsExplicito=True,
           descripcion="Redes CIDR aceptadas. Vacío no significa 'todas': no se acepta a nadie."),
    Ajuste("atajo", "tolerancia_segundos", ENTERO, 60, env="MOVIMIENTOS_TOLERANCIA_SEGUNDOS",
           minimo=1, maximo=3600,
           descripcion="Desfase máximo admitido entre X-Timestamp y el reloj del servidor."),
    Ajuste("atajo", "max_texto_firma", ENTERO, 8192, env="MOVIMIENTOS_MAX_TEXTO_FIRMA",
           minimo=1, maximo=1_048_576,
           descripcion="Caracteres que /api/firmar acepta firmar de una vez."),
    Ajuste("atajo", "fichero_clave", TEXTO, "API/movimientos.key", env="MOVIMIENTOS_FICHERO_CLAVE",
           descripcion="Fichero con la clave HMAC, relativo al directorio de claves. La clave nunca va en config.ini."),

    # [backups]
    # Sin efecto desde la 2.1.1: la copia automática es el mismo zip que la
    # manual y la rota «Límite de backups» de Ajustes. Se conserva en el catálogo
    # para que un config.ini que aún lo lleve siga validando sin avisos.
    Ajuste("backups", "max_copias", ENTERO, 14, env="BACKUPS_MAX_COPIAS", minimo=1, maximo=3650,
           descripcion="Obsoleto: el límite de copias se fija en Ajustes > Datos."),
    Ajuste("backups", "sqlite_timeout_segundos", ENTERO, 15, env="BACKUPS_SQLITE_TIMEOUT",
           minimo=1, maximo=600,
           descripcion="Espera máxima por el lock de SQLite al copiar o reparar una BD."),
    Ajuste("backups", "replica_dir", TEXTO, "", env="BACKUPS_REPLICA_DIR",
           descripcion="Carpeta, en otro disco, donde se replica cada copia automática. Vacío: sin réplica."),
    Ajuste("backups", "replica_max_copias", ENTERO, 30, env="BACKUPS_REPLICA_MAX_COPIAS",
           minimo=1, maximo=3650,
           descripcion="Réplicas que se conservan; las más antiguas se borran."),

    # [base_datos]
    Ajuste("base_datos", "timeout_segundos", ENTERO, 10, env="DB_TIMEOUT", minimo=1, maximo=600,
           descripcion="Espera de sqlite3.connect por el lock del fichero."),
    Ajuste("base_datos", "busy_timeout_ms", ENTERO, 5000, env="DB_BUSY_TIMEOUT_MS", minimo=0, maximo=600_000,
           descripcion="PRAGMA busy_timeout: milisegundos que SQLite reintenta antes de dar 'database is locked'."),

    Ajuste("base_datos", "health_quick_check_ttl_segundos", ENTERO, 30, env="DB_HEALTH_QUICK_CHECK_TTL",
           minimo=0, maximo=3600,
           descripcion="Segundos que /api/health reutiliza el resultado de PRAGMA quick_check "
                       "(SELECT 1 se ejecuta siempre). 0 lo ejecuta en cada llamada."),

    # [mercado]
    Ajuste("mercado", "historico_ttl_segundos", ENTERO, 4 * 3600, env="MERCADO_HISTORICO_TTL",
           minimo=0, maximo=30 * 24 * 3600,
           descripcion="Vida de la caché del histórico de precios. 0 desactiva la caché."),
    Ajuste("mercado", "cotizacion_ttl_segundos", ENTERO, 90, env="MERCADO_COTIZACION_TTL",
           minimo=0, maximo=3600,
           descripcion="Vida de la caché de cotizaciones en memoria (dashboard, cartera y gráfico "
                       "piden el mismo activo casi a la vez). 0 desactiva la caché."),
    Ajuste("mercado", "serie_mapa_ttl_segundos", ENTERO, 120, env="MERCADO_SERIE_MAPA_TTL",
           minimo=0, maximo=3600,
           descripcion="Vida de la caché de las velas de TradingView que dibujan la línea de las "
                       "casillas del mapa de Paneles y el tramo sin histórico propio del gráfico "
                       "de la ficha del activo. 0 desactiva la caché."),
    Ajuste("mercado", "orden_respaldo", LISTA, ("finnhub", "yahoo", "tradingview", "eodhd"),
           env="MERCADO_ORDEN_RESPALDO", vaciarEsExplicito=True,
           descripcion="Proveedores que se prueban, en este orden, cuando falla el del activo. Vacío: "
                       "sin respaldo, solo el proveedor elegido."),
    Ajuste("mercado", "reposo_limite_segundos", ENTERO, 300, env="MERCADO_REPOSO_LIMITE",
           minimo=0, maximo=86400,
           descripcion="Segundos que se deja de pedir a un proveedor tras un límite de peticiones "
                       "(429/cuota). 0 no lo deja en reposo."),
    Ajuste("mercado", "max_peticiones_paralelas", ENTERO, 6, env="MERCADO_MAX_PARALELAS", minimo=1, maximo=64,
           descripcion="Cotizaciones que se piden a la vez. Subirlo agota antes la cuota del proveedor."),
    Ajuste("mercado", "snapshot_intervalo_minimo_segundos", ENTERO, 60, env="MERCADO_SNAPSHOT_MIN",
           minimo=1, maximo=86400,
           descripcion="Suelo del intervalo entre snapshots, por debajo de lo que pida Ajustes."),
    Ajuste("mercado", "snapshot_servidor", BOOLEANO, True, env="MERCADO_SNAPSHOT_SERVIDOR",
           descripcion="Hilo que guarda snapshots sin navegador abierto. Al apagarlo, el histórico "
                       "vuelve a depender de que la web esté abierta."),
    Ajuste("mercado", "snapshot_servidor_gracia_segundos", ENTERO, 120,
           env="MERCADO_SNAPSHOT_GRACIA", minimo=0, maximo=3600,
           descripcion="Margen que espera ese hilo tras cada hueco horario para que, si hay una "
                       "pestaña abierta, guarde ella el punto y no se pidan las cotizaciones dos veces."),

    # [proveedores]
    Ajuste("proveedores", "timeout_segundos", DECIMAL, 10.0, env="PROVEEDORES_TIMEOUT",
           minimo=1.0, maximo=300.0,
           descripcion="Timeout por intento de las llamadas a las APIs de mercado."),
    Ajuste("proveedores", "timeout_conexion_segundos", DECIMAL, 3.0, env="PROVEEDORES_TIMEOUT_CONEXION",
           minimo=0.5, maximo=60.0,
           descripcion="Máximo para conectar con cada IP de un servidor que tiene varias: si una no "
                       "contesta se pasa a la siguiente en vez de esperar el timeout entero."),
    Ajuste("proveedores", "reintentos", ENTERO, 2, env="PROVEEDORES_REINTENTOS", minimo=0, maximo=10,
           descripcion="Reintentos tras un fallo transitorio (timeout, 5xx, 429)."),
    Ajuste("proveedores", "backoff_inicial_segundos", DECIMAL, 0.4, env="PROVEEDORES_BACKOFF",
           minimo=0.0, maximo=60.0,
           descripcion="Base de la espera exponencial entre reintentos."),
    Ajuste("proveedores", "backoff_maximo_segundos", DECIMAL, 4.0, env="PROVEEDORES_BACKOFF_MAX",
           minimo=0.0, maximo=300.0,
           descripcion="Techo de esa espera."),
    Ajuste("proveedores", "max_retry_after_segundos", DECIMAL, 5.0, env="PROVEEDORES_MAX_RETRY_AFTER",
           minimo=0.0, maximo=300.0,
           descripcion="Tope al Retry-After del proveedor: hay un usuario esperando delante."),
    Ajuste("proveedores", "max_respuesta_mb", ENTERO, 8, env="PROVEEDORES_MAX_RESPUESTA_MB",
           minimo=1, maximo=512,
           descripcion="Tamaño máximo de una respuesta. Protege la memoria del proceso."),
    Ajuste("proveedores", "cambio_vigencia_segundos", ENTERO, 600, env="PROVEEDORES_CAMBIO_VIGENCIA",
           minimo=0, maximo=86400,
           descripcion="Segundos que se reutiliza un tipo de cambio actual antes de pedirlo de nuevo. 0 lo desactiva."),
    Ajuste("proveedores", "cambio_obsoleto_max_segundos", ENTERO, 86400, env="PROVEEDORES_CAMBIO_OBSOLETO_MAX",
           minimo=0, maximo=604800,
           descripcion="Antigüedad máxima del último tipo de cambio conocido que se usa si el proveedor falla. 0 lo desactiva."),
    Ajuste("proveedores", "aviso_margen_segundos", ENTERO, 900, env="PROVEEDORES_AVISO_MARGEN",
           minimo=0, maximo=86400,
           descripcion="Segundos que debe llevar fallando un proveedor, sin ningún acierto, antes de avisar por Telegram. 0 avisa al primer fallo."),
    Ajuste("proveedores", "user_agent", TEXTO, "PortfolioPython/1.0", env="PROVEEDORES_USER_AGENT",
           descripcion="Cabecera User-Agent con la que se identifica el cliente."),

    # [actualizacion] — solo la comprobación de «¿hay versión nueva?», que es
    # una lectura a GitHub. Actualizar sigue siendo cosa del vigilante del host:
    # ver core/actualizacion.py.
    Ajuste("actualizacion", "comprobar_version", BOOLEANO, True, env="ACTUALIZACION_COMPROBAR",
           descripcion="Preguntar a GitHub si la versión publicada es más nueva que la instalada."),
    Ajuste("actualizacion", "repositorio", TEXTO, "FranciscoFdez05/PorfolioManager",
           env="ACTUALIZACION_REPO",
           descripcion="Repositorio «usuario/nombre» del que se lee la versión publicada."),
    Ajuste("actualizacion", "rama", TEXTO, "main", env="ACTUALIZACION_RAMA",
           descripcion="Rama del servidor. Con main se miran las releases; con otra, la propia rama."),
    Ajuste("actualizacion", "cache_minutos", ENTERO, 360, env="ACTUALIZACION_CACHE_MINUTOS",
           minimo=1, maximo=10080,
           descripcion="Cuánto vale la respuesta de GitHub antes de volver a preguntar."),
    Ajuste("actualizacion", "timeout_segundos", DECIMAL, 6.0, env="ACTUALIZACION_TIMEOUT",
           minimo=1.0, maximo=60.0,
           descripcion="Timeout de la consulta a GitHub. Hay alguien esperando a que pinte el panel."),

    # [avisos] — lo que el servidor vigila por su cuenta y cuenta por Telegram.
    # Qué tipos de aviso se mandan se elige en Ajustes > Telegram; aquí solo va
    # lo que es de despliegue.
    Ajuste("avisos", "alertas_intervalo_minutos", ENTERO, 5, env="AVISOS_ALERTAS_MINUTOS",
           minimo=0, maximo=1440,
           descripcion="Cada cuántos minutos se comprueban las alertas de precio de los activos. "
                       "0 las deja de vigilar (siguen saltando al refrescar un precio a mano)."),
    Ajuste("avisos", "reglas_intervalo_minutos", ENTERO, 5, env="AVISOS_REGLAS_MINUTOS",
           minimo=0, maximo=60,
           descripcion="Cada cuántos minutos se evalúan las reglas de alerta (caídas, subidas, "
                       "rentabilidad, cartera…), muestreando el precio de los activos vigilados. "
                       "0 las deja de vigilar."),
    Ajuste("avisos", "espacio_minimo_mb", ENTERO, 1024, env="AVISOS_ESPACIO_MINIMO_MB",
           minimo=0, maximo=10_000_000,
           descripcion="Aviso por Telegram cuando el disco de datos baja de estos MB libres. 0 lo apaga."),

    # [vigilante] — el proceso aparte que avisa si la aplicación no responde.
    # Tiene que ser otro proceso: una aplicación caída no puede avisar de que
    # está caída. Ver python/vigilante.py.
    Ajuste("vigilante", "url", TEXTO, "", env="VIGILANTE_URL",
           descripcion="Qué vigilar: una o varias «nombre=url» separadas por comas. Vacío = "
                       "http://127.0.0.1:<puerto>/api/health de esta máquina."),
    Ajuste("vigilante", "intervalo_segundos", ENTERO, 30, env="VIGILANTE_INTERVALO",
           minimo=5, maximo=3600,
           descripcion="Cada cuántos segundos se comprueba la aplicación."),
    Ajuste("vigilante", "fallos_para_avisar", ENTERO, 3, env="VIGILANTE_FALLOS",
           minimo=1, maximo=100,
           descripcion="Comprobaciones fallidas seguidas antes de avisar. Evita el aviso por un "
                       "reinicio de un par de segundos."),
    Ajuste("vigilante", "recordatorio_minutos", ENTERO, 60, env="VIGILANTE_RECORDATORIO_MINUTOS",
           minimo=0, maximo=10080,
           descripcion="Mientras siga caída, cada cuántos minutos se repite el aviso. 0 no lo repite."),

    # [wallets] — lectura de movimientos de wallets enlazadas (Cripto > Transacciones).
    # Las URL sí son ajustes, a diferencia de las de los proveedores de
    # cotizaciones: Esplora, el RPC de Solana y el de XRPL son APIs estándar que
    # un nodo propio sirve igual, y usar uno propio evita que un tercero vea qué
    # direcciones se consultan desde esta IP.
    Ajuste("wallets", "esplora_url", TEXTO, "https://mempool.space/api", env="WALLETS_ESPLORA_URL",
           descripcion="API Esplora para Bitcoin: mempool.space, blockstream.info/api o un nodo propio."),
    # Un ajuste de texto vacío vuelve al valor por defecto: para no usar
    # respaldo se pone la misma URL que en esplora_url.
    Ajuste("wallets", "esplora_url_respaldo", TEXTO, "https://blockstream.info/api",
           env="WALLETS_ESPLORA_URL_RESPALDO",
           descripcion="Esplora que se usa si la principal no conecta o falla. "
                       "Para no usar ninguna, pon la misma URL que la principal."),
    # Las Esploras públicas cortan las ráfagas con 429 y, si siguen, dejan de
    # aceptar conexiones desde la IP un tiempo. Con un nodo propio, 0.
    Ajuste("wallets", "esplora_intervalo_segundos", DECIMAL, 1.0, env="WALLETS_ESPLORA_INTERVALO",
           minimo=0, maximo=30,
           descripcion="Separación mínima entre dos llamadas a la misma Esplora. 0 para un nodo propio."),
    # Las ajenas (Satoshi, exchanges, ballenas) son casi todo el gasto de cada
    # pasada y rara vez se mueven. «Actualizar» las lee siempre en el momento.
    Ajuste("wallets", "ajenas_cada_minutos", ENTERO, 360, env="WALLETS_AJENAS_CADA_MINUTOS",
           minimo=0, maximo=10080,
           descripcion="Cada cuántos minutos, como poco, revisa la vigilancia las wallets ajenas. "
                       "0: en cada pasada, como las propias."),
    Ajuste("wallets", "solana_rpc_url", TEXTO, "https://api.mainnet-beta.solana.com",
           env="WALLETS_SOLANA_RPC_URL",
           descripcion="RPC JSON de Solana. El público limita mucho las peticiones; uno propio o de pago va mejor."),
    Ajuste("wallets", "xrpl_rpc_url", TEXTO, "https://s1.ripple.com:51234/", env="WALLETS_XRPL_RPC_URL",
           descripcion="RPC JSON de un servidor rippled (XRP Ledger)."),
    Ajuste("wallets", "max_movimientos", ENTERO, 200, env="WALLETS_MAX_MOVIMIENTOS", minimo=10, maximo=5000,
           descripcion="Movimientos más recientes que se leen por wallet en cada sincronización."),
    Ajuste("wallets", "gap_limit", ENTERO, 20, env="WALLETS_GAP_LIMIT", minimo=5, maximo=200,
           descripcion="Direcciones seguidas sin uso tras las que se deja de explorar una xpub (BIP 44)."),
    Ajuste("wallets", "max_historial", ENTERO, 1000, env="WALLETS_MAX_HISTORIAL", minimo=50, maximo=10000,
           descripcion="Movimientos que se pueden cargar como mucho en el historial de una wallet (Seguimiento)."),
    Ajuste("wallets", "max_tokens_visor", ENTERO, 40, env="WALLETS_MAX_TOKENS_VISOR", minimo=1, maximo=300,
           descripcion="Tokens de una wallet ETH/BNB cuyo saldo se pide a Etherscan en el visor (una llamada cada uno)."),
    # La sincronización corre dentro de la petición: tiene que acabar antes de
    # que gunicorn dé el worker por colgado ([gunicorn] timeout, 120 s).
    Ajuste("wallets", "plazo_segundos", ENTERO, 75, env="WALLETS_PLAZO_SEGUNDOS", minimo=10, maximo=600,
           descripcion="Tiempo máximo de una sincronización. Déjalo por debajo del timeout de gunicorn."),
    # La vigilancia no corre dentro de una petición, así que no la limita gunicorn:
    # puede esperar su turno aunque otra lectura comparta el ritmo de la misma API.
    Ajuste("wallets", "plazo_vigilancia_segundos", ENTERO, 300, env="WALLETS_PLAZO_VIGILANCIA_SEGUNDOS",
           minimo=10, maximo=1800,
           descripcion="Tiempo máximo de la lectura de una wallet en la vigilancia en segundo plano."),
    # Listas en el formato estándar Token Lists (tokenlists.org): cada token
    # lleva su chainId, así que una misma lista vale para Ethereum y BNB.
    Ajuste("wallets", "listas_tokens", LISTA,
           ("https://tokens.uniswap.org",
            "https://tokens.coingecko.com/uniswap/all.json",
            "https://tokens.coingecko.com/binance-smart-chain/all.json"),
           env="WALLETS_LISTAS_TOKENS", vaciarEsExplicito=True,
           descripcion="Listas públicas de tokens cuyos contratos salen verificados de entrada. Vacío: ninguna."),
    Ajuste("wallets", "listas_tokens_horas", ENTERO, 24, env="WALLETS_LISTAS_TOKENS_HORAS", minimo=1, maximo=720,
           descripcion="Cada cuántas horas se vuelven a descargar las listas públicas de tokens."),

    # [fiscal] — criterios que la normativa no deja cerrados.
    Ajuste("fiscal", "antiaplicacion_cripto_meses", OPCION, "12", env="FISCAL_ANTIAPLICACION_CRIPTO_MESES",
           permitidos=("0", "2", "12", "12-posterior"),
           descripcion="Regla de los dos meses para cripto: 0 (no se aplica), 2, 12 (antes y después de la "
                       "venta) o 12-posterior (solo recompras del año siguiente, art. 33.5.e)."),

    # [rutas] — las lee core.paths. Relativas a la raíz del proyecto, o
    # absolutas si se quiere sacar los datos fuera del directorio del código.
    Ajuste("rutas", "datos", TEXTO, "data", env="PORTFOLIO_DATA_DIR",
           descripcion="Directorio de bases de datos, JSON de configuración y backups."),
    Ajuste("rutas", "logs", TEXTO, "logs", env="PORTFOLIO_LOGS_DIR",
           descripcion="Directorio de logs."),
    Ajuste("rutas", "claves", TEXTO, "API", env="PORTFOLIO_API_DIR",
           descripcion="Directorio de las claves de API cifradas."),
)

_POR_NOMBRE = {ajuste.nombre: ajuste for ajuste in CATALOGO}

if len(_POR_NOMBRE) != len(CATALOGO):
    raise RuntimeError("Hay ajustes duplicados en CATALOGO")


def declaracion(nombre: str) -> Ajuste:
    """Declaración de un ajuste por su nombre 'seccion.opcion'."""
    try:
        return _POR_NOMBRE[nombre]
    except KeyError:
        raise KeyError(f"Ajuste no declarado: {nombre!r}. Añádelo a CATALOGO.") from None


def obtener(nombre: str):
    """Valor efectivo de un ajuste. Se resuelve en cada llamada.

    No se cachea a propósito: `config_ini` ya evita releer el fichero mientras
    no cambie su mtime, y resolver en vivo es lo que permite editar config.ini
    con el servidor arrancado.
    """
    return declaracion(nombre).leer()


# ── Accesos con nombre ────────────────────────────────────────────────────────
# Se prefieren a obtener("...") en el resto del código: una errata en la cadena
# es un fallo en tiempo de ejecución, mientras que una en el nombre de la
# función la ve el linter.

def host() -> str:
    return obtener("server.host")


def puerto() -> int:
    return obtener("server.port")


def modoDebug() -> bool:
    return obtener("server.debug")


def httpsActivado() -> bool:
    return obtener("server.https_activado")


def cookieSameSite() -> str:
    """SameSite de la cookie de sesión, degradado si la combinación no es válida.

    SameSite=None solo lo aceptan los navegadores junto a Secure; sin HTTPS
    delante, dejarlo tal cual haría que el navegador descartase la cookie y
    nadie pudiera iniciar sesión.
    """
    valor = obtener("server.cookie_samesite")

    if valor == "None" and not httpsActivado():
        log.warning(
            "[settings] cookie_samesite = None exige https_activado = true; se usa Lax."
        )
        return "Lax"

    return valor


def proxySaltos() -> int:
    """Cuántos proxies inversos de confianza hay delante de la aplicación.

    Es el número de saltos que ProxyFix debe descontar de las cabeceras
    `X-Forwarded-*`. Con 0 (el defecto, sin proxy) el middleware no se instala y
    esas cabeceras se ignoran, que es lo correcto cuando cualquiera puede
    inventárselas conectando directamente al puerto de gunicorn.
    """
    return obtener("server.proxy_saltos")


def maxCuerpoBytes() -> int:
    return obtener("server.max_cuerpo_mb") * 1024 * 1024


def maxSubidaBytes() -> int:
    return obtener("server.max_subida_mb") * 1024 * 1024


def nivelLog() -> str:
    return obtener("registros.nivel")


def formatoLog() -> str:
    return obtener("registros.formato")


def maxIntentosLogin() -> int:
    return obtener("seguridad.max_intentos_login")


def bloqueoSegundos() -> int:
    return obtener("seguridad.bloqueo_segundos")


def maxIpsVigiladas() -> int:
    return obtener("seguridad.max_ips_vigiladas")


def metodoHashPassword() -> str:
    """Cadena `method` de werkzeug para hashear la contraseña de acceso."""
    return f"pbkdf2:sha256:{obtener('seguridad.hash_iteraciones')}"


def sesionMaximaSegundos() -> int:
    """Duración máxima de una sesión desde el login, se use o no. 0 lo desactiva."""
    return obtener("seguridad.sesion_maxima_minutos") * 60


def escriturasPorMinuto() -> int:
    return obtener("seguridad.escrituras_por_minuto")


def codigo2faMinutos() -> int:
    return obtener("seguridad.codigo_2fa_minutos")


def intentosCodigo2fa() -> int:
    return obtener("seguridad.intentos_codigo_2fa")


def reenvio2faSegundos() -> int:
    return obtener("seguridad.reenvio_2fa_segundos")


def segundoPasoSegundos() -> int:
    """Segundos que admite el segundo paso del login desde que se acertó la contraseña."""
    return obtener("seguridad.segundo_paso_minutos") * 60


def fallos2faPorHora() -> int:
    """Fallos de código o frase por hora, sumando todas las IPs, que suspenden el login con 2FA."""
    return obtener("seguridad.fallos_2fa_por_hora")


def escriturasPesadasPorHora() -> int:
    return obtener("seguridad.escrituras_pesadas_por_hora")


def cspActivada() -> bool:
    return obtener("seguridad.csp_activada")


def cspOrigenesScripts() -> list:
    return obtener("seguridad.csp_origenes_scripts")


def backupSqliteTimeout() -> int:
    return obtener("backups.sqlite_timeout_segundos")


def dbTimeout() -> int:
    return obtener("base_datos.timeout_segundos")


def dbBusyTimeoutMs() -> int:
    return obtener("base_datos.busy_timeout_ms")


def healthQuickCheckTtlSegundos() -> int:
    return obtener("base_datos.health_quick_check_ttl_segundos")


def historicoTtlSegundos() -> int:
    return obtener("mercado.historico_ttl_segundos")


def cotizacionTtlSegundos() -> int:
    return obtener("mercado.cotizacion_ttl_segundos")


def serieMapaTtlSegundos() -> int:
    return obtener("mercado.serie_mapa_ttl_segundos")


def ordenRespaldoProveedores() -> list:
    return obtener("mercado.orden_respaldo")


def reposoLimiteSegundos() -> int:
    return obtener("mercado.reposo_limite_segundos")


def maxPeticionesParalelas() -> int:
    return obtener("mercado.max_peticiones_paralelas")


def snapshotIntervaloMinimo() -> int:
    return obtener("mercado.snapshot_intervalo_minimo_segundos")


def snapshotServidorActivo() -> bool:
    return obtener("mercado.snapshot_servidor")


def snapshotServidorGracia() -> int:
    return obtener("mercado.snapshot_servidor_gracia_segundos")


def tareasEnWeb() -> bool:
    return obtener("server.tareas_en_web")


def proveedorTimeout() -> float:
    return obtener("proveedores.timeout_segundos")


def proveedorTimeoutConexion() -> float:
    return obtener("proveedores.timeout_conexion_segundos")


def proveedorReintentos() -> int:
    return obtener("proveedores.reintentos")


def walletsEsploraUrl() -> str:
    return obtener("wallets.esplora_url")


def walletsEsploraUrlRespaldo() -> str:
    return obtener("wallets.esplora_url_respaldo")


def walletsEsploraIntervalo() -> float:
    return obtener("wallets.esplora_intervalo_segundos")


def walletsAjenasCadaMinutos() -> int:
    return obtener("wallets.ajenas_cada_minutos")


def backupsReplicaDir() -> str:
    return obtener("backups.replica_dir")


def backupsReplicaMaxCopias() -> int:
    return obtener("backups.replica_max_copias")


def fiscalAntiaplicacionCriptoMeses() -> int:
    """Meses de la regla de antiaplicación para criptomonedas; 0 la desactiva."""
    return int(str(obtener("fiscal.antiaplicacion_cripto_meses")).split("-", 1)[0])


def fiscalAntiaplicacionCriptoSoloPosteriores() -> bool:
    """¿Solo cuentan las recompras posteriores a la venta (art. 33.5.e)?"""
    return str(obtener("fiscal.antiaplicacion_cripto_meses")).endswith("-posterior")


def walletsSolanaRpcUrl() -> str:
    return obtener("wallets.solana_rpc_url")


def walletsXrplRpcUrl() -> str:
    return obtener("wallets.xrpl_rpc_url")


def walletsMaxMovimientos() -> int:
    return obtener("wallets.max_movimientos")


def walletsGapLimit() -> int:
    return obtener("wallets.gap_limit")


def walletsMaxHistorial() -> int:
    return obtener("wallets.max_historial")


def walletsMaxTokensVisor() -> int:
    return obtener("wallets.max_tokens_visor")


def walletsPlazoSegundos() -> int:
    return obtener("wallets.plazo_segundos")


def walletsPlazoVigilanciaSegundos() -> int:
    return obtener("wallets.plazo_vigilancia_segundos")


def walletsListasTokens() -> list:
    return obtener("wallets.listas_tokens")


def walletsListasTokensHoras() -> int:
    return obtener("wallets.listas_tokens_horas")


def proveedorCambioVigencia() -> int:
    return obtener("proveedores.cambio_vigencia_segundos")


def proveedorCambioObsoletoMax() -> int:
    return obtener("proveedores.cambio_obsoleto_max_segundos")


def proveedorAvisoMargenSegundos() -> int:
    return obtener("proveedores.aviso_margen_segundos")


def proveedorBackoffInicial() -> float:
    return obtener("proveedores.backoff_inicial_segundos")


def proveedorBackoffMaximo() -> float:
    return obtener("proveedores.backoff_maximo_segundos")


def proveedorMaxRetryAfter() -> float:
    return obtener("proveedores.max_retry_after_segundos")


def proveedorMaxRespuestaBytes() -> int:
    return obtener("proveedores.max_respuesta_mb") * 1024 * 1024


def proveedorUserAgent() -> str:
    return obtener("proveedores.user_agent")

def alertasIntervaloSegundos() -> int:
    return obtener("avisos.alertas_intervalo_minutos") * 60


def reglasIntervaloSegundos() -> int:
    """Segundos entre pasadas de las reglas de alerta (0 = apagadas)."""
    return obtener("avisos.reglas_intervalo_minutos") * 60


def espacioMinimoBytes() -> int:
    return obtener("avisos.espacio_minimo_mb") * 1024 * 1024


def vigilanteUrl() -> str:
    return obtener("vigilante.url")


def vigilanteIntervalo() -> int:
    return obtener("vigilante.intervalo_segundos")


def vigilanteFallos() -> int:
    return obtener("vigilante.fallos_para_avisar")


def vigilanteRecordatorioSegundos() -> int:
    return obtener("vigilante.recordatorio_minutos") * 60


def comprobarVersionRemota() -> bool:
    return obtener("actualizacion.comprobar_version")


def actualizacionRepositorio() -> str:
    return obtener("actualizacion.repositorio")


def actualizacionRama() -> str:
    return obtener("actualizacion.rama")


def actualizacionCacheSegundos() -> int:
    return obtener("actualizacion.cache_minutos") * 60


def actualizacionTimeout() -> float:
    return obtener("actualizacion.timeout_segundos")


# ── Diagnóstico y validación ──────────────────────────────────────────────────

def _origen(ajuste: Ajuste) -> str:
    """De dónde sale el valor efectivo: entorno, config.ini o el defecto."""
    if ajuste.env and os.environ.get(ajuste.env, "").strip():
        return "entorno"

    if config_ini.leerConfig().get(ajuste.seccion, ajuste.opcion, fallback="").strip():
        return "config.ini"

    return "defecto"


def _comoTexto(valor) -> str:
    """Valor tal y como se escribiría en config.ini o en el .env."""
    if isinstance(valor, bool):
        return "true" if valor else "false"
    if isinstance(valor, (list, tuple)):
        return ", ".join(str(item) for item in valor)
    return str(valor)


# Variables que fija el propio despliegue, no quien configura la instalación.
# docker-compose.yml las escribe en el contenedor a propósito, porque ahí el
# valor correcto no es el del fichero: config.ini lo comparte la instalación sin
# Docker, donde no hay proxy delante ni volúmenes montados en /app. Avisar de
# ellas sería un aviso en cada arranque que no señala ningún fallo, y de esos
# nacen los logs que nadie lee.
#
# `tests/test_settings.py` comprueba que esta lista siga cubriendo exactamente
# lo que fija docker-compose.yml: añadir allí un override y olvidarlo aquí
# volvería a llenar el arranque de ruido.
FIJADAS_POR_EL_DESPLIEGUE = frozenset({
    "PORT",
    "PROXY_FIX_HOPS",
    "PORTFOLIO_DATA_DIR",
    "PORTFOLIO_LOGS_DIR",
    "PORTFOLIO_API_DIR",
    # El servicio `vigilante` de docker-compose.yml apunta a la aplicación por
    # el nombre del servicio, no por localhost.
    "VIGILANTE_URL",
    # Con el servicio worker, la web no arranca los hilos de fondo.
    "PORTFOLIO_TAREAS_EN_WEB",
    # La réplica de copias vive en /app/replica dentro del contenedor; en el
    # host se elige con PORTFOLIO_HOST_REPLICA_DIR.
    "BACKUPS_REPLICA_DIR",
})


def _esElDeFabrica(ajuste: Ajuste, valor) -> bool:
    """¿El fichero trae este ajuste tal y como se distribuye?"""
    if ajuste.tipo == LISTA:
        return list(valor) == list(ajuste.defecto)
    return valor == ajuste.defecto


def sombras() -> list[str]:
    """Ajustes escritos en config.ini a los que una variable de entorno tapa.

    Es el mismo fallo que se comió las claves de API en la 1.6.0: dos sitios
    donde configurar lo mismo, uno de ellos con prioridad y ninguna señal de
    cuál manda. Quien editaba el fichero veía su valor ahí escrito, la
    aplicación usaba el otro, y no había forma de notarlo salvo deducirlo del
    comportamiento.

    La precedencia no cambia —el entorno tiene que poder sobrescribir, es lo que
    permite ajustar una máquina concreta sin tocar el fichero versionado— pero
    deja de ser invisible: cada choque sale en el log al arrancar, y
    `docker-up.sh` los enseña en la terminal antes de levantar el stack.

    Se avisa solo de lo que es una decisión perdida, que son dos condiciones:

    * Los dos valores **difieren**. Repetir en el .env el mismo valor que ya
      está en el fichero es redundante, pero no engaña a nadie.
    * El del fichero **no es el de fábrica**. config.ini se distribuye con todas
      las opciones escritas en su valor por defecto para que sirvan de
      documentación (lo garantiza `testConfigIniCoincideConLosDefectosDelCatalogo`),
      así que una línea sin tocar no es la decisión de nadie. Sin esto, el flujo
      que recomienda el README —config.ini como referencia, los cambios en el
      .env— avisaría en todos los arranques de todos los overrides, y un aviso
      que sale siempre no lo lee nadie.

    Queda fuera, entonces, exactamente un caso: alguien editó config.ini, y el
    .env está deshaciendo esa edición sin decirlo.
    """
    avisos = []

    for ajuste in CATALOGO:
        if not ajuste.env or ajuste.env in FIJADAS_POR_EL_DESPLIEGUE:
            continue

        if not os.environ.get(ajuste.env, "").strip():
            continue

        if not config_ini.leerConfig().has_option(ajuste.seccion, ajuste.opcion):
            continue

        delFichero = ajuste.leer(usarEntorno=False)
        efectivo = ajuste.leer()

        if delFichero == efectivo or _esElDeFabrica(ajuste, delFichero):
            continue

        avisos.append(
            f"[{ajuste.seccion}] {ajuste.opcion} = {_comoTexto(delFichero)} en config.ini, "
            f"pero manda {ajuste.env}={_comoTexto(efectivo)} del entorno (.env): "
            f"el fichero dice una cosa y la aplicación usa otra"
        )

    return avisos


def diagnostico(incluirDescripcion: bool = False) -> list[dict]:
    """Configuración efectiva completa, con el origen de cada valor.

    Aquí no hay nada sensible: el catálogo no admite secretos (ver el docstring
    del módulo), así que se puede volcar al log o exponer en Ajustes sin filtrar
    claves. `atajo.fichero_clave` es una ruta, no la clave.
    """
    filas = []

    for ajuste in CATALOGO:
        fila = {
            "nombre": ajuste.nombre,
            "valor": ajuste.leer(),
            "defecto": list(ajuste.defecto) if ajuste.tipo == LISTA else ajuste.defecto,
            "origen": _origen(ajuste),
        }
        if incluirDescripcion:
            fila["descripcion"] = ajuste.descripcion
        filas.append(fila)

    return filas


def validar() -> list[str]:
    """Revisa la configuración entera y devuelve los avisos encontrados.

    Se llama al arrancar. Devuelve la lista en vez de lanzar para que un ajuste
    dudoso no impida arrancar: `config_ini` ya recorta al rango válido, así que
    la app siempre tiene un valor con el que funcionar y el aviso solo sirve
    para que el problema se vea en el log.
    """
    avisos = []

    for ajuste in CATALOGO:
        crudo = config_ini.leerConfig().get(ajuste.seccion, ajuste.opcion, fallback=None)

        if crudo is None or not crudo.strip():
            continue

        # Con un override por entorno, el valor efectivo no sale del fichero:
        # compararlo con lo escrito en config.ini daría un aviso inventado
        # ("port = 5000 fuera de rango" cuando el efectivo es el 5099 del
        # entorno). El valor del entorno lo valida config_ini al resolverlo, y
        # del choque entre los dos sitios avisa `sombras()` más abajo.
        if _origen(ajuste) == "entorno":
            continue

        valor = ajuste.leer()

        # Un valor que no sobrevive tal cual a su propia declaración es un
        # error de escritura ("abc" donde iba un número) o está fuera de rango.
        if ajuste.tipo in (ENTERO, DECIMAL):
            try:
                original = float(crudo.strip().replace(",", "."))
            except ValueError:
                avisos.append(f"[{ajuste.seccion}] {ajuste.opcion} = {crudo.strip()!r} no es un número; se usa {valor}")
                continue
            if float(valor) != original:
                avisos.append(
                    f"[{ajuste.seccion}] {ajuste.opcion} = {crudo.strip()} fuera del rango "
                    f"[{ajuste.minimo}, {ajuste.maximo}]; se usa {valor}"
                )

        elif ajuste.tipo == OPCION and crudo.strip().lower() not in {str(p).lower() for p in ajuste.permitidos}:
            avisos.append(
                f"[{ajuste.seccion}] {ajuste.opcion} = {crudo.strip()!r} no está entre "
                f"{', '.join(str(p) for p in ajuste.permitidos)}; se usa {valor}"
            )

        elif ajuste.tipo == BOOLEANO and not config_ini.esBooleanoValido(crudo):
            avisos.append(f"[{ajuste.seccion}] {ajuste.opcion} = {crudo.strip()!r} no es booleano; se usa {valor}")

    # Lo escrito en config.ini que no llega a usarse porque el .env lo tapa.
    avisos.extend(sombras())

    # Comprobaciones que cruzan varios ajustes: cada uno es válido por separado,
    # pero la combinación no funciona.
    if obtener("server.max_subida_mb") < obtener("server.max_cuerpo_mb"):
        avisos.append(
            "[server] max_subida_mb es menor que max_cuerpo_mb: las importaciones "
            "quedarían más limitadas que una petición normal"
        )

    if obtener("proveedores.backoff_maximo_segundos") < obtener("proveedores.backoff_inicial_segundos"):
        avisos.append("[proveedores] backoff_maximo_segundos es menor que backoff_inicial_segundos")

    if obtener("atajo.activado") and not obtener("atajo.redes_permitidas"):
        avisos.append("[atajo] activado = true sin redes_permitidas: se rechazarán todas las peticiones")

    if obtener("server.debug"):
        avisos.append("[server] debug = true: no lo dejes activado en producción")

    # ── TLS y proxy inverso ───────────────────────────────────────────────────
    # La aplicación nunca termina TLS por sí misma: si hay HTTPS, lo pone un
    # proxy delante. De ahí que estos dos ajustes casi siempre vayan juntos y
    # que cada combinación suelta signifique un despliegue a medio configurar.
    https = obtener("server.https_activado")
    saltos = obtener("server.proxy_saltos")

    if https and not saltos:
        avisos.append(
            "[server] https_activado = true con proxy_saltos = 0: el TLS lo termina "
            "un proxy, así que sin proxy_saltos la IP registrada en el log, en el "
            "límite de escrituras y en el bloqueo de login será la del proxy para "
            "todas las peticiones"
        )

    if saltos and not https:
        avisos.append(
            "[server] proxy_saltos > 0 con https_activado = false: la cookie de "
            "sesión sale sin Secure, así que puede acabar viajando en claro"
        )

    return avisos


def registrarConfiguracion() -> None:
    """Vuelca al log los avisos y los ajustes cuyo valor no es el de fábrica.

    Cuando algo va raro en el servidor, la primera pregunta es «¿con qué
    configuración está corriendo esto?». Dejarlo escrito al arrancar la
    responde sin tener que reconstruirla a mano entre config.ini y el entorno.

    Se filtra por valor y no por origen a propósito: config.ini trae escritas
    todas las opciones para que sirvan de documentación, así que listar "lo que
    no viene del defecto" imprimiría el catálogo entero y no se leería.
    """
    for aviso in validar():
        log.warning("[config] %s", aviso)

    modificados = [
        fila for fila in diagnostico()
        if fila["valor"] != fila["defecto"]
    ]

    if not modificados:
        log.info("[config] %d ajustes, todos en su valor por defecto", len(CATALOGO))
        return

    log.info(
        "[config] %d ajustes; fuera del valor por defecto: %s",
        len(CATALOGO),
        ", ".join(f"{fila['nombre']}={fila['valor']} ({fila['origen']})" for fila in modificados),
    )
