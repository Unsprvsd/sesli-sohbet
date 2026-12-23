"""FISH 3D (v2) — designs a STYLIZED 3D fish from the v1 video sprite and renders sheets.

Fish v2 idea: the fish is not cut / bent at run time any more. We design it in 3D once
(from the real video), render it from many angles with a swim cycle, and the app only
picks the right picture. Stylized, not realistic: few flat tones, simple stripes, clear eye,
bright outline (reads well in letters). Grey.

    python tools/fish3d.py <kind> [--skin toon|video] [--preview out.png] [--angles 25] [--frames 12]

--skin video = MOCKUP: the real video picture (sharpest frame) is put on the 3D model as
its skin (side projection) -> <kind>3dv.webp. Default toon = stylized -> <kind>3d.webp.

Steps:
 1. MEASURE (from src/ascii/fish/<kind>.webp, made from the video by fish_sprite.py):
    average outline over all frames (top / bottom per column), tail fin vs body (the
    narrowest point near the tail = the tail root), stripe pattern (average grey per
    column), eye (darkest spot near the head).
 2. MODEL: body = round cross-sections (height from the outline, width = a part of the
    height), tail fin = a thin surface with the measured fin shape. Fish length = 1,
    nose at x = +0.5, tail at -0.5, y up, z = towards the viewer.
 3. SWIM: a wave runs along the body to the tail (side to side, in z).
 4. RENDER: many points on the surface, z-buffer, toon light (3 tones), stylized
    texture, bright rim. Angles from -90° (head away) over 0° (side, head right) to +90°
    (head towards us); the app mirrors them for the other half.
 5. SHEET: src/ascii/fish/<kind>3d.webp (+ .json): rows = angles, columns = swim frames.
"""

import argparse
import json
import math
import os
from concurrent.futures import ProcessPoolExecutor

import cv2
import numpy as np

OUT_DIR = os.path.join('src', 'ascii', 'fish')


def parse():
    p = argparse.ArgumentParser()
    p.add_argument('kind')
    p.add_argument('--angles', type=int, default=25, help='-90..+90 degrees, this many steps')
    p.add_argument('--frames', type=int, default=12, help='swim cycle frames')
    p.add_argument('--size', type=int, default=160, help='frame width in px (fish ~0.8 of it)')
    p.add_argument('--thick', type=float, default=0.42, help='body width / body height')
    p.add_argument('--swim', type=float, default=0.07, help='tail swing (part of the length)')
    p.add_argument('--tones', type=int, default=3, help='light steps (toon)')
    p.add_argument('--stripes', type=float, default=0.8, help='how strong the stripes are')
    p.add_argument('--rim', type=float, default=None, help='bright outline strength (toon 0.9, video 0.35)')
    p.add_argument('--skin', choices=['toon', 'video'], default='toon',
                   help='toon = stylized tones; video = the real video picture as the skin (mockup)')
    p.add_argument('--fins', choices=['tail', 'core'], default='tail',
                   help='tail = body is everything but the tail fin (rainbowfish); core = body is only the '
                        'thick core, ALL thin parts (long fins, threads) become veils (angelfish)')
    p.add_argument('--core', type=float, default=0.14, help='core mode: parts thinner than this (x length) are fins')
    p.add_argument('--shine', type=float, default=0.35, help='wet shine along the back (video skin)')
    p.add_argument('--glow', type=float, default=0.35, help='edge glow (video skin)')
    p.add_argument('--veil', type=float, default=0.75, help='tail fin opacity (0..1)')
    p.add_argument('--flutter', type=float, default=0.025, help='extra fin flutter (part of the length)')
    # moving parts (off by default; model units: x -0.5 tail .. +0.5 nose, y up)
    p.add_argument('--pec', type=str, default='',
                   help='side fin outline "x,y;x,y;..." (first point = root): cut from the skin, flaps')
    p.add_argument('--pec-synth', type=str, default='',
                   help='"tone,opacity": DRAW the side fin (light, see-through, rays) instead of cutting it '
                        'from the skin (for fish whose side fin is clear in the video)')
    p.add_argument('--pec-amp', type=float, default=45, help='side fin flap angle (deg)')
    p.add_argument('--pec-beats', type=int, default=1, help='side fin beats per swim cycle')
    p.add_argument('--mouth', type=str, default='',
                   help='"x,y,r": mouth at the snout tip + lip size; "vacuum" mouth: lips push forward and part')
    p.add_argument('--mouth-gap', type=float, default=0.018, help='how far the lips part (model units)')
    p.add_argument('--mouth-push', type=float, default=0.02, help='how far the lips push forward (model units)')
    p.add_argument('--eye', type=str, default='', help='"x,y,r": paint a clear eye here (both sides)')
    # betta: big fins all around the body (nothing is thin enough to find them by itself)
    p.add_argument('--body', type=str, default='',
                   help='body outline "x,y;x,y;..." drawn by hand (use with --fins core): everything outside = fins')
    p.add_argument('--white-body', action='store_true',
                   help='parts sheet: the whole body is a WHITE part (never dark), fins only by their grey; '
                        'dark patches on the body (head) are evened out')
    p.add_argument('--fin-wave', type=float, default=0,
                   help='fins wave like cloth, more the farther from the body (part of the length)')
    p.add_argument('--quality', type=int, default=85, help='WebP quality of the sheet')
    p.add_argument('--preview', type=str, default='')
    p.add_argument('--jobs', type=int, default=min(10, os.cpu_count() or 4), help='angles drawn at the same time')
    p.add_argument('--no-sheet', action='store_true')
    p.add_argument('--parts', type=str, default='',
                   help='"white_from,white_to,dark_from,dark_to" (skin grey): also write <kind>3dp.webp '
                        '(lossless): R = white amount, G = dark amount, B = light on the spot, A = alpha. '
                        'Same angles / frames as the 3dv sheet (fish v3 colours the letters with it).')
    p.add_argument('--uv', action='store_true',
                   help='also write <kind>3du.webp (lossless, half size): the BODY MAP for per-fish patterns. '
                        'R = along the body (0 tail .. 1 nose), G = height (0 belly .. 1 back), '
                        'B = side (255 right flank, 170 left flank, 85 fins). Same angles / frames / pose '
                        'as the 3dv sheet: run it with the SAME pose options (--fins --thick --pec --mouth ...).')
    return p.parse_args()


