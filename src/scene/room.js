// room.js — Mihir's room as one cutaway, built in four groups (the desk corner, the rack, the door wall, the bed).
// 1 unit = 9 cm. Room 44 x 44 (3.96 m square), walls 32 (2.9 m): every object below is sized from
// real dimensions (desk 75 cm, chair seat 45 cm, mug 9 cm) so the room reads at normal proportions.
// The camera looks in from the bed side, so the two back walls are the DOOR wall (plane x = 0, runs
// along z) and the S wall (plane z = 0, runs along x). The wall desk and the monitor desk meet as an L
// in the inner corner, the line light hangs above the end of the monitor desk, the guitar over the
// monitor, the shelves and clothes rack continue along the S wall, the bed runs along the open front.
import * as THREE from 'three';
import { UP, mat, flat, box, cyl, rodX, rodZ, sphere, limb, loft, ring, tube, plane, hinge, instanced, glow, contact, point, emissive, themed, clamp, LIGHT } from './helpers.js';
import * as T from './textures.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';

export const ROOM = { L: 44, H: 32, SLAB: 5, CENTRE: new THREE.Vector3(22, 10, 22) };
// the walls' paint: the neighbouring rooms of the block are built from it too (see main.js)
export const WALL = '#EFE7DB';
const TILE = 6.6;                                                  // 60 cm floor tiles

// The window: on the front wall (z = 44, the wall the camera looks through), in the gap between the door
// wall and the head of the bed, just past the lamp. A tall vertical light, 54 cm wide x 1.75 m, sill at
// 60 cm. It is never drawn — only the sun that comes through it is.
export const WINDOW = { x0: 6.0, x1: 12.0, y0: 6.5, y1: 26.0, z: 44 };

// floor rectangles (x0, x1, z0, z1) — a piece owns the wall segments behind its rectangle
export const PIECES = {
  battle: { rect: [0, 22, 0, 17] },     // the corner: S light, the L of desks, monitor, gaming chair + Mihir, guitar
  rack:   { rect: [22, 44, 0, 17] },    // wall shelves, shelf unit, clothes rack, football
  door:   { rect: [0, 14, 17, 44] },    // collages, doorway, red tube, lamp, rug
  bed:    { rect: [14, 44, 17, 44] },   // the bed, the mesh chair, bits on the floor
};

// pointers: section -> a point on the object that stands for it (absolute room coordinates) + the label side.
// Every section lives on a real surface in the room (see SCREENS): opening a pointer flies the camera to it.
// `via` is where the camera passes on its way in and out (absolute room coordinates): a clear point above and
// in front of the surface, so the flight comes in over his head and the chairs rather than through them,
// and drops onto the surface from there. `fov` is the lens at the surface: the monitor is close in front
// of him, so it is seen with a wider lens from nearer.
export const PINS = [
  { section: 'about',    piece: 'battle', at: [3.2, 8.75, 3.0], side: 'bottom', via: [8.5, 21, 9.5], fov: 36 },      // the open journal on the wall desk
  { section: 'projects', piece: 'battle', at: [1.2, 10.3, 7.5], side: 'left', via: [11, 18.5, 11], fov: 36 },      // the MacBook on the wall desk: side projects
  { section: 'work',     piece: 'battle', at: [7.75, 10.9, 1.75], side: 'top', via: [9, 18.5, 11], fov: 36 },      // the work laptop on the riser, editor open
  { section: 'skills',   piece: 'battle', at: [13.5, 11.8, 3.6], side: 'right', via: [13.5, 20, 9.4], fov: 52 },   // the monitor: a terminal
  { section: 'contact',  piece: 'bed',    at: [18.4, 7.05, 32.6], side: 'right', via: [22, 20, 37], fov: 36 },     // his phone, face up on the pillow
];

// The surfaces the sections live on: section -> the flat mesh of the screen (or page). Each is a PlaneGeometry
// whose local +x is the screen's right, +y its up and +z the way it faces, so its world matrix is all the
// camera and the DOM overlay need. Filled in as the room is built.
export const SCREENS = {};

const v = (x, y, z) => new THREE.Vector3(x, y, z);
const seeded = (seed) => { let s = seed * 9301 + 49297; return () => { s = (s * 9301 + 49297) % 233280; return s / 233280; }; };

let M = null;
// The palette: soft and warm, low in saturation, nothing fully black and nothing fully white. Each colour
// is the flat fill of a thing; the three tones come from which way its faces point.
function materials(tex) {
  tex.weave.repeat.set(3, 2);
  return {
    wall: mat(WALL),
    slab: mat('#D6CCBC'),
    slabBottom: mat('#C2B6A3'),
    base: mat('#E3DBCD'), baseLip: mat('#F2ECE0'),
    black: mat('#454552'),
    deskBlack: mat('#4A4A58'),
    darkm: mat('#6E6E7A'),
    grey: mat('#B7B5B0'),
    silver: mat('#CDCFD4'),
    white: mat('#F3F0E8'),
    cream: mat('#ECE4D3'),
    bedframe: mat('#9E7E68'),
    shelfWood: mat('#D6B993'),
    sheet: mat('#F4E8E1'),
    blanket: mat('#AEB3C1'),
    pillow: mat('#FAF7F1'),
    leather: mat('#6E4D47'),
    leatherHi: mat('#846259'),
    mesh: mat('#525262'),
    metal: mat('#9A9CA6'),
    chrome: mat('#C4C7CF'),
    skin: mat('#D8B08C'),
    skinShade: mat('#C9A07C'),
    hair: mat('#3A2B22'),
    beard: mat('#3E2E25', { side: THREE.DoubleSide }),
    eyeWhite: mat('#F3EFE7'),
    iris: mat('#3B2719'),
    lip: mat('#9A5A58'),
    rim: mat('#8D9096', { transparent: true, opacity: .82 }),
    lens: mat('#E6EEF5', { transparent: true, opacity: .22, side: THREE.DoubleSide }),
    jersey: mat('#F4F1EA'),
    maroon: mat('#9A4652'),
    jeans: mat('#5C6A8C'),
    psWhite: mat('#F2F0EA'),
    psBlack: mat('#3C3C48'),
    maple: mat('#E0C494'),
    fretboard: mat('#6E5240'),
    guitar: mat('#34343F'),
    pickguard: mat('#F0EEE8'),
    terracotta: mat('#D29C78'),
    green: mat('#8DB07E'),
    frameNavy: mat('#4C5A7A'),
    doorFrame: mat('#ECE3CF'),
    door: mat('#F1EADB'),
    corridorFloor: mat('#DCD1BA'),
    // the light sources, switched off by day: fabric, frosted glass, a flame that is not there
    shadeFabric: emissive(mat('#F6ECDB'), '#FFB45A', 1.6),
    bulb: emissive(mat('#F4F1EA'), '#FFE2A8', 3, { opacity: .85 }),
    candle: mat('#F4F2EC'),
    flame: emissive(mat('#FFD27A'), '#FFB040', 3, { opacity: 0 }),
    weave: mat('#FFFFFF', { map: tex.weave }),
    rubik: ['#E07A66', '#F2A65A', '#F4F1EA', '#F0D070', '#6C8BC8', '#7FB58A'].map((c) => mat(c)),
    shirt: { grey: mat('#A9A9B0'), navy: mat('#4F5D80'), red: mat('#C45B57'), hoodie: mat('#575762'), spain: mat('#F3F1EA') },
    key: mat('#2C2C33'), keyTop: mat('#3A3A42'), keyMod: mat('#4A4A52'),
    journal: mat('#4C5A7A'), carbon: mat('#3E3E4A'), bezel: mat('#1E1E22'), bottle: mat('#6C8BC8'), bedframeHi: mat('#AA8B74'),
    ledStrip: themed(flat('#E9E7E2'), 'color', new THREE.Color('#E9E7E2'), new THREE.Color('#FFE6C2')),
    book: mat('#FFFFFF'),
  };
}

