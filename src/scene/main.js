// main.js — the room, as a vector illustration, and the things in it you can use.
// One WebGL canvas fixed behind the page, and over it the screens. At home the
// whole room sits centred on the paper, seen from far off down a long lens (so it reads as isometric) and
// leaning a little with the pointer. Every section lives on a real surface in the room: the journal, the
// work laptop, the MacBook, the monitor, the phone. Opening one flies the camera across the room until that
// surface faces you and fills the view at exactly one CSS pixel per screen pixel; then the interface on it
// boots and you use it where it is. (Square on and 1:1, the surface needs no 3D transform: its interface is
// laid flat over the exact pixels the surface covers, so it is crisp and takes every click.) Leaving flies
// back out, or straight on to the next thing.
// Rendering is on demand: a frame is drawn only when something moved.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { buildRoom, PINS, ROOM, SCREENS, WALL, BUILT } from './room.js';
import { lerp, clamp, easeInOut, themed, applyTheme, mat } from './helpers.js';
import { initScreens, SECTIONS } from './screens.js';

// Home: the camera looks down the diagonal of the room (45 degrees round, 35.26 up: the isometric angle)
// through a long lens from far away, so lines stay near parallel. At a surface the lens widens, so the
// flight in reads as moving through the room, not as a zoom.
const AZ = THREE.MathUtils.degToRad(45), EL = Math.atan(1 / Math.SQRT2);
const FOV_HOME = 12, FOV_NEAR = 36;
const AIM0 = new THREE.Vector3(22, 12, 22);
// where things sit in the window, as fractions of its width and height (x0, x1, y0, y1 from the top left)
const HOME = [0.05, 0.95, 0.09, 0.93];
/** The home frame for a screen of width/height `aspect`: on tall screens the room is centred between the
 *  top corners and the nav, and allowed past the sides (more the taller the screen, up to 13% a side), so
 *  it fills the height instead of leaving an empty band under it. Wide screens keep the full room. */
function homeFrame(aspect) {
  if (aspect >= 1) return HOME;
  const over = clamp((0.95 - aspect) * 0.4, 0, 0.17);           // phones: up to 17% of the room past each side
  return [0.02 - over, 0.98 + over, 0.1, 0.86];
}
/** The home elevation for a screen: tall screens look down more steeply (up to 14 degrees more), which makes
 *  the room taller on screen, so it fills the height without cropping its sides. */
let elHome = EL;
function homeElevation(aspect) {
  return EL + THREE.MathUtils.degToRad(clamp((1 - aspect) * 26, 0, 14));
}
// a surface at a visit: the largest it can be inside this share of the window, centred at this height
const AT = { w: 0.8, h: 0.74, y: 0.47 }, AT_COMPACT = { w: 0.94, h: 0.7, y: 0.45 };
const FLY_IN = 2.1, FLY_OUT = 1.6, FLY_ACROSS = 1.7;       // seconds
const LEAN = { yaw: 0.05, pitch: 0.028 };              // how far the room leans with the pointer at home (radians)
// Turning the room: drag to orbit, scroll or pinch to zoom, double-click to go back to the start. The room is
// open on two sides only (the block of rooms closes it in behind and below), so the camera stays in front
// of the open corner: round from one open wall to the other, and from just above the floor to overhead.
const ORBIT = { az: [THREE.MathUtils.degToRad(3), THREE.MathUtils.degToRad(87)], el: [THREE.MathUtils.degToRad(6), THREE.MathUtils.degToRad(80)], zoom: [0.32, 1.25], speed: 2.6 };
const PIN_EDGE = 150;                                  // a label this close to a side edge flips to the other side
const LOOK_RADIUS = 0.09;                              // fraction of the height: the pointer this close to his head makes him look back
const LOOK_YAW = -2.0, LOOK_TWIST = -0.42;             // head yaw and torso twist (radians) when he looks back over his right shoulder

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const q = new URLSearchParams(location.search);
const still = q.has('still');                               // screenshots: no fade-in, no loader hold, no flights
const scrub = import.meta.env.DEV && q.has('scrub');                             // tests: a flight holds still until window.__scrub(k) sets how far along it is
const pinnedLook = q.has('look') ? clamp(+q.get('look')) : null;   // ?look=1 pins the look-back (screenshots)
if (still) document.body.classList.add('still');

const $ = (id) => document.getElementById(id);
const stage = $('stage');
const canvas = $('view');
const pinsEl = $('pins');
const loader = $('loader');
const nav = $('nav');

// the canvas textures set type in the site's face: have it before the room is drawn
await Promise.race([
  Promise.all(['400 16px Inter', '600 16px Inter'].map((f) => document.fonts.load(f))),
  new Promise((r) => setTimeout(r, 1500)),
]);

// ------------------------------------------------------------------ chrome ----
const clockFmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: false });
const clock = () => clockFmt.format(new Date());

// theme: 0 = day, 1 = night. Night is the default; the choice is kept in localStorage (the inline script in
// the head applies it before first paint) and the scene tweens between the two readings in the loop.
const themeBtn = $('theme');
const pinnedTheme = q.has('theme') ? (q.get('theme') === 'day' ? 0 : 1) : null;             // ?theme=day pins it (screenshots)
let night = pinnedTheme ?? (document.documentElement.dataset.theme === 'day' ? 0 : 1);
let theme = night;
function setTheme(n, persist = true) {
  night = n;
  document.documentElement.dataset.theme = n ? 'night' : 'day';
  themeBtn.querySelector('span').textContent = n ? 'Night' : 'Day';
  themeBtn.setAttribute('aria-label', n ? 'switch to day' : 'switch to night');
  if (persist) try { localStorage.setItem('theme', n ? 'night' : 'day'); } catch { /* private mode: the choice just does not stick */ }
}
setTheme(night, false);
themeBtn.addEventListener('click', () => setTheme(night ? 0 : 1));

const screens = initScreens({ go: (s) => (s === 'room' ? leave() : visit(s)), theme: (t) => setTheme(t === 'night' ? 1 : 0), clock });

// ------------------------------------------------------------------ renderer ----
let loaderDone = false;
let renderer = null;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, stencil: true, powerPreference: 'high-performance' }); } catch (err) { console.warn('WebGL unavailable, falling back to the screens as a page', err); }
const GL = !!renderer;
if (!GL) {
  // no room to fly through: every screen is laid out as a page, one after another
  document.body.classList.add('nogl', 'ready');
  screens.bootAll();
  dismissLoader();
}
if (GL) {
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;  // applied once, at the end of the frame (OutputPass)
  renderer.toneMappingExposure = 1.0;
}

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(FOV_HOME, 1, 1, 2000);

