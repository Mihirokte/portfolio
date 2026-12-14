# Research and discovery (phase 1)

Checked 14 Dec 2026. Quotes are short; links are the sources. The brief changed on 14 Dec from a 3D chess
set to a character battle game run by chess rules. The repo, hosting, rendering and Stockfish findings
still hold; the piece-modelling notes were replaced by the character findings below.

## Where the game lives

- **Site repo:** `Mihirokte/portfolio` (local clone `~/projects/portfolio`). `README.md`: the site is
  https://mihirokte.info and "GitHub Pages serves the committed `docs/` folder on `main`". The Pages API
  confirms `source: {branch: main, path: /docs}`, `cname: mihirokte.info`, HTTPS enforced.
- **Stack:** Vite 7.3, three.js 0.180, vanilla ES modules, ESLint 9 flat config, no TypeScript, no tests.
  Furniture is modelled in Forma (`models/build.mjs` runs `forma eval --strict` and commits the GLBs, so
  the site builds without Forma).
- **Subdomain precedent:** `prep.mihirokte.info` lives in its own repo (`Mihirokte/prep`). A page on the
  site (`mihirokte.info/<game>/`) needs no new repo and no DNS: Vite builds a second HTML entry into `docs/`.
- **Folder clash:** `docs/` is the build output (emptied on every build, published by Pages), so the
  game's notes live in the game folder (`chess/docs/` for now; renamed once the game has a name).
- **Tone:** `src/scene/app.css`: warm paper `#F4F1EC`, near-black `#111114`, one red accent
  `#C8302F`/`#E8574E`, Inter only, "soft rounded surfaces, filled controls, translucent floating chrome",
  easing `cubic-bezier(.2,.9,.2,1)`, night by default.
- **Skills:** `forma` (loaded; CLI `forma 0.4.2`), `ui-hub` (loaded), `design-review`/`impeccable` for the
  screenshot review. No three.js skill is installed.

## Character pipeline: Forma feasibility test (measured)

Two 1.77 m humanoids, same proportions. Scripts and renders: `chess/docs/previews/characters/`.
"Sharp edges" = share of mesh edges whose two faces differ by more than 20° (`facet.py`), a number for
"does it look faceted".

| Test | Result | Watertight | Sharp edges | Rig |
| --- | --- | --- | --- | --- |
| Forma: `loft` torso + `tube` limbs + `sphere` head, `add` unions, `subsurf(levels=2)` | 37,488 tris | yes | **4.74 %**, creases at every boolean join | none: the GLB has no `skins`, no `JOINTS_0`/`WEIGHTS_0` |
| SDF sculpt: 30 capsules/ellipsoids blended with smooth-min, surface nets at 8 mm, vertices projected onto the surface, normals from the field gradient | 80,364 tris | yes (0 open edges; Forma `load` reports `WT=ok NM=0`) | **0.20 %** | 17 bones, 4 weights per vertex, glTF validator: no errors |
| Same SDF mesh, `gltf-transform simplify` to 15 % + `quantize` + `meshopt` | 12,054 tris, **75 KB** | yes | 2.61 % (geometry), shading keeps the field normals | kept |

Findings:
- Forma does hard-surface parts well (lathe, loft, subsurf, exact watertightness) and can `load` and
  check any GLB. It is not suited to bodies: boolean seams survive subdivision, and it has no skeleton
  or skin weights, so its output can only be rigid props.
- `tube` is low-segment (12 sides in the test); props use `cyl(..., segs=48)` or `revolve(..., segs≥64)`.
- **Decision: hybrid.** Bodies, faces, hoods and creatures are SDF sculpts built by a Node script at
  build time, skinned to a shared humanoid skeleton. Armour, weapons, shields, crowns and the arena are
  Forma parts (revolve/loft/subsurf, `--strict`) attached to bones as rigid children. Everything is
  committed as compressed GLB, like the site's furniture.

## Character animation in three.js