# ------------------------------------------------------------------ 1. measure
def fill_edge(tex, mask, px=4):
    """The outer edge of the fish in the video is mixed with dark water: replace it (and
    everything outside) with colours from just inside, so the skin has no dark border."""
    inner = cv2.erode(mask.astype(np.uint8), np.ones((2 * px + 1, 2 * px + 1), np.uint8)).astype(np.float32)
    num = cv2.GaussianBlur(tex * inner, (0, 0), px)
    den = cv2.GaussianBlur(inner, (0, 0), px)
    spread = num / np.maximum(den, 1e-4)
    return np.where(inner > 0, tex, spread).astype(np.float32)


def measure(kind, a=None):
    img = cv2.imread(os.path.join(OUT_DIR, kind + '.webp'), cv2.IMREAD_UNCHANGED)
    meta = json.load(open(os.path.join(OUT_DIR, kind + '.json')))
    w, h, n, cols = meta['w'], meta['h'], meta['frames'], meta['cols']
    alpha = np.zeros((h, w), np.float32)
    grey = np.zeros((h, w), np.float32)
    sharpest, tex = -1.0, None
    for f in range(n):
        x0, y0 = (f % cols) * w, (f // cols) * h
        tile = img[y0:y0 + h, x0:x0 + w].astype(np.float32)
        alpha += tile[..., 3] / 255
        grey += tile[..., 0] * tile[..., 3] / 255
        # the sharpest frame = the skin for the "video" mockup
        a_ = tile[..., 3] / 255
        sh = float((np.abs(cv2.Laplacian(tile[..., 0], cv2.CV_32F)) * a_).sum() / max(1.0, a_.sum()))
        if sh > sharpest:
            sharpest, tex, tex_a = sh, tile[..., 0] / 255, a_
    alpha /= n
    grey = grey / np.maximum(alpha * n, 1e-3) / 255 * (alpha > 0.05)
    mask = alpha > 0.5
    solid = alpha > 0.85  # the real fish edge (the soft see-through edge is a bit bigger)
    core = None
    if a is not None and a.fins == 'core':
        # the thick core: "opening" removes everything thinner than the kernel (fins, threads)
        cols0 = np.where(mask.any(axis=0))[0]
        k = max(3, int(round((cols0.max() - cols0.min()) * a.core)) | 1)
        # fill holes first (dark stripes can be partly see-through in the clip -> dents)
        base = mask.astype(np.uint8).copy()
        ff = np.zeros((base.shape[0] + 2, base.shape[1] + 2), np.uint8)
        outside = base.copy()
        cv2.floodFill(outside, ff, (0, 0), 1)
        base = base | (1 - outside)
        core = cv2.morphologyEx(base, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k, k))).astype(bool)
        if a.body:  # drawn by hand
            pts = [[float(v) for v in q.split(',')] for q in a.body.split(';')]
            L_ = cols0.max() - cols0.min()
            pp = np.array([[(x + 0.5) * L_ + cols0.min(), h / 2 - y * L_] for x, y in pts])
            drawn = np.zeros((h, w), np.uint8)
            cv2.fillPoly(drawn, [np.round(pp * 8).astype(np.int32)], 1, lineType=cv2.LINE_8, shift=3)
            core = drawn.astype(bool)
        # keep only the biggest piece
        n_, lab, st, _ = cv2.connectedComponentsWithStats(core.astype(np.uint8))
        if n_ > 1:
            core = lab == (1 + int(np.argmax(st[1:, cv2.CC_STAT_AREA])))
        solid = core
    colsx = np.where(mask.any(axis=0))[0]
    xa, xb = colsx.min(), colsx.max()  # tail tip .. nose
    top = np.full(w, np.nan)
    bot = np.full(w, np.nan)
    for x in range(xa, xb + 1):
        ys = np.where(solid[:, x])[0]  # no solid fish in this column (nose tip) -> skip
        if len(ys):
            top[x], bot[x] = ys.min(), ys.max()
    length = xb - xa
    # tail root = narrowest column in the rear 45 % of the fish
    if core is not None:
        xroot = int(np.where(core.any(axis=0))[0].min())
    else:
        rear = range(xa + int(length * 0.08), xa + int(length * 0.45))
        hts = [(bot[x] - top[x]) if not np.isnan(top[x]) else 1e9 for x in rear]
        xroot = list(rear)[int(np.argmin(hts))]
    # eye = a small dark spot with a brighter area around it, in the front 25 %, upper
    # 70 % of the body (the darkest spot alone was the shadow under the jaw)
    x0 = xb - int(length * 0.25)
    inner = cv2.erode(mask.astype(np.uint8), np.ones((5, 5), np.uint8)).astype(bool)
    local = cv2.GaussianBlur(grey, (0, 0), 6) - cv2.GaussianBlur(grey, (0, 0), 1.2)  # > 0 = dark spot
    best, ex, ey = -1.0, x0, h // 2
    for x in range(x0, xb):
        if np.isnan(top[x]):
            continue
        y1 = int(top[x] + (bot[x] - top[x]) * 0.7)
        for y in range(int(top[x]), y1):
            if inner[y, x] and local[y, x] > best:
                best, ex, ey = local[y, x], x, y
    # stripes: grey per column inside the body, minus the smooth trend
    colgrey = np.array([grey[int(top[x]):int(bot[x]) + 1, x].mean() if not np.isnan(top[x]) else 0 for x in range(w)])
    trend = np.convolve(colgrey, np.ones(15) / 15, 'same')
    stripes = colgrey - trend
    to_x = lambda px: (px - xa) / length - 0.5  # px column -> model x (-0.5 tail .. +0.5 nose)
    to_y = lambda py: -(py - h / 2) / length  # px row -> model y (up)
    m = {
        'w': w, 'h': h, 'xa': xa, 'xb': xb, 'length': length,
        'top': top, 'bot': bot, 'xroot': xroot, 'eye': (to_x(ex), to_y(ey)),
        'stripes': stripes, 'grey': grey, 'mask': mask, 'to_x': to_x, 'to_y': to_y,
        'tex': fill_edge(tex / max(1e-3, float(np.percentile(tex[mask], 99))), mask),
        'fin_tex': tex / max(1e-3, float(np.percentile(tex[mask], 99))),  # raw (no edge fill)
        'fin_alpha': tex_a,  # soft transparency of the sharpest frame
        'core': core,  # core mode: where the body is (else None)
        'height_units': float((np.where(mask.any(axis=1))[0].max() - np.where(mask.any(axis=1))[0].min()) / length),
        # vertical middle of the whole fish (with fins) in model units: used to centre it
        'y_mid': float(-((np.where(mask.any(axis=1))[0].max() + np.where(mask.any(axis=1))[0].min()) / 2 - h / 2) / length),
    }
    print(f'measured: length {length}px, tail root at x={to_x(xroot):+.2f}, eye at ({to_x(ex):+.2f}, {to_y(ey):+.2f})')
    return m


