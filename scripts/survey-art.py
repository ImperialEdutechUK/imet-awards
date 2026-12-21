"""
Draws the survey illustrations into public/survey-art/*.svg.

Gala scenes in the site's palette (black, burgundy, gold), with people drawn only as
anonymous silhouettes, so no real person appears in a survey question.
Run: python scripts/survey-art.py
"""
import math
import os
import random

OUT = os.path.join(os.path.dirname(__file__), '..', 'public', 'survey-art')
W, H = 800, 600

DEFS = """
  <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a0b0e"/><stop offset="0.55" stop-color="#1c0507"/><stop offset="1" stop-color="#080203"/></linearGradient>
  <radialGradient id="vignette" cx="50%" cy="45%" r="75%"><stop offset="0.55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.65"/></radialGradient>
  <radialGradient id="glow"><stop offset="0" stop-color="#f6d79a" stop-opacity="0.75"/><stop offset="0.4" stop-color="#c8a45d" stop-opacity="0.28"/><stop offset="1" stop-color="#c8a45d" stop-opacity="0"/></radialGradient>
  <radialGradient id="redglow"><stop offset="0" stop-color="#b03a3f" stop-opacity="0.7"/><stop offset="1" stop-color="#b03a3f" stop-opacity="0"/></radialGradient>
  <linearGradient id="beam" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fbe6b5" stop-opacity="0.55"/><stop offset="1" stop-color="#c8a45d" stop-opacity="0"/></linearGradient>
  <linearGradient id="beamRed" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e0656a" stop-opacity="0.45"/><stop offset="1" stop-color="#b03a3f" stop-opacity="0"/></linearGradient>
  <linearGradient id="sil" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a0a0c"/><stop offset="1" stop-color="#070102"/></linearGradient>
  <linearGradient id="gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fbe3a6"/><stop offset="0.45" stop-color="#d9b464"/><stop offset="1" stop-color="#8f6a2c"/></linearGradient>
  <linearGradient id="wine" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8a2329"/><stop offset="1" stop-color="#3d0c10"/></linearGradient>
  <linearGradient id="cloth" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e9d8ae"/><stop offset="1" stop-color="#8f6f38"/></linearGradient>
  <linearGradient id="floor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c8a45d" stop-opacity="0.22"/><stop offset="1" stop-color="#c8a45d" stop-opacity="0"/></linearGradient>
  <filter id="blur" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="6"/></filter>
  <filter id="soft" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2"/></filter>
  <symbol id="man" viewBox="0 0 100 200"><circle cx="50" cy="27" r="16"/><path d="M50 48C34 48 24 57 22 75L16 150C15 160 22 162 26 156L30 112 32 200H48L50 128 52 200H68L70 112 74 156C78 162 85 160 84 150L78 75C76 57 66 48 50 48Z"/></symbol>
  <symbol id="woman" viewBox="0 0 100 200"><path d="M35 30Q35 8 50 8 65 8 65 30L67 52H33Z"/><path d="M50 46C40 46 34 52 33 64L26 120 38 122 36 138 14 200H86L64 138 62 122 74 120 67 64C66 52 60 46 50 46Z"/></symbol>
  <symbol id="manUp" viewBox="0 0 100 200"><circle cx="50" cy="40" r="15"/><path d="M50 58C38 58 32 66 31 80L34 140 30 200H46L50 150 54 200H70L66 140 69 80C68 66 62 58 50 58Z"/><path d="M37 68 21 36 15 8M63 68 81 40 91 13" fill="none" stroke="#ead7a8" stroke-opacity="0.35" stroke-width="14.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M37 68 21 36 15 8M63 68 81 40 91 13" fill="none" stroke="#1d0608" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/></symbol>
  <symbol id="womanUp" viewBox="0 0 100 200"><path d="M37 42Q37 22 50 22 63 22 63 42L64 60H36Z"/><path d="M50 56C42 56 37 62 36 74L33 120 16 200H84L67 120 64 74C63 62 58 56 50 56Z"/><path d="M40 66 25 38 21 12M60 68 80 84 96 68" fill="none" stroke="#ead7a8" stroke-opacity="0.35" stroke-width="12.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M40 66 25 38 21 12M60 68 80 84 96 68" fill="none" stroke="#1d0608" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/></symbol>
  <symbol id="bust" viewBox="0 0 100 100"><circle cx="50" cy="30" r="17"/><path d="M50 50C24 50 10 64 8 100H92C90 64 76 50 50 50Z"/></symbol>
  <symbol id="trophy" viewBox="0 0 100 120"><path d="M30 18H70L68 50C66 70 58 78 50 80 42 78 34 70 32 50Z"/><path d="M31 26C14 26 14 52 34 56M69 26C86 26 86 52 66 56" fill="none" stroke="url(#gold)" stroke-width="5" stroke-linecap="round"/><rect x="45" y="79" width="10" height="17"/><path d="M33 96H67L72 112H28Z"/></symbol>
"""

