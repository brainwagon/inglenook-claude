// ===========================================================================
//  Track geometry: 2D paths (x right, y = "into the scene"), world z = -y
// ===========================================================================
const WAG_LEN = 6.0;          // wagon length over buffers
const LOCO_LEN = 8.0;         // loco length over buffers
const GAUGE = 1.435;
const RAIL_Y = 0.5;           // rail top height
const H_LEN = LOCO_LEN + 3 * WAG_LEN + 0.6;  // headshunt: loco + 3 wagons
const L_LEN = 5.0;            // link between point A and point B
const R_TURN = 20;            // turnout radius
const CLR = 3.35;             // centre-line clearance between tracks
const CAPS = [0, 5, 3, 3];
const TRACK_SPACING = 4.6;

class Path {
  constructor(x, y, h) { this.segs = []; this.x = x; this.y = y; this.h = h; this.len = 0; }
  _end() {
    if (!this.segs.length) return { x: this.x, y: this.y, h: this.h };
    const s = this.segs[this.segs.length - 1];
    return this._evalSeg(s, s.len);
  }
  line(L) {
    const e = this._end();
    this.segs.push({ t: 'L', x: e.x, y: e.y, h: e.h, len: L, s0: this.len });
    this.len += L; return this;
  }
  arc(R, dth) {
    const e = this._end();
    const L = Math.abs(dth) * R;
    this.segs.push({ t: 'A', x: e.x, y: e.y, h: e.h, R, k: Math.sign(dth), len: L, s0: this.len });
    this.len += L; return this;
  }
  _evalSeg(s, d) {
    if (s.t === 'L') return { x: s.x + Math.cos(s.h) * d, y: s.y + Math.sin(s.h) * d, h: s.h };
    const th = d / s.R * s.k;
    // centre of the circle is to the left (k>0) or right (k<0)
    const cx = s.x - Math.sin(s.h) * s.R * s.k, cy = s.y + Math.cos(s.h) * s.R * s.k;
    const h = s.h + th;
    return { x: cx + Math.sin(h) * s.R * s.k, y: cy - Math.cos(h) * s.R * s.k, h };
  }
  at(u) {
    if (u <= 0) { const s = this.segs[0]; const p = this._evalSeg(s, 0); return { x: p.x + Math.cos(p.h) * u, y: p.y + Math.sin(p.h) * u, h: p.h }; }
    for (const s of this.segs) if (u <= s.s0 + s.len) return this._evalSeg(s, u - s.s0);
    const s = this.segs[this.segs.length - 1];
    const p = this._evalSeg(s, s.len), d = u - this.len;
    return { x: p.x + Math.cos(p.h) * d, y: p.y + Math.sin(p.h) * d, h: p.h };
  }
  // is u inside a curve? used for adaptive sampling
  curved(u) { for (const s of this.segs) if (u <= s.s0 + s.len) return s.t === 'A'; return false; }
}

// lateral offset that an S-curve (current heading th -> 0, radius R) adds
function sCurveStraight(path, targetY, R) {
  const e = path._end();
  const th = e.h;
  const lat = R * (1 - Math.cos(th));
  return (targetY - e.y - lat) / Math.sin(th);
}

