// Feasibility prototype: a smooth sculpted humanoid from a signed distance field, meshed with surface nets,
// normals from the SDF gradient, skin weights from distance to bone segments, written as a skinned GLB.
import { writeFileSync } from 'node:fs';

const v = (x, y, z) => [x, y, z];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

// capsule with radius tapering from ra to rb (Y-up, metres)
function capsule(p, a, b, ra, rb) {
  const pa = sub(p, a), ba = sub(b, a);
  const h = clamp(dot(pa, ba) / dot(ba, ba), 0, 1);
  return len(sub(pa, ba.map((c) => c * h))) - (ra + (rb - ra) * h);
}
function ellipsoid(p, c, r) {
  const q = sub(p, c);
  const k0 = len([q[0] / r[0], q[1] / r[1], q[2] / r[2]]);
  const k1 = len([q[0] / r[0] / r[0], q[1] / r[1] / r[1], q[2] / r[2] / r[2]]);
  return k0 < 1e-9 ? -Math.min(...r) : (k0 * (k0 - 1)) / k1;
}
const smin = (a, b, k) => { const h = clamp(0.5 + (0.5 * (b - a)) / k, 0, 1); return b + (a - b) * h - k * h * (1 - h); };

// skeleton: name, parent, head position, tail position (bind pose, identity rotations)
const bones = [
  ['hips', -1, v(0, 0.92, 0), v(0, 1.02, 0)],
  ['spine', 0, v(0, 1.02, 0), v(0, 1.22, 0)],
  ['chest', 1, v(0, 1.22, 0), v(0, 1.42, 0)],
  ['neck', 2, v(0, 1.42, 0), v(0, 1.52, 0)],
  ['head', 3, v(0, 1.52, 0), v(0, 1.82, 0)],
  ['upperarm.L', 2, v(0.19, 1.38, 0), v(0.27, 1.12, 0.0)],
  ['forearm.L', 5, v(0.27, 1.12, 0.0), v(0.31, 0.90, 0.05)],
  ['hand.L', 6, v(0.31, 0.90, 0.05), v(0.32, 0.80, 0.06)],
  ['upperarm.R', 2, v(-0.19, 1.38, 0), v(-0.27, 1.12, 0.0)],
  ['forearm.R', 8, v(-0.27, 1.12, 0.0), v(-0.31, 0.90, 0.05)],
  ['hand.R', 9, v(-0.31, 0.90, 0.05), v(-0.32, 0.80, 0.06)],
  ['thigh.L', 0, v(0.10, 0.92, 0), v(0.11, 0.50, 0.01)],
  ['shin.L', 11, v(0.11, 0.50, 0.01), v(0.11, 0.09, -0.01)],
  ['foot.L', 12, v(0.11, 0.09, -0.01), v(0.11, 0.04, 0.13)],
  ['thigh.R', 0, v(-0.10, 0.92, 0), v(-0.11, 0.50, 0.01)],
  ['shin.R', 14, v(-0.11, 0.50, 0.01), v(-0.11, 0.09, -0.01)],
  ['foot.R', 15, v(-0.11, 0.09, -0.01), v(-0.11, 0.04, 0.13)],
];
const B = Object.fromEntries(bones.map((b, i) => [b[0], i]));
const seg = (n) => [bones[B[n]][2], bones[B[n]][3]];

function body(p) {
  let d = ellipsoid(p, v(0, 1.0, 0), v(0.17, 0.12, 0.12)); // pelvis
  d = smin(d, ellipsoid(p, v(0, 1.25, 0.01), v(0.20, 0.22, 0.13)), 0.08); // torso
  d = smin(d, ellipsoid(p, v(0, 1.36, 0.02), v(0.23, 0.10, 0.14)), 0.06); // shoulders
  d = smin(d, capsule(p, ...seg('neck'), 0.055, 0.05), 0.04);
  d = smin(d, ellipsoid(p, v(0, 1.64, 0.01), v(0.115, 0.135, 0.125)), 0.05); // head
  d = smin(d, ellipsoid(p, v(0, 1.585, 0.06), v(0.075, 0.06, 0.07)), 0.04); // jaw
  for (const s of ['L', 'R']) {
    d = smin(d, capsule(p, ...seg(`upperarm.${s}`), 0.058, 0.046), 0.05);
    d = smin(d, capsule(p, ...seg(`forearm.${s}`), 0.046, 0.036), 0.03);
    d = smin(d, ellipsoid(p, bones[B[`hand.${s}`]][3].map((c, i) => c + [0, 0.02, 0][i]), v(0.035, 0.06, 0.028)), 0.025);
    d = smin(d, capsule(p, ...seg(`thigh.${s}`), 0.085, 0.06), 0.06);
    d = smin(d, capsule(p, ...seg(`shin.${s}`), 0.058, 0.042), 0.03);
    d = smin(d, capsule(p, ...seg(`foot.${s}`), 0.045, 0.04), 0.03);
  }
  // a smooth pauldron and nose, to test detail at 1 cm voxels
  d = smin(d, ellipsoid(p, v(0, 1.63, 0.125), v(0.018, 0.03, 0.02)), 0.015);
  return d;
}

