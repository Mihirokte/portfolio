// room.models.mjs — every piece of furniture in the room, modelled for Forma.
// Coordinates are the room's own (see src/scene/room.js: Y up, 1 unit = 9 cm, x along the S wall, z along
// the door wall). A model written in absolute room coordinates loads straight into place; the few that
// move (laptop lids, the chair backs) are written in the local frame their group uses in room.js.
// Material names are keys of the room's palette (M in room.js), which supplies the real colours.
import { model } from './kit.mjs';
import figure from './figure.models.mjs';

const TOP = 8.5;                                   // desk height (76 cm)
const models = [];
const def = (name, build) => models.push({ name, build: () => { const m = model(name); build(m); return m.script(); } });

// -------------------------------------------------------------------- the corner ----
def('wallDesk', (m) => {
  const [z0, z1] = [0.8, 14.2];
  // the top: a slab with a rounded front lip
  m.box(0, 5.4, z0, z1, TOP - .45, TOP, 'deskBlack', { r: .45, segs: 4, edges: 'vertical', ops: ['bevel(top_rim, .12, segs=3)', 'bevel(bottom_rim, .06, segs=2)'] });
  // two steel gusset brackets under it, one each end
  for (const bz of [2.0, 12.4]) {
    m.slab([[0.3, TOP - 5.3], [0.78, TOP - 5.3], [4.7, TOP - .9], [4.7, TOP - .45], [0.3, TOP - .45]], bz, .4, 'black', { r: .05 });
    m.box(0.02, 0.32, bz - .3, bz + .7, TOP - 5.5, TOP - .45, 'black', { r: .06 });     // wall plate
  }
  // the mug, with its handle
  m.lathe(4.3, 11.3, TOP, [[0, 0], [.42, 0], [.46, .06], [.48, 1.0], [.4, 1.0], [.38, .12], [0, .12]], 'white', { segs: 36 });
  m.raw(`arc_tube(center=(0,0,0), rx=.26, rz=.28, start=-80, end=80, r=.07) | rot(0,0,-90) | move(4.3,-11.74,${TOP + .52})`, 'white');
  // the pen beside the journal
  m.rod([1.3, TOP + .09, 4.95], [3.7, TOP + .09, 4.95], .09, 'black');
});

def('journalCover', (m) => {
  // in the journal's local frame (room.js): x across the spread, z top to bottom, y up from the desk
  const W = 3.9, D = 2.7;
  m.box(-W / 2 - .12, W / 2 + .12, -D / 2 - .12, D / 2 + .12, 0, .06, 'journal', { r: .03 });
  m.box(-W / 2, -.03, -D / 2, D / 2, .05, .2, 'pillow', { r: .05 });
  m.box(.03, W / 2, -D / 2, D / 2, .05, .2, 'pillow', { r: .05 });
});

def('monitorDesk', (m) => {
  const [x0, x1, z0, z1] = [5.2, 21.2, 0.4, 8.2];
  m.box(x0, x1, z0, z1, TOP - .42, TOP, 'carbon', { r: .7, segs: 5, edges: 'vertical', ops: ['bevel(top_rim, .12, segs=3)', 'bevel(bottom_rim, .06, segs=2)'] });
  m.box(x0 + .5, x1 - .5, z0 + .5, z1 - .5, TOP - .9, TOP - .5, 'black', { r: .06 });          // frame under the top
  for (const lx of [x0 + .6, x1 - 1.3]) {
    m.box(lx, lx + .7, 3.95, 4.65, 0.4, TOP - .9, 'black', { r: .1, edges: 'vertical' });        // the column
    // the foot: a long tapered bar, thicker in the middle, on two small pads
    m.loft([[0, [[lx - .1, z0 + .7], [lx + .8, z0 + .7], [lx + .8, z1 - .7], [lx - .1, z1 - .7]]],
      [.55, [[lx + .05, z0 + 1.2], [lx + .65, z0 + 1.2], [lx + .65, z1 - 1.2], [lx + .05, z1 - 1.2]]]], 'black', { segs: 8 });
    for (const pz of [z0 + .9, z1 - .9]) m.cyl(lx + .35, pz, .28, -.0, .1, 'darkm', { segs: 16 });
    m.box(lx - .05, lx + .75, z0 + .9, z1 - .9, TOP - 1.1, TOP - .9, 'black', { r: .05 });       // the arm under the top
  }
  m.box(x0 + 1.3, x1 - 1.3, z0 + 1.0, z0 + 1.5, 1.9, 2.4, 'black', { r: .1 });                    // cross brace
  // the riser under the work laptop
  m.box(5.9, 9.6, 1.4, 4.6, TOP, TOP + 1.0, 'darkm', { r: .14, segs: 3 });
  // the monitor: an oval foot, a neck, the panel with a thin bezel, the back housing
  m.loft([[TOP, ellipse(13.5, 4.5, 1.8, 1.1, 24)], [TOP + .22, ellipse(13.5, 4.5, 1.7, 1.0, 24)]], 'black', { segs: 24 });
  m.box(13.05, 13.95, 3.85, 4.55, TOP + .2, TOP + 2.2, 'black', { r: .2, edges: 'vertical' });
  m.box(13.5 - 3.65, 13.5 + 3.65, 3.2, 3.55, TOP + 1.2, TOP + 5.45, 'black', { r: .12, segs: 3 });
  m.loft([[TOP + 1.9, rect(13.5, 3.05, 2.3, .3)], [TOP + 3.3, rect(13.5, 2.9, 2.5, .5)], [TOP + 4.7, rect(13.5, 3.05, 2.3, .3)]], 'darkm', { segs: 8 });
  // the mouse and its cable
  m.ball([16.95, TOP + .2, 6.1], .55, 'grey', { scale: [1, .42, .95], segs: 24 });
  m.rod([17.0, TOP + .08, 5.55], [17.0, TOP + .08, 3.6], .05, 'black');
  // the power strip on the floor, three plugs
  m.box(8.2, 11.4, 1.0, 1.9, 0, .5, 'white', { r: .16, segs: 2 });
  for (const sx of [8.8, 9.8, 10.8]) m.box(sx - .25, sx + .25, 1.1, 1.75, .48, .62, 'darkm', { r: .06 });
  // the cables, sagging to the floor and up to the desk
  m.pipe([[11.3, .3, 1.4], [13.0, .14, 1.2], [15.5, .9, 0.95], [17.4, 4.5, 0.9], [18.6, TOP - .95, 1.1]], .08, 'black', { samples: 20 });
  m.pipe([[8.4, .3, 1.45], [7.4, .14, 0.95], [6.95, .7, 0.75], [6.7, 3.5, 0.7], [6.6, TOP - .95, 0.95]], .08, 'black', { samples: 16 });
});