// ------------------------------------------------------------------ lights ----
// Two states of one room, in physical units. DAY: sky light and its bounce, an environment for reflections,
// and the sun through the window on the front wall (see WINDOW in room.js), which lays a window-shaped
// patch across the floor; every lamp in the room is off. NIGHT: the sky drops to a deep blue, the sun becomes
// a thin moon, and the room's own sources (the lamp, the line light, the red tube, the sign, the screens, the
// candle) are what you see by. applyTheme(t) moves every registered value between the two readings.
// `ambientRig` builds the lights the room and the block share, so the block takes the walls' exact tones.
function ambientRig(target) {
  const sky = new THREE.HemisphereLight('#F4EEE4', '#C9BBA6', 0.72);
  themed(sky, 'intensity', 0.72, 0.3);
  themed(sky, 'color', new THREE.Color('#F4EEE4'), new THREE.Color('#34405E'));
  themed(sky, 'groundColor', new THREE.Color('#C9BBA6'), new THREE.Color('#15120F'));
  // bounce from the window side, low and soft, the way the sunlit floor throws it back
  const fill = new THREE.DirectionalLight('#FFE6CE', 0.5);
  fill.position.set(22 + 80, 40, 22 + 60); fill.target.position.set(22, 0, 22);
  themed(fill, 'intensity', 0.5, 0.04);
  target.add(sky, fill, fill.target);
  return { sky, fill };
}
ambientRig(scene);
// the sun: 25 degrees off the front wall toward the door side and 32 high, so the rays through the window
// lay a window-shaped patch on the open floor between the two chairs; the same light is a thin moon at night
const SUN_DIR = new THREE.Vector3(-0.358, 0.530, 0.769);
const sun = new THREE.DirectionalLight('#FFF0DA', 6.0);
sun.position.copy(SUN_DIR).multiplyScalar(130).add(new THREE.Vector3(22, 0, 22));
sun.target.position.set(22, 0, 22);
sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096);
Object.assign(sun.shadow.camera, { left: -80, right: 80, top: 70, bottom: -70, near: 20, far: 320 });
sun.shadow.bias = -0.0002;
sun.shadow.normalBias = 0.04;
sun.shadow.radius = 3;
if (import.meta.env.DEV && location.search.includes('nosunshadow')) sun.castShadow = false;
themed(sun, 'intensity', 6.0, 0.3);
themed(sun, 'color', new THREE.Color('#FFF0DA'), new THREE.Color('#7E94C2'));
scene.add(sun, sun.target);
// the backdrop beyond the block, and reflections from a soft studio environment
scene.background = new THREE.Color('#F4F1EC');
themed(scene, 'background', new THREE.Color('#F4F1EC'), new THREE.Color('#111114'));
if (GL) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();
  themed(scene, 'environmentIntensity', 0.22, 0.12);
  themed(renderer, 'toneMappingExposure', 0.88, 1.1);
}

// ------------------------------------------------------------------ room ----
const { pieces, figure } = GL ? await buildRoom(scene) : { pieces: {}, figure: null };
// ------------------------------------------------------------------ the block ----
// My room is the corner room of a much larger block, the one with its two outer walls and its roof taken
// off. The rest of the block runs back, sideways and down from it: rooms of the same size (46 x 46 by 37
// tall, wall to wall and slab to wall top), closed, so what you see of them is the outside of the block,
// its roof and its two faces, in the same paint as my walls with the room lines drawn on it.
// They are drawn in a second pass with only the room's sky and bounce light (the light my walls get
// wherever the sun through the window does not reach), so their faces take exactly the tones my walls
// take. A stencil keeps them off my room at any camera angle: the room's cell box is drawn first,
// invisibly, marking its outline on screen, and the block is drawn only outside that mark. Inside the
// room (on a visit) the mark covers the whole window.
const CELL = { x: -2, y: -ROOM.SLAB, z: -2, w: ROOM.L + 2, h: ROOM.H + ROOM.SLAB };
const BLOCK = { back: 6, down: 6, gap: 0.9, depth: 1.15 };
const blockScene = new THREE.Scene();
const block = (() => {
  const { x: X0, y: Y0, z: Z0, w: P, h: Q } = CELL;
  const X1 = X0 + P, Y1 = Y0 + Q, Z1 = Z0 + P;                         // my cell's outer corner: 44, 32, 44
  const G = BLOCK.gap, PG = P + G, QG = Q + G;                         // every room, mine too, sits on one grid: room, gap, room
  const XL = X0 - BLOCK.back * PG, ZL = Z0 - BLOCK.back * PG, YB = Y0 - BLOCK.down * QG;
  const stencil = { stencilWrite: true, stencilRef: 1, stencilFunc: THREE.NotEqualStencilFunc, stencilFail: THREE.KeepStencilOp, stencilZFail: THREE.KeepStencilOp, stencilZPass: THREE.KeepStencilOp };
  const paint = Object.assign(mat(WALL), stencil);
  const g = new THREE.Group();
  // Each room of the block is its own box the size of my room's cell, laid out on the same grid as mine
  // with the same gap between every two rooms, so the block's outer faces are flush with my room's and
  // every gap, beside my room or between two others, is the same width. Only the rooms on the outside of
  // the block can be seen, and of each only the three faces that turn toward the camera: those on the
  // outside of the block take the wall paint; those that face into a gap (onto the next room, or mine)
  // take the shadow tone, so every gap reads as a dark reveal.
  const outer = [], inner = [];
  const quad = (list, a, b, c, d, n) => list.push([a, b, c, a, c, d, n]);
  const boxes = [];
  for (let i = -BLOCK.back; i <= 0; i++) for (let j = -BLOCK.down; j <= 0; j++) for (let k = -BLOCK.back; k <= 0; k++) {
    if ((i === 0 && j === 0 && k === 0) || (i !== 0 && j !== 0 && k !== 0)) continue;
    boxes.push([i, j, k, X0 + i * PG, X0 + i * PG + P, Y0 + j * QG, Y0 + j * QG + Q, Z0 + k * PG, Z0 + k * PG + P]);
    const x0 = X0 + i * PG, x1 = x0 + P, y0 = Y0 + j * QG, y1 = y0 + Q, z0 = Z0 + k * PG, z1 = z0 + P;
    quad(i === 0 ? outer : inner, [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0]);     // +x
    quad(j === 0 ? outer : inner, [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0]);     // +y
    quad(k === 0 ? outer : inner, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1]);     // +z
  }
  const faces = (list, material) => {
    const pos = [], nrm = [];
    for (const [a, b, c, a2, c2, d, n] of list) for (const v of [a, b, c, a2, c2, d]) { pos.push(...v); nrm.push(...n); }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
    return new THREE.Mesh(geo, material);
  };
  const shade = Object.assign(mat('#FFFFFF'), stencil);
  themed(shade, 'color', new THREE.Color('#8E867A'), new THREE.Color('#0C0C0F'));
  g.add(faces(outer, paint), faces(inner, shade));
  // and under the rooms, a core in the same shadow tone filling the gaps a little way below the faces, so
  // the floor of every gap is dark too (it stops at my room's cell, which it never enters)
  const inset = BLOCK.depth;
  for (const [a, b, c, d, e, f] of [[XL, X0, YB, Y1, ZL, Z1], [X0, X1, YB, Y1, ZL, Z0], [X0, X1, YB, Y0, Z0, Z1]]) {
    const core = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), shade);
    const bx = b - (b === X1 ? inset : 0), dy = d - (d === Y1 ? inset : 0), fz = f - (f === Z1 ? inset : 0);
    core.scale.set(bx - a, dy - c, fz - e); core.position.set((a + bx) / 2, (c + dy) / 2, (e + fz) / 2);
    g.add(core);
  }
  for (const o of g.children) o.frustumCulled = false;
  // the room's own sky and bounce, and the same reflections (no sun: it only enters by the window)
  ambientRig(blockScene);
  blockScene.add(g);
  // the mark: my room's cell (a hair larger: nothing of the block comes within a gap of it), drawn into the
  // stencil only, first, in the room's pass
  const mark = new THREE.Mesh(new THREE.BoxGeometry(P + .04, Q + .04, P + .04), new THREE.MeshBasicMaterial({
    colorWrite: false, depthWrite: false, depthTest: false, side: THREE.DoubleSide,
    stencilWrite: true, stencilRef: 1, stencilFunc: THREE.AlwaysStencilFunc, stencilZPass: THREE.ReplaceStencilOp,
  }));
  mark.position.set(X0 + P / 2, Y0 + Q / 2, Z0 + P / 2);
  mark.renderOrder = -10;
  return { group: g, mark, boxes, mine: [X0, X1, Y0, Y1, Z0, Z1] };
})();
if (GL) scene.add(block.mark);
blockScene.environment = scene.environment;
themed(blockScene, 'environmentIntensity', 0.22, 0.12);