rnd = random.Random(2027)

def bokeh(n, colours=('#f6d79a', '#c8a45d', '#b03a3f'), area=(0, 0, W, H * 0.6), rmin=6, rmax=26, op=(0.08, 0.3)):
    out = []
    for _ in range(n):
        x = rnd.uniform(area[0], area[2]); y = rnd.uniform(area[1], area[3])
        out.append(f'<circle cx="{x:.0f}" cy="{y:.0f}" r="{rnd.uniform(rmin, rmax):.1f}" fill="{rnd.choice(colours)}" opacity="{rnd.uniform(*op):.2f}"/>')
    return f'<g filter="url(#blur)">{"".join(out)}</g>'

def sparkles(n, area, size=(3, 9)):
    out = []
    for _ in range(n):
        x = rnd.uniform(area[0], area[2]); y = rnd.uniform(area[1], area[3]); s = rnd.uniform(*size); k = s * 0.22
        out.append(f'<path d="M{x:.1f} {y - s:.1f}Q{x + k:.1f} {y - k:.1f} {x + s:.1f} {y:.1f}Q{x + k:.1f} {y + k:.1f} {x:.1f} {y + s:.1f}Q{x - k:.1f} {y + k:.1f} {x - s:.1f} {y:.1f}Q{x - k:.1f} {y - k:.1f} {x:.1f} {y - s:.1f}Z" fill="#fff1d2" opacity="{rnd.uniform(0.5, 0.95):.2f}"/>')
    return ''.join(out)

def confetti(n, area):
    out = []
    for _ in range(n):
        x = rnd.uniform(area[0], area[2]); y = rnd.uniform(area[1], area[3])
        out.append(f'<rect x="{x:.0f}" y="{y:.0f}" width="{rnd.uniform(5, 10):.1f}" height="{rnd.uniform(2.5, 4.5):.1f}" rx="1" fill="{rnd.choice(["#f6d79a", "#c8a45d", "#efe3c6", "#b03a3f"])}" transform="rotate({rnd.uniform(0, 180):.0f} {x:.0f} {y:.0f})" opacity="{rnd.uniform(0.55, 0.95):.2f}"/>')
    return ''.join(out)

def person(kind, x, y, h, rim=True):
    """A silhouette standing with its feet at y, centred on x, h pixels tall."""
    w = h / 2
    edge = ' stroke="#ead7a8" stroke-opacity="0.28" stroke-width="1.2"' if rim else ''
    return f'<use href="#{kind}" x="{x - w / 2:.0f}" y="{y - h:.0f}" width="{w:.0f}" height="{h:.0f}" fill="url(#sil)"{edge}/>'

def crowd(y, n, size, x0=-20, x1=W + 20):
    step = (x1 - x0) / n
    return ''.join(f'<use href="#bust" x="{x0 + i * step + rnd.uniform(-8, 8):.0f}" y="{y + rnd.uniform(-10, 6):.0f}" width="{size:.0f}" height="{size:.0f}" fill="#060102"/>' for i in range(n + 1))

def scene(body):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}">'
            f'<defs>{DEFS}</defs><rect width="{W}" height="{H}" fill="url(#bg)"/>{body}'
            f'<rect width="{W}" height="{H}" fill="url(#vignette)"/></svg>')

ART = {}

