"""Genera web/img/iconos.webp y web/js/nucleo/iconos335.js con los iconos de los hechizos de 3.3.5.
Uso: python herramientas/generar-iconos.py <carpeta del cliente 3.3.5> <carpeta con mpq.py> <ids.json> [ids2.json...]
Los ids son los hechizos vistos en registros reales; se suman todos los de clase. Solo lee el cliente."""
import glob, io, json, os, struct, sys
cliente, herr, listas = sys.argv[1], sys.argv[2], sys.argv[3:]
sys.path.insert(0, herr)
from PIL import Image
from mpq import MPQ
RAIZ = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'web')
D = os.path.join(cliente, 'Data')
loc = next(x for x in os.listdir(D) if x.lower() in ('eses', 'esmx', 'enus', 'engb'))
def abrir(*n):
    r = []
    for x in n:
        p = os.path.join(D, x)
        if os.path.exists(p): r.append(MPQ(p))
    return r
LOC = abrir(*[f'{loc}/{x}.MPQ' for x in (f'patch-{loc}-3', f'patch-{loc}-2', f'patch-{loc}', f'lichking-locale-{loc}', f'expansion-locale-{loc}', f'locale-{loc}')])
GEN = abrir(*[x + '.MPQ' for x in ('patch-3', 'patch-2', 'patch', 'lichking', 'expansion', 'common-2', 'common')])
def buscar(n, arcs):
    for a in arcs:
        d = a.read(n)
        if d: return d
def dbc(n):
    d = buscar('DBFilesClient\\' + n + '.dbc', LOC + GEN)
    _, r, fc, rs, _ = struct.unpack('<4s4I', d[:20])
    return [struct.unpack_from('<%di' % fc, d, 20 + i * rs) for i in range(r)], d[20 + r * rs:]
ids = set()
for l in listas: ids |= set(json.load(open(l)))
filas, _ = dbc('Spell')
ic, st = dbc('SpellIcon')
nombre = {r[0]: st[r[1]:st.index(b'\0', r[1])].decode('latin1').split('\\')[-1].lower() for r in ic}
de = {r[0]: nombre.get(r[133], '') for r in filas if r[0] in ids or r[208] in (3, 4, 5, 6, 7, 8, 9, 10, 11, 15)}
# hechizos sin icono propio (rueda dentada o interrogante): se quedan sin dibujo
de = {k: v for k, v in de.items() if v and v not in ('trade_engineering', 'temp', 'inv_misc_questionmark')}
usados = {v for k, v in de.items() if k in ids}
T, COLS, hojas, orden = 32, 48, [], []
for n in sorted(usados | {'inv_misc_questionmark', 'ability_meleedamage'}):
    b = buscar('Interface\\Icons\\' + n + '.blp', GEN + LOC)
    if not b: continue
    try: im = Image.open(io.BytesIO(b)).convert('RGB')
    except Exception: continue
    w = im.width; q = round(w * .07)
    hojas.append(im.crop((q, q, w - q, w - q)).resize((T, T), Image.LANCZOS)); orden.append(n)
hoja = Image.new('RGB', (T * COLS, T * -(-len(hojas) // COLS)))
for i, im in enumerate(hojas): hoja.paste(im, (i % COLS * T, i // COLS * T))
hoja.save(os.path.join(RAIZ, 'img', 'iconos.webp'), quality=72, method=6)
pos = {n: i for i, n in enumerate(orden)}
B = lambda n: (lambda f, n: f(f, n))(lambda f, n: ('' if n < 36 else f(f, n // 36)) + '0123456789abcdefghijklmnopqrstuvwxyz'[n % 36], n)
porIcono = {}
for k, v in de.items():
    if v in pos: porIcono.setdefault(pos[v], []).append(k)
def difs(a):
    a = sorted(a); return ' '.join(B(x - (a[i - 1] if i else 0)) for i, x in enumerate(a))
txt = '|'.join(difs(porIcono.get(i, [])) for i in range(len(orden)))
open(os.path.join(RAIZ, 'js', 'nucleo', 'iconos335.js'), 'w', encoding='utf-8', newline='\n').write(
f"""// WargamesLogs - qué icono de img/iconos.webp lleva cada hechizo. Generado con herramientas/generar-iconos.py; no editar a mano.
const S = '{txt}';
export const COLUMNAS = {COLS}, TOTAL = {len(orden)}, CUERPO = {pos['ability_meleedamage']}, NADIE = {pos['inv_misc_questionmark']};
const M = new Map([[1, CUERPO]]);
S.split('|').forEach((s, k) => {{ let a = 0; if (s) for (const x of s.split(' ')) {{ a += parseInt(x, 36); M.set(a, k); }} }});
export function casilla(id) {{ return M.has(id) ? M.get(id) : NADIE; }}
""")
print('hechizos', len(de), 'iconos', len(orden), 'hoja', hoja.size, os.path.getsize(os.path.join(RAIZ, 'img', 'iconos.webp')) // 1024, 'KB', 'tabla', len(txt) // 1024, 'KB', 'vistos sin icono', len([i for i in ids if i not in de]))