def('keyboard', (m) => {
  const [x0, x1, z0, z1] = [10.6, 15.5, 5.45, 7.0];
  // a low case, a little higher at the back
  m.loft([[TOP, rect((x0 + x1) / 2, (z0 + z1) / 2, (x1 - x0) / 2, (z1 - z0) / 2)], [TOP + .3, rect((x0 + x1) / 2, (z0 + z1) / 2 - .02, (x1 - x0) / 2 - .04, (z1 - z0) / 2 - .06)]], 'black', { segs: 8 });
  const cols = 14, rows = 5, kw = (x1 - x0 - .3) / cols, kd = (z1 - z0 - .3) / rows;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const edge = r === rows - 1 && (c < 3 || c > 9), space = r === rows - 1 && c >= 4 && c <= 9;
    if (space && c > 4) continue;
    const sx = space ? 6 : 1, cx = x0 + .15 + (c + sx / 2) * kw, cz = z0 + .15 + (r + .5) * kd, hw = (sx * kw - .08) / 2, hd = (kd - .08) / 2;
    m.box(cx - hw, cx + hw, cz - hd, cz + hd, TOP + .26, TOP + .44, edge || space ? 'keyMod' : r === 0 ? 'keyTop' : 'key', { r: .05, segs: 1, edges: 'top_rim' });
  }
});

def('ps5', (m) => {
  const x = 19.4, z = 2.7, H = 4.3, D = 2.9;
  m.cyl(x, z, 1.05, TOP, TOP + .12, 'psBlack', { segs: 40, bevel: .04 });
  m.box(x - .38, x + .38, z - D / 2 + .1, z + D / 2 - .1, TOP + .12, TOP + H - .35, 'psBlack', { r: .1 });
  // the two white plates: a curved outline, wider and taller at the top, leaning out a touch
  for (const s of [-1, 1]) {
    m.turn([x + s * .4, TOP + .12, z], 'z', -s * .055, () => {
      const prof = [[-D / 2, 0], [D / 2, 0], [D / 2 - .05, H * .55], [D / 2 - .3, H + .1], [-D / 2 + .3, H + .1], [-D / 2 + .05, H * .55]];
      m.slab(prof, x + (s > 0 ? .4 : -.57), .17, 'psWhite', { axis: 'x', u0: -z, v0: TOP + .12, r: .05 });
    });
  }
  m.box(x - .2, x + .2, z + D / 2 - .14, z + D / 2 - .02, TOP + 1.2, TOP + 1.45, 'darkm', { r: .02 });
});

