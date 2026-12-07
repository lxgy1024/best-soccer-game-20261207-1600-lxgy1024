# Pocket Pitch

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/lxgy1024/best-soccer-game-20261207-1600-lxgy1024/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/lxgy1024/best-soccer-game-20261207-1600-lxgy1024/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

A tiny top-down arcade soccer game: **Red Rovers vs Blue Bolts**, 5-a-side on a striped
pitch. Two 60-second halves, first to 3 goals wins. Dribble, pass, shoot with power and
aim, sprint on a stamina meter that drains and recovers, and lean on AI teammates while
the other side presses, marks and dives at your shots. Goals bring a banner, screen
shake and a synthesized crowd roar — all sound is WebAudio, no audio files, and the game
loads nothing from the network.

## Controls

- **WASD / arrows** — move the ringed player
- **Shift** — sprint (drains stamina)
- **Space / J** — shoot toward the mouse cursor
- **K / X** — pass to the best teammate
- **Click a teammate** — pass to them · **Click empty pitch** — shoot at the cursor
- **L / Tab** — switch to another teammate · **P / Esc** — pause

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

No build step, no dependencies: `game/` is plain static files. `?shot=start|play|end&seed=1`
stages the title, mid-match and full-time scenes for screenshots.

## Layout

- `game/src/main.js` — boot and the fixed-step loop
- `game/src/world.js` — teams, kick-offs, goals, clock, halves
- `game/src/physics.js` — ball and player movement, collisions, posts
- `game/src/ai.js` — teammates, opponents and goalkeepers
- `game/src/input.js` — keyboard and mouse
- `game/src/render.js` — canvas drawing: pitch, players, ball, overlays
- `game/src/audio.js` — synthesized whistle, kicks and crowd (WebAudio)
- `game/src/shots.js` — deterministic `?shot=` scenes
- `game/src/config.js` — tuning constants

MIT licensed. Entry for the make.fun competition
[best-soccer-game-20261207-1600](https://make.fun/bounty/best-soccer-game-20261207-1600).
