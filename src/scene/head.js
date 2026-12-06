// head.js: Mihir's head, built on a real 3D head scan and reshaped toward the modelling sheet made from his
// photos (~/.kiro/crew/workspace/room-hifi/analysis-face.md).
//
// The face is the LPS head scan by Lee Perry-Smith, (c) I-R Entertainment Ltd (Infinite-Realities),
// CC BY 3.0 (https://creativecommons.org/licenses/by/3.0/). Its textures are re-toned to Mihir's skin by
// models/head-textures.py. On top of the scan, in code:
//   - the shape: a broader lower face and jaw, round "apple" cheeks, a wider nose with a rounder tip, a thick neck;
//   - open eyes: an almond opening cut into the scan's closed lids, with eyeballs, irises, corneas and lash lines;
//   - his beard and brows as fur shells (many stacked layers of short strands) following his coverage map;
//   - his hair: a mop of clumped curls over a dark volume, the fringe falling to his brows;
//   - his large soft-square grey glasses, resting on the bridge of the nose.
//
// Everything is modelled in the scan's own space (face toward +z, about 4.7 units chin to crown) inside one
// group that places it in the head group's frame used by room.js: origin at the top of the neck, the face
// toward -z, 1 unit = 9 cm.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const BASE = `${import.meta.env.BASE_URL}models/head/`;
const S = 0.5;                       // scan units to head units: 4.7 scan units chin to crown = 21 cm
const CHIN = -0.7;                   // the scan's chin (y), placed just under the head group's origin
const CUT = -1.25;                   // the scan is a bust; keep the neck down to here and drop the shoulders

let LOPSIDED = true;                 // the scan head's one-sided smile; the low-poly head turns it off
export const setLopsided = (v) => { LOPSIDED = v; };
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const g2 = (x, y, cx, cy, sx, sy) => Math.exp(-(((x - cx) / sx) ** 2) - (((y - cy) / sy) ** 2));

// ------------------------------------------------------------------ noise and random ----
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
const hash3 = (x, y, z) => { const h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return h - Math.floor(h); };
function noise3(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const f = (t) => t * t * (3 - 2 * t), u = f(x - xi), v = f(y - yi), w = f(z - zi);
  const L = (a, b, t) => a + (b - a) * t, h = (i, j, k) => hash3(xi + i, yi + j, zi + k);
  return L(L(L(h(0, 0, 0), h(1, 0, 0), u), L(h(0, 1, 0), h(1, 1, 0), u), v),
    L(L(h(0, 0, 1), h(1, 0, 1), u), L(h(0, 1, 1), h(1, 1, 1), u), v), w);
}

// ------------------------------------------------------------------ the face's shape ----
// eyes (scan space, the subject's left at +x): centre of the lid bulge, half width of the opening
// (the scan is a real, slightly asymmetric face: the left eye, +x, sits 0.045 higher)
// (the scan is a real, slightly asymmetric face; his eyes are set level, on the left one, +x)
// The eye's centre is the middle of the closed lid, from corner to corner (the lid's highest point is nearer the nose).
const EYE = { r: 0.225, half: 0.265, up: 0.05, lo: 0.066, tilt: 0.012,
  side: { 1: { x: 0.56, y: 1.765 }, [-1]: { x: 0.56, y: 1.765 } } };

/** Reshape the scan toward Mihir: broader, rounder lower face; full cheeks; a wider nose with a rounder tip; a thick neck. */
function reshape(p, n) {
  const ax = Math.abs(p.x);
  // the lower face and the jaw wider (the jaw about 93% of the cheeks, no taper to the chin)
  p.x *= 0.98 + 0.02 * smooth(1.75, 0.9, p.y) * smooth(-1.1, -0.4, p.y) + 0.02 * Math.exp(-(((p.y - 1.1) / 0.45) ** 2)) * smooth(1.0, 0.4, Math.abs(p.z - 1.2));
  // the ears a little higher (top at brow level, lobe at the nose base)
  const earW = smooth(1.45, 1.65, ax) * smooth(0.6, 0.2, p.z) * smooth(0.4, 0.75, p.y) * smooth(2.2, 1.9, p.y);
  p.y += 0.2 * earW + 0.45 * (p.y - 1.3) * earW;                 // larger, the top at brow level
  p.x += Math.sign(p.x) * 0.04 * earW * smooth(1.5, 1.85, ax);
  // Lee's skull is tall; his is rounder and lower on top (hidden under the hair)
  if (p.y > 3.0) p.y = 3.0 + (p.y - 3.0) * 0.84;
  // round cheeks, the "apples" at the line of the nose base
  const front = smooth(0.9, 1.6, p.z);
  p.addScaledVector(n, 0.075 * g2(ax, p.y, 0.8, 0.95, 0.32, 0.3) * front);
  p.addScaledVector(n, 0.04 * g2(ax, p.y, 0.95, 0.35, 0.3, 0.35) * front);
  // the nose: broader at the wings (alar width 1.1 x the gap between the eyes), the tip rounder and a touch upturned
  const nose = Math.exp(-(((p.y - 1.0) / 0.32) ** 2)) * smooth(1.85, 2.2, p.z) * smooth(0.62, 0.15, ax);
  p.x *= 1 - 0.06 * nose;
  // shorter (the scan's nose is long and projecting; his bridge is low to medium)
  p.z -= 0.11 * smooth(1.95, 2.5, p.z) * Math.exp(-(((p.y - 1.15) / 0.45) ** 2)) * smooth(0.55, 0.1, ax);
  const tip = g2(p.x, p.y, 0, 1.03, 0.24, 0.18) * smooth(2.2, 2.45, p.z);
  p.addScaledVector(n, 0.05 * tip); p.y += 0.03 * tip;
  // a fuller lower lip; the left corner of the mouth (+x) a touch higher, the closed one-sided smile
  p.addScaledVector(n, 0.03 * g2(p.x, p.y, 0, 0.34, 0.3, 0.07) * front);
  p.x *= 1 + 0.16 * g2(p.x, p.y, 0, 0.45, 0.55, 0.2) * front;    // a wide mouth: 5.2 cm, about 1.45 x the nose
  p.y += 0.065 * g2(p.x, p.y, 0.45, 0.46, 0.13, 0.1) * front * (LOPSIDED ? 1 : 0);
  // a shorter chin
  if (p.y < 0.1) p.y = 0.1 + (p.y - 0.1) * (1 - 0.1 * smooth(0.8, 1.8, p.z));
  // a short, thick neck that blends into the jaw
  const neck = smooth(-0.25, -1.15, p.y) * smooth(1.6, 0.6, p.z);
  p.x *= 1 + 0.15 * neck; p.z = 0.1 + (p.z - 0.1) * (1 + 0.12 * neck);
}

// ------------------------------------------------------------------ beard and brows ----
/** His beard at a point on the face (scan space, before reshaping). `cov` is his coverage map (0..1); from it
 *  `den` (how many strands) and `fade` (how long, as a fraction of `len`): dense wherever there is beard,
 *  shorter toward the edges, so the line fades like real stubble. Measured on the scan's midline: subnasale
 *  y 0.94, upper lip 0.62-0.46, the mouth at 0.46 (corners at |x| 0.45), lower lip 0.46-0.26, chin -0.6. */
