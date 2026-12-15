"""Fails if any rendered PDF page is (almost) a single flat colour."""
import sys, glob
from PIL import Image
pages = sorted(glob.glob(sys.argv[1] + '*.png'))
bad = 0
for p in pages:
    im = Image.open(p).convert('RGB')
    px = list(im.getdata())
    bg = max(set(px[::50]), key=px[::50].count)
    diff = sum(1 for c in px if sum(abs(a - b) for a, b in zip(c, bg)) > 40) / len(px)
    print(f'{p}: {diff:.1%} of pixels differ from background {bg}')
    if diff < 0.01:
        bad += 1
print(f'{len(pages)} pages, {bad} blank')
sys.exit(1 if bad or not pages else 0)