ART['awards'] = scene(
    bokeh(18)
    + '<polygon points="90,0 190,0 430,540 350,540" fill="url(#beam)"/><polygon points="610,0 710,0 450,540 370,540" fill="url(#beam)"/>'
    + '<ellipse cx="400" cy="300" rx="190" ry="190" fill="url(#glow)"/>'
    + '<rect x="0" y="455" width="800" height="145" fill="#140405"/><ellipse cx="400" cy="462" rx="330" ry="26" fill="url(#floor)"/>'
    + '<path d="M318 400H482L494 470H306Z" fill="url(#wine)"/>'
    + '<use href="#trophy" x="320" y="208" width="160" height="192" fill="url(#gold)"/>'
    + sparkles(10, (250, 150, 560, 330)) + confetti(46, (40, 30, 760, 430))
    + crowd(500, 11, 110)
)

ART['dance'] = scene(
    bokeh(26, area=(0, 0, W, H * 0.7))
    + '<polygon points="120,0 170,0 330,560 230,560" fill="url(#beamRed)"/><polygon points="360,0 420,0 470,560 330,560" fill="url(#beam)"/>'
    + '<polygon points="640,0 690,0 590,560 490,560" fill="url(#beamRed)"/><polygon points="760,0 800,0 760,560 650,560" fill="url(#beam)" opacity="0.7"/>'
    + '<circle cx="400" cy="40" r="34" fill="url(#gold)" opacity="0.9"/><ellipse cx="400" cy="40" rx="120" ry="80" fill="url(#glow)"/>'
    + '<ellipse cx="400" cy="560" rx="420" ry="70" fill="url(#floor)"/>'
    + person('manUp', 150, 560, 300) + person('womanUp', 290, 575, 330) + person('man', 420, 570, 300)
    + person('womanUp', 545, 560, 310) + person('manUp', 680, 575, 320)
    + sparkles(14, (40, 60, 760, 300))
)

def glass(x, y, s=1.0):
    return (f'<g transform="translate({x} {y}) scale({s})"><path d="M-9 0H9L6 30C5 36 2 38 0 38-2 38-5 36-6 30Z" fill="#f6d79a" fill-opacity="0.35" stroke="#efe3c6" stroke-opacity="0.8" stroke-width="1.5"/>'
            f'<path d="M-6 14H6L4.5 30C4 34 1.5 35 0 35-1.5 35-4 34-4.5 30Z" fill="#d9b464" opacity="0.9"/><path d="M0 38V58M-9 58H9" stroke="#efe3c6" stroke-opacity="0.8" stroke-width="2" stroke-linecap="round"/></g>')

def candle(x, y):
    return (f'<ellipse cx="{x}" cy="{y - 58}" rx="60" ry="60" fill="url(#glow)"/><rect x="{x - 6}" y="{y - 46}" width="12" height="46" rx="3" fill="#efe3c6"/>'
            f'<path d="M{x} {y - 66}C{x + 7} {y - 56} {x + 5} {y - 48} {x} {y - 48}C{x - 5} {y - 48} {x - 7} {y - 56} {x} {y - 66}Z" fill="#fbe3a6"/>')

ART['dinner'] = scene(
    bokeh(30, colours=('#f6d79a', '#c8a45d'), area=(0, 0, W, 260))
    + ''.join(f'<use href="#bust" x="{x}" y="{y}" width="{s}" height="{s}" fill="url(#sil)" stroke="#ead7a8" stroke-opacity="0.25" stroke-width="1"/>'
              for x, y, s in [(90, 250, 170), (250, 225, 175), (400, 232, 170), (560, 238, 172)])
    + '<ellipse cx="400" cy="420" rx="380" ry="70" fill="url(#cloth)"/><path d="M20 420Q20 490 40 600H760Q780 490 780 420Q700 490 400 490 100 490 20 420Z" fill="url(#cloth)" opacity="0.92"/>'
    + '<path d="M20 420Q20 490 40 600H760Q780 490 780 420Q700 490 400 490 100 490 20 420Z" fill="#1c0507" opacity="0.5"/><ellipse cx="400" cy="420" rx="380" ry="70" fill="#1c0507" opacity="0.18"/>'
    + ''.join(f'<ellipse cx="{x}" cy="{y}" rx="44" ry="11" fill="#fff8ea" opacity="0.95"/><ellipse cx="{x}" cy="{y}" rx="28" ry="6" fill="#efe3c6"/>' for x, y in [(150, 430), (300, 445), (500, 445), (650, 430)])
    + glass(205, 360) + glass(355, 372) + glass(560, 372) + glass(705, 360)
    + candle(400, 420) + candle(250, 405) + candle(560, 405)
)

