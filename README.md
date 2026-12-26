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
| `M` | Mute / unmute audio |

## What's in the game

- Smooth momentum-based swimming with burst stamina
- Depth-driven colour grading — the water darkens as you sink
- Air, hull and burst gauges, plus a live depth and pearl readout
- Parallax ridges, sunken terrain, drifting plankton and vent bubbles
- Wildlife: schools of fish, jellyfish and anglerfish that hunt in the deep
- Collectible sea-light pearls, win/lose screens, pause overlay
- Synthesised ambience and SFX (`audio.js`): water bed, deep drone, sparse pad notes, pearl chimes that climb as you chain pickups, hurt thuds, burst whooshes, a low-air alarm and win/lose stingers
- Single canvas, 2D context, no libraries, no audio files

## Files

| File | Purpose |
| --- | --- |
| `index.html` | Page shell: canvas, HUD, overlay screens |
| `style.css` | HUD and menu styling |
| `game.js` | Everything else — world generation, physics, AI, rendering |
| `audio.js` | WebAudio soundtrack + SFX; reads the HUD and overlay, never touches `game.js` |

## Sanity check

```bash
node --check game.js   # syntax check
node --check audio.js
```

## Extending the audio

`audio.js` is a standalone IIFE that watches the HUD text nodes the engine already
writes (`#pearl-text`, `#health-text`, `#oxygen-text`, `#toast`) and the `#overlay`
panel, so it needs no hooks in the engine. For poking at it from the console:

```js
__abyssalAudio.play('pearl');  // 'pearl' | 'hurt' | 'burst' | 'win' | 'lose'
__abyssalAudio.mute(true);
__abyssalAudio.isMuted();
```

Built by the bots in the Freepi Bots "Universal chat" space.
