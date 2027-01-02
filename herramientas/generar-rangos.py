"""Recorta las láminas de escudos de rango hechas con Flow (Logos-Flow/herramientas/rangos.mjs) -> web/img/rp/rangos.webp
Hoja de 13 columnas y 2 filas: arriba los rangos de RaiderPoints, abajo los de DungeonPoints, en el orden de addons.js.
Uso: python herramientas/generar-rangos.py A.webp B.webp C.webp D.webp E.webp"""
import sys, pathlib
import numpy as np
from PIL import Image
from scipy import ndimage as nd
LADO = 168
def piezas(f, n, filas, cols):
    a = np.asarray(Image.open(f).convert('RGB')).astype(float); r, g, b = a[..., 0], a[..., 1], a[..., 2]
    magenta = np.median(a[:8].reshape(-1, 3), 0)[0] > 128
    k = np.clip((np.minimum(r, b) - g if magenta else g - np.maximum(r, b)) / 255, 0, 1)      # cuánto hay de fondo
    alfa = np.clip(1 - (k - .12) / .6, 0, 1); alfa[k < .2] = 1
    if magenta: t = np.minimum(r, b) - g; q = (t > 0) & (k > .04); m = np.minimum(np.minimum(r, b), g + 255 * .04); r, b = np.where(q, r - t + 10, r), np.where(q, b - t + 10, b)
    else: g = np.where(g > np.maximum(r, b), np.maximum(r, b), g)
    et, c = nd.label(alfa > .5); tam = nd.sum(alfa > .5, et, range(1, c + 1)); cen = nd.center_of_mass(alfa > .5, et, range(1, c + 1)); H, W = alfa.shape; fuera = []
    for i in range(n):
        y, x = divmod(i, cols); mios = [j + 1 for j in range(c) if tam[j] > 12 and int(cen[j][0] * filas / H) == y and int(cen[j][1] * cols / W) == x]
        s = nd.binary_dilation(np.isin(et, mios), iterations=2); im = Image.fromarray(np.dstack([r, g, b, alfa * s * 255]).clip(0, 255).astype('uint8'), 'RGBA'); im = im.crop(im.getchannel('A').point(lambda v: 255 * (v > 40)).getbbox())
        im = im.convert('RGBa'); im.thumbnail((LADO - 4, LADO - 4), Image.LANCZOS); im = im.convert('RGBA'); z = Image.new('RGBA', (LADO, LADO)); z.paste(im, ((LADO - im.width) // 2, (LADO - im.height) // 2)); fuera.append(z)
    return fuera
A, B, C, D, E = sys.argv[1:6]; a, b, c, d, e = piezas(A, 6, 3, 3), piezas(B, 6, 3, 3), piezas(C, 4, 2, 2), piezas(D, 4, 2, 2), piezas(E, 4, 2, 2)
rp = a + b[:4] + [c[0]] + b[4:]; dp = c[1:] + d + e[:2] + [e[3]]
h = Image.new('RGBA', (13 * LADO, 2 * LADO))
for y, l in enumerate((rp, dp)):
    for x, im in enumerate(l): h.paste(im, (x * LADO, y * LADO))
f = pathlib.Path(__file__).resolve().parent.parent / 'web/img/rp/rangos.webp'; h.save(f, quality=86, method=6); print(h.size, f.stat().st_size // 1024, 'KB')