// ------------------------------------------------------------------ the frame ----
// The room into a multisampled HDR target (with a stencil, for the block's cut-out), then the block on top in
// the same target, then ambient occlusion (the contact darkness in corners and under things), bloom on the
// light sources, and last the filmic tone map and colour conversion.
const composer = GL ? (() => {
  const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4, stencilBuffer: true, depthBuffer: true });
  const c = new EffectComposer(renderer, rt);
  c.addPass(new RenderPass(scene, camera));
  const blockPass = new RenderPass(blockScene, camera);
  blockPass.clear = false;
  c.addPass(blockPass);
  const ao = new GTAOPass(scene, camera, 1, 1);
  ao.updateGtaoMaterial({ radius: 1.0, distanceExponent: 1.4, thickness: 1.0, scale: 1.0, samples: 16 });
  ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 16 });
  ao.blendIntensity = 0.85;
  // the occlusion pass draws the scene's depth and normals itself: helpers that are never seen (the stencil
  // mark, the window's shadow-only wall), glows, see-through decals and cut-out surfaces (fur shells, hair
  // cards, whose cut-outs its override material would ignore) are left out of it
  const aoRender = ao.render.bind(ao);
  ao.render = (...args) => {
    const hidden = [];
    scene.traverse((o) => {
      if (!o.visible) return;
      const m = o.material;
      if (o.isSprite || o.userData.noPick || o.userData.noAO || (m && (m.colorWrite === false || (m.transparent && m.opacity < .6) || m.stencilWrite))) { o.visible = false; hidden.push(o); }
    });
    aoRender(...args);
    for (const o of hidden) o.visible = true;
  };
  c.addPass(ao);
  if (import.meta.env.DEV && new URLSearchParams(location.search).has('noao')) ao.enabled = false;
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.3, 0.35, 1.0);
  themed(bloom, 'strength', 0.12, 0.42);
  c.addPass(bloom);
  c.addPass(new OutputPass());
  return c;
})() : null;
applyTheme(theme);

// ------------------------------------------------------------------ surfaces ----
// Each section's surface, measured once: its centre, which way is right, up and out, and its size, all in
// world space, and the interface that lives on it.
const SURF = {};
if (GL) {
  scene.updateMatrixWorld(true);
  for (const s of SECTIONS) {
    const mesh = SCREENS[s];
    const pos = new THREE.Vector3(), quat = new THREE.Quaternion(), scl = new THREE.Vector3();
    mesh.matrixWorld.decompose(pos, quat, scl);
    const { width, height } = mesh.geometry.parameters;
    const n = new THREE.Vector3(0, 0, 1).applyQuaternion(quat);
    const surf = {
      section: s, mesh, centre: pos, quat,
      right: new THREE.Vector3(1, 0, 0).applyQuaternion(quat), up: new THREE.Vector3(0, 1, 0).applyQuaternion(quat), out: n,
      w: width * scl.x, h: height * scl.y,
    };
    surf.aspect = surf.w / surf.h;
    surf.el = screens.element(s);
    const pin = PINS.find((p) => p.section === s);
    surf.via = new THREE.Vector3(...pin.via);
    surf.fov = pin.fov;
    SURF[s] = surf;
  }
}

// ------------------------------------------------------------------ pins ----
const pinEls = (GL ? PINS : []).map((pin) => {
  const b = document.createElement('button');
  b.className = 'pin'; b.type = 'button';
  b.dataset.section = pin.section; b.dataset.side = pin.side;
  b.innerHTML = `<i></i><span>${pin.section[0].toUpperCase() + pin.section.slice(1)}</span>`;
  b.setAttribute('aria-label', `go to ${pin.section}`);
  b.addEventListener('click', (e) => { e.stopPropagation(); visit(pin.section); });
  pinsEl.appendChild(b);
  return { el: b, pin, local: new THREE.Vector3(...pin.at), piece: pieces[pin.piece] };
});
nav.querySelectorAll('[data-to]').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); const to = b.dataset.to; if (to === 'room') leave(); else visit(to); }));

