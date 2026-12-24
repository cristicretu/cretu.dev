"""One deep colour per essay, taken from its cover (or its first picture). Usage: python3 tools/essay-tones.py"""
import colorsys, json, math, re
from pathlib import Path
from PIL import Image
root = Path(__file__).resolve().parent.parent
def lab(r, g, b):
    r, g, b = (v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4 for v in (r, g, b))
    l, m, s = (x ** (1 / 3) for x in (.4122214708 * r + .5363325363 * g + .0514459255 * b, .2119034982 * r + .6806995451 * g + .1073969566 * b, .0883024619 * r + .2817188376 * g + .6299787005 * b))
    return .2104542553 * l + .793617785 * m - .0040720468 * s, 1.9779984951 * l - 2.428592205 * m + .4505937099 * s, .0259040371 * l + .7827717662 * m - .808675766 * s
def rgb(L, a, b):
    l, m, s = ((L + x * a + y * b) ** 3 for x, y in ((.3963377774, .2158037573), (-.1055613458, -.0638541728), (-.0894841775, -1.291485548)))
    out = (4.0767416621 * l - 3.3077115913 * m + .2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - .3413193965 * s, -.0041960863 * l - .7034186147 * m + 1.707614701 * s)
    return '#' + ''.join('%02x' % round(255 * min(1, max(0, 12.92 * v if v <= .0031308 else 1.055 * v ** (1 / 2.4) - .055))) for v in out)
tones = {}
for f in sorted((root / 'src/content/writing').glob('*.mdx')):
    pic = root / f'public/static/images/p/cover-{f.stem}.webp'
    if not pic.exists():
        m = re.search(r'/static/[^\s"\')]+\.(?:webp|png|jpe?g)', f.read_text()); pic = root / ('public' + m[0]) if m else None
    if not pic or not pic.exists(): tones[f.stem] = None; continue
    im = Image.open(pic).convert('RGB').resize((48, 48), Image.BOX); bins = [[0, 0, 0] for _ in range(18)]; n = 0
    for p in im.getdata():
        r, g, b = (v / 255 for v in p); L, a, bb = lab(r, g, b); c = math.hypot(a, bb); w = c * c * min(1, L * 2); k = bins[int((math.atan2(bb, a) / math.tau % 1) * 18)]
        k[0] += w; k[1] += w * a; k[2] += w * bb
    k = max(bins, key=lambda x: x[0]); a, b = (k[1] / k[0], k[2] / k[0]) if k[0] else (0, 0); c = math.hypot(a, b)
    want = min(.105, max(c * .8, .06)) * min(1, k[0] / .12) if c else 0  # hardly any colour in the picture, hardly any here
    tones[f.stem] = rgb(.36, a / c * want, b / c * want) if c else '#3b3b3b'
(root / 'src/data/essay-tones.json').write_text(json.dumps(tones, indent=1) + '\n'); print(tones)
