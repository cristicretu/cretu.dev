"""One format for every project in the row: an 8 by 5 plate. Usage: python3 tools/plates.py [name ...]  then python3 tools/thumbs.py
  window  a page or an app, in a window on a ground coloured from the project itself
  phone   an iPhone app, in iPhones on the same kind of ground: three screens, or one
  fill    a picture, a game or a graphic: it is the plate
  pair    two pictures, each half of the plate. The page takes its colour from the first
To add one: a line in PLATES, and its name in src/data/proto.ts. The ground is also the page's colour when it's open."""
import json, math, os, subprocess, sys, tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from PIL import Image, ImageChops, ImageDraw, ImageFilter

root = Path(__file__).resolve().parent.parent; pics = root / 'public/static/images/p'; out = pics / 'plate'
fun, new = Path.home() / 'fun', root / 'tools/plates'  # some come from their own projects, the rest are kept here
BEZEL = Path.home() / '.cache/design-eng-video/bezels/iphone-17/iPhone_17_Pro_Max_iPhone_17_Pro_Max_-_Silver_-_Portrait.png'  # from Apple, 1320 by 2868 screen at 75, 66
W, H, WIN = 1920, 1200, (1640, 1025)
store = fun / 'anara-tf56/apps/ios/AppStore/screenshots/iphone-6.9'

# name: (kind, picture or pictures, crop as left, top, right, bottom, hue in degrees if its own colour isn't right, clip, second it starts at). No picture: the clip's first frame
PLATES = {
    'repo-bloom': ('fill', None, None, None, new / 'repo-bloom.mp4'),
    'split-morph': ('window', None, None, None, new / 'split-morph.mp4'),
    'yt-drive': ('window', new / 'yt-drive.webp', (0, 0, 820, 512)),
    'pov': ('fill', Path.home() / 'code/pov/shots/teammate.jpg', (0, 90, 1440, 990)),
    'design-eng-video': ('fill', None, None, None, new / 'design-eng-video.mp4'),
    'reflex': ('window', new / 'reflex.webp', None),
    'diri': ('window', pics / 'diri.webp', (0, 0, 1720, 1075), None, pics / 'diri.mp4'),
    'one-engineer': ('window', fun / 'team-of-30/docs/title.png', (0, 225, 800, 725)),
    'lector': ('window', new / 'lector.webp', (1000, 940, 2760, 2040)),
    'kerf': ('window', fun / 'conta/docs/app/result-cash.png', None),
    'ubb': ('window', new / 'ubb.webp', None),
    'anara-ios': ('phone', [store / '01-home.png', store / '03-chat.png', store / '04-reader.png'], None),
    'chair-sumo': ('fill', new / 'chair-sumo.webp', None, None, new / 'chair-sumo.mp4'),
    'pathfinder': ('pair', [fun / 'thesis/figures/photos/blindfold_kitchen.jpg', fun / 'thesis/figures/bev_obstacles_corridor.png'], [(135, 290, 1175, 1590), (1253, 763, 2261, 2023)]),
    'anara-com': ('window', new / 'anara-com.webp', None),
    'penflow': ('fill', pics / 'penflow.webp', (0, 19, 1540, 981), None, pics / 'penflow.mp4'),
    'pointer': ('window', pics / 'pointer.webp', None),
    'agents': ('window', pics / 'agents.webp', (80, 0, 1520, 900)),
    'family': ('phone', pics / 'family.webp', (442, 0, 1214, 1229)),
    'optima': ('window', pics / 'optima.webp', (60, 0, 1540, 925)),
    'surf': ('fill', pics / 'surf.webp', (0, 0, 1472, 920)),
    'knob': ('window', pics / 'knob.webp', (264, 0, 1336, 670)),
    'kepaia': ('phone', pics / 'kepaia.webp', (300, 42, 504, 486), None, pics / 'kepaia.mp4'),
    'driving': ('fill', pics / 'driving.webp', (0, 40, 1600, 1040)),
    'flip': ('window', pics / 'flip.webp', None, None, pics / 'flip.mp4', 3),
    'eyeballing': ('window', pics / 'eyeballing.webp', None),
    'cosmic': ('window', pics / 'cosmic.webp', None, None, pics / 'cosmic.mp4'),
    'horizon': ('window', pics / 'horizon.webp', (13, 0, 1587, 984)),
    'meshgrad': ('fill', pics / 'meshgrad.webp', (96, 0, 1104, 630)),
    'ds': ('window', pics / 'ds.webp', (0, 60, 1546, 1026)),
    'light': ('fill', pics / 'light.webp', (0, 20, 800, 520), None, pics / 'light.mp4'),
}
L, C = float(os.environ.get('L', 0.38)), float(os.environ.get('C', 0.07))  # every ground is this light and this strong

