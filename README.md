# Drift

A full-screen, interactive jellyfish aquarium. Open **index.html** in a modern browser with the project files in the same directory. The site also works on any static web host. It needs no installation, build step, internet connection, or external assets.

## Explore

- Click or tap the water to add a jellyfish. Drag to stir the current.
- Select the scene title or use the arrows to switch between Midnight Bloom, Coral Dusk, Tidal Mist, and Amethyst.
- Open Settings to change swim speed, current, glow, plankton, and the number of jellyfish. Reset scene restores the original population and motion settings.
- Toggle sound to hear filtered water noise and slowly shifting harmonics. Sound starts off and runs independently of the animation.

| Key | Action |
| --- | --- |
| Space | Pause or resume swimming |
| Left or right arrow | Change scene |
| M | Toggle sound |
| F | Toggle fullscreen where available |
| H | Hide or show controls |
| Escape | Close a panel or restore controls |

In hidden mode, move the pointer or tap to reveal the eye button. Reduced-motion preferences start the aquarium paused.

## How it works

**aquarium.js** manages the current, swimming paths, individual pulse cycles, playback, and Web Audio. Nearby jellyfish drift in a circulating current. Smaller jellyfish ascend through the background.

**ocean.js** generates the scene in WebGL 2. A shared bell surface drives the rim and tentacle attachment points. Pleated ribbons form the oral arms, with traveling waves introducing a delay between each pulse and the movement of the free ends. Separate render passes add distance blur, underwater light shafts and bloom.

**fallback.js** renders the same simulation in Canvas 2D when WebGL 2 is unavailable. **style.css** and **jelly.svg** supply the interface and its mark.