# ------------------------------------------------------------------ 2. model
def build_model(m, a):
    """Points on the surface: position, normal, base tone, kind (0 body, 1 fin, 2 eye)."""
    P, N, T, K, U, A = [], [], [], [], [], []
    length, h = m['length'], m['h']
    ex, ey = m['eye']
    s = m['stripes']
    sn = s / (np.abs(s).max() + 1e-6)
    xroot = m['xroot']
    # body: columns from tail root to nose, ellipse rings
    ring = 360
    for px in np.arange(xroot, m['xb'] + 1, 0.34):
        xi = int(px)
        if np.isnan(m['top'][xi]):
            continue
        x = m['to_x'](px)
        yt, yb = m['to_y'](m['top'][xi]), m['to_y'](m['bot'][xi])
        cy, ry = (yt + yb) / 2, max(1e-3, (yt - yb) / 2)
        # body width: part of the height, thinner at the nose and the tail root
        k = (x - m['to_x'](xroot)) / (0.5 - m['to_x'](xroot))
        rz = ry * a.thick * (0.35 + 0.65 * math.sin(math.pi * min(1, max(0, k)) ** 0.8))
        # stylized tone: light belly, darker back, stripes as bands
        stripe = sn[xi] * a.stripes
        for j in range(ring):
            t = 2 * math.pi * j / ring
            yy, zz = cy + ry * math.sin(t), rz * math.cos(t)
            nrm = np.array([0.0, math.sin(t) / ry, math.cos(t) / rz])
            nrm /= np.linalg.norm(nrm)
            back = 0.5 + 0.5 * math.sin(t)  # 1 = back (top), 0 = belly
            tone = 0.78 - 0.22 * back + 0.18 * stripe
            if (x - ex) ** 2 + (yy - ey) ** 2 < 0.028 ** 2 and abs(zz) > rz * 0.35:
                K.append(2)
                tone = 0.06
            else:
                K.append(0)
            P.append((x, yy, zz))
            N.append(nrm)
            T.append(tone)
            U.append(x)
            A.append(1.0)
    # tail fin: a thin VEIL. Video skin: its shape and transparency come from the sharpest
    # video frame (soft, wispy edges, like v1); toon skin: the measured outline + drawn rays.
    fa = m['fin_alpha']
    root_y = m['to_y']((m['top'][xroot] + m['bot'][xroot]) / 2)
    left = int(max(0, m['xa'] - 6))
    core = m['core']
    if core is not None:
        under = cv2.erode(core.astype(np.uint8), np.ones((5, 5), np.uint8)).astype(bool)  # veils start under the body edge
        right = m['xb'] + 1
    else:
        right = xroot + 1
    for px in np.arange(left, right, 0.25):
        xi = int(px)
        x = m['to_x'](px)
        for py in np.arange(0, m['h'], 0.25):
            yi = int(py)
            if core is not None:
                if under[yi, xi]:
                    continue
                op = float(fa[yi, xi]) if a.skin == 'video' else float(m['mask'][yi, xi])
                if op < 0.06:
                    continue
                tone = 0.5 if a.skin == 'video' else 0.55
            elif a.skin == 'video':
                op = float(fa[yi, xi])
                if op < 0.06:
                    continue
                tone = 0.5
            else:
                if np.isnan(m['top'][xi]) or not m['mask'][yi, xi]:
                    continue
                op = 1.0
                ang = math.atan2(m['to_y'](py) - root_y, m['to_x'](xroot) - x)
                tone = 0.42 + 0.18 * (0.5 + 0.5 * math.cos(ang * 18))
            P.append((x, m['to_y'](py), 0.0))
            N.append(np.array([0.0, 0.0, 1.0]))
            T.append(tone)
            K.append(1)
            U.append(x)
            A.append(op)
    return (np.array(P, np.float32), np.array(N, np.float32), np.array(T, np.float32), np.array(K, np.int8),
            np.array(U, np.float32), np.array(A, np.float32))


# ------------------------------------------------------------------ 2b. moving parts
def to_px(m, x, y):
    return (x + 0.5) * m['length'] + m['xa'], m['h'] / 2 - y * m['length']


def body_z(m, a, x, y):
    """Half width of the body surface at model (x, y) (same shape as build_model)."""
    px, _ = to_px(m, x, y)
    xi = int(np.clip(px, 0, m['w'] - 1))
    if np.isnan(m['top'][xi]):
        return 0.0
    yt, yb = m['to_y'](m['top'][xi]), m['to_y'](m['bot'][xi])
    cy, ry = (yt + yb) / 2, max(1e-3, (yt - yb) / 2)
    xr = m['to_x'](m['xroot'])
    k = (x - xr) / (0.5 - xr)
    rz = ry * a.thick * (0.35 + 0.65 * math.sin(math.pi * min(1, max(0, k)) ** 0.8))
    q = min(1.0, ((y - cy) / ry) ** 2)
    return rz * math.sqrt(1 - q)


