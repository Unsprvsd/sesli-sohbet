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

## Reel scenes (`reelScenes.ts`)

At the top of the scene list. Same drawing code as the aquarium, normal letter size, on black.
- **fish**: clownfish / angelfish / rainbowfish — **fish count** slider (default 3), each fish
  its own pattern (new Fish2 = new seed). The fish swim inside the part of the page the camera
  shows (`reelView`, set by the reel page), so they all stay in the reel.
- **plant + fish**: green / red / navy plant, sea anemone (tank plants layer in a worker, one
  item) + fish of all 3 kinds, with the SAME interactions as the aquarium: plants bend away
  from the fish (fish positions -> plants worker), fish behind the plant are hidden (depth
  map), plant geometry via `tankGeo(..., [item])` (no stones = nothing hard).
  **plant sway** slider (× the app's sway, default 3): the worker's own copy of DECOR gets
  sway × k, flutter and anemone wave × √k. The app's plants are unchanged.
- Code starts at the fish `draw(time)` / `function plant(` / `function anemone(`.
Note: fish swim slowly; in a few seconds they may stay near one edge of the view.

**Clean part only** (checkbox under the length buttons): records a longer take (30 / 60 / 90 s)
and keeps the first part of the chosen length where no fish touches an edge of its water box
(a fish stopped at the edge looks like hitting a wall). Status shows where it was cut.

## Reels that show the logic (top of the scene list)

Instead of the scrolling code, these scenes draw their own panel (`viz` on the scene,
`reel.ts` picks the drawer). All numbers are REAL: they come from the running app code.
- **feed + scare · function graph** (`feedScene.ts`, `vizPanels.ts`, `trace.ts`): the real
  aquarium (2 clownfish + 1 angelfish, no rainbowfish: user). A scripted pointer drops food twice
  (fish race, the first mouth eats: puff), then double-clicks a wave (fish flee). Camera follows
  the food / wave; fish start apart. Real calls (addPellet, puff, onAte, waves.add, scare) are
  written to the trace; the panel is a call graph with pulses + the running function's lines.
- **feed + scare · angel, tang, clown · 15 s** (`feedScene.ts`, plan `TRIO`): the fish start far
  apart, one food drop; after it is eaten they swim side by side, the double-click comes when they
  meet, then they swim out of the picture and later back in. No walls (fish leave the picture,
  the camera only pans a little), tank fades in from black. `out/trio-feed-scare.mp4`.
- **procedural generation** (`seedScene.ts`, `seedPanel.ts`): tank seeds, 4 s each (5 = 20 s),
  camera flies left -> right per tank. Buttons: new random tank / keep it / remove last / clear
  list / play kept (kept list in localStorage `reel-maker:seeds`; recording plays the kept ones).
  Between tanks: fade to black, seed changes while black, stays black until both tank workers
  show the new seed (`ready(seed)` in tankReel.ts), then fade in. Panel = black-and-white blurred
  noise map: the seed's real random numbers (`rng` from decorSeed.ts) + every placed object.
- **angelfish through plants · function graph** (`collisionScene.ts`, `collisionPanels.ts`): one
  angelfish weaves LOW (14-32 % of the water) through 4 green plants and turns inside the row;
  water + floor shown. The plants worker reports every stem / leaf push + spring
  (`decorProbe` in decor.ts, off in the app -> `tankProbe`); panel = call graph page -> worker
  -> fishPush -> spring with live d / goal / p.
- **ant farm · one room -> full nest (15 s time-lapse)** (`antGrowScene.ts`): a small room right under
  the ground, ants already digging. The ANTS dig everything (user: the nest must never open by
  itself): `reel.digPlan()` gives them the full nest as a plan, they bite it from all ends and carry
  the soil out; only the colony's clock speeds up, a bit more all the time (to 900x). Camera pulls out
  as the dug box grows. Brighter + more contrast than the app (user: dark on a phone). `out/ant-dig.mp4`.
- **ant farm v1 · overview, zoom in, travel to the queen** (`antScene.ts`, `antPanel.ts`, 30 s): the full
  nest (no growth, no food: user), slow zoom + travel through the real tunnels (the ants' own path finder)
  to a bigger queen with 5 eggs beside her. Page size 760 × 811 (fills the scene area). The nest is drawn
  at 5 fixed zoom levels on a letter grid that sits still in the soil; levels fade over each other, so the
  letters never flicker. Brightness as in the app (`bright` on the scene: 1.4 made the soil dots too bright).
  Panel = the code jumps like "go to definition": the cursor walks to a call, the call lights up, the panel
  jumps into that function (same file: code glides up or down, other file: slides in), row of functions below.
  Steps are found by regex in the real files; a changed line gives a clear error -> fix the step.
  Buttons: other nest / standard nest (seed 83: the queen's room is fully in view).
- Scenes can drive the camera themselves (`camX`) and restart their script on record (`onRecord`).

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