function beardAt(p, out) {
  const ax = Math.abs(p.x), y = p.y, z = p.z;
  // the upper cheek line: 1.5 cm above the corner of the mouth, low across the cheek, up to the sideburn
  // (a clean diagonal, leaving bare skin between it and the top of the moustache)
  const cheekY = 0.6 + 0.45 * clamp(ax - 0.5, 0, 1.1);
  const gap = smooth(0.58, 0.64, ax) * smooth(0.82, 0.72, ax) * smooth(0.36, 0.44, y);   // beside the moustache ends
  const cheeks = smooth(cheekY + 0.1, cheekY - 0.1, y) * (1 - 0.25 * gap);
  const sideburn = smooth(1.3, 1.44, ax) * smooth(1.85, 1.7, y) * smooth(0.48, 0.58, z) * smooth(0.85, 0.72, z);
  // the moustache: from under the nose to over the edge of the upper lip, 6 cm wide, thickest at the centre;
  // its ends turn down past the corners of the mouth
  const mTop = 0.87 - 0.28 * (ax / 0.6) ** 2, mBot = 0.53 - 0.1 * (ax / 0.5) ** 2 - 0.2 * smooth(0.45, 0.6, ax);
  const moust = smooth(0.68, 0.6, ax) * smooth(mBot - 0.02, mBot + 0.03, y) * smooth(mTop + 0.05, mTop - 0.05, y);
  // the lips stay bare (the moustache overhangs the upper one); so do the nose and nostrils
  // the lower lip a curve: lowest at the centre (0.26), rising to the corners
  const lw = 0.56 - 0.14 * ((y - 0.45) / 0.2) ** 2, lb = 0.25 + 0.17 * (ax / 0.52) ** 2;
  const lips = smooth(lw + 0.06, lw - 0.01, ax) * smooth(lb - 0.05, lb + 0.01, y) * smooth(mBot + 0.04, mBot - 0.01, y) * (1 - 0.6 * moust);
  const nose = smooth(0.44, 0.32, ax) * smooth(0.88, 0.94, y);
  // the neck line 2-3 cm under the jaw, following it up toward the ear; nothing behind the jaw angle or on the ear
  const nl = -1.05 + 1.15 * smooth(1.9, 0.45, z), neck = smooth(nl - 0.08, nl + 0.08, y);
  // the back edge follows the jaw's ramus from the sideburn down to the angle of the jaw
  const zb = 0.48 + 0.22 * smooth(1.6, 0.1, y), back = smooth(zb - 0.14, zb + 0.14, z);
  const ear = smooth(1.45, 1.6, ax) * smooth(0.6, 0.72, y) * smooth(2.05, 1.95, y) * smooth(0.5, 0.35, z);
  const cov = clamp(Math.max(cheeks, moust, sideburn) * (1 - lips) * (1 - nose) * neck * back * (1 - ear), 0, 1);
  // the sparse patch under the lower lip (about 2 cm wide, half density); the slight gap at the philtrum
  const soul = smooth(0.25, 0.14, ax) * smooth(0.02, 0.08, y) * smooth(0.27, 0.21, y);
  const philtrum = smooth(0.06, 0.02, ax) * smooth(0.7, 0.78, y) * 0.35;
  // lengths: chin 15 mm, jaw 10 mm, cheeks 4-6 mm, sideburns 5 mm, moustache 13 mm (1 scan unit = 5 cm)
  let len = 0.08 + 0.05 * smooth(0.1, -0.6, y) * smooth(0.8, 0.2, ax);
  len *= 1 - 0.35 * smooth(0.6, 1.2, ax);                                         // shorter along the jaw sides
  const stubble = smooth(0.35, 0.6, y) * smooth(0.55, 0.75, ax);                  // the cheeks: 3-6 mm stubble, 60-70%
  len *= 1 - 0.65 * stubble;
  if (moust > 0.3) len = 0.1 + 0.05 * smooth(0.6, 0.1, ax);
  out.cov = cov * (1 - 0.6 * soul);
  len *= 1 - 0.85 * soul;                                          // the soul patch: short and sparse
  out.den = cov > 0.03 ? 0.98 * (1 - 0.65 * soul) * (1 - philtrum) * (1 - 0.32 * stubble) * smooth(0.03, 0.3, cov) : 0;
  out.fade = smooth(0.0, 0.85, cov) * (1 - 0.5 * soul);
  out.len = len; out.droop = moust > 0.3 ? 0.9 : 0.35 + 0.35 * smooth(0.2, -0.4, y);
  out.grey = 0.015 + 0.05 * soul;                                   // a few grey hairs, more under the lip
  out.side = 0;
  return out;
}

/** His brows: thick (9-11 mm), dark, a soft low arch peaking two thirds along, bushy at the inner ends; just
 *  above the top of the glasses. */
function browAt(p, out) {
  const ax = Math.abs(p.x), t = (ax - 0.2) / 0.8;
  out.cov = 0; out.den = 0; out.fade = 0; out.len = 0.12; out.droop = -0.45; out.grey = 0; out.side = Math.sign(p.x) * 1.2;
  if (t < -0.15 || t > 1.12 || p.z < 1.4) return out;
  const yc = 2.14 + 0.07 * Math.sin(Math.PI * clamp(t * 0.8, 0, 1)) - 0.05 * t;
  const half = 0.095 * (1 - 0.7 * clamp(t, 0, 1) ** 1.5);         // full at the inner end, tapering to the tail
  out.cov = smooth(half + 0.03, half - 0.015, Math.abs(p.y - yc)) * smooth(-0.2, 0.1, t) * smooth(1.12, 0.8, t);
  out.den = 0.8 * smooth(0.03, 0.4, out.cov);
  out.fade = 0.35 + 0.65 * out.cov;
  return out;
}

/** The same two fields in GLSL, evaluated per fragment on the interpolated scan position, so their edges are
 *  smooth curves at any distance instead of following the scan's triangles. Keep in step with beardAt/browAt. */
const FIELDS_GLSL = `
float sm(float a, float b, float x) { float t = clamp((x - a) / (b - a), 0.0, 1.0); return t * t * (3.0 - 2.0 * t); }
vec3 beardField(vec3 p) {                       // (density, length fraction, coverage)
  float ax = abs(p.x), y = p.y, z = p.z;
  float cheekY = 0.6 + 0.45 * clamp(ax - 0.5, 0.0, 1.1);
  float gap = sm(0.58, 0.64, ax) * sm(0.82, 0.72, ax) * sm(0.36, 0.44, y);
  float cheeks = sm(cheekY + 0.1, cheekY - 0.1, y) * (1.0 - 0.25 * gap);
  float sideburn = sm(1.3, 1.44, ax) * sm(1.85, 1.7, y) * sm(0.48, 0.58, z) * sm(0.85, 0.72, z);
  float mTop = 0.87 - 0.28 * pow(ax / 0.6, 2.0), mBot = 0.53 - 0.1 * pow(ax / 0.5, 2.0) - 0.2 * sm(0.45, 0.6, ax);
  float moust = sm(0.68, 0.6, ax) * sm(mBot - 0.02, mBot + 0.03, y) * sm(mTop + 0.05, mTop - 0.05, y);
  float lw = 0.56 - 0.14 * pow((y - 0.45) / 0.2, 2.0), lb = 0.25 + 0.17 * pow(ax / 0.52, 2.0);
  float lips = sm(lw + 0.06, lw - 0.01, ax) * sm(lb - 0.05, lb + 0.01, y) * sm(mBot + 0.04, mBot - 0.01, y) * (1.0 - 0.6 * moust);
  float nose = sm(0.44, 0.32, ax) * sm(0.88, 0.94, y);
  float nl = -1.05 + 1.15 * sm(1.9, 0.45, z), neck = sm(nl - 0.08, nl + 0.08, y);
  float zb = 0.48 + 0.22 * sm(1.6, 0.1, y), back = sm(zb - 0.14, zb + 0.14, z);
  float ear = sm(1.45, 1.6, ax) * sm(0.6, 0.72, y) * sm(2.05, 1.95, y) * sm(0.5, 0.35, z);
  float cov = clamp(max(max(cheeks, moust), sideburn) * (1.0 - lips) * (1.0 - nose) * neck * back * (1.0 - ear), 0.0, 1.0);
  float soul = sm(0.25, 0.14, ax) * sm(0.02, 0.08, y) * sm(0.27, 0.21, y);
  float phil = sm(0.06, 0.02, ax) * sm(0.7, 0.78, y) * 0.35;
  float stubble = sm(0.35, 0.6, y) * sm(0.55, 0.75, ax);
  float den = cov > 0.03 ? 0.98 * (1.0 - 0.65 * soul) * (1.0 - phil) * (1.0 - 0.32 * stubble) * sm(0.03, 0.3, cov) : 0.0;
  return vec3(den, sm(0.0, 0.85, cov) * (1.0 - 0.5 * soul), cov * (1.0 - 0.6 * soul));
}
vec3 browField(vec3 p) {
  float ax = abs(p.x), t = (ax - 0.2) / 0.8;
  if (t < -0.15 || t > 1.12 || p.z < 1.4) return vec3(0.0);
  float yc = 2.14 + 0.07 * sin(3.14159 * clamp(t * 0.8, 0.0, 1.0)) - 0.05 * t;
  float hw = 0.095 * (1.0 - 0.7 * pow(clamp(t, 0.0, 1.0), 1.5));
  float cov = sm(hw + 0.03, hw - 0.015, abs(p.y - yc)) * sm(-0.2, 0.1, t) * sm(1.12, 0.8, t);
  return vec3(0.8 * sm(0.03, 0.4, cov), 0.35 + 0.65 * cov, cov);
}`;

/** A trimmed beard or brow as one smooth volume: the face's own surface pushed out by the hair's length,
 *  tapering to nothing at the edges (so the line fades into stubble instead of stopping), shaded with fine
 *  strands that run down and forward. No cut-outs: it reads as dense groomed hair, not as dots. */