def('dualsense', (m) => {
  const x = 19.3, z = 5.6;
  m.soft(x - 1.0, x + 1.0, z - .55, z + .55, TOP, TOP + .5, 'psWhite', { r: .22 });
  m.box(x - .78, x + .78, z - .5, z + .45, TOP + .44, TOP + .56, 'psBlack', { r: .05 });
  m.box(x - .34, x + .34, z - .42, z + .02, TOP + .54, TOP + .6, 'darkm', { r: .04 });
  for (const s of [-1, 1]) {
    m.rod([x + s * .72, TOP + .25, z + .2], [x + s * .95, TOP + .22, z + 1.1], .27, 'psWhite');
    m.ball([x + s * .95, TOP + .22, z + 1.1], .27, 'psWhite', { segs: 16 });
    m.cyl(x + s * .42, z + .3, .13, TOP + .54, TOP + .78, 'psBlack', { segs: 16, bevel: .05 });
  }
  m.box(x - .34, x + .34, z - .56, z - .42, TOP + .5, TOP + .6, 'ledStrip', { r: .02 });
});

def('guitar', (m) => {
  const cx = 13.5, y0 = 15.8, S = 0.6;
  // the body: the old outline, smoothed into a closed curve, extruded and rounded at the edges
  const body = smooth([[0, 0], [1.9, 0.3], [2.7, 1.6], [2.6, 3.2], [1.9, 4.3], [2.0, 5.3], [2.6, 6.3], [2.2, 7.3], [1.2, 7.0], [0.5, 6.4], [-0.5, 6.4], [-1.3, 7.2], [-2.0, 8.2], [-2.5, 7.6], [-2.6, 6.2], [-2.1, 4.6], [-2.7, 3.3], [-2.8, 1.8], [-2.0, 0.4]], 4).map(([u, w]) => [u * S, w * S]);
  m.slab(body, 0.45, .62, 'guitar', { u0: cx, v0: y0, r: .12 });
  const guard = smooth([[0.3, 0.9], [1.9, 1.4], [2.1, 3.0], [1.6, 4.4], [0.6, 5.6], [-0.4, 5.4], [-0.9, 4.0], [-0.9, 2.4], [-0.3, 1.1]], 4).map(([u, w]) => [u * S, w * S]);
  m.slab(guard, 1.05, .06, 'pickguard', { u0: cx, v0: y0 });
  const zf = 1.08;
  for (const y of [y0 + 1.9, y0 + 2.75, y0 + 3.6]) m.box(cx - .35, cx + .35, zf, zf + .16, y, y + .22, 'darkm', { r: .05 });
  m.box(cx - .42, cx + .42, zf, zf + .14, y0 + 1.15, y0 + 1.45, 'chrome', { r: .04 });
  for (const k of [-.3, .3]) m.raw(`cyl(.09,.12, segs=16) | rot(90,0,0) | move(${cx + k * 2.2},${-(zf + .06)},${y0 + 2.25})`, 'chrome');
  // the neck, tapering a little toward the headstock, the fretboard on it
  m.loft([[y0 + 4.0, rect(cx, .82, .32, .17)], [y0 + 9.5, rect(cx, .82, .27, .15)]], 'maple', { segs: 8 });
  m.loft([[y0 + 4.1, rect(cx, 1.0, .3, .03)], [y0 + 9.4, rect(cx, 1.0, .25, .03)]], 'fretboard', { segs: 8 });
  // the headstock: a shaped blade, and the six tuners
  m.slab(smooth([[-.32, 0], [.32, 0], [.5, .7], [.55, 1.5], [.3, 1.7], [-.45, 1.6], [-.5, .7]], 3), .66, .28, 'guitar', { u0: cx, v0: y0 + 9.4, r: .06 });
  for (let i = 0; i < 6; i++) { const left = i < 3; m.raw(`cyl(.08,.22, segs=12, axis=x) | move(${cx + (left ? -.62 : .62)},-0.8,${y0 + 9.75 + (i % 3) * .42})`, 'chrome'); }
  m.box(cx - .3, cx + .3, 0.2, 0.66, y0 + 10.2, y0 + 10.6, 'metal', { r: .08 });
});

