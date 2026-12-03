// kit.mjs — writes Forma-Pipe scripts from room coordinates.
// The room is Y-up in units of 9 cm (see src/scene/room.js); Forma is Z-up. A point (X, Y, Z) in the room is
// (X, -Z, Y) in Forma, and Forma's GLB export turns that back into (X, Y, Z), so a model written with these
// helpers loads straight into the room's frame (or into whatever local frame it was written in).
// Rotations carry over: a yaw about the room's Y is the same angle about Forma's Z, a tilt about the room's
// X is the same angle about Forma's X, and a turn about the room's Z is minus that angle about Forma's Y.
import * as THREE from 'three';

const f = (n) => (Math.abs(n) < 1e-9 ? 0 : +n.toFixed(4));
const P = (x, y, z) => `(${f(x)},${f(-z)},${f(y)})`;                   // a room point, written for Forma
const deg = (r) => f(THREE.MathUtils.radToDeg(r));

/** Forma ops turning by a room-frame quaternion: the same turn in Forma's frame, as X then Y then Z turns. */
export function turnOps(q) {
  const qf = new THREE.Quaternion(q.x, -q.z, q.y, q.w);                // the room->Forma frame change is itself a rotation
  const e = new THREE.Euler().setFromQuaternion(qf, 'ZYX');             // matrix Rz.Ry.Rx: X is applied first
  return [`rot(${deg(e.x)},0,0)`, `rot(0,${deg(e.y)},0)`, `rot(0,0,${deg(e.z)})`].filter((o) => !/rot\(0,0,0\)/.test(o));
}
/** Ops that point Forma's +Z (a lathe's axis) along a room direction. */
function aim(dirRoom) {
  return turnOps(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dirRoom));
}

