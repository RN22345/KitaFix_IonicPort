"""
Make the Android launcher icons and splash screens from the artist's files.

Usage (PowerShell, from the repo root):
  python tools/android/make-app-icons.py "<App Icon KitaFix.png>" "<Loading Background.png>"

Both files are in the local "KitaFix Assets" folder (not in the repo).
Writes into android/app/src/main/res:
  mipmap-*/ic_launcher.png, ic_launcher_round.png   (Android 7 and older)
  mipmap-*/ic_launcher_foreground.png               (adaptive icon, Android 8+)
  drawable*/splash.png                              (launch screen)
Needs Pillow (pip install pillow).
"""
import sys
from pathlib import Path

from PIL import Image, ImageDraw

RES = Path(__file__).resolve().parents[2] / 'android' / 'app' / 'src' / 'main' / 'res'

# Launcher icon size in px for each density (mdpi = 48 dp).
LEGACY = {'ldpi': 36, 'mdpi': 48, 'hdpi': 72, 'xhdpi': 96, 'xxhdpi': 144, 'xxxhdpi': 192}
# Adaptive layers are 108 dp; launchers show the middle 72 dp.
ADAPTIVE = {'mdpi': 108, 'hdpi': 162, 'xhdpi': 216, 'xxhdpi': 324, 'xxxhdpi': 432}
# The rounded square fills this share of the 108 dp layer: its rounded corners stay
# outside the 72 dp a launcher shows, and the K stays inside the 66 dp safe zone.
ADAPTIVE_SCALE = 0.92
SPLASH = {
    'drawable': (480, 320),
    'drawable-land-mdpi': (480, 320), 'drawable-land-hdpi': (800, 480),
    'drawable-land-xhdpi': (1280, 720), 'drawable-land-xxhdpi': (1600, 960),
    'drawable-land-xxxhdpi': (1920, 1280),
    'drawable-port-mdpi': (320, 480), 'drawable-port-hdpi': (480, 800),
    'drawable-port-xhdpi': (720, 1280), 'drawable-port-xxhdpi': (960, 1600),
    'drawable-port-xxxhdpi': (1280, 1920),
}


def tight(image: Image.Image) -> Image.Image:
    """Crop to the visible pixels, then pad to a square."""
    image = image.crop(image.getchannel('A').getbbox())
    side = max(image.size)
    square = Image.new('RGBA', (side, side), (0, 0, 0, 0))
    square.paste(image, ((side - image.width) // 2, (side - image.height) // 2))
    return square


def cover(image: Image.Image, size: tuple[int, int]) -> Image.Image:
    """Scale to fill `size`, cropping the overflow from the middle."""
    scale = max(size[0] / image.width, size[1] / image.height)
    scaled = image.resize((round(image.width * scale), round(image.height * scale)), Image.LANCZOS)
    left = (scaled.width - size[0]) // 2
    top = (scaled.height - size[1]) // 2
    return scaled.crop((left, top, left + size[0], top + size[1]))


def main(icon_path: str, background_path: str) -> None:
    icon = tight(Image.open(icon_path).convert('RGBA'))
    background = Image.open(background_path).convert('RGB')

    for density, px in LEGACY.items():
        folder = RES / f'mipmap-{density}'
        square = icon.resize((px, px), Image.LANCZOS)
        square.save(folder / 'ic_launcher.png')
        # Round icon: the middle of the rounded square, cut to a circle.
        inner = icon.crop((round(icon.width * 0.06),) * 2 + (round(icon.width * 0.94),) * 2)
        inner = inner.resize((px, px), Image.LANCZOS)
        mask = Image.new('L', (px * 4, px * 4), 0)
        ImageDraw.Draw(mask).ellipse((0, 0, px * 4 - 1, px * 4 - 1), fill=255)
        mask = mask.resize((px, px), Image.LANCZOS)
        round_icon = Image.new('RGBA', (px, px), (0, 0, 0, 0))
        round_icon.paste(inner, (0, 0), mask)
        round_icon.save(folder / 'ic_launcher_round.png')

    for density, px in ADAPTIVE.items():
        art = round(px * ADAPTIVE_SCALE)
        layer = Image.new('RGBA', (px, px), (0, 0, 0, 0))
        offset = (px - art) // 2
        layer.paste(icon.resize((art, art), Image.LANCZOS), (offset, offset))
        layer.save(RES / f'mipmap-{density}' / 'ic_launcher_foreground.png')

    for folder, size in SPLASH.items():
        splash = cover(background, size)
        logo_px = round(min(size) * 0.36)
        logo = icon.resize((logo_px, logo_px), Image.LANCZOS)
        splash.paste(logo, ((size[0] - logo_px) // 2, (size[1] - logo_px) // 2), logo)
        splash.save(RES / folder / 'splash.png', optimize=True)

    print('Wrote launcher icons and splash screens to', RES)


if __name__ == '__main__':
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2])