// the gaming chair, without its back (which leans on a hinge: see chairBack) and without him
def('gamingChair', (m) => {
  const cx = 13.2, cz = 12.4;
  for (let i = 0; i < 5; i++) {
    const a = i * Math.PI * 2 / 5 + .3, ex = cx + Math.cos(a) * 2.9, ez = cz + Math.sin(a) * 2.9;
    m.rod([cx, .65, cz], [ex, .55, ez], .2, 'black');
    m.box(ex - .12, ex + .12, ez - .12, ez + .12, .4, .62, 'black', { r: .05 });
    m.raw(`cyl(.3,.3, segs=20, axis=x) | rot(0,0,${(-a * 180 / Math.PI + 90).toFixed(2)}) | move(${ex},${-ez},.31)`, 'darkm');
  }
  m.lathe(cx, cz, .3, [[0, 0], [.62, 0], [.62, .5], [.42, .7], [0, .7]], 'black', { segs: 32 });
  m.cyl(cx, cz, .3, 1.0, 4.3, 'chrome', { segs: 24 });
  m.box(cx - 1.3, cx + 1.3, cz - 1.0, cz + 1.0, 4.2, 4.7, 'black', { r: .12 });
  // the bucket seat: a soft cushion with raised side bolsters
  m.loft([[4.7, se(cx, cz - .1, 2.2, 2.15, 3.2)], [5.2, se(cx, cz - .1, 2.4, 2.3, 3.4)], [5.7, se(cx, cz - .1, 2.36, 2.26, 3.2)], [5.82, se(cx, cz - .1, 2.1, 2.0, 2.8)]], 'leather', { segs: 32 });
  // side bolsters: long soft rolls along each edge, rising toward the front
  for (const sx of [-1, 1]) m.limb([cx + sx * 1.95, 5.85, cz + 1.7], [cx + sx * 2.0, 6.2, cz - 1.9], .42, .5, 'leather', { segs: 20 });
  for (const sx of [cx - 3.2, cx + 2.5]) {
    m.box(sx + .15, sx + .55, cz - .6, cz + .4, 5.2, 7.45, 'black', { r: .12, edges: 'vertical' });
    m.soft(sx, sx + .75, cz - 1.8, cz + 1.0, 7.4, 7.9, 'black', { r: .2 });
  }
});

// in the back's hinge frame (room.js: hinge at the seat's rear edge, leaning back): x across, z back, y up
def('gamingChairBack', (m) => {
  // a moulded shell: hollow in front, rounded behind, wings at the shoulders, narrowing to the headrest
  const sec = (y, w, wing, depth) => [y, crescent(0, w, wing, depth, 18)];
  m.loft([sec(0, 2.2, .15, 1.0), sec(1.8, 2.25, .2, 1.05), sec(4.0, 2.3, .3, 1.0), sec(5.8, 2.55, .65, 1.05), sec(7.4, 2.35, .55, 1.0), sec(8.6, 1.75, .3, .95), sec(9.4, 1.55, .2, .85)], 'leather', { segs: 36 });
  // the stitched centre panel, the headrest and lumbar pillows
  m.loft([[1.2, crescent(0, 1.35, .05, .1, 12, -.02)], [8.4, crescent(0, 1.35, .05, .1, 12, -.02)]], 'leatherHi', { segs: 12 });
  m.soft(-1.5, 1.5, -.75, .05, 8.0, 9.15, 'leather', { r: .45 });
  m.soft(-1.6, 1.6, -.6, .05, 1.6, 2.8, 'leather', { r: .45 });
});

def('laptopMacBase', (m) => laptopBase(m, 3.45, 2.45, 'silver', .1, true));
def('laptopMacLid', (m) => laptopLid(m, 3.45, 2.25, 'silver', .1));
def('laptopWorkBase', (m) => laptopBase(m, 3.5, 2.4, 'darkm', .12, false));
def('laptopWorkLid', (m) => laptopLid(m, 3.5, 2.3, 'darkm', .12));

def('neonSign', (m) => {
  const [z0, z1, y0] = [10.7, 13.7, 8.5];
  m.box(0.12, 0.62, z0, z1, y0, y0 + 1.9, 'black', { r: .1 });
  m.box(0.6, 0.72, z0 + .15, z1 - .15, y0 + .15, y0 + 1.75, 'white', { r: .03 });
});

def('picture', (m) => {
  const [z0, z1, y0, y1] = [2.6, 12.6, 12.8, 19.5];
  // a frame with a moulded profile around the canvas (the canvas itself is the print, drawn in room.js)
  m.raw(`extrude2d([(0,0),(${z1 - z0},0),(${z1 - z0},${y1 - y0}),(0,${y1 - y0})], 0, .45, holes=[[(.35,.35),(${z1 - z0 - .35},.35),(${z1 - z0 - .35},${y1 - y0 - .35}),(.35,${y1 - y0 - .35})]]) | bevel(top_rim, .06, segs=2) | rot(90,0,0) | rot(0,0,90) | move(0,${-z1},${y0})`, 'frameNavy');
  m.box(0.02, 0.4, z0 + .3, z1 - .3, y0 + .3, y1 - .3, 'white');
});

