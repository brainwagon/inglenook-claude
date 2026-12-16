// ===========================================================================
//  Kit: accumulate primitive geometry per material, merge into few meshes
// ===========================================================================
const _e = new THREE.Euler(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _m = new THREE.Matrix4();
class Kit {
  constructor() { this.parts = new Map(); }
  geo(mat, g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
    g = g.index ? g.toNonIndexed() : g.clone();
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    _e.set(rx, ry, rz); _q.setFromEuler(_e); _s.set(sx, sy, sz); _p.set(x, y, z);
    _m.compose(_p, _q, _s); g.applyMatrix4(_m);
    if (!this.parts.has(mat)) this.parts.set(mat, []);
    this.parts.get(mat).push(g);
    return this;
  }
  box(mat, w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) { return this.geo(mat, new THREE.BoxGeometry(w, h, d), x, y, z, rx, ry, rz); }
  // cylinder along an axis: 'x','y','z'
  cyl(mat, r1, r2, len, x, y, z, axis = 'y', seg = 16, open = false) {
    const g = new THREE.CylinderGeometry(r1, r2, len, seg, 1, open);
    const rot = axis === 'x' ? [0, 0, -Math.PI / 2] : axis === 'z' ? [Math.PI / 2, 0, 0] : [0, 0, 0];
    return this.geo(mat, g, x, y, z, ...rot);
  }
  lathe(mat, pts, x, y, z, axis = 'y', seg = 20) {
    const g = new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), seg);
    const rot = axis === 'x' ? [0, 0, -Math.PI / 2] : axis === 'z' ? [Math.PI / 2, 0, 0] : [0, 0, 0];
    return this.geo(mat, g, x, y, z, ...rot);
  }
  build(shadow = true) {
    const grp = new THREE.Group();
    for (const [mat, list] of this.parts) {
      const g = mergeGeometries(list, false);
      g.computeBoundingSphere();
      const mesh = new THREE.Mesh(g, mat);
      mesh.castShadow = shadow; mesh.receiveShadow = true;
      grp.add(mesh);
    }
    return grp;
  }
}

// a box whose faces get a texture only on the long sides (others plain)
function panelMat(canvasEl, rough = 0.65, metal = 0.05) {
  const t = toTex(canvasEl);
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return std(0xffffff, rough, metal, { map: t });
}

// extruded outline shape in the X/Y plane with thickness along Z
function extrudeShape(pts, depth, holes = [], bevel = 0) {
  const sh = new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], p[1])));
  for (const h of holes) sh.holes.push(new THREE.Path(h.map(p => new THREE.Vector2(p[0], p[1]))));
  const g = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 16 });
  g.translate(0, 0, -depth / 2);
  return g;
}
function circlePts(cx, cy, r, n = 20, rev = false) {
  const a = [];
  for (let i = 0; i < n; i++) { const t = (rev ? -1 : 1) * i / n * TAU; a.push([cx + Math.cos(t) * r, cy + Math.sin(t) * r]); }
  return a;
}
function roundRectPts(x0, y0, x1, y1, r, n = 5) {
  const pts = [];
  const corner = (cx, cy, a0) => { for (let i = 0; i <= n; i++) { const a = a0 + i / n * Math.PI / 2; pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); } };
  corner(x1 - r, y0 + r, -Math.PI / 2); corner(x1 - r, y1 - r, 0); corner(x0 + r, y1 - r, Math.PI / 2); corner(x0 + r, y0 + r, Math.PI);
  return pts;
}

// --------------------------------------------------------------------------
//  Wheels
// --------------------------------------------------------------------------
const wheelGeoCache = {};
function wheelGeometry(r, spokes, thick = 0.13) {
  const key = r + '_' + spokes;
  if (wheelGeoCache[key]) return wheelGeoCache[key];
  const k = new Kit();
  // tyre + flange (lathe profile around Z axis)
  const prof = [[r * 0.86, -thick / 2], [r, -thick / 2], [r, thick / 2 - 0.03], [r + 0.06, thick / 2 - 0.02], [r + 0.06, thick / 2], [r * 0.86, thick / 2]];
  k.lathe(M.wheelTyre, prof.map(p => [p[0], p[1]]), 0, 0, 0, 'z', 28);
  k.lathe(M.wheelTyre, [[r * 0.86, thick / 2], [r * 0.86, -thick / 2]], 0, 0, 0, 'z', 28);
  if (spokes) {
    for (let i = 0; i < spokes; i++) {
      const a = i / spokes * TAU;
      k.geo(M.wheel, new THREE.BoxGeometry(0.06, r * 0.8, 0.05), Math.cos(a) * r * 0.45, Math.sin(a) * r * 0.45, 0, 0, 0, a - Math.PI / 2);
    }
    k.cyl(M.wheel, r * 0.2, r * 0.2, thick * 0.9, 0, 0, 0, 'z', 14);
  } else {
    k.cyl(M.wheel, r * 0.86, r * 0.86, 0.05, 0, 0, 0, 'z', 24);
    k.cyl(M.wheel, r * 0.25, r * 0.25, thick, 0, 0, 0, 'z', 14);
    for (let i = 0; i < 3; i++) { const a = i / 3 * TAU; k.cyl(M.black, 0.07, 0.07, 0.06, Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55, 0, 'z', 10); }
  }
  const grp = k.build();
  wheelGeoCache[key] = grp;
  return grp;
}
function makeWheelset(r, spokes, x, z = GAUGE / 2 + 0.02) {
  const axle = new THREE.Group();
  axle.position.set(x, r, 0);
  for (const side of [-1, 1]) {
    const w = wheelGeometry(r, spokes).clone();
    w.position.z = side * z;
    if (side < 0) w.rotation.y = Math.PI;
    axle.add(w);
  }
  const ax = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, GAUGE + 0.2, 8), M.steel);
  ax.rotation.x = Math.PI / 2; axle.add(ax);
  axle.userData.r = r;
  return axle;
}

// --------------------------------------------------------------------------
//  Coupling chain (3 links). Pivot at the hook; extends along +x by 0.8.
// --------------------------------------------------------------------------
let chainGeo = null;
function makeChain() {
  if (!chainGeo) {
    const k = new Kit();
    for (let i = 0; i < 3; i++) {
      const g = new THREE.TorusGeometry(0.13, 0.025, 6, 12);
      g.scale(1.25, 0.6, 1);
      k.geo(M.blackMetal, g, 0.13 + i * 0.27, 0, 0, i % 2 ? Math.PI / 2 : 0, 0, 0);
    }
    chainGeo = k.build();
  }
  const c = chainGeo.clone();
  const piv = new THREE.Group(); piv.add(c);
  return piv;
}

// buffers & headstock for one end, local x = +sign
function addBufferEnd(k, sign, xHead, xFace, y, spread = 0.85, beamMat = M.red, beamW = 2.5) {
  k.box(beamMat, 0.14, 0.32, beamW, xHead * sign, y, 0);
  for (const z of [-spread, spread]) {
    const len = xFace - xHead - 0.07;
    k.cyl(M.black, 0.13, 0.15, len * 0.55, (xHead + len * 0.28 + 0.07) * sign, y, z, 'x', 12);
    k.cyl(M.steel, 0.07, 0.07, len * 0.45, (xHead + len * 0.72) * sign, y, z, 'x', 10);
    k.cyl(M.steel, 0.2, 0.2, 0.05, (xFace - 0.025) * sign, y, z, 'x', 18);
  }
  // draw hook
  k.box(M.blackMetal, 0.25, 0.08, 0.08, (xHead + 0.15) * sign, y - 0.05, 0);
}
