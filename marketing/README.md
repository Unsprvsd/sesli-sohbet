# Marketing: Instagram reels

Short videos of our ASCII art for Instagram, in the style of
`@dwcminh.ascii` ("ASCII Jellyfish") and `@jin_22ee` (fish):
**the animation on top, its real code scrolling below.**

## How to make a reel

1. Start the dev server (`npm run dev`) and open
   http://localhost:5173/marketing/reel.html (dev only, never on the live site).
2. Pick a **scene** (every ASCII studio scene works) and the **code file** shown below.
   Set **start at line**, **code speed**, **scene height**, the corner texts.
   **Page size + camera:** the scene runs at OUR page size (default 1536 × 730, like the
   studio / app), so letters and layout look exactly like the normal page. It is never
   squeezed: the camera shows a part of the page, **zoomed** evenly (zoom 1 = whole width),
   and moves left → right from **start** to **end** during the video. When zoomed, the scene
   draws at a higher density (devicePixelRatio up to 3), so letters stay sharp.
3. Pick the length (5 s = quick test) and a **file name**, press **record**.
   Press again (■ stop) to stop early.
4. The video is in `marketing/out/<name>.mp4` (1080 × 1920, 30 fps, H.264).
   `marketing/out/` is gitignored (big files).
5. Upload to Instagram; add music there.

## How it works

| File | Job |
|------|-----|
| `reel.html` | the page: reel preview left, settings right |
| `reel.ts` | runs the scene off screen at 1080 px wide, builds every reel picture (scene + text row + code panel) |
| `codePanel.ts` | draws a source file like a code editor: colours, line numbers, highlighted line, cursor, slow scroll |
| `clock.ts` | fake clock (must be imported first): while recording, time moves exactly one frame (1/60 or 1/30 s) per step |
| `fishReel.ts` + `fishWorkerReel.ts` + `domShim.ts` | each reel fish in its own worker (CPU canvases), on the fake clock |
| `tankReel.ts` + `tankWorkerReel.ts` + `workerClock.ts` | the aquarium tank in TWO workers (like the app): page preview 16 → ~59 fps; the workers follow the fake clock and send each frame back as a picture |
| `vite.config.ts` → `marketingSave` | dev server: saves each frame, then ffmpeg joins them into the mp4 |

**Why frame by frame?** The aquarium only draws ~9 frames a second in one
browser thread. A normal screen recording would be choppy. With the fake clock
every frame is drawn at its exact time, so the video is always a smooth 30 fps;
recording just takes longer than the video.

Video fps: 60 (default) or 30. A 5 s video at 60 fps takes ~36 s to make.
The code panel shows the code WITHOUT notes (`stripComments` in codePanel.ts; user wish).
The tank scenes start their tank through `tankHook` in src/studio/scenes.ts (the studio
keeps the page version; the reel swaps in the worker version).

Settings are remembered in the browser (localStorage `reel-maker:v1`).
The page draws at 1× pixel density (screen zoom only costs speed).

## Reel scenes: one asset alone (`reelScenes.ts`)

At the top of the scene list. Same drawing code as the aquarium, on black:
NOT the normal page look: the asset is BIG and the letters SMALL (more letters = more
detail). Page size **"reel area"** (1080 × scene height, drawn at 2×), sliders **letter size**
(default 3: solid + smooth; 4–5 looked striped on big fish) and **asset size**.
- **fish × 3**: clownfish / angelfish / rainbowfish — 3 fish v3 of one kind, each its own
  pattern (new Fish2 = new seed), at different depths; own water box over the whole scene
  area. Size × studio size: clown 4, angel 3, rainbow 2.4 (final.json makes them differ).
  Code starts at the fish `draw(time)`. **Each fish in its own worker** (`fishReel.ts` +
  `fishWorkerReel.ts`; the unchanged fish3 code runs there thanks to `domShim.ts`: canvas /
  Image / fonts / ResizeObserver stand-ins). Worker canvases draw on the CPU
  (`willReadFrequently`): on the GPU the 3 workers queued and were SLOWER (0.8 s / frame).
  Now ~0.35 s per frame (20 s reel: ~3.5 min at 30 fps, ~7 min at 60 fps).
  **fill between letters** slider (fish3 `cellFill`, default 0 in the app; reels 0.5): each
  letter cell tinted with its colour = solid body, no see-through net (user).
- **plant alone**: green / red / navy plant, sea anemone — the tank's plants layer (worker,
  letter size sent as `settings`) with a one-item decor list. Code starts at `function plant(`
  / `function anemone(` in decor.ts.
The status line shows seconds per frame + minutes left while recording.
New one = add an entry to `REEL_SCENES`.

## Reel ideas

- Aquarium: clownfish / angelfish / rainbowfish v3 + `fish3.ts`
- Aquarium decor: plants swaying, moss twinkle + `decor.ts`
- Butterfly landing + `butterfly.ts`; spider climbing + `spider.ts`
- Seagulls + `seagull/engine.ts`
- UFO cards / playing card deck + `cards.ts` / `deck.ts`

## Not done yet (ideas)

- Zoom / crop on part of a scene (e.g. one fish close up)
- Typing effect in the code (letters appear one by one)
- Scene stats filled in by the scene itself (fish count, letter count)
- Show the scene's own buttons as timed events (e.g. "new pattern" every 4 s)
