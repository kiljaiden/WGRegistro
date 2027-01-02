"""Estandartes y emblemas de la Alianza y la Horda con las texturas del propio juego -> web/img/cdg/estandarte_*.webp y medalla_*.webp
Uso: python herramientas/arte-bandos.py <carpeta con los .blp>   (battlealliancelogo01, battlehordelogo01, hordebanner01 de common.mpq; alliance-logo y horde-logo de Interface/Timer, 5.4.8)"""
import sys, pathlib
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage as nd
D = pathlib.Path(sys.argv[1]); W = pathlib.Path(__file__).resolve().parent.parent / 'web/img/cdg'
abre = lambda n: Image.open(D / (n + '.blp')).convert('RGBA')
def rellena(a, m):                                        # tapa la zona m con la tela de alrededor (suavizado repetido)
    a = a.astype(float); b = a.copy(); i = nd.distance_transform_edt(m, return_distances=False, return_indices=True); b[m] = a[i[0], i[1]][m]
    for s in (9, 5, 3) * 6: g = np.dstack([nd.gaussian_filter(b[..., c], s) for c in range(3)]); b[m] = g[m]
    return b
# Alianza: la tela de los campos de batalla; el hueco negro de arriba (por donde pasa el poste) se rellena de tela
a = np.asarray(abre('battlealliancelogo01')); t = a[..., :3].astype(float); m = np.zeros(a.shape[:2]); m[0:55, 79:179] = 1
i, d = t[:60, 22:72].mean(1), t[:60, 190:236].mean(1); q = np.clip((np.arange(256) - 47) / 166, 0, 1)[None, :, None]
f = t.copy(); f[:60] = nd.gaussian_filter1d(i, 6, axis=0)[:, None] * (1 - q) + nd.gaussian_filter1d(d, 6, axis=0)[:, None] * q; f[:60] *= (1 + .07 * np.sin(np.arange(256) / 9 + np.arange(60)[:, None] / 7))[..., None]
m = np.maximum(m, nd.gaussian_filter(m, (2, 9)) * 1.0)[..., None]
A = Image.fromarray(np.dstack([t * (1 - m) + f * m, a[..., 3]]).clip(0, 255).astype('uint8'), 'RGBA')
# Horda: la tela cosida de los estandartes de Orgrimmar con el emblema de los campos de batalla
h = np.asarray(abre('hordebanner01')); g = h[..., :3].astype(int); yy, xx = np.mgrid[:256, :256]
m = nd.binary_dilation((g.max(2) < 120) & (yy > 62) & (yy < 190) & (xx > 24) & (xx < 234), iterations=5)
H = Image.fromarray(np.dstack([rellena(h[..., :3], m), h[..., 3]]).clip(0, 255).astype('uint8'), 'RGBA')
b = np.asarray(abre('battlehordelogo01')).astype(int); r, v, z = b[..., 0], b[..., 1], b[..., 2]
e = ((r - (v + z) / 2 < 70) & (yy > 50) & (yy < 236) & (xx > 46) & (xx < 208)); et, n = nd.label(e); t = nd.sum(e, et, range(1, n + 1)); e = np.isin(et, [i + 1 for i in range(n) if t[i] > 60])
E = Image.fromarray(np.dstack([b[..., :3], nd.gaussian_filter(e.astype(float), .7) * 255]).clip(0, 255).astype('uint8'), 'RGBA'); E = E.crop(E.getchannel('A').getbbox())
E = E.resize((round(E.width * .95), round(E.height * .95)), Image.LANCZOS); H.alpha_composite(E, (128 - E.width // 2, 52))

def metal(w, h, claro, oscuro, vertical=False):           # barra redonda con su brillo
    n = h if not vertical else w; t = np.linspace(-1, 1, n); l = np.clip(1 - (t + .35) ** 2 * .75, .12, 1)[:, None]; fila = np.array(oscuro) + (np.array(claro) - np.array(oscuro)) * l
    a = np.repeat(fila[:, None], w if not vertical else h, 1); a = a if not vertical else a.transpose(1, 0, 2)
    return Image.fromarray(a.astype('uint8'), 'RGB').convert('RGBA')
def estandarte(tela, palo, remate, punta):
    k = 4; im = Image.new('RGBA', (300 * k, 400 * k)); t = tela.resize((232 * k, 272 * k), Image.LANCZOS)
    im.alpha_composite(metal(11 * k, 372 * k, *palo, vertical=True), (144 * k + 2, 24 * k)); im.alpha_composite(t, (34 * k, 42 * k))
    im.alpha_composite(metal(268 * k, 15 * k, *palo), (16 * k, 34 * k)); d = ImageDraw.Draw(im)
    def bola(x, y, r):
        for i in range(r * k, 0, -1): q = i / (r * k); c = tuple(int(remate[1][j] + (remate[0][j] - remate[1][j]) * (1 - q) ** .7) for j in range(3)); o = (1 - q) * r * k * .35; d.ellipse([x * k - i - o, y * k - i - o, x * k + i - o, y * k + i - o], fill=c + (255,))
    for x in (34, 262): im.alpha_composite(metal(9 * k, 21 * k, *remate), (x * k - 4 * k, 31 * k))
    if punta: d.polygon([(150 * k, 1 * k), (163 * k, 24 * k), (150 * k, 36 * k), (137 * k, 24 * k)], fill=remate[1] + (255,)); d.polygon([(150 * k, 4 * k), (150 * k, 33 * k), (140 * k, 24 * k)], fill=remate[0] + (255,))
    else: bola(150, 27, 10)
    bola(13, 41, 11); bola(287, 41, 11)
    im = im.resize((600, 800), Image.LANCZOS); s = Image.new('RGBA', im.size); s.putalpha(im.getchannel('A').filter(ImageFilter.GaussianBlur(7)).point(lambda x: int(x * .55))); s.alpha_composite(im); return s
ORO = ((255, 226, 120), (120, 78, 14))
estandarte(A, ((214, 190, 150), (70, 52, 36)), ORO, True).save(W / 'estandarte_a.webp', quality=88, method=6)
estandarte(H, ((150, 104, 66), (42, 25, 15)), ((196, 190, 182), (48, 42, 40)), False).save(W / 'estandarte_h.webp', quality=88, method=6)
for f, n in (('a', 'alliance-logo'), ('h', 'horde-logo')):
    i = abre(n); c = (127, 128); i = i.crop((c[0] - 106, c[1] - 106, c[0] + 106, c[1] + 106)); i.save(W / f'medalla_{f}.webp', quality=92, method=6)
