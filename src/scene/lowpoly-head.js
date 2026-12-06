// lowpoly-head.js: Mihir's head as a faceted low-poly bust, after the concept render he picked
// (~/.kiro/crew/workspace/room-hifi/concept-gemini.png): flat-shaded facets, a clean two-tone face (warm
// skin, near-black beard and moustache as raised facets, a soul patch, the lower lip), chunky taupe-brown
// locks of hair flicking outward with a fringe falling over the forehead, and thin round grey wire glasses.
//
// The surface still starts from the LPS head scan (Lee Perry-Smith, (c) I-R Entertainment Ltd, CC BY 3.0),
// simplified to about 1,800 facets, reshaped toward him, and coloured per facet. Same frame as head.js:
// built in scan space, placed in the head group (origin at the top of the neck, face toward -z).
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { SimplifyModifier } from 'three/addons/modifiers/SimplifyModifier.js';
import { setLopsided } from './head.js';
import { GLASSES, rng, noise3, smooth, clamp, eyes, O, skullField, hairline, surfaceProbe, glasses, loadAssets, beardAt, reshape, EYE, S, CHIN, CUT } from './head.js';

const DEV_Q = import.meta.env.DEV ? new URLSearchParams(location.search) : new URLSearchParams();
const KEEP_VERTS = +(DEV_Q.get('verts') || 1500);      // the simplified head: about 2,900 facets (picked by a gpt-5.6-sol review)
const SMOOTH = DEV_Q.has('smooth');                     // dev: smooth shading instead of flat facets

// ------------------------------------------------------------------ what each facet is ----
const SKIN = new THREE.Color('#b9835f'), BEARD = new THREE.Color('#1d1b1c'), LIP = new THREE.Color('#9a5f48'), BROW = new THREE.Color('#2a221d'), PEACH = new THREE.Color('#d6a07a'), SHADE = new THREE.Color('#8e5f45');

/** What grows at a point of the face (scan space, before reshaping): 'beard', 'lip', 'brow' or 'skin'. */
function zone(o) {
  const ax = Math.abs(o.x), y = o.y, z = o.z, front = z > 1.55;
  if (front) {
    // brows: low charcoal arches just over the rims, full at the inner end and tapering out
    const t = (ax - 0.2) / 0.82;
    if (t > -0.08 && t < 1.05 && o.z > 1.5) {
      const yc = 2.08 + 0.015 * Math.sin(Math.PI * clamp(t * 0.8, 0, 1)) - 0.05 * t;
      if (Math.abs(y - yc) < 0.055 - 0.035 * clamp(t, 0, 1) ** 1.5) return 'brow';
    }
    // the moustache: two sloping wings from under the nose over the upper lip, a small notch at the centre
    // of its lower edge, the ends narrowing into connectors that run down past the corners to the beard
    const mTop = 0.87 - 0.32 * (ax / 0.7) ** 2, mBot = 0.53 - 0.08 * (ax / 0.5) ** 2 + 0.11 * smooth(0.11, 0.03, ax);
    if (ax < 0.7 && y < mTop && y > mBot && y < 0.9) return 'beard';
    if (ax > 0.47 && ax < 0.66 && y > 0.1 && y < 0.6) return 'beard';
    // the lower lip, bare, a shallow bow on its top edge
    const lb = 0.24 + 0.16 * (ax / 0.5) ** 2;
    if (ax < 0.47 && y <= mBot && y > lb) return 'lip';
    // the soul patch: wide under the lip, narrowing to the chin beard; bare skin either side of it
    const sp = 0.23 - 0.1 * clamp((lb - y) / 0.25, 0, 1);
    if (ax < sp && y > lb - 0.3 && y <= lb - 0.03) return 'beard';
    if (ax < 0.4 && y > lb - 0.26 && y <= lb) return 'skin';
  }
  // the cheek line: level along the jaw, a little above the mouth, rising gently toward the ear
  const cheek = 0.42 + 0.42 * clamp((ax - 0.6) / 0.9, 0, 1) ** 1.5;
  if (y > cheek) return 'skin';
  return beardAt(o, {}).cov > 0.22 ? 'beard' : 'skin';
}

