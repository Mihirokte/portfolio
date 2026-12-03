// build.mjs — turns room.models.mjs into watertight GLBs with Forma.
//   node models/build.mjs           build every model
//   node models/build.mjs bed ps5   build some
// Each model's Forma-Pipe script is written to models/forma/<name>.forma (kept in the repo, so the shapes
// can be read and edited without this file) and evaluated with `forma eval --strict`. Its parts are unioned
// into one watertight solid; where two parts meet in a way the union cannot resolve (faces that coincide
// exactly), the build unions greedily instead and the parts that would break it form a second solid, and
// so on. Every solid is checked watertight with no non-manifold edges, or the build fails. Each solid is
// then compacted (vertices welded and indexed, normals and UVs dropped: the room recomputes normals with
// a crease angle) and the solids of a model are written as one GLB, one mesh per solid, to public/models/.
// The GLBs are committed, so the site builds without Forma installed.
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync, readFileSync, statSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import models from './room.models.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const src = join(here, 'forma'), out = join(here, '..', 'public', 'models'), tmp = join(tmpdir(), 'forma-build');
for (const d of [src, out, tmp]) mkdirSync(d, { recursive: true });
const forma = process.env.FORMA || 'forma';

/** Runs a script; returns the parsed JSON report, or null when Forma rejects it. */
function run(script, glb = null) {
  const file = join(tmp, 'x.forma');
  writeFileSync(file, script);
  try {
    return JSON.parse(execFileSync(forma, ['eval', '--strict', '--json', ...(glb ? ['--out', glb] : []), file], { encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'pipe'] }));
  } catch (e) { if (process.env.DEBUG) console.log("  run failed:", String(e.stdout || "").slice(0, 200), String(e.stderr || "").slice(0, 200), e.message.slice(0, 200)); return null; }
}
const sound = (r, k) => r && r.ok && r.parts[k] && r.parts[k].watertight && r.parts[k].non_manifold_edges === 0;

/** Splits a generated script into its part definitions and the final union line. */
function parse(script, name) {
  const all = script.trim().split('\n');
  const final = all.find((l) => l.startsWith(`${name} =`));
  // the parts are the ones the model's own union line names (helper solids for cuts are not parts)
  const order = [...final.slice(name.length + 2).matchAll(/\b(p\d+)\b/g)].map((m) => m[1]);
  return { body: all.filter((l) => l !== final).join('\n'), order: [...new Set(order)] };
}

/** The parts grouped into solids that each union cleanly. */
function solids(name, body, order) {
  const all = `${body}\nU = ${order[0]}${order.slice(1).map((k) => ` | add(${k})`).join('')}\n`;
  if (sound(run(all), 'U')) return [order];
  const groups = [];
  for (const k of order) {
    let placed = false;
    for (const g of groups) {
      const s = `${body}\nU = ${[...g, k][0]}${[...g, k].slice(1).map((x) => ` | add(${x})`).join('')}\n`;
      if (sound(run(s), 'U')) { g.push(k); placed = true; break; }
    }
    if (!placed) groups.push([k]);
  }
  return groups;
}

