"""Genera web/js/nucleo/datosCdg.js, web/img/cdg/iconos.webp, web/img/zonas/*.webp y pruebas/relojes-cdg.json.
Ejecuta el código del addon con relojes-cdg.lua: si cambia la rotación en el addon, basta con volver a pasarlo.
Uso: python herramientas/generar-relojes-cdg.py <lua.exe> <carpeta CampanasDeGuerra/src> <carpeta del cliente 3.3.5> <carpeta con mpq.py>     Solo lee el cliente."""
import io, json, os, subprocess, sys
lua, src, cliente, herr = sys.argv[1:5]
sys.path.insert(0, herr)
from PIL import Image
from mpq import MPQ
AQUI = os.path.dirname(os.path.abspath(__file__)); RAIZ = os.path.join(AQUI, '..')
sal = subprocess.run([lua, os.path.join(AQUI, 'relojes-cdg.lua'), src], capture_output=True, check=True).stdout.decode('utf-8').strip().splitlines()
D, P = json.loads(sal[0]), json.loads(sal[1])
Dt = os.path.join(cliente, 'Data'); loc = next(x for x in os.listdir(Dt) if x.lower() in ('eses', 'esmx', 'enus', 'engb'))
N = ['patch-3', 'patch-2', 'patch', 'lichking', 'expansion', 'common-2', 'common'] + [f'{loc}/{x}' for x in (f'patch-{loc}-3', f'patch-{loc}-2', f'patch-{loc}', f'lichking-locale-{loc}', f'expansion-locale-{loc}', f'locale-{loc}')]
ARCS = [MPQ(os.path.join(Dt, x + '.MPQ')) for x in N if os.path.exists(os.path.join(Dt, x + '.MPQ'))]
def imagen(n):
    for a in ARCS:
        d = a.read(n)
        if d: return Image.open(io.BytesIO(d)).convert('RGBA')
# iconos
nombres = sorted({x[-1] for k in ('bonos', 'capitales', 'operaciones', 'casos') for x in D[k]} | {m['icono'] for m in D['minis']} | {'inv_letter_02'})
T, C, caras, orden = 64, 10, [], {}
for n in nombres:
    im = imagen('Interface\\Icons\\' + n + '.blp')
    if not im: print('sin icono:', n); continue
    q = round(im.width * .07); orden[n] = len(caras); caras.append(im.convert('RGB').crop((q, q, im.width - q, im.height - q)).resize((T, T), Image.LANCZOS))
hoja = Image.new('RGB', (T * C, T * -(-len(caras) // C)))
for i, im in enumerate(caras): hoja.paste(im, (i % C * T, i // C * T))
hoja.save(os.path.join(RAIZ, 'web/img/cdg/iconos.webp'), quality=82, method=6)
# mapa de cada zona, con todo explorado (como UI/ZoneImage.lua)
Z = os.path.join(RAIZ, 'web/img/zonas'); os.makedirs(Z, exist_ok=True); peso = 0
for mapa, capas in D.pop('capas').items():
    L, B = Image.new('RGBA', (1024, 768)), f'Interface\\WorldMap\\{mapa}\\'
    for i in range(12):
        im = imagen(f'{B}{mapa}{i + 1}.blp')
        if not im: print('falta loseta:', mapa, i + 1); continue
        L.paste(im, (i % 4 * 256, i // 4 * 256))
    for i in range(0, len(capas), 5):
        n, w, h, x, y = capas[i:i + 5]; cols = -(-w // 256)
        for f in range(-(-h // 256)):
            for c in range(cols):
                im = imagen(f'{B}{n}{f * cols + c + 1}.blp')
                if im: L.alpha_composite(im.crop((0, 0, min(im.width, w - 256 * c), min(im.height, h - 256 * f))), (x + 256 * c, y + 256 * f))
    f = os.path.join(Z, mapa.lower() + '.webp'); L.convert('RGB').crop((0, 0, 1002, 668)).resize((600, 400), Image.LANCZOS).save(f, quality=62, method=6); peso += os.path.getsize(f)
D['iconos'], D['columnas'] = orden, C
js = json.dumps(D, ensure_ascii=False, separators=(',', ':')).replace('},{"', '},\n{"').replace('"]]],["', '"]]],\n["')
open(os.path.join(RAIZ, 'web/js/nucleo/datosCdg.js'), 'w', encoding='utf-8', newline='\n').write('// WargamesLogs - frentes, eventos y horarios de Campañas de Guerra. Generado con herramientas/generar-relojes-cdg.py; no editar a mano.\nexport const CDG = ' + js + ';\n')
open(os.path.join(RAIZ, 'pruebas/relojes-cdg.json'), 'w', encoding='utf-8', newline='\n').write(json.dumps(P, ensure_ascii=False, separators=(',', ':')))
print(len(orden), 'iconos,', len(os.listdir(Z)), 'mapas,', peso // 1024, 'KB;', len(js) // 1024, 'KB de datos;', len(P), 'horas de prueba')