def add_parts(m, a, P, N, T, K, U, A):
    """Side fins (own flaps), inside of the mouth. Returns the bigger arrays + part info:
    part 0 = fixed, 1 = side fin right (+z), 2 = side fin left (-z), 3 = lips."""
    part = np.zeros(len(P), np.int8)
    ex = {'P': [], 'N': [], 'T': [], 'K': [], 'U': [], 'A': [], 'part': []}
    info = {}

    def add(pt, nrm, tone, kind, op, pid):
        ex['P'].append(pt)
        ex['N'].append(nrm)
        ex['T'].append(tone)
        ex['K'].append(kind)
        ex['U'].append(pt[0])
        ex['A'].append(op)
        ex['part'].append(pid)

    if a.pec:
        poly = np.array([[float(v) for v in q.split(',')] for q in a.pec.split(';')])
        root = poly[0]
        pts = np.array([to_px(m, x, y) for x, y in poly], np.float32)
        msk = np.zeros((m['h'], m['w']), np.uint8)
        cv2.fillPoly(msk, [np.round(pts * 8).astype(np.int32)], 1, lineType=cv2.LINE_8, shift=3)
        synth = [float(v) for v in a.pec_synth.split(',')] if a.pec_synth else None
        if not synth:
            # the body under the fin: fill the painted fin from its surroundings
            hole = cv2.dilate(msk, np.ones((3, 3), np.uint8))
            t8 = np.clip(m['tex'] * 255, 0, 255).astype(np.uint8)
            m['tex'] = cv2.inpaint(t8, hole, 5, cv2.INPAINT_TELEA).astype(np.float32) / 255
        zr = body_z(m, a, root[0], root[1])
        reach = float(np.max(np.hypot(poly[:, 0] - root[0], poly[:, 1] - root[1])))
        info['pec'] = (root[0], root[1], zr, reach)
        big = cv2.resize(msk, None, fx=3, fy=3, interpolation=cv2.INTER_NEAREST)
        edge = cv2.distanceTransform(big, cv2.DIST_L2, 3) / 3  # distance to the fin edge (video px)
        ys, xs = np.where(big > 0)
        for side in (1, -1):
            for px, py, de in zip(xs / 3 + 1 / 6, ys / 3 + 1 / 6, edge[ys, xs]):
                x, y = m['to_x'](px), m['to_y'](py)
                z = body_z(m, a, x, y) + 0.006
                tone, op = 0.5, 1.0
                if synth:
                    # drawn fin: fine rays from the root, a bit more see-through at the root
                    ang = math.atan2(y - root[1], x - root[0])
                    dd = min(1.0, math.hypot(x - root[0], y - root[1]) / reach)
                    tone = synth[0] * (0.8 + 0.2 * math.cos(ang * 40))
                    op = synth[1] * (0.6 + 0.4 * dd)
                    if de < 1.6 and dd > 0.25:  # thin darker rim: a clear fin is seen by its edge
                        tone, op = synth[0] * 0.35, max(op, 0.95)
                add((x, y, side * z), (0.0, 0.0, float(side)), tone, 1, op, 1 if side > 0 else 2)
    if a.mouth:
        mx, my, r = (float(v) for v in a.mouth.split(','))
        info['mouth'] = (mx, my, r)
        # lips = body points close to the mouth (they move, weighted by the distance)
        part[np.hypot(P[:, 0] - mx, P[:, 1] - my) < r] = 3
        # dark inside of the mouth: a small round tube inside the snout, hidden while closed;
        # it moves forward with the lips (part 3 too)
        for x in np.arange(mx - r * 0.8, mx + 0.01, 0.0015):
            for y in np.arange(my - r * 0.35, my + r * 0.35, 0.0015):
                zz = max(0.002, body_z(m, a, x, y) * 0.7)
                for z in np.linspace(-zz, zz, 7):
                    add((x, y, z), (1.0, 0.0, 0.0), 0.02, 4, 1.0, 3)
    if not ex['P']:
        return P, N, T, K, U, A, part, info

    def cat(base, key, dt):
        return np.concatenate([base, np.array(ex[key], dt).reshape((-1,) + base.shape[1:])])
    return (cat(P, 'P', np.float32), cat(N, 'N', np.float32), cat(T, 'T', np.float32), cat(K, 'K', np.int8),
            cat(U, 'U', np.float32), cat(A, 'A', np.float32), np.concatenate([part, np.array(ex['part'], np.int8)]), info)


def pose_parts(P, N, part, info, phase, a):
    """Side fins flap out from the body (bending a bit more at the tip), jaw opens."""
    P2, N2 = P.copy(), N.copy()
    if 'pec' in info:
        rx, ry, zr, reach = info['pec']
        for pid, side in ((1, 1), (2, -1)):
            sel = part == pid
            if not sel.any():
                continue
            dx = P[sel, 0] - rx
            dz = P[sel, 2] - side * zr
            d = np.clip(np.hypot(dx, P[sel, 1] - ry) / reach, 0, 1)
            # left and right fins beat a little out of step
            ph = a.pec_beats * phase + (0 if side > 0 else 0.6)
            th = math.radians(a.pec_amp) * ((0.5 - 0.5 * np.cos(ph)) + 0.25 * d * np.sin(ph - 2.2 * d))
            c, s_ = np.cos(th), np.sin(th)
            # turn around a vertical axis through the root: the trailing edge swings out
            P2[sel, 0] = rx + dx * c - side * dz * s_
            P2[sel, 2] = side * zr + side * (-dx) * s_ + dz * c
            N2[sel, 0] = s_
            N2[sel, 2] = side * c
    if 'mouth' in info:
        # "vacuum" mouth: the lips push forward and part into a small round opening
        mx, my, r = info['mouth']
        sel = part == 3
        op = 0.5 - 0.5 * math.cos(phase)
        dy = P[sel, 1] - my
        w = np.clip(1 - np.hypot(P[sel, 0] - mx, dy) / r, 0, 1) ** 2
        P2[sel, 0] = P[sel, 0] + a.mouth_push * op * w
        P2[sel, 1] = P[sel, 1] + np.tanh(dy / (r * 0.15)) * a.mouth_gap * 0.5 * op * w
    return P2, N2


