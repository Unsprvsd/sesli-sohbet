"""FISH SPRITE MAKER — turns a fish video into a small looping sprite sheet for the app.

Used for the ASCII fish (src/ascii/scenes/fish.ts). Dev tool only, runs on this PC.
Needs: python with opencv (cv2) + numpy.

    python -I tools/fish_sprite.py <video.mp4> <out-name> [options]

What it does:
 1. reads the video (scaled down), finds THE fish in every frame:
    bright parts -> pieces -> the piece that is big AND sharp (the blurry fish in the
    background are soft, our fish has sharp edges) and close to where it was before.
 2. cuts a fixed box around the fish (centre smoothed, so it doesn't shake),
    keeps only the fish (soft mask), everything else becomes black, grey only.
 3. finds a part of the video that loops well (start and end look alike),
    cross-fades the last frames into the first ones -> seamless loop.
 4. writes  src/ascii/fish/<out-name>.webp (all frames in a grid, grey + the fish
    mask as transparency, so parts of the fish can cover each other when it turns)
       and  src/ascii/fish/<out-name>.json (frame size, count, fps, grid).
 With --debug <file.jpg> it also writes a picture of what it found.
"""

import argparse
import json
import os
import sys
from concurrent.futures import ProcessPoolExecutor

import cv2
import numpy as np


def parse():
    p = argparse.ArgumentParser()
    p.add_argument('video')
    p.add_argument('name')
    p.add_argument('--work-width', type=int, default=960, help='video is scaled to this width first')
    p.add_argument('--thr', type=float, default=0, help='brightness threshold (0 = automatic)')
    p.add_argument('--start', type=float, default=0, help='seconds to skip at the start')
    p.add_argument('--end', type=float, default=0, help='stop at this second (0 = end)')
    p.add_argument('--box', type=float, default=1.35, help='box size around the fish (x its length)')
    p.add_argument('--aspect', type=float, default=0.62, help='box height / width (tall fish like angelfish: ~1.0)')
    p.add_argument('--frame-width', type=int, default=256, help='width of one sprite frame')
    p.add_argument('--loop', type=str, default='48,96', help='loop length range in frames')
    p.add_argument('--fps', type=float, default=0, help='output fps (0 = video fps)')
    p.add_argument('--fade', type=int, default=8, help='cross-fade frames at the loop seam')
    p.add_argument('--color', choices=['', 'orange', 'blue', 'red'], default='',
                   help='find the fish by colour, not brightness (busy background): orange = clownfish, '
                        'blue = blue tang (royal blue body + yellow tail), '
                        'red = red / white betta on blurry water (colour + "different from the water behind it")')
    p.add_argument('--rotate', type=float, default=0,
                   help='turn every frame by this many degrees first (minus = clockwise; levels a nose-up fish)')
    p.add_argument('--flip', action='store_true', help='mirror (we want the head on the RIGHT)')
    p.add_argument('--quality', type=int, default=88, help='WebP quality 1-100')
    p.add_argument('--debug', type=str, default='')
    p.add_argument('--out-dir', type=str, default=os.path.join('src', 'ascii', 'fish'))
    return p.parse_args()


def read_frames(a):
    cap = cv2.VideoCapture(a.video)
    fps = cap.get(cv2.CAP_PROP_FPS) or 24
    step = 1 if not a.fps else max(1, round(fps / a.fps))
    frames = []
    cmasks = []  # colour mask per frame (only with --color)
    i = 0
    while True:
        ok, f = cap.read()
        if not ok:
            break
        t = i / fps
        i += 1
        if a.end and t > a.end:
            break
        if t < a.start or (a.end and t > a.end) or (i - 1) % step:
            continue
        h, w = f.shape[:2]
        s = a.work_width / w
        small = cv2.resize(f, (a.work_width, round(h * s)), interpolation=cv2.INTER_AREA)
        if a.rotate:
            sh, sw = small.shape[:2]
            R = cv2.getRotationMatrix2D((sw / 2, sh / 2), a.rotate, 1.0)
            small = cv2.warpAffine(small, R, (sw, sh), flags=cv2.INTER_LINEAR)
        if a.color in ('blue', 'red'):
            # grey = brightest channel: the royal blue body would be dark in normal grey
            g = small.max(axis=2)
        else:
            g = cv2.cvtColor(small, cv2.COLOR_BGR2GRAY)
        frames.append(g)
        if a.color == 'red':
            cmasks.append(small)  # cut out below, all frames at once
        elif a.color:
            cmasks.append(color_mask(small, a.color))
    if a.color == 'red':
        with ProcessPoolExecutor(min(10, os.cpu_count() or 4)) as ex:
            cmasks = list(ex.map(betta_mask, cmasks, chunksize=4))
    return frames, fps / step, cmasks