- `AnimationMixer` per character; `AnimationAction.crossFadeTo(action, duration, warp)` blends clips,
  `weight` mixes layers, `LoopOnce` for strikes ([AnimationAction](https://threejs.org/docs/pages/AnimationAction.html)).
- `SkeletonUtils.clone` "ensur[es] that any SkinnedMesh instances are correctly associated with their bones"
  and reuses geometry and materials by reference, so 16 pawns share one geometry;
  `SkeletonUtils.retargetClip` maps a clip from one skeleton to another by bone names
  ([SkeletonUtils](https://threejs.org/docs/pages/module-SkeletonUtils.html)).
- `CCDIKSolver` (addon) solves IK chains with per-link rotation limits
  ([CCDIKSolver](https://threejs.org/docs/pages/CCDIKSolver.html)); we use an analytic two-bone IK for feet
  and hands instead (cheaper, exact for a two-bone limb) and keep CCD for tails and mount spines.
- **Animation source.** Options checked:
  - [Quaternius Universal Animation Library](https://quaternius.com/packs/universalanimationlibrary.html):
    "120+ animations", "universal humanoid rig", "ready for retargeting", "(CC0 License)". Only "a portion
    of the kit is completely free". Its characters are low-poly, so only the motion data is a candidate.
  - Mixamo: "royalty free … Create video games" ([Adobe FAQ](https://helpx.adobe.com/creative-cloud/faq/mixamo-faq.html)),
    but it needs Mihir's Adobe login and its files would sit in a public repo. Not used.
  - **Decision:** authored clips in code: pose keyframes as pure data on our own skeleton (idle, walk,
    run, turn, per-role strikes, hit reactions, defeats, ceremonies), plus procedural layers (breathing,
    look-at, foot IK, root motion along the move path). A duel system needs this control anyway. The
    Quaternius free locomotion is an optional retarget if it beats the authored walk.

## Rendering: WebGL first, WebGPU only if measured

- three.js 0.187 on npm; the site pins 0.180.
- WebGPU now runs in every major browser ("Since Safari 26 shipped support in September 2025",
  [utsubo, 100 tips](https://www.utsubo.com/blog/threejs-best-practices-100-tips)).
- Open reports still show WebGPURenderer slow to start: [#33821](https://github.com/mrdoob/three.js/issues/33821)
  "Material initialization is extremely slow compared to WebGLRenderer"; [#35086](https://github.com/mrdoob/three.js/issues/35086)
  `compileAsync()` skips shadow pipelines, so "the first shadowed frame stalls"; [#30560](https://github.com/mrdoob/three.js/issues/30560)
  20,000 meshes at "~60 FPS" WebGL vs "~15 FPS" WebGPU; [#34434](https://github.com/mrdoob/three.js/issues/34434)
  TSL build cost can grow exponentially.
- **Decision:** `WebGLRenderer` + `MeshPhysicalMaterial` (sheen for cloth, clearcoat for glaze, transmission
  only on a few hero parts). WebGPU stays out of v1.

## Performance practice and budget

- "budget around 100 [draw calls] per frame on mobile", instance and batch, "Dispose everything you no
  longer need", "Bake what you can" ([utsubo](https://www.utsubo.com/blog/threejs-best-practices-100-tips)).
- Our load: 32 skinned characters. LOD0 ≈ 12k tris (measured above) → ≈ 400k tris on desktop; LOD1 ≈ 4k
  on phones. Per character: 1 skinned draw (body and cloth in one geometry, materials by vertex colour and
  a small atlas) + merged rigid props per bone group. Target ≤ 120 draw calls desktop, ≤ 80 mobile.
- Mixers: update off-screen and fallen characters at a lower rate; freeze idles beyond the view.
- Shadows: one shadow-casting key light, 2048 map desktop / 1024 mobile, arena contact AO baked.
- Pixel ratio capped at 2 (1.5 mobile); bloom only behind a measured frame-time gate.
- Inspiration only: [morph-chess](https://github.com/AmethystineAlpaca/morph-chess) (MIT) ships a visible
  "smooth play" switch and respects reduced motion. We do the same. No code copied.

## Asset compression

- [glTF Transform CLI](https://gltf-transform.dev/cli) 4.5: `simplify`, `weld`, `quantize`,
  `meshopt` ("Compress geometry and animation with Meshopt"), `etc1s`/`uastc`, `webp`, `dedup`, `prune`.
- `GLTFLoader.setMeshoptDecoder` decodes `EXT_meshopt_compression` ([docs](https://threejs.org/docs/pages/GLTFLoader.html));
  the decoder ships in three's addons. Draco needs a separate WASM decoder and does not compress
  animation, so **Meshopt**. Measured: one skinned 12k-tri character = 75 KB.
- HDRI: Poly Haven, "all licensed as CC0" ([license](https://polyhaven.com/license)); 1K is enough.

## Stockfish in the browser

- [stockfish.js](https://github.com/nmrugg/stockfish.js) (Nathan Rugg, written for Chess.com) is "updated
  to Stockfish 19"; npm `stockfish@19.0.2`, `GPL-3.0`. Lite single-threaded ≈ 1.7 MB "works on any static
  host with no special configuration"; multi-threaded builds need COOP/COEP headers.
- GitHub Pages cannot set headers ([community #13309](https://github.com/orgs/community/discussions/13309),
  "No ETA"). **Decision:** lite single-threaded in a Worker, loaded only for an AI match.
- Strength: `Skill Level` 0–20, `UCI_LimitStrength` + `UCI_Elo`, `MultiPV` (Stockfish `src/engine.cpp`).
  Personalities choose among `MultiPV` lines with a pure policy (aggressive, cautious, showy).
- GPL: the engine is a separate worker file with its licence and a source link next to it.

## Rules core

- Own pure TypeScript core (immutable `Position`, `Square`, `Side`, `Unit`, `Move`), checked with perft
  ([chessprogramming](https://chessprogramming.org/Perft_Results)): start 20 / 400 / 8,902 / 197,281 /
  4,865,609; Kiwipete 48 / 2,039 / 97,862 / 4,085,603; positions 3–6 as listed there.

## Not verified

- I could not view the PNG renders myself in this session (no image viewer in my tools). Smoothness above
  is measured, not eyeballed. Phase 4 adds a measured screenshot check.
- Whether the free part of the Quaternius library includes enough locomotion: not downloaded yet.

## Summary of decisions

| Area | Decision | Trade-off |
| --- | --- | --- |
| Where | `mihirokte.info/<game>/` as a second Vite entry in `Mihirokte/portfolio` | A subdomain needs a new repo + DNS |
| Language | TypeScript (strict) for the game folder only | Adds `typescript`, `typescript-eslint`, `vitest`, `@playwright/test` |
| Characters | SDF-sculpted skinned bodies + Forma rigid props, shared skeleton | Faces are stylised (masks, veils, helmets), not realistic |
| Animation | Authored data clips + procedural layers + two-bone IK, `AnimationMixer` cross-fades | More authoring work than a library; full control for duels |
| Renderer | WebGL2, physical materials, PMREM HDRI, one soft shadow light | No WebGPU in v1 |
| Compression | `simplify` LODs + `quantize` + `meshopt` | Decoder is tiny; Draco would add WASM |
| AI | Stockfish 19 lite single-thread Worker, lazy | Weaker than full (still superhuman) |
