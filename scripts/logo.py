"""
Makes the gold iMET logo for the invitation card: public/email/imet-logo-gold.png.

design/imet-logo.png is iMET's logo (black "iMET", red dot, grey "Imperial Edutech" on a transparent
background, 2400 px wide). On the card's burgundy velvet the black and grey would disappear, so the
letters are set in the card's gold, lit a little brighter at the top like the card's own gold type,
and the red dot keeps its colour. The picture stays at full resolution; server/card.ts draws it
about 85 pt wide, so it is sharp at any zoom and in print.

Run: python scripts/logo.py   (needs Pillow and numpy)
"""
import os
import numpy as np
from PIL import Image

ROOT = os.path.join(os.path.dirname(__file__), '..')
SRC = os.path.join(ROOT, 'design', 'imet-logo.png')
OUT = os.path.join(ROOT, 'public', 'email', 'imet-logo-gold.png')

GOLD_TOP = np.array([247, 215, 146])   # highlight, as at the top of the card's "EXCELLENCE"
GOLD_LOW = np.array([214, 160, 82])    # deeper gold lower in the letters
RED = np.array([239, 74, 75])          # the logo's own red dot


def main():
    a = np.asarray(Image.open(SRC).convert('RGBA')).astype(np.float64)
    alpha = a[..., 3]
    ys, xs = np.where(alpha > 0)
    pad = 12
    y0, y1, x0, x1 = max(ys.min() - pad, 0), ys.max() + pad + 1, max(xs.min() - pad, 0), xs.max() + pad + 1
    a, alpha = a[y0:y1, x0:x1], alpha[y0:y1, x0:x1]
    r, g, b = a[..., 0], a[..., 1], a[..., 2]

    # The dot is the only strongly red part.
    red = ((r - g) > 60).astype(np.float64)

    h = a.shape[0]
    rows = np.arange(h)[:, None, None]
    # Each line of the logo gets its own light: "iMET" (top 64 %) and "Imperial Edutech" below it.
    split = int(h * 0.64)
    t = np.where(rows < split, rows / split, (rows - split) / max(h - split, 1))
    gold = GOLD_TOP * (1 - t) + GOLD_LOW * t
    gold = np.broadcast_to(gold, a.shape[:2] + (3,))

    rgb = red[..., None] * RED + (1 - red[..., None]) * gold
    out = np.dstack([rgb, alpha]).clip(0, 255).astype(np.uint8)
    Image.fromarray(out, 'RGBA').save(OUT, optimize=True)
    print('wrote', os.path.normpath(OUT), out.shape[1], 'x', out.shape[0], os.path.getsize(OUT) // 1024, 'KB')


if __name__ == '__main__':
    main()
