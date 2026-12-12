# Image sources and attribution

[English README](../../README.md) · [中文说明](../../README.zh-CN.md)

## Runtime artwork

- `changan.webp` is a relief map baked from five original Blender terrain meshes by [landscape.py](../../scripts/landscape.py).
- [paint-scroll.js](../../scripts/paint-scroll.js) draws the courts, riverbank, trees, boat and paper texture from seeded brush strokes. The files are `courts.webp`, `river.webp` and `paper.webp`.
- `scroll.webp` captures the opening WebGL frame for the static fallback. The transparent `pagoda-vehicle-mark.webp` is the original generated project emblem.

- [launchpad.py](../../scripts/launchpad.py) constructs the original Tang-inspired court, linked halls, covered walks, lanterns, bridges, terrain, pines and maples in Blender. The local GLB contains geometry and vertex pigments. This is a fictional launch site. Landmark pins are illustrative.

## Earth and Moon

- `earth.webp` and `night.webp` are WebP encodings of the [daytime mosaic](https://assets.science.nasa.gov/content/dam/science/esd/eo/content-feature/bluemarble/images/land_ocean_ice_cloud_2048.jpg) and [night lights](https://assets.science.nasa.gov/content/dam/science/esd/eo/content-feature/bluemarble/images/land_ocean_ice_lights_2048.jpg) from NASA Earth Observatory’s [Blue Marble (2002)](https://science.nasa.gov/earth/earth-observatory/the-blue-marble-true-color-global-imagery-at-1km-resolution/). Credit NASA Goddard Space Flight Center, Reto Stöckli, Robert Simmon, the MODIS teams, USGS and the Defense Meteorological Satellite Program. The shader adds rotation, illumination and atmospheric scattering.
- `moon.webp` uses [lroc_color_2k.jpg](https://svs.gsfc.nasa.gov/vis/a000000/a004700/a004720/lroc_color_2k.jpg) from the [CGI Moon Kit](https://svs.gsfc.nasa.gov/4720/). Credit NASA’s Scientific Visualization Studio, Ernie Wright, NASA/GSFC/Arizona State University. The landing site is an original procedural landscape with fictional craters and rocks.

The three maps retain their 2048 × 1024 dimensions. To reproduce the encodings, run `cwebp` with `-q 90`, `-q 82` and `-q 87` respectively. No remote image requests are made during playback.

## Music

[Moon over Chang’an](../../src/score.js) is an original 126-second score (78 seconds outbound and 48 seconds home) synthesized locally with Web Audio. It uses no recorded samples.

## Architectural references

The seven storeys, recessed doorways, rails, corbelled brick courses, sloping crown, finial and stays use [procedural meshes](../../src/masonry.js). Proportions were estimated from two views by O.Mustafin, [Big Wild Goose Pagoda 1.jpg](https://commons.wikimedia.org/wiki/File:Big_Wild_Goose_Pagoda_1.jpg) and [Big Wild Goose Pagoda 2.JPG](https://commons.wikimedia.org/wiki/File:Big_Wild_Goose_Pagoda_2.JPG), both CC0. The lowest storeys are partly obscured. Their geometry is an artistic interpretation.

## Historical studies

The former photographic derivatives and registration utilities are retained under `references/photography/` outside the Vite public directory. The clear image came from the project creator. The haze study and removal plate were generated edits, and the facade derivative came from the first Mustafin photograph above. None are sampled by the current scene.

- Alex Kwok, [Giant Wild Goose Pagoda.jpg](https://commons.wikimedia.org/wiki/File:Giant_Wild_Goose_Pagoda.jpg): reviewed for camera angle, not used in runtime textures.
- Alexey Komarov, [Giant Wild Goose Pagoda, Xi’an, May, 2018-1.jpg](https://commons.wikimedia.org/wiki/File:Giant_Wild_Goose_Pagoda,_Xi%27an,_May,_2018-1.jpg), CC BY-SA 4.0: reviewed for masonry, not used in runtime textures.
- Kgbkgbkgb, [Giant Wild Goose pagoda.jpg](https://commons.wikimedia.org/wiki/File:Giant_Wild_Goose_pagoda.jpg), CC BY-SA 3.0: reviewed for lower geometry, not used in runtime textures.

Third-party material remains subject to its own license. Project photography and generated artwork are not automatically covered by the licenses of the software dependencies.
