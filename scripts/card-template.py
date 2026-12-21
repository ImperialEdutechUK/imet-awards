"""
Turns the designed invitation (design/invitation-card-design.jpg, 4380 x 6000 px, made out to "Nandika")
into a blank template for every guest: public/email/invitation-template.jpg.

  - The sample name, the "YOUR SEAT" label, the QR square and the bottom caption are removed, and the
    velvet rebuilt in their place: fine texture is borrowed from empty velvet nearby and laid over that
    area's own lighting, so no patch or seam shows.
  - "Imperial EduTech requests the honor of your presence at our" is removed.
  - The content is spread down the card (relayout): the title and "This invitation is for" move up,
    the divider moves to sit under the guest's name, and the gaps between the parts are evened out.
  - The date, time and venue lines are set again in Cinzel, in the design's own gold and white:
    the time is 6.30 pm and the venue names the ballroom (from EVENT_LINES below).
  - server/card.ts then draws each guest's name, a rounded white plate with their QR pass below the
    venue, and a small iMET logo on the trophy's pedestal (bottom right).

Run: python scripts/card-template.py   (needs Pillow, numpy and fontTools)
Positions are in the design's pixels; src/lib/cardLayout.ts uses the same numbers (1 px = 0.1 pt).
"""
import io
import os
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from fontTools.ttLib import TTFont

ROOT = os.path.join(os.path.dirname(__file__), '..')
SRC = os.path.join(ROOT, 'design', 'invitation-card-design.jpg')
OUT = os.path.join(ROOT, 'public', 'email', 'invitation-template.jpg')
CINZEL = os.path.join(ROOT, 'node_modules', '@fontsource', 'cinzel', 'files', 'cinzel-latin-700-normal.woff')

CX = 2214                    # the design's centre line (its frame runs from 220 to 4207 px)
GOLD = (233, 188, 107)       # sampled from the design's gold lettering
WHITE = (253, 252, 253)      # and its white lettering

# Areas whose text is removed: rows y0..y1, columns x0..x1. Only the lettering (and a small margin
# round it) is replaced, so the velvet between the letters stays the design's own.
ERASE = [
    (490, 800, 900, 3535),     # "Imperial EduTech requests the honor / of your presence at our"
    (2600, 2898, 1415, 3015),  # the sample name "Nandika"
    (3250, 4150, 1080, 3360),  # "2027 | Saturday", "09th Jan | 06pm", "at Cinnamon Life", "Colombo."
    (4300, 5420, 1740, 2690),  # "YOUR SEAT" and the old QR square
    (5520, 5680, 1280, 3220),  # "Your personal pass, scan it at gala.imperial.imet.lk/scan" (two lines,
    (5680, 5860, 1345, 3220),  #  clear of the confetti ribbon that ends beside them)
]
# The old QR square is replaced whole: its dark modules are not lettering the threshold would find.
SOLID = [(4540, 5380, 1795, 2635)]

# The spread layout, top to bottom (the frame's inside runs from 195 to 5900 px):
#   title "Imperial Excellence Awards & Gala 2026" and "This invitation is for"   400 - 2080  (moved up 480)
#   the guest's name (drawn by server/card.ts)                                     baseline 2432
#   the divider                                                                    2622 - 2755 (moved up 389)
#   date, time and venue (EVENT_LINES)                                             2945 - 3831
#   the QR plate (cardLayout.ts)                                                   4041 - 5701
# Rows of the content column are copied from the design: (output from, output to, design from). Gaps
# take plain velvet from the design's own gaps, so the texture is never stretched.
RELAYOUT = [
    (300, 400, 780),      # velvet above the title
    (400, 2080, 880),     # the title and "This invitation is for"
    (2080, 2500, 2560),   # velvet (where the sample name was)
    (2500, 2622, 3160),   # velvet below the divider
    (2622, 2755, 3011),   # the divider
    (2755, 4300, 3144),   # velvet (where the old date and venue were)
]
RELAYOUT_COLS = (860, 3530)   # the content column, clear of the confetti and the trophy
TROPHY = (2600, 3400)         # from this row down, the column stops at this x (the trophy's star)

# The new date, time and venue, centred on the card: (text, colour, cap height in px, top of the capitals).
# Long lines shrink to MAX_W.
EVENT_LINES = [
    ('2027 | SATURDAY', GOLD, 127, 2945),
    ('09TH JAN | 6.30 PM', GOLD, 224, 3155),
    ('AT THE CELESTINE BALLROOM', WHITE, 125, 3520),
    ('LEVEL 22, CINNAMON LIFE, COLOMBO.', WHITE, 86, 3745),
]
MAX_W = 2400                 # clear of the confetti on the left and the trophy's star on the right
TEXT_BOTTOM = 3831           # where the last line ends; cardLayout.ts places the QR plate below it


def blur(img, r):
    """Box blur, three passes (close to a Gaussian), on a 2-D float array."""
    out = img
    for _ in range(3):
        for axis in (0, 1):
            c = np.cumsum(np.pad(out, [(r + 1, r) if a == axis else (0, 0) for a in range(2)], mode='edge'), axis=axis)
            hi = np.take(c, range(2 * r + 1, c.shape[axis]), axis=axis)
            lo = np.take(c, range(0, c.shape[axis] - 2 * r - 1), axis=axis)
            out = (hi - lo) / (2 * r + 1)
    return out


