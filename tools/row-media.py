"""Clips, first frames and page colours for the row. Usage: python3 tools/row-media.py <folder of recordings>"""
import json, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from PIL import Image

rec, root = Path(sys.argv[1]), Path(__file__).resolve().parent.parent
pics, old = root / 'public/static/images/p', root / 'public/static/images/work'
ff = lambda *a: subprocess.run(['ffmpeg', '-v', 'error', '-y', *map(str, a)], check=True)
H264 = ['-an', '-c:v', 'libx264', '-preset', 'slow', '-pix_fmt', 'yuv420p', '-movflags', '+faststart']

def recorded(name, crop, wide, ready, first, crf, hold=0.0, poster='first'):
    d = rec / name; frames = json.loads((d / 'list.json').read_text())
    k = next(i for i, (f, t) in enumerate(frames) if t - frames[0][1] >= first and ready(d / f)); frames = frames[k:]
    with open(d / 'list.txt', 'w') as o:
        for (f, t), nxt in zip(frames, [*(x[1] for x in frames[1:]), frames[-1][1] + hold]): o.write(f"file '{d / f}'\nduration {max(0.001, nxt - t):.4f}\n")
        o.write(f"file '{d / frames[-1][0]}'\n")
    out = pics / f'{name}.mp4'
    ff('-f', 'concat', '-safe', '0', '-i', d / 'list.txt', '-vf', f'crop={crop},scale={wide}:-2:flags=lanczos,fps=30', '-crf', crf, *H264, out)
    return still(out, name, last=poster == 'last')

def cropped(name, crop, crf=20):
    out = pics / f'{name}.mp4'
    ff('-i', old / f'{name}.mp4', *(['-vf', f'crop={crop}'] if crop else []), '-crf', crf, *H264, out)
    return still(out, name)

def still(clip, name, last=False):
    png = rec / f'{name}.png'
    ff(*(['-sseof', '-0.2'] if last else []), '-i', clip, '-frames:v', 1, png)
    im = Image.open(png).convert('RGB'); im.save(pics / f'{name}.webp', quality=84, method=6)
    return name

def grown(f):  # Penflow's paper has reached its full height and its settings are out of the picture
    im = Image.open(f).convert('RGB'); return im.getpixel((1300, 1070))[0] > 10 and im.getpixel((700, 1490))[0] < 60
with ThreadPoolExecutor() as pool:
    jobs = [pool.submit(recorded, 'penflow', '1540:1000:520:542', 1540, grown, 0, 20, 2.4, 'last'),
            pool.submit(recorded, 'diri', '2580:1626:0:0', 1720, lambda f: True, 3.2, 23),
            pool.submit(cropped, 'flip', '360:506:196:0', 26), pool.submit(cropped, 'cosmic', '358:506:196:0'),
            pool.submit(cropped, 'kepaia', '', 25), pool.submit(cropped, 'light', '')]
    clips = [j.result() for j in jobs]

def tone(name):
    """The colour around the outside of a picture, so the page can carry on from it."""
    im = Image.open(pics / f'{name}.webp').convert('RGB'); w, h = im.size; im = im.resize((64, 64), Image.BOX)
    edge = [im.getpixel(p) for i in range(64) for p in ((i, 1), (i, 62), (1, i), (62, i))]
    c = [sorted(x[k] for x in edge)[len(edge) // 2] for k in range(3)]
    lum = sum(k * ((v / 255) / 12.92 if v <= 10 else ((v / 255 + 0.055) / 1.055) ** 2.4) for k, v in zip((0.2126, 0.7152, 0.0722), c))
    return {'w': w, 'h': h, 'tone': '#%02x%02x%02x' % tuple(c), 'dark': lum < 0.18, 'clip': name in clips}
names = ['diri', 'penflow', 'agents', 'family', 'surf', 'eyeballing', 'driving', 'knob', 'horizon', 'meshgrad', 'pointer', 'optima', 'ds', *[c for c in clips if c not in ('diri', 'penflow')]]
(root / 'src/data/row-media.json').write_text(json.dumps({n: tone(n) for n in names}, indent=1) + '\n')