// surface nets
const h = Number(process.argv[2] || 0.008);
const lo = v(-0.42, -0.02, -0.22), hi = v(0.42, 1.86, 0.26);
const n = [0, 1, 2].map((i) => Math.ceil((hi[i] - lo[i]) / h) + 1);
const idx = (x, y, z) => x + n[0] * (y + n[1] * z);
const field = new Float32Array(n[0] * n[1] * n[2]);
for (let z = 0; z < n[2]; z++) for (let y = 0; y < n[1]; y++) for (let x = 0; x < n[0]; x++) field[idx(x, y, z)] = body([lo[0] + x * h, lo[1] + y * h, lo[2] + z * h]);
const grad = (p) => { const e = 1e-4; return [0, 1, 2].map((i) => { const a = [...p], b = [...p]; a[i] += e; b[i] -= e; return (body(a) - body(b)) / (2 * e); }); };
const cellVert = new Int32Array((n[0] - 1) * (n[1] - 1) * (n[2] - 1)).fill(-1);
const cidx = (x, y, z) => x + (n[0] - 1) * (y + (n[1] - 1) * z);
const pos = [];
const corners = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]];
const cedges = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
for (let z = 0; z < n[2] - 1; z++) for (let y = 0; y < n[1] - 1; y++) for (let x = 0; x < n[0] - 1; x++) {
  const f = corners.map(([a, b, c]) => field[idx(x + a, y + b, z + c)]);
  let acc = [0, 0, 0], k = 0;
  for (const [a, b] of cedges) if ((f[a] < 0) !== (f[b] < 0)) {
    const t = f[a] / (f[a] - f[b]);
    const pa = corners[a], pb = corners[b];
    for (let i = 0; i < 3; i++) acc[i] += pa[i] + (pb[i] - pa[i]) * t;
    k++;
  }
  if (!k) continue;
  let p = [lo[0] + (x + acc[0] / k) * h, lo[1] + (y + acc[1] / k) * h, lo[2] + (z + acc[2] / k) * h];
  for (let it = 0; it < 3; it++) { const g = grad(p), d = body(p), gl = dot(g, g) || 1; p = p.map((c, i) => c - (d * g[i]) / gl); }
  cellVert[cidx(x, y, z)] = pos.length;
  pos.push(p);
}
const tris = [];
const quad = (a, b, c, d, flip) => { if ([a, b, c, d].some((q) => q < 0)) return; if (flip) tris.push(a, c, b, a, d, c); else tris.push(a, b, c, a, c, d); };
for (let z = 1; z < n[2] - 1; z++) for (let y = 1; y < n[1] - 1; y++) for (let x = 1; x < n[0] - 1; x++) {
  const f0 = field[idx(x, y, z)] < 0;
  if (x < n[0] - 1 && f0 !== field[idx(x + 1, y, z)] < 0) quad(cellVert[cidx(x, y - 1, z - 1)], cellVert[cidx(x, y, z - 1)], cellVert[cidx(x, y, z)], cellVert[cidx(x, y - 1, z)], !f0);
  if (y < n[1] - 1 && f0 !== field[idx(x, y + 1, z)] < 0) quad(cellVert[cidx(x - 1, y, z - 1)], cellVert[cidx(x - 1, y, z)], cellVert[cidx(x, y, z)], cellVert[cidx(x, y, z - 1)], !f0);
  if (z < n[2] - 1 && f0 !== field[idx(x, y, z + 1)] < 0) quad(cellVert[cidx(x - 1, y - 1, z)], cellVert[cidx(x, y - 1, z)], cellVert[cidx(x, y, z)], cellVert[cidx(x - 1, y, z)], !f0);
}
const nor = pos.map((p) => { const g = grad(p), l = len(g) || 1; return g.map((c) => c / l); });

// skin weights: inverse distance to each bone segment, top 4
const segDist = (p, a, b) => { const pa = sub(p, a), ba = sub(b, a); const t = clamp(dot(pa, ba) / dot(ba, ba), 0, 1); return len(sub(pa, ba.map((c) => c * t))); };
const joints = new Uint16Array(pos.length * 4), weights = new Float32Array(pos.length * 4);
pos.forEach((p, vi) => {
  const ws = bones.map((b, i) => [i, Math.pow(1 / Math.max(segDist(p, b[2], b[3]), 0.005), 6)]).sort((a, b) => b[1] - a[1]).slice(0, 4);
  const s = ws.reduce((a, w) => a + w[1], 0);
  ws.forEach(([j, w], k) => { joints[vi * 4 + k] = j; weights[vi * 4 + k] = w / s; });
});