def dilate(mask, r):
    return blur(mask.astype(np.float64), r) > 0.02


def erase(a):
    """
    Removes the lettering in each ERASE area. The card is split into its lighting (a wide blur of the
    velvet only) and its fine texture; under each letter the texture is copied from clean velvet a
    short way off, and the lighting is the area's own, so the rebuilt velvet matches its surroundings.
    """
    H, W = a.shape[:2]
    lum = a.mean(axis=2)
    text = np.zeros((H, W), bool)
    for y0, y1, x0, x1 in ERASE:
        text[y0:y1, x0:x1] = dilate(lum[y0:y1, x0:x1] > 120, 6)
    for y0, y1, x0, x1 in SOLID:
        text[y0:y1, x0:x1] = True
    valid = ((lum < 140) & ~text).astype(np.float64)
    def lighting(r):
        weight = blur(valid, r)
        return weight, np.stack([blur(a[..., c] * valid, r) / np.maximum(weight, 1e-6) for c in range(3)], axis=-1)
    weight, light = lighting(70)
    # Deep inside a large area (the old QR square) the near velvet is too far away: use a wider view there.
    _, wide = lighting(320)
    k = np.clip(weight / 0.25, 0, 1)[..., None]
    light = k * light + (1 - k) * wide
    detail = a - light

    todo = text.copy()
    filled = detail.copy()
    # Texture is only borrowed from plain velvet, well away from the confetti and its glow.
    clean = (valid > 0) & ~dilate(lum > 120, 40)
    # Nearby offsets first, so the borrowed texture has the same grain as the velvet round it.
    for step in (140, 200, 260, 330, 420, 520, 650, 800):
        for dy, dx in ((0, step), (0, -step), (step, 0), (-step, 0), (step, step), (-step, -step), (step, -step), (-step, step)):
            if not todo.any():
                break
            src = np.zeros_like(clean)
            ys = slice(max(0, -dy), H - max(0, dy)); yd = slice(max(0, dy), H - max(0, -dy))
            xs = slice(max(0, -dx), W - max(0, dx)); xd = slice(max(0, dx), W - max(0, -dx))
            src[ys, xs] = clean[yd, xd]
            take = todo & src
            shifted = np.zeros_like(detail)
            shifted[ys, xs] = detail[yd, xd]
            filled[take] = shifted[take]
            todo &= ~take
    patch = light + filled
    m = np.clip(blur(text.astype(np.float64), 3) * 1.6, 0, 1)[..., None]
    return m * patch + (1 - m) * a


def relayout(a):
    """
    Moves the content column's rows as RELAYOUT says. Only the card's fine detail moves; its broad
    shading (the vignette) stays where it is, so no change of tone shows where rows were joined.
    """
    H, W = a.shape[:2]
    lum = a.mean(axis=2)
    valid = (lum < 140).astype(np.float64)
    shade = (blur(lum * valid, 220) / np.maximum(blur(valid, 220), 1e-6))[..., None]
    ratio = a / np.maximum(shade, 1)
    moved = ratio.copy()
    for out0, out1, src0 in RELAYOUT:
        moved[out0:out1] = ratio[src0:src0 + (out1 - out0)]
    x0, x1 = RELAYOUT_COLS
    m = np.zeros((H, W))
    m[RELAYOUT[0][0]:RELAYOUT[-1][1], x0:x1] = 1
    m[TROPHY[0]:RELAYOUT[-1][1], TROPHY[1]:x1] = 0
    m = np.clip(blur(m, 14), 0, 1)[..., None]
    return m * (shade * moved) + (1 - m) * a


def font_file():
    """Cinzel as a TrueType file in memory (Pillow cannot read WOFF)."""
    f = TTFont(CINZEL)
    f.flavor = None
    buf = io.BytesIO()
    f.save(buf)
    buf.seek(0)
    return buf


def set_lines(img):
    draw = ImageDraw.Draw(img)
    data = font_file().read()
    probe = ImageFont.truetype(io.BytesIO(data), 1000)
    cap = probe.getbbox('H')
    cap_ratio = (cap[3] - cap[1]) / 1000          # cap height per pixel of font size
    for text, colour, cap_h, top in EVENT_LINES:
        size = cap_h / cap_ratio
        while True:
            font = ImageFont.truetype(io.BytesIO(data), round(size))
            l, t, r, b = draw.textbbox((0, 0), text, font=font)
            if r - l <= MAX_W or size < 40:
                break
            size *= 0.98
        h_top = draw.textbbox((0, 0), 'H', font=font)[1]
        # Shrunk lines keep their vertical centre.
        actual_cap = draw.textbbox((0, 0), 'H', font=font)
        dy = (cap_h - (actual_cap[3] - actual_cap[1])) / 2
        draw.text((CX - (r - l) / 2 - l, top + dy - h_top), text, font=font, fill=colour)
        print(f'  {text!r}: {round(size)} px, {r - l} px wide')


def main():
    a = np.asarray(Image.open(SRC).convert('RGB')).astype(np.float64)
    a = relayout(erase(a))
    img = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))
    set_lines(img)
    img.resize((2190, 3000), Image.LANCZOS).save(OUT, quality=86, optimize=True)
    print('wrote', os.path.normpath(OUT), os.path.getsize(OUT) // 1024, 'KB')


if __name__ == '__main__':
    main()
