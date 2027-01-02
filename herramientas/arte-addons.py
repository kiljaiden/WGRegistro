"""Saca de RaiderPoints y Campañas de Guerra (arte propio) las piezas de sus páginas: web/img/rp y web/img/cdg.
Uso: python herramientas/arte-addons.py <carpeta RaiderPoints-tools> <carpeta CampanasDeGuerra/src>"""
import sys, pathlib
from PIL import Image
rp, cdg = map(pathlib.Path, sys.argv[1:3]); W = pathlib.Path(__file__).resolve().parent.parent / 'web/img'
def guarda(im, n, q=88): (W / n).parent.mkdir(exist_ok=True); im.save(W / (n + '.webp'), quality=q, method=6)
# el logo se recorta igual que en tools/logo.py, pero a más tamaño
src = (rp / 'tools/logo.py').read_text(encoding='utf-8').split('# emblema')[0]
d = {'__file__': str(rp / 'tools/logo.py')}; exec(src, d)
guarda(d['premul'](d['np'].clip(d['a'] * 1.12, 0, 255), d['m'], d['caja'](150, 172, 1780, 1802), 480), 'rp/logo')
M = rp / 'addon/RaiderPoints/Media'; guarda(Image.open(M / 'Blason.tga').convert('RGBA').crop((32, 4, 224, 252)), 'rp/blason'); guarda(Image.open(M / 'Emblema.tga').convert('RGBA'), 'rp/emblema')
S = next(cdg.rglob('estandarte_a.tga')).parent
for n in ('logo', 'estandarte_a', 'estandarte_h', 'medalla_a', 'medalla_h', 'fondo_a', 'fondo_h', 'cabecera_a', 'cabecera_h', 'pendon'): guarda(Image.open(S / (n + '.tga')).convert('RGBA'), 'cdg/' + n)
for f in sorted(W.glob('*/*.webp')):
    if f.parent.name in ('rp', 'cdg'): print(f.parent.name, f.name, Image.open(f).size, f.stat().st_size // 1024, 'KB')
