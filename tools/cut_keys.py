"""Cut single key hits out of a keyboard recording -> src/sounds/keys.wav + keys.json ([start, length] in s).
  python tools/cut_keys.py <recording> 1.18:0.15,3.84:0.11,...   (about where : how long)
Every hit is made equally loud. Needs ffmpeg + numpy."""
import json, subprocess, sys, wave
import numpy as np
R = 44100
raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', sys.argv[1], '-ac', '1', '-ar', str(R), '-f', 's16le', '-'], capture_output=True, check=True).stdout
d = np.frombuffer(raw, dtype=np.int16) / 32768
out, spots, pos = [], [], 0
for item in sys.argv[2].split(','):
    t, long = map(float, item.split(':'))
    i0 = max(0, int((t - 0.01) * R)); near = np.abs(d[i0:i0 + int(0.05 * R)])
    s = max(0, i0 + int(np.argmax(near > near.max() * 0.15)) - R // 500)  # 2 ms before the hit
    k = d[s:s + int(long * R)].copy(); k *= 0.9 / np.abs(k).max()
    f = int(0.03 * R); k[-f:] *= np.cos(np.linspace(0, np.pi / 2, f)) ** 2
    k[:60] *= np.linspace(0, 1, 60)
    out += [k, np.zeros(R // 50)]; spots.append([round(pos / R, 5), round(len(k) / R, 5)]); pos += len(k) + R // 50
    print(f'{t:.2f}s  length {len(k)/R:.3f}  loudness {np.sqrt((k**2).mean()):.3f}')
w = wave.open('src/sounds/keys.wav', 'wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(R)
w.writeframes((np.concatenate(out) * 32767).astype(np.int16).tobytes()); w.close()
json.dump(spots, open('src/sounds/keys.json', 'w'))
