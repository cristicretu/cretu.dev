"""Turns the bakes into what the page loads.  uvx --with pillow --with numpy python tools/lift/pack.py <bakes dir> <public/static/lift>"""
import os, sys
import numpy as np
from PIL import Image

SRC, OUT = sys.argv[1:3]
rgb = lambda n: np.asarray(Image.open(f'{SRC}/{n}.png').convert('RGB')).astype(float) / 255
HOLE = {'desktop': (47, 66, 1117, 823, 1440), 'phone': (18, 58, 372, 588, 390)}

for v in ('desktop', 'phone'):
    for s in ('open', 'shut', 'dark'):
        f = f'{SRC}/{v}-{s}.png'
        if not os.path.exists(f): continue
        im = Image.open(f).convert('RGB').point([min(255, round(i * g)) for g in ((1, .994, .992) if s == 'open' else (.99, .992, 1.02)) for i in range(256)])  # settle both on the same grey
        if v == 'phone': im = im.resize((975, 2110), Image.LANCZOS)
        if s == 'open':  # nobody sees what the page covers
            x0, y0, x1, y1, w = HOLE[v]; k = im.width / w
            im.paste((230, 230, 229), tuple(round(n * k) for n in (x0, y0, x1, y1)))
        im.save(f'{OUT}/{v}-{s}.avif', quality=56, speed=3, subsampling='4:2:0')
    if not os.path.exists(f'{SRC}/{v}-down.png'): continue
    # The lamp's own light, as amber with an alpha.
    c = np.clip(rgb(f'{v}-lit') - .004, 0, 1); a = c.max(2, keepdims=True)
    h, w = a.shape[:2]; yy, xx = np.mgrid[:h, :w]
    a = a * np.clip((1 - np.hypot(xx - w / 2, yy - h / 2) / (w / 2)) / .3, 0, 1)[..., None]
    tint = np.ones_like(c) * (1, .60, .24)  # the film look washes amber out, so it's put back; the sign uses the same one
    Image.fromarray((np.concatenate([tint, np.clip(a * 1.1, 0, 1)], 2) * 255).round().astype('uint8')).save(f'{OUT}/{v}-lit.webp', quality=80)
    # The shade a pressed cap falls into, as black with an alpha.
    up, down = rgb(f'{v}-up').mean(2), rgb(f'{v}-down').mean(2)
    k = 1 - np.clip(down / np.maximum(up, .02), 0, 1); k[k < .03] = 0
    n = k.shape[0]; yy, xx = np.mgrid[:n, :k.shape[1]]; k[np.hypot(xx - n / 2, yy - n / 2) < n / 4] = .08
    im = np.zeros((*k.shape, 4)); im[..., 3] = k
    Image.fromarray((im * 255).round().astype('uint8')).save(f'{OUT}/{v}-down.webp', quality=80)
for f in sorted(os.listdir(OUT)): print(f, os.path.getsize(f'{OUT}/{f}'))