// ------------------------------------------------------------------ models ----
// The furniture is modelled in Forma (models/room.models.mjs, built by models/build.mjs into watertight
// GLBs in public/models). A GLB carries positions only, one mesh per solid and one primitive per material,
// named for a key of the palette: normals are recomputed here with a crease angle, so flat faces stay flat
// and sharp edges sharp while round things (bevels, cylinders, cushions) shade smoothly.
const MODELS = ['wallDesk', 'journalCover', 'monitorDesk', 'keyboard', 'ps5', 'dualsense', 'guitar', 'gamingChair', 'gamingChairBack',
  'laptopMacBase', 'laptopMacLid', 'laptopWorkBase', 'laptopWorkLid', 'neonSign', 'picture', 'wallShelves', 'shelfUnit', 'clothesRack',
  'shirt_grey', 'shirt_navy', 'shirt_red', 'shirt_hoodie', 'shirt_spain', 'doorLeaf', 'lightSwitch', 'redTubeMounts', 'lamp', 'lampShade',
  'bed', 'phone', 'meshChair', 'meshChairBack', 'floorBits'];
const CREASE = THREE.MathUtils.degToRad(34);
let GEO = null;
async function loadModels() {
  const loader = new GLTFLoader();
  const base = import.meta.env.BASE_URL;
  const entries = await Promise.all(MODELS.map(async (name) => {
    const gltf = await loader.loadAsync(`${base}models/${name}.glb`);
    const parts = [];
    gltf.scene.traverse((o) => {
      if (!o.isMesh) return;
      parts.push({ geo: toCreasedNormals(o.geometry, CREASE), mat: o.material.name });
    });
    return [name, parts];
  }));
  GEO = Object.fromEntries(entries);
}
/** Puts a Forma model into `parent` (in the parent's frame), each part in its palette material. */
function place(parent, name, { cast = true, receive = true, mats = {} } = {}) {
  const g = new THREE.Group(); g.name = name;
  for (const { geo, mat } of GEO[name]) {
    const material = mats[mat] ?? M[mat] ?? (mat.startsWith('shirt_') ? M.shirt[mat.slice(6)] : null);
    if (!material) throw new Error(`model ${name}: no material '${mat}'`);
    const m = new THREE.Mesh(geo, material);
    m.castShadow = cast; m.receiveShadow = receive;
    g.add(m);
  }
  parent.add(g);
  return g;
}

// ------------------------------------------------------------------ shell ----
function slab(inner, [x0, x1, z0, z1], tex) {
  const sx0 = x0 === 0 ? -2 : x0, sz0 = z0 === 0 ? -2 : z0;
  const t = tex.tiles.clone();
  t.repeat.set((x1 - sx0) / TILE, (z1 - sz0) / TILE); t.offset.set(sx0 / TILE, -z1 / TILE); t.needsUpdate = true;
  const top = mat('#FFFFFF', { map: t });
  box(inner, sx0, x1, sz0, z1, -ROOM.SLAB, 0, [M.slab, M.slab, top, M.slabBottom, M.slab, M.slab], { sharp: true });
}

function skirting(inner, axis, a0, a1) {
  if (axis === 'z') { box(inner, 0, 0.3, a0, a1, 0, 1.0, M.base, { sharp: true }); box(inner, 0, 0.34, a0, a1, 1.0, 1.15, M.baseLip, { sharp: true, cast: false }); }
  else { box(inner, a0, a1, 0, 0.3, 0, 1.0, M.base, { sharp: true }); box(inner, a0, a1, 0, 0.34, 1.0, 1.15, M.baseLip, { sharp: true, cast: false }); }
}

function doorWall(inner, z0, z1, tex, { doorway = false } = {}) {
  const sz0 = z0 === 0 ? -2 : z0;
  const wallBox = (a, b, y0, y1) => box(inner, -2, 0, a, b, y0, y1, M.wall, { sharp: true });
  if (!doorway) { wallBox(sz0, z1, 0, ROOM.H); skirting(inner, 'z', Math.max(0, sz0), z1); return; }
  const d0 = 23.6, d1 = 32.6, dh = 23, A = 0.8;                      // 81 cm x 2.07 m opening
  wallBox(sz0, d0 - A, 0, ROOM.H); wallBox(d1 + A, z1, 0, ROOM.H); wallBox(d0 - A, d1 + A, dh + A, ROOM.H);
  skirting(inner, 'z', sz0, d0 - A); skirting(inner, 'z', d1 + A, z1);
  box(inner, -2, 0.25, d0 - A, d0, 0, dh + A, M.doorFrame, { sharp: true });          // architrave
  box(inner, -2, 0.25, d1, d1 + A, 0, dh + A, M.doorFrame, { sharp: true });
  box(inner, -2, 0.25, d0, d1, dh, dh + A, M.doorFrame, { sharp: true });
  // the lit corridor beyond (dimmer at night: the hall light, not daylight), the threshold, and the door
  // leaf swung back against the corridor wall
  const corridor = flat('#FFFFFF', { map: tex.corridor });
  themed(corridor, 'color', new THREE.Color('#FFFFFF'), new THREE.Color('#5E4E3E'));
  plane(inner, '+x', -1.96, d0, d1, 0, dh, corridor);
  box(inner, -2, 0.1, d0, d1, -0.3, 0.05, M.corridorFloor, { sharp: true, cast: false });
  box(inner, -0.1, 0.1, d0, d1, 0.05, 0.14, M.metal, { sharp: true, cast: false });
  const leaf = hinge(inner, -1.1, 0, d1 - .15, 'y', THREE.MathUtils.degToRad(78));
  place(leaf, 'doorLeaf');
  // a wall switch by the door
  place(inner, 'lightSwitch', { cast: false });
}