ART['photowall'] = scene(
    '<defs><pattern id="diamonds" width="60" height="60" patternUnits="userSpaceOnUse"><path d="M30 6 54 30 30 54 6 30Z" fill="none" stroke="#c8a45d" stroke-opacity="0.35" stroke-width="2"/><circle cx="30" cy="30" r="3" fill="#c8a45d" opacity="0.45"/></pattern></defs>'
    + '<rect x="40" y="30" width="720" height="470" rx="10" fill="#2a0a0c"/><rect x="40" y="30" width="720" height="470" rx="10" fill="url(#diamonds)"/>'
    + '<ellipse cx="400" cy="280" rx="300" ry="260" fill="url(#glow)" opacity="0.7"/>'
    + '<ellipse cx="660" cy="110" rx="130" ry="130" fill="url(#glow)"/><path d="M660 50 670 100 720 110 670 120 660 170 650 120 600 110 650 100Z" fill="#fff4dc"/>'
    + '<rect x="0" y="500" width="800" height="100" fill="#150405"/><ellipse cx="400" cy="505" rx="330" ry="22" fill="url(#floor)"/>'
    + person('woman', 270, 520, 360) + person('man', 400, 525, 380) + person('woman', 530, 520, 350)
    + sparkles(8, (90, 60, 760, 260))
)

ART['speech'] = scene(
    bokeh(14)
    + '<polygon points="350,0 450,0 560,560 240,560" fill="url(#beam)"/><ellipse cx="400" cy="260" rx="200" ry="220" fill="url(#glow)" opacity="0.8"/>'
    + person('man', 400, 470, 330)
    + '<path d="M300 330H500L520 470H280Z" fill="url(#wine)"/><path d="M300 330H500L503 350H297Z" fill="#a52a31"/><circle cx="400" cy="400" r="26" fill="url(#gold)"/>'
    + '<path d="M425 332 452 270" stroke="#c8a45d" stroke-width="4" stroke-linecap="round"/><ellipse cx="455" cy="262" rx="7" ry="11" fill="#c8a45d" transform="rotate(25 455 262)"/>'
    + '<rect x="0" y="470" width="800" height="130" fill="#140405"/>' + crowd(495, 10, 120)
)

def flute(angle, cx, cy):
    return (f'<g transform="rotate({angle} {cx} {cy})"><path d="M{cx - 26} {cy - 170}H{cx + 26}L{cx + 18} {cy - 40}C{cx + 16} {cy - 12} {cx + 6} {cy} {cx} {cy}C{cx - 6} {cy} {cx - 16} {cy - 12} {cx - 18} {cy - 40}Z" fill="#f6d79a" fill-opacity="0.18" stroke="#efe3c6" stroke-opacity="0.85" stroke-width="3"/>'
            f'<path d="M{cx - 23} {cy - 130}H{cx + 23}L{cx + 17} {cy - 40}C{cx + 15} {cy - 15} {cx + 6} {cy - 4} {cx} {cy - 4}C{cx - 6} {cy - 4} {cx - 15} {cy - 15} {cx - 17} {cy - 40}Z" fill="url(#gold)" opacity="0.9"/>'
            + ''.join(f'<circle cx="{cx + rnd.uniform(-12, 12):.1f}" cy="{cy - rnd.uniform(20, 120):.1f}" r="{rnd.uniform(1.5, 3.5):.1f}" fill="#fff4dc" opacity="0.8"/>' for _ in range(9))
            + f'<path d="M{cx} {cy}V{cy + 120}M{cx - 34} {cy + 122}H{cx + 34}" stroke="#efe3c6" stroke-opacity="0.85" stroke-width="5" stroke-linecap="round"/></g>')

