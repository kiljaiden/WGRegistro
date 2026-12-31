#!/usr/bin/env python3
"""Crea los zips de WG Registro en dist/: la web, el addon para cada versión del juego y la fuente completa.
Uso: python3 herramientas/empaquetar.py"""
import shutil, zipfile, pathlib
VERSION = "1.1.0"
raiz = pathlib.Path(__file__).resolve().parent.parent
dist = raiz / "dist"; dist.mkdir(exist_ok=True)
CLIENTES = {"2.4.3": 20400, "3.3.5": 30300, "4.3.4": 40300, "5.4.8": 50400, "7.3.5": 70300}

def zip_dir(destino, carpeta, prefijo, excluir=()):
    with zipfile.ZipFile(destino, "w", zipfile.ZIP_DEFLATED) as z:
        for p in sorted(carpeta.rglob("*")):
            rel = p.relative_to(carpeta)
            if p.is_dir() or any(part in excluir for part in rel.parts):
                continue
            z.write(p, f"{prefijo}/{rel.as_posix()}")

toc = (raiz / "addon/WGRegistro/WGRegistro.toc").read_text(encoding="utf-8")
lua = (raiz / "addon/WGRegistro/WGRegistro.lua").read_bytes()
for cliente, interfaz in CLIENTES.items():
    with zipfile.ZipFile(dist / f"WGRegistro-addon-{VERSION}-{cliente}.zip", "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("WGRegistro/WGRegistro.toc", toc.replace("## Interface: 30300", f"## Interface: {interfaz}"))
        z.writestr("WGRegistro/WGRegistro.lua", lua)
        z.write(raiz / "addon/WGRegistro/LICENCIA.txt", "WGRegistro/LICENCIA.txt")
# las descargas de la web: el mismo zip, con nombre fijo para que el enlace no cambie
descargas = raiz / "web/descargas"; descargas.mkdir(exist_ok=True)
for cliente in CLIENTES:
    shutil.copyfile(dist / f"WGRegistro-addon-{VERSION}-{cliente}.zip", descargas / f"WGRegistro-{cliente}.zip")
zip_dir(dist / f"WGRegistro-web-{VERSION}.zip", raiz / "web", "wg-registro-web")
zip_dir(dist / f"WGRegistro-fuente-{VERSION}.zip", raiz, "wg-registro", excluir=("dist", "node_modules"))
for f in sorted(dist.iterdir()):
    print(f"{f.name}  {f.stat().st_size // 1024} KB")
