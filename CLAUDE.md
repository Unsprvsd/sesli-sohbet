# Voice Chat App (Discord-like) — Project Plan

## Goal

A small, private voice chat app for a group of friends.
Discord is blocked in our country, so we build our own simple version.
**No server of our own, zero cost** (Option A).

Must have (version 1):
- Rooms (voice channels). Users can see the room list and join one.
- Voice talk in real time inside a room.
- Mute / unmute the microphone.
- See who is in each room, who is muted, and who is speaking right now.
- Simple username (no accounts).
- One shared invite password so strangers cannot get in.

Later (not v1):
- Deafen, per-user volume, text chat, push-to-talk.
- A free TURN service if some friends cannot connect (see "Known risk").
- Fallback plan B: one friend's PC runs a server + Tailscale / Radmin VPN.

## How it works (no own server)

- **Static website** — the app is only HTML/JS files. Hosted free on
  **GitHub Pages** (or Netlify). This gives HTTPS, which browsers need for the mic.
- **WebRTC** — built into browsers. Sends voice directly between users.
- **Trystero** — a library that does WebRTC "signaling" (users finding each
  other) through free public networks (Nostr relays / BitTorrent trackers).
  So we do not run any server.
- **STUN** — Google's free public STUN servers help connect through home routers.
- **Mesh** — everyone in a room connects to everyone else. Good for ~6–8 people
  per room.

### Trystero rooms we use

- **Lobby room** (`lobby`) — everyone joins it after login. Each user
  broadcasts their presence: `{ username, voiceRoom, muted, speaking }`.
  This is how the room list shows who is where, without a server.
- **Voice rooms** (`voice-genel`, `voice-oyun`, `voice-muzik`) — a user joins
  one at a time and sends their mic stream with `room.addStream()`.
- The invite password is passed as Trystero's `password` option. It encrypts
  the connection handshake, so people without the password cannot join.
- `appId` is a fixed unique string for our app.

## Tech stack

| Part      | Choice                                       |
|-----------|----------------------------------------------|
| Language  | TypeScript                                   |
| Frontend  | React + Vite                                 |
| Signaling | Trystero (Nostr strategy, torrent as backup) |
| Voice     | Browser WebRTC via Trystero, mesh            |
| NAT help  | Google public STUN                           |
| Hosting   | GitHub Pages (free, HTTPS)                   |

## Folder structure

```
Discord/
  CLAUDE.md
  index.html
  package.json
  vite.config.ts
  src/
    main.tsx
    App.tsx
    lobby.ts         lobby room: presence of all users
    voice.ts         voice room: mic, peers, mute, speaking detection
    components/      Login, RoomList, RoomView, UserTile, Controls
```

## Build phases

1. **Setup** — install Node.js (only for building on this PC), create Vite +
   React project, add Trystero, see the "hello" page.
2. **Login + lobby** — username + password screen, join lobby, show online users.
3. **Voice on localhost** — join a voice room, share mic, hear others.
   Test with two browser tabs / two devices.
4. **Mute/unmute + speaking indicator** — mute = `track.enabled = false`,
   speaking detection with Web Audio API (AnalyserNode volume).
5. **Room list with members** — from lobby presence data.
6. **Publish** — push to GitHub, turn on GitHub Pages, test with friends on
   different connections (home Wi-Fi AND mobile data).
7. **Polish** — reconnect handling, echo cancellation / noise suppression,
   nicer UI.

## Progress

- Phase 1 done. Phase 2 done (tested by user: two tabs see each other).
- Phases 3–5 done (voice, mute, deafen, speaking ring, room members);
  user tested on localhost with two tabs.
- Phase 6: published. Repo https://github.com/Unsprvsd/sesli-sohbet (public),
  live at https://unsprvsd.github.io/sesli-sohbet/ . Every push to `main`
  rebuilds and redeploys via `.github/workflows/deploy.yml`.
  Tested with friends over the internet (2026-11-22): works, no TURN needed so far.
- Phase 7 + text channels tested by user and LIVE (2026-11-22): per-person volume (by name,
  0–100%, via stream metadata `{uid}` = lobby userId), text chat (lobby
  action `chat`, history sent to newcomers, lost when everyone leaves),
  push-to-talk (key + hold button; only works while tab is focused),
  auto-reconnect (online event → rejoin lobby; voice watchdog rejoins with
  15s/30s/60s backoff), mic choice (⚙️ settings, localStorage).
