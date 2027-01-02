#!/usr/bin/env python3
"""Crea los zips de WargamesLogs en dist/: la web, el addon para cada versión del juego y la fuente completa.
Uso: python3 herramientas/empaquetar.py"""
import shutil, zipfile, pathlib
VERSION = "1.9.0"  # la web
ADDON = "1.5.0"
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
lua = ["Letra.lua", "Jefes.lua", "WGRegistro.lua", "Tiempos.lua", "LICENCIA.txt"]
for cliente, interfaz in CLIENTES.items():
    with zipfile.ZipFile(dist / f"WGRegistro-addon-{ADDON}-{cliente}.zip", "w", zipfile.ZIP_DEFLATED) as z:
        # Letra.lua usa funciones que 2.4.3 no tiene
        fuera = ["Letra.lua"] if cliente == "2.4.3" else []
        t = toc.replace("## Interface: 30300", f"## Interface: {interfaz}")
        for f in fuera: t = t.replace(f + "\n", "")
        z.writestr("WGRegistro/WGRegistro.toc", t)
        for f in lua:
            if f not in fuera: z.write(raiz / "addon/WGRegistro" / f, f"WGRegistro/{f}")
# las descargas de la web: el mismo zip, con nombre fijo para que el enlace no cambie
descargas = raiz / "web/descargas"; descargas.mkdir(exist_ok=True)
for cliente in CLIENTES:
    shutil.copyfile(dist / f"WGRegistro-addon-{ADDON}-{cliente}.zip", descargas / f"WGRegistro-{cliente}.zip")
# RaiderPoints, su Lite y Campañas de Guerra, desde sus carpetas de trabajo: NUNCA desde un cliente, que lleva datos de personajes.
import re, json
PAQ = {}
for nombre, origen in {"RaiderPoints": "RaiderPoints-tools/addon/RaiderPoints", "RaidPoints": "RaiderPoints-tools/addon-lite/RaidPoints", "CampanasDeGuerra": "CampanasDeGuerra/src"}.items():
    o = raiz.parent / origen
    if not o.is_dir(): raise SystemExit(f"falta {o}")
    zip_dir(descargas / f"{nombre}.zip", o, nombre, excluir=("Cuentas.lua",))  # Cuentas.lua es de cada jugador: así no se le pisa al actualizar
    PAQ[nombre] = (f"{nombre}.zip", re.search(r"## Version: *([\d.]+)", (o / f"{nombre}.toc").read_text(encoding="utf-8"))[1])
for cliente in CLIENTES: PAQ[f"WGRegistro-{cliente}"] = (f"WGRegistro-{cliente}.zip", ADDON)
(raiz / "web/js/nucleo/descargasGen.js").write_text("// Lo escribe herramientas/empaquetar.py\nexport const PAQUETES = " + json.dumps({k: {"archivo": a, "version": v, "peso": (descargas / a).stat().st_size} for k, (a, v) in PAQ.items()}, indent=1) + ";\n", encoding="utf-8", newline="\n")
zip_dir(dist / f"WGRegistro-web-{VERSION}.zip", raiz / "web", "wg-registro-web")
zip_dir(dist / f"WGRegistro-fuente-{VERSION}.zip", raiz, "wg-registro", excluir=("dist", "node_modules"))
for f in sorted(dist.iterdir()):
    print(f"{f.name}  {f.stat().st_size // 1024} KB")