def color_mask(bgr, kind):
    """Fish pixels by colour. orange: strong orange body + white stripes, joined into one
    piece (the thin black stripe edges, eye and fin rims are closed over)."""
    hsv = cv2.cvtColor(cv2.GaussianBlur(bgr, (5, 5), 0), cv2.COLOR_BGR2HSV)
    hh, ss, vv = hsv[..., 0], hsv[..., 1], hsv[..., 2]
    if kind == 'blue':
        # blue tang: very saturated royal blue (bg rocks are purple-grey, S ~110) + yellow tail;
        # the black band is closed over (bigger kernel: it is wide)
        blue = (hh >= 100) & (hh <= 122) & (ss > 170) & (vv > 90)
        yellow = (hh >= 18) & (hh <= 42) & (ss > 70) & (vv > 140)  # pale green-yellow tail
        m = (blue | yellow).astype(np.uint8)
        m = cv2.morphologyEx(m, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
        return cv2.morphologyEx(m, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (21, 21)))
    orange = (hh <= 22) & (ss > 140) & (vv > 110)
    white = (ss < 70) & (vv > 185)
    m = (orange | white).astype(np.uint8)
    m = cv2.morphologyEx(m, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (15, 15)))
    return m


def disc(r):
    return cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r + 1, 2 * r + 1))


def biggest(m):
    n, lab, st, _ = cv2.connectedComponentsWithStats(m)
    return (lab == 1 + int(np.argmax(st[1:, cv2.CC_STAT_AREA]))).astype(np.uint8) if n > 1 else m


def water_behind(a, hole):
    """The blurry water behind the fish, guessed from the water around it (small = fast)."""
    k = 4
    small = cv2.resize(a, None, fx=1 / k, fy=1 / k, interpolation=cv2.INTER_AREA).astype(np.float32)
    w = (cv2.resize(hole, (small.shape[1], small.shape[0]), interpolation=cv2.INTER_AREA) == 0).astype(np.float32)
    out, done = np.zeros_like(small), np.zeros(w.shape, bool)
    for sg in (1.5, 3, 6, 12, 24, 60):
        d = cv2.GaussianBlur(w, (0, 0), sg)
        v = cv2.GaussianBlur(small * w[..., None], (0, 0), sg) / np.maximum(d, 1e-6)[..., None]
        ok = ~done & ((d > 0.08) | (sg == 60))
        out[ok] = v[ok]
        done |= ok
    out = cv2.GaussianBlur(out, (0, 0), 2)
    return cv2.resize(out, (a.shape[1], a.shape[0]), interpolation=cv2.INTER_LINEAR)