// ------------------------------------------------------------------ state ----
let W = 0, H = 0, compact = false;
let at = null;                       // the section whose surface the camera is at (or flying to), null at home
let landed = false;                  // the camera has arrived and the screen is live
let pendingHash = SECTIONS.includes(location.hash.slice(1)) ? location.hash.slice(1) : null;
let pointerIn = false, forceRender = true, hover = null;
let look = 0, lookGoal = 0;
const px = new THREE.Vector2(-1, -1), ndc = new THREE.Vector2();
const lean = { x: 0, y: 0, gx: 0, gy: 0 };
const orbit = { az: AZ, el: EL, zoom: 1, gaz: AZ, gel: EL, gzoom: 1, used: false };
const _t = new THREE.Vector3();
const raycaster = new THREE.Raycaster();
// a camera pose: where the camera is, the point it looks at, its up vector and its lens. Poses are built
// from { aim, dir, dist } (the point, the unit direction from it to the camera, the distance) and carry
// `pos` once applied. `pose` is what is drawn; `fly` the flight in progress, if any.
let pose = null, fly = null;
const posOf = (p) => p.pos ?? p.aim.clone().addScaledVector(p.dir, p.dist);
function applyPose(p) {
  const pos = posOf(p);
  pose = { pos, aim: p.aim.clone(), up: p.up.clone(), fov: p.fov, clip: p.clip };
  camera.position.copy(pos);
  camera.up.copy(p.up);
  camera.lookAt(p.aim);
  camera.fov = p.fov;
  camera.aspect = W / H;
  const d = pos.distanceTo(p.aim);
  camera.near = Math.max(0.02, d * 0.02, p.clip ?? 0);
  camera.far = d * 4 + 400;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  forceRender = true;
}

/** The pose that puts `points` inside the window rectangle `[fx0, fx1, fy0, fy1]` (fractions), looking along `dir`. */
function fitPose(points, [fx0, fx1, fy0, fy1], dir, fov) {
  const tx0 = fx0 * 2 - 1, tx1 = fx1 * 2 - 1, ty0 = 1 - fy1 * 2, ty1 = 1 - fy0 * 2;
  const p = { aim: AIM0.clone(), dir: dir.clone(), dist: 300, up: new THREE.Vector3(0, 1, 0), fov };
  const right = new THREE.Vector3(), up = new THREE.Vector3();
  for (let it = 0; it < 10; it++) {
    applyPose(p);
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (const v of points) { _t.copy(v).project(camera); x0 = Math.min(x0, _t.x); x1 = Math.max(x1, _t.x); y0 = Math.min(y0, _t.y); y1 = Math.max(y1, _t.y); }
    const halfH = p.dist * Math.tan(THREE.MathUtils.degToRad(fov / 2)), halfW = halfH * camera.aspect;
    right.setFromMatrixColumn(camera.matrixWorld, 0); up.setFromMatrixColumn(camera.matrixWorld, 1);
    p.aim.addScaledVector(right, ((x0 + x1) / 2 - (tx0 + tx1) / 2) / 2 * halfW).addScaledVector(up, ((y0 + y1) / 2 - (ty0 + ty1) / 2) / 2 * halfH);
    p.dist *= Math.max((x1 - x0) / (tx1 - tx0), (y1 - y0) / (ty1 - ty0));
  }
  return p;
}

// What the home view frames: the drawn outline of the room (the tops of the two walls, the bottom of the
// slab and the hard shadow under it), not the bounds of its meshes, which include things hidden behind
// the walls and would pull it off centre.
const S = ROOM.SLAB, SH = 2.6;
const OUTLINE = [[-2, ROOM.H, -2], [-2, ROOM.H, ROOM.L], [ROOM.L, ROOM.H, -2], [-2, -S, ROOM.L], [ROOM.L, -S, -2], [ROOM.L, -S, ROOM.L],
  [-2 + SH, -S - .6, ROOM.L + SH], [ROOM.L + SH, -S - .6, -2 + SH], [ROOM.L + SH, -S - .6, ROOM.L + SH]].map((v) => new THREE.Vector3(...v));
let homeBase = null;
/** Home, leaning with the pointer: the base pose turned a little round the room's centre. */
function homePose() {
  // the orbit sets where the camera stands round the room; the lean adds a touch of life to it
  const az = orbit.az + lean.x * LEAN.yaw, el = clamp(orbit.el - lean.y * LEAN.pitch, ORBIT.el[0], ORBIT.el[1]);
  const p = { ...homeBase, aim: homeBase.aim.clone(), up: homeBase.up.clone(), dist: homeBase.dist * orbit.zoom };
  p.dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
  return p;
}
/** Is the orbit settled on where it is going? */
const orbitSettled = () => Math.abs(orbit.az - orbit.gaz) + Math.abs(orbit.el - orbit.gel) + Math.abs(orbit.zoom - orbit.gzoom) < 1e-4;
function setOrbit({ az = orbit.gaz, el = orbit.gel, zoom = orbit.gzoom } = {}) {
  orbit.gaz = clamp(az, ORBIT.az[0], ORBIT.az[1]);
  orbit.gel = clamp(el, ORBIT.el[0], ORBIT.el[1]);
  orbit.gzoom = clamp(zoom, ORBIT.zoom[0], ORBIT.zoom[1]);
  if (reduced || still) { orbit.az = orbit.gaz; orbit.el = orbit.gel; orbit.zoom = orbit.gzoom; applyPose(homePose()); }
}

/**
 * The pose at a surface: square on to it, its top up, and so close that one unit of the screen's CSS is one
 * pixel of the window. Returns the pose and the CSS size the screen is laid out at.
 */