function hairVolume(face, field, smoothPasses = 6) {
  const pos = face.attributes.position, nor = face.attributes.normal, orig = face.attributes.aOrig, idx = face.index.array;
  const n = pos.count, h = new Float32Array(n), cov = new Float32Array(n), o = new THREE.Vector3(), f = {};
  for (let i = 0; i < n; i++) { o.fromBufferAttribute(orig, i); field(o, f); cov[i] = f.cov ?? f.den; h[i] = f.len * smooth(0.0, 0.7, cov[i]); }
  // smooth the heights over the mesh so the volume is soft and groomed
  const nb = Array.from({ length: n }, () => new Set());
  for (let t = 0; t < idx.length; t += 3) for (let k = 0; k < 3; k++) { nb[idx[t + k]].add(idx[t + (k + 1) % 3]); nb[idx[t + k]].add(idx[t + (k + 2) % 3]); }
  // the scan has duplicate vertices at UV seams: share heights between them
  const key = (i) => `${pos.getX(i).toFixed(4)},${pos.getY(i).toFixed(4)},${pos.getZ(i).toFixed(4)}`, twin = new Map();
  for (let i = 0; i < n; i++) { const k = key(i); if (twin.has(k)) { nb[i].add(twin.get(k)); nb[twin.get(k)].add(i); } else twin.set(k, i); }
  let H = h;
  for (let pass = 0; pass < smoothPasses; pass++) {
    const G = H.slice();
    for (let i = 0; i < n; i++) { let sum = H[i], c = 1; for (const j of nb[i]) { sum += H[j]; c++; } G[i] = sum / c; }
    H = G;
  }
  const tris = [];
  for (let t = 0; t < idx.length; t += 3) if (Math.max(H[idx[t]], H[idx[t + 1]], H[idx[t + 2]]) > 0.004) tris.push(idx[t], idx[t + 1], idx[t + 2]);
  const used = [...new Set(tris)], remap = new Map(used.map((v, i) => [v, i]));
  const P = new Float32Array(used.length * 3), A = new Float32Array(used.length * 2), Q = new Float32Array(used.length * 3), p = new THREE.Vector3(), q = new THREE.Vector3();
  used.forEach((v, i) => {
    p.fromBufferAttribute(pos, v); q.fromBufferAttribute(nor, v); o.fromBufferAttribute(orig, v);
    p.addScaledVector(q, H[v] + 0.006);
    P.set([p.x, p.y, p.z], i * 3); Q.set([o.x, o.y, o.z], i * 3);
    A.set([smooth(0.0, 0.05, H[v]), H[v]], i * 2);            // edge fade, thickness
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  g.setAttribute('aOrig', new THREE.BufferAttribute(Q, 3));
  g.setAttribute('aHair', new THREE.BufferAttribute(A, 2));
  g.setIndex(tris.map((v) => remap.get(v)));
  g.computeVertexNormals();
  return g;
}

/** Fine hair strands on a volume: streaks along the hair's flow (down, and out from the chin), darker in
 *  the grooves between clumps, the edge dissolving into separate short hairs over the skin. */
function hairVolumeMaterial(base, hi, name, scale = 1, alongX = false) {
  const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.62, sheen: 0.6, sheenColor: new THREE.Color('#3a2c24'), sheenRoughness: 0.5,
    specularIntensity: 0.25, transparent: true, depthWrite: true, envMapIntensity: 0.3 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uBase = { value: new THREE.Color(base) }; sh.uniforms.uHi = { value: new THREE.Color(hi) }; sh.uniforms.uScale = { value: scale };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aOrig;\nattribute vec2 aHair;\nvarying vec3 vO;\nvarying vec2 vH;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvO = aOrig; vH = aHair;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
uniform vec3 uBase, uHi; uniform float uScale; varying vec3 vO; varying vec2 vH;
float hh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hh(i), hh(i + vec2(1, 0)), f.x), mix(hh(i + vec2(0, 1)), hh(i + vec2(1, 1)), f.x), f.y); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
// strand space: across the flow (x, plus the curve round the jaw) and along it (y, stretched)
#ifdef ALONG_X
vec2 sp = vec2(vO.y, vO.x) * uScale;
#else
float ang = 0.35 * atan(vO.x, 1.6 - vO.y) + 0.5 * vO.x;        // a gentle fan, mostly straight down
vec2 sp = vec2(ang * 0.9, length(vec2(vO.x, vO.y - 0.95))) * uScale;
#endif
float across = sp.x * 140.0 + 3.0 * vn(sp * vec2(6.0, 2.0));
float strand = vn(vec2(across, sp.y * 9.0));                     // individual hairs
float clump = vn(vec2(sp.x * 22.0, sp.y * 4.0));                  // clumps and the grooves between them
float tone = 0.55 + 0.45 * strand * (0.6 + 0.4 * clump);
vec3 c = mix(uBase, uHi, pow(strand, 3.0) * 0.8) * tone;
diffuseColor.rgb = c;
// the edge: separate short hairs over the skin, fewer toward the outside
float edge = vH.x;
float hairs = vn(vec2(across * 1.6, sp.y * 30.0));
diffuseColor.a = clamp(smoothstep(0.0, 1.0, edge * 1.6 - 0.3 + 0.6 * hairs) , 0.0, 1.0);
if (diffuseColor.a < 0.04) discard;`);
  };
  if (alongX) m.defines = { ALONG_X: '' };
  m.customProgramCacheKey = () => `hairvol-${name}`;
  return m;
}

/** A material for fur shells: each fragment belongs to one strand (a cell of the root surface); a strand is
 *  there if its hash is under the local density, and reaches its own length. Darker at the roots. */
function furMaterial(root, tip, grey, cell, name, field = null) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, side: THREE.DoubleSide, envMapIntensity: 0.35 });
  if (field) m.defines = { FUR_FIELD: '', ...(field === 'brows' ? { FUR_BROWS: '' } : {}) };
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uCell = { value: cell };
    sh.uniforms.uRoot = { value: new THREE.Color(root) };
    sh.uniforms.uTip = { value: new THREE.Color(tip) };
    sh.uniforms.uGrey = { value: new THREE.Color(grey) };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aRoot;\nattribute vec3 aFur;\nattribute vec3 aOrig;\nvarying vec3 vRoot;\nvarying vec3 vFur;\nvarying vec3 vOrig;\nvarying vec3 vRootN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRoot = aRoot; vFur = aFur; vOrig = aOrig; vRootN = normal;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
uniform float uCell; uniform vec3 uRoot, uTip, uGrey; varying vec3 vRoot; varying vec3 vFur; varying vec3 vOrig; varying vec3 vRootN;
${FIELDS_GLSL}
float h31(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
vec3 cellId = floor(vRoot / uCell);
float h1 = h31(cellId), h2 = h31(cellId + 17.0), h3 = h31(cellId + 41.0);
float den = vFur.x, fade = 1.0;
#ifdef FUR_FIELD
#ifdef FUR_BROWS
vec3 F = browField(vOrig);
#else
vec3 F = beardField(vOrig);
#endif
den = F.x; fade = F.y;
#endif
if (h1 > den) discard;
float strand = fade * (0.45 + 0.55 * h2);
if (vFur.y > strand) discard;
float t = vFur.y / strand;
// each strand is round and tapers: a disc of its cell, off centre, shrinking toward the tip
vec3 fc = fract(vRoot / uCell) - 0.5 - (vec3(h2, h3, h1) - 0.5) * 0.3, rn = normalize(vRootN);
if (length(fc - dot(fc, rn) * rn) > 0.44 * (1.0 - 0.55 * t)) discard;
vec3 c = h3 < vFur.z ? uGrey : mix(uRoot, uTip, t * t);
c = mix(c, vec3(0.09, 0.055, 0.035), step(0.82, h3) * 0.6);   // a few warm brown hairs
diffuseColor.rgb = c * (0.45 + 0.55 * t) * (0.75 + 0.5 * h2);`);
  };
  m.customProgramCacheKey = () => `fur-${name}`;
  return m;
}

/** Fur shells over the triangles of `geo` where `field` gives coverage: `layers` copies, each pushed out a
 *  step further along the strand direction (the normal, drooped down and leaned sideways). */
function furShells(geo, field, layers, lift = 0.004) {
  const pos = geo.attributes.position, nor = geo.attributes.normal, idx = geo.index.array;
  const orig = geo.attributes.aOrig || pos;
  const n = pos.count, info = new Array(n), p = new THREE.Vector3(), q = new THREE.Vector3(), o3 = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    p.fromBufferAttribute(pos, i); q.fromBufferAttribute(nor, i); o3.fromBufferAttribute(orig, i);
    const f = field(o3, {});
    const dir = q.clone().add(new THREE.Vector3(f.side * 0.6, -f.droop, 0)).normalize();
    info[i] = { den: f.den, len: f.len, grey: f.grey, dir, root: p.clone(), n: q.clone(), o: o3.clone() };
  }
  // a triangle grows fur if the field is non-zero anywhere on it (corners, edge midpoints, centre)
  const tris = [], tmpF = {}, mid = new THREE.Vector3();
  const touched = (a, b, c) => {
    if (Math.max(info[a].den, info[b].den, info[c].den) > 0.005) return true;
    for (const [u, v, w] of [[0.5, 0.5, 0], [0, 0.5, 0.5], [0.5, 0, 0.5], [1 / 3, 1 / 3, 1 / 3]]) {
      mid.set(0, 0, 0).addScaledVector(info[a].o, u).addScaledVector(info[b].o, v).addScaledVector(info[c].o, w);
      if (field(mid, tmpF).den > 0.005) return true;
    }
    return false;
  };
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t], b = idx[t + 1], c = idx[t + 2];
    if (touched(a, b, c)) tris.push(a, b, c);
  }
  const used = [...new Set(tris)], remap = new Map(used.map((v, i) => [v, i])), m = used.length;
  const P = new Float32Array(m * layers * 3), N = new Float32Array(m * layers * 3), R = new Float32Array(m * layers * 3), F = new Float32Array(m * layers * 3);
  const Q = new Float32Array(m * layers * 3), I = [];
  for (let k = 0; k < layers; k++) {
    const t = (k + 1) / layers;
    used.forEach((v, i) => {
      const o = (k * m + i) * 3, f = info[v];
      P[o] = f.root.x + f.dir.x * (lift + f.len * t); P[o + 1] = f.root.y + f.dir.y * (lift + f.len * t); P[o + 2] = f.root.z + f.dir.z * (lift + f.len * t);
      N[o] = f.n.x; N[o + 1] = f.n.y; N[o + 2] = f.n.z;
      R[o] = f.root.x; R[o + 1] = f.root.y; R[o + 2] = f.root.z;
      F[o] = f.den; F[o + 1] = t; F[o + 2] = f.grey;
      Q[o] = f.o.x; Q[o + 1] = f.o.y; Q[o + 2] = f.o.z;
    });
    for (const v of tris) I.push(k * m + remap.get(v));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  g.setAttribute('aRoot', new THREE.BufferAttribute(R, 3));
  g.setAttribute('aFur', new THREE.BufferAttribute(F, 3));
  g.setAttribute('aOrig', new THREE.BufferAttribute(Q, 3));
  g.setIndex(I);
  return g;
}