- Text channels (#genel, #oyun, #linkler; ids `txt-*` in config.ts) replace
  the old per-voice-room chat. Layout: sidebar | voice bar + chat | online
  list. Unread badges count messages newer than login / last view.
  Volume = popup under the name in the voice bar. Same-PC two-tab warning
  (BroadcastChannel) to explain feedback ringing.
- Screen sharing live; end-to-end tested by Claude 2026-11-24 with fake mic/screen
  (canvas) in two tabs — share, watch, stop, rewatch, sharer stops/leaves all OK.
  Not yet tested with a real window picker, tab audio, or friends: 🖥️ button in a voice
  room, getDisplayMedia (tab audio yes, system audio excluded to avoid
  echo). Opt-in watching: viewer sends `screen-watch` {uid, watch} in the
  voice room; sharer addStream(screen, {target, metadata:{uid, kind:'screen'}})
  only to watchers. Presence field `sharing`. Phones can watch, not share.
- Servers LIVE (2026-11-24, tested by Claude on localhost):
  login = "Sunucuya katıl" / "Sunucu kur" with server name + password.
  No fixed rooms any more; new server = 1 voice room + 1 text channel.
  Creator = admin: ECDSA private key in their localStorage; channel list
  ("config") is signed, cached by every member, sent to newcomers via
  lobby action `config`. Admin adds/renames/deletes rooms; 👑 via signed
  `adminSig` in presence. Room ids: `s-<key>-lobby`, `voice-<key>-<id>`
  (`key` = short hash of lower-cased name). Code: `src/server.ts`.
- UI language is English (2026-11-24); default rooms "General" / "#general".
- Design "Clean lines" (2026-11-24, see vault/Design.md): white on black, JetBrains
  Mono, no emoji, `<name>` bold in chat, `$`/`#` (admin) prompt, crown, volume bars.
  Text chat = drawer at the bottom of the middle column (25vh), opened by clicking a
  text channel, ▲/▼ toggles it. LIVE.
- Screen share quality presets (480p30 / 720p30 default / 1080p15 / 1080p30 / 1080p60),
  changeable while sharing via applyConstraints. LIVE (2026-11-24).
- Seagull letters picked by SHAPE (2026-11-26, local): shared `src/ascii/shapeAscii.ts`
  (6-part shape vectors, Alex Harri method), `GullPainter` in `src/seagull/engine.ts`,
  settings `render.letters` / `render.shape`; lab has Letters / Set / Contrast + compare.
  See vault/Decisions/020.
- ASCII STUDIO (2026-11-26, local, dev only): http://localhost:5173/ascii-studio.html
  WORKFLOW: user describes an animation in chat → Claude codes it as a scene →
  user tunes knobs / compares A-B / presses "Final" → values saved to
  `src/ascii/final.json` (wins over defaults in code) → app uses them.
  User does NOT want drawing tools (paint editor was rejected and deleted).
  New scene = `src/ascii/scenes/<name>.ts` (settings object + `applyFinal` + start fn)
  + entry with knobs in `src/studio/scenes.ts` + `"<id>": {}` in final.json.
  Save endpoint: dev-only plugin in `vite.config.ts`. See vault/Decisions/022.
  RULE: knob changes are only a preview. A value counts as the user's choice ONLY
  after they press Final AND confirm the "are you sure?" popup (it lists old → new).
  Claude never presses Final / writes final.json for the user, and never treats
  unsaved studio values as decided.
- ASCII spider (2026-11-26, LIVE; studio + shape letters LIVE too): climbs the layout lines (.sidebar right edge,
  .people left edge, .sidebar-foot top) now and then, same for everyone (lobby action
  `gull`, types sp-spawn / sp-hit / sp-caught), click = +1 on the gull score.
  `src/ascii/scenes/spider.ts`, `src/components/AsciiSpider.tsx`. vault/Decisions/023.
- ASCII butterfly (2026-11-27, LIVE; size 0.055, #585858, 2.56 beats/s, line to line, 2–4 landings of 5–12 s, flySpeed 0.16, final.json still {}): flutters in now and then, lands on the layout lines
  (side-r / people-l / foot-t), rests opening/closing its wings, leaves; catchable (lobby
  action `gull`, types bf-spawn / bf-hit / bf-caught). `src/ascii/scenes/butterfly.ts`,
  `src/components/AsciiButterfly.tsx`. vault/Decisions/024.
- Points shop (2026-11-27, LIVE): points can be spent. "shut" (volume popup in a voice room,
  10 points) = target's mic forced off 1 min (stacks; localStorage `sesli-sohbet:shut:<srv>`),
  notice with countdown bottom-right for everyone. Lobby action `gull`, type `shut` {id, uid}.
  vault/Decisions/025.
- Shop (2026-11-27, LIVE): "$ spend" button at the bottom of the online list → panel.
  Seagull flock (2 points): 6–10 `free` (not catchable) gulls fly over everyone's screen
  (lobby `gull` type `flock` {id, seed}, `SeagullFlock.addFlock`). `src/components/Shop.tsx`.
  vault/Decisions/026.
- Animals (gulls, spider, butterfly) fly IN FRONT of everything (canvas z-index 40, clicks
  pass through); a click on an animal catches only it (one animal per click), the button under
  it needs a new click. Catch rings radius 0.1 (was 0.2). LIVE 2026-11-27. vault/Decisions/027.
- 3D WebGL ASCII fish tank + "Environments" section (2026-11-28) was REJECTED by the user and
  removed. Start basic: ONE ASCII fish in the studio (`src/ascii/scenes/fish.ts`, scene "fish").
- Fish from REAL videos (2026-11-28, local, studio only): `tools/fish_sprite.py <video> <name>`
  (needs python + opencv; run WITHOUT -I) cuts the fish out of a Pexels clip → loop sprite
  `src/ascii/fish/<name>.webp/.json`; fish.ts plays it as detail letters + `░▒▓█` blocks
  ("screen" blend, idea from the timhosqo/Grainrad reel). Grey for now. Order: rainbowfish
  (done) → angelfish (Pexels 3824572) → clownfish (Pexels 5548246). vault/Decisions/029.
- Fish v1 FROZEN (2026-11-28): git tag `fish-v1`, studio "fish v1", don't change fish.ts.
  Notes: vault/Fish v1 (how we made it).md. Fish v2 = stylized (less realistic) fish,
  designed in 3D from the video, angle × swim-frame sheets rendered in advance:
  `tools/fish3d.py rainbow` → `src/ascii/fish/rainbow3d.webp/.json`, `src/ascii/scenes/fish2.ts`,
  studio "fish v2" (final.json "fish2"). vault/Decisions/030. Video skin (`--skin video`) chosen.
  Angelfish done in v1 (angel.webp) + v2 (angel3dv.webp, `--fins core`). Recipe for a new fish:
  vault/Fish v2 (how we made it).md. Clownfish: v2 only (clown3dv.webp, `--color orange
  --rotate -12` in fish_sprite.py for the busy background + nose-up tilt), local 2026-11-28.
- Environments (2026-11-28, LIVE): sidebar section "Environments" → "aquarium": the middle
  shows the 3 fish v2 (watch only), you stay in voice; presence `env`, localStorage
  `sesli-sohbet:env:<srv>`. `src/ascii/scenes/aquarium.ts`, `src/components/Environment.tsx`.
  Fish v2 moving parts (side fins, vacuum mouth, clown eye): fish3d.py --pec/--mouth/--eye.
  vault/Decisions/031.
- Aquarium = shared pet tank (2026-11-28, LIVE; plan: vault/Aquarium plan.md, all 8 steps done):
  tank data ONLY in the admin's browser (`sesli-sohbet:aqua:<srv>`), signed + sent via lobby action
  `aqua` (later a database from the user → swap `adminLocalStore` in `src/aquarium/tank.ts`).
  Buy fish in "$ spend" (buyer picks kind + name, price 15 × (fish + 1), max 12), fish list with hunger
  bars in the right panel (empty after 1 h → slow + sad, never dies), growth = age / 3 days + meals / 15
  (meal count never shown), feed · 1 = food in hand (my fish follow the pointer), admin picks the
  hungriest fish as eater. Point animals + glow lines pass behind the tank; catch waves stay whole.
  Fish swim diagonally (pitch: 25° wander, 60° chase). Not yet tested with a 2nd real person.
- Aquarium tank view (2026-11-28, local, not pushed): `src/ascii/scenes/tankview.ts` on a 2nd canvas
  BEHIND the fish (`.env-stage` / `.env-back` in Environment.tsx), studio "aquarium tank" (has a fish;
  final.json "tankview" {}). Layered surface + glints + under layers, light beams, pebble floor = ONE round
  letter per pebble in tight rows (own letter size `pebbleFont`), bright front row fading below. Big stones
  off (rocks = 0, user adds later); plants / wood not yet. Bubbles pop at `tankSurfaceY`. vault/Decisions/034.
- Aquarium decor (2026-11-29, local, not checked by the user yet): stones, green / red plants
  (sway), moss = separate objects in `DECOR_ITEMS` (`src/ascii/scenes/decor.ts`), drawn by the
  tank view; studio "aquarium decor" (final.json "decor"). Old `rocks` knob removed. No driftwood
  yet. vault/Decisions/035. Leaves = big pointed shapes (edge o/e, inside ~=-, centre line),
  flutter, soft glow (`plantGlow`, canvas shadowBlur). Light sparkle on the leaves was
  REJECTED (sideways-moving light bands, 2026-11-29) and removed. Plants move SMOOTHLY: drawn at
  exact spots (`putAt`) at `plantFps` 60 over a background canvas redrawn at `fps` 30; glow = small
  copy stretched up; sway = slow current + wave up the stem, each stem a bit out of step.
  USER LOVES THIS PLANT LOOK + its light (2026-11-29): keep it, change only when asked.
  Stems spread evenly around the plant's centre (random places had pushed plants to the right).
  Stones bigger + solid inside, with darker, clumped moss patches on top (`stoneMoss`,
  `stoneMossDark`). Driftwood = kind `wood` (thick forked log, bark letters along it, moss on top;
  letters worked out once and cached). Moss carpet brighter. Moss on stones / wood has twinkling
  lights (`mossTwinkle`, `mossGlow`), not a full line. USER LIKES THE WHOLE DECOR LOOK: saved as git
  tag `decor-v1` (2026-11-29, local, not pushed; final.json "decor" still {}).
- Fish v2 shine look (2026-11-28, local): bright letters drawn white with glow + twinkle + sparkles,
  extra contrast; ON for the clownfish only (`shineOn` in FISH2). Colouring the grey sheets by brightness
  was rejected (looks like a filter; big letters lose the fish's weight). Next: real colour from the video
  (colour sheet), only after the user OKs a test picture.
- Fish v3 (2026-11-29, studio only, git tag `fish-v3b`): the v2 clownfish (video sheet = shape,
  letters, motion) coloured in the "living letters" style via parts sheets from
  `tools/fish3d.py --parts` (`clown3dp.webp`: white / dark / light; `clown3dq.webp`: side fin with
  distance from its root, eye ring, pupil). Side fin darker orange, black frame on the outer edge,
  fades at the root; eye = light patch + black `@`. Not in the app aquarium yet (still v2).
  vault/Decisions/036. Angelfish v3 too (studio "fish v3 (angelfish…)", `FISH3_ANGEL`, final.json
  "fish3angel", eye 0.26,0.11, parts 0.78,0.9,0.22,0.32, 35 % smaller: sizeMul 0.65).
  Parts sheets were SHRUNK after fish3d.py (5.4 → 1.3 MB): values in fewer steps (3dp 16/16/32,
  3dq 32/8/8, alpha 32) + 3dp at half size (json w/h halved). After rebuilding a sheet run
  `python tools/shrink_parts.py <kind>` ONCE. Rainbowfish v3 too (studio "fish v3 (rainbowfish…)",
  `FISH3_RAINBOW`, final.json "fish3rainbow", eye 0.37,0.0,0.022, parts 0.82,0.92,0.2,0.3): blue
  head → orange tail via the new `tailBlend` colour (off for clown / angel). All 3 fish have v3 now.
  APP AQUARIUM uses fish v3 (2026-11-29, local, not pushed): `aquarium.ts` → `Fish3Layer`, colours
  per kind via `FISH3_BY_VIDEO`, angelfish size × 0.65 on top of growing, sad fish darker.
  Tested on a private test server (v3test-…): all three colours show; new (baby) fish are tiny.
- PUSHED + LIVE 2026-11-29 (df70b08): tank view, aquarium decor (+ navy plants, per-colour plant
  folders), fish v3 for all three fish in the app aquarium, animals at letter size 5, studio folders.
  Entries above that still say "local" are LIVE now.
- Games + UFO card game (2026-11-29, LIVE 0f1c733): Games section empty, anyone + → UFO table
  (presence game/gameKind/gameName). UFO cards = `src/ascii/scenes/cards.ts` (studio "UFO cards",
  final.json "cards"; NOT the UNO name/tilted oval). Game screen is still a DESIGN PREVIEW
  (`src/components/GameRoom.tsx`, demo players): seats `src/games/seats.ts`, flights
  `src/games/fly.ts`. Next: real game logic + stake rules. vault/Decisions/037, 038.
- Aquarium tank runs in a Web Worker (2026-11-29, LIVE): `src/aquarium/tankInWorker.ts` +
  `tankWorker.ts`; studio uses the page version. 19 → 60 FPS. vault/Decisions/039.
- UFO is a REAL game (2026-11-29, LIVE b90db5d; replaces the design preview above): rules
  `src/games/ufo.ts`, network `src/games/useUfo.ts` (table opener hosts, lobby action `ufo`,
  presence gamePid / gameHost; stake set by the opener, taken at start, winner claims).
  Tested with 2 tabs only, not yet with friends. App name is now "Unsprvsd-Chat".
  Animals / glow lines pass normally over the game screen. vault/Decisions/040.
  Localhost vs live looking different = browser zoom per site (Ctrl+0).
- Feeding (2026-11-30, LIVE e6f74c1): the first fish that reaches the food gets full (dropper's
  screen decides, `ate` / `eaten` aqua messages, 30 s fallback = hungriest). vault/Decisions/041.
- Pushed + LIVE (2026-11-30, 39333f1): bet box switch says "bet" in for-fun mode; aquarium chat opens
  on top of the tank; UFO no final card penalty when the turn comes straight back (2 players).
- One tab per name (2026-12-01, LIVE 1aae19a): the same username can be logged in in only
  one tab of a browser (Web Locks, `src/oneTab.ts`). Two-tab tests need two different names.
- Playing card deck (2026-12-02, local, studio only, user pressed Final): 52 cards + 2 jokers + back,
  `src/ascii/scenes/deck.ts`, studio "playing cards (52 + jokers)" (final.json "deck"). Same neon look as the
  UFO cards (reads `CARDS.neon`): thin EMPTY outline suit signs, letter field behind, J/Q/K + joker letter-art
  portraits, neon lattice back, line glow on signs / corner numbers / portraits. Not in a game yet.
  vault/Decisions/043.
- Blackjack (2026-12-02, local, not pushed, tested with 2 panes on localhost): game kind `blackjack` at the game
  tables, you vs the house (the table opener's browser is the dealer). Basic rules: hit / stand only, win 1:1,
  blackjack 3:2, dealer stands on 17; everyone picks their own bet (chips); players in turn. Rules
  `src/games/blackjack.ts`, network `src/games/useBlackjack.ts` (lobby action `bj`), screen
  `src/components/BlackjackRoom.tsx`, cards `DeckCardView.tsx` (the new deck). vault/Decisions/044.
- Deck J / Q / K (2026-12-03, LIVE 6593a16): small busts replaced by ONE big letter, thin outline + letters
  inside (`courtStyle` knob: outline / letters / both). Joker unchanged. vault/Decisions/045.
- Aquarium 3D + collision (2026-12-04, LIVE 82a1e49): fish stay in the tank box at their depth
  (`tankBoxAt`); stones / wood are hard (`tankGeo` obstacles: stone = half ellipsoid, wood = balls
  along `woodLimbs`; fish look ahead, turn aside / go over, pushed out); plants + anemone bend away
  from fish, every stem / leaf / tentacle its own critically damped spring (ease in/out, studio
  "fish vs plants"); organic sway (own speed per stem, gusts, noise); fish v3 light dots (`dots`);
  red / navy plants own brightness + glow knobs. Leaf letters on the leaf's own axes was TRIED and
  rejected (no less popping, thinner leaves).
- Aquarium depth (2026-12-03, LIVE): fish swim BEHIND nearer decor. Tank view
  writes a per-cell depth map of the nearest decor (`src/ascii/scenes/depthmap.ts`, worker message
  `depth`); fish v3 skip letters there, fish v2 (studio) are cut out. Fish zn and decor t = same
  0 front .. 1 back scale. Also new: sea anemone decor kind (`anemone`, violet tubes + bulb tips,
  rising light dots), stone volume / light line / ridge line knobs. Studio knobs always in folders.
- Poker (2026-12-04, LIVE 828daa9): game kind `poker`, Texas Hold'em no limit, 2–6 players,
  blinds 1/2, buy-in 1–500 (buttons 1/5/10/20/50/max) (chips = points, settled per hand: won − put in). Rules
  `src/games/poker.ts`, network `src/games/usePoker.ts` (lobby action `pk`, each view sent ONLY to
  its player via `sendPk(msg, toUserId)`), screen `src/components/PokerRoom.tsx` (oval table, my
  cards + fold / check / call / raise at the bottom). vault/Decisions/046.
  1.2 s pause after each betting round; all-in = board street by street (2.2 s); yellow outline on
  the cards that make my hand, hover lifts my card + its board cards; my panel left on wide screens.
- Gifts (2026-12-04, LIVE 828daa9): click someone's name in the online list → send them points
  (1/5/10/20/50 or typed). Lobby `gull` type `gift`, straight across (paid once per id), everyone
  sees "<giver> sent <receiver> N ~v~" bottom-right. `src/useGifts.ts`, `src/components/GiftBox.tsx`. vault/Decisions/047.
- Aquarium waves + speed (2026-12-06, LIVE): food = bright glowing 'o' drawn CENTRED; fish aim the
  MOUTH (not the body centre) at it, `mouth()` follows the picture (no offset when facing us).
  Double-click in the tank = wave (only on my screen): `src/aquarium/wave.ts`; fish dart away
  (`Fish2.scare`), plants sway (`wavePush` in decor.ts, FishNear with `w` = wave age), all fading.
  Look = faint "sound wave": 3 thin letter rings close together (DECOR.wave*, studio "aquarium decor"
  folders "wave ..."), drawn as ready-made letter pictures, NO blur (blur per letter was too slow).
  Loud mic (RMS > `LOUD_LEVEL` 0.2 in voice.ts, max every 1.5 s) -> lobby `gull` type `loud` {y, p, r}
  -> wave from the LEFT edge, level with the speaker's voice room row (`data-voice-room`), longer
  reach (`loudRange`). 0.2 is a guess: tune after a real-mic test. Tank now in TWO workers (part
  'bg' / 'plants', tankInWorker.ts): plants 23 -> 43 FPS; the studio still runs it on one thread.
- Own pattern per fish (2026-12-06, LIVE 58a40bb): body map sheets `<kind>3du.webp`
  (`fish3d.py ... --no-sheet --uv`, same pose options as 3dv), `src/ascii/scenes/fishPattern.ts`
  (seed → warped own bands + extra marks + shade + colour strength `satVary` 0.2; hue slide `hueVary` 4°, clownfish 0 — user: never towards yellow; clownfish marks white only;
  size +-6 % `sizeVary`, tail length +-12 % `tailLenVary` = tail piece stretched, `TAIL_ROOT` in fish2.ts), `Fish2.seed` = `seedOf(fish id)` in the aquarium.
  Studio fish v3: "new pattern" + pattern folders. vault/Decisions/048.
- Aquarium seeds (2026-12-06, local, studio only): standard look locked = git tag `aquarium-v1`.
  `src/ascii/scenes/decorSeed.ts`: `decorFor(seed)` makes the decor list (seed 0 = DECOR_ITEMS exactly),
  `currentDecor()` = tank view default; studio "aquarium decor" folder "seed + layout" + buttons
  "new seed" / "standard". Seed driftwood = own shape (`wood` field: rise / lying / arch, `woodFromSeed`); standard log unchanged. Colours per seed: `decorColors(tankSeed)` shifts each family (stones tint, green / red / navy plants, moss, wood, anemone) by hue / strength / light, studio folder "seed: colours"; `tankSeedOf(list)` tells the tank view which seed made a list. Own tone per plant inside a seed: `tone` field (= seed % TONES 6), extra plant tone layers after the 17 normal ones (`toneLayer`), knobs toneHue / toneSat / toneLight. Plants + moss never paler than standard - plantPale (user: no washed-out greens). Sprigs: short single plants (`stems` 1–3, alone or 2–3), front to back + at / between stones, knob layoutSprigs. Plant letters in front of stones / wood hide the stone letter behind (black cell, `plantCover` 1; user: plants looked hollow). Water (surface bands, beams) follows the tank seed (`waterSeed`, standard = TANKVIEW.seed 7). ANYONE changes the look for 10 points (`LOOK_PRICE`), NO admin needed (user): `src/aquarium/useLook.ts`, "$ spend" -> "new tank · 10" pays first (flag in localStorage `sesli-sohbet:lookPaid:<srv>`), THEN new (free re-roll, my screen only) + keep appear above the fish list; keep = lobby aqua `look` {seed, by, ts} straight to everyone; every browser keeps the newest (localStorage `sesli-sohbet:look:<srv>`) and resends it when people come (newcomers). Like gifts, a cheater could skip paying. Workers + fish collision follow the seed (`decorForCached`). Tested on localhost with one user, not yet with a 2nd person. Fish patterns were already random per bought fish (048). vault/Decisions/049. Plan: vault/Aquarium seed plan.md.
- MARKETING (2026-12-06, local): Instagram reels = ASCII scene on top, its real code scrolling
  below (style of @dwcminh.ascii / @jin_22ee reels). Folder `marketing/` (guide: README.md),
  dev page http://localhost:5173/marketing/reel.html: any studio scene + code file, record =
  frame by frame on a fake clock (`clock.ts`, import first) → ffmpeg → `marketing/out/<name>.mp4`
  (gitignored). Save endpoint `marketingSave` in vite.config.ts. vault/Decisions/050.
  Scenes run at OUR page size (1536 × 730) + camera zoom / pan / follow (never squeezed);
  tank in 2 workers on the fake clock; video 60 fps; code panel without comments.
  Reel-only scenes (one asset alone: 3 fish, 4 plants) in `marketing/reelScenes.ts`.
  REJECTED (reverted): big assets with tiny letters (3 px), 3 fish per scene, solid letter cells,
  fish workers — user wants the normal letter size; back to d59c8bb.
  Now (normal letters): fish scenes with a fish-count slider (own patterns, kept in the camera
  view); plant scenes = plant + fish with the aquarium interactions (bend away, depth map);
  reel plant sway = app sway × 3 (slider, worker copy only).
  Scene "3 clownfish: one in front, two circling behind" -> marketing/out/clown-circles.mp4 = the
  look the user likes (zoom 3.5, normal size). Fish size slider REVERTED. Pattern variety slider
  (default 0.3 = near-standard patterns) kept -> marketing/out/clown-circles-v2.mp4.
  Also: angelfish circles (angel-clean.mp4) and aquarium walkthrough (aquarium-walk.mp4: whole tank,
  camera left -> right, 3 small clown AT THE ANEMONE (aquarium-walk-anemone.mp4) + angel + small rainbow). Recorder: "clean part only", look sliders.
  FINAL STATE (2026-12-06, all local): walkthrough = 9 fish (4 small clown at the anemone, 2 angel,
  3 small rainbow); look default brightness 1.4; code panel starts INSIDE the drawing code
  (`codeStart` per scene); every MP4 = yuv420p TV range BT.709 tagged (full-range JPEG-style
  output looked pale). Latest videos: aquarium-walk-bright, clown-bright, angel-bright.mp4.
  Captions + hashtags were written in chat (coding style, true to how it's built: fish shapes
  come from video picture sheets, so never claim "no images").
- LOGIC REELS (2026-12-07, local, committed, not pushed): reel scenes that show how it works, panel
  instead of scrolling code: "feed + scare · function graph" (real calls traced -> call graph),
  "procedural generation" (kept tank seeds 4 s each, camera flyover, black until the new tank is
  ready, B/W blurred noise map of the seed), "angelfish through plants · function graph" (plants
  worker probe `decorProbe` in decor.ts, OFF in the app). User picked the function graph style
  both times; no rainbowfish in reels. Guide: marketing/README.md. vault/Decisions/051.
- Friend-test fixes (2026-12-07, PUSHED + LIVE): food now reaches others (`fed` check bug);
  fish swim at the same places for everyone (smallest user id in the aquarium leads, aqua `swim`
  4x/s, others ease in; `lure` + `wave` shared; vault/Decisions/052); UFO: other players' cards fly,
  clear "your turn" line + "playing" tag; UFO winner paid at once (no claim); screen share VP9 first
  (`rtcPolyfill` in voice.ts), default 1080p30, viewer sees real size + fps. Screen share still
  needs a friend test. Animals: leader = smallest id among OPEN tabs (presence `away`), loops catch up
  after a background tab (vault/Bugs/Animals out of step in background tabs).
  Spider + butterfly move on ONE reference screen (spider.ts REF_W/REF_H/REF_LINES) mapped onto each
  layout (`refMapper`), so they match for everyone. PUSHED 2026-12-07.
- Music bot (2026-12-07, local, not pushed): per voice room shared YouTube queue. Search via free
  mirror servers (Invidious / Piped, user's choice "for now"; list in `src/music/search.ts`), official
  YouTube IFrame player, sync in `src/music/useMusic.ts` (lobby action `music`), panel
  `src/components/MusicBox.tsx` ("Music" button). Also local: UFO last card without "final card" = +2,
  tank look "standard" button. vault/Decisions/053.
- Rule: test big changes on localhost BEFORE pushing — friends use the live site.
- Speaking state is self-reported through lobby presence (no peer-id mapping
  between lobby and voice rooms needed).

## ASCII picture style (USE FOR EVERY NEW ASCII VISUAL)

"Living letters" (2026-11-29): rules in `vault/Design.md` → "ASCII picture style". Short:
size-5 light letters, inside/edge letters, every letter its own vivid gradient colour by the
light, colour by part, soft glow, a few flashing letters, smooth motion at exact positions,
solid body, thin dark frames. Examples: git tags `decor-v1` (aquarium decor), `fish-v3b`
(clownfish v3: `src/ascii/scenes/fish3.ts` + parts sheets `clown3dp/3dq.webp` from
`tools/fish3d.py --parts`). The app interface keeps the plain white "Clean lines" design.

## ASCII art research (read before any new ASCII visual)

Research on ASCII rendering (2026-11-26) lives in the vault:
`vault/Research/ASCII/` — start with `README.md` (what to use for what).
- `Techniques.md` — ramps, coverage, shape-vector matching (sharp edges), edge
  letters, braille / blocks, dithering, animation ideas, speed tricks
- `Web libraries.md` — textmode.js, p5.asciify, play.core, three.js AsciiEffect, figlet.js
- `Python and other languages.md` — offline tools (Pillow script, ascii_magic,
  pyfiglet, asciimatics, drawille, chafa, ascii-image-converter)
- `Sites and tools.md` — converters (Grainrad), editors (REXPaint), archives
- `Artists and inspiration.md` — artists, coders, games, ideas for the app
Default: own Canvas 2D code, data in its own files (like `src/seagull/`);
a library only if needed and only after the user approves it.

## Known risk

No TURN server. Some users (often on mobile data or strict networks) may fail
to connect directly. Fix if needed: add a free TURN service (with usage
limits) to Trystero's `rtcConfig`, or switch to plan B (Tailscale).

## Project notes (Obsidian vault)

Private notes live in `vault/` (gitignored — never pushed). Start a session by
reading `vault/Todo.md`. At the end of a session:
- add `vault/Log/YYYY-MM-DD.md` (what was done, what's next)
- add a note in `vault/Decisions/` for each new design choice (numbered, see
  `vault/Templates/Decision template.md`)
- add a note in `vault/Bugs/` for each bug or problem (see Bug template)
- update `vault/Todo.md`, `vault/Features.md` and the links in `vault/Home.md`

## Rules for Claude in this project

- User is on Windows 11 with PowerShell. Use PowerShell syntax, not bash.
- Before every shell command, explain in 1–2 simple sentences what it does.
  After it runs, explain what the result means.
- Use clear, simple English (user is Turkish; a short Turkish summary helps).
  Explain new technical words the first time.
- Work one phase at a time. Make it work and test it before the next one.
- Keep it simple. No database, no backend server.
- Never commit secrets (the invite password) into the public repo.
- This PC's global npm `script-shell` is `bash` (points to a broken WSL).
  The project `.npmrc` sets `script-shell=cmd.exe` — keep that file.
