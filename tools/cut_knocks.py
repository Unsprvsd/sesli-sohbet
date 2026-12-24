"""Cut single knocks out of a recording and put them into one small WAV + JSON.
  python tools/cut_knocks.py <recording> <name> --at 0.263,0.417,... [--max 0.16]
Output: src/dice/sounds/<name>.wav / .json ([start, length] in seconds, every knock equally loud).
Needs ffmpeg + numpy."""
import argparse, json, subprocess, wave
import numpy as np
p = argparse.ArgumentParser()
p.add_argument('src'); p.add_argument('name'); p.add_argument('--at', required=True); p.add_argument('--max', type=float, default=0.16)
a = p.parse_args()
R = 44100
raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', a.src, '-ac', '1', '-ar', str(R), '-f', 's16le', '-'], capture_output=True, check=True).stdout
d = np.frombuffer(raw, dtype=np.int16).astype(np.float64) / 32768
at = [float(x) for x in a.at.split(',')]
out, spots, pos = [], [], 0
for t in at:
    # the exact start: first sample above 8 % of the peak near that time, 1 ms earlier
    i0 = max(0, int((t - 0.012) * R)); near = d[i0:i0 + int(0.04 * R)]
    s = max(0, i0 + int(np.argmax(np.abs(near) > np.abs(near).max() * 0.08)) - R // 1000)
    later = [int((x - 0.014) * R) for x in at if x > t]
    e = min([s + int(a.max * R), len(d)] + later)
    k = d[s:e].copy(); k *= 0.9 / np.abs(k).max()
    f = min(len(k) // 2, int(0.03 * R)); k[-f:] *= np.cos(np.linspace(0, np.pi / 2, f)) ** 2
    k[:20] *= np.linspace(0, 1, 20)
    out += [k, np.zeros(int(0.02 * R))]; spots.append([round(pos / R, 5), round(len(k) / R, 5)]); pos += len(k) + int(0.02 * R)
x = (np.concatenate(out) * 32767).astype(np.int16)
w = wave.open(f'src/dice/sounds/{a.name}.wav', 'wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(R); w.writeframes(x.tobytes()); w.close()
json.dump(spots, open(f'src/dice/sounds/{a.name}.json', 'w')); print(a.name, len(spots), 'knocks', spots, round(len(x) * 2 / 1024), 'KB')