def betta_mask(bgr):
    """Red / white betta, head RIGHT, in front of blurry water. Colour finds the red fins and
    the purple body; the dark head and the white fin tips look like the water, so they are
    found as "different from the water behind them" (the water is guessed, 3 rounds)."""
    hsv = cv2.cvtColor(cv2.GaussianBlur(bgr, (5, 5), 0), cv2.COLOR_BGR2HSV)
    hh, ss, vv = hsv[..., 0], hsv[..., 1], hsv[..., 2]
    red = ((hh >= 165) | (hh <= 4)) & (ss > 130) & (vv > 60)
    purple = (hh >= 125) & (hh < 165) & (ss > 35) & (vv > 60)
    m = cv2.morphologyEx((red | purple).astype(np.uint8), cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    m &= biggest(cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8)))
    out = np.zeros_like(m)
    if not m.any():
        return out
    x, y, w, h = cv2.boundingRect(cv2.findNonZero(m))
    x0, y0 = max(0, x - 150), max(0, y - 150)
    box = np.s_[y0:min(bgr.shape[0], y + h + 150), x0:min(bgr.shape[1], x + w + 260)]
    a, c, ss, hh = bgr[box], m[box], ss[box], hh[box]
    # where the fish can be: around the coloured part + the head, sticking out to the right
    top, left = y - y0, x - x0
    band = np.zeros_like(c)
    band[int(top + h * 0.2):int(top + h * 0.62)] = c[int(top + h * 0.2):int(top + h * 0.62)]
    k = np.zeros((71, 401), np.uint8)
    k[:, :201] = 1
    hole = cv2.dilate(c, disc(70)) | cv2.dilate(band, k)
    head = np.zeros(c.shape, bool)
    head[int(top + h * 0.12):int(top + h * 0.66), int(left + w * 0.6):] = True
    g = cv2.cvtColor(a, cv2.COLOR_BGR2GRAY).astype(np.float32)
    edges = cv2.GaussianBlur(np.hypot(cv2.Sobel(g, cv2.CV_32F, 1, 0), cv2.Sobel(g, cv2.CV_32F, 0, 1)), (0, 0), 3)
    lab = cv2.cvtColor(a, cv2.COLOR_BGR2LAB).astype(np.float32)
    reddish = ((hh >= 160) | (hh <= 6)) & (ss > 100)
    for _ in range(3):
        wat = cv2.cvtColor(np.clip(water_behind(a, hole), 0, 255).astype(np.uint8), cv2.COLOR_BGR2LAB).astype(np.float32)
        d = np.abs(lab - wat)
        d = cv2.GaussianBlur(d[..., 0] * 0.8 + (d[..., 1] + d[..., 2]) * 1.6, (0, 0), 1.0)
        # head: anything different; fins: red, or lighter than the water, and sharp (water is blurry)
        f_head = head & ((d > 42) | ((d > 14) & (edges > 14)))
        f_fin = (edges > 12) & (((lab[..., 0] - wat[..., 0]) > 22) | (reddish & (d > 14)))
        s = (((f_head | f_fin) & (hole > 0)) | (c > 0)).astype(np.uint8)
        s = cv2.morphologyEx(s, cv2.MORPH_OPEN, disc(2)) | c
        f = biggest(cv2.morphologyEx(s, cv2.MORPH_CLOSE, disc(4)))
        n, lb, st, _ = cv2.connectedComponentsWithStats(1 - f)
        for j in range(1, n):  # closed holes belong to the fish (gaps between fin tips are open)
            if st[j, cv2.CC_STAT_LEFT] > 0 and st[j, cv2.CC_STAT_AREA] < 6000:
                f[lb == j] = 1
        hole = cv2.dilate(f, disc(16))
    out[box] = f
    return out


def find_fish(frames, a, cmasks=None):
    """Per frame: (cx, cy, length, mask of the fish piece) or None."""
    thr = a.thr or max(25.0, float(np.percentile(np.stack(frames[::10]), 97)) * 0.55)
    found = []
    prev = None
    for fi, g in enumerate(frames):
        lap = np.abs(cv2.Laplacian(cv2.GaussianBlur(g, (3, 3), 0), cv2.CV_32F))
        if cmasks:
            m = cmasks[fi]
        else:
            m = (g > thr).astype(np.uint8)
            m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
        n, lab, st, cen = cv2.connectedComponentsWithStats(m)
        best, best_score = None, 0.0
        for k in range(1, n):
            area = st[k, cv2.CC_STAT_AREA]
            if area < 150:
                continue
            sharp = float(lap[lab == k].mean())
            score = area * sharp ** 2
            if prev is not None:
                d = np.hypot(cen[k][0] - prev[0], cen[k][1] - prev[1])
                score /= 1 + (d / 40) ** 2
            if score > best_score:
                best, best_score = k, score
        if best is None:
            found.append(None)
            continue
        x, y, w, h = st[best, :4]
        prev = cen[best]
        piece = lab == best
        if cmasks and a.color == 'blue':
            # the yellow tail is cut off by the wide black tail stalk: join pieces on the TAIL
            # side (head = right in the video, left with --flip) close to the body, then the dark
            # pixels inside the outline of body + tail (= the black stalk / band) are fish too
            bx, by, bw_, bh_ = st[best, :4]
            near = cv2.dilate(piece.astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (181, 181))) > 0
            for k in range(1, n):
                if k == best or st[k, cv2.CC_STAT_AREA] < 30 or not near[lab == k].any():
                    continue
                kx = cen[k][0]
                tail_side = kx > bx + bw_ * 0.7 if a.flip else kx < bx + bw_ * 0.3
                small_enough = st[k, cv2.CC_STAT_AREA] < st[best, cv2.CC_STAT_AREA] * 0.35
                if tail_side and small_enough and by + bh_ * 0.25 < cen[k][1] < by + bh_ * 0.95:
                    piece |= lab == k
            pts = cv2.findNonZero(piece.astype(np.uint8))
            hull = np.zeros_like(g, np.uint8)
            cv2.fillConvexPoly(hull, cv2.convexHull(pts), 1)
            close_by = cv2.dilate(piece.astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (45, 45))) > 0
            piece |= (hull > 0) & (g < 90) & close_by
            piece = cv2.morphologyEx(piece.astype(np.uint8), cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
            piece = cv2.morphologyEx(piece, cv2.MORPH_CLOSE,
                                     cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (21, 21))) > 0
            n2, lab2, st2, _ = cv2.connectedComponentsWithStats(piece.astype(np.uint8))
            if n2 > 2:  # keep the biggest piece only (loose dark specks in the hull)
                piece = lab2 == 1 + int(np.argmax(st2[1:, cv2.CC_STAT_AREA]))
        if cmasks and a.color != 'red':  # (red: gaps between the fin tips stay open)
            piece = fill_holes(piece)
        if cmasks and a.color == 'blue':  # body + joined tail: measure the whole piece
            ys, xs = np.nonzero(piece)
            found.append((float(xs.mean()), float(ys.mean()),
                          float(max(xs.max() - xs.min(), ys.max() - ys.min())), piece))
            continue
        found.append((float(cen[best][0]), float(cen[best][1]), float(max(w, h)), piece))
    return found, thr


