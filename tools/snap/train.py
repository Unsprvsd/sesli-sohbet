# python tools/snap/train.py <folder> [final] : pictures -> the small net in src/audio/snapNet.json
# 4 rounds, each time a quarter of the PEOPLE is kept out and used as the exam. "final" trains on everybody
# (the ESC recordings are never trained on: exam only).
import sys, json, zlib, numpy as np, torch
from concurrent.futures import ProcessPoolExecutor
D = sys.argv[1]; N = 180; HIDDEN = 24

def load():
    X, R = [], []
    for i in range(10):
        X.append(np.fromfile(f'{D}/pic-{i}.f32', 'f4').reshape(-1, N)); R += json.load(open(f'{D}/pic-{i}.json'))
    X = np.concatenate(X)
    lab = {r['id']: r['labels'] for r in R if r['k'] == 0}
    for r in R: r['labels'] = lab.get(r['id'], [])
    y = np.array([r['snap'] for r in R])
    esc = np.array([r['who'] == 'esc' for r in R])
    # in a snap recording only the loud knocks are snaps; mixed recordings are left out
    mixed = np.array([r['snap'] and any(l in ('Music', 'Speech', 'Clapping', 'Percussion') for l in r['labels']) for r in R])
    keep = (~y | np.array([r['rel'] >= .4 for r in R])) & ~mixed
    fold = np.array([zlib.crc32(str(r['who']).encode()) % 4 for r in R])
    return X, R, y, esc, keep, fold

def train(X, y, seed, epochs=30):
    torch.manual_seed(seed); torch.set_num_threads(4)
    m = torch.nn.Sequential(torch.nn.Dropout(.15), torch.nn.Linear(N, HIDDEN), torch.nn.ReLU(), torch.nn.Dropout(.2), torch.nn.Linear(HIDDEN, 1))
    X = torch.tensor(X); t = torch.tensor(y, dtype=torch.float32)
    w = torch.where(t > 0, .5 * len(t) / t.sum(), .5 * len(t) / (1 - t).sum())
    o = torch.optim.AdamW(m.parameters(), 2e-3, weight_decay=.02); s = torch.optim.lr_scheduler.CosineAnnealingLR(o, epochs)
    for _ in range(epochs):
        m.train(); q = torch.randperm(len(t))
        for b in q.split(512):
            z = m(X[b] + torch.randn(len(b), 1) * .02)[:, 0]
            loss = (torch.nn.functional.binary_cross_entropy_with_logits(z, t[b], reduction='none') * w[b]).mean()
            o.zero_grad(); loss.backward(); o.step()
        s.step()
    m.eval(); return m

def save(m, file):
    r3 = lambda a: np.round(a.detach().numpy().astype(float), 3).tolist()
    json.dump(dict(a=r3(m[1].weight), b=r3(m[1].bias), c=r3(m[4].weight[0]), d=round(m[4].bias[0].item(), 3)), open(file, 'w'), separators=(',', ':'))

def run(f):
    X, R, y, esc, keep, fold = load()
    if f == 0: json.dump({r['id']: int(fold[i]) for i, r in enumerate(R)}, open(f'{D}/folds.json', 'w'))
    tr = keep & ~esc & (fold != f)
    m = train(X[tr], y[tr], f)
    save(m, f'{D}/net-{f}.json')
    k0 = np.array([r['k'] == 0 for r in R])
    te = keep & k0 & (esc | (fold == f))
    with torch.no_grad(): z = torch.sigmoid(m(torch.tensor(X[te])))[:, 0].numpy()
    return [(R[i]['id'], bool(y[i]), R[i]['labels'], float(v), R[i]['at'], bool(esc[i])) for i, v in zip(np.where(te)[0], z)]

if __name__ == '__main__':
    if len(sys.argv) > 2:
        X, R, y, esc, keep, fold = load(); tr = keep & ~esc
        m = train(X[tr], y[tr], 1); save(m, 'src/audio/snapNet.json'); print('saved'); sys.exit()
    with ProcessPoolExecutor(4) as p: rs = list(p.map(run, range(4)))
    A = [r for q in rs for r in q]; json.dump(A, open(f'{D}/exam.json', 'w'))
    s = np.array([r[3] for r in A if r[1]]); print('snaps', len(s), 'recordings', len({r[0] for r in A if r[1]}))
    T = [.5, .8, .9, .95, .98, .99]
    print('%-34s' % 'need', T); print('%-34s' % 'snaps found %', [round(100 * float((s >= t).mean()), 1) for t in T])
    g = {}
    for r in A:
        if not r[1]:
            for l in set(r[2]) & {'Computer_keyboard', 'Typing', 'Typewriter', 'Speech', 'Tap', 'Knock', 'Clapping', 'Door', 'Camera', 'Tick', 'Scissors', 'Coin_(dropping)', 'Percussion', 'Cutlery_and_silverware', 'Crack', 'Wood', 'Laughter', 'Writing', 'Human_voice'} | {x for x in r[2] if x.startswith('esc-')} | {'ALL WRONG SOUNDS'}: g.setdefault(l, []).append(r[3])
    for l, v in sorted(g.items()): v = np.array(v); print('%-26s %6d ' % (l, len(v)), [round(100 * float((v >= t).mean()), 1) for t in T])
