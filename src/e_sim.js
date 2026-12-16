// ===========================================================================
//  Simulation: vehicles on the track graph, couplings, points, collisions
// ===========================================================================
// Coordinates: every vehicle has a scalar u (distance from the headshunt
// buffer) and a route: 0 = wholly in the headshunt, 1 = siding 1 side of
// point A, 4 = on the link between A and B, 2/3 = beyond point B.
const MASK = { H: 1, S1: 2, L: 4, S2: 8, S3: 16 };
const ROUTE_MASK = [MASK.H, MASK.H | MASK.S1, MASK.H | MASK.L | MASK.S2, MASK.H | MASK.L | MASK.S3, MASK.H | MASK.L];
const EPS = 1e-6;

class Vehicle {
  constructor(kind, model, typeIdx = -1) {
    this.kind = kind; this.model = model; this.type = typeIdx;
    this.len = model.len; this.axleHalf = model.axleHalf;
    this.u = 0; this.route = 0; this.cplF = null; this.cplR = null;
    this.wheelAngle = 0;
    this.chainF = makeChain(); this.chainF.position.set(model.hookX, model.bufY - 0.06, 0);
    model.root.add(this.chainF);
    this.chainR = makeChain(); this.chainR.position.set(-model.hookX, model.bufY - 0.06, 0);
    this.chainR.rotation.y = Math.PI; this.chainR.rotation.z = -1.45;
    model.root.add(this.chainR);
    this.chainAngle = -1.45;
    // click target for the coupling at the front
    const hit = new THREE.Mesh(new THREE.SphereGeometry(0.75, 8, 6), new THREE.MeshBasicMaterial({ visible: false }));
    hit.position.set(this.len / 2, model.bufY, 0);
    hit.userData = { kind: 'coupling' }; Object.defineProperty(hit.userData, 'v', { value: this, enumerable: false });
    model.root.add(hit);
    this.hit = hit;
    // body hit (for hover info)
    const bh = new THREE.Mesh(new THREE.BoxGeometry(this.len - 1.0, 2.6, 2.6), new THREE.MeshBasicMaterial({ visible: false }));
    bh.position.set(0, 2.0, 0); bh.userData = { kind: 'vehicle' }; Object.defineProperty(bh.userData, 'v', { value: this, enumerable: false });
    model.root.add(bh);
    this.bodyHit = bh;
  }
  get a() { return this.u - this.len / 2; }
  get b() { return this.u + this.len / 2; }
  mask() {
    const J1 = TRACK.J1, J2 = TRACK.J2, a = this.a, b = this.b;
    let m = 0;
    if (a < J1 - EPS) m |= MASK.H;
    if (b > J1 + EPS) {
      const r = this.route;
      if (r === 1) m |= MASK.S1;
      else if (r === 4) m |= MASK.L;
      else if (r === 2 || r === 3) {
        if (a < J2 - EPS) m |= MASK.L;
        if (b > J2 + EPS) m |= r === 2 ? MASK.S2 : MASK.S3;
      }
    }
    return m;
  }
  pathRoute() { return this.route === 0 ? 1 : this.route === 4 ? 2 : this.route; }
  pose() {
    const r = this.pathRoute();
    const f = TRACK.routes[r].at(this.u + this.axleHalf), b = TRACK.routes[r].at(this.u - this.axleHalf);
    const x = (f.x + b.x) / 2, y = (f.y + b.y) / 2;
    const h = Math.atan2(f.y - b.y, f.x - b.x);
    return { x, z: -y, h };
  }
  updateMesh() {
    const p = this.pose();
    this.model.root.position.set(p.x, RAIL_Y, p.z);
    this.model.root.rotation.y = p.h;
    for (const w of this.model.wheels) w.rotation.z = -this.wheelAngle * (0.62 / w.userData.r);
    if (this.model.rods) updateLocoRods(this);
    const target = this.cplF ? 0 : -1.45;
    this.chainAngle = lerp(this.chainAngle, target, 0.25);
    this.chainF.rotation.z = this.chainAngle;
  }
  // oriented rectangle for side-swipe tests
  obb() {
    const p = this.pose();
    return { x: p.x, y: -p.z, h: p.h, hl: this.len / 2 - 0.45, hw: this.kind === 'loco' ? 1.32 : 1.25 };
  }
}

