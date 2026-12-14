# Chess: research and discovery (phase 1)

Checked 14 Dec 2026. Quotes are short; links are the sources.

## Where the game lives

- **Site repo:** `Mihirokte/portfolio` (local clone `~/projects/portfolio`). `README.md` says the site is
  https://mihirokte.info and "GitHub Pages serves the committed `docs/` folder on `main`". The Pages API
  confirms it: `source: {branch: main, path: /docs}`, `cname: mihirokte.info`, HTTPS enforced.
- **Stack:** Vite 7.3, three.js 0.180, vanilla ES modules, ESLint 9 flat config, no TypeScript, no tests.
  Furniture is modelled in Forma (`models/build.mjs` runs `forma eval --strict`, fails on anything not
  watertight, writes `public/models/*.glb`, and the GLBs are committed so the site builds without Forma).
- **Precedent for subdomains:** `prep.mihirokte.info` lives in its own repo (`Mihirokte/prep`), so a
  subdomain means a new repo plus a DNS record. A page on the existing site (`mihirokte.info/chess/`)
  needs neither: Vite builds a second HTML entry into `docs/chess/`.
- **Folder clash:** the brief asks for `docs/spec.md`, but `docs/` is this repo's build output (Vite
  empties it on every build, and Pages publishes it). The game's notes therefore live in `chess/docs/`.
- **Tone references:** `src/scene/app.css`: warm paper `#F4F1EC` and near-black `#111114`, ink
  `#EDEAE4`, one red accent `#C8302F` / `#E8574E`, Inter only, "soft rounded surfaces, filled controls,
  translucent floating chrome. No hard frames.", easing `cubic-bezier(.2,.9,.2,1)`, night by default.
  The home page is his Bengaluru room as an isometric cutaway; `redesign/pixel-room` is the 16-bit
  pixel-room take.
- **Skills found:** `forma` (loaded; the CLI `forma 0.4.2` is installed, the same one `models/build.mjs`
  uses), `ui-hub` (loaded), `design-review` and `impeccable` (for the screenshot review in phase 4). No
  three.js-specific skill is installed.

## Forma feasibility (measured)

- A lathe pawn, `revolve(..., segs=128)`, evaluated `WT=ok NM=0` in 7.7 ms: 3,074 vertices, 6,144
  triangles. Raw GLB 665 KB (unwelded, uncompressed). `segs` above 128 is clamped. 128 segments with
  welded vertices and smooth normals is well past where a silhouette stops showing facets at board scale.
- A knight sketch (extruded silhouette, `subsurf(levels=3)`, unioned onto a lathe base) was also
  watertight. Subdivision shrinks the shape, so joins need deliberate overlap (the site's own notes say the
  same). The real knight needs a `loft` of sections for a sculpted head; that is the riskiest model.
- Previews: `chess/docs/previews/pawn.png`, `knight.png` (Forma 4-view renders).

## Rendering: WebGL first, WebGPU only if measured

