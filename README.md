# Volcano Isle — 3D browser game

> ## [▶ PLAY VOLCANO ISLE NOW](https://noroblemo.github.io/volcano-isle/)
>
> **Public play link — no account, no download, no build step.** Best in desktop Chrome, Edge or Firefox.

A compact, offline, open-world browser game built with vendored Three.js. Third-person on-foot exploration with an original fedora-wearing adventurer modelled in Blender.

## Run locally

- Double-click **`PLAY_ISLAND.bat`** — starts a tiny local server and opens the game in your default browser.
- Or open **`index.html`** directly in Chrome/Edge/Firefox.

The first load builds the island, jungle, landmarks and weather system in a few seconds.

## Look and settings

The interface follows the same restrained browser-game style as Pacenote Rally: dark forest-green canvas, paper-coloured HUD, condensed Oswald/Barlow type, orange-to-yellow tape accents, and a settings screen with **Camera / Control / Graphics / Optimization / Audio / World** tabs.

| Preset | Suggested hardware | Render scale | What changes |
| --- | --- | --- | --- |
| Low | Integrated GPUs / 4–8 GB | 60% | No shadows, reduced vegetation, particles and lights |
| Medium | Mainstream laptops / 8–16 GB | 85% | 1024px soft shadows, balanced detail — default |
| High | Dedicated GPUs / 16 GB+ | 100% | 1536px shadows, denser jungle |
| Epic / Cinematic | Enthusiast GPUs | 100%+ | 2048px shadows, maximum detail |

Press **1–5** in game for quick quality presets. **Auto quality** reacts to real frame time: it lowers render scale first, then vegetation, particles, shadows and rain, with a cooldown to prevent flicker.

## Controls

| Key | Action |
| --- | --- |
| `WASD` | Move / drive / steer / bank |
| `Shift` | Sprint / boost |
| `Space` | Jump / brake |
| `LMB` | Hold to fire; drag to look if pointer lock is unavailable (drag does not fire) |
| `RMB` | Hold to aim; drag to look without firing when pointer lock is unavailable |
| `R` | Reload |
| `B` | Buggy (called to your position) |
| `G` | Glider (after camps are cleared) |
| `F` | Floatplane (after a 500 m glide) |
| `Arrow Up / Down` | Plane pitch (up climbs, down dives) |
| `E` | Exit vehicle |
| `Esc` | Pause / settings menu |

## The run

1. Clear the three red smuggler camps. Shoot the yellow-striped red barrels for chain explosions.
2. Press **G** to launch the glider. Fly **500 m** of actual airborne distance to unlock the final sequence.
3. Press **F** to launch the floatplane — it starts already flying. Fly **2 km** with the plane airborne to complete the expedition, then keep exploring.

## World

- ~8 km volcanic island with crater lake, black-sand coves, ridges and beaches
- 17-island archipelago backdrop
- Baked low-poly jungle with instanced palms, fronds, bushes, rocks and grass
- Procedural detail textures on terrain, rock, wood, canvas, metal and foliage
- Fresnel water with sun glint, shore band and foam; ACES tone mapping and soft shadows
- Pirate ship, dock, ruin arch, shipwreck and watchtower landmarks (merged by material)
- Smugglers, wild boars, explosive fuel barrels and pickups
- Day/night cycle, clear/rain/storm weather with slanted rain, ground splashes, darkening clouds and thunder, plus birds, smoke and volcanic bombs
- Procedural ambient soundtrack with footsteps, weapon/vehicle layers and dynamic wind/rain audio — no external sound files
- Minimap, objective beacons, HUD, notifications, pause menu and persistent settings
- Third-person over-the-shoulder camera with eased foot/vehicle switching, precision aim, height-field terrain collision and an above-ground clamp
- Human-scale fedora-wearing, satchel-and-whip adventurer generated in Blender, with boot-footprint ground clearance and five saved outfit palettes
- Instanced particles, hidden collision meshes, cached HUD writes and distance-aware camp lights for stable frame rates

Everything is procedural and local: `vendor/three.min.js`, the two font families and the Blender-built character are included, so the game works offline.

## Files

- `index.html` — UI and canvas
- `styles.css` — Pacenote-Rally-inspired interface
- `game.js` — world, gameplay, vehicles, weather and UI
- `assets/adventurer.blend` — editable Blender source for the adventurer
- `assets/adventurer.js` / `.json` — exported character used by the game
- `tools/make_adventurer.py` — headless Blender script that rebuilds the model
- `serve.ps1` — optional tiny local server
- `vendor/` — Three.js and fonts