function sWall(inner, x0, x1) {
  const sx0 = x0 === 0 ? 0 : x0;             // the corner block belongs to the door wall
  box(inner, sx0, x1, -2, 0, 0, ROOM.H, M.wall, { sharp: true });
  skirting(inner, 'x', sx0, x1);
}

// --------------------------------------------------------------- furniture ----
/**
 * An open laptop. Built in a local frame where the deck runs x = [-w/2, w/2], z = [0, d] with the hinge
 * on the z = 0 edge and the screen facing +z; `yaw` turns the whole thing (pi/2 makes it face +x).
 */
function laptop(g, { x, y, z, yaw = 0, w, d, lid, model, screen, deck = null, tilt = 20, section = null }) {
  const grp = new THREE.Group(); grp.position.set(x, y, z); grp.rotation.y = yaw; g.add(grp);
  place(grp, `${model}Base`);
  if (deck) plane(grp, '+y', .221, -w / 2 + .12, w / 2 - .12, .08, d - .08, flat('#FFFFFF', { map: deck }));
  else { plane(grp, '+y', .221, -w / 2 + .3, w / 2 - .3, .2, d * .6, flat('#1E1E22')); plane(grp, '+y', .221, -w * .22, w * .22, d * .66, d - .15, flat('#3A3A40')); }
  const h = hinge(grp, 0, .22, .06, 'x', -THREE.MathUtils.degToRad(tilt));
  place(h, `${model}Lid`);
  const face = plane(h, '+z', .006, -w / 2 + .14, w / 2 - .14, .14, lid - .14, flat('#FFFFFF', { map: screen }));
  if (section) SCREENS[section] = face;
  // the screen throws a little warm light onto the deck (the main light on the desk at night)
  point(h, 0, lid * .5, .9, '#FFE2C0', 3.2, 6);
  return grp;
}

function wallDesk(inner, tex) {
  const [z0, z1, top] = [0.8, 14.2, 8.5];                              // 49 cm deep, 1.2 m long, 76 cm high
  place(inner, 'wallDesk');                                            // the top, the steel brackets, the mug and the pen
  contact(inner, 0.4, 5.4, z0, z1, .18);
  // MacBook, screen facing into the room (+x), a notebook and pen, a mug
  laptop(inner, { x: 1.1, y: top, z: 7.5, yaw: Math.PI / 2, w: 3.45, d: 2.45, lid: 2.25, model: 'laptopMac', screen: tex.mac, deck: tex.deck, section: 'projects' });
  journal(inner, tex, top);
}

/**
 * The open journal on the wall desk, top of the pages toward the wall: a 35 x 24 cm spread on a navy
 * cover, the crease down the middle. Its pages are the About section.
 */
function journal(inner, tex, top) {
  const g = new THREE.Group(); g.position.set(3.2, top, 3.0); g.rotation.y = Math.PI / 2; inner.add(g);   // local +x = world -z, local -z = world -x
  const W = 3.9, D = 2.7;
  place(g, 'journalCover');                                                                           // the cover and the two page blocks
  SCREENS.about = plane(g, '+y', .205, -W / 2, W / 2, -D / 2, D / 2, flat('#FFFFFF', { map: tex.journal }));
  contact(inner, 1.6, 4.8, .9, 5.1, .16, top + .01);
}

function snoopyPicture(inner, tex) {
  const [z0, z1, y0, y1] = [2.6, 12.6, 12.8, 19.5];                    // 90 x 60 cm canvas, 1.15 m off the floor
  place(inner, 'picture');                                              // the moulded frame and the backing board
  plane(inner, '+x', 0.42, z0 + .35, z1 - .35, y0 + .35, y1 - .35, mat('#FFFFFF', { map: tex.snoopy }));
}

function neonSign(inner, tex) {
  const [z0, z1, y0] = [10.7, 13.7, 8.5];                               // a 27 x 17 cm light box leaning on the wall
  place(inner, 'neonSign');
  // the face: a milky white panel with the line in grey by day; at night the panel lights up amber
  const face = mat('#FFFFFF', { map: tex.neonOff, emissiveMap: tex.neon, emissive: '#FFFFFF', emissiveIntensity: 0 });
  emissive(face, '#FFFFFF', 1.3, { dark: '#17130F' });
  plane(inner, '+x', 0.73, z0 + .2, z1 - .2, y0 + .2, y0 + 1.7, face);
  point(inner, 1.4, y0 + 1.0, 12.2, '#FFC46A', 12, 11);
  glow(inner, 0.9, y0 + .95, 12.2, 2.6, '#FFD48A', .22);
}

/**
 * The line light on the wall: not an S but a snake, an LED line that curls at the head, undulates and
 * trails off, no two bends alike. By day it is what it is made of — a milky white diffuser tube on
 * standoffs. At night it glows a saturated amber (drawn untone-mapped so it stays yellow; an emissive
 * strip under ACES goes white), with a brighter core along the side the camera sees. Four point lights
 * along the curve are the light it actually throws.
 */
function sLight(inner) {
  // tall like the S was (y 12.5 to 24.5, x 0.8 to 6.8): a curl at the head, then four bends of unequal reach down the wall
  const ctrl = [[0.42, 0.11], [0.58, 0.03], [0.76, 0.10], [0.74, 0.24], [0.56, 0.28], [0.34, 0.30], [0.16, 0.40], [0.22, 0.52],
    [0.50, 0.58], [0.78, 0.64], [0.84, 0.76], [0.66, 0.86], [0.40, 0.90], [0.20, 0.97], [0.08, 1.0]];
  const pts = ctrl.map(([u, w]) => v(0.8 + u * 6.0, 24.5 - w * 12.0, 0.55));
  const led = (glowColor) => {
    const m = mat('#F4F2EE');
    return emissive(m, glowColor, 1, { dark: '#0A0702', opacity: .8 });
  };
  const amber = led('#FFAE1E'), core = led('#FFE59A');
  const { curve } = tube(inner, pts, 0.17, amber, { seg: 260, radial: 12, cast: false });
  tube(inner, pts.map((p) => v(p.x + .03, p.y + .02, p.z + .1)), 0.075, core, { seg: 260, radial: 8, cast: false });
  for (const t of [0, 1]) { const p = curve.getPoint(t); sphere(inner, p.x, p.y, p.z, 0.17, amber, { cast: false, seg: 12 }); }
  for (const t of [0.07, 0.3, 0.52, 0.74, 0.95]) { const p = curve.getPoint(t); rodZ(inner, 0, p.z, p.x, p.y, 0.06, M.metal, { cast: false, seg: 8 }); }
  for (const t of [0.12, 0.4, 0.65, 0.9]) { const p = curve.getPoint(t); point(inner, p.x, p.y, 1.7, '#FFB236', 15, 22); }
  for (const t of [0.08, 0.26, 0.44, 0.62, 0.8, 0.96]) { const p = curve.getPoint(t); glow(inner, p.x, p.y, p.z + .4, 2.4, '#FFB030', .14); }
}