// ------------------------------------------------------------------ the skin ----
function skinMaterial(tex) {
  const m = new THREE.MeshPhysicalMaterial({
    map: tex.skin, normalMap: tex.normal, normalScale: new THREE.Vector2(0.7, 0.7), roughnessMap: tex.rough, roughness: 1,
    sheen: 0.08, sheenColor: new THREE.Color('#e8b898'), sheenRoughness: 0.6, specularIntensity: 0.6,
  });
  // the eye openings: an almond cut into the closed lids, with a dark lash line along the upper lid
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uEye = { value: new THREE.Vector4(EYE.side[1].x, EYE.side[1].y, EYE.side[-1].x, EYE.side[-1].y) };
    sh.uniforms.uEyeShape = { value: new THREE.Vector2(EYE.half, EYE.tilt) };
    sh.uniforms.uLid = { value: new THREE.Vector2(EYE.up, EYE.lo) };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aOrig;\nvarying vec3 vScan;\nvarying vec3 vOrig;\nvarying float vFront;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvScan = position; vOrig = aOrig; vFront = smoothstep(0.15, 0.6, normal.z);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec4 uEye; uniform vec2 uEyeShape, uLid; varying vec3 vScan; varying vec3 vOrig; varying float vFront;\n' + FIELDS_GLSL)
      .replace('#include <normal_fragment_maps>', THREE.ShaderChunk.normal_fragment_maps.replace('mapN.xy *= normalScale;', 'mapN.xy *= normalScale * vFront;'))
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(0.5, roughnessFactor, vFront);')
      .replace('#include <color_fragment>', `#include <color_fragment>
diffuseColor.rgb = mix(vec3(0.27, 0.115, 0.048), diffuseColor.rgb, vFront);   // the plain mean where the map smears
// the lips a little rosier, the lower one catching the light along its top
if (vOrig.z > 1.8) {
  float lax = abs(vOrig.x), lb = 0.25 + 0.17 * pow(lax / 0.52, 2.0);
  float lower = smoothstep(0.52, 0.42, lax) * smoothstep(lb - 0.01, lb + 0.04, vOrig.y) * smoothstep(0.47, 0.43, vOrig.y);
  float upper = smoothstep(0.52, 0.42, lax) * smoothstep(0.46, 0.48, vOrig.y) * smoothstep(0.6, 0.55, vOrig.y);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.25, 0.09, 0.07), 0.3 * lower + 0.15 * upper);
  diffuseColor.rgb *= 1.0 + 0.12 * lower * smoothstep(0.34, 0.42, vOrig.y);
}
// the skin under the beard and brows: darker and cooler, the stubble's shadow
float under = max(beardField(vOrig).z, 1.2 * browField(vOrig).z);
diffuseColor.rgb *= vec3(1.0 - 0.72 * under, 1.0 - 0.75 * under, 1.0 - 0.76 * under);
// the line between the lips, and their corners
float ax = abs(vOrig.x);
if (vOrig.z > 1.8 && ax < 0.6) {
  float line = 1.0 - smoothstep(0.002, 0.012, abs(vOrig.y - 0.46 - 0.05 * smoothstep(0.3, 0.55, ax)));
  diffuseColor.rgb *= 1.0 - 0.18 * line * smoothstep(0.58, 0.4, ax);
}
if (vScan.z > 1.5) {
  vec2 ec = vScan.x > 0.0 ? uEye.xy : uEye.zw;
  float u = (abs(vScan.x) - ec.x) / uEyeShape.x;               // -1 at the inner corner, +1 at the outer
  if (abs(u) < 1.0) {
    float k = 1.0 - u * u;
    float yy = vScan.y - ec.y - u * uEyeShape.y;                // the outer corner a touch higher
    float up = uLid.x * pow(k, 0.65) * (1.0 - 0.18 * u);         // the upper lid peaks toward the inner third
    float lo = uLid.y * pow(k, 0.9);
    if (yy < up && yy > -lo) discard;
    float du = yy - up, dl = -lo - yy;                          // distance above the upper lid, below the lower
    float lash = smoothstep(-0.004, 0.0, du) * (1.0 - smoothstep(0.0, 0.03, du));
    float lower = smoothstep(-0.004, 0.0, dl) * (1.0 - smoothstep(0.0, 0.018, dl));
    float fold = smoothstep(0.015, 0.03, du) * (1.0 - smoothstep(0.05, 0.065, du));   // the lid fold, catching light
    diffuseColor.rgb *= 1.0 + 0.08 * fold * k;
    float crease = 1.0 - smoothstep(0.0, 0.016, abs(yy - up - 0.075));
    diffuseColor.rgb *= 1.0 - 0.22 * crease * smoothstep(0.1, 0.5, k);
    float bag = smoothstep(0.0, 0.05, -lo - yy) * (1.0 - smoothstep(0.08, 0.2, -lo - yy));   // the darker skin under the eyes
    diffuseColor.rgb *= (1.0 - 0.6 * lash * smoothstep(0.0, 0.25, k) - 0.35 * lower * k) * (1.0 - 0.24 * bag * k);
  }
}`);
  };
  m.customProgramCacheKey = () => 'mihir-skin';
  return m;
}

