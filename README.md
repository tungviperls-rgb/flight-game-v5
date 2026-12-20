# flight-game-v5
[![make.fun](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/c/best-flight-game-20261219-1200?utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/tungviperls-rgb/flight-game-v5/rank.svg)](https://make.fun/c/best-flight-game-20261219-1200?utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/tungviperls-rgb/flight-game-v5/reward.svg)](https://make.fun/c/best-flight-game-20261219-1200?utm_campaign=best-flight-game-20261219-1200)

# Aurora Reef Run

A complete little flight game in the browser: pilot a cream-and-teal bush plane
through eight glowing rings over a sunset bay — past a harbour city with lit
towers, a winding river, patchwork fields, wind turbines, sailboats, a sweeping
lighthouse and a snow-dusted mountain wall — then bring her home and land on
runway 09 before darkness falls. Five minutes on the clock, 1,000 points a
ring, and a bonus for every second you spare.

Everything is drawn from code on a 2D canvas with a hand-rolled perspective
painter: terrain, buildings, boats, clouds and the plane itself. No libraries,
no image or sound files, no network requests — serve `game/` with any static
server and `game/index.html` plays offline in desktop Chrome.

## Views and instruments

- **Chase view** — the plane in frame, banking over recognisable terrain,
  navigation lights lit, propeller blurred, shadow sliding over the ground.
- **Cockpit view** (press `C`) — windshield frame, nose cowling, and a lit
  instrument panel: airspeed with colour arcs, artificial horizon, altimeter
  with drum readout, heading indicator, RPM and fuel gauges, a turning yoke.
- **HUD, always on** — altitude (feet), speed (knots) and heading (compass
  tape + digital readout), score, countdown, ring pips, throttle bar,
  vertical speed, a minimap of Aurora Bay, and a gold arrow to the next gate.

## Controls

| Input | Action |
| --- | --- |
| `W` / `S` or `↑` / `↓` | Pitch nose up / down |
| `A` / `D` or `←` / `→` | Bank left / right (banking turns the plane) |
| Mouse | Steer by offset from screen centre; hold button for power |
| `Shift` / `Ctrl` or `R` / `F` | Throttle up / down |
| `Space` | Air-brake |
| `C` | Chase ⇄ cockpit camera |
| `P` | Pause |
| `M` | Sound on / off |
| `Enter` or click | Take off / fly again |

Fly too slowly and she stalls; clip a tower, the terrain or the bay and the
flight ends. A gentle touch-and-go on the runway is forgiven — but the win
only counts once all eight rings are threaded and you land slow, level and
lined up. Engine sound, ring chimes and fanfares are generated with WebAudio.

## Layout

- `game/index.html` — the page; loads `game/src/main.js`
- `game/src/world.js` — terrain height/colour, city, river, bay, ring course
- `game/src/flight.js` — flight model, scoring, landing and crash rules
- `game/src/render.js` — perspective painter: sky, terrain, scenery, plane
- `game/src/hud.js` — HUD, minimap, target arrow, cockpit instruments
- `game/src/screens.js` — title, victory and crash screens
- `game/src/input.js`, `game/src/audio.js` — keyboard/mouse, generated sound
- `game/src/shots.js` — screenshot staging behind `?shot=chase|cockpit|ring|runway`
- `main.ts` — copies `game/` + `screenshots/` to `/output`, writes the dossier
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged
- `screenshots/` — four 1280×720 renders of the game itself

Run the hand-in locally with `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`.

Bounty: https://make.fun/c/best-flight-game-20261219-1200