def paint_eye(m, a, P, T, K):
    """A clear eye on both sides: dark pupil, bright ring, small shine."""
    ex, ey, r = (float(v) for v in a.eye.split(','))
    d = np.hypot(P[:, 0] - ex, P[:, 1] - ey)
    side = (K == 0) & (np.abs(P[:, 2]) > 0.3 * body_z(m, a, ex, ey))
    T = T.copy()
    T = np.where(side & (d < r * 1.25), T * 0.45, T)  # dark edge around the eye
    T = np.where(side & (d < r), 0.85, T)  # bright ring (iris)
    T = np.where(side & (d < r * 0.62), 0.03, T)  # pupil
    hl = np.hypot(P[:, 0] - (ex + r * 0.28), P[:, 1] - (ey + r * 0.28)) < r * 0.2
    T = np.where(side & hl, 1.0, T)  # shine
    return T.astype(np.float32)


# ------------------------------------------------------------------ 3. swim
def swim(P, N, U, phase, amp, K=None, xroot=0.0, flutter=0.0):
    """Side-to-side wave running to the tail: offset in z, normals turned with the slope.
    Fin points also get a small faster flutter that grows towards the fin edge (veil)."""
    back = np.clip(0.5 - U, 0, 1)  # 0 at the nose .. 1 at the tail end
    A = amp * (0.15 + back ** 2 * 1.6)
    k = 2 * math.pi * 0.9
    dz = A * np.sin(phase - k * back)
    if K is not None and flutter > 0:
        d = np.clip(xroot - U, 0, None)  # distance behind the tail root
        dz = dz + np.where(K == 1, flutter * (d / 0.17) ** 1.5 * np.sin(2 * phase - 28 * d), 0)
    slope = A * -k * np.cos(phase - k * back) * -1  # d(dz)/dx (back = 0.5 - x)
    P2 = P.copy()
    P2[:, 2] += dz
    # turn normals around y by the slope angle
    th = np.arctan(slope)
    c, s = np.cos(th), np.sin(th)
    N2 = N.copy()
    N2[:, 0] = N[:, 0] * c - N[:, 2] * s
    N2[:, 2] = N[:, 0] * s + N[:, 2] * c
    return P2, N2


# ------------------------------------------------------------------ 4. render
def render(P, N, T, K, Aop, yaw, a, W, H, flat=False, memo=None):
    """yaw: 0 = side view, head right; +90° = head towards us. Returns grey + alpha.
    Body = opaque (z-buffer). Fin = a see-through veil on top where it is in front.
    flat = no light at all: the picture is T itself (for the parts sheet).
    memo = a dict shared by calls with the SAME pose and size: which point is seen in which
    pixel is worked out only once (the sheets draw the same pose many times)."""
    c, s = math.cos(yaw), math.sin(yaw)
    X = P[:, 0] * c - P[:, 2] * s
    Z = P[:, 0] * s + P[:, 2] * c
    Y = P[:, 1]
    NX = N[:, 0] * c - N[:, 2] * s
    NZ = N[:, 0] * s + N[:, 2] * c
    NY = N[:, 1]
    fin = K == 1
    # fins are seen from both sides: turn the normal to the viewer
    flip = fin & (NZ < 0)
    NX, NY, NZ = np.where(flip, -NX, NX), np.where(flip, -NY, NY), np.where(flip, -NZ, NZ)
    L = np.array([-0.35, 0.8, 0.5]); L /= np.linalg.norm(L)
    ndl = NX * L[0] + NY * L[1] + NZ * L[2]
    if a.skin == 'video':
        # soft "wrapped" key light (gentle shadow edge), fill light from below-front,
        # wet shine along the back, faint edge glow (fresnel)
        dif = np.clip((ndl + 0.5) / 1.5, 0, 1)
        L2 = np.array([0.3, -0.6, 0.6]); L2 /= np.linalg.norm(L2)
        fill = np.clip(NX * L2[0] + NY * L2[1] + NZ * L2[2], 0, 1)
        Hh = L + np.array([0.0, 0.0, 1.0]); Hh /= np.linalg.norm(Hh)
        spec = np.clip(NX * Hh[0] + NY * Hh[1] + NZ * Hh[2], 0, 1) ** 28 * a.shine
        fres = (1 - np.clip(NZ, 0, 1)) ** 3 * a.glow
        val = T * (0.28 + 0.72 * dif + 0.25 * fill) + spec + fres * T
        # the veil: lit from behind as well (thin fins glow a little)
        val = np.where(fin, T * (0.8 + 0.3 * np.abs(ndl)), val)
    else:
        dif = np.clip(ndl, 0, 1)
        lvl = np.floor(dif * a.tones) / max(1, a.tones - 1)
        val = T * (0.45 + 0.55 * np.clip(lvl, 0, 1))
        val[K == 2] = 0.04
    if flat:
        val = T.copy()
    val = np.clip(val, 0, 1)
    # draw 3x bigger, then shrink = smooth; far points first, near ones overwrite
    S2 = 3
    scale = W * 0.8 * S2
    persp = 1 / (1 - Z * 0.25)
    px = np.round(W * S2 / 2 + X * scale * persp).astype(np.int32)
    py = np.round(H * S2 / 2 - Y * scale * persp).astype(np.int32)
    HH, WW = H * S2, W * S2

    def splat(sel, name):
        # who[y, x] = the point seen there (far points first, near ones overwrite), -1 = none
        who = None if memo is None else memo.get(name)
        if who is None:
            idx = np.where(sel)[0]
            idx = idx[np.argsort(Z[idx])]
            who = np.full((HH, WW), -1, np.int64)
            for dx in (-1, 0, 1):
                for dy in (-1, 0, 1):
                    xx, yy = px[idx] + dx, py[idx] + dy
                    ok = (xx >= 0) & (xx < WW) & (yy >= 0) & (yy < HH)
                    who[yy[ok], xx[ok]] = idx[ok]
            if memo is not None:
                memo[name] = who
        hit = who >= 0
        img = np.where(hit, val[who], 0).astype(np.float32)
        dep = np.where(hit, Z[who], -1e9).astype(np.float32)
        op = np.where(hit, Aop[who], 0).astype(np.float32)
        return img, dep, op

    bimg, bdep, _ = splat(~fin, 'body')
    body = bdep > -1e8
    if a.rim > 0:
        # bright rim around the body only (stylized skin)
        er = cv2.erode(body.astype(np.uint8), np.ones((3, 3), np.uint8)).astype(bool)
        dz = np.abs(cv2.Laplacian(np.where(body, bdep, 0).astype(np.float32), cv2.CV_32F))
        line = (body & ~er) | (er & (dz > 0.06))
        bimg = np.where(line, np.maximum(bimg, a.rim), bimg)
    fimg, fdep, fop = splat(fin, 'fin')
    fop = cv2.GaussianBlur(fop, (0, 0), 1.6)  # soft, wispy veil edges
    show = (fdep > -1e8) & (~body | (fdep > bdep))
    fa = np.where(show, fop * a.veil, 0)
    out = bimg * (1 - fa) + fimg * fa
    alpha = np.maximum(body.astype(np.float32), fa)
    out = np.where(alpha > 0, out, 0)
    g = cv2.resize(out, (W, H), interpolation=cv2.INTER_AREA)
    al = cv2.resize(alpha, (W, H), interpolation=cv2.INTER_AREA)
    # keep the grey "un-darkened" by the transparency (the app multiplies by alpha)
    g = np.where(al > 0.01, g / np.maximum(al, 1e-3) * (al > 0), 0)
    return np.clip(g, 0, 1), al