/** A model under construction: parts are added in room coordinates and unioned into one solid at the end. */
export function model(name) {
  const lines = [], parts = [];
  let n = 0;
  const id = () => `p${n++}`;
  const push = (expr, mat, ops = []) => {
    const k = id();
    lines.push(`${k} = ${expr}${ops.map((o) => ` | ${o}`).join('')} | mat("${mat}")`);
    parts.push(k);
    return k;
  };
  const bev = (r, segs, edges, ...dims) => {
    const w = Math.min(r, ...dims.map((d) => d / 2 - 1e-3));
    return w > 1e-3 ? [`bevel(${edges}, ${f(w)}, segs=${segs})`] : [];
  };
  const api = {
    name,
    /** Box from room min/max corners; `r` rounds every edge (or only the vertical ones with `edges`). */
    box(x0, x1, z0, z1, y0, y1, mat, { r = 0, segs = 2, edges = 'all', soft = 0, ops = [] } = {}) {
      const sx = x1 - x0, sy = y1 - y0, sz = z1 - z0;
      const o = soft ? [`subsurf(levels=${soft})`] : bev(r, segs, edges, sx, sy, sz);
      return push(`box(${f(sx)},${f(sz)},${f(sy)}, at=${P((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)})`, mat, [...o, ...ops]);
    },
    /** A soft block (cushion, pillow, mattress): a rounded box, softened once by subdivision (which keeps its size). */
    soft(x0, x1, z0, z1, y0, y1, mat, { r = 0.3, ops = [] } = {}) {
      const sx = x1 - x0, sy = y1 - y0, sz = z1 - z0, w = Math.min(r, sx / 2 - 1e-3, sy / 2 - 1e-3, sz / 2 - 1e-3);
      return push(`box(${f(sx)},${f(sz)},${f(sy)}, at=${P((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)}) | bevel(all, ${f(w)}, segs=2) | subsurf(levels=1)`, mat, ops);
    },
    /** Vertical cylinder (or frustum, with rTop) standing at (x, z) from y0 to y1. */
    cyl(x, z, r, y0, y1, mat, { rTop = r, segs = 32, bevel = 0 } = {}) {
      const h = y1 - y0;
      const expr = rTop === r ? `cyl(${f(r)},${f(h)}, segs=${segs})` : `revolve([(0,0),(${f(r)},0),(${f(rTop)},${f(h)}),(0,${f(h)})], segs=${segs})`;
      const centred = rTop === r;
      const o = bevel && rTop === r ? [`bevel(top_rim, ${f(Math.min(bevel, r / 2, h / 3))}, segs=2)`] : [];
      return push(expr, mat, [...o, `move${P(x, centred ? (y0 + y1) / 2 : y0, z)}`]);
    },
    /** A lathe profile [(r, y), ...] turned about the vertical line through (x, z), y measured from y0. */
    lathe(x, z, y0, profile, mat, { segs = 40 } = {}) {
      return push(`revolve([${profile.map(([r, y]) => `(${f(r)},${f(y)})`).join(',')}], segs=${segs})`, mat, [`move${P(x, y0, z)}`]);
    },
    /** A rod between two room points (any direction), radius r. */
    rod(a, b, r, mat) { return push(`tube([${P(...a)},${P(...b)}], r=${f(r)})`, mat, []); },
    /** A smooth tube through room points (sampled from a centripetal Catmull-Rom curve). */
    pipe(points, r, mat, { samples = 48, closed = false } = {}) {
      const c = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), closed, 'centripetal');
      const pts = c.getSpacedPoints(samples).map((p) => P(p.x, p.y, p.z));
      return push(`tube([${pts.join(',')}], r=${f(r)}${closed ? ', closed=true' : ''})`, mat, []);
    },
    /** Sphere (or ellipsoid, with scale [sx, sy, sz] in room axes) centred at a room point. */
    ball(c, r, mat, { scale = null, segs = 24 } = {}) {
      const ops = scale ? [`scale(${f(scale[0])},${f(scale[2])},${f(scale[1])})`] : [];
      return push(`sphere(${f(r)}, segs=${segs})`, mat, [...ops, `move${P(...c)}`]);
    },
    /**
     * A flat outline in a vertical plane: `pts` are (u, v) with v up; `axis` 'z' lays it in the plane z = at with
     * u along x (thickness toward +z), 'x' lays it in x = at with u along -z (thickness toward +x).
     */
    slab(pts, at, t, mat, { axis = 'z', u0 = 0, v0 = 0, r = 0 } = {}) {
      // extrude in Forma's XY plane, stand it up (Forma Y -> Z), then turn it to face the right way
      const poly = pts.map(([u, w]) => `(${f(u)},${f(w)})`).join(',');
      const ops = ['rot(90,0,0)'];                                      // u along X, v up, thickness along -Forma Y = room +z
      if (axis === 'x') ops.push('rot(0,0,90)');                        // u along room -z, thickness along room +x
      // round the outline's rims on both faces (bevel(all) breaks on concave outlines)
      if (r) ops.unshift(`bevel(top_rim, ${f(r)}, segs=2)`, `bevel(bottom_rim, ${f(r)}, segs=2)`);
      const place = axis === 'z' ? P(u0, v0, at) : P(at, v0, -u0);
      return push(`extrude2d([${poly}], 0, ${f(t)})`, mat, [...ops, `move${place}`]);
    },
    /** A horizontal outline [(x, z), ...] in room coordinates, extruded from y0 to y1. */
    plate(pts, y0, y1, mat, { r = 0, edges = 'vertical' } = {}) {
      const poly = pts.map(([x, z]) => `(${f(x)},${f(-z)})`).join(',');
      return push(`extrude2d([${poly}], ${f(y0)}, ${f(y1)})`, mat, r ? [`bevel(${edges}, ${f(r)}, segs=2)`] : []);
    },
    /** A horizontal loft: sections [y, [(x, z), ...]] stacked upward. */
    loft(sections, mat, { segs = 24, ops = [] } = {}) {
      const s = sections.map(([y, pts]) => `(${f(y)},[${pts.map(([x, z]) => `(${f(x)},${f(-z)})`).join(',')}])`).join(',');
      return push(`loft([${s}], segs=${segs})`, mat, ops);
    },
    /** A tapered limb from room point a (radius ra) to b (radius rb), with round ends. */
    limb(a, b, ra, rb, mat, { segs = 20, caps = true } = {}) {
      const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), L = A.distanceTo(B);
      const prof = [[0, 0], [ra, 0], [rb, L], [0, L]].map(([r, h]) => `(${f(r)},${f(h)})`).join(',');
      push(`revolve([${prof}], segs=${segs})`, mat, [...aim(new THREE.Vector3().subVectors(B, A).normalize()), `move${P(...a)}`]);
      if (caps) { api.ball(a, ra, mat, { segs: Math.max(10, segs - 4) }); api.ball(b, rb, mat, { segs: Math.max(10, segs - 4) }); }
    },
    /** An ellipsoid: radii [rx, ry, rz] along its own axes, turned by a room quaternion q, centred at c. */
    blob(c, radii, q, mat, { segs = 12 } = {}) {
      return push(`sphere(1, segs=${segs})`, mat, [`scale(${f(radii[0])},${f(radii[2])},${f(radii[1])})`, ...turnOps(q), `move${P(...c)}`]);
    },
    /**
     * A loft that runs along the room's x: `sections` are [x, [(y, z), ...]] (profiles across, in room y and z),
     * from low x to high x. For shapes that drape across their length, like a duvet.
     */
    loftX(sections, mat, { segs = 24 } = {}) {
      // Forma lofts along its Z; Ry(90) then takes Forma (u, v, w) to (w, v, -u): u = -y, v = -z, w = x
      const s = sections.map(([x, pts]) => `(${f(x)},[${pts.map(([y, z]) => `(${f(-y)},${f(-z)})`).join(',')}])`).join(',');
      return push(`loft([${s}], segs=${segs})`, mat, ['rot(0,90,0)']);
    },
    /** A named helper solid, not part of the model (for cut / intersect): `expr` is Forma, `name` its variable. */
    helper(name, expr) { lines.push(`${name} = ${expr}`); return name; },
    /** Forma ops for a room-frame quaternion and a room point (for use inside raw expressions). */
    placeOps(q, c) { return [...turnOps(q), `move${P(...c)}`].join(' | '); },
    /** Raw Forma for anything else: `expr` must end in placement; it is unioned like the rest. */
    raw(expr, mat) { return push(expr, mat, []); },
    /** Rotate the parts added inside `fn` about a room point: `axis` 'x' | 'y' | 'z', angle in radians. */
    turn(pivot, axis, angle, fn) {
      const start = parts.length;
      fn();
      const [x, y, z] = pivot;
      const r = axis === 'x' ? `rot(${deg(angle)},0,0)` : axis === 'y' ? `rot(0,0,${deg(angle)})` : `rot(0,${deg(-angle)},0)`;
      for (let i = start; i < parts.length; i++) {
        const k = parts[i];
        lines.push(`${k} = ${k} | move${P(-x, -y, -z)} | ${r} | move${P(x, y, z)}`);
      }
    },
    /** The finished script: every part unioned into one watertight solid. */
    script() {
      if (!parts.length) throw new Error(`${name}: no parts`);
      return `${lines.join('\n')}\n${name} = ${parts[0]}${parts.slice(1).map((p) => ` | add(${p})`).join('')}\n`;
    },
  };
  return api;
}