// --------------------------------------------------------------------- the rack ----
def('wallShelves', (m) => {
  for (const hs of [16.5, 21.5]) m.box(23.0, 28.0, 0, 2.3, hs, hs + .5, 'black', { r: .1 });
  // the plant in a terracotta pot, leaves in clumps
  m.lathe(26.6, 1.2, 17.0, [[0, 0], [.45, 0], [.5, .1], [.62, 1.0], [.66, 1.1], [.56, 1.15], [0, 1.15]], 'terracotta', { segs: 28 });
  for (const [dx, dy, dz, r] of [[0, 1.55, 0, .42], [.45, 1.05, .2, .36], [-.42, 1.15, -.1, .38], [.1, .75, .45, .32], [-.15, 1.9, .1, .3]]) m.ball([26.6 + dx, 18.1 + dy, 1.2 + dz], r, 'green', { scale: [1.25, .85, 1.05], segs: 12 });
  m.rod([26.6, 18.0, 1.2], [26.6, 18.9, 1.2], .07, 'green');
  m.box(25.0, 25.6, 0.5, 1.7, 17.0, 18.6, 'white', { r: .05 });
  // the candle and the jar on the top shelf
  m.cyl(24.0, 1.1, .45, 22.0, 24.2, 'candle', { segs: 28, bevel: .08 });
  m.rod([24.0, 24.15, 1.1], [24.0, 24.35, 1.1], .025, 'black');
  m.lathe(26.4, 1.1, 22.0, [[0, 0], [.66, 0], [.7, .1], [.66, 1.5], [.5, 1.62], [.5, 1.72], [0, 1.72]], 'white', { segs: 32 });
  m.box(25.0, 25.7, 1.3, 1.6, 22.0, 23.4, 'darkm', { r: .04 });
});

def('shelfUnit', (m) => {
  const [x0, x1, z0, z1, H] = [23.0, 28.6, 0.8, 6.2, 13.2];
  m.box(x0 + .3, x1 - .3, z0, z0 + .35, .3, H - .3, 'shelfWood', { r: .03 });
  m.box(x0, x0 + .45, z0, z1, 0, H, 'shelfWood', { r: .06 });
  m.box(x1 - .45, x1, z0, z1, 0, H, 'shelfWood', { r: .06 });
  for (const [a, b] of [[0, .6], [4.4, 4.9], [8.8, 9.3], [H - .5, H]]) m.box(x0 + .4, x1 - .4, z0, z1 - .05, a, b, 'shelfWood', { r: .05 });
  m.box(x0 + .8, x1 - 1.6, z0 + 1.0, z1 - .9, 4.9, 7.6, 'grey', { r: .1 });
  m.box(x0 + .5, x0 + 3.1, z0 + .7, z1 - 1.4, H, H + 2.4, 'white', { r: .1 });
});

def('clothesRack', (m) => {
  const [x0, x1, zb, rodY] = [30.6, 40.6, 5.6, 17.8];
  for (const ux of [x0, x1 - .5]) {
    m.box(ux - .05, ux + .55, zb - 1.9, zb + 1.9, .15, .5, 'metal', { r: .14 });
    m.cyl(ux + .25, zb, .2, .45, rodY, 'metal', { segs: 20 });
    for (const dz of [-1.7, 1.7]) m.ball([ux + .25, .18, zb + dz], .19, 'black', { segs: 14 });
  }
  m.raw(`cyl(.2,${x1 - x0}, segs=20, axis=x) | move(${(x0 + x1) / 2},${-zb},${rodY})`, 'metal');
  m.raw(`cyl(.12,${x1 - x0 - .62}, segs=16, axis=x) | move(${(x0 + x1) / 2},${-zb},1.6)`, 'metal');
  // the hangers: a hook over the rail and a triangle down to the shoulders
  for (let i = 0; i < 5; i++) {
    const x = 31.9 + i * 1.9 + .15, hy = rodY - 8.5 + 14.7 * .55;
    m.pipe([[x, rodY - .55, zb], [x, rodY + .25, zb - .05], [x, rodY + .35, zb + .25], [x, rodY + .05, zb + .32]], .05, 'metal', { samples: 12 });
    m.pipe([[x, hy - .16, zb - 2.45], [x, rodY - .55, zb], [x, hy - .16, zb + 2.45]], .055, 'metal', { samples: 16 });
    m.rod([x, hy - .1, zb - 2.32], [x, hy - .1, zb + 2.32], .055, 'metal');
  }
});

// one garment on a hanger, in the plane x = const facing +x (room.js places five of them)
const SHIRT = [[-2.6, 0], [2.6, 0], [2.6, 8.6], [4.6, 9.6], [4.1, 12.4], [2.8, 11.9], [2.8, 13.9], [0.9, 14.7], [0, 14.1], [-0.9, 14.7], [-2.8, 13.9], [-2.8, 11.9], [-4.1, 12.4], [-4.6, 9.6], [-2.6, 8.6]];
for (const kind of ['grey', 'navy', 'red', 'hoodie', 'spain']) {
  def(`shirt_${kind}`, (m) => {
    const S = .55;
    m.slab(SHIRT.map(([u, w]) => [u * S, w * S]), 0, .42, `shirt_${kind}`, { axis: 'x', r: .14 });
    if (kind === 'hoodie') m.ball([.2, 14.4 * S, 0], 1.25, 'shirt_hoodie', { scale: [.35, .75, 1], segs: 16 });
    if (kind === 'spain') {
      m.box(.36, .46, -.55, .55, 14.7 * S - .9, 14.7 * S - .3, 'maroon', { r: .02 });
      for (const dz of [-1, 1]) m.box(.36, .46, dz * 2.25 - .35, dz * 2.25 + .35, 14.7 * S - 2.8, 14.7 * S - 1.3, 'maroon', { r: .02 });
    }
  });
}