// ------------------------------------------------------------------ the face ----
/** The scan cropped at the neck, welded, simplified, reshaped; the beard raised; one colour per facet. */
/** One half of the scan (x >= 0) cropped at the neck, welded and simplified, then mirrored, so the two sides
 *  of the face are exact reflections. Vertices on the centre line are pinned to x = 0 so the halves meet. */
function symmetricHalf(src, keepVerts) {
  const pos = src.attributes.position, idx = src.index.array;
  const cutAt = (z) => CUT + 0.15 + 0.45 * smooth(0.2, -0.6, z);
  const P = [];
  for (let t = 0; t < idx.length; t += 3) {
    const vs = [idx[t], idx[t + 1], idx[t + 2]];
    if (Math.max(pos.getX(vs[0]), pos.getX(vs[1]), pos.getX(vs[2])) <= 0) continue;   // the subject's left half only
    if (!vs.some((v) => pos.getY(v) > cutAt(pos.getZ(v)))) continue;
    for (const v of vs) P.push(Math.max(0, pos.getX(v)), Math.max(pos.getY(v), cutAt(pos.getZ(v))), pos.getZ(v));
  }
  let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g = mergeVertices(g, 1e-4);
  // pin the seam: SimplifyModifier must not move centre-line vertices off x = 0, so collapse only others
  g = new SimplifyModifier().modify(g, Math.max(0, g.attributes.position.count - keepVerts));
  if (!g.index) g = mergeVertices(g, 1e-4);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) if (p.getX(i) < 0.012) p.setX(i, 0);   // snap the seam
  // mirror: the right half is the left with x negated and the winding reversed
  const n = p.count, I = g.index.array, M = new Float32Array(n * 6), J = [];
  for (let i = 0; i < n; i++) { M.set([p.getX(i), p.getY(i), p.getZ(i)], i * 3); M.set([-p.getX(i), p.getY(i), p.getZ(i)], (n + i) * 3); }
  const va = new THREE.Vector3(), vb = new THREE.Vector3(), vc = new THREE.Vector3();
  for (let t = 0; t < I.length; t += 3) {
    va.fromBufferAttribute(p, I[t]); vb.fromBufferAttribute(p, I[t + 1]); vc.fromBufferAttribute(p, I[t + 2]);
    if (vb.clone().sub(va).cross(vc.clone().sub(va)).lengthSq() < 1e-8) continue;
    J.push(I[t], I[t + 1], I[t + 2]); J.push(n + I[t], n + I[t + 2], n + I[t + 1]);
  }
  let m = new THREE.BufferGeometry(); m.setAttribute('position', new THREE.BufferAttribute(M, 3)); m.setIndex(J);
  m = mergeVertices(m, 1e-5);                                     // weld the seam
  return m;
}

/** Reshape a point toward him, symmetrically: reshape() on the left side, mirrored for the right. */
function symReshape(v, nv) {
  const s = Math.sign(v.x) || 1;
  v.x *= s; nv.x *= s;
  reshape(v, nv);
  v.x *= s; nv.x *= s;
}

/** The zones are colour regions; a facet crossing a boundary is split along it, so the beard's edge runs
 *  straight through the facets instead of stepping from triangle to triangle. `zv(o)` is a signed value
 *  per zone pair, here: beard-ness from the zone of the point. Splits each triangle at most once per edge. */