function surfacePose(s) {
  const a = compact ? AT_COMPACT : AT;
  const cssW = Math.floor(Math.min(a.w * W, a.h * H * s.aspect)), cssH = Math.round(cssW / s.aspect);
  const fov = s.fov ?? FOV_NEAR;
  const t = Math.tan(THREE.MathUtils.degToRad(fov / 2));
  const dist = s.w * H / (2 * t * cssW);
  const ppu = cssW / s.w;                                       // window px per world unit at the surface
  // centre the surface at height a.y, then nudge it onto whole pixels so the type stays crisp
  const topLeftX = W / 2 - cssW / 2, topLeftY = a.y * H - cssH / 2;
  const dx = Math.round(topLeftX) - topLeftX, dy = Math.round(topLeftY) - topLeftY;
  const aim = s.centre.clone().addScaledVector(s.up, (a.y - 0.5) * H / ppu).addScaledVector(s.right, -dx / ppu).addScaledVector(s.up, dy / ppu);
  // anything nearer than just in front of the surface is cut away by the lens (on a phone the camera has to
  // stand back from the monitor, behind his chair)
  return { pose: { aim, dir: s.out.clone(), dist, up: s.up.clone(), fov, clip: Math.max(0, dist - 2.4) }, rect: { left: Math.round(topLeftX), top: Math.round(topLeftY), width: cssW, height: cssH } };
}

/**
 * A flight: the camera travels a curve from where it is, pulled through `via` (a clear point in the room),
 * to the pose `to`. `kind` sets how the gaze and the roll move along it: 'in' looks at the destination
 * early and turns square to it as it lands; 'out' keeps looking at what it is leaving and only then turns
 * to the room; 'across' turns evenly.
 */
/**
 * A flight's path. In and out: a curve pulled through `via` (a clear point above and in front of the
 * surface). Between two surfaces (`via` an array [c1, c2]): a curve that lifts straight up and back off the
 * first surface, crosses over the room above his head, and comes down square onto the second.
 */
const flight = (from, to, via, kind) => {
  const P0 = posOf(from), P2 = posOf(to);
  const two = Array.isArray(via);
  return { P0, P1: two ? via[0].clone() : via ? via.clone() : P0.clone().lerp(P2, 0.5), Q1: two ? via[1].clone() : null, P2, A0: from.aim.clone(), A2: to.aim.clone(), U0: from.up.clone(), U2: to.up.clone(), F0: from.fov, F2: to.fov, C0: from.clip ?? 0, C2: to.clip ?? 0, kind };
};
function flyTo(to, seconds, { via, kind = 'in', then = null } = {}) {
  if (reduced || still || !pose) { applyPose(to); fly = null; then?.(); return; }
  fly = { ...flight(pose, to, via, kind), t0: performance.now(), ms: seconds * 1000, then };
}
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
/** The pose `k` of the way along a flight (0 to 1, eased). */
function flightPose(f, k) {
  const e = easeInOut(k), u = 1 - e;
  const pos = f.Q1
    ? f.P0.clone().multiplyScalar(u * u * u).addScaledVector(f.P1, 3 * u * u * e).addScaledVector(f.Q1, 3 * u * e * e).addScaledVector(f.P2, e * e * e)
    : f.P0.clone().multiplyScalar(u * u).addScaledVector(f.P1, 2 * u * e).addScaledVector(f.P2, e * e);
  const wa = f.kind === 'in' ? 1 - Math.pow(1 - e, 3) : f.kind === 'out' ? Math.pow(e, 3) : e;
  const wu = f.kind === 'in' ? smooth(0.5, 1, e) : f.kind === 'out' ? smooth(0, 0.5, e) : e;
  const aim = f.A0.clone().lerp(f.A2, wa);
  const fwd = new THREE.Vector3().subVectors(aim, pos).normalize();
  const up = f.U0.clone().lerp(f.U2, wu);
  up.addScaledVector(fwd, -up.dot(fwd));                       // keep it square to the view
  if (up.lengthSq() < 1e-6) up.copy(f.U2);
  up.normalize();
  const clip = f.C0 * (1 - smooth(0, 0.4, e)) + f.C2 * smooth(0.6, 1, e);   // the cut only near either end, where the camera is square on
  return k >= 1 ? { pos: f.P2.clone(), aim: f.A2.clone(), up: f.U2.clone(), fov: f.F2, clip: f.C2 } : { pos, aim, up, fov: lerp(f.F0, f.F2, e), clip };
}
function stepFly(now) {
  if (!fly) return false;
  const k = scrub ? (fly.k ?? 0) : Math.min(1, (now - fly.t0) / fly.ms);
  applyPose(flightPose(fly, k));
  if (k >= 1) { const then = fly.then; fly = null; then?.(); }
  return true;
}

// ------------------------------------------------------------------ visits ----
// Every flight checks its own path before it starts: the room can be turned to any angle, and a curve that
// is clear from the start view can pass through him from another. While the path meets a surface, its
// approach point is raised (up and away from the room), up to a limit.
let solidsCache = null;
function solidsList() {
  if (solidsCache) return solidsCache;
  solidsCache = [];
  scene.traverse((o) => { if (o.isMesh && o.visible && o.material?.colorWrite !== false && !o.material?.stencilWrite) solidsCache.push(o); });
  return solidsCache;
}
const _rc = new THREE.Raycaster();
function pathHits(f, skip) {
  const objs = solidsList().filter((o) => !skip.includes(o));
  let prev = flightPose(f, 0).pos;
  for (let i = 1; i <= 80; i++) {
    const q = flightPose(f, i / 80).pos, d = q.clone().sub(prev), len = d.length();
    if (len > 1e-6) { _rc.set(prev, d.normalize()); _rc.far = len; if (_rc.intersectObjects(objs, false).length) return true; }
    prev = q;
  }
  return false;
}
/** The approach point(s) for a flight from `from` to `to`, raised until the path is clear. */
function clearVia(from, to, via, kind, skip) {
  let v = Array.isArray(via) ? via.map((p) => p.clone()) : via.clone();
  for (let n = 0; n < 10; n++) {
    if (!pathHits(flight(from, to, v, kind), skip)) return v;
    const up = (p) => p.add(new THREE.Vector3(0, 3, 0)).addScaledVector(new THREE.Vector3(1, 0, 1).normalize(), 1.5);
    v = Array.isArray(v) ? v.map(up) : up(v);
  }
  return v;
}
const LIFT = new THREE.Vector3(0, 11, 0);
/** The two pull points of a flight from surface A to surface B: lifted off A, and above B. */
const acrossVia = (A, B) => [posOf(surfacePose(A).pose).addScaledVector(A.out, 2).add(LIFT), posOf(surfacePose(B).pose).addScaledVector(B.out, 2).add(LIFT)];
/** Shows one screen live on its surface (or none), laid exactly over the pixels the surface covers. */
function showScreen(section, rect = null) {
  for (const s of Object.values(SURF)) {
    const on = s.section === section;
    s.el.classList.toggle('live', on);
    if (on) Object.assign(s.el.style, { left: `${rect.left}px`, top: `${rect.top}px`, width: `${rect.width}px`, height: `${rect.height}px` });
  }
}