function monitorDesk(inner, tex) {
  const [x0, x1, z0, z1, top] = [5.2, 21.2, 0.4, 8.2, 8.5];            // 1.44 m x 70 cm gaming desk
  place(inner, 'monitorDesk');                                         // the top, the frame, the T legs, the riser, the monitor, the mouse, the strip and the cables
  contact(inner, x0, x1, z0, z1, .2);
  // laptop on a riser, left
  laptop(inner, { x: 7.75, y: top + 1.0, z: 2.0, w: 3.5, d: 2.4, lid: 2.3, model: 'laptopWork', screen: tex.code, section: 'work' });
  // the monitor (27", landscape, on a low stand), and the keyboard in front of it
  const mx = 13.5;
  SCREENS.skills = plane(inner, '+z', 3.56, mx - 3.45, mx + 3.45, top + 1.4, top + 5.25, flat('#FFFFFF', { map: tex.dev }));
  point(inner, mx, top + 3.3, 5.6, '#FFDDB0', 9, 13);                                             // the monitor lights the desk and him
  place(inner, 'keyboard');
  place(inner, 'ps5');
  place(inner, 'dualsense');
  contact(inner, 18.3, 20.5, 1.6, 3.8, .22, top + .01);
  contact(inner, 18.2, 20.4, 4.9, 6.9, .2, top + .01);
}





function guitar(inner) {
  place(inner, 'guitar');                                              // hangs above the monitor, 1 m long
}

