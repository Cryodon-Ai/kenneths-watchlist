# Generates app icons: neon "KW" VHS-tape mark on ink background.
from PIL import Image, ImageDraw, ImageFont, ImageFilter
import glob, os
OUT = os.path.join(os.path.dirname(__file__), '..', 'public', 'icons')
os.makedirs(OUT, exist_ok=True)
cands = glob.glob('/usr/share/fonts/truetype/sand-box/google/Bebas*/*.ttf') + glob.glob('/usr/share/fonts/truetype/sand-box/google/Anton*/*.ttf') + glob.glob('/usr/share/fonts/truetype/sand-box/google/Antonio/*.ttf')
FONT = cands[0]
def icon(size, maskable=False):
    S = 1024
    im = Image.new('RGB', (S, S), '#0b0b10')
    d = ImageDraw.Draw(im)
    # gradient glow
    glow = Image.new('RGB', (S, S), '#0b0b10'); g = ImageDraw.Draw(glow)
    for r in range(520, 0, -8):
        t = r / 520
        col = (int(255 * (1 - t) * 0.9 + 11 * t), int(106 * (1 - t) * 0.9 + 11 * t), int(61 * (1 - t) * 0.9 + 16 * t))
        g.ellipse([S * 0.72 - r, S * 0.2 - r, S * 0.72 + r, S * 0.2 + r], fill=col)
    im = Image.blend(im, glow, 0.55); d = ImageDraw.Draw(im)
    pad = 210 if maskable else 120
    # VHS tape body
    d.rounded_rectangle([pad, S * 0.30, S - pad, S * 0.78], radius=60, outline='#ffb547', width=26)
    reel_r = 52 if maskable else 62
    for cx in (S * 0.37, S * 0.63):
        d.ellipse([cx - reel_r, S * 0.675 - reel_r, cx + reel_r, S * 0.675 + reel_r], outline='#ff5a5f', width=18)
    f = ImageFont.truetype(FONT, 160 if maskable else 205)
    text = 'KW'
    bb = d.textbbox((0, 0), text, font=f)
    x = (S - (bb[2] - bb[0])) / 2 - bb[0]; y = S * 0.355 - bb[1]
    shadow = Image.new('RGBA', (S, S), (0, 0, 0, 0)); sd = ImageDraw.Draw(shadow)
    sd.text((x, y), text, font=f, fill=(255, 181, 71, 255))
    shadow = shadow.filter(ImageFilter.GaussianBlur(18))
    im.paste(shadow, (0, 0), shadow)
    d = ImageDraw.Draw(im)
    d.text((x, y), text, font=f, fill='#fff3dd')
    return im.resize((size, size), Image.LANCZOS)
for s in (180, 192, 512): icon(s).save(f'{OUT}/icon-{s}.png')
icon(512, True).save(f'{OUT}/icon-maskable-512.png')
print('icons ok', FONT)