/** Fly to a section's surface and boot its screen there. From another surface the camera arcs across. */
function visit(section) {
  if (!GL || !SURF[section] || (at === section && (landed || fly))) return;
  const from = at;
  if (from) { screens.sleep(from); showScreen(null); }
  at = section; landed = false;
  document.body.classList.add('visiting');
  document.body.dataset.at = section;
  setCurrent(section);
  history.replaceState(null, '', '#' + section);
  const { pose: to, rect } = surfacePose(SURF[section]);
  const skip = [SURF[section].mesh, ...(from ? [SURF[from].mesh] : [])];
  const via = clearVia(pose, to, from ? acrossVia(SURF[from], SURF[section]) : SURF[section].via, from ? 'across' : 'in', skip);
  flyTo(to, from ? FLY_ACROSS : FLY_IN, { via, kind: from ? 'across' : 'in', then: () => land(section, rect) });
}
function land(section, rect) {
  if (at !== section) return;
  landed = true;
  showScreen(section, rect);
  document.body.classList.add('landed');
  screens.boot(section);
}
/** Back out to the whole room. */
function leave() {
  if (!at) return;
  const was = at;
  screens.sleep(at);
  showScreen(null);
  at = null; landed = false;
  document.body.classList.remove('landed');
  setCurrent(null);
  history.replaceState(null, '', location.pathname + location.search);
  const home = homePose();
  flyTo(home, FLY_OUT, { via: clearVia(pose, home, SURF[was].via, 'out', [SURF[was].mesh]), kind: 'out', then: () => { if (!at) document.body.classList.remove('visiting'); } });
}
function setCurrent(section) {
  nav.querySelectorAll('[data-to]').forEach((b) => b.toggleAttribute('aria-current', b.dataset.to === (section ?? 'room')));
  pinEls.forEach(({ el }) => el.toggleAttribute('aria-current', el.dataset.section === section));
}

// ------------------------------------------------------------------ layout ----
function measure() {
  W = innerWidth; H = innerHeight;
  compact = W < 820;
  document.body.classList.toggle('compact', compact);
  if (!GL) return;
  H = Math.round(stage.getBoundingClientRect().height) || H;
  renderer.setSize(W, H, false);
  composer.setPixelRatio(renderer.getPixelRatio());
  composer.setSize(W, H);
  const elWas = elHome;
  elHome = homeElevation(W / H);
  if (!orbit.used || Math.abs(orbit.gel - elWas) < 1e-6) { orbit.el = orbit.gel = elHome; }
  const dirFit = new THREE.Vector3(Math.sin(AZ) * Math.cos(elHome), Math.sin(elHome), Math.cos(AZ) * Math.cos(elHome));
  homeBase = fitPose(OUTLINE, homeFrame(W / H), dirFit, FOV_HOME);
  // a resize lands the camera again wherever it is meant to be
  fly = null;
  if (at) {
    const { pose: p, rect } = surfacePose(SURF[at]);
    applyPose(p);
    if (landed) showScreen(at, rect); else land(at, rect);
  } else applyPose(homePose());
}

function placePins() {
  for (const { el, pin, local, piece } of pinEls) {
    piece.inner.localToWorld(_t.copy(local)).project(camera);
    const x = (_t.x + 1) / 2 * W, y = (1 - _t.y) / 2 * H;
    let side = pin.side;
    if (side === 'left' && x < PIN_EDGE) side = 'right';
    else if (side === 'right' && x > W - PIN_EDGE) side = 'left';
    else if (side === 'top' && y < 70) side = 'bottom';
    else if (side === 'bottom' && y > H - 80) side = 'top';
    if (el.dataset.side !== side) el.dataset.side = side;
    el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
    el.classList.toggle('hot', hover === pin.section);
  }
}

/** Which surface is under the pointer at home (the screens themselves are what you click, as well as the pointers). */
function pick() {
  if (!GL || at || fly || !pointerIn) return null;
  ndc.set(px.x / W * 2 - 1, 1 - px.y / H * 2);
  raycaster.setFromCamera(ndc, camera);
  let best = null, bd = 1e9;
  for (const s of Object.values(SURF)) {
    const hit = raycaster.intersectObject(s.mesh, false)[0];
    if (hit && hit.distance < bd) { bd = hit.distance; best = s.section; }
  }
  return best;
}

/** He looks back over his shoulder when the pointer comes near his head (at home only). */
function aimLook() {
  if (!figure) return;
  if (pinnedLook !== null) { lookGoal = pinnedLook; return; }
  if (!pointerIn || at || fly) { lookGoal = 0; return; }
  pieces.battle.inner.localToWorld(_t.copy(figure.at)).project(camera);
  const hx = (_t.x + 1) / 2 * W, hy = (1 - _t.y) / 2 * H;
  lookGoal = Math.hypot(px.x - hx, px.y - hy) < LOOK_RADIUS * H ? 1 : 0;
}
function poseLook(e) {
  figure.head.rotation.set(0.1 * e, LOOK_YAW * e, -0.05 * e);
  figure.torso.rotation.y = LOOK_TWIST * e;
  figure.solveArms();
}

// ------------------------------------------------------------------ input ----
/** The loader stays up until the fonts are in and the room has drawn its first frame, then fades. */
function dismissLoader() {
  if (loaderDone) return;
  loaderDone = true;
  const hold = still ? 0 : Math.max(0, 400 - performance.now());     // no flash on a fast load
  setTimeout(() => {
    loader.classList.add('out');
    if (still) loader.classList.add('gone');
    else { loader.addEventListener('transitionend', () => loader.classList.add('gone'), { once: true }); setTimeout(() => loader.classList.add('gone'), 900); }
  }, hold);
}