function gamingChairWithMihir(inner) {
  const cx = 13.2, cz = 12.4;                                          // faces the monitor (-z); the camera sees his back
  place(inner, 'gamingChair');                                         // five-star base on casters, gas lift, bucket seat, armrests
  const back = hinge(inner, cx, 5.2, cz + 2.3, 'x', .1);                                       // backrest, leaning back a touch
  place(back, 'gamingChairBack');                                                              // with its wings, headrest and lumbar pillows
  // Mihir, at the proportions of a 1.75 m man of a stocky build: seat 51 cm; hips 36 cm wide; 53 cm across
  // the shoulders; a 20 x 23 cm head on a thick neck; sitting height 91 cm. He faces the monitor (-z); the
  // camera sees his back and right side. `torso` and `head` are groups so he can look back. The arms are
  // solved every pose from the shoulders (which turn with the torso) to the hands, which stay on the keys.
  const torso = new THREE.Group(); torso.position.set(cx, 0, cz + .5); inner.add(torso);
  sphere(torso, 0, 6.55, .15, 1, M.jeans, { scale: [2.0, .95, 1.45], seg: 28 });                 // hips, on the seat
  loft(torso, [                                                                                   // the jersey: hem over the hips, waist, chest, the slope of the shoulders into the collar
    { y: 6.45, w: 2.08, d: 1.5, z: .12 }, { y: 7.3, w: 1.98, d: 1.34, z: .06 }, { y: 8.5, w: 1.9, d: 1.26 },
    { y: 9.8, w: 2.04, d: 1.3 }, { y: 11.0, w: 2.3, d: 1.38 }, { y: 11.9, w: 2.42, d: 1.32 },
    { y: 12.45, w: 1.95, d: 1.1 }, { y: 12.9, w: 1.05, d: .86, z: -.04 }, { y: 13.1, w: .8, d: .74, z: -.04 },
  ], M.jersey);
  const SH = [2.28, 12.05, .05];                                                                  // the shoulder joint (torso-local, mirrored in x)
  for (const sx of [-1, 1]) {
    sphere(torso, sx * SH[0], SH[1], SH[2], .68, M.jersey, { scale: [1, .95, .95], seg: 22 });    // deltoid under the sleeve cap
    sphere(torso, sx * SH[0], SH[1], SH[2], .70, M.maroon, { scale: [1, .95, .95], seg: 22, thetaLength: .75, cast: false });   // the maroon trim over it
  }
  cyl(torso, 0, -.04, .86, 12.95, 13.25, M.maroon, { rTop: .8 });                                 // collar
  cyl(torso, 0, -.04, .74, 12.5, 13.75, M.skin);                                                  // neck
  // legs: thighs level to the knees under the desk edge, shins down to the trainers, jeans to the shoe
  for (const sx of [-1, 1]) {
    const hip = v(cx + sx * 1.0, 6.5, cz + .6), knee = v(cx + sx * 1.25, 6.3, cz - 4.4), ankle = v(cx + sx * 1.3, 1.05, cz - 4.1);
    limb(inner, hip, knee, .9, M.jeans, { rb: .74 });
    sphere(inner, knee.x, knee.y, knee.z, .76, M.jeans, { seg: 18 });
    limb(inner, knee, ankle, .7, M.jeans, { rb: .5 });
    const shoe = new THREE.Group(); shoe.position.set(ankle.x, 0, ankle.z); inner.add(shoe);      // trainer: heel behind the ankle, toe 25 cm forward
    box(shoe, -.62, .62, -2.25, .85, .3, 1.1, M.white, { r: .34 });
    box(shoe, -.64, .64, -2.3, .9, 0, .32, M.darkm, { r: .12, cast: false });
    box(shoe, -.3, .3, -1.6, -.1, 1.1, 1.17, M.maroon, { sharp: true, cast: false });
  }
  // arms: upper arm (sleeve, cuff, skin, elbow) and forearm (to the wrist) as groups aimed by solveArms;
  // the hands are fixed on the keyboard: palms behind its near edge, fingers on the home row, thumbs in
  const L1 = 3.85, L2 = 3.2, arms = [];
  for (const sx of [-1, 1]) {
    const upper = new THREE.Group(); inner.add(upper);
    cyl(upper, 0, 0, .6, 0, L1 * .52, M.jersey, { rTop: .56 });
    cyl(upper, 0, 0, .58, L1 * .52 - .18, L1 * .52 + .04, M.maroon, { cast: false });
    cyl(upper, 0, 0, .55, L1 * .52, L1, M.skin, { rTop: .48 });
    sphere(upper, 0, L1, 0, .5, M.skin, { seg: 18 });
    const fore = new THREE.Group(); inner.add(fore);
    cyl(fore, 0, 0, .49, 0, L2, M.skin, { rTop: .4 });
    sphere(fore, 0, L2, 0, .4, M.skin, { seg: 16 });
    const wrist = v(cx + sx * 1.15, 9.4, 7.9);
    sphere(inner, wrist.x - sx * .05, wrist.y - .12, wrist.z - .68, 1, M.skin, { scale: [.5, .2, .62], seg: 18 });   // palm: 9 x 4 x 11 cm
    for (let i = 0; i < 4; i++) {
      const fx = wrist.x - sx * .05 + (i - 1.5) * .25, k = v(fx, 9.26, 6.68), t = v(fx + (i - 1.5) * .02, 8.98, 6.1);
      limb(inner, k, t, .115, M.skin, { rb: .1 });
    }
    limb(inner, v(wrist.x - sx * .42, 9.28, 7.4), v(wrist.x - sx * .88, 9.03, 6.95), .13, M.skin, { rb: .11 });   // thumb, toward the middle
    arms.push({ upper, fore, shoulder: v(sx * SH[0], SH[1], SH[2]), wrist, pole: v(sx * .55, -1, .25).normalize() });
  }
  const _s = new THREE.Vector3(), _u = new THREE.Vector3(), _p = new THREE.Vector3(), _e = new THREE.Vector3(), _f = new THREE.Vector3();
  /** Two-bone solve per arm: shoulder (moves with the torso) to wrist (fixed), elbow bent down and out. */
  function solveArms() {
    torso.updateMatrix();
    for (const a of arms) {
      _s.copy(a.shoulder).applyMatrix4(torso.matrix);
      _u.subVectors(a.wrist, _s);
      const d = Math.min(_u.length(), L1 + L2 - .02); _u.normalize();
      const cosA = clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1), sinA = Math.sqrt(1 - cosA * cosA);
      _p.copy(a.pole).addScaledVector(_u, -a.pole.dot(_u)).normalize();
      _e.copy(_s).addScaledVector(_u, L1 * cosA).addScaledVector(_p, L1 * sinA);
      a.upper.position.copy(_s); a.upper.quaternion.setFromUnitVectors(UP, _f.subVectors(_e, _s).normalize());
      _f.subVectors(a.wrist, _e); const fl = _f.length();
      a.fore.position.copy(_e); a.fore.quaternion.setFromUnitVectors(UP, _f.normalize()); a.fore.scale.set(1, fl / L2, 1);
    }
  }
  solveArms();
  // head group, hinged at the top of the neck; the face is on the -z side. 20 wide x 23 tall x 21 deep.
  const head = new THREE.Group(); head.position.set(cx, 13.6, cz + .45); head.rotation.order = 'YXZ'; inner.add(head);
  const hy = 1.08, HR = 1.12, HS = [1, 1.14, 1.05];
  sphere(head, 0, hy, 0, HR, M.skin, { scale: HS, seg: 40 });
  for (const sx of [-1, 1]) sphere(head, sx * 1.1, hy - .02, -.02, .32, M.skin, { seg: 14, scale: [.42, 1, .78] });    // ears
  for (const sx of [-1, 1]) {
    sphere(head, sx * .42, hy + .1, -1.0, .15, M.eyeWhite, { seg: 14, scale: [1, .8, .7] });
    sphere(head, sx * .42, hy + .1, -1.1, .075, M.iris, { seg: 12 });
    limb(head, v(sx * .18, hy + .5, -1.06), v(sx * .74, hy + .46, -.9), .07, M.hair, { rb: .05, cast: false });     // thick brow, above the frame
    // round frames in translucent grey, a faint lens, the temple back to the ear
    const rim = ring(head, sx * .47, hy + .09, -1.2, .33, .032, M.rim, { axis: 'z', seg: 40, cast: false }); rim.scale.set(1, .94, 1);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(.31, 32), M.lens); lens.position.set(sx * .47, hy + .09, -1.2); lens.scale.set(1, .94, 1); head.add(lens);
    limb(head, v(sx * .8, hy + .12, -1.17), v(sx * 1.12, hy + .16, -.2), .03, M.rim, { cast: false });
  }
  rodX(head, -.15, .15, hy + .14, -1.22, .03, M.rim, { cast: false });                                                 // bridge
  limb(head, v(0, hy + .12, -1.12), v(0, hy - .2, -1.3), .1, M.skinShade, { rb: .14, cast: false });                  // nose
  // the beard: short and full, following the jaw; up the cheeks to the cheekbone line at the sides, below
  // the mouth at the front; the moustache joins it at the corners
  const FRONT = Math.PI * 1.5, BR = HR + .045;                                                                         // phi of the -z face
  sphere(head, 0, hy, 0, BR, M.beard, { scale: HS, seg: 40, phiStart: FRONT - .78, phiLength: 1.56, thetaStart: 2.0, thetaLength: .82, cast: false });
  for (const s of [-1, 1]) sphere(head, 0, hy, 0, BR, M.beard, { scale: HS, seg: 24, phiStart: FRONT + (s > 0 ? .62 : -1.72), phiLength: 1.1, thetaStart: 1.72, thetaLength: 1.0, cast: false });
  for (const s of [-1, 1]) limb(head, v(0, hy - .3, -1.17), v(s * .4, hy - .42, -1.06), .09, M.beard, { rb: .07, cast: false });
  limb(head, v(-.2, hy - .46, -1.13), v(.2, hy - .46, -1.13), .03, M.lip, { cast: false });
  // the hair: a wolf cut. A close cap tilted to sit high on the forehead and low on the nape; the top
  // textured with layered clumps that run from the crown out; a fringe falling over the forehead; pieces
  // over the ears; and the shag at the back, longer layers tapering down the nape to the collar.
  const HC = v(0, hy + .08, .08), TILT = .48, CAP = 1.72;
  const capGeo = new THREE.SphereGeometry(HR + .09, 40, 28, 0, Math.PI * 2, 0, CAP); capGeo.rotateX(TILT);
  const cap = new THREE.Mesh(capGeo, M.hair); cap.position.copy(HC); cap.scale.set(...HS); cap.castShadow = cap.receiveShadow = true; head.add(cap);
  const clumps = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 7), M.hair, 120);
  clumps.castShadow = clumps.receiveShadow = true; head.add(clumps);
  const rnd = seeded(23), pole = v(0, Math.cos(TILT), Math.sin(TILT)), crown = v(0, .8, .6).normalize();
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), qz = new THREE.Quaternion(), scl = new THREE.Vector3(), nrm = new THREE.Vector3(), flow = new THREE.Vector3(), side = new THREE.Vector3();
  let n = 0;
  for (let i = 0; i < 300 && n < 120; i++) {
    const yy = 1 - (i + .5) / 300 * 2, rr = Math.sqrt(1 - yy * yy), ph = i * 2.399963;
    const d = v(Math.cos(ph) * rr, yy, Math.sin(ph) * rr);
    if (d.angleTo(pole) > CAP * .95) continue;
    nrm.set(d.x / HS[0], d.y / HS[1], d.z / HS[2]).normalize();
    flow.subVectors(d, crown); flow.addScaledVector(nrm, -flow.dot(nrm));
    if (flow.lengthSq() < 1e-4) continue;
    flow.normalize(); side.crossVectors(flow, nrm).normalize();
    q.setFromRotationMatrix(m4.makeBasis(side, flow, nrm)).multiply(qz.setFromAxisAngle(new THREE.Vector3(0, 0, 1), (rnd() - .5) * .9));
    const p = v(d.x * HS[0], d.y * HS[1], d.z * HS[2]).multiplyScalar(HR + .1).add(HC);
    clumps.setMatrixAt(n++, m4.compose(p, q, scl.set(.17 + rnd() * .08, .34 + rnd() * .22, .12 + rnd() * .06)));
  }
  clumps.count = n; clumps.instanceMatrix.needsUpdate = true;
  const zf = (x, dy) => -1.176 * Math.sqrt(Math.max(0, 1 - (x / 1.12) ** 2 - (dy / 1.28) ** 2));                     // the face surface
  for (const [x0, len, dx] of [[-.62, .36, -.12], [-.38, .64, -.08], [-.14, .74, -.03], [.1, .5, .06], [.34, .66, .1], [.56, .4, .15]])     // the fringe, uneven
    limb(head, v(x0, hy + .62, zf(x0, .62) + .04), v(x0 + dx, hy + .62 - len, zf(x0 + dx, .62 - len) + .12), .11, M.hair, { rb: .07, cast: false });
  for (const sx of [-1, 1]) for (const [dz, len] of [[-.42, .6], [-.1, .7], [.2, .55]])                                   // over the ears
    limb(head, v(sx * 1.02, hy + .3, dz), v(sx * 1.2, hy + .3 - len, dz + .02), .13, M.hair, { rb: .08, cast: false });
  for (const [x, len, z] of [[-.9, .9, .62], [-.62, 1.15, .82], [-.32, 1.35, .95], [0, 1.45, 1.0], [.3, 1.35, .95], [.6, 1.2, .82], [.88, .95, .62]])   // the nape, long
    limb(head, v(x, hy - .45, z + .12), v(x * 1.05, hy - .45 - len, .88), .2, M.hair, { rb: .09 });
  for (const [x, len, z] of [[-.78, .62, .74], [-.42, .78, .96], [0, .85, 1.04], [.42, .78, .96], [.78, .62, .74]])      // the layer over it
    limb(head, v(x, hy - .22, z + .16), v(x * 1.05, hy - .22 - len, z + .06), .18, M.hair, { rb: .1, cast: false });
  contact(inner, cx - 2.6, cx + 2.6, cz - 2.6, cz + 2.6, .16);
  return { head, torso, solveArms, at: v(cx, 14.65, cz + .45) };
}

