# PagodaX

English · [简体中文](README.zh-CN.md)

**An ancient pagoda. A new trajectory.**

Launch the Giant Wild Goose Pagoda from an ink painting of Chang’an. In 78 seconds, fly through the clouds, look back at Earth and touch down in the Moon’s Sea of Tranquility. Stay as long as you like, then take the 48-second flight back to Chang’an at dusk.

[Experience PagodaX](https://szhjia.github.io/PagodaX/) · [Source and attribution](docs/references/SOURCES.md)

![PagodaX launch console](docs/preview.png)

## The experience

- **Chang’an in ink.** Geese cross the mountains above the riverside court. Zoom in to see the brick pilasters, recessed arches, timber rails, stepped eaves and finial stays.
- **Explore the shot.** Double-click to zoom around the pointer and double-click again to return to automatic framing. Hover over the timeline to preview a phase and time. Use the button beside LAUNCH to pause or resume, or press Space with the main camera focused.
- **Five permanent views.** Director follows the story. Pad 360° orbits the launch site, Earth and Moon turn the two globes, and Follow tracks the vehicle. Open CAM for Pad 360°, Site, Satellite, Lunar surface and Overhead. Seeking preserves your view.
- **Look around.** Drag or use the arrow keys to rotate the launch site and globes, scroll to zoom and double-click to reset. The empty pad stays open while the pagoda is away.
- **Collect two stamps.** Find Chang’an and the Sea of Tranquility on the globes. Select a pin to visit the site. Locate brings a hidden pin back into view. The postcard icon saves your current framing with a caption, mission time and collected stamps. Stamps stay on this device.
- **Satellite photography.** Choose Orbit to jump to 00:48. Frame the Earth and pagoda together, then use the camera icon to save a PNG without captions or instruments.
- **Moon landing.** From 00:59 to 01:05 the camera stays with the pagoda as the curve of the Moon opens into the horizon. The last 110 metres of descent begin at 01:02. The landing legs extend and the feet touch the surface at 01:12. As the dust settles, the windows light up one storey at a time. At 01:18 the flight stops for exploration.
- **Return at dusk.** Press RETURN to lift off from the Moon. Watch reentry, fly through the clouds and touch down at 02:00 as the lanterns come on. After departure, switch between the outbound and return timelines to revisit a scene. REPLAY starts a new flight after 02:06.
- **Original score.** Web Audio synthesizes *Moon over Chang’an* in stereo. The note button toggles the score and all sound effects together. The score follows seeks, pauses and tab visibility.
- **A tactile launch key.** LAUNCH stays pressed with a subtle amber text glow during the sequence and releases when the flight ends. Scrub the timeline or jump between mission phases.
- **Camera control.** Follow the automatic framing, or take over with 1–5× zoom and bounded drag-to-pan. Arrow keys pan the enlarged view.
- **Live instruments.** Switch between the flight profile, propellant, engine status and forecast. From liftoff, panels advance every three mission seconds and finish on the forecast. Pausing also pauses rotation. At orbit insertion the display switches to the lunar route and landing countdown. Altitude is relative to the nearer surface and plotted on a logarithmic scale.
- **Changing skies.** Mist parts at ignition and the mountain ridges sharpen as the pagoda climbs.
- **English and Simplified Chinese.** Switch in the header without restarting the flight. Language and mute preferences stay on your device.
- **A measured loading screen.** The opening screen follows seven image loads, the launchpad model and the first rendered scene. It stays visible for at least 1.5 seconds, then fades into the console over 600 ms once everything is ready. Reduced-motion preferences skip the fade.

The desktop console fits the viewport while preserving the camera’s 1.95:1 aspect ratio. Phones open in landscape. If the browser declines the orientation lock, the page rotates the console until you turn the phone. Drag with one finger to orbit the launchpad or either globe. Tap the timeline to jump to a flight phase.

<details>
<summary>Loading screen</summary>

![PagodaX loading screen](docs/loading.png)

</details>

## Run locally

Use Node.js 24 LTS and npm. No backend, API key, or environment file is required.

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. To preview the production output:

```sh
npm run build
npm run preview
```

## Deployment

The [Pages workflow](.github/workflows/pages.yml) runs unit tests and builds the site before publishing `dist/`. Pushes to `main` deploy automatically; it can also be run manually from GitHub Actions. In a fork, enable **Settings → Pages → Source → GitHub Actions**. Relative asset URLs support project subdirectories without hard-coding a repository name.

The published assets contain the launchpad GLB, ink layers, Earth and Moon maps, a fallback still and the vehicle emblem.

## Verification

```sh
npm test                 # Deterministic flight, camera, weather and orbit calculations
npm run test:e2e         # Browser interactions, layout, rendering, audio and loading
npm run build           # Production bundle
npm run test:deployment -- https://szhjia.github.io/PagodaX/
```

Browser checks use the project’s pinned Playwright package and an installed Google Chrome. They do not require a separate browser download. Set `PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1` when installing dependencies if needed.

`npm run check:assets` is an additional local provenance check. It requires the original photographs in `data/`, which are deliberately excluded from the public repository. The public repository includes all assets needed to run, build and test the website.

## Images and performance

Four WebP layers provide mountain relief, architecture, the riverbank and paper grain. Three more supply the day and night views of Earth and the Moon’s surface. The site also ships the vehicle emblem and an ink still for devices without WebGL. Normal builds use the existing assets.

To rebuild the relief, follow the Blender and cwebp commands in [landscape.py](scripts/landscape.py). Run the commands below from the project root with the development server running for the still export.

```sh
node scripts/paint-scroll.js
node scripts/export-scroll.js http://127.0.0.1:5173/
blender -b --factory-startup --python-exit-code 1 -P scripts/launchpad.py
blender -b --factory-startup --python-exit-code 1 -P scripts/export-tower.py
```

The first Blender command regenerates the linked scenery in `public/assets/launchpad.glb` and its editable Blender scene. The second writes a standalone architectural study and render to the local, Git-ignored `artwork-source/` directory.

With Vite running on port 5173, run `node scripts/export-journey.js` to save eight clean PNG stills and the stereo WAV score in `artwork-source/flight/`. Pass an output directory as the first argument to choose a different destination.

With FFmpeg installed, add `--film` to render a 126-second MP4 at 1872 × 960 and 24 fps. The film cuts to Follow at 00:15 to keep the pagoda in view without the tracking inset. It uses the score alone. Choose a fresh directory if `PagodaX.mp4` already exists.

## How it works

| Location | Purpose |
| --- | --- |
| `src/flight.js` | One deterministic mission timeline for motion, readings and sound |
| `src/renderer.js`, `src/shaders.js` | Three.js rendering, ink compositing and lighting |
| `src/masonry.js`, `src/tower.js` | Seven tiers, arched openings, eaves and finial |
| `src/camera-control.js`, `src/camera-deck.js`, `src/shots.js` | Camera cuts, zoom and panning |
| `src/sky.js`, `src/moonscape.js` | Planets, stars, lunar terrain, landing gear and dust |
| `src/audio.js`, `src/score.js` | Engine effects, original score and playback synchronization |
| `src/forecast.js` | Ascent, parking orbit and lunar route |
| `src/launchpad.js`, `src/visits.js` | Instanced ink landscape, location stamps and postcards |
| `src/geese.js` | Flock animation driven by mission time |
| `src/i18n.js` | English and Simplified Chinese copy |
| `public/assets/` | Optimized runtime images |
| `tests/` | Unit and browser regression tests |

All views share one tower in one WebGL canvas. Frontal and oblique reference views guided the proportions, with hidden details inferred from visible structures. Reference photographs stay outside the published site.

The film compresses orbit insertion and lunar transfer. The apparent size of the planets, the terrain and the telemetry are artistic interpretations. See the [image credits](docs/references/SOURCES.md) for the NASA maps.

## Creative context and credits

The landscape, flight and visibility readings are fictional. See [SOURCES.md](docs/references/SOURCES.md) for artwork and model references.

The website uses [Three.js](https://threejs.org/) and [Vite](https://vite.dev/). Project-scoped development skills retain their upstream licenses and [provenance](.agents/skills/provenance.json). Third-party licenses apply to their respective materials; this repository does not grant additional rights to the project’s photography or artwork.
