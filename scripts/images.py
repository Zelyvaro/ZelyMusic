"""Icônes des applications, pochettes et police de l'installateur, tirées du site. python scripts/images.py"""
import json, os
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer
from PIL import Image, ImageDraw
os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
base = Image.open('site/icone-512.png').convert('RGB')
FOND = base.getpixel((5, 5))

def tuile(n, marge=0, rayon=.225):
    """Carré arrondi ; marge > 0 resserre sur le Z pour rester lisible en petit."""
    im = base.crop((marge, marge, 512 - marge, 512 - marge)).resize((n * 4, n * 4), Image.LANCZOS)
    m = Image.new('L', im.size); ImageDraw.Draw(m).rounded_rectangle((0, 0, n * 4 - 1, n * 4 - 1), n * 4 * rayon, fill=255)
    im.putalpha(m)
    return im.resize((n, n), Image.LANCZOS)

tailles = [16, 20, 24, 32, 40, 48, 64, 128, 256]
ims = [tuile(n, 62 if n <= 24 else 46 if n <= 48 else 20) for n in tailles]
for d in ('windows', 'installateur'):
    ims[-1].save(f'{d}/Assets/icone.ico', append_images=ims[:-1], sizes=[(n, n) for n in tailles])

# Mur de pochettes de l'installateur
cat = json.load(open('site/catalogue.json', encoding='utf-8'))
dessinees = {'on-sdoit-plus-rien', 'perds-le-controle'}
ids = [t['id'] for t in cat['titres'] if t['id'] not in dessinees][:32]
p = Image.new('RGB', (8 * 200, 4 * 200))
for k, i in enumerate(ids):
    p.paste(Image.open(f'site/covers/{i}.webp').convert('RGB').resize((200, 200), Image.LANCZOS), (k % 8 * 200, k // 8 * 200))
p.save('installateur/Assets/pochettes.jpg', quality=86)

for nom, poids in (('Regular', 400), ('Bold', 700), ('ExtraBold', 800)):
    f = instancer.instantiateVariableFont(TTFont('site/fonts/Figtree.woff2'), {'wght': poids}, updateFontNames=False)
    f.flavor = None
    for r in f['name'].names:
        if r.nameID in (1, 16): r.string = f'ZM {nom}'
        elif r.nameID in (2, 17): r.string = 'Regular'
        elif r.nameID == 4: r.string = f'ZM {nom}'
        elif r.nameID == 6: r.string = f'ZM-{nom}'
    f['OS/2'].usWeightClass = 400; f['OS/2'].fsSelection = 64; f['head'].macStyle = 0
    f.save(f'installateur/Assets/Fonts/ZM-{nom}.ttf')

# Icônes Android : Z blanc sur violet, forme laissée au téléphone (zone sûre : 66/108)
R = 'android/app/src/main/res'
blanc = base.crop((106, 106, 406, 406)).getchannel('G').point(lambda v: v)
for dossier, k in (('mdpi', 1), ('hdpi', 1.5), ('xhdpi', 2), ('xxhdpi', 3), ('xxxhdpi', 4)):
    os.makedirs(f'{R}/mipmap-{dossier}', exist_ok=True)
    n, z = round(108 * k), round(50 * k)
    a = Image.new('L', (n, n)); a.paste(blanc.resize((z, z), Image.LANCZOS), ((n - z) // 2, (n - z) // 2))
    im = Image.new('RGBA', (n, n), (255, 255, 255, 0)); im.putalpha(a); im.save(f'{R}/mipmap-{dossier}/devant.png')
    os.makedirs(f'{R}/drawable-{dossier}', exist_ok=True)
    m = round(24 * k); z = round(20 * k); a = Image.new('L', (m, m)); a.paste(blanc.resize((z, z), Image.LANCZOS), ((m - z) // 2, (m - z) // 2))
    im = Image.new('RGBA', (m, m), (255, 255, 255, 0)); im.putalpha(a); im.save(f'{R}/drawable-{dossier}/petit.png')
print('fond', '#%02x%02x%02x' % FOND, len(ids), 'pochettes')