// ---------------------------------------------------------------------- the door ----
def('doorLeaf', (m) => {
  // in the leaf's hinge frame (room.js): the leaf runs -z from the hinge, x is its thickness
  const dh = 23;
  m.box(-0.2, 0.2, -8.7, 0, 0.1, dh - .25, 'door', { r: .06 });
  for (const [a, b] of [[dh * .56, dh - 1.7], [1.5, dh * .47]]) m.box(-0.3, -0.18, -7.5, -1.2, a, b, 'doorFrame', { r: .05 });
  m.raw('cyl(.1,1.0, segs=16, axis=x) | move(-.8,1.1,10.8)', 'chrome');
  m.raw('cyl(.2,.35, segs=20, axis=x) | move(-.38,1.1,10.68)', 'chrome');
  m.raw('cyl(.1,.8, segs=16, axis=y) | move(-1.3,1.5,10.8)', 'chrome');
});

def('lightSwitch', (m) => {
  const d1 = 32.6;
  m.box(0, 0.35, d1 + 1.6, d1 + 3.0, 11.6, 13.0, 'white', { r: .08 });
  m.box(0.33, 0.45, d1 + 1.95, d1 + 2.65, 12.0, 12.6, 'grey', { r: .04 });
});

def('redTubeMounts', (m) => {
  const y = 25.6, x = 0.75;
  for (const z of [16.9, 34.0]) m.raw(`cyl(.36,.5, segs=24, axis=y) | move(${x},${-(z + .25)},${y})`, 'black');
  for (const z of [19, 25.7, 32.4]) m.raw(`cyl(.07,${x}, segs=10, axis=x) | move(${x / 2},${-z},${y})`, 'metal');
});

def('lamp', (m) => {
  const [x0, x1, z0, z1] = [0.9, 4.9, 39.6, 43.6];
  for (const [ux, uz] of [[x0, z0], [x1 - .4, z0], [x0, z1 - .4], [x1 - .4, z1 - .4]]) m.box(ux, ux + .4, uz, uz + .4, 0, 17.4, 'black', { r: .08, edges: 'vertical' });
  for (const hs of [0.5, 6.4, 12.3]) m.box(x0 + .02, x1 - .02, z0 + .02, z1 - .02, hs, hs + .5, 'black', { r: .06 });
  // the speaker: a rounded cabinet with a recessed cone
  m.box(x0 + .5, x1 - .5, z0 + .6, z1 - .6, 6.9, 9.4, 'darkm', { r: .25, segs: 3 });
  m.raw(`cyl(.8,.12, segs=32, axis=y) | move(${x0 + 2.0},${-(z1 - .55)},8.15)`, 'black');
  m.raw(`sphere(.3, segs=16) | scale(1,.4,1) | move(${x0 + 2.0},${-(z1 - .6)},8.15)`, 'grey');
  // a little plant on top
  m.lathe(x0 + 2.0, z0 + 2.0, 12.8, [[0, 0], [.48, 0], [.56, .6], [.5, .62], [0, .62]], 'white', { segs: 24 });
  for (const [dx, dy, dz] of [[0, 1.15, 0], [.4, .85, .2], [-.4, .95, -.2]]) m.ball([x0 + 2.0 + dx, 13.4 + dy, z0 + 2.0 + dz], .34, 'green', { scale: [1.3, .75, 1], segs: 12 });
  m.rod([x0 + 2.0, 13.3, z0 + 2.0], [x0 + 2.0, 14.2, z0 + 2.0], .07, 'green');
  // the stem the shade sits on
  m.cyl((x0 + x1) / 2, (z0 + z1) / 2, .25, 17.4, 19.1, 'black', { segs: 16 });
  for (const yy of [17.45, 21.85]) m.raw(`pipe(2.56,2.42,.12, segs=48) | move(${(x0 + x1) / 2},${-(z0 + z1) / 2},${yy})`, 'black');
});

def('lampShade', (m) => {
  const cx = 2.9, cz = 41.6;
  // the drum: an open fabric tube, a touch narrower at the top (lit from inside at night)
  m.raw(`revolve([(2.46,0),(2.5,0),(2.42,4.5),(2.38,4.5)], segs=56) | move(${cx},${-cz},17.4)`, 'shadeFabric');
});

