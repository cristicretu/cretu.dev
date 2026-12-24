"""Makes the site's font from the full Inter file: the Latin letters and marks we use, weights 400 to 700.
Run after a build, so any new character in the text is included: python3 tools/site-font.py"""
import glob, html, os, re
from io import BytesIO
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

SRC, OUT = 'public/static/fonts/inter-latin.woff2', 'public/static/fonts/inter-site.woff2'
used = set()
for f in glob.glob('dist/p/**/index.html', recursive=True):
    used |= {ord(c) for c in html.unescape(re.sub(r'<[^>]+>', '', open(f).read()))}
font = TTFont(SRC)
keep = {*range(0x20, 0x7F), *range(0xA0, 0x180), *range(0x218, 0x21C), *range(0x2010, 0x2028), 0x20AC, 0x2122, 0x2212, *range(0x2190, 0x2194)}
keep |= used & set(font.getBestCmap())
o = subset.Options(layout_features=['*'], hinting=False, notdef_outline=True)
s = subset.Subsetter(o); s.populate(unicodes=keep); s.subset(font)
b = BytesIO(); font.flavor = None; font.save(b); b.seek(0)
font = instancer.instantiateVariableFont(TTFont(b), {'wght': (400, 700)})
font.flavor = 'woff2'; font.save(OUT)
print(os.path.getsize(SRC), '->', os.path.getsize(OUT), 'bytes,', len(font.getGlyphOrder()), 'glyphs')
