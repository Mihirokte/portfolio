# Mihir Okte — portfolio

Personal site at https://mihirokte.info (GitHub Pages serves the committed `docs/` folder on `main`;
https://mihirokte.github.io/portfolio/ redirects there).

The room: a three.js cutaway of my room, drawn flat as an isometric vector illustration, the corner room of a larger block: the other rooms are closed boxes in the same paint as my walls, with a dark gap between each two, and mine has its outer walls and roof taken off. Every section
lives on a real surface in it: about in the open journal on the desk, work in an editor on the work laptop,
projects on the MacBook, skills in a terminal on the monitor, contact in a chat on the phone. Opening a
pointer (or clicking the surface itself) flies the camera across the room until that surface faces you and
fills the view at one CSS pixel per screen pixel; the interface boots there and you use it in place. The
room turns: drag to orbit round the open corner, scroll or pinch to zoom, double-click to reset. The terminal takes commands (`help`, `open work`, `theme day`); `Esc`, the wordmark or a click off the screen
flies back out. Night by default, day on the switch.

- `index.html` — the page, and every screen's markup and copy
- `src/scene/` — vanilla ES modules: `main.js` (camera, flights, lights, pointers, themes), `room.js` (the
  geometry, the palette, the surfaces the screens live on), `screens.js` (what each screen does),
  `textures.js` (canvas-drawn screens and prints, as seen from across the room), `helpers.js` (primitives,
  the flat toon material, theme registry)
- `models/` — the furniture, modelled for Forma: `room.models.mjs` (every piece, in room coordinates), `figure.models.mjs` (me, in the frames the rig moves), `kit.mjs` (writes Forma-Pipe from room coordinates), `build.mjs` (`npm run models`: evaluates each with `forma eval --strict`, fails on anything not watertight, compacts and writes `public/models/*.glb`); `models/forma/` keeps the generated scripts
- `public/fonts`, `public/img` — Inter (variable, OFL), the photo

Commands: `npm run dev`, `npm run build` (to `docs/`), `npm run lint`.

The prep portal (https://prep.mihirokte.info) lives in its own repo, Mihirokte/prep.

## Credits

- My head (`public/models/head/`, built by `src/scene/head.js`) starts from the LPS head scan by Lee Perry-Smith, © I-R Entertainment Ltd (Infinite-Realities), licensed [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/), as distributed with three.js and the McGuire Computer Graphics Archive. Changed here: cropped at the neck; reshaped (wider lower face and cheeks, nose, mouth, ears, neck); textures re-toned to my skin by `models/head-textures.py`; eyes opened; hair, beard, brows and glasses added in code.