// ----------------------------------------------------------------------- the bed ----
def('bed', (m) => {
  const [x0, x1, z0, z1] = [14.0, 38.0, 29.0, 44.0];
  // an upholstered frame on four short legs, and a padded headboard
  m.soft(x0 + .3, x1, z0, z1, .9, 3.1, 'bedframe', { r: .45 });
  for (const [lx, lz] of [[x0 + .5, z0 + .3], [x1 - .9, z0 + .3], [x0 + .5, z1 - .9], [x1 - .9, z1 - .9]]) m.cyl(lx + .2, lz + .2, .22, 0, 1.0, 'bedframe', { rTop: .3, segs: 16 });
  m.soft(x0 - .45, x0 + .45, z0 - .3, z1 + .3, 0, 7.9, 'upholstery', { r: .42 });
  for (let i = 0; i < 4; i++) m.soft(x0 + .3, x0 + .62, z0 + .4 + i * 3.8, z0 + 3.9 + i * 3.8, 3.4, 7.4, 'upholstery', { r: .3 });
  // the mattress, its sheet
  m.soft(x0 + .5, x1 - .5, z0 + .5, z1 - .5, 3.0, 5.5, 'sheet', { r: .8 });
  // the duvet: lofted along the bed, thick on top, rolled over the front edge and falling down it, a
  // little uneven along its length
  const secs = [];
  for (let i = 0; i <= 8; i++) {
    const x = 22.0 + i * (x1 - .6 - 22.0) / 8, w = Math.sin(i * 1.7) * .12, d = Math.cos(i * 1.3) * .2;
    secs.push([x, [[5.05, z0 + .9], [6.15 + w, z0 + 1.2], [6.55 + w, z0 + 4.5], [6.6 + w, z1 - 4.0], [6.4 + w, z1 - 1.2], [5.95, z1 - .05], [5.1, z1 + .28], [3.3 + d, z1 + .26], [3.15 + d, z1 - .05], [4.8, z1 - .7], [5.0, z0 + 1.6]]]);
  }
  m.loftX(secs, 'blanket', { segs: 32 });
  m.soft(22.0, 24.9, z0 + .8, z1 - .3, 6.0, 7.25, 'blanket', { r: .55 });
  // two plump pillows
  for (const [pz0, pz1] of [[z0 + 1.2, z0 + 7.0], [z0 + 7.8, z0 + 13.8]]) m.soft(x0 + 1.0, x0 + 7.0, pz0, pz1, 5.3, 7.0, 'pillow', { r: .85 });
});

def('phone', (m) => {
  // in the phone's frame (room.js): face up, long side along z
  m.box(-.8, .8, -1.6, 1.6, 0, .2, 'psBlack', { r: .09, segs: 3 });
  m.box(-.08, .08, -1.55, -1.45, .19, .21, 'darkm');
});

def('meshChair', (m) => {
  const cx = 31.0, cz = 20.6;
  for (let i = 0; i < 5; i++) {
    const a = i * Math.PI * 2 / 5 + .7, ex = cx + Math.cos(a) * 2.6, ez = cz + Math.sin(a) * 2.6;
    m.rod([cx, .6, cz], [ex, .5, ez], .18, 'black');
    m.raw(`cyl(.28,.26, segs=18, axis=x) | rot(0,0,${(-a * 180 / Math.PI + 90).toFixed(2)}) | move(${ex},${-ez},.29)`, 'darkm');
  }
  m.lathe(cx, cz, .35, [[0, 0], [.5, 0], [.5, .35], [.32, .55], [0, .55]], 'black', { segs: 24 });
  m.cyl(cx, cz, .28, .8, 4.3, 'chrome', { segs: 20 });
  m.soft(cx - 2.1, cx + 2.1, cz - 2.1, cz + 2.0, 4.3, 5.25, 'black', { r: .42 });
  for (const ax of [cx - 2.7, cx + 2.1]) { m.box(ax + .15, ax + .45, cz - .5, cz + .3, 5.2, 6.95, 'black', { r: .1, edges: 'vertical' }); m.soft(ax, ax + .6, cz - 1.5, cz + 1.0, 6.85, 7.3, 'black', { r: .17 }); }
});

def('meshChairBack', (m) => {
  // in the back's hinge frame (room.js): x across, z back, y up. A curved frame with the mesh stretched in it
  m.loft([[0, crescent(0, 2.0, .3, .5, 16)], [3.0, crescent(0, 2.05, .4, .5, 16)], [5.8, crescent(0, 1.9, .3, .5, 16)]], 'black', { segs: 24 });
  m.loft([[.35, crescent(0, 1.75, .27, .1, 16, -.06)], [5.45, crescent(0, 1.65, .27, .1, 16, -.06)]], 'mesh', { segs: 16 });
  m.soft(-1.9, 1.9, .45, .95, .3, 1.2, 'black', { r: .2 });
  m.box(-.3, .3, .1, .45, 5.75, 6.55, 'black', { r: .1 });
  m.soft(-1.3, 1.3, -.2, .5, 6.5, 8.0, 'black', { r: .35 });
});