$('mark').addEventListener('click', (e) => { e.preventDefault(); leave(); });
$('back').addEventListener('click', (e) => { e.stopPropagation(); leave(); });
addEventListener('keydown', (e) => { if (e.key === 'Escape') leave(); }, true);
addEventListener('resize', measure);
// drag to turn, pinch or scroll to zoom (at home only; a press on a pointer, a screen or the chrome is theirs)
const drags = new Map();
let dragMoved = 0, pinch0 = 0, zoom0 = 1, suppressClick = false;
const ownTarget = (e) => !!e.target.closest('.chrome, .pin, .scr, .nav, .back, .hint');
stage.addEventListener('pointerdown', (e) => {
  if (at || fly || ownTarget(e) || (e.pointerType === 'mouse' && e.button !== 0)) return;
  drags.set(e.pointerId, { x: e.clientX, y: e.clientY });
  stage.setPointerCapture?.(e.pointerId);
  if (drags.size === 1) dragMoved = 0;
  if (drags.size === 2) { const [a, b] = [...drags.values()]; pinch0 = Math.hypot(a.x - b.x, a.y - b.y); zoom0 = orbit.gzoom; }
});
const endDrag = (e) => {
  if (!drags.has(e.pointerId)) return;
  drags.delete(e.pointerId);
  if (!drags.size && dragMoved > 5) suppressClick = true;
  if (!drags.size) stage.classList.remove('dragging');
};
stage.addEventListener('pointerup', endDrag);
stage.addEventListener('pointercancel', endDrag);
stage.addEventListener('wheel', (e) => {
  if (at || fly) return;
  e.preventDefault();
  setOrbit({ zoom: orbit.gzoom * Math.exp(e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)) });
  noteOrbit();
}, { passive: false });
stage.addEventListener('dblclick', (e) => { if (at || fly || ownTarget(e)) return; setOrbit({ az: AZ, el: elHome, zoom: 1 }); });
/** The hint goes once the visitor has turned or zoomed the room. */
function noteOrbit() { if (!orbit.used) { orbit.used = true; document.body.classList.add('turned'); } }
stage.addEventListener('pointermove', (e) => {
  const d = drags.get(e.pointerId);
  if (d) {
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    d.x = e.clientX; d.y = e.clientY;
    if (drags.size === 1) {
      dragMoved += Math.abs(dx) + Math.abs(dy);
      if (dragMoved > 5) {
        stage.classList.add('dragging');
        setOrbit({ az: orbit.gaz - dx / Math.min(W, 1200) * ORBIT.speed, el: orbit.gel + dy / Math.min(H, 900) * ORBIT.speed * .7 });
        noteOrbit();
      }
    } else if (drags.size === 2 && pinch0) {
      const [a, b] = [...drags.values()];
      setOrbit({ zoom: zoom0 * pinch0 / Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)) });
      dragMoved = 99; noteOrbit();
    }
  }
  px.set(e.clientX, e.clientY);
  pointerIn = true;
  lean.gx = clamp(e.clientX / W * 2 - 1, -1, 1); lean.gy = clamp(e.clientY / H * 2 - 1, -1, 1);
  const h = pick();
  if (h !== hover) { hover = h; stage.classList.toggle('pointing', !!h); forceRender = true; }
});
stage.addEventListener('pointerleave', () => { pointerIn = false; lean.gx = lean.gy = 0; if (hover) { hover = null; stage.classList.remove('pointing'); forceRender = true; } });
// a click on the room: on a surface at home, go to it; anywhere off the screen during a visit, come back out
stage.addEventListener('click', (e) => {
  if (suppressClick) { suppressClick = false; return; }            // the end of a drag is not a click
  if (e.target.closest('.chrome, .pin, .scr, .nav, .back, .hint')) return;
  if (at) { if (landed) leave(); return; }
  const h = pick();
  if (h) visit(h);
});

// ------------------------------------------------------------------ loop ----
let last = performance.now();
function frame(t) {
  if (!GL) return;
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (t - last) / 1000); last = t;
  let dirty = forceRender || stepFly(t);
  // at home the room turns to where it is dragged, and leans gently toward the pointer
  if (!at && !fly && !reduced && !still) {
    let moved = false;
    if (!orbitSettled()) {
      const k = 1 - Math.pow(1 - 0.18, dt * 60);
      orbit.az = lerp(orbit.az, orbit.gaz, k); orbit.el = lerp(orbit.el, orbit.gel, k); orbit.zoom = lerp(orbit.zoom, orbit.gzoom, k);
      if (orbitSettled()) { orbit.az = orbit.gaz; orbit.el = orbit.gel; orbit.zoom = orbit.gzoom; }
      moved = true;
    }
    const k = 1 - Math.pow(1 - 0.06, dt * 60);
    const gx = drags.size ? lean.x : lean.gx, gy = drags.size ? lean.y : lean.gy;   // no lean while dragging
    const nx = lerp(lean.x, gx, k), ny = lerp(lean.y, gy, k);
    if (Math.abs(nx - lean.x) + Math.abs(ny - lean.y) > 1e-4) { lean.x = nx; lean.y = ny; moved = true; }
    if (moved) { applyPose(homePose()); dirty = true; }
  }
  aimLook();
  if (figure && look !== lookGoal) {
    look = reduced ? lookGoal : Math.abs(lookGoal - look) < 0.002 ? lookGoal : lerp(look, lookGoal, 1 - Math.pow(1 - 0.065, dt * 60));
    poseLook(easeInOut(look));
    dirty = true;
  }
  if (theme !== night) {
    theme = reduced ? night : Math.abs(night - theme) < 0.003 ? night : lerp(theme, night, 1 - Math.pow(1 - 0.1, dt * 60));
    applyTheme(easeInOut(theme));
    dirty = true;
  }
  if (dirty) {
    forceRender = false;
    composer.render();
    placePins();
    if (!document.body.classList.contains('ready')) { document.body.classList.add('ready'); dismissLoader(); }
    if (pendingHash) { const s = pendingHash; pendingHash = null; setTimeout(() => visit(s), still ? 0 : 350); }
  }
}