CTX = {}  # what every worker needs to draw (set once per worker)


def set_ctx(c):
    CTX.update(c)
    cv2.setNumThreads(1)


def angle_row(ang):
    """All swim frames of one angle (runs in its own process: many angles at the same time)."""
    a, P, N, T, K, U, Aop, part, info, ymid, fin_d, xroot, W = (CTX[k] for k in (
        'a', 'P', 'N', 'T', 'K', 'U', 'Aop', 'part', 'info', 'ymid', 'fin_d', 'xroot', 'W'))
    H, need_main, Twhite, Tdark, Tone, Tfin, Tring, Tpup, Tu, Tv, Ts, UW, UH = (CTX.get(k) for k in (
        'H', 'need_main', 'Twhite', 'Tdark', 'Tone', 'Tfin', 'Tring', 'Tpup', 'Tu', 'Tv', 'Ts', 'UW', 'UH'))
    row = []
    prow = []
    qrow = []
    urow = []
    for f in range(a.frames):
        ph = 2 * math.pi * f / a.frames
        P1, N1 = pose_parts(P, N, part, info, ph, a)
        P2, N2 = swim(P1, N1, U, ph, a.swim, K, xroot, a.flutter)
        if a.fin_wave:
            # slow cloth wave running outwards along the fins + folds from front to back
            P2[:, 2] += a.fin_wave * (fin_d / 0.2) ** 1.3 * np.sin(ph - 14 * fin_d - 9 * (0.5 - P[:, 0]) + 7 * P[:, 1])
        P2[:, 1] -= ymid
        big, half = {}, {}  # shared by all layers of this pose
        if need_main or a.parts:
            g, al = render(P2, N2, T, K, Aop, math.radians(ang), a, W, H, memo=big)
            row.append((g, al))
        if a.uv:
            uv_u, ual = render(P2, N2, Tu, K, Aop, math.radians(ang), a, UW, UH, flat=True, memo=half)
            uv_v, _ = render(P2, N2, Tv, K, Aop, math.radians(ang), a, UW, UH, flat=True, memo=half)
            uv_s, _ = render(P2, N2, Ts, K, Aop, math.radians(ang), a, UW, UH, flat=True, memo=half)
            urow.append((uv_u, uv_v, uv_s, ual))
        if a.parts:
            wv, _ = render(P2, N2, Twhite, K, Aop, math.radians(ang), a, W, H, flat=True, memo=big)
            dv, _ = render(P2, N2, Tdark, K, Aop, math.radians(ang), a, W, H, flat=True, memo=big)
            lv, _ = render(P2, N2, Tone, K, Aop, math.radians(ang), a, W, H, memo=big)
            prow.append((wv, dv, lv, al))
            fv, _ = render(P2, N2, Tfin, K, Aop, math.radians(ang), a, W, H, flat=True, memo=big)
            rv, _ = render(P2, N2, Tring, K, Aop, math.radians(ang), a, W, H, flat=True, memo=big)
            pv, _ = render(P2, N2, Tpup, K, Aop, math.radians(ang), a, W, H, flat=True, memo=big)
            qrow.append((fv, rv, pv, al))
    return row, prow, qrow, urow