// facet metric: share of edges whose two faces differ by more than 20 degrees
const fn = [];
for (let i = 0; i < tris.length; i += 3) { const [a, b, c] = [pos[tris[i]], pos[tris[i + 1]], pos[tris[i + 2]]]; const u = sub(b, a), w = sub(c, a); const cr = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; const l = len(cr) || 1; fn.push(cr.map((q) => q / l)); }
const em = new Map();
for (let f = 0; f < fn.length; f++) for (let e = 0; e < 3; e++) { const a = tris[f * 3 + e], b = tris[f * 3 + ((e + 1) % 3)]; const key = a < b ? `${a},${b}` : `${b},${a}`; (em.get(key) || em.set(key, []).get(key)).push(f); }
let sharp = 0, total = 0, boundary = 0;
for (const fs of em.values()) { if (fs.length !== 2) { boundary++; continue; } total++; if (dot(fn[fs[0]], fn[fs[1]]) < Math.cos((20 * Math.PI) / 180)) sharp++; }

// GLB
const f32 = (a) => new Float32Array(a.flat());
const P = f32(pos), N = f32(nor), I = new Uint32Array(tris);
const ibm = new Float32Array(bones.length * 16);
bones.forEach((b, i) => { const m = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -b[2][0], -b[2][1], -b[2][2], 1]; ibm.set(m, i * 16); });
const chunks = [P, N, joints, weights, I, ibm];
let off = 0; const views = chunks.map((c) => { const bv = { buffer: 0, byteOffset: off, byteLength: c.byteLength }; off += Math.ceil(c.byteLength / 4) * 4; return bv; });
const mn = [0, 1, 2].map((i) => Math.min(...pos.map((p) => p[i]))), mx = [0, 1, 2].map((i) => Math.max(...pos.map((p) => p[i])));
const nodes = bones.map((b) => ({ name: b[0], translation: b[1] < 0 ? b[2] : sub(b[2], bones[b[1]][2]) }));
bones.forEach((b, i) => { if (b[1] >= 0) (nodes[b[1]].children ||= []).push(i); });
nodes.push({ name: 'body', mesh: 0, skin: 0 });
const gltf = {
  asset: { version: '2.0', generator: 'sdf-prototype' },
  scene: 0, scenes: [{ nodes: [0, bones.length] }], nodes,
  skins: [{ joints: bones.map((_, i) => i), inverseBindMatrices: 5 }],
  meshes: [{ primitives: [{ attributes: { POSITION: 0, NORMAL: 1, JOINTS_0: 2, WEIGHTS_0: 3 }, indices: 4, material: 0 }] }],
  materials: [{ pbrMetallicRoughness: { baseColorFactor: [0.8, 0.62, 0.5, 1], metallicFactor: 0, roughnessFactor: 0.6 } }],
  buffers: [{ byteLength: off }], bufferViews: views,
  accessors: [
    { bufferView: 0, componentType: 5126, count: pos.length, type: 'VEC3', min: mn, max: mx },
    { bufferView: 1, componentType: 5126, count: pos.length, type: 'VEC3' },
    { bufferView: 2, componentType: 5123, count: pos.length, type: 'VEC4' },
    { bufferView: 3, componentType: 5126, count: pos.length, type: 'VEC4' },
    { bufferView: 4, componentType: 5125, count: tris.length, type: 'SCALAR' },
    { bufferView: 5, componentType: 5126, count: bones.length, type: 'MAT4' },
  ],
};
const bin = Buffer.alloc(off); chunks.forEach((c, i) => Buffer.from(c.buffer, c.byteOffset, c.byteLength).copy(bin, views[i].byteOffset));
let js = Buffer.from(JSON.stringify(gltf)); js = Buffer.concat([js, Buffer.alloc((4 - (js.length % 4)) % 4, 0x20)]);
const head = Buffer.alloc(12); head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + js.length + 8 + bin.length, 8);
const ch = (t, b) => { const x = Buffer.alloc(8); x.writeUInt32LE(b.length, 0); x.writeUInt32LE(t, 4); return Buffer.concat([x, b]); };
writeFileSync(process.argv[3] || 'sdf_human.glb', Buffer.concat([head, ch(0x4e4f534a, js), ch(0x004e4942, bin)]));
console.log(JSON.stringify({ voxel_m: h, verts: pos.length, tris: tris.length / 3, bones: bones.length, open_edges: boundary, edges: total, edges_over_20deg: sharp, pct: +(100 * sharp / total).toFixed(3) }));
