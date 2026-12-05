# GRILL MASTER

A first-person backyard charcoal grill simulator. Grab raw food with the tongs, drop it on the grate, flip it in the ideal window, dodge flare-ups, season, plate it and serve before it burns.

## Play

**https://hrw233.github.io/grill-master/**

No install, no account. Runs on desktop (mouse) and mobile (touch).

## Controls

| Action | Mouse / touch | Keys |
| --- | --- | --- |
| Grab / drag | Press on food, drag, release to drop | - |
| Flip | Hold the food over the grate and press **Flip**, or right-click | `3` |
| Season | **Season** while holding or hovering food | `2` |
| Spray water | **Spray**, then tap a flare-up | `1` |
| Plate / serve | Drop food on the plate stack, or **Serve** while holding | `4` |
| Look around | Drag empty space / middle-drag | - |
| Pause | Pause button | `Esc` |

Pick up food from the prep board on the left, drop it on the grate, and use the plate stack on the right to serve. The doneness dial appears when you hover a piece of food.

## Run locally

```bash
npm install
npm run dev      # http://localhost:5173/grill-master/
npm run build    # type-check + production build into dist/
```

The Vite `base` is set to `/grill-master/` in `vite.config.ts` to match the GitHub Pages project path.

## Deploy

Every push to `main` runs `.github/workflows/deploy.yml`: it installs dependencies, type-checks, builds with Vite and publishes `dist/` to GitHub Pages (with `.nojekyll`).

## Structure

```
src/
  main.ts              bootstrap + render loop
  game.ts              gameplay orchestration, tongs input, rounds
  scene/               procedural textures, backyard, grill, tongs, post chain
  food/                food definitions, procedural meshes + cooking shader
  systems/             particles, order tickets and scoring
  ui/                  HUD, screens, generated icons
  audio/               procedural WebAudio (sizzle, clanks, spray, crickets)
```

All art and audio are generated in code: PBR-ish materials with canvas textures, a custom cooking shader (sear stripes, char, fat glisten, shrink, curl), instanced coals, particle smoke/steam/sparks, and an ACES + bloom + grain post chain.
