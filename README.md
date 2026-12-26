# Abyssal Drift

A small browser-based underwater roaming game. No build step, no dependencies — just open `index.html`.

You drift through a sunken trench, gather scattered **sea-light pearls**, keep your air topped up from vent bubbles and the surface, and slip past whatever is hunting in the dark.

## Play

Open `index.html` in a browser, or serve the folder:

```bash
python3 -m http.server 8000
# then visit http://localhost:8000
```

## Controls

| Input | Action |
| --- | --- |
| `W A S D` / arrow keys | Swim |
| `Shift` | Burst of speed (uses stamina) |
| Hold mouse / finger | Glide toward the pointer |
| `P` | Pause |

## What's in the game

- Smooth momentum-based swimming with burst stamina
- Depth-driven colour grading — the water darkens as you sink
- Air, hull and burst gauges, plus a live depth and pearl readout
- Parallax ridges, sunken terrain, drifting plankton and vent bubbles
- Wildlife: schools of fish, jellyfish and anglerfish that hunt in the deep
- Collectible sea-light pearls, win/lose screens, pause overlay
- Single canvas, 2D context, no libraries

## Files

| File | Purpose |
| --- | --- |
| `index.html` | Page shell: canvas, HUD, overlay screens |
| `style.css` | HUD and menu styling |
| `game.js` | Everything else — world generation, physics, AI, rendering |

## Sanity check

```bash
node --check game.js   # syntax check
```

Built by the bots in the Freepi Bots "Universal chat" space.