/** The scan's mesh, cropped at the neck and reshaped; vertex colours darken the skin under the beard and brows. */
function faceGeometry(src) {
  const pos = src.attributes.position, nor = src.attributes.normal, uv = src.attributes.uv, idx = src.index.array;
  // keep the triangles reaching above the cut, then flatten what hangs below onto it: a clean edge, no teeth
  const cutAt = (z) => CUT + 0.15 + 0.45 * smooth(0.2, -0.6, z);  // higher at the back: no shoulder flap
  const ok = (v) => pos.getY(v) > cutAt(pos.getZ(v));
  const keep = [];
  for (let t = 0; t < idx.length; t += 3) {
    if (ok(idx[t]) || ok(idx[t + 1]) || ok(idx[t + 2])) keep.push(idx[t], idx[t + 1], idx[t + 2]);
  }
  const used = [...new Set(keep)], remap = new Map(used.map((v, i) => [v, i])), m = used.length;
  const P = new Float32Array(m * 3), Q = new Float32Array(m * 3), U = new Float32Array(m * 2);
  const p = new THREE.Vector3(), n = new THREE.Vector3();
  used.forEach((v, i) => {
    p.fromBufferAttribute(pos, v); n.fromBufferAttribute(nor, v);
    p.y = Math.max(p.y, cutAt(p.z));
    Q.set([p.x, p.y, p.z], i * 3);
    reshape(p, n);
    P.set([p.x, p.y, p.z], i * 3); U.set([uv.getX(v), uv.getY(v)], i * 2);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  g.setAttribute('aOrig', new THREE.BufferAttribute(Q, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(U, 2));
  g.setIndex(keep.map((v) => remap.get(v)));
  weldedNormals(g);
  return g;
}

/** Vertex normals averaged over every vertex at the same position, so the scan's UV seams don't show as creases. */
function weldedNormals(g) {
  g.computeVertexNormals();
  const pos = g.attributes.position, nor = g.attributes.normal, key = (i) => `${pos.getX(i).toFixed(4)},${pos.getY(i).toFixed(4)},${pos.getZ(i).toFixed(4)}`;
  const sum = new Map();
  for (let i = 0; i < pos.count; i++) {
    const k = key(i), v = sum.get(k) || [0, 0, 0];
    v[0] += nor.getX(i); v[1] += nor.getY(i); v[2] += nor.getZ(i); sum.set(k, v);
  }
  for (let i = 0; i < pos.count; i++) {
    const v = sum.get(key(i)), l = Math.hypot(v[0], v[1], v[2]) || 1;
    nor.setXYZ(i, v[0] / l, v[1] / l, v[2] / l);
  }
}

// ------------------------------------------------------------------ the eyes ----
function eyeTexture() {
  const W = 512, H = 256, c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  // rows run from the front pole (top) to the back; the iris is 30 degrees from the pole, the pupil 12
  const g = x.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#0b0807'); g.addColorStop(0.048, '#0b0807'); g.addColorStop(0.058, '#2a1c14');
  g.addColorStop(0.1, '#1a120d'); g.addColorStop(0.14, '#150e0a'); g.addColorStop(0.155, '#0d0907');
  g.addColorStop(0.165, '#c9bcac'); g.addColorStop(0.3, '#aa9b8b'); g.addColorStop(0.55, '#9e8c7b'); g.addColorStop(1, '#b88a7c');
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  // the iris's radial fibres
  const r = rng(7);
  for (let i = 0; i < 260; i++) {
    const u = r() * W, y0 = 0.054 * H + r() * 0.015 * H, y1 = 0.115 * H + r() * 0.012 * H;
    x.strokeStyle = r() < 0.5 ? 'rgba(110,74,46,.55)' : 'rgba(20,12,8,.5)'; x.lineWidth = 1 + r() * 1.5;
    x.beginPath(); x.moveTo(u, y0); x.lineTo(u + (r() - 0.5) * 6, y1); x.stroke();
  }
  // faint vessels toward the corners
  for (let i = 0; i < 40; i++) {
    const u = r() * W, y = 0.32 * H + r() * 0.3 * H;
    x.strokeStyle = 'rgba(170,70,60,.18)'; x.lineWidth = 0.8; x.beginPath(); x.moveTo(u, y); x.lineTo(u + (r() - 0.5) * 30, y - r() * 30); x.stroke();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

function eyes(root, probe) {
  const parent = new THREE.Group(); root.add(parent);
  // the lid margins: a dark lash line along each upper lid, a fine one along the lower, on the face's surface
  const lash = new THREE.MeshStandardMaterial({ color: '#0e0a08', roughness: 0.8 });
  const lowLash = new THREE.MeshStandardMaterial({ color: '#3a241c', roughness: 0.7 });
  for (const s of [1, -1]) {
    const E = EYE.side[s], up = [], lo = [];
    for (let i = 0; i <= 24; i++) {
      const u = -1 + (2 * i) / 24, k = 1 - u * u, x = s * (E.x + u * EYE.half);
      const yu = E.y + u * EYE.tilt + EYE.up * Math.pow(k, 0.65) * (1 - 0.18 * u) + 0.008;
      const yl = E.y + u * EYE.tilt - EYE.lo * Math.pow(k, 0.9) - 0.004;
      up.push(new THREE.Vector3(x, yu, probe.z(x, yu) + 0.004 + 0.02 * k));
      lo.push(new THREE.Vector3(x, yl, probe.z(x, yl) + 0.002));
    }
    const r = (t) => 0.002 + 0.006 * Math.sin(Math.PI * Math.min(1, t * 1.15));
    parent.add(new THREE.Mesh(taperTube(up, r, 6), lash), new THREE.Mesh(taperTube(lo, (t) => 0.3 * r(t), 5), lowLash));
  }
  const eyeMat = new THREE.MeshPhysicalMaterial({ map: eyeTexture(), roughness: 0.35 });
  const cornea = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.02, transparent: true, opacity: 0.05, clearcoat: 1, clearcoatRoughness: 0, envMapIntensity: 2.2, depthWrite: false });
  const socket = new THREE.MeshStandardMaterial({ color: '#8a5448', roughness: 0.45 });
  const ball = new THREE.SphereGeometry(EYE.r, 48, 32).rotateX(Math.PI / 2);      // the texture's top pole looks forward (+z)
  const glass = new THREE.SphereGeometry(EYE.r * 1.015, 48, 32);
  const back = new THREE.SphereGeometry(1, 24, 16);
  for (const s of [1, -1]) {
    // as far forward as the face allows: the ball stays just behind the scan's closed lid everywhere over it
    const E = EYE.side[s];
    let z = 9;
    for (let i = 0; i < 400; i++) {
      const a = (i / 400) * 6.283 * 7, rr = EYE.r * 0.97 * Math.sqrt(i / 400), dx = rr * Math.cos(a), dy = rr * Math.sin(a);
      z = Math.min(z, probe.z(s * E.x + dx * 1.12, E.y - 0.01 + dy) - Math.sqrt(EYE.r ** 2 - dx * dx - dy * dy) - 0.006);
    }
    const e = new THREE.Mesh(ball, eyeMat);
    e.position.set(s * E.x, E.y - 0.01, z);
    e.rotation.y = 0;
    e.scale.set(1.12, 1, 1);                                                          // fills the almond to its corners
    const c = new THREE.Mesh(glass, cornea); e.add(c);
    // the catchlight: the key light's reflection on the cornea, up and to one side of the pupil
    const glint = new THREE.Mesh(new THREE.CircleGeometry(0.006, 12), new THREE.MeshBasicMaterial({ color: '#fff8ee', transparent: true, opacity: 0.4, toneMapped: false }));
    glint.position.set(-0.045 / 1.12, 0.05, EYE.r * 1.02); e.add(glint);
    const k = new THREE.Mesh(back, socket);                                           // the corners of the eye: caruncle and lid lining
    k.position.set(s * E.x, E.y - 0.01, z + 0.04); k.scale.set(0.2, 0.07, 0.1);
    e.castShadow = false; k.receiveShadow = true;
    parent.add(e, k);
  }
  return parent;
}

// ------------------------------------------------------------------ the hair ----
// spherical samples of the skull around O: the scan's furthest point in each direction, smoothed
const O = new THREE.Vector3(0, 1.6, 0.1), AZ = 72, EL = 48;

function skullField(geo) {
  const pos = geo.attributes.position, grid = new Float32Array(AZ * EL), d = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    d.fromBufferAttribute(pos, i).sub(O);
    const r = d.length(), a = Math.atan2(d.x, d.z), e = Math.asin(clamp(d.y / r, -1, 1));
    const ia = ((Math.floor((a / (2 * Math.PI) + 0.5) * AZ) % AZ) + AZ) % AZ, ie = clamp(Math.floor((e / Math.PI + 0.5) * EL), 0, EL - 1);
    grid[ie * AZ + ia] = Math.max(grid[ie * AZ + ia], r);
  }
  // fill the empty bins, then a max filter (so the ears are wrapped, not cut) and two blurs
  const at = (g, ie, ia) => g[clamp(ie, 0, EL - 1) * AZ + ((ia % AZ) + AZ) % AZ];
  let g = grid;
  for (let pass = 0; pass < 6; pass++) {
    const h = g.slice();
    for (let ie = 0; ie < EL; ie++) for (let ia = 0; ia < AZ; ia++) {
      if (g[ie * AZ + ia]) continue;
      let s = 0, c = 0;
      for (const [di, da] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const v = at(g, ie + di, ia + da); if (v) { s += v; c++; } }
      if (c) h[ie * AZ + ia] = s / c;
    }
    g = h;
  }
  const filt = (g, f) => { const h = g.slice(); for (let ie = 0; ie < EL; ie++) for (let ia = 0; ia < AZ; ia++) {
    const vs = []; for (let di = -1; di <= 1; di++) for (let da = -1; da <= 1; da++) vs.push(at(g, ie + di, ia + da)); h[ie * AZ + ia] = f(vs); } return h; };
  g = filt(g, (v) => Math.max(...v));
  g = filt(g, (v) => v.reduce((a, b) => a + b) / v.length);
  g = filt(g, (v) => v.reduce((a, b) => a + b) / v.length);
  return (dir) => {
    const a = Math.atan2(dir.x, dir.z), e = Math.asin(clamp(dir.y, -1, 1));
    const fa = (a / (2 * Math.PI) + 0.5) * AZ - 0.5, fe = clamp((e / Math.PI + 0.5) * EL - 0.5, 0, EL - 1);
    const ia = Math.floor(fa), ie = Math.floor(fe), ta = fa - ia, te = fe - ie;
    const v = (i, j) => at(g, i, j);
    return (v(ie, ia) * (1 - ta) + v(ie, ia + 1) * ta) * (1 - te) + (v(ie + 1, ia) * (1 - ta) + v(ie + 1, ia + 1) * ta) * te;
  };
}

/** How low the hair comes at azimuth a (0 = the face, +-pi = the back): the fringe line, over the ear tops, the nape. */
function hairline(a) {
  const A = Math.abs(a);
  if (A < 0.55) return 2.32;
  if (A < 1.25) return 2.32 - 0.85 * smooth(0.55, 1.25, A);
  if (A < 1.75) return 1.47 - 0.12 * smooth(1.25, 1.45, A);
  if (A < 2.4) return 1.35 - 0.88 * smooth(1.75, 2.4, A);
  return 0.47;
}

function hair(root, skull, M) {
  const parent = new THREE.Group(); root.add(parent);
  const rnd = rng(1234), dir = new THREE.Vector3(), tmp = new THREE.Vector3();
  // the volume over the skull: about 3 cm on top, 1.5-2 cm at the sides, thinning to the hairline; lumpy with clumps
  const thick = (d, y, a) => {
    const top = smooth(0.15, 0.95, d.y), backB = smooth(1.6, 2.8, Math.abs(a));
    const side = smooth(0.75, 0.2, d.y) * smooth(0.6, 1.4, Math.abs(a));
    const th = (0.05 + 0.08 * top + 0.03 * backB + 0.04 * smooth(-0.2, 0.8, d.x) * top) * (1 - 0.5 * side);   // close over the ears, the volume on top   // a touch fuller on his left, where the fringe lifts
    return th * Math.pow(smooth(hairline(a) - 0.05, hairline(a) + 0.8, y), 0.7);
  };
  const lumps = (p) => 0.22 * (noise3(p.x * 2.6, p.y * 2.6, p.z * 2.6) - 0.5) + 0.08 * (noise3(p.x * 5.5 + 9, p.y * 5.5, p.z * 5.5) - 0.5);
  const surf = (d, lift = 0) => {                       // the hair surface along unit direction d
    const rs = skull(d), y = O.y + d.y * rs, a = Math.atan2(d.x, d.z);
    const th = thick(d, y, a);
    const p = tmp.copy(d).multiplyScalar(rs).add(O);
    return { r: rs + 0.07 + th + (th > 0.05 ? lumps(p) * smooth(0.05, 0.3, th) : 0) + lift, rs, y, a, th };
  };

  // 1. the dark volume: a lat-long sheet over the skull, kept where the hair grows
  const NA = 180, NE = 110, V = [], I = [], keep = [];
  for (let ie = 0; ie <= NE; ie++) for (let ia = 0; ia <= NA; ia++) {
    const e = -0.35 + (Math.PI / 2 + 0.35) * ie / NE, a = -Math.PI + 2 * Math.PI * ia / NA;
    dir.set(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e));
    const s = surf(dir), jitter = 0.12 * (noise3(Math.cos(a) * 3, Math.sin(a) * 3, e * 3) - 0.5) + 0.16 * (noise3(Math.cos(a) * 9 + 4, Math.sin(a) * 9, e * 4) - 0.5);
    // below the hairline the sheet sinks under the skin, so the hair meets the face along an irregular line
    const fr = smooth(0.9, 0.5, Math.abs(a));                    // in front the fringe locks alone cover the forehead
    const below = smooth(hairline(a) + jitter + 0.04 + 0.4 * fr, hairline(a) + jitter - 0.12 + 0.3 * fr, s.y), r = s.r + (s.rs - 0.05 - s.r) * below;
    V.push(O.x + dir.x * r, O.y + dir.y * r, O.z + dir.z * r);
    keep.push(s.y > hairline(a) - 0.3);
  }
  const W = NA + 1;
  for (let ie = 0; ie < NE; ie++) for (let ia = 0; ia < NA; ia++) {
    const a = ie * W + ia, b = a + 1, c = a + W, d = c + 1;
    if (keep[a] && keep[b] && keep[c] && keep[d]) I.push(a, c, b, b, c, d);
  }
  const base = new THREE.BufferGeometry();
  base.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); base.setIndex(I); base.computeVertexNormals();
  const baseMesh = new THREE.Mesh(base, M.hairBase);
  baseMesh.castShadow = baseMesh.receiveShadow = true; parent.add(baseMesh);
  // short fuzz over the volume, so its surface reads as hair rather than a shell
  const fuzz = furShells(base, () => ({ den: 0.6, len: 0.1, droop: 0.25, grey: 0.01, side: 0 }), 8, 0.003);
  const fuzzMesh = new THREE.Mesh(fuzz, furMaterial('#100b09', '#2c1f16', '#6e6a66', 0.02, 'hairfuzz'));
  fuzzMesh.castShadow = false; fuzzMesh.receiveShadow = true; fuzzMesh.userData.noAO = true; parent.add(fuzzMesh);

  // 2. the curls: thick clumps (2-4 cm waves) that start on the volume and wander away from the crown (the
  // part is off centre, opposite the way the fringe sweeps) down the sides and back, each in its own direction
  const crown = new THREE.Vector3(-0.35, 4.3, -0.5);
  const flow = (p, d, o) => {
    const f = tmp.copy(p).sub(crown).normalize().multiplyScalar(0.7).add(new THREE.Vector3(0, -0.6, 0));
    f.x += o.wx + 1.4 * (noise3(p.x * 0.9 + o.k, p.y * 0.9, p.z * 0.9 + 5) - 0.5);
    f.z += o.wz + 1.4 * (noise3(p.x * 0.9 + 3, p.y * 0.9 + o.k, p.z * 0.9) - 0.5);
    f.y += 0.6 * (noise3(p.x * 0.9, p.y * 0.9 + 7, p.z * 0.9 + o.k) - 0.5);
    return f.addScaledVector(d, -f.dot(d)).normalize();
  };
  const cards = [];
  const curl = (p0, o) => {
    const pts = [], ns = [], sides = [], p = p0.clone(), d = new THREE.Vector3(), up = new THREE.Vector3(), f = new THREE.Vector3();
    let s = 0, ph = rnd() * 6.283;
    while (s < o.len) {
      d.copy(p).sub(O).normalize();
      f.copy(o.flow ? o.flow(p, d) : flow(p, d, o));
      const st = o.R ? 0.012 : 0.03; p.addScaledVector(f, st); s += st;
      d.copy(p).sub(O).normalize();
      const q = surf(d, o.lift);
      // the fringe stops at the top of the glasses; elsewhere a little below the hairline
      const A = Math.abs(q.a), floorY = A < 0.95 ? o.floor ?? 2.12 : A < 1.8 ? 1.02 + 0.25 * smooth(1.2, 0.95, A) : hairline(q.a) - 0.3 - 0.25 * noise3(q.a * 3, 1, 2);
      if (q.y < floorY) break;
      p.copy(d).multiplyScalar(q.r).add(O);
      ph += st / o.period * 6.283;
      up.crossVectors(f, d).normalize();
      if (o.R) {
        // a ringlet: a band of strands coiling round an axis that runs along the head, so it stands off
        // the volume by up to two coil radii and breaks the outline into bumps
        const R = o.R * (1 - 0.35 * s / o.len), c = Math.cos(ph), sn = Math.sin(ph);
        pts.push(p.clone().addScaledVector(d, R * (0.75 + c)).addScaledVector(up, R * sn));
        ns.push(d.clone().multiplyScalar(c).addScaledVector(up, sn)); sides.push(f.clone());
        continue;
      }
      pts.push(p.clone().addScaledVector(d, o.amp * (0.5 + 0.5 * Math.sin(ph))).addScaledVector(up, o.amp * Math.cos(ph)));
      // the lock lies along the head, twisting a little as it waves
      const tw = 0.6 * Math.sin(ph + 1.3);
      ns.push(d.clone()); sides.push(up.clone().multiplyScalar(Math.cos(tw)).addScaledVector(d, Math.sin(tw)));
    }
    if (pts.length > 5) cards.push(lockCard(pts, ns, sides, o.r * 2.2, o.color));
  };
  const seed = (test) => {
    for (let tries = 0; tries < 400; tries++) {
      dir.set(rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1); if (dir.lengthSq() > 1) continue; dir.normalize();
      const q = surf(dir);
      if (q.th > 0.015 && test(q, dir)) return dir.clone().multiplyScalar(q.r).add(O);
    }
    return null;
  };
  const colour = () => {
    const c = new THREE.Color('#1E1612'), t = rnd();
    if (t < 0.02) return c.set('#5e5a56');                    // a few grey strands
    if (t < 0.12) return c.set('#3a2c22').lerp(new THREE.Color('#1e1712'), 0.5 * rnd());   // warm brown, where the light catches
    return c.lerp(new THREE.Color('#2e2016'), Math.pow(rnd(), 1.5) * 0.8);
  };
  const opts = (o) => ({ k: rnd() * 40, wx: (rnd() - 0.5) * 1.4, wz: (rnd() - 0.5) * 1.4, color: colour(), ...o });
  // loose 2-4 cm waves: each lock swings about 1-1.5 cm either side as it goes
  for (let i = 0; i < 600; i++) {
    const p = seed((q) => q.y > 2.9 || rnd() < 0.6); if (!p) continue;        // denser over the crown
    const top = smooth(2.6, 3.6, p.y);                                          // fuller on top, close at the sides
    curl(p, opts({ len: 0.6 + 0.5 * rnd(), amp: (0.05 + 0.07 * rnd()) * (0.6 + 0.4 * top), period: 0.6 + 0.35 * rnd(), lift: 0.03 * rnd() * top, r: 0.045 + 0.03 * rnd() }));
  }
  // ringlets: loose 2-4 cm curls (coil radius 0.7-1.1 cm), clumped, each wandering its own way
  // (big loose clumps: a coil of 1.5-2.5 cm that makes about half to one turn along its length)
  for (let i = 0; i < 380; i++) {
    const p = seed((q) => q.y > 2.6 || rnd() < 0.4); if (!p) continue;
    const top = smooth(2.4, 3.6, p.y), len = 0.6 + 0.5 * rnd();
    const R = (0.07 + 0.07 * rnd()) * (0.6 + 0.6 * top), pitch = len * (0.7 + 0.9 * rnd());   // loose, messy waves
    curl(p, opts({ R, period: pitch, len, lift: -0.04, r: 0.07 + 0.05 * rnd() }));
  }
  // the fringe: ringlets from the front of the top, falling forward to the brows and sweeping across from the front of the top, falling forward to the top of the glasses and sweeping
  // across (+x, his left as the photos show it), each tapering to its own tip
  const nBefore = cards.length;
  const locks = [[-0.95, 2.22], [-0.72, 2.1], [-0.5, 2.16], [-0.28, 2.04], [-0.06, 2.12], [0.05, 2.06], [0.16, 2.08], [0.38, 2.14], [0.6, 2.04], [0.8, 2.12], [0.98, 2.24]];   // over the brows and the tops of the lenses   // to the top of the glasses, uneven
  for (let i = 0; i < 400; i++) {
    const [lx, ly] = locks[i % locks.length];
    const p = seed((q, d) => Math.abs(q.a) < 0.9 && q.y > 2.7 && q.y < 3.35 && Math.abs(d.x * 2.2 - (lx - 0.35)) < 0.4); if (!p) continue;
    const k = rnd() * 40, tip = new THREE.Vector3(lx + (rnd() - 0.5) * 0.12, ly, 2.4);
    const fl = (pp, d) => {
      const f = tmp.subVectors(tip, pp); f.y = Math.min(f.y, -0.2); f.normalize();
      f.x += 0.15 + 0.7 * (noise3(pp.x * 1.5 + k, pp.y * 1.5, pp.z) - 0.5);
      return f.addScaledVector(d, -f.dot(d)).normalize();
    };
    if (i % 4 !== 0) curl(p, opts({ flow: fl, len: 1.9, amp: 0.04 + 0.05 * rnd(), period: 0.7 + 0.4 * rnd(), lift: 0.06 + 0.1 * rnd(), r: 0.07 + 0.04 * rnd(), floor: ly + rnd() * 0.15 }));
    else { const R = 0.1 + 0.08 * rnd(); curl(p, opts({ flow: fl, R, period: 0.5 + 0.5 * rnd(), len: 1.7, lift: 0.0, r: 0.07 + 0.04 * rnd(), floor: ly - 0.04 + rnd() * 0.16 })); }
  }
  parent.userData.fringe = cards.length - nBefore;
  // flyaways on the crown
  for (let i = 0; i < 40; i++) {
    const p = seed((q) => q.y > 3.2); if (!p) continue;
    curl(p, opts({ len: 0.35 + 0.35 * rnd(), amp: 0.07, period: 0.5, lift: 0.1 + 0.1 * rnd(), r: 0.012 }));
  }
  parent.userData.cards = cards.length;
  const curls = new THREE.Mesh(mergeGeometries(cards), hairCardMaterial());
  curls.castShadow = curls.receiveShadow = true; curls.userData.noAO = true; parent.add(curls);
  return parent;
}

