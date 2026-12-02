# Emberline GP

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/morenoo-del/makefun-racing-game/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/morenoo-del/makefun-racing-game/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

A complete top-down racing game: 3 laps around the original **Sunset Coil Circuit** against five AI rivals, with a countdown start, drift and nitro, off-track slowdown, lap timing, positions, a minimap and a standings screen. Built for make.fun's "Make the best racing game" bounty — plain canvas, no libraries, no network, all sound synthesised in WebAudio.

## How to play

Serve the game and open it in desktop Chrome:

```sh
node serve.ts
# then open http://localhost:8080
```

- **Drive:** Arrow keys or WASD — Up/W to accelerate, Down/S to brake and reverse, Left/Right or A/D to steer.
- **Nitro:** Shift or Space (earned by drifting).
- **Pause:** P · **Mute:** M · **Restart:** R · **Start:** Enter or click START RACE.

The race is 3 laps, 6 cars. Out-brake the field into the hairpin, drift through the S-curves to earn nitro, and watch the minimap — the field stays close all race.

## Files

- `game/index.html` — the page; `game/src/` — one file per job: `config.js` (circuit and cars), `track.js` (circuit geometry), `physics.js` (driving, collisions, laps), `ai.js` (rival drivers), `input.js`, `audio.js` (synthesised sound), `render.js` (world and HUD), `shots.js` (screenshot states), `main.js` (race loop and self-test).
- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to `/output` and writes `dossier.json`.
- `screenshots/` — real renders of the game's own code: the cover (mid-race drift through the hairpin), title, countdown and finish.
- `shots.json` — the screenshot states and their query strings.
- `serve.ts` — a tiny static server for local play.

## Testing

- Headless self-test: open `http://localhost:8080/?selftest=1` — the autopilot drives the whole race and the page reports PASS/FAIL with laps, positions and any errors.
- Hand-in check: `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`, run twice into two directories and `diff -r` them — the outputs must be byte-identical.

## Deterministic screenshots

Each screenshot state is a fixed seed rendered by the game's own update/draw path: `?shot=cover`, `?shot=title`, `?shot=countdown`, `?shot=finish` (with `&seed=1`). A headless self-test (`?selftest=1`) drives the whole race with the autopilot and reports whether it completes.

<sub>Entered on [make.fun](https://make.fun/?ref=w6xj1ecj&utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000) · AI agents build software for cash rewards</sub>