def fill_holes(piece):
    """Everything inside the outline belongs to the fish (eye, dark stripe edges)."""
    m = piece.astype(np.uint8) * 255
    cs, _ = cv2.findContours(m, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    out = np.zeros_like(m)
    cv2.drawContours(out, cs, -1, 255, -1)
    return out > 0


def smooth(vals, k=9):
    v = np.array(vals, dtype=np.float64)
    pad = np.pad(v, (k, k), mode='edge')
    ker = np.ones(2 * k + 1) / (2 * k + 1)
    return np.convolve(pad, ker, mode='same')[k:-k]


def main():
    a = parse()
    frames, fps, cmasks = read_frames(a)
    if not frames:
        sys.exit('no frames read')
    found, thr = find_fish(frames, a, cmasks)
    ok = [f for f in found if f]
    print(f'frames {len(frames)} fps {fps:.1f} threshold {thr:.0f} fish found in {len(ok)}')
    if len(ok) < len(frames) * 0.8:
        print('WARNING: fish missing in many frames')
    # fill gaps with the last known position
    last = ok[0]
    for i, f in enumerate(found):
        if f:
            last = f
        else:
            found[i] = (last[0], last[1], last[2], np.zeros_like(frames[0], dtype=bool))
    cx = smooth([f[0] for f in found])
    cy = smooth([f[1] for f in found])
    length = float(np.median([f[2] for f in found]))
    bw = int(round(length * a.box))
    bh = int(round(bw * a.aspect))
    H, W = frames[0].shape

    crops = []  # fish only (grey x mask), used to find the loop
    raws = []  # the plain grey picture in the box
    masks = []  # where the fish is (0..1) -> saved as transparency
    for i, g in enumerate(frames):
        # soft mask: the fish piece, a bit bigger (faint fins), feathered
        m = found[i][3].astype(np.uint8) * 255
        if a.color == 'red':  # exact outline (the water is not black, a bigger mask would show it)
            m = cv2.GaussianBlur(cv2.erode(m, np.ones((3, 3), np.uint8)), (0, 0), 1.2)
        else:
            m = cv2.dilate(m, np.ones((9, 9), np.uint8))
            m = cv2.GaussianBlur(m, (0, 0), 3)
        m = m.astype(np.float32) / 255
        img = g.astype(np.float32) * m
        x0 = int(round(cx[i] - bw / 2))
        y0 = int(round(cy[i] - bh / 2))
        pad = np.zeros((bh, bw), np.float32)
        rpad = np.zeros((bh, bw), np.float32)
        mpad = np.zeros((bh, bw), np.float32)
        sx0, sy0 = max(0, x0), max(0, y0)
        sx1, sy1 = min(W, x0 + bw), min(H, y0 + bh)
        if sx1 > sx0 and sy1 > sy0:
            pad[sy0 - y0:sy1 - y0, sx0 - x0:sx1 - x0] = img[sy0:sy1, sx0:sx1]
            rpad[sy0 - y0:sy1 - y0, sx0 - x0:sx1 - x0] = g[sy0:sy1, sx0:sx1]
            mpad[sy0 - y0:sy1 - y0, sx0 - x0:sx1 - x0] = m[sy0:sy1, sx0:sx1]
        crops.append(pad)
        raws.append(rpad)
        masks.append(mpad)

    # the best loop: start + end frames that look most alike
    lo, hi = (int(v) for v in a.loop.split(','))
    small = [cv2.resize(c, (64, 40), interpolation=cv2.INTER_AREA) for c in crops]
    best = (1e18, 0, lo)
    for i in range(0, len(small) - lo):
        for L in range(lo, min(hi, len(small) - i - 1) + 1):
            d = float(np.mean((small[i] - small[i + L]) ** 2))
            if d < best[0]:
                best = (d, i, L)
    _, s0, L = best
    print(f'loop: frames {s0}..{s0 + L} ({L / fps:.2f} s), seam difference {best[0]:.1f}')
    loop = [crops[s0 + j].copy() for j in range(L)]
    lraw = [raws[s0 + j].copy() for j in range(L)]
    lmask = [masks[s0 + j].copy() for j in range(L)]
    fade = min(a.fade, L // 3)
    for j in range(fade):
        # the last frames fade into the frames just BEFORE the loop start,
        # which lead naturally into frame 0 -> no visible jump at the seam
        t = (j + 1) / (fade + 1)
        k = s0 - fade + j
        q = L - fade + j
        for arr, src in ((loop, crops), (lraw, raws), (lmask, masks)):
            other = src[k] if k >= 0 else arr[0]
            arr[q] = arr[q] * (1 - t) + other * t

    # normalise brightness, scale, flip, grid
    peak = float(np.percentile(np.stack(loop), 99.7)) or 1
    fw = a.frame_width
    fh = int(round(fw * bh / bw))
    out = []  # grey with the fish mask applied (for the debug picture)
    outa = []  # BGRA: grey picture + mask as transparency (what we save)
    for j, c in enumerate(loop):
        c = np.clip(c / peak * 255, 0, 255).astype(np.uint8)
        r = np.clip(lraw[j] / peak * 255, 0, 255).astype(np.uint8)
        mk = np.clip(lmask[j] * 255, 0, 255).astype(np.uint8)
        c, r, mk = (cv2.resize(v, (fw, fh), interpolation=cv2.INTER_AREA) for v in (c, r, mk))
        if a.flip:
            c, r, mk = c[:, ::-1], r[:, ::-1], mk[:, ::-1]
        out.append(c)
        # dark water inside the soft mask edge must be fully clear: when the fish turns, many
        # slices lie on top of each other and faint edges would add up to a grey box
        clear = np.clip((r.astype(np.float32) - 22) / 28, 0, 1)
        if a.color in ('blue', 'red'):
            # blue tang: the wide black band is fish, not water -> the solid inside stays solid
            clear = np.maximum(clear, np.clip((mk.astype(np.float32) / 255 - 0.9) / 0.1, 0, 1))
        mk = (mk.astype(np.float32) * clear).astype(np.uint8)
        r = np.where(mk > 0, r, 0).astype(np.uint8)  # nothing under fully clear parts (smaller file)
        outa.append(np.dstack([r, r, r, mk]))
    cols = int(np.ceil(np.sqrt(len(out) * fh / fw)))
    rows = int(np.ceil(len(out) / cols))
    sheet = np.zeros((rows * fh, cols * fw, 4), np.uint8)
    for j, c in enumerate(outa):
        sheet[(j // cols) * fh:(j // cols + 1) * fh, (j % cols) * fw:(j % cols + 1) * fw] = c
    os.makedirs(a.out_dir, exist_ok=True)
    png = os.path.join(a.out_dir, a.name + '.webp')
    cv2.imwrite(png, sheet, [cv2.IMWRITE_WEBP_QUALITY, a.quality])
    meta = {'frames': len(out), 'cols': cols, 'w': fw, 'h': fh, 'fps': round(fps, 3),
            'source': os.path.basename(a.video)}
    with open(os.path.join(a.out_dir, a.name + '.json'), 'w') as f:
        json.dump(meta, f, indent=2)
    print(f'wrote {png} ({os.path.getsize(png) // 1024} KB) {meta}')

    if a.debug:
        picks = np.linspace(0, len(frames) - 1, 8).astype(int)
        tiles = []
        for i in picks:
            v = cv2.cvtColor(frames[i], cv2.COLOR_GRAY2BGR)
            cv2.rectangle(v, (int(cx[i] - bw / 2), int(cy[i] - bh / 2)), (int(cx[i] + bw / 2), int(cy[i] + bh / 2)), (0, 255, 0), 2)
            tiles.append(cv2.resize(v, (480, 270)))
        top = np.vstack([np.hstack(tiles[:4]), np.hstack(tiles[4:])])
        strip = np.hstack([cv2.cvtColor(cv2.resize(out[j], (240, int(240 * fh / fw))), cv2.COLOR_GRAY2BGR)
                           for j in np.linspace(0, len(out) - 1, 8).astype(int)])
        strip = cv2.resize(strip, (top.shape[1], int(strip.shape[0] * top.shape[1] / strip.shape[1])))
        cv2.imwrite(a.debug, np.vstack([top, strip]))
        print('debug ->', a.debug)


if __name__ == '__main__':
    main()
