"""The picture a link shows when it's shared, 1200 by 630: one per project and essay, and the row itself.
A project is its card on its own colour, an essay is its page. Usage, after a build: python3 tools/og.py [projects/pov ...]"""
import html, json, os, re, subprocess, sys, tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from PIL import Image

root = Path(__file__).resolve().parent.parent; pub = root / 'public'; out = pub / 'static/images/og'; dist = root / 'dist'
CHROME = os.environ.get('CHROME', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome')
works = json.loads(re.search(r'id="works">(.*?)</script>', (dist / 'index.html').read_text(), re.S)[1])
media = json.loads((root / 'src/data/plates.json').read_text())
uri = lambda p: (pub / p.lstrip('/')).as_uri()
CSS = """@font-face { font-family: Inter; font-weight: 100 900; src: url('%s'); }
* { box-sizing: border-box; margin: 0; } body { width: 1200px; height: 630px; overflow: hidden; position: relative; font-family: Inter; letter-spacing: -0.03em; -webkit-font-smoothing: antialiased; }
.t { position: absolute; z-index: 1; left: 56px; top: 78px; bottom: 82px; width: 326px; color: #eeeeec; display: flex; flex-direction: column; }
h1 { font-size: 50px; line-height: 1.06; font-weight: 600; text-wrap: balance; } .long h1 { font-size: 41px; line-height: 1.1; }
.t p { margin-top: 18px; font-size: 24px; line-height: 1.36; letter-spacing: -0.016em; opacity: 0.78; text-wrap: pretty; } .t .me { margin-top: auto; margin-bottom: -7px; font-weight: 500; opacity: 1; }
.pic { position: absolute; left: 400px; top: 82px; width: 744px; height: 465px; border-radius: 14px; box-shadow: 0 0 0 1px rgb(255 255 255 / 0.1); }
.year { top: 50px; height: 529px; } .t:has(+ .year) { top: 46px; bottom: 51px; }
.on { left: 336px; top: 43px; width: 871px; height: 544px; border-radius: 0; box-shadow: none; }
.page { position: absolute; left: 400px; top: 82px; width: 744px; height: 700px; border-radius: 20px; overflow: hidden; background: #fff; color: #21201c; padding: 24px 60px; }
.page img { display: block; width: 744px; height: 420px; margin: -24px -60px 16px; object-fit: cover; } .page p { padding-top: 20px; font-size: 25px; line-height: 1.55; letter-spacing: -0.01em; }
.row { background: #f3f3f1; color: #21201c; } .row h1 { position: absolute; left: 56px; top: 46px; width: 1000px; font-size: 48px; line-height: 1.22; font-weight: 500; letter-spacing: -0.026em; } .row h1 span { color: #6f6e69; }
.cards { position: absolute; left: 56px; top: 212px; display: flex; gap: 26px; } .cards > * { flex: none; position: relative; height: 362px; border-radius: 14px; overflow: hidden; box-shadow: 0 0 0 1px rgb(0 0 0 / 0.08); } .cards img { display: block; }
.leaf { width: 282px; background: #fff; } .leaf img { width: 100%%; height: 175px; object-fit: cover; } .leaf h2 { padding: 22px 24px 0; font-size: 22px; line-height: 1.12; font-weight: 650; letter-spacing: -0.03em; } .leaf p { padding: 10px 24px 0; font-size: 13px; line-height: 1.5; letter-spacing: -0.01em; color: #6f6e69; }
""" % uri('/static/fonts/inter-site.woff2')

e = html.escape
def essay(slug): # its summary, its cover, and how it starts
    page = (dist / f'writing/{slug}/text/index.html').read_text(); m = re.search(r'pg-sum">(.*?)</p>', page, re.S); cover = pub / f'static/images/p/cover-{slug}.webp'
    return html.unescape(m[1]) if m else '', cover.as_uri() if cover.exists() else '', [re.sub(r'<[^>]+>', '', p) for p in re.findall(r'<p[^>]*>(.*?)</p>', page.split('class="prose"')[1], re.S)][:5]
def plate(slug):
    src = re.search(r'class="first" src="([^"]+)"', (dist / f'projects/{slug}/index.html').read_text())[1]
    return uri(src), media[Path(src).stem]['ground']

def card(w):
    slug = w['slug']
    if 'says' in w: # a window or a phone stands on the colour itself; a picture is a card on it
        says, (src, ground) = w['says'], plate(slug); pic = f'<img class="pic{" on" if ground else ""}" src="{src}">'
    else: # a year's cover is its title, so all of it shows
        says, cover, text = essay(slug)
        pic = f'<img class="pic year" src="{cover}" style="object-fit:cover">' if slug.isdigit() else '<div class="page">' + (f'<img src="{cover}">' if cover else '') + ''.join(f'<p>{p}</p>' for p in text) + '</div>'
    return f"""<body style="background:{w['tone'] or '#3b3b39'}"><div class="t{' long' if len(w['title']) > 22 else ''}"><h1>{e(w['title'])}</h1><p>{e(says)}</p><p class="me">Cristian Crețu</p></div>{pic}"""

def line(title, slugs):
    by = {w['slug']: w for w in works}; cards = ''
    for s in slugs:
        if 'says' in by[s]: cards += f'<div><img src="{plate(s)[0]}" width="579" height="362"></div>'
        else: says, cover, _ = essay(s); cards += f'<div class="leaf"><img src="{cover}"><h2>{e(by[s]["title"])}</h2><p>{e(says)}</p></div>'
    return f'<body class="row"><h1>{title}</h1><div class="cards">{cards}</div>'

def shoot(name):
    with tempfile.TemporaryDirectory() as d:
        page = Path(d) / 'a.html'; page.write_text(f'<!doctype html><meta charset="utf-8"><style>{CSS}</style>{jobs[name]}'); png = Path(d) / 'a.png'
        subprocess.run([CHROME, '--headless=new', '--hide-scrollbars', '--allow-file-access-from-files', f'--user-data-dir={d}/u', '--window-size=1200,630', '--force-device-scale-factor=2', '--virtual-time-budget=3000', f'--screenshot={png}', page.as_uri()], check=True, capture_output=True, timeout=60)
        to = out / f'{name}.jpg'; to.parent.mkdir(parents=True, exist_ok=True); Image.open(png).convert('RGB').resize((1200, 630), Image.LANCZOS).save(to, quality=88, optimize=True, progressive=True)
    return to.stat().st_size

me = 'Cristian Crețu'
jobs = {
    'home': line(f'{me} <span>is a design engineer at Anara and head of taste at Diri.</span>', ['2026', 'pov', 'diri']),
    'projects': line(f'Projects <span>by {me}.<br>Things I designed and built.</span>', ['diri', 'pov']),
    'writing': line(f'Writing <span>by {me}.<br>Essays on design, code, and life.</span>', ['2026', '2025', 'gradients', 'luck']),
    **{f"{'projects' if 'says' in w else 'writing'}/{w['slug']}": card(w) for w in works},
}
if __name__ == '__main__':
    want = sys.argv[1:] or list(jobs)
    with ThreadPoolExecutor(4) as pool: made = list(pool.map(shoot, want))
    print(len(made), 'pictures,', sum(made) // 1024, 'KB')
