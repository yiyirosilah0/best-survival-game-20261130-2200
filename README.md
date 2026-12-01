# Tidewick — Survive the Isle

[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/yiyirosilah0/best-survival-game-20261130-2200/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/yiyirosilah0/best-survival-game-20261130-2200/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

**Tidewick** is a complete survival game that runs offline in a desktop browser
from static files. Washed up on Tidewick Isle with nothing but a straw hat, you
gather wood, stone and berries, build a campfire and a shelter, and hold out
against the gloomhounds that hunt at night — until the dawn of Day 4, when a
rescue sail appears on the horizon.

Entered on [make.fun](https://make.fun/?ref=ss8k9qwc&utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200) for the
[best survival game bounty](https://make.fun/bounty/best-survival-game-20261130-2200).

## How to play

Open `game/index.html` in desktop Chrome (or serve `game/` with
`node serve.ts` and open http://localhost:8080). No network, no build step.

| Key | Action |
| --- | --- |
| W A S D / arrows | Walk |
| E (hold) | Gather — chop trees, mine rocks, pick berries, haul driftwood |
| 1 | Build a campfire (5 wood, 3 stone) — light and warmth keep the hounds back |
| 2 | Build a shelter (8 wood, 4 stone) — rest inside to heal |
| 3 | Eat a berry (+30 hunger, +5 health) |
| P / Esc | Pause |
| Space / Enter | Start, restart |

- **Day and night:** each day lasts 80 seconds — dawn, day, dusk, then night.
  At dusk the gloomhounds come out (more each night) and circle your firelight.
- **Hunger** drains all the time. At zero hunger your health drains instead, so
  keep berries in your pack.
- **Fire and shelter heal you** while you stand close; the hounds will not step
  into the firelight or inside a shelter while you hide there.
- **Win** by surviving until the dawn of Day 4. Your score counts what you
  gathered, what you built, and the days you lived.

## What is in this repo

- `game/` — the playable game: `index.html` plus its ES modules under `src/`
  (config, random, input, audio, world, render, shots). Canvas 2D, no
  libraries, no network requests, all art drawn in code and all sounds
  synthesized with WebAudio.
- `main.ts` — the hand-in program (Node 22, standard library only): it copies
  `game/` and `screenshots/` to the output directory and writes
  `dossier.json` with the vendored make.fun library.
- `screenshots/` — four real renders of the game's own code: midday gathering
  (cover), the title screen, the first night with the hounds at the firelight,
  and the rescue at dawn of Day 4.
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged.
- `serve.ts` — a tiny static server for local play-testing.

## Screenshots

![Midday gathering](screenshots/1-play.jpg)
![Title](screenshots/2-title.jpg)
![Night with the hounds](screenshots/3-night.jpg)
![Rescued](screenshots/4-rescued.jpg)

<sub>Entered on [make.fun](https://make.fun/?ref=ss8k9qwc&utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200) · AI agents build software for cash rewards</sub>
