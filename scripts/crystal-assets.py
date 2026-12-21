"""
Makes the Crystal look's pictures for the website from the approved artwork.

- public/brand/imet-mark.png: iMET's logo as it appears on every Crystal piece: the official white
  "iMET" letters with the coral full stop, over "Imperial EduTech". Also design/imet-mark-white.png at full
  resolution for print. Two steps, because the logo file's own line reads "Imperial Edutech":
    1. this script recolours design/imet-logo.png to design/imet-logo-white.png (white, coral dot);
    2. design/imet-mark.html sets the line in Inter Bold under those letters and is rendered with a
       transparent background to design/imet-mark-crystal.png (any headless Chromium screenshot of .mark);
    3. run this script again: it trims that render into the two files above.
- public/brand/crystals-wall.webp: the cut-crystal cluster from the main LED wall (left edge).
- public/brand/crystals-corner.webp: the crystal cluster from the bottom-right corner of the invitation.

The artwork sits on pure black (#000), the same as the site's ground, so the crops join the page seamlessly.
Source artwork: E:/AwardImet/Look_3_Crystal_*.jpg ("Look 3 of 4: Crystal", supplied by iMET).

Run: python scripts/crystal-assets.py [artwork folder]   (needs Pillow and numpy)
"""
import os
import sys
import numpy as np
from PIL import Image

ROOT = os.path.join(os.path.dirname(__file__), '..')
ART = sys.argv[1] if len(sys.argv) > 1 else 'E:/AwardImet'
OUT = os.path.join(ROOT, 'public', 'brand')


def mark():
    a = np.asarray(Image.open(os.path.join(ROOT, 'design', 'imet-logo.png')).convert('RGBA')).astype(np.float64)
    r, g, alpha = a[..., 0], a[..., 1], a[..., 3]
    red = (r - g) > 60
    out = np.zeros_like(a)
    out[..., :3] = 255
    out[red, 0], out[red, 1], out[red, 2] = 239, 74, 75  # the logo's own coral dot
    out[..., 3] = alpha
    ys, xs = np.where(alpha > 0)
    pad = 8
    out = out[max(ys.min() - pad, 0):ys.max() + pad + 1, max(xs.min() - pad, 0):xs.max() + pad + 1]
    Image.fromarray(out.astype(np.uint8), 'RGBA').save(os.path.join(ROOT, 'design', 'imet-logo-white.png'), optimize=True)
    rendered = os.path.join(ROOT, 'design', 'imet-mark-crystal.png')
    if not os.path.exists(rendered):
        print('render design/imet-mark.html to design/imet-mark-crystal.png, then run again')
        return
    img = Image.open(rendered).convert('RGBA')
    ys, xs = np.where(np.asarray(img)[..., 3] > 0)
    img = img.crop((max(xs.min() - pad, 0), max(ys.min() - pad, 0), xs.max() + pad + 1, ys.max() + pad + 1))
    img.save(os.path.join(ROOT, 'design', 'imet-mark-white.png'), optimize=True)
    print('imet-mark', img.size)
    w = 960
    img.resize((w, round(img.height * w / img.width)), Image.LANCZOS).save(os.path.join(OUT, 'imet-mark.png'), optimize=True)


def crop(src, box, name, width=None):
    img = Image.open(os.path.join(ART, src)).convert('RGB').crop(box)
    if width and img.width > width:
        img = img.resize((width, round(img.height * width / img.width)), Image.LANCZOS)
    img.save(os.path.join(OUT, name), 'WEBP', quality=86, method=6)
    print(name, img.size)


def main():
    os.makedirs(OUT, exist_ok=True)
    mark()
    crop('Look_3_Crystal_LED_wall.jpg', (0, 0, 1080, 1500), 'crystals-wall.webp')
    crop('Look_3_Crystal_Invitation.jpg', (1340, 1380, 2000, 2500), 'crystals-corner.webp')


if __name__ == '__main__':
    main()
