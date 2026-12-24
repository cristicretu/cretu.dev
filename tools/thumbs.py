"""Tiny pictures for the zoomed-out view. Usage: python3 tools/thumbs.py"""
import json
from pathlib import Path
from PIL import Image
root = Path(__file__).resolve().parent.parent; pics = root / 'public/static/images/p'; out = pics / 's'; out.mkdir(exist_ok=True)
for f in [*(pics / f'{n}.webp' for n in json.loads((root / 'src/data/row-media.json').read_text())), *pics.glob('cover-*.webp')]:
    im = Image.open(f).convert('RGB'); im.thumbnail((360, 300), Image.LANCZOS); im.save(out / f.name, quality=72, method=6)
print(len(list(out.iterdir())), 'pictures,', sum(f.stat().st_size for f in out.iterdir()) // 1024, 'KB')