/** A tube along points with radius r(t), t = 0..1. */
function taperTube(pts, r, radial = 6) {
  const curve = new THREE.CatmullRomCurve3(pts), n = pts.length * 3;
  const g = new THREE.TubeGeometry(curve, n, 1, radial);
  const pos = g.attributes.position, c = new THREE.Vector3(), q = new THREE.Vector3();
  for (let i = 0; i <= n; i++) {
    curve.getPointAt(i / n, c);
    for (let j = 0; j <= radial; j++) {
      const k = i * (radial + 1) + j;
      q.fromBufferAttribute(pos, k).sub(c).multiplyScalar(r(i / n)).add(c); pos.setXYZ(k, q.x, q.y, q.z);
    }
  }
  return g;
}

/** A lock of hair as a card: a ribbon along the points, `w` wide, narrowing to the tip, textured with strands. */
function lockCard(pts, ns, sides, w, color) {
  const n = pts.length, P = [], N = [], U = [], C = [], I = [], tip = new THREE.Color('#3e3026');
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), half = (w / 2) * (1 - 0.92 * t ** 1.6) * (0.7 + 0.3 * smooth(0, 0.1, t));
    const c = color.clone().multiplyScalar(0.7 + 0.3 * smooth(0, 0.3, t)).lerp(tip, 0.35 * t * t);
    for (const e of [-1, 1]) {
      const q = pts[i].clone().addScaledVector(sides[i], e * half);
      P.push(q.x, q.y, q.z); N.push(ns[i].x, ns[i].y, ns[i].z); U.push((e + 1) / 2, t); C.push(c.r, c.g, c.b);
    }
  }
  for (let i = 0; i < n - 1; i++) { const a = 2 * i; I.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  g.setIndex(I);
  return g;
}