const TRACK = {};
function buildRoutes() {
  const th0 = L_LEN / R_TURN;
  const beta = 0.62;
  const mk = () => new Path(-H_LEN, 0, 0).line(H_LEN);
  const r1 = mk().line(80);
  const r2 = mk().arc(R_TURN, th0);
  r2.line(sCurveStraight(r2, TRACK_SPACING, R_TURN)).arc(R_TURN, -th0).line(60);
  const r3 = mk().arc(R_TURN, th0).arc(R_TURN, beta - th0);
  r3.line(sCurveStraight(r3, TRACK_SPACING * 2, R_TURN)).arc(R_TURN, -beta).line(60);
  const routes = [null, r1, r2, r3];
  TRACK.routes = routes;
  TRACK.J1 = H_LEN; TRACK.J2 = H_LEN + L_LEN;

  // clearance points, sampled
  const sample = (r, a, b, st = 0.1) => { const pts = []; for (let u = a; u <= b; u += st) { const p = routes[r].at(u); pts.push([p.x, p.y]); } return pts; };
  const others = {
    1: [sample(2, H_LEN, H_LEN + 60), sample(3, H_LEN, H_LEN + 60)],
    2: [sample(1, H_LEN, H_LEN + 60), sample(3, H_LEN + L_LEN, H_LEN + 60)],
    3: [sample(1, H_LEN, H_LEN + 60), sample(2, H_LEN + L_LEN, H_LEN + 60)],
  };
  TRACK.uc = [0, 0, 0, 0];
  TRACK.ubuf = [0, 0, 0, 0];
  for (let r = 1; r <= 3; r++) {
    let last = H_LEN;
    for (let u = H_LEN; u < H_LEN + 60; u += 0.1) {
      const p = routes[r].at(u);
      let md = 1e9;
      for (const o of others[r]) for (const q of o) { const d = Math.hypot(q[0] - p.x, q[1] - p.y); if (d < md) md = d; }
      if (md < CLR) last = u;
    }
    TRACK.uc[r] = last + 0.3;
    TRACK.ubuf[r] = TRACK.uc[r] + CAPS[r] * WAG_LEN + 0.7;
  }
}

function worldAt(r, u) { const p = TRACK.routes[r].at(u); return { x: p.x, z: -p.y, h: p.h }; }

