"""Gestionar los aparatos que entran por HTTPS: cerrar su sesión, bloquear su IP.

Aquí van las reglas de cada acción, sin nada de Flask: qué se comprueba antes
de pedir credenciales, qué se hace y qué se cuenta por Telegram. La
verificación de identidad (contraseña y segundo factor) la hace la ruta, que es
quien tiene la sesión y los contadores de intentos (`routes/tls.py`).

Cada acción tiene dos fases, y en ese orden:

1. `comprobar()`: lo que se puede decir **sin** pedir la contraseña. Que el
   aparato exista, que la IP sea válida y, sobre todo, que la acción no te deje
   fuera a ti. Va primero para no gastar un código de 2FA ni un intento de
   contraseña en algo que se iba a rechazar de todas formas.
2. `ejecutar()`: solo después de que la ruta haya verificado la identidad.
   Vuelve a pasar por `comprobar()`, porque entre una cosa y otra el estado ha
   podido cambiar (otro worker, otra pestaña).

Patrón Strategy: `ACCIONES` asocia cada nombre con su pareja de funciones, y la
ruta no sabe nada de ninguna en concreto. Añadir una acción es añadir una
entrada, sin tocar la verificación.
"""

import logging
from collections.abc import Callable
from dataclasses import dataclass

from core import sesion, tls_aparatos, tls_bloqueos

log = logging.getLogger(__name__)


class GestionRechazada(Exception):
    """La acción no se puede hacer. Lleva el mensaje para el usuario y el estado HTTP."""

    def __init__(self, mensaje: str, estado: int = 409):
        super().__init__(mensaje)
        self.estado = estado


@dataclass(frozen=True)
class Contexto:
    """Desde dónde se pide la acción.

    Attributes:
        ipActual: IP de la petición (`request.remote_addr`).
        sidActual: Identificador de la sesión de la petición.
    """

    ipActual: str | None
    sidActual: str | None


@dataclass(frozen=True)
class Resultado:
    """Lo que ha pasado, para la respuesta y para el aviso.

    Attributes:
        mensaje: Texto corto para el panel.
        aviso: Texto para Telegram y el log, sin la IP de quien lo pidió (la
            añade la ruta).
    """

    mensaje: str
    aviso: str


@dataclass(frozen=True)
class Accion:
    comprobar: Callable[[str, Contexto], object]
    ejecutar: Callable[[str, Contexto], Resultado]


def _nombreAparato(aparato: dict) -> str:
    quien = " en ".join(p for p in (aparato.get("navegador"), aparato.get("sistema")) if p)
    return f"{aparato.get('ip')} ({quien})" if quien else str(aparato.get("ip"))


def _revocar(sids: list[str]) -> int:
    """Revoca `sids` y los borra de las fichas. Devuelve cuántas se han cerrado.

    Raises:
        GestionRechazada: 500 si no se ha podido guardar la revocación. Mejor
            decirlo que dar por cerrada una sesión que sigue valiendo.
    """
    if not sids:
        return 0
    if not sesion.revocar(sids):
        raise GestionRechazada("No se ha podido guardar el cierre de sesión en el servidor.", 500)
    if not tls_aparatos.quitarSesiones(sids):
        # La revocación ya vale; solo queda desactualizado el contador de la ficha.
        log.warning("[tls] Sesiones revocadas, pero no se han podido quitar de aparatos.json")
    return len(sids)


# ── Cerrar la sesión de un aparato ────────────────────────────────────────────

def _comprobarCerrarSesion(aparatoId: str, contexto: Contexto) -> dict:
    aparato = tls_aparatos.buscar(aparatoId) if aparatoId else None
    if aparato is None:
        raise GestionRechazada("Ese aparato ya no está en la lista. Actualízala.", 404)
    sesiones = aparato.get("sesiones") or []
    if not sesiones:
        raise GestionRechazada("Ese aparato no tiene ninguna sesión apuntada que cerrar.")
    if contexto.sidActual and contexto.sidActual in sesiones:
        raise GestionRechazada(
            "Es la sesión desde la que estás ahora. Para salir de este aparato usa «Cerrar sesión»."
        )
    return aparato


