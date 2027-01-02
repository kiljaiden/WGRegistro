"""Iconos redondos de los addons, de la lámina hecha con Flow (Logos-Flow/iconos-web) -> web/img/addons/*.webp   Uso: python herramientas/iconos-addons.py lamina.webp"""
import sys, pathlib
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd
W = pathlib.Path(__file__).resolve().parent.parent / 'web/img/addons'; W.mkdir(exist_ok=True)
i = Image.open(sys.argv[1]).convert('RGB'); a = np.asarray(i).astype(int); verde = (a[..., 1] - np.maximum(a[..., 0], a[..., 2])) > 90
et, n = nd.label(nd.binary_opening(~verde, iterations=2)); cajas = sorted([c for k, c in enumerate(nd.find_objects(et)) if (et[c] == k + 1).sum() > 40000], key=lambda c: (c[0].start // 400, c[1].start)); assert len(cajas) == 4, len(cajas)
for nombre, (y, x) in zip(('raiderpoints', 'raiderpoints-lite', 'campanas', 'wargameslogs'), cajas):
    m = i.crop((x.start + 3, y.start + 3, x.stop - 3, y.stop - 3)).resize((1000, 1000), Image.LANCZOS).convert('RGBA'); k = Image.new('L', (1000, 1000)); ImageDraw.Draw(k).ellipse((3, 3, 996, 996), fill=255); m.putalpha(k)
    for lado, s in ((320, ''), (64, '-p')): m.convert('RGBa').resize((lado, lado), Image.LANCZOS).convert('RGBA').save(W / f'{nombre}{s}.webp', quality=88, method=6)