function obbOverlap(A, B) {
  const axes = [A.h, A.h + Math.PI / 2, B.h, B.h + Math.PI / 2];
  const corners = (O) => {
    const c = Math.cos(O.h), s = Math.sin(O.h), r = [];
    for (const [i, j] of [[1, 1], [1, -1], [-1, -1], [-1, 1]]) r.push([O.x + c * O.hl * i - s * O.hw * j, O.y + s * O.hl * i + c * O.hw * j]);
    return r;
  };
  const ca = corners(A), cb = corners(B);
  for (const ax of axes) {
    const dx = Math.cos(ax), dy = Math.sin(ax);
    let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9;
    for (const p of ca) { const d = p[0] * dx + p[1] * dy; a0 = Math.min(a0, d); a1 = Math.max(a1, d); }
    for (const p of cb) { const d = p[0] * dx + p[1] * dy; b0 = Math.min(b0, d); b1 = Math.max(b1, d); }
    if (a1 < b0 || b1 < a0) return false;
  }
  return true;
}

const SIM = {
  vehicles: [], loco: null, wagons: [],
  points: [null, { set: 0, anim: 0 }, { set: 0, anim: 0 }],
  speed: 0, events: [],
};

function block(v) {
  // vehicles coupled to v, sorted by u
  let s = v; while (s.cplR) s = s.cplR;
  const out = []; while (s) { out.push(s); s = s.cplF; }
  return out;
}
function pointLocked(j) {
  const J = j === 1 ? TRACK.J1 : TRACK.J2;
  for (const v of SIM.vehicles) {
    if (j === 2 && !(v.route === 2 || v.route === 3 || v.route === 4)) continue;
    if (v.b > J - 0.3 && v.a < J + BLADE_LEN) return v;
  }
  return null;
}
function routeAheadFrom(v) {
  let r = v.route;
  const p1 = SIM.points[1].set, p2 = SIM.points[2].set;
  if (r === 0) r = p1 === 0 ? 1 : (p2 === 0 ? 2 : 3);
  else if (r === 4) r = p2 === 0 ? 2 : 3;
  return r;
}

// distance the loco's block can travel in direction dir before hitting something
function clearanceAhead(dir, blk = block(SIM.loco)) {
  const inBlk = new Set(blk);
  if (dir > 0) {
    const lead = blk[blk.length - 1];
    const r = routeAheadFrom(lead);
    const rm = ROUTE_MASK[r];
    let best = { dist: TRACK.ubuf[r] - lead.b, kind: 'buffer', route: r };
    for (const o of SIM.vehicles) {
      if (inBlk.has(o) || !(o.mask() & rm)) continue;
      if (o.a < lead.b - 0.05) continue;
      const d = o.a - lead.b;
      if (d < best.dist) best = { dist: d, kind: 'vehicle', target: o, route: r };
    }
    best.lead = lead;
    return best;
  } else {
    const lead = blk[0];
    const rm = ROUTE_MASK[lead.route];
    let best = { dist: lead.a, kind: 'buffer', route: 0 };
    for (const o of SIM.vehicles) {
      if (inBlk.has(o) || !(o.mask() & rm)) continue;
      if (o.b > lead.a + 0.05) continue;
      const d = lead.a - o.b;
      if (d < best.dist) best = { dist: d, kind: 'vehicle', target: o, route: 0 };
    }
    best.lead = lead;
    return best;
  }
}

function snapshotRoutes(blk) { return blk.map(v => [v.u, v.route]); }
function restoreRoutes(blk, s) { blk.forEach((v, i) => { v.u = s[i][0]; v.route = s[i][1]; }); }

