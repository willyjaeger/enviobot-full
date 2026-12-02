"""Cuál PDF de una colecta es el más nuevo (pedido de Guillermo, 2026-12-02).

Si se vuelve a subir el PDF de una colecta que ya está cargada, vale el último que generó Mercado Libre. Para saber cuál es, se
usa la fecha en que se creó el PDF (viene dentro del archivo) y, si no la trae, la fecha del archivo en la compu de quien lo sube.
Todo en UTC sin zona; solo al mostrar se pasa a hora de Argentina. Funciones puras, para probarlas solas.
"""
from datetime import datetime, timedelta, timezone

MARGEN = timedelta(minutes=2)   # dos PDF generados casi juntos no se consideran uno más viejo que otro
ARGENTINA = timedelta(hours=3)


def _a_utc_sin_zona(f):
    if f is None:
        return None
    if f.tzinfo is not None:
        f = f.astimezone(timezone.utc).replace(tzinfo=None)
    return f


def fecha_del_pdf(contenido, modificado_ms=None):
    """Fecha de creación del PDF (UTC sin zona). Sale de los datos del archivo y, si no están, de la fecha del archivo en la compu
    (`modificado_ms`, milisegundos desde 1970, lo manda el navegador). None si no hay ninguna."""
    try:
        import io
        import pypdf
        meta = pypdf.PdfReader(io.BytesIO(contenido)).metadata
        f = meta.creation_date if meta else None
        if f is not None:
            f = _a_utc_sin_zona(f)
            if f.year >= 2020:
                return f
    except Exception:
        pass
    try:
        ms = float(modificado_ms)
        if ms > 0:
            return datetime.fromtimestamp(ms / 1000.0, tz=timezone.utc).replace(tzinfo=None)
    except (TypeError, ValueError, OverflowError, OSError):
        pass
    return None


def es_mas_viejo(nuevo, guardado):
    """True si el PDF que se sube es anterior al que ya se cargó. Sin alguna de las dos fechas no se puede saber: no se frena."""
    if nuevo is None or guardado is None:
        return False
    return nuevo < guardado - MARGEN


def en_hora_argentina(f):
    """'01/12 a las 10:30' para mostrar."""
    if f is None:
        return ''
    a = f - ARGENTINA
    return f"{a.day:02d}/{a.month:02d} a las {a.hour:02d}:{a.minute:02d}"