function splitByZone(flat) {
  const pa = flat.attributes.position, oa = flat.attributes.aOrig, outP = [], outO = [], outZ = [];
  const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const push = (P3, O3, z) => { for (let k = 0; k < 3; k++) { outP.push(P3[k].x, P3[k].y, P3[k].z); outO.push(O3[k].x, O3[k].y, O3[k].z); } outZ.push(z); };
  // find where the zone changes along an edge, by bisection on the original positions
  const cross = (o1, o2, z1) => { let lo = 0, hi = 1; const q = new THREE.Vector3(); for (let i = 0; i < 10; i++) { const m = (lo + hi) / 2; q.lerpVectors(o1, o2, m); if (zone(q) === z1) lo = m; else hi = m; } return (lo + hi) / 2; };
  for (let t = 0; t < pa.count; t += 3) {
    A.fromBufferAttribute(pa, t); B.fromBufferAttribute(pa, t + 1); C.fromBufferAttribute(pa, t + 2);
    a.fromBufferAttribute(oa, t); b.fromBufferAttribute(oa, t + 1); c.fromBufferAttribute(oa, t + 2);
    const za = zone(a), zb = zone(b), zc = zone(c);
    if (za === zb && zb === zc) { push([A, B, C], [a, b, c], za); continue; }
    // rotate so the odd one out is first
    let P3 = [A, B, C], O3 = [a, b, c], Z = [za, zb, zc];
    const odd = Z[0] !== Z[1] && Z[0] !== Z[2] ? 0 : Z[1] !== Z[0] && Z[1] !== Z[2] ? 1 : 2;
    P3 = [P3[odd], P3[(odd + 1) % 3], P3[(odd + 2) % 3]]; O3 = [O3[odd], O3[(odd + 1) % 3], O3[(odd + 2) % 3]]; Z = [Z[odd], Z[(odd + 1) % 3], Z[(odd + 2) % 3]];
    const t1 = cross(O3[0], O3[1], Z[0]), t2 = cross(O3[0], O3[2], Z[0]);
    const P1 = P3[0].clone().lerp(P3[1], t1), P2 = P3[0].clone().lerp(P3[2], t2), O1 = O3[0].clone().lerp(O3[1], t1), O2 = O3[0].clone().lerp(O3[2], t2);
    push([P3[0], P1, P2], [O3[0], O1, O2], Z[0]);
    push([P1, P3[1], P3[2]], [O1, O3[1], O3[2]], Z[1]);
    push([P1, P3[2], P2], [O1, O3[2], O2], Z[2] === Z[1] ? Z[1] : Z[2]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(outP, 3));
  g.setAttribute('aOrig', new THREE.Float32BufferAttribute(outO, 3));
  return { geo: g, zones: outZ };
}

/** The face: symmetric, reshaped, the beard raised, the zones split cleanly, one colour per facet. */
function lowPolyFace(src) {
  const g = symmetricHalf(src, Math.round(KEEP_VERTS / 2));
  g.computeVertexNormals();
  const p = g.attributes.position, nrm = g.attributes.normal, n = p.count;
  const orig = new Float32Array(n * 3), v = new THREE.Vector3(), nv = new THREE.Vector3(), o = new THREE.Vector3();
  // the beard's raise blends over the boundary, so the split edge is a gentle step, not a cliff
  const raise = (q) => {
    const zn = zone(q);
    const nearMouth = smooth(0.75, 0.55, Math.abs(q.x)) * smooth(0.0, 0.15, q.y) * smooth(0.95, 0.7, q.y) * smooth(1.7, 1.9, q.z);
    if (zn === 'beard') return (0.04 + 0.1 * smooth(0.2, -0.5, q.y) * smooth(0.9, 0.2, Math.abs(q.x))) * (1 - 0.7 * nearMouth);
    return zn === 'brow' ? 0.03 : 0;
  };
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(p, i); nv.fromBufferAttribute(nrm, i); o.copy(v);
    orig.set([o.x, o.y, o.z], i * 3);
    symReshape(v, nv);
    v.x *= 1 + 0.1 * smooth(0.35, -0.3, o.y) * smooth(1.2, 1.9, o.z);   // a broader, rounder chin
    v.addScaledVector(nv, raise(o));
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.setAttribute('aOrig', new THREE.BufferAttribute(orig, 3));
  g.computeVertexNormals();
  const indexed = g;
  const { geo: flat, zones } = splitByZone(g.toNonIndexed());
  const fo = flat.attributes.aOrig, cols = new Float32Array(fo.count * 3), c = new THREE.Color();
  for (let t = 0, f = 0; t < fo.count; t += 3, f++) {
    o.set(0, 0, 0);
    for (let k = 0; k < 3; k++) o.x += fo.getX(t + k) / 3, o.y += fo.getY(t + k) / 3, o.z += fo.getZ(t + k) / 3;
    const zn = zones[f];
    c.copy(zn === 'beard' ? BEARD : zn === 'lip' ? LIP : zn === 'brow' ? BROW : SKIN);
    if (zn === 'skin') {
      const ax = Math.abs(o.x), lit = Math.max(smooth(2.25, 2.6, o.y), smooth(0.45, 0.75, ax) * smooth(1.6, 1.2, ax) * smooth(0.7, 0.95, o.y) * smooth(1.5, 1.3, o.y), smooth(0.25, 0.1, ax) * smooth(0.85, 1.1, o.y) * smooth(1.7, 1.4, o.y));
      const socket = smooth(0.15, 0.3, ax) * smooth(0.95, 0.8, ax) * smooth(1.5, 1.6, o.y) * smooth(2.05, 1.92, o.y) * smooth(1.55, 1.7, o.z);
      c.lerp(PEACH, 0.6 * lit).lerp(SHADE, 0.15 * socket);
    }
    // a facet's tone from a hash of its mirrored centre, so both sides match; the beard varies less now
    const h = Math.abs(Math.sin(Math.abs(o.x) * 127.1 + o.y * 311.7 + o.z * 74.7) * 43758.5453) % 1;
    c.multiplyScalar((zn === 'beard' ? 0.9 : 0.94) + (zn === 'beard' ? 0.16 : 0.12) * h);
    for (let k = 0; k < 3; k++) cols.set([c.r, c.g, c.b], (t + k) * 3);
  }
  flat.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  flat.computeVertexNormals();
  return { indexed, flat };
}

/** Flat facets in their own colours; the eye openings cut out as almonds with a dark lash line above. */
function faceMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: !SMOOTH, roughness: 0.78, metalness: 0 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uEye = { value: new THREE.Vector4(EYE.side[1].x, EYE.side[1].y, EYE.side[-1].x, EYE.side[-1].y) };
    sh.uniforms.uShape = { value: new THREE.Vector4(EYE.half, EYE.tilt, EYE.up, EYE.lo) };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vScan;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvScan = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec4 uEye, uShape; varying vec3 vScan;')
      .replace('#include <color_fragment>', `#include <color_fragment>
if (vScan.z > 1.5) {
  vec2 ec = vScan.x > 0.0 ? uEye.xy : uEye.zw;
  float u = (abs(vScan.x) - ec.x) / uShape.x;
  if (abs(u) < 1.15) {
    float k = max(0.0, 1.0 - u * u), yy = vScan.y - ec.y - u * uShape.y;
    float up = uShape.z * pow(k, 0.65) * (1.0 - 0.18 * u), lo = uShape.w * pow(k, 0.9);
    if (abs(u) < 1.0 && yy < up && yy > -lo) discard;
    float du = yy - up;
    float lash = step(-0.002, du) * (1.0 - smoothstep(0.02, 0.04, du)) * smoothstep(0.0, 0.12, k + 0.05);
    float wing = step(1.0, abs(u)) * (1.0 - smoothstep(0.0, 0.03, abs(yy))) * (1.0 - smoothstep(1.0, 1.15, abs(u)));
    diffuseColor.rgb *= 1.0 - 0.85 * max(lash, wing);
  }
}`);
  };
  m.customProgramCacheKey = () => 'lowpoly-face';
  return m;
}

