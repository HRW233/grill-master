# GRILL MASTER

A first-person-ish backyard charcoal grill simulator. Grab raw food with the tongs, lay it on
the grate, flip it inside the doneness band, fight flare-ups, season, plate and serve — five
tickets per shift.

**Live:** https://hrw233.github.io/grill-master/

Everything is generated in code: geometry, PBR textures, food shaders, particles and audio.
No image, model or sound files, no CDNs, no backend.

## Run locally

```bash
npm install
npm run dev        # http://localhost:5173/grill-master/
npm run build      # type-check + static build into dist/
npm run preview    # serve the production build
```

The Vite `base` is `/grill-master/` to match the GitHub Pages project path. If you fork the
repo under a different name, update `base` in `vite.config.ts`.

## Controls

| Action | Mouse / touch | Keyboard |
| --- | --- | --- |
| Grab / place food | Click or tap, drag, release | — |
| Flip | Right-click, or **Flip** button | `3` / `F` |
| Season (salt & pepper) | **Season** button | `2` |
| Spray water (kills flare-ups) | **Spray** button | `1` |
| Plate & serve | Drop on the plate stack, or **Serve** | `4` |
| Rake coals (move the hot spot) | **Rake** chip by the temperature gauge | `Q` |
| Look around | Drag the background / middle-drag | — |
| Pause | Pause button | `Esc` |
| Mute | Speaker button | `M` |

Touch: tap an ingredient to pick it up, tap the grate to set it down, then use the action
buttons. Drop a finished item on the plate stack on the right.

## How cooking works

Every piece has two independent faces. Only the face touching the grate browns. Doneness is a
continuous, semi-hidden value shown by a needle on a dial with the ideal band marked — the
sizzle gets louder and the surface darkens as a second cue. Flip too late and the faces are
uneven, which costs points. Past the band the food chars, smokes and is eventually rejected.

The grate centre is the hottest zone; edges are cooler. `Rake coals` shoves the hot spot
somewhere new. Fat drips can flare up over one area — spray water to suppress it, but every
spray also cools the bed.

## Structure

```
src/
  main.ts            bootstrap
  game.ts            orchestration, interaction, rounds
  scene/             world, grill, procedural textures, tongs, post FX
  food/              food data, procedural meshes + cooking shader, items, tray
  systems/           particles, tickets & scoring
  ui/                HUD, overlays, generated ticket icons
  audio/             procedural WebAudio
```

## Deploy

Pushes to `main` run `.github/workflows/deploy.yml`, build `dist/` and publish it with GitHub
Pages (Actions build type). The workflow adds `.nojekyll` and uses the repo's Pages
environment.