- three.js is at 0.187 on npm; the site pins 0.180.
- WebGPU is broadly available ("Since Safari 26 shipped support in September 2025, you can now target
  WebGPU for all major browsers", [utsubo, 100 tips](https://www.utsubo.com/blog/threejs-best-practices-100-tips)).
- Open three.js reports still show WebGPURenderer slower to start and per-object:
  - [#33821](https://github.com/mrdoob/three.js/issues/33821) (open, Jun 2026): "Material initialization
    is extremely slow compared to WebGLRenderer".
  - [#30560](https://github.com/mrdoob/three.js/issues/30560) (open): 20,000 meshes at "~60 FPS" on WebGL vs
    "~15 FPS" on WebGPU.
  - [#35086](https://github.com/mrdoob/three.js/issues/35086) (open, Oct 2026): `compileAsync()` skips
    shadow pipelines, so "the first shadowed frame stalls on pipeline creation".
  - [#34434](https://github.com/mrdoob/three.js/issues/34434) (open): TSL node-graph build cost can grow
    exponentially with shared subexpressions.
- **Decision:** `WebGLRenderer` with `MeshPhysicalMaterial` is the default. A chess scene is ~40 meshes,
  so WebGPU buys nothing measurable here and adds the stalls above. WebGPU stays out of v1; revisit only if
  a profiled effect needs compute.

## PBR, lighting and performance practice

- Use an HDR environment through PMREM for reflections; one key light with soft (PCFSoft or VSM) shadows;
  `ACESFilmic` or `AgX` tone mapping; sRGB output. Bake contact shadows/AO for static parts.
- Budget draw calls ("budget around 100 per frame on mobile"), instance repeated geometry, share
  materials and geometries, "Dispose everything you no longer need", "Bake what you can" ([utsubo](https://www.utsubo.com/blog/threejs-best-practices-100-tips)).
- Chess fits that easily: 6 piece geometries shared by 32 pieces (or 12 `InstancedMesh`es), 2–4 piece
  materials, one board mesh. Cap `devicePixelRatio` at 2 (1.5 on mobile) and drop shadow-map size and
  post effects under a measured frame-time threshold.
- Inspiration only: [morph-chess](https://github.com/AmethystineAlpaca/morph-chess) (MIT, live demo)
  shows gemstone pieces with refraction, shattering captures and a "smooth play" button that lowers
  resolution and turns off shattering. Lesson taken: ship a visible quality switch and honour
  `prefers-reduced-motion`. No code is copied.

## Asset compression

- [glTF Transform CLI](https://gltf-transform.dev/cli) 4.5: `weld`, `quantize`, `meshopt`/`draco`,
  `etc1s`/`uastc` (KTX2), `webp`, `dedup`, `prune`.
- three's `GLTFLoader` needs `setMeshoptDecoder` for `EXT_meshopt_compression` and `setDRACOLoader` for
  Draco ([three.js docs](https://threejs.org/docs/pages/GLTFLoader.html)).
- **Decision:** Meshopt, not Draco. The meshopt decoder ships with three (`three/addons/libs/meshopt_decoder.module.js`,
  a small JS file), while Draco needs a separate WASM decoder of a few hundred KB; for six lathe pieces
  the ratio difference does not pay for that. Textures (roughness variation, board inlay) go to KTX2
  (UASTC for normal maps, ETC1S for the rest) or WebP if KTX2 adds more than it saves.
- **HDRI:** Poly Haven, "Our assets are all licensed as CC0" ([license](https://polyhaven.com/license)). A 1K
  `.hdr` is enough for reflections on small pieces; it loads after first paint.

## Stockfish in the browser

- [stockfish.js](https://github.com/nmrugg/stockfish.js) by Nathan Rugg (written for Chess.com's in-browser
  engine) is "currently updated to Stockfish 19"; npm `stockfish@19.0.2`, license `GPL-3.0`.
- Flavours: Full ≈94 MB; Lite ≈1.6 MB; Lite single-threaded ≈1.7 MB. Multi-threaded builds need
  `Cross-Origin-Opener-Policy`/`Cross-Origin-Embedder-Policy` headers. The README's advice: "most likely,
  you should use the lite single-threaded engine", which "works on any static host with no special
  configuration".
- GitHub Pages cannot set those headers ([community #13309](https://github.com/orgs/community/discussions/13309),
  GitHub: "No ETA"). **Decision:** lite single-threaded, in its own Web Worker, loaded only when the player
  picks an AI game.
- Strength control (Stockfish `src/engine.cpp`): `Skill Level` 0–20, `UCI_LimitStrength` + `UCI_Elo`,
  `MultiPV`. Personalities = Elo/skill + think time + a move-choice policy over `MultiPV` lines
  (e.g. prefer captures, prefer quiet moves), applied in our own pure code.
- **License:** GPL-3.0 engine served as a separate worker file from a public repo, with its licence file
  and a link to the source next to it, satisfies the GPL's source-availability requirement. Our own code
  does not link against it.

## Rules core and tests

- Write our own pure rules core (immutable `Position`, semantic types) rather than wrapping chess.js, to
  meet the functional-core requirement; check it with perft.
- Perft references ([chessprogramming wiki](https://chessprogramming.org/Perft_Results)): start position
  20 / 400 / 8,902 / 197,281 / 4,865,609; Kiwipete `r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq -`
  48 / 2,039 / 97,862 / 4,085,603; positions 3–6 as listed there.

## Not verified

- "Astra 6.3 produces solid Three.js animation work": no source found; does not affect any decision.
- Final GLB sizes after meshopt (estimated 30–60 KB per piece) are measured in phase 4.

## One-page summary: decisions and trade-offs

| Area | Decision | Trade-off |
| --- | --- | --- |
| Where | `mihirokte.info/chess/` as a second Vite entry in `Mihirokte/portfolio` | Subdomain would need a new repo + DNS (Mihir's call) |
| Language | TypeScript for `chess/` only (strict), site JS untouched | Adds `typescript`, `typescript-eslint`, `vitest`, `@playwright/test` dev deps |
| Renderer | WebGL2 `WebGLRenderer`, physical materials, PMREM HDRI | Skips WebGPU; open start-up stalls make it a net loss for ~40 meshes |
| Models | Forma lathe (`revolve`, 128 segs) + lofted/subdivided knight, smooth normals | Knight is the modelling risk |
| Compression | glTF Transform `weld`+`quantize`+`meshopt`; KTX2/WebP textures | Meshopt decoder is tiny; Draco would add a WASM download |
| AI | Stockfish 19 lite single-thread in a Worker, lazy-loaded | Weaker than full (still superhuman), but 1.7 MB and no COOP/COEP |
| Rules | Own pure TS core, perft-tested | More work than chess.js; matches the functional-core rule |
| Effects | Bloom/SSAO only behind a measured fps gate | |