// --------------------------------------------------------------------------
//  Sweep a 2D profile along a path segment -> BufferGeometry
//  profile: array of [lateral, y]; edgeGroups: material index per edge
// --------------------------------------------------------------------------
function sweep(path, u0, u1, profile, opts = {}) {
  const { offset = 0, closed = false, edgeGroups = null, uvScale = 1, morph = null } = opts;
  const samples = [];
  let u = u0;
  while (u < u1) { samples.push(u); u += path.curved(u) ? 0.35 : 2.0; }
  samples.push(u1);
  const nE = closed ? profile.length : profile.length - 1;
  const pos = [], uv = [], idx = [], mpos = [];
  const groupsIdx = edgeGroups ? edgeGroups.map(() => []) : null;
  const vertsPerRing = nE * 2;
  // per-edge cumulative v
  let vacc = [0];
  for (let e = 0; e < nE; e++) { const a = profile[e], b = profile[(e + 1) % profile.length]; vacc.push(vacc[e] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
  for (let si = 0; si < samples.length; si++) {
    const s = samples[si];
    const p = path.at(s);
    const nx = -Math.sin(p.h), ny = Math.cos(p.h);
    const extra = morph ? morph(s) : 0;
    for (let e = 0; e < nE; e++) {
      for (let k = 0; k < 2; k++) {
        const q = profile[(e + k) % profile.length];
        const lat = offset + q[0];
        pos.push(p.x + nx * lat, q[1], -(p.y + ny * lat));
        if (morph) { const l2 = lat + extra; mpos.push(p.x + nx * l2, q[1], -(p.y + ny * l2)); }
        uv.push(s * uvScale, vacc[e + k] * uvScale);
      }
    }
  }
  const allIdx = [];
  for (let si = 0; si < samples.length - 1; si++) {
    for (let e = 0; e < nE; e++) {
      const a = si * vertsPerRing + e * 2, b = a + 1, c = a + vertsPerRing, d = c + 1;
      const tri = [a, c, b, b, c, d];
      if (groupsIdx) groupsIdx[edgeGroups[e]].push(...tri); else allIdx.push(...tri);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  if (groupsIdx) {
    let start = 0; const flat = [];
    groupsIdx.forEach((arr, gi) => { g.addGroup(start, arr.length, gi); flat.push(...arr); start += arr.length; });
    g.setIndex(flat);
  } else g.setIndex(allIdx);
  if (morph) { g.morphAttributes.position = [new THREE.Float32BufferAttribute(mpos, 3)]; }
  g.computeVertexNormals();
  return g;
}

const RAIL_PROFILE = [
  [-0.07, 0.335], [0.07, 0.335], [0.07, 0.355], [0.018, 0.37], [0.018, 0.448],
  [0.038, 0.46], [0.038, RAIL_Y], [-0.038, RAIL_Y], [-0.038, 0.46], [-0.018, 0.448], [-0.018, 0.37], [-0.07, 0.355]];
const RAIL_BODY = RAIL_PROFILE.slice(7).concat(RAIL_PROFILE.slice(0, 7));   // open polyline, skips the top edge
const RAIL_TOP = [RAIL_PROFILE[6], RAIL_PROFILE[7]];
function railGeos(path, a, b, offset, morph) {
  return [sweep(path, a, b, RAIL_BODY, { offset, morph }), sweep(path, a, b, RAIL_TOP, { offset, morph })];
}
const BALLAST_PROFILE = [[-2.1, 0.0], [-1.45, 0.24], [1.45, 0.24], [2.1, 0.0]];

// The track pieces (each drawn once): [route, u0, u1]
function trackPieces() {
  const T = TRACK;
  return [
    { r: 1, a: -1.5, b: T.J1, name: 'H' },
    { r: 1, a: T.J1, b: T.ubuf[1] + 2.2, name: 'S1' },
    { r: 2, a: T.J1, b: T.J2, name: 'L' },
    { r: 2, a: T.J2, b: T.ubuf[2] + 2.2, name: 'S2' },
    { r: 3, a: T.J2, b: T.ubuf[3] + 2.2, name: 'S3' },
  ];
}

const BLADE_LEN = 3.2;
const BLADE_THROW = 0.11;

function buildTrackMeshes(scene) {
  const T = TRACK, routes = T.routes;
  const group = new THREE.Group();
  const pieces = trackPieces();
  // ballast
  pieces.forEach((pc, i) => {
    const mat = M.ballast.clone();
    mat.polygonOffset = true; mat.polygonOffsetFactor = -i * 1.5; mat.polygonOffsetUnits = -i * 2;
    const g = sweep(routes[pc.r], pc.a, pc.b, BALLAST_PROFILE, { uvScale: 0.22 });
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; group.add(m);
  });
  // rails. Blades are left out of the static rails and drawn separately.
  // At J1: straight route = 1, diverging = 2 (to the left).
  //   blade A1 = route1 left rail [J1, J1+BL]; blade A2 = route2 right rail [J1, J1+BL]
  // At J2: straight = 2, diverging = 3.  blades: route2 left rail after J2, route3 right rail after J2
  const gs = [], gts = [];
  const half = GAUGE / 2 + 0.035;
  for (const pc of pieces) {
    for (const side of [-1, 1]) {
      let a = pc.a;
      if ((pc.name === 'S1' && side === 1) || (pc.name === 'L' && side === -1)) a = T.J1 + BLADE_LEN;
      if ((pc.name === 'S2' && side === 1) || (pc.name === 'S3' && side === -1)) a = T.J2 + BLADE_LEN;
      if (pc.name === 'L' && side === -1 && a >= pc.b) {
        // blade runs into S2; the rest of that rail (right side of route 2) continues in S2 piece
        continue;
      }
      const [gb, gt] = railGeos(routes[pc.r], a, pc.b, side * half);
      gs.push(gb); gts.push(gt);
    }
  }
  // route2 right rail beyond the blade if the blade extends past J2
  if (T.J1 + BLADE_LEN > T.J2) {
    // the S2 piece right rail already starts at J2; trim overlap by starting at blade end
  }
  const rails = new THREE.Mesh(mergeGeometries(gs), M.rust);
  rails.castShadow = true; rails.receiveShadow = true;
  const tops = new THREE.Mesh(mergeGeometries(gts), M.railTop);
  tops.receiveShadow = true;
  group.add(rails, tops);

  // blades (morph target = thrown toward the left by BLADE_THROW at the toe)
  T.blades = [];
  const mkBlade = (r, j, side, mirror) => {
    const f = s => (mirror ? -1 : 1) * BLADE_THROW * Math.pow(Math.max(0, 1 - (s - j) / BLADE_LEN), 1.2);
    const [gb, gt] = railGeos(routes[r], j, j + BLADE_LEN, side * half, f);
    const g = new THREE.Group();
    const mb = new THREE.Mesh(gb, M.rust), mt = new THREE.Mesh(gt, M.railTop);
    mb.castShadow = true; g.add(mb, mt); group.add(g);
    g.meshes = [mb, mt];
    return g;
  };
  // straight blade: influence 0 = set straight, 1 = thrown left when diverging.
  // diverging blade: exact when diverging; its morph throws it right when set straight.
  const b1a = mkBlade(1, T.J1, 1, false), b1b = mkBlade(2, T.J1, -1, true);
  const b2a = mkBlade(2, T.J2, 1, false), b2b = mkBlade(3, T.J2, -1, true);
  T.blades = [null, [b1a, b1b], [b2a, b2b]];

  // sleepers
  buildSleepers(group);
  scene.add(group);
  return group;
}

function setBlades(j, t) { // t: 0 = straight, 1 = diverging
  const [a, b] = TRACK.blades[j];
  for (const m of a.meshes) m.morphTargetInfluences[0] = t;
  for (const m of b.meshes) m.morphTargetInfluences[0] = 1 - t;
}

function buildSleepers(group) {
  const T = TRACK, routes = T.routes;
  const sl = [];
  const add = (r, u) => {
    const p = routes[r].at(u);
    for (const s of sl) {
      const dx = p.x - s.x, dy = p.y - s.y;
      const ax = Math.cos(s.h), ay = Math.sin(s.h);
      const along = dx * ax + dy * ay, lat = -dx * ay + dy * ax;
      if (Math.abs(along) < 0.42 && Math.abs(lat) < 3.1 && Math.abs(p.h - s.h) < 0.7) {
        s.t0 = Math.min(s.t0, lat - 1.3); s.t1 = Math.max(s.t1, lat + 1.3); return;
      }
      if (Math.abs(along) < 0.42 && Math.abs(lat) < 3.6) return; // would overlap a timber
    }
    sl.push({ x: p.x, y: p.y, h: p.h, t0: -1.3, t1: 1.3 });
  };
  for (let u = 0.4; u < T.ubuf[1] + 1.8; u += 0.72) add(1, u);
  for (let u = T.J1 + 0.36; u < T.ubuf[2] + 1.8; u += 0.72) add(2, u);
  for (let u = T.J2 + 0.36; u < T.ubuf[3] + 1.8; u += 0.72) add(3, u);
  const geo = new THREE.BoxGeometry(0.26, 0.14, 1);
  const inst = new THREE.InstancedMesh(geo, M.sleeper, sl.length);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), pv = new THREE.Vector3();
  const col = new THREE.Color();
  sl.forEach((s, i) => {
    const mid = (s.t0 + s.t1) / 2, len = s.t1 - s.t0;
    const nx = -Math.sin(s.h), ny = Math.cos(s.h);
    pv.set(s.x + nx * mid, 0.27, -(s.y + ny * mid));
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), s.h);
    sc.set(1, 1, len);
    m4.compose(pv, q, sc);
    inst.setMatrixAt(i, m4);
    const k = 0.75 + Math.random() * 0.35;
    col.setRGB(k, k * 0.97, k * 0.93);
    inst.setColorAt(i, col);
  });
  inst.receiveShadow = true; inst.castShadow = true;
  group.add(inst);
  TRACK.sleepers = sl;
}