// ---------------------------------------------------------------- the rack ----
function wallShelves(inner) {
  place(inner, 'wallShelves');                                                                            // two floating shelves, the plant, the frame, the candle, the jar
  const [c0, cs] = [23.5, .9];                                                                            // Rubik's cube
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) {
    if (i && j && k && i < 2 && j < 2 && k < 2) continue;
    const m = [M.rubik[(i + j) % 6], M.rubik[(j + k + 2) % 6], M.rubik[(i * 2 + k) % 6], M.rubik[(i + k + 3) % 6], M.rubik[(i + j * 2 + 1) % 6], M.rubik[(j + 4) % 6]];
    box(inner, c0 + i * cs / 3, c0 + (i + 1) * cs / 3 - .03, 0.6 + k * cs / 3, 0.6 + (k + 1) * cs / 3 - .03, 17.0 + j * cs / 3, 17.0 + (j + 1) * cs / 3 - .03, m, { r: .03, cast: false });
  }
  sphere(inner, 24.0, 24.45, 1.1, .12, M.flame, { cast: false, seg: 8 });                                   // lit at night only
  point(inner, 24.0, 24.7, 1.3, '#FFA040', 3.5, 9);                                                        // the candle
  glow(inner, 24.0, 24.5, 1.4, 1.2, '#FFB060', .12);
}

function shelfUnit(inner) {
  const [x0, x1, z0, z1] = [23.0, 28.6, 0.8, 6.2];                                                       // 50 x 49 cm, 1.2 m
  place(inner, 'shelfUnit');                                                                              // back, sides, shelves, a box on two tiers
  contact(inner, x0, x1, z0, z1, .26);
  const books = instanced(inner, new THREE.BoxGeometry(1, 1, 1), M.book, 14);
  const rnd = seeded(5), pal = ['#C8302F', '#2E3A5E', '#E0B452', '#4F79B8', '#7E9C8A', '#F2F0EA', '#9C8AB8', '#D96A5A', '#2A2A30'];
  let bx = x0 + .7;
  for (let i = 0; i < 14 && bx < x1 - 1.0; i++) {
    const w = .3 + rnd() * .35, h = 2.3 + rnd() * 1.1, d = 1.7 + rnd() * .4;
    books.place(bx + w / 2, 9.3 + h / 2, z1 - .5 - d / 2, w, h, d, pal[Math.floor(rnd() * pal.length)]);
    bx += w + .04;
  }
  books.done();
  box(inner, x0 + .9, x1 - .9, z0 + 1.0, z1 - .8, .6, 3.6, M.weave, { r: .25 });                          // woven basket, bottom
}