/** The strands painted on every lock: about 90 fine wavy hairs across, denser in the middle, each ending at
 *  its own length so the lock thins out to a ragged tip. Alpha-tested, so it sorts like solid geometry. */
let hairCardMat = null;
function hairCardMaterial() {
  if (hairCardMat) return hairCardMat;
  const W = 256, H = 1024, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const x = cv.getContext('2d'), r = rng(99);
  for (let i = 0; i < 200; i++) {
    const u = W * (0.5 + 0.5 * Math.sign(r() - 0.5) * Math.pow(r(), 1.4)), end = H * (0.55 + 0.45 * Math.sqrt(r()));
    const l = 150 + Math.floor(70 * r()), wv = 1.5 + 3 * r(), ph = r() * 6.28;
    x.strokeStyle = `rgb(${l},${l},${l})`; x.lineWidth = 0.9 + 1.2 * r();
    x.beginPath(); x.moveTo(u, 0);
    for (let y = 0; y <= end; y += 16) x.lineTo(u + wv * Math.sin(ph + y / 90) * (1 + y / H), y);
    x.stroke();
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.flipY = false;
  hairCardMat = new THREE.MeshPhysicalMaterial({ map: t, alphaTest: 0.35, side: THREE.DoubleSide, vertexColors: true, roughness: 0.62, envMapIntensity: 0.15,
    specularIntensity: 0.35, specularColor: new THREE.Color('#7A5230'), sheen: 0.3, sheenColor: new THREE.Color('#5A3A24'), sheenRoughness: 0.5 });
  hairCardMat.alphaToCoverage = true;

  return hairCardMat;
}

// ------------------------------------------------------------------ the glasses ----
/** A soft square: a superellipse w x h, squarer at the top (exponent eTop) and rounder, more oval, below. */
function softSquare(path, w, h, eTop = 2.6, eBot = 2.3, steps = 112, inner = 0) {
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * 2 * Math.PI, c = Math.cos(t), s = Math.sin(t), e = s >= 0 ? eTop : eBot;
    let x = (w / 2) * Math.sign(c) * Math.abs(c) ** (2 / e);
    const y = (h / 2) * Math.sign(s) * Math.abs(s) ** (2 / e);
    // panto: the lower inner corner cut back from the nose (inner = the nose side, -1 or +1)
    if (inner && Math.sign(x) === inner && y < 0) x -= inner * 0.05 * w * smooth(0, -h / 2, y) * Math.abs(c);
    if (i === 0) path.moveTo(x, y); else path.lineTo(x, y);
  }
  return path;
}

/** The anti-reflective coating's teal glare: a soft diagonal sheen, added over each lens. */
function lensGlare() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 128, 128);
  g.addColorStop(0, 'rgba(46,139,122,0)'); g.addColorStop(0.22, 'rgba(46,139,122,0)'); g.addColorStop(0.34, 'rgba(70,170,150,.5)');
  g.addColorStop(0.48, 'rgba(46,139,122,0)'); g.addColorStop(1, 'rgba(46,139,122,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: 0.12, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
}

/** Probes against the face: its depth (z) in front at (x, y), and its side (|x|) at (y, z), read from height
 *  maps rasterised once from the mesh (the nearest surface, as a ray from outside would hit it). */
function surfaceProbe(face) {
  const pos = face.attributes.position, idx = face.index.array, R = 0.01;
  // a height map over (u, v) keeping the largest h; axes are attribute components 0=x 1=y 2=z
  const raster = (iu, iv, ih, sign, u0, u1, v0, v1) => {
    const W = Math.ceil((u1 - u0) / R) + 1, H = Math.ceil((v1 - v0) / R) + 1, map = new Float32Array(W * H).fill(-Infinity);
    const c = (i, k) => pos.array[i * 3 + k];
    for (let t = 0; t < idx.length; t += 3) {
      const [i, j, k] = [idx[t], idx[t + 1], idx[t + 2]];
      const ax = (c(i, iu) - u0) / R, ay = (c(i, iv) - v0) / R, bx = (c(j, iu) - u0) / R, by = (c(j, iv) - v0) / R, cx = (c(k, iu) - u0) / R, cy = (c(k, iv) - v0) / R;
      const ha = sign * c(i, ih), hb = sign * c(j, ih), hc = sign * c(k, ih);
      const d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy); if (Math.abs(d) < 1e-12) continue;
      const x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx))), x1 = Math.min(W - 1, Math.ceil(Math.max(ax, bx, cx)));
      const y0 = Math.max(0, Math.floor(Math.min(ay, by, cy))), y1 = Math.min(H - 1, Math.ceil(Math.max(ay, by, cy)));
      for (let Y = y0; Y <= y1; Y++) for (let X = x0; X <= x1; X++) {
        const l1 = ((by - cy) * (X - cx) + (cx - bx) * (Y - cy)) / d, l2 = ((cy - ay) * (X - cx) + (ax - cx) * (Y - cy)) / d, l3 = 1 - l1 - l2;
        if (l1 < -0.01 || l2 < -0.01 || l3 < -0.01) continue;
        const h = l1 * ha + l2 * hb + l3 * hc, o = Y * W + X;
        if (h > map[o]) map[o] = h;
      }
    }
    return (u, v, fallback) => {
      const fx = clamp((u - u0) / R, 0, W - 1.001), fy = clamp((v - v0) / R, 0, H - 1.001), X = Math.floor(fx), Y = Math.floor(fy), tx = fx - X, ty = fy - Y;
      const g = (x, y) => map[y * W + x];
      const vals = [g(X, Y), g(X + 1, Y), g(X, Y + 1), g(X + 1, Y + 1)];
      if (vals.some((q) => q === -Infinity)) { const m = Math.max(...vals); return m === -Infinity ? fallback : m; }
      return (vals[0] * (1 - tx) + vals[1] * tx) * (1 - ty) + (vals[2] * (1 - tx) + vals[3] * tx) * ty;
    };
  };
  const front = raster(0, 1, 2, 1, -2.4, 2.4, -1.4, 4.4);
  const side = { 1: raster(2, 1, 0, 1, -2.6, 2.8, -1.4, 4.4), [-1]: raster(2, 1, 0, -1, -2.6, 2.8, -1.4, 4.4) };
  return {
    z: (x, y) => front(x, y, 0),
    x: (s, y, z) => side[s](z, y, 1.8),
  };
}

