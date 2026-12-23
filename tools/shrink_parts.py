"""Make the fish v3 parts sheets smaller (run after `fish3d.py <kind> ... --parts ...`).

    python tools/shrink_parts.py <kind> [--full]     e.g. clown, angel, rainbow

--full = keep 3dp at full size (betta: the thin fin rays are in it).

- <kind>3dp.webp (R white, G dark, B light, A alpha): values in fewer steps (16 / 16 / 32,
  alpha 32) and HALF size (the parts are big, smooth areas); <kind>3dp.json w / h halved.
- <kind>3dq.webp (R side fin + distance from its root, G eye ring, B pupil): fewer steps
  (32 / 8 / 8, alpha 32), full size (the eye is very small).
Both stay lossless WebP (lossy WebP would mix the channels). Run it only ONCE per new sheet:
the second time it would halve the 3dp sheet again.
"""
import json
import os
import sys

import cv2
import numpy as np

OUT_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'ascii', 'fish')


def steps(x, levels):
    step = 255 / (levels - 1)
    return (np.round(x / step) * step).astype(np.uint8)


def main():
    kind = sys.argv[1]
    # 3dp: fewer steps + half size
    path = os.path.join(OUT_DIR, kind + '3dp.webp')
    jpath = os.path.join(OUT_DIR, kind + '3dp.json')
    img = cv2.imread(path, cv2.IMREAD_UNCHANGED)
    m = json.load(open(jpath))
    W, H = m['w'], m['h']
    if img.shape[1] != W * m['frames']:
        sys.exit('3dp sheet and json do not match (already shrunk?)')
    w2, h2 = (W, H) if '--full' in sys.argv else (W // 2, (H + 1) // 2)
    half = np.zeros((m['angles'] * h2, m['frames'] * w2, 4), np.uint8)
    for r in range(m['angles']):
        for c in range(m['frames']):
            t = img[r * H:(r + 1) * H, c * W:(c + 1) * W]
            half[r * h2:(r + 1) * h2, c * w2:(c + 1) * w2] = cv2.resize(t, (w2, h2), interpolation=cv2.INTER_AREA)
    B, G, R, A = cv2.split(half)  # OpenCV order: B = light, G = dark, R = white
    before = os.path.getsize(path)
    cv2.imwrite(path, cv2.merge([steps(B, 32), steps(G, 16), steps(R, 16), steps(A, 32)]), [cv2.IMWRITE_WEBP_QUALITY, 101])
    m['w'], m['h'] = w2, h2
    json.dump(m, open(jpath, 'w'), indent=2)
    print(f'{kind}3dp: {before // 1024} KB -> {os.path.getsize(path) // 1024} KB ({w2}x{h2} per picture)')
    # 3dq: fewer steps only
    path = os.path.join(OUT_DIR, kind + '3dq.webp')
    img = cv2.imread(path, cv2.IMREAD_UNCHANGED)
    B, G, R, A = cv2.split(img)  # B = pupil, G = eye ring, R = side fin
    before = os.path.getsize(path)
    cv2.imwrite(path, cv2.merge([steps(B, 8), steps(G, 8), steps(R, 32), steps(A, 32)]), [cv2.IMWRITE_WEBP_QUALITY, 101])
    print(f'{kind}3dq: {before // 1024} KB -> {os.path.getsize(path) // 1024} KB')


if __name__ == '__main__':
    main()
