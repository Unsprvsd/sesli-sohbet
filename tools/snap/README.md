# The snap net (`src/audio/snapNet.json`, 28 KB, 8 KB zipped)

Knows a finger snap without teaching. Trained on this PC, only numbers go to the site, no recordings.

```
node tools/snap/get.mjs <folder>                      # recordings, 1.3 GB
node tools/snap/pictures.mjs <folder> 0 10            # ... 9 10: ten parts at the same time
python tools/snap/train.py <folder>                   # exam with people the net never heard
node tools/snap/exam.mjs <folder> 0 12 > part0.txt     # ... 11 12: the real finder, then:
cat part*.txt | node tools/snap/exam-sum.mjs           # snaps found, false ones
python tools/snap/train.py <folder> final             # writes snapNet.json
node tools/test-snap.mjs
```

Change `picture()` or the knock rules in `src/audio/snap.ts` → do all steps after `get` again.

Exam (2026-12-31), people the net never heard, one snap = command:

| calm 0.3, around 0.01 | single snap found | false: keyboard 60 min | talking 31 min | mouse 3 min |
|---|---|---|---|---|
| need 0 (50 %) = default | 91 % | 67 | 15 | 5 |
| need 1 (73 %) | 86 % | 27 | 9 | 3 |

A stricter version (opening from 88 %, 0.5 s silence, own strictness from ten snaps) was REJECTED by the user:
it lost 48 % of the snaps the first version knew. The finder gets the mic WITHOUT the browser's processing (`snapListen.ts`): through Chrome's volume control and
echo filter the same snap scored 30-83 %, without them 91-96 %. The price: sounds from speakers reach it too.
Two snaps as the command: 0 false ones in 60 min of keyboard, but the user chose ONE snap (2026-12-31).
Weak spots: typing on a phone screen, tapping on glass, clapping.

Recordings: FSD50K (Freesound), only CC0 and CC BY 3.0, authors in `sources.csv`
(`https://freesound.org/s/<id>/`). ESC-50 is used for the exam only, never for training.