def lin(v): v /= 255; return v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4
def lab(rgb):
    r, g, b = map(lin, rgb); l, m, s = (x ** (1 / 3) for x in (0.4122 * r + 0.5363 * g + 0.0515 * b, 0.2119 * r + 0.6807 * g + 0.1074 * b, 0.0883 * r + 0.2817 * g + 0.6300 * b))
    return 0.2105 * l + 0.7936 * m - 0.0041 * s, 1.9780 * l - 2.4286 * m + 0.4506 * s, 0.0259 * l + 0.7828 * m - 0.8087 * s
def rgb(l, c, h):
    a, b = c * math.cos(h), c * math.sin(h); x, y, z = ((l + 0.3963 * a + 0.2158 * b) ** 3, (l - 0.1056 * a - 0.0639 * b) ** 3, (l - 0.0895 * a - 1.2915 * b) ** 3)
    return tuple(round(255 * min(1, max(0, 12.92 * v if v <= 0.0031308 else 1.055 * v ** (1 / 2.4) - 0.055))) for v in (4.0767 * x - 3.3077 * y + 0.2310 * z, -1.2685 * x + 2.6098 * y - 0.3413 * z, -0.0042 * x - 0.7034 * y + 1.7076 * z))
def ground(im, hue=None):
    """The hue a picture has most of, at the one lightness and strength they all share. A picture without colour gets a quiet grey."""
    if hue is not None: return rgb(L, C, math.radians(hue))
    bins = [[0.0, 0.0, 0.0] for _ in range(36)]
    for p in im.convert('RGB').resize((96, 96), Image.BOX).getdata():
        _, a, b = lab(p); c = math.hypot(a, b)
        if c > 0.03: k = bins[int((math.degrees(math.atan2(b, a)) % 360) // 10)]; k[0] += c; k[1] += a; k[2] += b
    best = max(range(36), key=lambda i: bins[i - 1][0] + bins[i][0] * 2 + bins[(i + 1) % 36][0]); s, a, b = bins[best]
    return rgb(L, C, math.atan2(b, a)) if s > 1 else rgb(L, 0.008, math.radians(95))

def rounded(size, r):
    m = Image.new('L', (size[0] * 2, size[1] * 2), 0); ImageDraw.Draw(m).rounded_rectangle((0, 0, size[0] * 2 - 1, size[1] * 2 - 1), r * 2, fill=255); return m.resize(size, Image.LANCZOS)
def shade(plate, mask, at, blur, down, strength):
    s = Image.new('L', plate.size, 0); s.paste(mask, (at[0], at[1] + down)); s = s.filter(ImageFilter.GaussianBlur(blur)).point(lambda v: int(v * strength)); plate.paste((18, 16, 14), (0, 0), s)
def fit(im, box): k = min(box[0] / im.width, box[1] / im.height); return round(im.width * k) // 2 * 2, round(im.height * k) // 2 * 2

def make(name):
    kind, src, crop, hue, clip, start = (*PLATES[name], None, None, 0)[:6] if len(PLATES[name]) == 3 else (*PLATES[name], 0)[:6]; first = src[1] if isinstance(src, list) else src
    if kind == 'pair':
        halves = [Image.open(p).convert('RGB').crop(c).resize((W // 2, H), Image.LANCZOS) for p, c in zip(src, crop)]; im = Image.new('RGB', (W, H)); im.paste(halves[0], (0, 0)); im.paste(halves[1], (W // 2, 0)); src = first = crop = None
    im = im if kind == 'pair' else frame_at(clip, start) if start or not first else Image.open(first).convert('RGB'); im = im.crop(crop) if crop else im; hole = None
    if kind in ('fill', 'pair'): plate = im.resize((W, H), Image.LANCZOS); main = halves[0] if kind == 'pair' else plate; tone = edge(main); l, a, b = lab(tone); tone = tone if l < L and math.hypot(a, b) < C else ground(main, hue)  # a dark, quiet edge carries on into the page
    else:
        tone = ground(im, hue); plate = Image.new('RGB', (W, H), tone)
        if kind == 'window':
            size = fit(im, WIN); at = ((W - size[0]) // 2, (H - size[1]) // 2); m = rounded(size, 22)
            shade(plate, m, at, 44, 26, 0.26); shade(plate, m, at, 5, 3, 0.14); plate.paste(im.resize(size, Image.LANCZOS), at, m); hole = (at, size, m)
        else:
            frame = Image.open(BEZEL).convert('RGBA'); tall = round(1320 * im.height / im.width)
            for pic, dx in ((src[0], -580), (src[2], 580), (src[1], 0)) if isinstance(src, list) else ((im, 0),):  # always whole, always the same size
                w = 500; pic = pic if isinstance(pic, Image.Image) else Image.open(pic).convert('RGB'); part = pic.resize((1320, tall if tall < 2700 else 2868), Image.LANCZOS)  # a screen cut off at the top carries on in its own colour
                s = part.crop((0, 8, 1320, 9)).resize((1320, 2868)); s.paste(part, (0, 2868 - part.height)); glass = rounded(s.size, 172)
                body = Image.new('RGBA', frame.size, (0, 0, 0, 0)); body.paste(s, (75, 66), glass); body.alpha_composite(frame); h = round(w * frame.height / frame.width)
                body = body.resize((w, h), Image.LANCZOS); at = ((W - w) // 2 + dx, (H - h) // 2); a = body.getchannel('A'); shade(plate, a, at, 40, 26, 0.24); plate.paste(body, at, a)
                if clip:  # the clip plays behind the glass, so the camera and the frame stay in front of it
                    seen = Image.new('L', frame.size, 0); seen.paste(glass, (75, 66)); seen = ImageChops.multiply(seen, ImageChops.invert(frame.getchannel('A'))); k = w / frame.width
                    box = (round(75 * k), round(66 * k), round(1395 * k), round(2934 * k)); hole = ((at[0] + box[0], at[1] + box[1]), (box[2] - box[0], box[3] - box[1]), seen.resize((w, h), Image.LANCZOS).crop(box))
    plate.save(out / f'{name}.webp', quality=86, method=6)
    if clip: film(name, clip, crop, plate, hole, start)
    return name, {'w': W, 'h': H, 'tone': '#%02x%02x%02x' % tone, 'dark': sum(k * lin(v) for k, v in zip((0.2126, 0.7152, 0.0722), tone)) < 0.18, 'clip': bool(clip), 'ground': kind in ('window', 'phone')}

def edge(im):
    """The colour around the outside of a picture, so the page can carry on from it."""
    s = im.resize((64, 64), Image.BOX); e = [s.getpixel(p) for i in range(64) for p in ((i, 1), (i, 62), (1, i), (62, i))]; return tuple(sorted(x[k] for x in e)[len(e) // 2] for k in range(3))

def frame_at(clip, t):
    with tempfile.TemporaryDirectory() as d: subprocess.run(['ffmpeg', '-v', 'error', '-ss', str(t), '-i', str(clip), '-frames:v', '1', f'{d}/f.png'], check=True); return Image.open(f'{d}/f.png').convert('RGB')

def film(name, clip, crop, plate, hole, start):
    """The same plate with the clip playing where its picture is."""
    w = 1600 if hole and plate and hole[1][0] > 1000 else 1200; h = w * 5 // 8; cut = f'crop={crop[2] - crop[0]}:{crop[3] - crop[1]}:{crop[0]}:{crop[1]},' if crop else ''
    with tempfile.TemporaryDirectory() as t:
        top = plate.convert('RGBA'); a = Image.new('L', (W, H), 255)
        if hole: a.paste(ImageChops.invert(hole[2]), hole[0])
        else: a = Image.new('L', (W, H), 0)
        top.putalpha(a); top.resize((w, h), Image.LANCZOS).save(f'{t}/top.png'); k = w / W; (x, y), (cw, ch) = hole[:2] if hole else ((0, 0), (W, H)); bleed = 2 if hole else 0; even = lambda v: math.ceil(v * k / 2) * 2
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', str(start), '-i', str(clip), '-i', f'{t}/top.png', '-filter_complex', f'[0:v]{cut}scale={even(cw) + bleed * 2}:{even(ch) + bleed * 2}:flags=lanczos,pad={w}:{h}:{max(0, int(x * k) - bleed)}:{max(0, int(y * k) - bleed)}[v];[v][1:v]overlay=0:0:format=gbrp,scale=out_color_matrix=bt709:out_range=tv,format=yuv420p,setparams=colorspace=bt709:color_primaries=bt709:color_trc=iec61966-2-1:range=tv', '-an', '-c:v', 'libx264', '-preset', 'veryslow', '-crf', '23', '-maxrate', '1500k', '-bufsize', '3000k', '-movflags', '+faststart', str(out / f'{name}.mp4')], check=True)

if __name__ == '__main__':
    out.mkdir(exist_ok=True); names = sys.argv[1:] or list(PLATES)
    with ThreadPoolExecutor(6) as pool: made = dict(pool.map(make, names))
    f = root / 'src/data/plates.json'; old = json.loads(f.read_text()) if f.exists() else {}; f.write_text(json.dumps({**old, **made}, indent=1) + '\n'); print(len(made), 'plates')