ART['cheers'] = scene(
    bokeh(40, area=(0, 0, W, H))
    + '<ellipse cx="400" cy="200" rx="230" ry="200" fill="url(#glow)"/>'
    + flute(-16, 330, 330) + flute(16, 470, 330)
    + '<path d="M400 120 412 170 462 182 412 194 400 244 388 194 338 182 388 170Z" fill="#fff4dc"/>' + sparkles(16, (250, 60, 560, 260))
)

ART['dresscode'] = scene(
    '<polygon points="200,0 300,0 380,540 160,540" fill="url(#beam)" opacity="0.8"/><polygon points="500,0 600,0 640,540 420,540" fill="url(#beam)" opacity="0.8"/>'
    + '<ellipse cx="400" cy="300" rx="320" ry="250" fill="url(#glow)" opacity="0.6"/>'
    + '<rect x="0" y="500" width="800" height="100" fill="#140405"/><ellipse cx="400" cy="505" rx="300" ry="22" fill="url(#floor)"/>'
    + '<use href="#woman" x="200" y="140" width="190" height="380" fill="url(#wine)" stroke="#ead7a8" stroke-opacity="0.45" stroke-width="1"/>'
    + '<use href="#man" x="410" y="125" width="200" height="400" fill="#0a0203" stroke="#ead7a8" stroke-opacity="0.4" stroke-width="1"/>'
    + '<path d="M507 225 512 262 507 276 502 262Z" fill="url(#gold)"/>'
    + ''.join(f'<circle cx="{x}" cy="555" r="20" fill="{c}" stroke="#d9b464" stroke-width="3"/>' for x, c in [(340, '#050203'), (400, '#7d2124'), (460, '#c8a45d')])
    + sparkles(9, (80, 60, 720, 300))
)

ART['team'] = scene(
    bokeh(16)
    + '<ellipse cx="400" cy="300" rx="380" ry="260" fill="url(#glow)" opacity="0.65"/>'
    + '<rect x="0" y="500" width="800" height="100" fill="#140405"/><ellipse cx="400" cy="505" rx="380" ry="24" fill="url(#floor)"/>'
    + ''.join(person(k, x, 450, 270) for k, x in [('man', 150), ('woman', 240), ('man', 330), ('woman', 420), ('man', 510), ('woman', 600), ('man', 690)])
    + ''.join(person(k, x, 525, 300) for k, x in [('woman', 110), ('man', 205), ('woman', 300), ('man', 400), ('woman', 500), ('man', 595), ('woman', 690)])
    + confetti(30, (30, 20, 770, 200))
)

ART['calendar'] = scene(
    bokeh(30, area=(0, 0, W, H))
    + '<ellipse cx="400" cy="300" rx="280" ry="260" fill="url(#glow)" opacity="0.8"/>'
    + '<g transform="rotate(-5 400 300)"><rect x="250" y="130" width="300" height="340" rx="26" fill="#000" opacity="0.4" transform="translate(10 18)"/>'
    + '<rect x="250" y="130" width="300" height="340" rx="26" fill="url(#cloth)"/><path d="M250 156A26 26 0 0 1 276 130H524A26 26 0 0 1 550 156V214H250Z" fill="url(#wine)"/>'
    + '<text x="400" y="186" text-anchor="middle" font-family="Georgia, \'Times New Roman\', serif" font-size="34" font-weight="bold" letter-spacing="6" fill="#f6d79a">JANUARY</text>'
    + '<text x="400" y="386" text-anchor="middle" font-family="Georgia, \'Times New Roman\', serif" font-size="170" font-weight="bold" fill="#5e1521">9</text>'
    + '<text x="400" y="440" text-anchor="middle" font-family="Georgia, \'Times New Roman\', serif" font-size="24" letter-spacing="5" fill="#7a1c28">SATURDAY</text>'
    + '<circle cx="320" cy="130" r="9" fill="#3d0c10"/><circle cx="480" cy="130" r="9" fill="#3d0c10"/></g>'
    + sparkles(14, (120, 60, 690, 540)) + confetti(24, (40, 30, 760, 560))
)

os.makedirs(OUT, exist_ok=True)
for name, svg in ART.items():
    with open(os.path.join(OUT, f'{name}.svg'), 'w', encoding='utf-8') as f:
        f.write(svg)
print('wrote', len(ART), 'illustrations to', os.path.normpath(OUT))
