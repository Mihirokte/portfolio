// figure.models.mjs — Mihir, modelled for Forma, in the frames room.js moves him by.
// He is in five pieces so he can still look back and his arms can still be solved every frame:
//   figureTorso  in the torso group (origin under his seat; turns when he twists)
//   figureBody   in the room: legs, trainers and both hands (fixed on the keys)
//   figureUpper  in an upper-arm group: the arm runs up its +y from the shoulder (L1 long)
//   figureFore   in a forearm group: from the elbow up its +y to the wrist (L2 long; scaled to fit)
//   figureHead   in the head group (hinged at the top of the neck; the face is on its -z side)
// Proportions are those of a 1.75 m man of a stocky build (see room.js).
import * as THREE from 'three';

const v = (x, y, z) => new THREE.Vector3(x, y, z);
const CX = 13.2, CZ = 12.4;
export const L1 = 3.85, L2 = 3.2;
const SH = [2.28, 12.05, .05];

/** A superellipse section: half-width w along x, half-depth d along z, exponent n (2 = ellipse). */
function se(cx, cz, w, d, n = 2.3, k = 28) {
  const e = 2 / n;
  return Array.from({ length: k }, (_, i) => {
    const t = -i / k * Math.PI * 2, c = Math.cos(t), s = Math.sin(t);
    return [cx + w * Math.sign(c) * Math.abs(c) ** e, cz + d * Math.sign(s) * Math.abs(s) ** e];
  });
}

