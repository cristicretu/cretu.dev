"""Your favourite stills of a year, for the web: python3 tools/stills.py 2026 name=photo.jpeg name=photo.jpeg ...
Turns them upright, saves a large and a small webp holding nothing but the picture (no place, time, camera or colour profile), and notes their size and colour."""
import io, json, os, sys
from PIL import Image, ImageCms, ImageOps
year, out, notes = sys.argv[1], f'public/static/images/stills/{sys.argv[1]}', []
os.makedirs(f'{out}/s', exist_ok=True)
for pair in sys.argv[2:]:
    name, path = pair.split('=', 1); im = ImageOps.exif_transpose(Image.open(path)); icc = im.info.get('icc_profile'); im = im.convert('RGB')
    if icc: im = ImageCms.profileToProfile(im, ImageCms.ImageCmsProfile(io.BytesIO(icc)), ImageCms.createProfile('sRGB'), outputMode='RGB')
    def save(to, side, q):
        t = im.copy(); t.thumbnail((side, side), Image.LANCZOS); c = Image.new('RGB', t.size); c.paste(t); c.save(to, 'WEBP', quality=q, method=6); return t
    w, h = save(f'{out}/{name}.webp', 2000, 80).size; sw = save(f'{out}/s/{name}.webp', 960, 76).size[0]
    notes.append({'name': name, 'w': w, 'h': h, 'sw': sw, 'tone': '#%02x%02x%02x' % im.resize((1, 1), Image.BOX).getpixel((0, 0))})
json.dump(notes, open(f'src/data/stills-{year}.json', 'w'), indent=1)