def _cerrarSesion(aparatoId: str, contexto: Contexto) -> Resultado:
    aparato = _comprobarCerrarSesion(aparatoId, contexto)
    cerradas = _revocar(list(aparato["sesiones"]))
    nombre = _nombreAparato(aparato)
    plural = "sesión" if cerradas == 1 else "sesiones"
    return Resultado(
        mensaje=f"Cerrada{'s' if cerradas != 1 else ''} {cerradas} {plural} en {nombre}",
        aviso=f"Se ha cerrado la sesión del aparato {nombre} desde Ajustes › HTTPS.",
    )


# ── Bloquear y desbloquear una IP ─────────────────────────────────────────────

def _ipValida(objetivo: str) -> str:
    ip = tls_bloqueos.normalizarIp(objetivo)
    if not ip:
        raise GestionRechazada("Eso no es una dirección IP.", 400)
    return ip


def _comprobarBloquear(objetivo: str, contexto: Contexto) -> str:
    ip = _ipValida(objetivo)
    if tls_bloqueos.esProtegida(ip):
        raise GestionRechazada(
            "Las direcciones de loopback (127.0.0.1, ::1) no se pueden bloquear: por ahí entran el "
            "healthcheck del contenedor y el acceso de emergencia desde el propio servidor."
        )
    if ip == tls_bloqueos.normalizarIp(contexto.ipActual):
        raise GestionRechazada(
            f"{ip} es la dirección desde la que estás entrando: bloquearla te dejaría fuera."
        )
    return ip


def _bloquear(objetivo: str, contexto: Contexto) -> Resultado:
    ip = _comprobarBloquear(objetivo, contexto)
    try:
        if not tls_bloqueos.bloquear(ip):
            raise GestionRechazada("No se ha podido guardar el bloqueo en el servidor.", 500)
    except tls_bloqueos.ListaLlena as e:
        raise GestionRechazada(str(e)) from e
    # Se cierran también sus sesiones: si no, al desbloquearla volverían a
    # valer, y quien bloquea a un aparato no espera encontrárselo dentro luego.
    sesiones = [s for s in tls_aparatos.sesionesDeIp(ip) if s != contexto.sidActual]
    cerradas = _revocar(sesiones)
    extra = f" y cerradas {cerradas} sesiones" if cerradas > 1 else (" y cerrada su sesión" if cerradas else "")
    return Resultado(
        mensaje=f"{ip} bloqueada{extra}",
        aviso=f"Se ha bloqueado la IP {ip} desde Ajustes › HTTPS{extra}.",
    )


def _comprobarDesbloquear(objetivo: str, _contexto: Contexto) -> str:
    ip = _ipValida(objetivo)
    if ip not in {e["ip"] for e in tls_bloqueos.lista()}:
        raise GestionRechazada(f"{ip} no está bloqueada.", 404)
    return ip


def _desbloquear(objetivo: str, contexto: Contexto) -> Resultado:
    ip = _comprobarDesbloquear(objetivo, contexto)
    if not tls_bloqueos.desbloquear(ip):
        raise GestionRechazada("No se ha podido guardar el desbloqueo en el servidor.", 500)
    return Resultado(mensaje=f"{ip} desbloqueada", aviso=f"Se ha desbloqueado la IP {ip} desde Ajustes › HTTPS.")


ACCIONES: dict[str, Accion] = {
    "cerrarSesion": Accion(_comprobarCerrarSesion, _cerrarSesion),
    "bloquear": Accion(_comprobarBloquear, _bloquear),
    "desbloquear": Accion(_comprobarDesbloquear, _desbloquear),
}


def _accion(nombre: str) -> Accion:
    accion = ACCIONES.get(nombre)
    if accion is None:
        raise GestionRechazada("Acción desconocida.", 400)
    return accion


def comprobar(nombre: str, objetivo: str, contexto: Contexto) -> None:
    """Rechaza antes de pedir credenciales lo que no se va a poder hacer.

    Raises:
        GestionRechazada: Con el motivo y el estado HTTP.
    """
    _accion(nombre).comprobar(objetivo, contexto)


def ejecutar(nombre: str, objetivo: str, contexto: Contexto) -> Resultado:
    """Hace la acción. Solo se llama con la identidad ya verificada.

    Raises:
        GestionRechazada: Si ha dejado de poderse hacer o no se ha podido guardar.
    """
    return _accion(nombre).ejecutar(objetivo, contexto)


__all__ = ["ACCIONES", "Contexto", "GestionRechazada", "Resultado", "comprobar", "ejecutar"]
