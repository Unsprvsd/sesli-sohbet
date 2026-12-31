# python tools/snap/pairs.py <exam.json> : the real command = TWO snaps, with the same rules as src/audio/snap.ts.
# Doubles found, and false doubles per hour of each kind of sound (people the net never heard).
import sys, json, itertools, numpy as np
A = json.load(open(sys.argv[1])); by = {}
lg = lambda p: float(np.log(max(p, 1e-6) / max(1 - p, 1e-6)))
for i, y, l, s, at, e in A: by.setdefault(i, (y, l, []))[2].append((at, lg(s)))
KINDS = dict(phone=(), keyboard=('Computer_keyboard', 'Typing', 'Typewriter', 'esc-keyboard_typing'), mouse=('esc-mouse_click',), talking=('Speech', 'Laughter', 'Cough'), knocking=('Tap', 'Knock', 'esc-door_wood_knock'), clapping=('Clapping', 'esc-clapping'))
PHONE = ('343426', '343427') # typing on a smartphone screen
group = lambda i, l: 'phone' if i in PHONE else next((n for n, k in KINDS.items() if set(l) & set(k)), 'other')
sec = {}
for i, (y, l, k) in by.items():
    k.sort()
    if not y: sec[group(i, l)] = sec.get(group(i, l), 0) + max(2, k[-1][0] - k[0][0] + 1)
print('minutes:', {g: round(s / 60, 1) for g, s in sec.items()})
for need in (1, 2, 3, 4, 5, 6, 8):
    ok = [np.mean([min(p[1], q[1]) >= 0 and p[1] + q[1] >= need for p, q in itertools.combinations(k, 2)]) for y, l, k in by.values() if y and len(k) > 1]
    bad = {}
    for i, (y, l, k) in by.items():
        if y: continue
        for j in range(len(k) - 1):
            p, q = k[j], k[j + 1]; gap = q[0] - p[0]; calm = max(.3, gap * 1.4)
            if .12 <= gap <= .6 and min(p[1], q[1]) >= 0 and p[1] + q[1] >= need and (j == 0 or p[0] - k[j - 1][0] >= calm) and (j + 2 >= len(k) or k[j + 2][0] - q[0] >= calm): g = group(i, l); bad[g] = bad.get(g, 0) + 1
    print('need', need, '| doubles found %.0f %% |' % (100 * np.mean(ok)), '  '.join('%s %d' % (g, bad.get(g, 0)) for g in sorted(sec)), '| all: %.1f per hour' % (sum(bad.values()) / sum(sec.values()) * 3600))