// ------------------------------------------------------------------ the hair ----
const HAIR = ['#3a332e', '#2f2925', '#4a4039', '#5a5048'].map((h) => new THREE.Color(h));

/** A lock: a three-sided blade along `pts`, `w` wide at the root, tapering to a point. */
function lockBlade(pts, outs, w, color, out) {
  const n = pts.length, ring = [];
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), along = pts[Math.min(n - 1, i + 1)].clone().sub(pts[Math.max(0, i - 1)]).normalize();
    const side = new THREE.Vector3().crossVectors(along, outs[i]).normalize(), half = (w / 2) * (1 - 0.72 * t ** 1.4);              // blunt, rounded tips, no needles
    const up = outs[i].clone().multiplyScalar(half * 0.7);
    ring.push([pts[i].clone().addScaledVector(side, -half), pts[i].clone().add(up), pts[i].clone().addScaledVector(side, half)]);
  }
  const P = [];
  const tri = (a, b, c) => P.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
  for (let i = 0; i < n - 1; i++) for (let k = 0; k < 3; k++) {
    const a = ring[i][k], b = ring[i][(k + 1) % 3], c = ring[i + 1][k], d = ring[i + 1][(k + 1) % 3];
    tri(a, c, b); tri(b, c, d);
  }
  tri(ring[0][0], ring[0][2], ring[0][1]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  const C = new Float32Array(P.length), rnd = out.rnd;
  for (let f = 0; f < P.length / 9; f++) {
    const c = color.clone().multiplyScalar(0.85 + 0.3 * rnd());
    for (let k = 0; k < 3; k++) C.set([c.r, c.g, c.b], f * 9 + k * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(C, 3));
  out.list.push(g);
}

function lowPolyHair(root, faceGeo) {
  const parent = new THREE.Group(); root.add(parent);
  const skull = skullField(faceGeo), rnd = rng(42), out = { list: [], rnd };
  const crown = new THREE.Vector3(0, 4.4, -0.3);           // on the centre line: the sides flow alike
  const at = (d) => { const r = skull(d), y = O.y + d.y * r, a = Math.atan2(d.x, d.z); return { r, y, a }; };
  // 1. the volume under the locks: a coarse faceted cap, lumpy, dark
  const NA = 30, NE = 14, V = [], I = [], keepV = [], dir = new THREE.Vector3();
  for (let ie = 0; ie <= NE; ie++) for (let ia = 0; ia <= NA; ia++) {
    const e = -0.3 + (Math.PI / 2 + 0.3) * ie / NE, a = -Math.PI + 2 * Math.PI * ia / NA;
    dir.set(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e));
    const q = at(dir), top = smooth(0.1, 0.9, dir.y);
    const r = q.r + 0.05 + 0.2 * top + 0.1 * (noise3(Math.abs(dir.x) * 3, dir.y * 3, dir.z * 3) - 0.5);
    V.push(O.x + dir.x * r, O.y + dir.y * r, O.z + dir.z * r);
    keepV.push(q.y > hairline(a) + (Math.abs(a) < 0.9 ? 0.25 : Math.abs(a) < 2.2 ? 0.3 : 0));
  }
  for (let ie = 0; ie < NE; ie++) for (let ia = 0; ia < NA; ia++) {
    const a = ie * (NA + 1) + ia, b = a + 1, c = a + NA + 1, d = c + 1;
    if (keepV[a] && keepV[b] && keepV[c] && keepV[d]) I.push(a, c, b, b, c, d);
  }
  let cap = new THREE.BufferGeometry(); cap.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); cap.setIndex(I); cap = cap.toNonIndexed();
  const CC = new Float32Array(cap.attributes.position.count * 3);
  for (let f = 0; f < CC.length / 9; f++) { const c = HAIR[2].clone().multiplyScalar(0.8 + 0.25 * rnd()); for (let k = 0; k < 3; k++) CC.set([c.r, c.g, c.b], f * 9 + k * 3); }
  cap.setAttribute('color', new THREE.BufferAttribute(CC, 3));
  out.list.push(cap);

  // 2. the locks: from evenly spread roots over the scalp, flowing away from the crown, arcing off the head
  // and flicking out at the tip
  const lock = (d0, o) => {
    const pts = [], outs = [], d = d0.clone(), f = new THREE.Vector3();
    const N = 6;
    for (let i = 0; i < N; i++) {
      const s = i / (N - 1), q = at(d);
      const side = smooth(0.7, 0.1, d.y);
      const lift = 0.14 - 0.08 * side + o.arc * (1 - 0.6 * side) * Math.sin(Math.PI * Math.min(1, s * 1.1)) + o.flick * s * s;
      const p = d.clone().multiplyScalar(q.r + lift).add(O);
      if (i > 1 && p.y < o.floor) break;
      pts.push(p); outs.push(d.clone());
      f.copy(o.flow(p, d)); f.addScaledVector(d, -f.dot(d)).normalize();
      d.addScaledVector(f, o.len / (N - 1) / Math.max(q.r, 1)).normalize();
    }
    if (pts.length >= 3) lockBlade(pts, outs, o.w, o.color, out);
  };
  const awayFromCrown = (k) => (p) => {
    const f = p.clone().sub(crown).normalize().add(new THREE.Vector3(0, -0.5, 0));
    f.x += 0.8 * (noise3(p.x * 0.8 + k, p.y * 0.8, p.z * 0.8) - 0.5); f.z += 0.8 * (noise3(p.x * 0.8, p.y * 0.8 + k, p.z * 0.8) - 0.5);
    return f;
  };
  const M = 60;
  for (let i = 0; i < M; i++) {
    // a Fibonacci sphere: evenly spread roots
    const yy = 1 - (i + 0.5) / M * 1.2, rr = Math.sqrt(Math.max(0, 1 - yy * yy)), th = i * 2.39996;
    const d = new THREE.Vector3(Math.cos(th) * rr, yy, Math.sin(th) * rr).normalize(), q = at(d);
    const front = Math.abs(q.a) < 0.95;
    if (q.y < hairline(q.a) + (front ? 0.45 : 0.1)) continue;
    // a clump: two or three broad locks from neighbouring roots, sharing a flow, each its own length
    const k = rnd() * 30, n = 2 + Math.floor(rnd() * 2), arc = 0.1 + 0.14 * rnd(), flick = 0.15 + 0.25 * rnd();
    if (d.x < 0) continue;                                       // roots on one side only; mirrored below
    for (let j = 0; j < n; j++) {
      const dj = d.clone().add(new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(0.12)).normalize();
      lock(dj, { flow: awayFromCrown(k), len: 0.6 + 0.6 * rnd(), w: 0.62 + 0.28 * rnd(), arc: arc * (0.8 + 0.4 * rnd()), flick,
        floor: front ? 2.45 : Math.abs(q.a) < 2.1 ? 2.15 : hairline(q.a) + 0.1, color: HAIR[Math.floor(rnd() * HAIR.length)] });
    }
  }
  // mirror the scalp locks (everything so far except the cap, which is symmetric already)
  for (const g of out.list.slice(1)) {
    const m = g.clone(); m.scale(-1, 1, 1);
    const ps = m.attributes.position.array;                     // reverse the winding after the mirror
    for (let i = 0; i < ps.length; i += 9) for (let k = 0; k < 3; k++) { const t = ps[i + 3 + k]; ps[i + 3 + k] = ps[i + 6 + k]; ps[i + 6 + k] = t; }
    out.list.push(m);
  }
  // the fringe: heavy locks from the front of the top, falling forward over the forehead to just above the
  // glasses, sweeping across; one long lock curling down over the middle
  for (let i = 0; i < 6; i++) {
    const x = -0.85 + 1.7 * (i / 5) + 0.05 * (rnd() - 0.5);
    const d = new THREE.Vector3(x * 0.55, 0.66, 0.6).normalize();
    const sweep = 0.45 + 0.25 * rnd(), k = rnd() * 20;
    lock(d, { flow: (p) => new THREE.Vector3(sweep + 0.3 * (noise3(p.x + k, p.y, p.z) - 0.5), -0.8, 0.5), len: 1.05 + 0.25 * rnd(), w: 0.68 + 0.08 * rnd(),
      arc: 0.12 + 0.05 * rnd(), flick: 0.2 + 0.1 * rnd(), floor: 2.42 + 0.1 * rnd(), color: HAIR[Math.floor(rnd() * HAIR.length)] });
  }
  // two curved tips falling to just above the brows, and the outer lock flicking out past the temple
  for (const [x, c] of [[-0.25, 1], [0.2, 3]]) {
    lock(new THREE.Vector3(x, 0.72, 0.69).normalize(), { flow: () => new THREE.Vector3(0.35, -1, 0.35), len: 1.45, w: 0.36, arc: 0.07, flick: 0.22, floor: 2.18, color: HAIR[c] });
  }
  lock(new THREE.Vector3(0.62, 0.66, 0.42).normalize(), { flow: () => new THREE.Vector3(1, -0.4, 0.2), len: 1.3, w: 0.55, arc: 0.1, flick: 0.35, floor: 2.0, color: HAIR[3] });

  const geo = mergeGeometries(out.list);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.85, side: THREE.DoubleSide }));
  mesh.castShadow = mesh.receiveShadow = true;
  parent.add(mesh);
  return parent;
}