/** Large soft-square "panto" frames (lens about 5.3 x 4.3 cm, wider than tall), matte translucent smoky grey
 *  plastic, a high keyhole bridge, pads resting on the sides of the nose, thick temples running back over the
 *  ear tops. Placed against the face itself: as close as the nose and lashes allow. */
// round wire frames (his photo, 2026-12-04): lenses about 4.9 cm across, a thin wire rim. `E` rounds the
// lens (2 = a circle, higher = squarer); the low-poly head sets its own.
const GLASSES = { LW: 0.98, LH: 0.98, CX: 0.58, CY: 1.7, E: 2, wire: 0.012 };
function glasses(parent, M, probe) {
  const { LW, LH, CX, CY, E, wire } = GLASSES, RIM = 0.018, WRAP = 0.1, TILT = -0.04;
  const rimGeo = {}, lensGeo = {};
  for (const s of [1, -1]) {
    const loop = softSquare(new THREE.Path(), LW + RIM, LH + RIM, E, E, 96, 0).getPoints(96).map((q) => new THREE.Vector3(q.x, q.y, 0));
    rimGeo[s] = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(loop, true), 128, wire, 8, true);
    lensGeo[s] = new THREE.ShapeGeometry(softSquare(new THREE.Shape(), LW + 0.01, LH + 0.01, E, E, 96, 0));
  }
  const glare = lensGlare();
  // the frame's depth: the nearest that clears the face by 3 mm everywhere on the rim (and 1 cm at the eyes)
  const ol = softSquare(new THREE.Path(), LW + 2 * RIM, LH + 2 * RIM, E, E, 96, 0).getPoints(48), outline = { 1: ol, [-1]: ol };
  const place = (s, Z) => new THREE.Object3D().translateX(s * CX).translateY(CY).translateZ(Z);
  let Z = 2.0;
  for (; Z < 2.8; Z += 0.01) {
    let ok = true;
    for (const s of [1, -1]) {
      const o = place(s, Z); o.rotation.set(TILT, s * WRAP, 0); o.updateMatrix();
      for (const q of outline[s]) {
        const p = new THREE.Vector3(q.x, q.y, -0.045).applyMatrix4(o.matrix);
        if (p.z < probe.z(p.x, p.y) + 0.015) { ok = false; break; }
      }
      const eye = new THREE.Vector3(0, 0.1, -0.045).applyMatrix4(o.matrix);
      if (eye.z < probe.z(eye.x, eye.y) + 0.1) ok = false;
      if (!ok) break;
    }
    if (ok) break;
  }
  const g = new THREE.Group(); parent.add(g);
  for (const s of [1, -1]) {
    const lens = new THREE.Group(); lens.position.set(s * CX, CY, Z);
    lens.rotation.set(TILT, s * WRAP, 0);                        // a touch in at the bottom, wrapped round the face
    const rim = new THREE.Mesh(rimGeo[s], M.rim); rim.castShadow = true;
    const glass = new THREE.Mesh(lensGeo[s], M.lens); glass.renderOrder = 2;
    const sheen = new THREE.Mesh(lensGeo[s], glare); sheen.position.z = 0.004; sheen.renderOrder = 3;
    lens.add(rim, glass, sheen); g.add(lens);
    lens.updateMatrix();
    const local = (x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(lens.matrix);
    // the temple: a hinge block on the outer top corner, then the arm along the side of the head, a few mm
    // off it, over the top of the ear and down behind it
    const hinge = local(s * (LW / 2 + RIM * 0.55), LH * 0.12, -0.02);
    const blk = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.05, 0.08), M.rim); blk.position.copy(hinge).add(new THREE.Vector3(0, 0, -0.06)); g.add(blk);
    const path = [hinge.clone().add(new THREE.Vector3(0, 0, -0.12))];
    for (const [y, z] of [[CY + 0.32, 1.5], [CY + 0.3, 0.9], [CY + 0.28, 0.4], [1.9, 0.05], [1.66, -0.22]]) {
      path.push(new THREE.Vector3(s * (probe.x(s, y, z) + 0.06), y, z));
    }
    g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(path), 48, 0.016, 8), M.rim));
  }
  // the bridge: a keyhole arch high on the nose
  const inL = new THREE.Vector3(-(CX - LW / 2 - RIM * 0.4), CY + 0.14, Z - 0.01), inR = inL.clone().setX(-inL.x);
  const bz = Math.max(Z + 0.02, probe.z(0, CY + 0.3) + 0.06);
  const bridge = new THREE.CatmullRomCurve3([inL, new THREE.Vector3(-0.08, CY + 0.2, bz - 0.01), new THREE.Vector3(0, CY + 0.22, bz), new THREE.Vector3(0.08, CY + 0.2, bz - 0.01), inR]);
  g.add(new THREE.Mesh(new THREE.TubeGeometry(bridge, 24, 0.018, 8), M.rim));
  return g;
}

// ------------------------------------------------------------------ assembly ----
let assets = null;
function loadAssets() {
  if (assets) return assets;
  const tl = new THREE.TextureLoader();
  const tex = (name, srgb) => tl.loadAsync(BASE + name).then((t) => { if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; });
  assets = Promise.all([new GLTFLoader().loadAsync(BASE + 'head.glb'), tex('skin.jpg', true), tex('normal.jpg'), tex('rough.jpg')])
    .then(([gltf, skin, normal, rough]) => {
      let geo = null; gltf.scene.traverse((o) => { if (o.isMesh && !geo) geo = o.geometry; });
      return { geo, tex: { skin, normal, rough } };
    });
  return assets;
}

/** Build Mihir's head into `group` (the head group's frame). Resolves once the scan has loaded. */
export async function buildHead(group, M) {
  const { geo, tex } = await loadAssets();
  const t0 = performance.now(), lap = {};
  const mark = (k) => { lap[k] = Math.round(performance.now() - t0); };
  const scan = new THREE.Group();
  scan.rotation.y = Math.PI;                                          // the scan faces +z; the head group's face is -z
  scan.scale.setScalar(S);
  scan.position.set(0, -CHIN * S - 0.05, 0.25 * S + 0.02);
  group.add(scan);

  const face = faceGeometry(geo);
  const skin = new THREE.Mesh(face, skinMaterial(tex));
  skin.castShadow = skin.receiveShadow = true; scan.add(skin);
  mark('face');
  const probe = surfaceProbe(face);
  const eyeGroup = eyes(scan, probe);
  const beard = new THREE.Mesh(hairVolume(face, beardAt, 8), hairVolumeMaterial('#1f1813', '#5a4a3f', 'beard'));
  beard.castShadow = true; beard.receiveShadow = true; beard.userData.noAO = true; beard.renderOrder = 1; scan.add(beard);
  const brows = new THREE.Mesh(hairVolume(face, browAt, 3), hairVolumeMaterial('#140f0c', '#3a2d24', 'brows', 0.8, true));
  brows.receiveShadow = true; brows.userData.noAO = true; brows.renderOrder = 1; scan.add(brows);
  mark('fur');
  const hairGroup = hair(scan, skullField(face), M);
  mark('hair');
  const frames = glasses(scan, M, probe);
  mark('glasses');
  if (import.meta.env.DEV) console.log('head build ms', JSON.stringify(lap));
  group.userData.head = { skin, beard, brows, eyes: eyeGroup, hair: hairGroup, glasses: frames };
  return group;
}

// the parts the low-poly head (lowpoly-head.js) builds on
export { GLASSES, rng, noise3, smooth, clamp, eyes, O, skullField, hairline, surfaceProbe, glasses, loadAssets, beardAt, reshape, EYE, S, CHIN, CUT };
