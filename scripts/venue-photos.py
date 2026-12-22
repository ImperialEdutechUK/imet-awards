"""
The venue photos on the home page ("The venue"), from design/venue/:

  - hotel-4k.jpg (4096 x 4096): Cinnamon Life at City of Dreams at dusk, supplied by the client (it
    replaced hotel-original.png, a 392 px photo that had to be enlarged). Reduced with Lanczos to 1x,
    2x and 3x: on a phone the photo runs the full width, so a 3x screen needs about 1200 px.
  - ballroom-dressed.png (1536 x 1024): the Celestine Ballroom dressed for the gala in the evening's
    colours, supplied by the client (it replaced a re-lit copy of the hotel's daylight photo,
    ballroom-original.jpg). Already 2x the size the page shows it.

Each is written as WebP at 1x and 2x (name.webp, name@2x.webp), and the hotel also at 3x (hotel@3x.webp).

Run: python scripts/venue-photos.py   (needs Pillow and numpy)
"""
import os
import numpy as np
from PIL import Image

ROOT = os.path.join(os.path.dirname(__file__), '..')
SRC = os.path.join(ROOT, 'design', 'venue')
OUT = os.path.join(ROOT, 'public', 'venue')


def save(rgb, name):
    img = Image.fromarray(rgb)
    w, h = img.size
    img.save(os.path.join(OUT, f'{name}@2x.webp'), quality=86, method=6)
    img.resize((w // 2, h // 2), Image.LANCZOS).save(os.path.join(OUT, f'{name}.webp'), quality=86, method=6)
    print(f'wrote {name}: {w // 2}x{h // 2} and {w}x{h}')


def save_from_large(path, name, width):
    """From a large original: 1x, 2x and 3x of the width the page shows, each reduced straight from it."""
    img = Image.open(path).convert('RGB')
    for scale, suffix in ((1, ''), (2, '@2x'), (3, '@3x')):
        w = width * scale
        h = round(img.height * w / img.width)
        img.resize((w, h), Image.LANCZOS).save(os.path.join(OUT, f'{name}{suffix}.webp'), quality=88, method=6)
        print(f'wrote {name}{suffix}: {w}x{h}')


def main():
    os.makedirs(OUT, exist_ok=True)
    save_from_large(os.path.join(SRC, 'hotel-4k.jpg'), 'hotel', 392)
    # Already twice the size the page shows it: written as it is.
    room = np.asarray(Image.open(os.path.join(SRC, 'ballroom-dressed.png')).convert('RGB'))
    save(room, 'ballroom')


if __name__ == '__main__':
    main()