// test hooks for the dev server only (Vite drops this block from the build)
if (import.meta.env.DEV) {
  window.__built = () => BUILT;
  window.__state = () => ({ theme, night, sun: +sun.intensity.toFixed(4), lean: [lean.x, lean.y].map((v) => +v.toFixed(5)), fly: !!fly, at });
  window.__lean = (x, y) => { lean.x = lean.gx = x; lean.y = lean.gy = y; applyPose(homePose()); };
  window.__orbit = (az, el, zoom = 1) => { orbit.az = orbit.gaz = az; orbit.el = orbit.gel = el; orbit.zoom = orbit.gzoom = zoom; applyPose(homePose()); forceRender = true; return { az, el, zoom }; };
  window.__orbitState = () => ({ az: orbit.az, el: orbit.el, zoom: orbit.zoom, gaz: orbit.gaz, gel: orbit.gel, gzoom: orbit.gzoom, used: orbit.used, limits: ORBIT });
  window.__project = (x, y, z) => { _t.set(x, y, z).project(camera); return [(_t.x + 1) / 2 * W, (1 - _t.y) / 2 * H]; };
  window.__rooms = () => ({ boxes: block.boxes, mine: block.mine, gap: BLOCK.gap });
  window.__block = (v) => { block.group.visible = v; forceRender = true; };
  /** The room cell's 8 corners in window px under the current camera. */
  window.__cellCorners = () => { const { x, y, z, w: P, h: Q } = CELL; const out = []; for (let i = 0; i < 8; i++) { _t.set(x + (i & 1 ? P : 0), y + (i & 2 ? Q : 0), z + (i & 4 ? P : 0)).project(camera); out.push([(_t.x + 1) / 2 * W, (1 - _t.y) / 2 * H]); } return out; };
  window.__cam = () => ({ pos: camera.position.toArray().map((v) => +v.toFixed(2)), aim: pose?.aim.toArray().map((v) => +v.toFixed(2)), fov: camera.fov, near: camera.near, W, H, home: homeBase && { aim: homeBase.aim.toArray().map((v) => +v.toFixed(2)), dist: +homeBase.dist.toFixed(1) } });
  window.__scrub = (k) => { if (fly) { fly.k = clamp(k); forceRender = true; } };
  /**
   * Test probe: flies home -> `section` -> home in thought only and reports every point where the camera would
   * be inside a solid (a mesh's bounds, walls and slab included), and at the surface whether anything stands
   * between the camera and the screen's centre and corners.
   */
  /** Test probe for a flight between two surfaces: every point where the camera would be inside a solid. */
  window.__probeAcross = (a, b) => {
    const A = SURF[a], B = SURF[b], from = surfacePose(A).pose, to = surfacePose(B).pose;
    const via = acrossVia(A, B);
    const solids = [];
    scene.traverse((o) => { if (o.isMesh && o.visible && o.material?.colorWrite !== false && o !== A.mesh && o !== B.mesh) { const bx = new THREE.Box3().setFromObject(o); if (!bx.isEmpty()) solids.push({ o, b: bx }); } });
    const f = flight({ ...from, pos: posOf(from) }, to, via, 'across'), inside = [];
    for (let i = 0; i <= 100; i++) { const p = flightPose(f, i / 100).pos; for (const { o, b: bx } of solids) if (bx.containsPoint(p)) inside.push(`k=${i / 100} ${o.geometry.type} at ${bx.getCenter(new THREE.Vector3()).toArray().map((v) => v.toFixed(1))}`); }
    return inside;
  };
  window.__probe = (section, via = null) => {
    const s = { ...SURF[section], via: via ? new THREE.Vector3(...via) : SURF[section].via }, { pose: to } = surfacePose(s), home = homePose();
    const solids = [];
    scene.traverse((o) => { if (o.isMesh && o.visible && o.material?.colorWrite !== false && o !== s.mesh) { const b = new THREE.Box3().setFromObject(o); if (!b.isEmpty()) solids.push({ o, b }); } });
    // the path crosses a surface wherever the segment between two samples hits a mesh's actual faces
    const inside = [];
    const objs = solids.map((x) => x.o);
    const vIn = clearVia(home, to, s.via, 'in', [s.mesh]), vOut = clearVia({ ...to, pos: posOf(to) }, home, s.via, 'out', [s.mesh]);
    for (const [name, f] of [['in', flight(home, to, vIn, 'in')], ['out', flight({ ...to, pos: posOf(to) }, home, vOut, 'out')]]) {
      let prev = flightPose(f, 0).pos;
      for (let i = 1; i <= 200; i++) {
        const p = flightPose(f, i / 200).pos, d = p.clone().sub(prev), len = d.length();
        if (len > 1e-6) {
          raycaster.set(prev, d.normalize()); raycaster.near = 0; raycaster.far = len;
          const hit = raycaster.intersectObjects(objs, false)[0];
          if (hit) inside.push(`${name} k=${i / 200} through ${hit.object.parent?.name || hit.object.geometry.type} at ${hit.point.toArray().map((v) => v.toFixed(1))}`);
        }
        prev = p;
      }
    }
    raycaster.near = 0; raycaster.far = Infinity;
    const cam = posOf(to), blocked = [];
    for (const [u, v] of [[0, 0], [-0.95, -0.95], [0.95, -0.95], [-0.95, 0.95], [0.95, 0.95]]) {
      const target = s.centre.clone().addScaledVector(s.right, u * s.w / 2).addScaledVector(s.up, v * s.h / 2);
      const dir = target.clone().sub(cam), len = dir.length();
      raycaster.set(cam, dir.normalize()); raycaster.near = to.clip ?? 0; raycaster.far = len - 0.01;
      const hits = raycaster.intersectObjects(solids.map((x) => x.o), false);
      if (hits.length) blocked.push(`(${u},${v}) by ${hits[0].object.geometry.type} at ${hits[0].point.toArray().map((n) => n.toFixed(2))}`);
    }
    raycaster.near = 0; raycaster.far = Infinity;
    const at9 = flightPose(flight(home, to, s.via, 'in'), 0.9).pos;
    return { inside: [...new Set(inside)].slice(0, 12), insideCount: inside.length, blocked, solids: solids.length, at9: at9.toArray().map((v) => +v.toFixed(2)), wallsAt9: solids.filter(({ b }) => b.containsPoint(at9)).length };
  };
  /** The window-px box the current surface's mesh projects to (checked against its interface in tests). */
  window.__surfaceBox = () => {
    if (!at) return null;
    const s = SURF[at]; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (const [u, v] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      _t.copy(s.centre).addScaledVector(s.right, u * s.w / 2).addScaledVector(s.up, v * s.h / 2).project(camera);
      const x = (_t.x + 1) / 2 * W, y = (1 - _t.y) / 2 * H;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
    return [x0, y0, x1 - x0, y1 - y0].map((n) => +n.toFixed(2));
  };
}

measure();
if (pinnedLook !== null && figure) { look = pinnedLook; poseLook(easeInOut(look)); }
// compile every program before the first frame instead of stalling the first render; the loader keeps animating
if (GL) { try { await renderer.compileAsync(scene, camera); } catch (err) { console.warn('shader precompile skipped', err); } }
frame(performance.now());