function clothesRack(inner) {
  const [zb, rodY] = [5.6, 17.8];                                                                         // 90 cm rail at 1.6 m
  place(inner, 'clothesRack');                                                                            // the stands, the rail, the low bar, five hangers
  ['grey', 'navy', 'red', 'hoodie', 'spain'].forEach((kind, i) => {
    const g = place(inner, `shirt_${kind}`);                                                              // hangs in the plane x = const, faces +x
    g.position.set(31.9 + i * 1.9, rodY - 8.5, zb);
  });
}

function footballBall(inner, tex) {
  const b = sphere(inner, 29.5, 1.22, 11.5, 1.22, mat('#FFFFFF', { map: tex.ball }), { seg: 56 });
  b.rotation.set(.4, .6, .2);
  contact(inner, 28.4, 30.6, 10.4, 12.6, .3);
}

// ---------------------------------------------------------------- the door ----
/** A column of 10 x 13 cm photo prints beside the door, stuck up by hand so each sits a little off true. */
function collage(inner, zc, yc, tex, seed) {
  const rnd = seeded(seed);
  let i = 0;
  for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++, i++) {
    const z = zc + (c - 1) * 1.55 + (rnd() - .5) * .3, y = yc + (1.5 - r) * 1.95 + (rnd() - .5) * .3;
    const m = plane(inner, '+x', 0.06 + (i % 3) * .004, z - .55, z + .55, y - .72, y + .72, mat('#FFFFFF', { map: tex.photos[(i + seed) % 12] }));
    m.rotation.x = (rnd() - .5) * .14;
  }
}

function redTube(inner) {
  const y = 25.6, x = 0.75;                                                                               // 1.5 m red LED tube over the door
  // a milky diffuser tube by day; at night it is the red light over the door
  const tubeMat = emissive(mat('#F4F1EC'), '#FF4A22', 2.2, { dark: '#5A2A20', opacity: .8 });
  rodZ(inner, 17.4, 34.0, x, y, .3, tubeMat, { cast: false });
  place(inner, 'redTubeMounts', { cast: false });                                                         // end caps and wall brackets
  // the tube is a line source: three points along it stand in for it
  for (const z of [20.2, 25.7, 31.2]) point(inner, 2.4, y - .3, z, '#FF5A2A', 24, 30);
  for (const z of [19.5, 25.7, 31.9]) glow(inner, 1.4, y, z, 7, '#FF6A3A', .12);
}

function lamp(inner) {
  const [x0, x1, z0, z1] = [0.9, 4.9, 39.6, 43.6];                                                        // shelf lamp, 36 cm square, 2 m
  place(inner, 'lamp');                                                                                   // the frame, three shelves, the speaker, a plant, the stem and the shade's rims
  contact(inner, x0, x1, z0, z1, .3);
  const books = instanced(inner, new THREE.BoxGeometry(1, 1, 1), M.book, 7);
  const pal = ['#C8302F', '#4F79B8', '#E0B452', '#2A2A30', '#7E9C8A', '#F2F0EA', '#9C8AB8'];
  let bx = x0 + .6;
  for (let i = 0; i < 7; i++) { const w = .35 + (i % 3) * .12, h = 2.2 + (i % 4) * .3; books.place(bx + w / 2, 1.0 + h / 2, z0 + 2.0, w, h, 2.6, pal[i]); bx += w + .05; }
  books.done();
  // the drum shade with a bulb inside: the one light that really lights this corner
  const cxl = (x0 + x1) / 2, czl = (z0 + z1) / 2;
  place(inner, 'lampShade', { cast: false, receive: false });
  sphere(inner, cxl, 19.6, czl, .55, M.bulb, { cast: false, seg: 16 });
  // the bulb: a spot down through the open bottom of the shade (this one casts shadows: the shelf frame
  // and whatever stands near it draw on the floor and the wall), a spot up through the open top, and a
  // dimmer all-round point for what comes through the fabric. All of it off by day.
  const down = new THREE.SpotLight('#FFB85A', 0, 70, 1.25, .55, 2);
  down.position.set(cxl, 19.4, czl); down.target.position.set(cxl, 0, czl);
  down.castShadow = true; down.shadow.mapSize.set(1024, 1024); down.shadow.bias = -.003; down.shadow.normalBias = .04;
  down.shadow.camera.near = 2; down.shadow.camera.far = 60;
  themed(down, 'intensity', 0, 420 * LIGHT);
  inner.add(down, down.target);
  const up = new THREE.SpotLight('#FFC070', 0, 40, 1.1, .6, 2);
  up.position.set(cxl, 19.8, czl); up.target.position.set(cxl, 40, czl);
  themed(up, 'intensity', 0, 160 * LIGHT);
  inner.add(up, up.target);
  point(inner, cxl, 19.6, czl, '#FFB85A', 90, 40);
  glow(inner, cxl, 19.6, czl, 7, '#FFC46A', .2);
}

function roundRug(inner, tex) {
  const m = new THREE.Mesh(new THREE.CircleGeometry(4.2, 64), mat('#FFFFFF', { map: tex.rug, transparent: true }));
  m.rotation.x = -Math.PI / 2; m.position.set(7.8, 0.05, 27.0); m.receiveShadow = true; inner.add(m);
}

// ----------------------------------------------------------------- the bed ----
function bed(inner, tex) {
  const [x0, x1, z0, z1] = [14.0, 38.0, 29.0, 44.0];                                                      // 2.16 x 1.35 m
  place(inner, 'bed');                                                                                    // frame on legs, slatted headboard, mattress, the blanket, two pillows
  contact(inner, x0, x1, z0, z1, .3);
  // his phone, face up on the pillow by the headboard, screen lit
  const g = new THREE.Group(); g.position.set(18.4, 6.8, 32.6); g.rotation.y = -.22; inner.add(g);
  place(g, 'phone');
  SCREENS.contact = plane(g, '+y', .205, -.7, .7, -1.5, 1.5, flat('#FFFFFF', { map: tex.phone }));
  point(g, 0, .8, 0, '#FFD9A8', 4.0, 7);
}

function meshChair(inner) {
  const cx = 31.0, cz = 20.6;                                                                             // faces the desks (-z); the camera sees its back
  place(inner, 'meshChair');                                                                              // base, gas lift, seat, armrests
  const back = hinge(inner, cx, 5.0, cz + 2.0, 'x', .12);
  place(back, 'meshChairBack');                                                                           // the mesh in its frame, the lumbar bar, the headrest
  contact(inner, cx - 2.4, cx + 2.4, cz - 2.4, cz + 2.4, .18);
}

function floorBits(inner) {
  place(inner, 'floorBits');                                                                              // slippers, the backpack, the water bottle
  contact(inner, 39.6, 42.0, 29.6, 31.4, .3);
}