def('floorBits', (m) => {
  for (const [sx, sz, ry] of [[17.0, 26.4, .1], [18.8, 26.6, -.08]]) {
    m.turn([sx, 0, sz], 'y', ry, () => {
      m.soft(sx - .65, sx + .65, sz - 1.5, sz + 1.5, 0, .36, 'grey', { r: .17 });
      m.soft(sx - .62, sx + .62, sz - 1.35, sz - .2, .3, .95, 'darkm', { r: .28 });
    });
  }
  // the backpack: a soft bag, its lid, a front pocket and two straps up to the handle
  m.soft(39.6, 42.0, 29.6, 31.4, 0, 4.9, 'black', { r: .55 });
  m.soft(39.4, 42.2, 29.4, 31.6, 4.6, 5.65, 'darkm', { r: .4 });
  m.soft(39.95, 41.65, 31.25, 31.75, .9, 2.4, 'darkm', { r: .2 });
  m.pipe([[39.9, 5.4, 30.5], [40.5, 6.6, 30.5], [41.1, 6.6, 30.5], [41.7, 5.4, 30.5]], .12, 'darkm', { samples: 16 });
  // the water bottle
  m.lathe(36.5, 24.0, 0, [[0, 0], [.38, 0], [.42, .1], [.42, 2.3], [.32, 2.6], [.3, 3.0], [0, 3.0]], 'bottle', { segs: 28 });
  m.cyl(36.5, 24.0, .32, 2.6, 3.05, 'white', { segs: 24, bevel: .06 });
});

figure(def);

// ---------------------------------------------------------------------- helpers ----
/** A superellipse section: half-width w along x, half-depth d along z, exponent n. */
function se(cx, cz, w, d, n = 2.5, k = 28) {
  const e = 2 / n;
  return Array.from({ length: k }, (_, i) => { const t = -i / k * Math.PI * 2, c = Math.cos(t), s = Math.sin(t); return [cx + w * Math.sign(c) * Math.abs(c) ** e, cz + d * Math.sign(s) * Math.abs(s) ** e]; });
}
/**
 * A chair-back section in (x, z): `hw` half-wide, its front hollowed `wing` toward -z at the edges (where the
 * wings come forward), `depth` thick at the middle and thinner at the edges, front face at z = z0.
 */
function crescent(cx, hw, wing, depth, k = 18, z0 = 0) {
  const front = [], back = [];
  for (let i = 0; i <= k; i++) {
    const t = i / k * 2 - 1, x = cx + t * hw;
    front.push([x, z0 - wing * Math.abs(t) ** 3]);
    back.push([x, z0 + depth * (1 - .45 * t * t) - wing * Math.abs(t) ** 3 * .6]);
  }
  return [...front, ...back.reverse()];
}
function rect(cx, cz, hx, hz) { return [[cx - hx, cz - hz], [cx + hx, cz - hz], [cx + hx, cz + hz], [cx - hx, cz + hz]]; }
function ellipse(cx, cz, rx, rz, n) { return Array.from({ length: n }, (_, i) => { const a = -i / n * Math.PI * 2; return [cx + Math.cos(a) * rx, cz + Math.sin(a) * rz]; }); }
/** A closed polyline made smooth: Chaikin corner-cutting, `n` rounds. */
function smooth(pts, n) {
  let p = pts;
  for (let k = 0; k < n; k++) {
    const q = [];
    for (let i = 0; i < p.length; i++) {
      const a = p[i], b = p[(i + 1) % p.length];
      q.push([a[0] * .75 + b[0] * .25, a[1] * .75 + b[1] * .25], [a[0] * .25 + b[0] * .75, a[1] * .25 + b[1] * .75]);
    }
    p = q;
  }
  return p;
}
/** A laptop's base in its own frame (room.js): deck x = [-w/2, w/2], z = [0, d], hinge on z = 0. */
function laptopBase(m, w, d, mat, r, notch) {
  m.loft([[0, rect(0, d / 2, w / 2, d / 2)], [.22, rect(0, d / 2, w / 2, d / 2)]], mat, { segs: 8, ops: [`bevel(all, ${r * .8}, segs=2)`] });
  // the trackpad dip in front, and a thin hinge barrel at the back
  m.raw(`cyl(.08,${w * .8}, segs=16, axis=x) | move(0,-0.06,0.2)`, mat);
  if (notch) m.box(-.25, .25, d - .03, d + .02, .06, .14, 'darkm');
}
/** A laptop's lid in its hinge frame: x = [-w/2, w/2], y up the lid, the screen on its +z face. */
function laptopLid(m, w, lid, mat, r) {
  m.box(-w / 2, w / 2, -.16, 0, 0, lid, mat, { r, segs: 2 });
  m.box(-w / 2 + .06, w / 2 - .06, -.005, .004, .06, lid - .06, 'bezel', { r: .05 });
}

export default models;