// ---------------------------------------------------------------- GLB in and out ----
function readGlb(path) {
  const b = readFileSync(path);
  const jl = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + jl).toString());
  const bin = b.subarray(20 + jl + 8);
  const acc = (i) => {
    const a = j.accessors[i], v = j.bufferViews[a.bufferView], n = a.type === 'VEC3' ? 3 : a.type === 'VEC2' ? 2 : 1;
    const off = (v.byteOffset || 0) + (a.byteOffset || 0);
    return a.componentType === 5126 ? new Float32Array(bin.buffer.slice(bin.byteOffset + off, bin.byteOffset + off + a.count * n * 4))
      : a.componentType === 5125 ? new Uint32Array(bin.buffer.slice(bin.byteOffset + off, bin.byteOffset + off + a.count * 4))
      : new Uint16Array(bin.buffer.slice(bin.byteOffset + off, bin.byteOffset + off + a.count * 2));
  };
  return j.meshes[0].primitives.map((p) => {
    const pos = acc(p.attributes.POSITION);
    const idx = p.indices !== undefined ? acc(p.indices) : Uint32Array.from({ length: pos.length / 3 }, (_, i) => i);
    return { material: j.materials[p.material].name, pos, idx };
  });
}
/** Welds vertices that share a position (to 1e-4) and reindexes: positions and indices only. */
function weld({ material, pos, idx }) {
  const map = new Map(), P = [], I = [];
  const at = (i) => {
    const k = `${Math.round(pos[i * 3] * 1e4)},${Math.round(pos[i * 3 + 1] * 1e4)},${Math.round(pos[i * 3 + 2] * 1e4)}`;
    let n = map.get(k);
    if (n === undefined) { n = P.length / 3; map.set(k, n); P.push(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]); }
    return n;
  };
  for (let t = 0; t < idx.length; t += 3) {
    const a = at(idx[t]), b = at(idx[t + 1]), c = at(idx[t + 2]);
    if (a !== b && b !== c && a !== c) I.push(a, b, c);
  }
  return { material, pos: new Float32Array(P), idx: P.length / 3 > 65535 ? new Uint32Array(I) : new Uint16Array(I) };
}
/** One GLB: a node and mesh per solid, a primitive per material, materials by name. */
function writeGlb(path, meshes) {
  const mats = [...new Set(meshes.flat().map((p) => p.material))];
  const json = { asset: { version: '2.0', generator: 'forma + models/build.mjs' }, scene: 0, scenes: [{ nodes: meshes.map((_, i) => i) }], nodes: [], meshes: [], materials: mats.map((name) => ({ name })), accessors: [], bufferViews: [], buffers: [] };
  const chunks = []; let len = 0;
  const view = (arr, target) => {
    const bytes = Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength);
    const pad = (4 - (bytes.length % 4)) % 4;
    json.bufferViews.push({ buffer: 0, byteOffset: len, byteLength: bytes.length, target });
    chunks.push(bytes, Buffer.alloc(pad)); len += bytes.length + pad;
    return json.bufferViews.length - 1;
  };
  meshes.forEach((prims, mi) => {
    const primitives = prims.map((p) => {
      const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
      for (let i = 0; i < p.pos.length; i += 3) for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], p.pos[i + k]); max[k] = Math.max(max[k], p.pos[i + k]); }
      json.accessors.push({ bufferView: view(p.pos, 34962), componentType: 5126, count: p.pos.length / 3, type: 'VEC3', min, max });
      const pa = json.accessors.length - 1;
      json.accessors.push({ bufferView: view(p.idx, 34963), componentType: p.idx instanceof Uint32Array ? 5125 : 5123, count: p.idx.length, type: 'SCALAR' });
      return { attributes: { POSITION: pa }, indices: json.accessors.length - 1, material: mats.indexOf(p.material) };
    });
    json.meshes.push({ name: `solid${mi}`, primitives });
    json.nodes.push({ mesh: mi, name: `solid${mi}` });
  });
  const binBuf = Buffer.concat(chunks);
  json.buffers.push({ byteLength: binBuf.length });
  let js = Buffer.from(JSON.stringify(json));
  js = Buffer.concat([js, Buffer.alloc((4 - (js.length % 4)) % 4, 0x20)]);
  const head = Buffer.alloc(12); head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + js.length + 8 + binBuf.length, 8);
  const ch = (buf, type) => { const h = Buffer.alloc(8); h.writeUInt32LE(buf.length, 0); h.writeUInt32LE(type, 4); return Buffer.concat([h, buf]); };
  writeFileSync(path, Buffer.concat([head, ch(js, 0x4e4f534a), ch(binBuf, 0x004e4942)]));
}

// ----------------------------------------------------------------------- build ----
const want = new Set(process.argv.slice(2));
let failed = 0, totalKB = 0, totalTris = 0;
for (const { name, build } of models) {
  if (want.size && !want.has(name)) continue;
  const script = build();
  writeFileSync(join(src, `${name}.forma`), script);
  const { body, order } = parse(script, name);
  const groups = solids(name, body, order);
  const meshes = []; let tris = 0, ok = true;
  // a group that unioned when it was formed can still fail on the final run (Forma's union is not
  // perfectly repeatable on borderline contacts): such a group is split into its parts
  for (let gi = 0; gi < groups.length; gi++) {
    const g = groups[gi];
    const glb = join(tmp, `${name}-${gi}.glb`);
    let r = run(`${body}\nS = ${g[0]}${g.slice(1).map((k) => ` | add(${k})`).join('')}\n`, glb);
    if (!sound(r, 'S') && g.length > 1) { groups.splice(gi, 1, ...g.map((k) => [k])); gi--; continue; }
    if (!sound(r, 'S')) { ok = false; if (process.env.DEBUG) console.log('  group', gi, g, r ? JSON.stringify(r.parts?.S ?? r).slice(0, 300) : 'rejected'); break; }
    tris += r.parts.S.tris;
    meshes.push(readGlb(glb).map(weld));
    rmSync(glb);
  }
  if (!ok) { failed++; console.log(`FAIL ${name}: a part is not watertight on its own`); continue; }
  const path = join(out, `${name}.glb`);
  writeGlb(path, meshes);
  const kb = statSync(path).size / 1024;
  totalKB += kb; totalTris += tris;
  console.log(`ok   ${name.padEnd(18)} ${String(groups.length).padStart(2)} solid${groups.length > 1 ? 's' : ' '}  tris ${String(tris).padStart(6)}  ${kb.toFixed(0).padStart(5)} KB`);
}
console.log(`${failed ? failed + ' failed' : 'all watertight'}; ${totalTris} triangles, ${totalKB.toFixed(0)} KB`);
process.exit(failed ? 1 : 0);
