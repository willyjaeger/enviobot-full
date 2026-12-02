"""Corre EN EL SERVIDOR (se manda por ssh). Aplica la migracion 010 de EnvioBot Full: columna nueva inbound_shipments.pdf_fecha (fecha del ultimo PDF cargado de cada colecta).
Solo agrega una columna que admite vacio: no cambia datos existentes ni toca Pedidos.
Apaga enviobot-full, guarda un respaldo de la tabla, aplica el SQL, vuelve a prender y verifica la columna y que el servicio responda. Nunca muestra claves.
"""
import os
import subprocess
import sys
import time

RAIZ = "/var/www/enviobot-full"
SERVICIO = "enviobot-full"
SQL = RAIZ + "/backend/migration_010_fecha_pdf.sql"


def sh(cmd, **kw):
    return subprocess.run(cmd, capture_output=True, text=True, **kw)


def leer_env():
    d = {}
    for l in open(RAIZ + "/backend/.env", encoding="utf-8").read().splitlines():
        if "=" in l and not l.lstrip().startswith("#"):
            k, v = l.split("=", 1)
            d[k.strip()] = v.strip().strip('"').strip("'")
    return d


def servicio_ok():
    if sh(["systemctl", "is-active", "--quiet", SERVICIO]).returncode != 0:
        return False
    r = sh(["curl", "-s", "-o", "/dev/null", "-w", "%{http_code}", "http://127.0.0.1:5001/"])
    return r.stdout.strip() in ("200", "301", "302")


def main():
    if not os.path.exists(SQL):
        print("Falta " + SQL + ": desplegar primero")
        return 1
    e = leer_env()
    entorno = dict(os.environ, MYSQL_PWD=e["DB_PASSWORD"])
    base = ["-h", e.get("DB_HOST", "localhost"), "-P", e.get("DB_PORT", "3306"), "-u", e["DB_USER"]]
    fallo = False
    sh(["systemctl", "stop", SERVICIO])
    try:
        os.makedirs(RAIZ + "/backups", exist_ok=True)
        resp = RAIZ + "/backups/inbound_shipments_antes_010_" + time.strftime("%Y%m%d_%H%M%S") + ".sql"
        r = sh(["mysqldump"] + base + ["--single-transaction", e["DB_NAME"], "inbound_shipments"], env=entorno)
        if r.returncode != 0 or not r.stdout:
            print("No pude hacer el respaldo de la tabla; no se toca nada:", r.stderr.strip()[:200])
            return 1
        with open(resp, "w", encoding="utf-8") as f:
            f.write(r.stdout)
        print("Respaldo de la tabla:", resp)
        with open(SQL, encoding="utf-8") as f:
            r = sh(["mysql"] + base + [e["DB_NAME"]], env=entorno, input=f.read())
        if r.returncode != 0:
            print("Migracion 010: FALLO:", r.stderr.strip()[:300])
            fallo = True
        r = sh(["mysql"] + base + ["-N", "-e", "SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() "
               "AND TABLE_NAME='inbound_shipments' AND COLUMN_NAME='pdf_fecha'", e["DB_NAME"]], env=entorno)
        ok = r.stdout.strip() == "1"
        fallo = fallo or not ok
        print("Migracion 010: columna pdf_fecha:", "OK" if ok else "NO ESTA")
    finally:
        sh(["systemctl", "start", SERVICIO])
        time.sleep(4)
    if not servicio_ok():
        print("El servicio no responde. Estado:")
        print(sh(["systemctl", "status", SERVICIO, "--no-pager", "-n", "8"]).stdout[-600:])
        return 1
    print("Servicio funcionando." + (" REVISAR: la migracion fallo." if fallo else " Migracion 010 aplicada."))
    return 1 if fallo else 0


sys.exit(main())