// try to move the loco block by d; returns {moved, event}
function stepBlock(d) {
  const blk = block(SIM.loco);
  const dir = Math.sign(d);
  if (!dir) return { moved: 0 };
  const ah = clearanceAhead(dir, blk);
  let dist = Math.abs(d), ev = null;
  if (ah.dist <= dist) {
    dist = Math.max(0, ah.dist);
    ev = ah.kind === 'vehicle' ? { type: 'couple', a: ah.lead, b: ah.target, dir } : { type: 'buffer', dir };
  }
  const save = snapshotRoutes(blk);
  const J1 = TRACK.J1, J2 = TRACK.J2;
  const P = SIM.points;
  for (const v of blk) {
    const oa = v.a, ob = v.b;
    v.u += dir * dist;
    if (dir > 0) {
      if (v.route === 0 && v.b > J1) v.route = P[1].set === 0 ? 1 : 4;
      if (v.route === 4 && v.b > J2) v.route = P[2].set === 0 ? 2 : 3;
    } else {
      // trailing through the points: must be set for the route we're on
      if ((v.route === 2 || v.route === 3) && oa > J2 && v.a <= J2) {
        if (P[2].set !== (v.route === 2 ? 0 : 1)) { restoreRoutes(blk, save); return { moved: 0, event: { type: 'against', j: 2 } }; }
      }
      if (v.route !== 0 && oa > J1 && v.a <= J1) {
        if (P[1].set !== (v.route === 1 ? 0 : 1)) { restoreRoutes(blk, save); return { moved: 0, event: { type: 'against', j: 1 } }; }
      }
      if ((v.route === 2 || v.route === 3) && v.b <= J2) v.route = 4;
      if ((v.route === 1 || v.route === 4) && v.b <= J1) v.route = 0;
    }
  }
  // side-swipe / fouling
  const inBlk = new Set(blk);
  for (const v of blk) {
    const ob = v.obb(), mv = v.mask();
    for (const o of SIM.vehicles) {
      if (inBlk.has(o) || (o.mask() & mv)) continue;
      if (obbOverlap(ob, o.obb())) { restoreRoutes(blk, save); return { moved: 0, event: { type: 'foul', v, o } }; }
    }
  }
  for (const v of blk) v.wheelAngle += dir * dist / 0.62;
  if (ev && ev.type === 'couple') {
    if (dir > 0) { ev.a.cplF = ev.b; ev.b.cplR = ev.a; } else { ev.a.cplR = ev.b; ev.b.cplF = ev.a; }
  }
  return { moved: dir * dist, event: ev };
}

function uncouple(v) {
  if (!v.cplF) return false;
  v.cplF.cplR = null; v.cplF = null;
  return true;
}

// ---------------------------------------------------------------------------
// Abstract (puzzle) view of the physical state
// ---------------------------------------------------------------------------
function abstractState() {
  if (Math.abs(SIM.speed) > 0.01) return null;
  const blk = block(SIM.loco);
  if (blk[0] !== SIM.loco) return null;
  for (const v of blk) if (v.mask() !== MASK.H) return null;
  const T = blk.slice(1).map(v => v.type);
  const S = [null, [], [], []];
  const inBlk = new Set(blk);
  const lists = [null, [], [], []];
  for (const w of SIM.wagons) {
    if (inBlk.has(w)) continue;
    const m = w.mask();
    if (m === MASK.S1) lists[1].push(w);
    else if (m === MASK.S2) lists[2].push(w);
    else if (m === MASK.S3) lists[3].push(w);
    else return null;
  }
  for (let r = 1; r <= 3; r++) S[r] = lists[r].sort((a, b) => a.u - b.u).map(w => w.type);
  return { T, S };
}

function siding1Wagons() {
  return SIM.wagons.filter(w => w.route === 1 && w.a >= TRACK.J1 - 0.01).sort((a, b) => a.u - b.u);
}

function placeVehicles(puzzle) {
  const L = SIM.loco;
  L.u = L.len / 2; L.route = 0; L.cplF = L.cplR = null;
  for (const w of SIM.wagons) { w.cplF = w.cplR = null; w.route = 0; w.u = -100; w.model.root.visible = false; }
  for (let r = 1; r <= 3; r++) {
    const list = puzzle.start[r];
    const n = list.length;
    let prev = null;
    list.forEach((id, i) => {
      const w = SIM.wagons[id];
      w.u = TRACK.ubuf[r] - (n - i - 0.5) * WAG_LEN;
      w.route = r; w.model.root.visible = true;
      if (prev) { prev.cplF = w; w.cplR = prev; }
      prev = w;
    });
  }
  SIM.speed = 0;
  SIM.points[1].set = 0; SIM.points[2].set = 0;
  for (const v of SIM.vehicles) { v.chainAngle = v.cplF ? 0 : -1.45; v.updateMesh(); }
}

function saveState() {
  return {
    v: SIM.vehicles.map(v => ({ u: v.u, r: v.route, f: v.cplF ? SIM.vehicles.indexOf(v.cplF) : -1, w: v.wheelAngle })),
    p: [SIM.points[1].set, SIM.points[2].set],
  };
}
function loadState(s) {
  SIM.vehicles.forEach((v, i) => { v.u = s.v[i].u; v.route = s.v[i].r; v.wheelAngle = s.v[i].w; v.cplF = v.cplR = null; });
  SIM.vehicles.forEach((v, i) => { const f = s.v[i].f; if (f >= 0) { v.cplF = SIM.vehicles[f]; SIM.vehicles[f].cplR = v; } });
  SIM.points[1].set = s.p[0]; SIM.points[2].set = s.p[1];
  SIM.speed = 0;
  for (const v of SIM.vehicles) { v.chainAngle = v.cplF ? 0 : -1.45; v.updateMesh(); }
}