/** The eyeball's map: rows run from the front pole; a flat near-black iris (30 degrees), then warm whites. */
function flatEyeTexture() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 256;
  const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, '#120c09'); g.addColorStop(0.155, '#1c130e'); g.addColorStop(0.165, '#d8ccbc'); g.addColorStop(0.6, '#cbbba8'); g.addColorStop(1, '#a88a78');
  x.fillStyle = g; x.fillRect(0, 0, 64, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ------------------------------------------------------------------ assembly ----
/** Build the low-poly head into `group` (the head group's frame). Resolves once the scan has loaded. */
export async function buildHead(group, M) {
  setLopsided(false);
  const { geo } = await loadAssets();
  const scan = new THREE.Group();
  scan.rotation.y = Math.PI;
  scan.scale.setScalar(S);
  scan.position.set(0, -CHIN * S - 0.05, 0.25 * S + 0.02);
  group.add(scan);
  EYE.half = 0.3; EYE.up = 0.064; EYE.lo = 0.066;              // calm almond eyes, as in the concept
  Object.assign(GLASSES, { LW: 1.08, LH: 1.02, CX: 0.63, CY: 1.6, E: 2.25, wire: 0.02 });   // soft rounded polygons
  const { indexed, flat } = lowPolyFace(geo);
  const skin = new THREE.Mesh(flat, faceMaterial());
  skin.castShadow = skin.receiveShadow = true; scan.add(skin);
  const probe = surfaceProbe(indexed);
  const eyeGroup = eyes(scan, probe);
  // matte eyes, as in the concept: no glossy cornea or catchlight, a flat near-black iris on warm whites
  const flatEye = flatEyeTexture();
  eyeGroup.traverse((m) => {
    if (!m.material) return;
    if (m.material.transparent) m.visible = false;
    else if (m.material.isMeshPhysicalMaterial && m.material.map) { m.material.map = flatEye; m.material.emissiveMap = flatEye; m.material.emissive.set('#7a6a5c'); m.material.emissiveIntensity = 0.22; m.material.roughness = 0.85; m.material.envMapIntensity = 0.3; m.material.needsUpdate = true; }
  });
  const hairGroup = lowPolyHair(scan, indexed);
  const frames = glasses(scan, M, probe);
  group.userData.head = { skin, eyes: eyeGroup, hair: hairGroup, glasses: frames };
  return group;
}