export default function figure(def) {
  def('figureTorso', (m) => {
    m.ball([0, 6.55, .15], 1, 'jeans', { scale: [2.0, .95, 1.45], segs: 28 });
    // the jersey: hem over the hips, waist, chest, the slope of the shoulders into the collar
    const S = [[6.45, 2.08, 1.5, .12], [7.3, 1.98, 1.34, .06], [8.5, 1.9, 1.26, 0], [9.8, 2.04, 1.3, 0], [11.0, 2.3, 1.38, 0],
      [11.9, 2.42, 1.32, 0], [12.45, 1.95, 1.1, 0], [12.9, 1.05, .86, -.04], [13.1, .8, .74, -.04]];
    m.loft(S.map(([y, w, d, z]) => [y, se(0, z, w, d)]), 'jersey', { segs: 40 });
    for (const sx of [-1, 1]) {
      m.ball([sx * SH[0], SH[1], SH[2]], .68, 'jersey', { scale: [1, .95, .95], segs: 22 });
      // the maroon trim over the top of the sleeve cap
      const cap = m.helper(`trim${sx > 0 ? 'R' : 'L'}`, `box(2,2,1, at=(${sx * SH[0]},${-SH[2]},${SH[1] + .48 + .5}))`);
      m.raw(`sphere(.72, segs=22) | scale(1,.95,.95) | move(${sx * SH[0]},${-SH[2]},${SH[1]}) | intersect(${cap})`, 'maroon');
    }
    m.cyl(0, -.04, .86, 12.95, 13.25, 'maroon', { rTop: .8, segs: 28 });
    m.cyl(0, -.04, .74, 12.5, 13.75, 'skin', { segs: 28 });
  });

  def('figureBody', (m) => {
    for (const sx of [-1, 1]) {
      const hip = [CX + sx * 1.0, 6.5, CZ + .6], knee = [CX + sx * 1.25, 6.3, CZ - 4.4], ankle = [CX + sx * 1.3, 1.05, CZ - 4.1];
      m.limb(hip, knee, .9, .74, 'jeans', { segs: 24 });
      m.ball(knee, .78, 'jeans', { segs: 18 });
      m.limb(knee, ankle, .7, .5, 'jeans', { segs: 22 });
      // the trainer: a soft upper, a sole that runs past it, a maroon tab on the tongue
      const [ax, , az] = ankle;
      m.soft(ax - .6, ax + .6, az - 2.2, az + .8, .28, 1.12, 'white', { r: .34 });
      m.soft(ax - .64, ax + .64, az - 2.3, az + .9, 0, .36, 'darkm', { r: .14 });
      m.box(ax - .28, ax + .28, az - 1.55, az - .15, 1.02, 1.18, 'maroon', { r: .04 });
      // the hand on the keys: palm, four fingers curled to the home row, the thumb toward the middle
      const wrist = [CX + sx * 1.15, 9.4, 7.9];
      m.ball([wrist[0] - sx * .05, wrist[1] - .12, wrist[2] - .68], 1, 'skin', { scale: [.5, .2, .62], segs: 18 });
      for (let i = 0; i < 4; i++) {
        const fx = wrist[0] - sx * .05 + (i - 1.5) * .25;
        m.limb([fx, 9.24, 6.72], [fx + (i - 1.5) * .02, 9.1, 6.35], .115, .108, 'skin', { segs: 12 });
        m.limb([fx + (i - 1.5) * .02, 9.1, 6.35], [fx + (i - 1.5) * .025, 8.95, 6.12], .108, .095, 'skin', { segs: 12 });
      }
      m.limb([wrist[0] - sx * .42, 9.28, 7.4], [wrist[0] - sx * .88, 9.03, 6.95], .13, .11, 'skin', { segs: 12 });
    }
  });

  def('figureUpper', (m) => {
    m.lathe(0, 0, 0, [[0, 0], [.6, 0], [.56, L1 * .52], [0, L1 * .52]], 'jersey', { segs: 28 });
    m.lathe(0, 0, L1 * .52 - .2, [[0, 0], [.6, 0], [.6, .24], [0, .24]], 'maroon', { segs: 28 });
    m.lathe(0, 0, L1 * .52 - .05, [[0, 0], [.54, 0], [.48, L1 * .48 + .05], [0, L1 * .48 + .05]], 'skin', { segs: 24 });
    m.ball([0, L1, 0], .5, 'skin', { segs: 18 });
  });

  def('figureFore', (m) => {
    // the forearm swells a little below the elbow and narrows to the wrist
    m.lathe(0, 0, 0, [[0, 0], [.47, 0], [.5, L2 * .3], [.41, L2], [0, L2]], 'skin', { segs: 24 });
    m.ball([0, L2, 0], .4, 'skin', { segs: 16 });
  });

  def('figureHead', (m) => {
    const hy = 1.08, HR = 1.12, HS = [1, 1.14, 1.05];
    const at = (x, y, z) => [x, y, z];
    m.ball(at(0, hy, 0), HR, 'skin', { scale: HS, segs: 40 });
    // the jaw: a little fuller under the cheeks
    m.ball(at(0, hy - .55, -.25), .82, 'skin', { scale: [1.05, .7, 1.05], segs: 28 });
    for (const sx of [-1, 1]) m.ball(at(sx * 1.1, hy - .02, -.02), .32, 'skin', { scale: [.42, 1, .78], segs: 14 });
    for (const sx of [-1, 1]) {
      m.ball(at(sx * .42, hy + .1, -1.0), .15, 'eyeWhite', { scale: [1, .8, .7], segs: 14 });
      m.ball(at(sx * .42, hy + .1, -1.1), .075, 'iris', { segs: 12 });
      m.limb(at(sx * .18, hy + .5, -1.08), at(sx * .74, hy + .46, -.92), .075, .05, 'hair', { segs: 10 });
      // round frames, the temple back to the ear (the lenses are glass: room.js)
      m.raw(`torus(.33,.034, segs=40) | rot(90,0,0) | scale(1,1,.94) | move(${sx * .47},1.2,${hy + .09})`, 'rim');
      m.limb(at(sx * .79, hy + .12, -1.17), at(sx * 1.12, hy + .16, -.2), .03, .03, 'rim', { segs: 8 });
    }
    m.limb(at(-.15, hy + .14, -1.22), at(.15, hy + .14, -1.22), .03, .03, 'rim', { segs: 8 });
    m.limb(at(0, hy + .12, -1.12), at(0, hy - .2, -1.3), .1, .14, 'skinShade', { segs: 14 });
    // the beard: a shell over the jaw, up the cheeks at the sides, below the mouth in front, and the moustache
    const BR = HR + .05;
    m.helper('beardShell', `sphere(${BR}, segs=40) | scale(1,1.05,1.14) | cut(sphere(${HR - .02}, segs=40) | scale(1,1.05,1.14)) | move(0,0,${hy})`);
    m.helper('beardFront', `box(2.8,1.75,1.0, at=(0,.72,${hy - .5 - .5}))`);
    m.helper('beardSides', `box(2.8,1.45,1.35, at=(0,.58,${hy - .15 - .675})) | cut(box(.9,2,2, at=(0,.6,${hy})))`);
    m.raw('beardShell | intersect(beardFront)', 'beard');
    m.raw('beardShell | intersect(beardSides)', 'beard');
    for (const s of [-1, 1]) m.limb(at(0, hy - .3, -1.19), at(s * .4, hy - .42, -1.08), .09, .07, 'beard', { segs: 10 });
    m.limb(at(-.2, hy - .47, -1.15), at(.2, hy - .47, -1.15), .035, .035, 'lip', { segs: 8 });
    // the hair: a wolf cut. A cap tilted to sit high on the forehead and low on the nape, layered clumps on
    // top flowing out from the crown, an uneven fringe, pieces over the ears, long layers down the nape
    const HC = v(0, hy + .08, .08), TILT = .48, CAP = 1.72, R = HR + .09;
    const pole = v(0, Math.cos(TILT), Math.sin(TILT));
    const qPole = new THREE.Quaternion().setFromUnitVectors(v(0, 1, 0), pole);
    const h = Math.cos(CAP) * R * 1.1;                                            // the cap's lower edge, along the pole
    const keep = HC.clone().addScaledVector(pole, h + 4);
    m.helper('capKeep', `box(8,8,8) | ${m.placeOps(qPole, keep.toArray())}`);
    m.raw(`sphere(${R}, segs=40) | scale(1,1.05,1.14) | move(0,${-HC.z},${HC.y}) | intersect(capKeep)`, 'hair');
    let seed = 23 * 9301 + 49297;
    const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
    const crown = v(0, .8, .6).normalize(), nrm = v(), flow = v(), side = v(), m4 = new THREE.Matrix4(), qz = new THREE.Quaternion();
    let n = 0;
    for (let i = 0; i < 160 && n < 64; i++) {
      const yy = 1 - (i + .5) / 160 * 2, rr = Math.sqrt(1 - yy * yy), ph = i * 2.399963;
      const d = v(Math.cos(ph) * rr, yy, Math.sin(ph) * rr);
      if (d.angleTo(pole) > CAP * .93) continue;
      nrm.set(d.x / HS[0], d.y / HS[1], d.z / HS[2]).normalize();
      flow.subVectors(d, crown); flow.addScaledVector(nrm, -flow.dot(nrm));
      if (flow.lengthSq() < 1e-4) continue;
      flow.normalize(); side.crossVectors(flow, nrm).normalize();
      const q = new THREE.Quaternion().setFromRotationMatrix(m4.makeBasis(side, flow, nrm)).multiply(qz.setFromAxisAngle(v(0, 0, 1), (rnd() - .5) * .9));
      const p = v(d.x * HS[0], d.y * HS[1], d.z * HS[2]).multiplyScalar(R + .02).add(HC);
      m.blob(p.toArray(), [.2 + rnd() * .08, .38 + rnd() * .22, .12 + rnd() * .05], q, 'hair', { segs: 10 });
      n++;
    }
    const zf = (x, dy) => -1.176 * Math.sqrt(Math.max(0, 1 - (x / 1.12) ** 2 - (dy / 1.28) ** 2));
    for (const [x0, len, dx] of [[-.62, .36, -.12], [-.38, .64, -.08], [-.14, .74, -.03], [.1, .5, .06], [.34, .66, .1], [.56, .4, .15]])
      m.limb(at(x0, hy + .62, zf(x0, .62) + .02), at(x0 + dx, hy + .62 - len, zf(x0 + dx, .62 - len) + .08), .12, .06, 'hair', { segs: 10 });
    for (const sx of [-1, 1]) for (const [dz, len] of [[-.42, .6], [-.1, .7], [.2, .55]])
      m.limb(at(sx * 1.02, hy + .3, dz), at(sx * 1.2, hy + .3 - len, dz + .02), .14, .07, 'hair', { segs: 10 });
    for (const [x, len, z] of [[-.9, .9, .62], [-.62, 1.15, .82], [-.32, 1.35, .95], [0, 1.45, 1.0], [.3, 1.35, .95], [.6, 1.2, .82], [.88, .95, .62]])
      m.limb(at(x, hy - .45, z + .12), at(x * 1.05, hy - .45 - len, .88), .21, .08, 'hair', { segs: 12 });
    for (const [x, len, z] of [[-.78, .62, .74], [-.42, .78, .96], [0, .85, 1.04], [.42, .78, .96], [.78, .62, .74]])
      m.limb(at(x, hy - .22, z + .16), at(x * 1.05, hy - .22 - len, z + .06), .19, .09, 'hair', { segs: 12 });
  });
}
