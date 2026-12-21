"""
The venue photos on the home page ("The venue"), from design/venue/:

  - hotel-original.png (392 x 392): Cinnamon Life at City of Dreams at dusk. Enlarged 2x (Lanczos,
    then an edge-aware sharpen at the new size) so it stays crisp on high-density screens.
  - ballroom-dressed.png (1536 x 1024): the Celestine Ballroom dressed for the gala in the evening's
    colours, supplied by the client (it replaced a re-lit copy of the hotel's daylight photo,
    ballroom-original.jpg). Already 2x the size the page shows it.

Each is written as WebP at 1x and 2x (name.webp, name@2x.webp).

Run: python scripts/venue-photos.py   (needs Pillow, numpy and opencv-python)
"""
import os
import cv2
import numpy as np
from PIL import Image

ROOT = os.path.join(os.path.dirname(__file__), '..')
SRC = os.path.join(ROOT, 'design', 'venue')
OUT = os.path.join(ROOT, 'public', 'venue')


def enlarge(rgb, factor):
    """Lanczos enlargement, then unsharp masking that skips flat areas (no halos in the sky)."""
    h, w = rgb.shape[:2]
    big = cv2.resize(rgb, (w * factor, h * factor), interpolation=cv2.INTER_LANCZOS4).astype(np.float32)
    soft = cv2.GaussianBlur(big, (0, 0), 1.3 * factor / 2)
    detail = big - soft
    lum = cv2.cvtColor(np.clip(big, 0, 255).astype(np.uint8), cv2.COLOR_RGB2GRAY).astype(np.float32)
    edges = cv2.GaussianBlur(np.abs(cv2.Laplacian(lum, cv2.CV_32F)), (0, 0), 2)
    weight = np.clip(edges / 10, 0, 1)[..., None]
    return np.clip(big + detail * (0.9 * weight), 0, 255).astype(np.uint8)


def save(rgb, name):
    img = Image.fromarray(rgb)
    w, h = img.size
    img.save(os.path.join(OUT, f'{name}@2x.webp'), quality=86, method=6)
    img.resize((w // 2, h // 2), Image.LANCZOS).save(os.path.join(OUT, f'{name}.webp'), quality=86, method=6)
    print(f'wrote {name}: {w // 2}x{h // 2} and {w}x{h}')


def main():
    os.makedirs(OUT, exist_ok=True)
    hotel = np.asarray(Image.open(os.path.join(SRC, 'hotel-original.png')).convert('RGB'))
    save(enlarge(hotel, 2), 'hotel')
    # Already twice the size the page shows it: written as it is.
    room = np.asarray(Image.open(os.path.join(SRC, 'ballroom-dressed.png')).convert('RGB'))
    save(room, 'ballroom')


if __name__ == '__main__':
    main()
