# The snap net (`src/audio/snapNet.json`, 28 KB, 8 KB zipped)

Knows a finger snap without teaching. Trained on this PC, only numbers go to the site, no recordings.

```
node tools/snap/get.mjs <folder>                      # recordings, 1.3 GB
node tools/snap/pictures.mjs <folder> 0 10            # ... 9 10: ten parts at the same time
python tools/snap/train.py <folder>                   # exam with people the net never heard
python tools/snap/pairs.py <folder>/exam.json         # double snaps found, false ones
python tools/snap/train.py <folder> final             # writes snapNet.json
node tools/test-snap.mjs
```

Change `picture()` or the knock rules in `src/audio/snap.ts` → do all steps after `get` again.

Exam (2026-12-31), opening the mic (`need` 4): 70 % of the doubles found; false ones: 0 in 55 min of
keyboards, 0 in 23 min of talking, 0 in 9 min of clapping. Weak spots: typing on a phone screen
(20 in 0.7 min), tapping on glass.

Recordings: FSD50K (Freesound), only CC0 and CC BY 3.0, authors in `sources.csv`
(`https://freesound.org/s/<id>/`). ESC-50 is used for the exam only, never for training.