// --------------------------------------------------------------- the window ----
// The sun enters only through the window: a shadow-only front wall (never drawn, never picked) with the
// window cut out of it, built from four strips around the hole plus a mullion and a transom, so the light
// on the floor has the shape of the window.
let win = null;
function windowWall(inner) {
  const m = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide });
  const strip = () => {
    const s = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), m);
    s.castShadow = true; s.receiveShadow = false; s.frustumCulled = false; s.userData.noPick = true;
    inner.add(s);
    return s;
  };
  win = { strips: [strip(), strip(), strip(), strip()], bars: [strip(), strip()] };
  setWindow(0);
}

/** Lays out the window wall: g = 0 is the wall with its window, g = 1 no wall at all. */
function setWindow(g) {
  if (!win) return;
  const { x0, x1, y0, y1 } = WINDOW;
  const z = WINDOW.z + 0.6;                                          // just outside the slab and wall faces at 44, so they never z-fight with it
  const E = 120;                                                     // the wall's reach: no sun ray to the room gets round it
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const hw = (x1 - x0) / 2 + g * E, hh = (y1 - y0) / 2 + g * E;
  const place = (s, xa, xb, ya, yb) => { s.position.set((xa + xb) / 2, (ya + yb) / 2, z); s.scale.set(Math.max(0.001, xb - xa), Math.max(0.001, yb - ya), 1); };
  const [L, R, T, B] = win.strips;
  place(L, cx - E, cx - hw, cy - E, cy + E);
  place(R, cx + hw, cx + E, cy - E, cy + E);
  place(T, cx - hw, cx + hw, cy + hh, cy + E);
  place(B, cx - hw, cx + hw, cy - E, cy - hh);
  const t = 0.3 * (1 - g);                                           // the glazing bars thin out as the wall goes
  place(win.bars[0], cx - t, cx + t, cy - hh, cy + hh);
  const ty = y0 + (y1 - y0) * .64;
  place(win.bars[1], cx - hw, cx + hw, ty - t, ty + t);
}

// ------------------------------------------------------------------ build ----
const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r()));

/** Builds the room a piece at a time, yielding a frame between pieces so the page stays responsive while it does. */
/**
 * Runs a builder and records the world bounds of what it added (dev only: lets a test compare the room
 * object by object against an earlier build).
 */
export const BUILT = {};
function track(name, parent, fn) {
  const before = new Set(parent.children);
  const r = fn();
  if (import.meta.env.DEV) {
    parent.updateMatrixWorld(true);
    const b = new THREE.Box3();
    for (const c of parent.children) if (!before.has(c)) c.traverse((o) => { if (o.isMesh && !o.userData.noPick) b.union(new THREE.Box3().setFromObject(o)); });
    BUILT[name] = b.isEmpty() ? null : [b.min.toArray(), b.max.toArray()].map((v) => v.map((n) => +n.toFixed(2)));
  }
  return r;
}

export async function buildRoom(scene) {
  const tex = {
    tiles: T.tiles(), weave: T.weave(), mac: T.macScreen(), deck: T.macDeck(), code: T.codeScreen(), dev: T.devScreen(), phone: T.phoneScreen(),
    snoopy: T.snoopyPrint(), neon: T.neonSign(), neonOff: T.neonSign(true), rug: T.rug(), ball: T.football(), corridor: T.corridor(),
    photos: Array.from({ length: 12 }, (_, i) => T.photoPrint(i)), journal: T.journal(),
  };
  M = materials(tex);
  await loadModels();
  await nextFrame();
  const pieces = {};
  for (const name of Object.keys(PIECES)) {
    const rect = PIECES[name].rect;
    const [x0, x1, z0, z1] = rect;
    const g = new THREE.Group(); g.name = name;
    const centre = new THREE.Vector3((x0 + x1) / 2, 0, (z0 + z1) / 2);
    g.position.copy(centre);
    const inner = new THREE.Group(); inner.position.copy(centre).negate(); g.add(inner);
    slab(inner, rect, tex);
    pieces[name] = { name, rect, centre, g, inner, lift: 0, liftGoal: 0 };
    scene.add(g);
  }
  const P = pieces;
  // the corner
  track('doorWall_0_17_tex', P.battle.inner, () => doorWall(P.battle.inner, 0, 17, tex));
  track('sWall_0_22', P.battle.inner, () => sWall(P.battle.inner, 0, 22));
  track('snoopyPicture', P.battle.inner, () => snoopyPicture(P.battle.inner, tex));
  track('neonSign', P.battle.inner, () => neonSign(P.battle.inner, tex));
  track('wallDesk', P.battle.inner, () => wallDesk(P.battle.inner, tex));
  track('sLight', P.battle.inner, () => sLight(P.battle.inner));
  track('monitorDesk', P.battle.inner, () => monitorDesk(P.battle.inner, tex));
  track('guitar', P.battle.inner, () => guitar(P.battle.inner));
  const figure = track('gamingChairWithMihir', P.battle.inner, () => gamingChairWithMihir(P.battle.inner));
  await nextFrame();
  // the rack
  track('sWall_22_44', P.rack.inner, () => sWall(P.rack.inner, 22, 44));
  track('wallShelves', P.rack.inner, () => wallShelves(P.rack.inner));
  track('shelfUnit', P.rack.inner, () => shelfUnit(P.rack.inner));
  track('clothesRack', P.rack.inner, () => clothesRack(P.rack.inner));
  track('footballBall', P.rack.inner, () => footballBall(P.rack.inner, tex));
  await nextFrame();
  // the door
  track('doorWall_17_44_tex_doorway_true', P.door.inner, () => doorWall(P.door.inner, 17, 44, tex, { doorway: true }));
  track('collage_20_0_19_5_tex_0', P.door.inner, () => collage(P.door.inner, 20.0, 19.5, tex, 0));
  track('collage_37_8_19_5_tex_4', P.door.inner, () => collage(P.door.inner, 37.8, 19.5, tex, 4));
  track('redTube', P.door.inner, () => redTube(P.door.inner));
  track('lamp', P.door.inner, () => lamp(P.door.inner));
  track('roundRug', P.door.inner, () => roundRug(P.door.inner, tex));
  await nextFrame();
  // the bed
  track('bed', P.bed.inner, () => bed(P.bed.inner, tex));
  track('meshChair', P.bed.inner, () => meshChair(P.bed.inner));
  track('floorBits', P.bed.inner, () => floorBits(P.bed.inner));
  windowWall(P.door.inner);

  return { pieces, figure };
}