def main():
    a = parse()
    m = measure(a.kind, a)
    if a.white_body and m['core'] is not None:
        # even out big dark patches on the body (dark head), keep the small detail (scales, gills)
        b = cv2.erode(m['core'].astype(np.uint8), np.ones((3, 3), np.uint8)).astype(np.float32)
        t = m['tex']
        mean = cv2.GaussianBlur(t * b, (0, 0), 7) / np.maximum(cv2.GaussianBlur(b, (0, 0), 7), 1e-3)
        m['tex'] = np.where(m['core'], np.clip(t / np.maximum(mean, 0.08) * 0.72, 0.3, 1), t).astype(np.float32)
    P, N, T, K, U, Aop = build_model(m, a)
    P, N, T, K, U, Aop, part, info = add_parts(m, a, P, N, T, K, U, Aop)
    fin_d = np.zeros(len(P), np.float32)  # fin points: distance from the body
    if m['core'] is not None:
        dist = cv2.distanceTransform((~m['core']).astype(np.uint8), cv2.DIST_L2, 5) / m['length']
        fx = np.clip((P[:, 0] + 0.5) * m['length'] + m['xa'], 0, m['w'] - 1).astype(int)
        fy = np.clip(m['h'] / 2 - P[:, 1] * m['length'], 0, m['h'] - 1).astype(int)
        fin_d = np.where((K == 1) & (part == 0), dist[fy, fx], 0).astype(np.float32)
    ymid = m['y_mid']  # centre the whole fish (fins too) in its picture
    T0 = T.copy()
    if a.skin == 'video':
        # MOCKUP: every point takes its grey from the video picture right in front of it
        # (side projection, both sides the same). The video has its own eye -> no painted eye.
        # (OpenCV remap takes at most 32767 rows -> lay the points out 1024 wide)
        n = len(P)
        pad = (-n) % 1024
        mx = np.pad((P[:, 0] + 0.5) * m['length'] + m['xa'], (0, pad)).astype(np.float32).reshape(-1, 1024)
        my = np.pad(m['h'] / 2 - P[:, 1] * m['length'], (0, pad)).astype(np.float32).reshape(-1, 1024)
        T = cv2.remap(m['tex'].astype(np.float32), mx, my, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE).ravel()[:n]
        # the veil uses the raw video picture (its wispy edges are outside the body mask)
        fT = cv2.remap(m['fin_tex'].astype(np.float32), mx, my, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE).ravel()[:n]
        T = np.where(K == 1, fT * 1.15, T)  # see-through tail fin: a bit lighter than the video
        T = np.clip(T, 0.05, 1.0).astype(np.float32)
        K = np.where(K == 2, 0, K).astype(np.int8)
    if a.pec_synth:
        T = np.where((part == 1) | (part == 2), T0, T).astype(np.float32)  # keep the drawn fin tones
    T = np.where(K == 4, 0.02, T).astype(np.float32)  # inside of the mouth
    K = np.where(K == 4, 0, K).astype(np.int8)
    if a.eye:
        T = paint_eye(m, a, P, T, K)
    if a.rim is None:
        a.rim = 0.0 if a.skin == 'video' else 0.9
    print(f'model: {len(P)} points, skin {a.skin}')
    W = a.size
    H = max(int(round(W * 0.62)), int(round(W * 0.8 * m['height_units'] * 1.2)) + 6)
    angles = np.linspace(-90, 90, a.angles)
    # parts sheet: white / dark amount from the flat skin grey (soft steps), light = the skin lit as white
    if a.parts:
        w0, w1, d0, d1 = [float(v) for v in a.parts.split(',')]
        sstep = lambda e0, e1, x: np.clip((x - e0) / max(1e-6, e1 - e0), 0, 1) ** 2 * (3 - 2 * np.clip((x - e0) / max(1e-6, e1 - e0), 0, 1))
        Twhite = sstep(w0, w1, T).astype(np.float32)
        Tdark = (1 - sstep(d0, d1, T)).astype(np.float32)
        if a.white_body:
            Twhite = np.where((K == 0) & (part != 1) & (part != 2), 1, Twhite).astype(np.float32)
            Tdark = np.where((K == 0) & (part != 1) & (part != 2), 0, Tdark).astype(np.float32)
            # fins: the light carries the fin rays (bright / dark lines of the video) and grows outwards
            ft = cv2.GaussianBlur(m['fin_tex'].astype(np.float32), (0, 0), 0.7)
            fa_ = m['fin_alpha'].astype(np.float32)
            mean = cv2.GaussianBlur(ft * fa_, (0, 0), 5) / np.maximum(cv2.GaussianBlur(fa_, (0, 0), 5), 1e-3)
            rays = np.clip(ft / np.maximum(mean, 0.05), 0.5, 1.6) ** 2.2
            Trays = 0.52 * rays[fy, fx] * (0.72 + 0.5 * np.clip(fin_d / 0.3, 0, 1))
        Tone = np.full_like(T, 0.55)  # mid grey skin: the light value does not run past white
        if a.white_body:
            Tone = np.where((K == 1) & (part == 0), np.clip(Trays, 0.12, 0.95), Tone).astype(np.float32)
            # body: scales and gills in the light too
            Tone = np.where((K == 0) & (part == 0), 0.55 * np.clip(T / 0.72, 0.5, 1.4) ** 1.5, Tone).astype(np.float32)
        # second parts sheet <kind>3dq: R = side fin, G = eye ring, B = pupil
        # side fin: 0.25 at the root (where it is joined to the body) .. 1 at the far edge
        Tfin = np.zeros_like(T)
        if 'pec' in info:
            rx_, ry_, _, reach_ = info['pec']
            onfin = (part == 1) | (part == 2)
            dd_ = np.clip(np.hypot(P[:, 0] - rx_, P[:, 1] - ry_) / reach_, 0, 1)
            Tfin = np.where(onfin, 0.25 + 0.75 * dd_, 0).astype(np.float32)
        Tring = np.zeros_like(T)
        Tpup = np.zeros_like(T)
        if a.eye:
            ex_, ey_, er_ = (float(v) for v in a.eye.split(','))
            de_ = np.hypot(P[:, 0] - ex_, P[:, 1] - ey_)
            side_ = (K == 0) & (np.abs(P[:, 2]) > 0.3 * body_z(m, a, ex_, ey_))
            Tring = (side_ & (de_ < er_ * 1.1) & (de_ >= er_ * 0.62)).astype(np.float32)
            Tpup = (side_ & (de_ < er_ * 0.62)).astype(np.float32)
        ptiles = []
        qtiles = []
    if a.uv:
        # body map: every point keeps its place on the body (unposed model), so the pattern
        # sticks to the skin while the fish turns and swims
        hu = float(m['height_units'])
        Tu = np.clip(P[:, 0] + 0.5, 0, 1).astype(np.float32)
        Tv = np.clip(0.5 + (P[:, 1] - ymid) / hu, 0, 1).astype(np.float32)
        onfin = (K == 1) | (part == 1) | (part == 2)
        Ts = np.where(onfin, 85 / 255, np.where(P[:, 2] >= 0, 1.0, 170 / 255)).astype(np.float32)
        UW, UH = W // 2, (H + 1) // 2  # half size, drawn into the same box as the 3dv picture
        utiles = []
    need_main = not a.no_sheet or bool(a.preview)
    tiles = []
    ctx = {k: v for k, v in locals().items() if k in (
        'a', 'P', 'N', 'T', 'K', 'U', 'Aop', 'part', 'info', 'ymid', 'fin_d', 'W', 'H', 'need_main', 'Twhite', 'Tdark', 'Tone', 'Tfin', 'Tring', 'Tpup', 'Tu', 'Tv', 'Ts', 'UW', 'UH')}
    ctx['xroot'] = m['to_x'](m['xroot'])
    with ProcessPoolExecutor(min(a.jobs, len(angles)), initializer=set_ctx, initargs=(ctx,)) as ex:
        for row, prow, qrow, urow in ex.map(angle_row, angles):
            tiles.append(row)
            if a.uv:
                utiles.append(urow)
            if a.parts:
                ptiles.append(prow)
                qtiles.append(qrow)
    if a.parts:
        psheet = np.zeros((H * len(angles), W * a.frames, 4), np.uint8)
        u8 = lambda x: np.clip(x * 255, 0, 255).astype(np.uint8)
        for r, prow in enumerate(ptiles):
            for c, (wv, dv, lv, al) in enumerate(prow):
                # OpenCV order is B, G, R, A -> in the browser: R = white, G = dark, B = light
                psheet[r * H:(r + 1) * H, c * W:(c + 1) * W] = np.dstack([u8(lv), u8(dv), u8(wv), u8(al)])
        pname = a.kind + '3dp'
        pout = os.path.join(OUT_DIR, pname + '.webp')
        cv2.imwrite(pout, psheet, [cv2.IMWRITE_WEBP_QUALITY, 101])  # > 100 = lossless
        json.dump({'angles': len(angles), 'from': -90, 'to': 90, 'frames': a.frames, 'w': W, 'h': H,
                   'fishWidth': 0.8, 'cycle': 1.2}, open(os.path.join(OUT_DIR, pname + '.json'), 'w'), indent=2)
        print(f'wrote {pout} ({os.path.getsize(pout) // 1024} KB)')
        qsheet = np.zeros_like(psheet)
        for r, qrow in enumerate(qtiles):
            for c, (fv, rv, pv, al) in enumerate(qrow):
                # B, G, R, A -> in the browser: R = side fin, G = eye ring, B = pupil
                qsheet[r * H:(r + 1) * H, c * W:(c + 1) * W] = np.dstack([u8(pv), u8(rv), u8(fv), u8(al)])
        qname = a.kind + '3dq'
        qout = os.path.join(OUT_DIR, qname + '.webp')
        cv2.imwrite(qout, qsheet, [cv2.IMWRITE_WEBP_QUALITY, 101])
        json.dump({'angles': len(angles), 'from': -90, 'to': 90, 'frames': a.frames, 'w': W, 'h': H,
                   'fishWidth': 0.8, 'cycle': 1.2}, open(os.path.join(OUT_DIR, qname + '.json'), 'w'), indent=2)
        print(f'wrote {qout} ({os.path.getsize(qout) // 1024} KB)')
    if a.uv:
        usheet = np.zeros((UH * len(angles), UW * a.frames, 4), np.uint8)
        u8 = lambda x: np.clip(x * 255, 0, 255).astype(np.uint8)
        for r, urow in enumerate(utiles):
            for c, (uu, vv, ss, al) in enumerate(urow):
                # B, G, R, A -> in the browser: R = along the body, G = height, B = side
                usheet[r * UH:(r + 1) * UH, c * UW:(c + 1) * UW] = np.dstack([u8(ss), u8(vv), u8(uu), u8(al)])
        # fewer steps = half the file (side 4, along / height 64, alpha 16)
        q = lambda x, n: (np.round(x / (255 / (n - 1))) * (255 / (n - 1))).astype(np.uint8)
        usheet = np.dstack([q(usheet[..., 0], 4), q(usheet[..., 1], 64), q(usheet[..., 2], 64), q(usheet[..., 3], 16)])
        uname = a.kind + '3du'
        uout = os.path.join(OUT_DIR, uname + '.webp')
        cv2.imwrite(uout, usheet, [cv2.IMWRITE_WEBP_QUALITY, 101])  # lossless (channels must not mix)
        json.dump({'angles': len(angles), 'from': -90, 'to': 90, 'frames': a.frames, 'w': UW, 'h': UH,
                   'fishWidth': 0.8, 'cycle': 1.2, 'heightUnits': round(float(m['height_units']), 4)},
                  open(os.path.join(OUT_DIR, uname + '.json'), 'w'), indent=2)
        print(f'wrote {uout} ({os.path.getsize(uout) // 1024} KB)')
    if not a.no_sheet:
        sheet = np.zeros((H * len(angles), W * a.frames, 4), np.uint8)
        for r, row in enumerate(tiles):
            for c, (g, al) in enumerate(row):
                gv = np.clip(g * 255, 0, 255).astype(np.uint8)
                sheet[r * H:(r + 1) * H, c * W:(c + 1) * W] = np.dstack([gv, gv, gv, np.clip(al * 255, 0, 255).astype(np.uint8)])
        name = a.kind + ('3dv' if a.skin == 'video' else '3d')
        out = os.path.join(OUT_DIR, name + '.webp')
        cv2.imwrite(out, sheet, [cv2.IMWRITE_WEBP_QUALITY, a.quality])
        meta = {'angles': len(angles), 'from': -90, 'to': 90, 'frames': a.frames, 'w': W, 'h': H,
                'fishWidth': 0.8, 'cycle': 1.2}
        json.dump(meta, open(os.path.join(OUT_DIR, name + '.json'), 'w'), indent=2)
        print(f'wrote {out} ({os.path.getsize(out) // 1024} KB) {meta}')
    if a.preview:
        # row 1: angles at frame 0; row 2: swim cycle at side view; on dark grey
        pick = np.linspace(0, len(angles) - 1, 9).astype(int)
        # what the app shows = picture x transparency, on black
        r1 = np.hstack([tiles[i][0][0] * tiles[i][0][1] for i in pick])
        mid = len(angles) // 2
        r2 = np.hstack([tiles[mid][f][0] * tiles[mid][f][1] for f in np.linspace(0, a.frames - 1, 9).astype(int)])
        prev = np.vstack([r1, r2])
        prev = cv2.resize((prev * 255).astype(np.uint8), None, fx=1.4, fy=1.4, interpolation=cv2.INTER_NEAREST)
        for i, k in enumerate(pick):
            cv2.putText(prev, f'{angles[k]:+.0f}', (int(i * W * 1.4) + 4, 14), cv2.FONT_HERSHEY_SIMPLEX, 0.4, 160, 1)
        cv2.imwrite(a.preview, prev)
        print('preview ->', a.preview)


if __name__ == '__main__':
    main()
