# Ecogen site

Open `index.html` in any modern browser. There is nothing to install or build.

- `index.html`: all the words
- `styles.css`: colors, type and layout
- `boot.js`: picks the full 3D version or the light version before anything heavy loads. Add `?view=light` or `?view=full` to the address to choose by hand
- Loading: the opening loads first, and the lab scene and pictures load shortly before you scroll to them. Each device picks its own level: live 3D, pictures with moving charts, or still pictures for the slowest computers (`?view=still`)
- Phones: in the light version the diagram is a slideshow of pictures that changes as you swipe. iPhones never get the still level. Turning the device keeps your place. If a device asks for less motion, a `Play animations` button appears
- `light.js` and `images/light/`: the light version for old computers, with pictures of the 3D scenes. If you change a model, these pictures need to be taken again
- `scene.js`: the 3D model, made entirely from code
- `main.js`: scrolling, charts and counters
- `visuals.js`: the coins and falling granules
- `proof.js`: the split scene, known in daylight and still to prove in the lab
- `config.js`: add your team story and photos here. Empty items stay hidden.
- `images/`, `fonts/`, `vendor/`: pictures of the model, the Mona Sans font, and two libraries (three.js and GSAP)

To put it online with GitHub Pages: Settings > Pages > Deploy from a branch > main.
The page asks search engines not to list it. To change that, delete the `robots` line in `index.html`.

The opening shows `images/light/granule.webp` (or `granule-tall.webp` on upright screens) until the live model is ready. `Eco.seat` in `boot.js` puts the picture and the model in exactly the same place. If the granule changes, take both pictures again.
