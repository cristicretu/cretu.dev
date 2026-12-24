"""Tiny pictures for the zoomed-out view. Usage: python3 tools/thumbs.py"""
from pathlib import Path
from PIL import Image
root = Path(__file__).resolve().parent.parent; pics = root / 'public/static/images/p'; out = pics / 's'; out.mkdir(exist_ok=True)
(out / 'plate').mkdir(exist_ok=True)
for f in [*(pics / 'plate').glob('*.webp'), *pics.glob('cover-*.webp')]:
    im = Image.open(f).convert('RGB'); im.thumbnail((360, 300), Image.LANCZOS); im.save(out / f.relative_to(pics), quality=72, method=6)
made = list(out.rglob('*.webp')); print(len(made), 'pictures,', sum(f.stat().st_size for f in made) // 1024, 'KB')
