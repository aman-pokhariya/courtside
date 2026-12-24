"""Makes the small pictures in public/venues from the big Poly Haven originals.

    python scripts/pictures/shrink.py <originals> public/venues [--check]

<originals> has the same folders and names as public/venues, with .jpg, .png
and .hdr files (README.md lists where each one comes from).
  - Bumps (normal maps, *_nor) become .avif: it keeps three times more detail
    than .webp at the same size, because it doesn't blur the colours.
  - Other pictures become .webp.
  - A sky photo (.hdr) becomes two .webp files: <name>.webp and <name>-glow.webp
    (how much brighter than white, see read-hdr.mjs).
Needs Python with Pillow 11.3+ and numpy, and Node. --check also prints how
close the result is to the original (PSNR in dB, 40 = practically equal).
"""
import json
import pathlib
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor

import numpy as np
from PIL import Image

HERE = pathlib.Path(__file__).resolve().parent
QUALITY = {'colour': 84, 'bumps': 62, 'rough': 80, 'sky': 90, 'glow': 90}
BALL_BUMPS = 40  # pure noise, and the ball is small on the screen


def kind_of(name):
    if '_nor' in name:
        return 'bumps'
    if '_rough' in name or '_alpha' in name:
        return 'rough'
    return 'colour'


def save(image, target, quality):
    if target.suffix == '.avif':
        image.save(target, 'AVIF', quality=quality, subsampling='4:4:4', speed=4)
    else:
        image.save(target, 'WEBP', quality=quality, method=6, use_sharp_yuv=True)


def psnr(a, b):
    difference = np.asarray(a, np.float32) - np.asarray(b, np.float32)
    return 10 * np.log10(255 ** 2 / max(1e-9, float((difference ** 2).mean())))


def shrink(source, folder, check):
    kind = kind_of(source.stem)
    target = folder / f"{source.stem}.{'avif' if kind == 'bumps' else 'webp'}"
    if source.suffix != '.hdr':
        image = Image.open(source).convert('RGB')
        save(image, target, BALL_BUMPS if source.stem == 'ball_nor' else QUALITY[kind])
        written = [target]
        quality = psnr(image, Image.open(target).convert('RGB')) if check else None
    else:
        with tempfile.TemporaryDirectory() as temp:
            temp = pathlib.Path(temp)
            subprocess.run(['node', str(HERE / 'read-hdr.mjs'), str(source), str(temp)], check=True)
            size = json.loads((temp / 'size.json').read_text())
            size = (size['width'], size['height'])
            photo = Image.frombytes('RGB', size, (temp / 'photo.rgb').read_bytes())
            glow = Image.frombytes('L', size, (temp / 'glow.grey').read_bytes())
        save(photo, target, QUALITY['sky'])
        glow_file = folder / f'{source.stem}-glow.webp'
        save(glow.convert('RGB'), glow_file, QUALITY['glow'])
        written = [target, glow_file]
        quality = psnr(photo, Image.open(target).convert('RGB')) if check else None
    return source, sum(f.stat().st_size for f in written), quality


def main():
    originals, out = map(pathlib.Path, sys.argv[1:3])
    check = '--check' in sys.argv
    jobs = [(f, out / f.parent.name) for f in sorted(originals.glob('*/*')) if f.suffix in ('.jpg', '.png', '.hdr') and f.stem != 'thumb']
    for _, folder in jobs:
        folder.mkdir(parents=True, exist_ok=True)
    before = after = 0
    with ThreadPoolExecutor(4) as pool:
        for source, size, quality in pool.map(lambda job: shrink(*job, check), jobs):
            before += source.stat().st_size
            after += size
            note = f'  {quality:4.1f} dB' if quality else ''
            print(f'{source.parent.name}/{source.name}: {source.stat().st_size // 1024} -> {size // 1024} KB{note}')
    print(f'together: {before / 1e6:.1f} -> {after / 1e6:.1f} MB')


if __name__ == '__main__':
    main()
