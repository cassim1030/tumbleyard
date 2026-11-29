# TUMBLEYARD — Physics Sandbox

[![make.fun · best-physics-sandbox-game-20261129-0300](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/cassim1030/tumbleyard/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/cassim1030/tumbleyard/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)

A complete, original physics sandbox game that plays offline in a desktop
browser from its own static files. No libraries, no network requests, no
build step — just a Verlet point-mass engine written for this game.

## The yard

You get a workshop yard with a gap in the middle, a star high on the left
mesa, and a crate tower on the right cliff. Build with the toolbar, then
test what you built:

- **Wood / Steel / Rope beams** — drag to build. Wood bends and snaps,
  steel holds, rope only pulls. Beams glow yellow, then red, as their strain
  rises, so you can see a failure coming before it happens.
- **Ball / Crate / Wheel / Boulder / Bomb** — click to drop. A heavy boulder
  shatters a crate it hits hard; a bomb blows beams apart; wheels roll.
- **Grab / Erase** — drag parts around, delete what does not work.
- **Test Cart** — a motor cart drives across whatever you built.
- **Quake** — shakes the whole yard to proof-test a structure.
- **Parts budget** — every part costs; clear the yard to refund it all.

## The three goals

1. **Bridge the gap** — build a bridge the cart can drive across (+500).
2. **Reach the star** — build a tower that holds a point above the star (+400).
3. **Smash the crates** — knock down or shatter 4 of the 6 crates (+100 each).

Do all three and you are Yard Master. Score, budget and goal ticks live in
the top bar; Space pauses, C sends the cart, Q quakes, R clears the yard.

## How it works

- `game/src/physics.js` — the Verlet engine: points, sticks, ground and pit
  walls, point and capsule collisions, strain breaking, explosions.
- `game/src/world.js` — the yard: parts, the cart, the three goals, the demo
  bridge and tower, bombs and quakes.
- `game/src/render.js` — all drawing: sky, yard, materials, toolbar, HUD,
  title and result screens.
- `game/src/input.js` — mouse, touch and keyboard, toolbar and buttons.
- `game/src/sound.js` — synthesised sounds (WebAudio, no files).
- `game/src/shots.js` — the four screenshot scenes, staged from a seed.
- `game/src/config.js` — every tuning number in one place.
- `game/src/random.js` — seeded RNG so screenshots are reproducible.
- `game/src/main.js` — the fixed-step loop and screenshot mode.

## Play it

```sh
node serve.ts
# open http://localhost:8080
```

## Hand in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Screenshots are real renders of the game in a browser, staged by
`shots.json`: the title yard, the wooden bridge sagging under the cart with a
boulder dropping on the crates, the cart just across the bridge, and a bomb
going off under the tower.

## License

MIT. See `LICENSE`.
