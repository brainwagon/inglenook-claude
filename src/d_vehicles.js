// ===========================================================================
//  Rolling stock models
// ===========================================================================
function liveryCanvas(w, h, base, opts = {}) {
  const c = canvas(w, h), g = c.getContext('2d');
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 300; i++) {
    g.fillStyle = `rgba(${Math.random() < .5 ? '0,0,0' : '255,255,255'},${Math.random() * 0.03})`;
    g.fillRect(Math.random() * w, Math.random() * h, 10 + Math.random() * 60, 2 + Math.random() * 4);
  }
  if (opts.lining) {
    const m = opts.lining;
    g.strokeStyle = '#111'; g.lineWidth = 10; g.strokeRect(m, m, w - 2 * m, h - 2 * m);
    g.strokeStyle = '#e8a33a'; g.lineWidth = 3; g.strokeRect(m + 9, m + 9, w - 2 * m - 18, h - 2 * m - 18);
  }
  if (opts.text) for (const t of opts.text) {
    g.save();
    g.font = `${t.weight || 'bold'} ${t.size}px ${t.font || 'Georgia, serif'}`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    if (t.spacing) { try { g.letterSpacing = t.spacing + 'px'; } catch (e) { } }
    g.translate(t.x * w, t.y * h); if (t.rot) g.rotate(t.rot);
    if (t.shade) { g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillText(t.s, 3, 3); }
    if (t.grad) {
      const gr = g.createLinearGradient(0, -t.size / 2, 0, t.size / 2);
      gr.addColorStop(0, '#fff2b0'); gr.addColorStop(0.5, '#d9a63c'); gr.addColorStop(1, '#8a5d1a');
      g.fillStyle = gr;
    } else g.fillStyle = t.color || '#fff';
    g.fillText(t.s, 0, 0);
    g.restore();
  }
  const grime = opts.grime ?? 0.4;
  const grd = g.createLinearGradient(0, 0, 0, h);
  grd.addColorStop(0, 'rgba(30,25,20,0)'); grd.addColorStop(1, `rgba(30,25,20,${0.5 * grime})`);
  g.fillStyle = grd; g.fillRect(0, 0, w, h);
  return c;
}

function decal(k, mat, w, h, x, y, z, side = 1, ry = 0) {
  // plane facing +z (side=1) or -z (side=-1)
  const g = new THREE.PlaneGeometry(w, h);
  k.geo(mat, g, x, y, z, 0, side > 0 ? ry : Math.PI + ry, 0);
}

// --------------------------------------------------------------------------
//  Locomotive: 0-6-0 side tank engine
// --------------------------------------------------------------------------
function buildLoco() {
  const k = new Kit();
  const G = std(0x1d4a2b, 0.38, 0.2);
  const B = M.black;
  // frames & footplate
  for (const z of [-0.6, 0.6]) k.box(B, 7.1, 0.55, 0.08, 0, 1.02, z);
  k.box(B, 7.25, 0.08, 2.62, 0, 1.49, 0);
  for (const z of [-1.3, 1.3]) k.box(B, 7.25, 0.2, 0.04, 0, 1.4, z);
  addBufferEnd(k, 1, 3.55, 4.0, 1.05, 0.85, M.red, 2.62);
  addBufferEnd(k, -1, 3.55, 4.0, 1.05, 0.85, M.red, 2.62);
  // boiler
  k.cyl(G, 0.72, 0.72, 3.5, 0.85, 2.25, 0, 'x', 32);
  for (const x of [0.0, 1.6]) k.cyl(M.brass, 0.735, 0.735, 0.05, x, 2.25, 0, 'x', 32);
  k.cyl(B, 0.78, 0.78, 0.85, 3.0, 2.25, 0, 'x', 32);
  k.box(B, 0.85, 0.75, 1.3, 3.0, 1.75, 0);
  k.cyl(B, 0.7, 0.72, 0.08, 3.46, 2.25, 0, 'x', 32);
  k.cyl(B, 0.64, 0.64, 0.05, 3.5, 2.25, 0, 'x', 32);
  k.cyl(M.steel, 0.06, 0.06, 0.08, 3.55, 2.25, 0, 'x', 10);
  k.box(M.steel, 0.04, 0.05, 0.5, 3.58, 2.25, 0);
  for (const z of [-0.82, 0.82]) k.cyl(M.steel, 0.02, 0.02, 0.9, 2.95, 2.55, z, 'x', 6);
  // chimney, dome, safety valves, whistle
  k.lathe(B, [[0.34, 0], [0.26, 0.1], [0.21, 0.22], [0.2, 0.62], [0.25, 0.7], [0.28, 0.78], [0.22, 0.8], [0.18, 0.8], [0.18, 0.5]], 3.05, 2.9, 0, 'y', 24);
  k.lathe(M.brass, [[0.44, 0], [0.38, 0.08], [0.33, 0.22], [0.31, 0.4], [0.25, 0.52], [0.13, 0.59], [0, 0.6]], 1.25, 2.88, 0, 'y', 24);
  k.cyl(M.brass, 0.2, 0.26, 0.15, -0.45, 2.98, 0, 'y', 16);
  for (const z of [-0.08, 0.08]) k.cyl(M.brass, 0.05, 0.05, 0.3, -0.45, 3.2, z, 'y', 8);
  k.cyl(M.brass, 0.04, 0.04, 0.25, -0.95, 3.78, 0.4, 'y', 8);
  k.lathe(M.brass, [[0.06, 0], [0.07, 0.15], [0.05, 0.18], [0, 0.2]], -0.95, 3.9, 0.4, 'y', 10);
  // side tanks
  const tankC = liveryCanvas(512, 220, '#1d4a2b', { lining: 14, grime: 0.25, text: [{ s: 'N  V  R', size: 78, x: 0.5, y: 0.55, grad: true, shade: true, spacing: 6 }] });
  const tankMat = std(0xffffff, 0.38, 0.2, { map: toTex(tankC) });
  for (const s of [-1, 1]) {
    k.box(G, 3.2, 1.25, 0.5, 0.7, 2.155, s * 1.05);
    k.cyl(G, 0.07, 0.07, 3.2, 0.7, 2.78, s * 1.23, 'x', 10);
    k.box(G, 3.2, 0.1, 0.42, 0.7, 2.81, s * 1.0);
    decal(k, tankMat, 3.12, 1.18, 0.7, 2.15, s * 1.301, s);
    // tank filler
    k.cyl(B, 0.12, 0.12, 0.1, 2.0, 2.9, s * 1.03, 'y', 12);
  }
  // cab
  const cabSide = [[-0.9, 1.53], [-0.9, 3.55], [-2.5, 3.55], [-2.5, 1.53], [-2.22, 1.53], [-2.22, 2.6], [-2.12, 2.78], [-1.95, 2.86], [-1.45, 2.86], [-1.28, 2.78], [-1.2, 2.6], [-1.2, 1.53]];
  const cabSideGeo = extrudeShape(cabSide, 0.06);
  for (const s of [-1, 1]) k.geo(G, cabSideGeo, 0, 0, s * 1.27);
  // lining on cab side: brass handrails at the doorway
  for (const s of [-1, 1]) { k.cyl(M.brass, 0.022, 0.022, 1.0, -2.28, 2.2, s * 1.32, 'y', 6); k.cyl(M.brass, 0.022, 0.022, 1.0, -1.13, 2.2, s * 1.32, 'y', 6); }
  const front = [[-1.3, 1.53], [1.3, 1.53], [1.3, 3.55], [-1.3, 3.55]];
  const specs = [circlePts(0.85, 3.05, 0.2, 20, true), circlePts(-0.85, 3.05, 0.2, 20, true)];
  k.geo(G, extrudeShape(front, 0.06, specs), -0.9, 0, 0, 0, Math.PI / 2, 0);
  for (const z of [-0.85, 0.85]) k.geo(M.brass, new THREE.TorusGeometry(0.2, 0.025, 6, 20), -0.86, 3.05, z, 0, Math.PI / 2, 0);
  const back = [[-1.3, 2.7], [1.3, 2.7], [1.3, 3.55], [-1.3, 3.55]];
  const bwin = [[[0.35, 2.85], [0.35, 3.3], [1.0, 3.3], [1.0, 2.85]].reverse(), [[-1.0, 2.85], [-1.0, 3.3], [-0.35, 3.3], [-0.35, 2.85]].reverse()];
  k.geo(G, extrudeShape(back, 0.06, bwin), -2.5, 0, 0, 0, Math.PI / 2, 0);
  // roof
  const roofPts = [];
  for (let i = 0; i <= 16; i++) { const t = -1 + 2 * i / 16; roofPts.push([t * 1.42, 3.55 + 0.28 * (1 - t * t)]); }
  for (let i = 16; i >= 0; i--) { const t = -1 + 2 * i / 16; roofPts.push([t * 1.42, 3.6 + 0.28 * (1 - t * t)]); }
  k.geo(B, extrudeShape(roofPts, 2.0), -1.7, 0, 0, 0, Math.PI / 2, 0);
  // bunker
  k.box(G, 1.05, 1.17, 2.5, -3.02, 2.115, 0);
  const bunkC = liveryCanvas(256, 256, '#1d4a2b', { lining: 12, grime: 0.3, text: [{ s: '7', size: 120, x: 0.5, y: 0.55, grad: true, shade: true }] });
  const bunkMat = std(0xffffff, 0.38, 0.2, { map: toTex(bunkC) });
  for (const s of [-1, 1]) decal(k, bunkMat, 1.0, 1.1, -3.02, 2.115, s * 1.252, s);
  const coalG = new THREE.PlaneGeometry(1.0, 2.4, 8, 16);
  coalG.rotateX(-Math.PI / 2);
  const cp = coalG.attributes.position;
  for (let i = 0; i < cp.count; i++) { const x = cp.getX(i), z = cp.getZ(i); cp.setY(i, 0.12 * (1 - (z / 1.2) ** 2) + 0.08 * Math.random()); }
  coalG.computeVertexNormals();
  k.geo(M.coal, coalG, -3.02, 2.7, 0);
  // cab interior: backhead + firehole
  k.box(B, 0.1, 1.1, 1.3, -1.0, 2.25, 0);
  for (const z of [-0.3, 0.3]) k.cyl(M.brass, 0.1, 0.1, 0.06, -1.06, 2.9, z, 'x', 14);
  k.box(M.brass, 0.06, 0.2, 0.06, -1.06, 2.5, 0.45);
  // cylinders and slide bars
  for (const s of [-1, 1]) {
    k.cyl(G, 0.3, 0.3, 1.05, 2.75, 0.85, s * 1.05, 'x', 20);
    for (const x of [2.21, 3.29]) k.cyl(B, 0.32, 0.32, 0.06, x, 0.85, s * 1.05, 'x', 20);
    k.box(G, 0.9, 0.3, 0.4, 2.75, 1.2, s * 1.0);
    k.box(M.steel, 1.25, 0.05, 0.08, 1.5, 0.97, s * 1.05);
    k.box(M.steel, 1.25, 0.05, 0.08, 1.5, 0.73, s * 1.05);
    // sandbox & steps
    k.box(G, 0.4, 0.35, 0.28, 1.6, 1.7, s * 1.1);
    k.box(B, 0.3, 0.05, 0.3, -1.7, 0.95, s * 1.32);
    k.box(B, 0.05, 0.6, 0.05, -1.82, 1.2, s * 1.32);
    k.box(B, 0.05, 0.6, 0.05, -1.58, 1.2, s * 1.32);
  }
  // lamps (front & rear)
  const lampMat = std(0xf2efe6, 0.5, 0.1);
  const lamps = [];
  for (const sx of [1, -1]) for (const z of [-0.85, 0.85]) {
    if (z < 0 && sx < 0) continue;
    k.box(lampMat, 0.18, 0.24, 0.2, sx * 3.72, 1.38, z);
    lamps.push(new THREE.Vector3(sx * 3.82, 1.38, z));
  }
  const body = k.build();

  const root = new THREE.Group();
  root.add(body);
  // lamp lenses (emissive, toggled at night)
  const lensMat = new THREE.MeshStandardMaterial({ color: 0xfff3c4, emissive: 0xffd27a, emissiveIntensity: 0.0, roughness: 0.2 });
  for (const p of lamps) {
    const l = new THREE.Mesh(new THREE.CircleGeometry(0.07, 12), lensMat);
    l.position.copy(p); l.rotation.y = p.x > 0 ? Math.PI / 2 : -Math.PI / 2;
    root.add(l);
  }
  const fireMat = new THREE.MeshStandardMaterial({ color: 0x331100, emissive: 0xff6a1a, emissiveIntensity: 0.9 });
  const fire = new THREE.Mesh(new THREE.PlaneGeometry(0.35, 0.28), fireMat);
  fire.position.set(-1.07, 2.25, 0); fire.rotation.y = -Math.PI / 2; root.add(fire);

  // wheels
  const wheels = [];
  for (const x of [-2.05, 0, 2.05]) { const w = makeWheelset(0.62, 12, x, 0.74); root.add(w); wheels.push(w); }
  // crank pins, coupling rods and connecting rods
  const rods = [];
  const rodMat = std(0xb5b7b9, 0.3, 0.9);
  for (const s of [-1, 1]) {
    const cr = new THREE.Mesh(new THREE.BoxGeometry(4.45, 0.12, 0.05), rodMat);
    cr.castShadow = true; root.add(cr);
    const con = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.11, 0.05), rodMat);
    con.castShadow = true; root.add(con);
    const xh = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.24, 0.1), M.steel);
    root.add(xh);
    rods.push({ side: s, cr, con, xh });
    for (const w of wheels) {
      const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.16, 10), M.steel);
      pin.rotation.x = Math.PI / 2; pin.position.set(0, 0, s * 0.84);
      pin.userData.side = s;
      w.add(pin);
    }
  }
  return { root, wheels, rods, lensMat, fireMat, len: LOCO_LEN, axleHalf: 2.05, hookX: 3.6, bufY: 1.05 };
}

function updateLocoRods(v) {
  const phi = v.wheelAngle;
  const R = 0.28;
  for (const w of v.model.wheels) w.children.forEach(c => { if (c.userData.side !== undefined) { const a = phi + (c.userData.side > 0 ? 0 : Math.PI / 2); c.position.x = Math.cos(a) * R; c.position.y = Math.sin(a) * R; } });
  for (const r of v.model.rods) {
    const a = phi + (r.side > 0 ? 0 : Math.PI / 2);
    const px = Math.cos(a) * R, py = 0.62 + Math.sin(a) * R;
    r.cr.position.set(px, py, r.side * 0.93);
    // connecting rod: middle crank -> crosshead on slide bars
    const L = 1.75, yx = 0.85;
    const xx = px + Math.sqrt(L * L - (yx - py) ** 2);
    r.xh.position.set(xx, yx, r.side * 1.05);
    r.con.scale.x = L;
    r.con.position.set((px + xx) / 2, (py + yx) / 2, r.side * 1.0);
    r.con.rotation.z = Math.atan2(yx - py, xx - px);
  }
}

// --------------------------------------------------------------------------
//  Wagons
// --------------------------------------------------------------------------
const WAGON_TYPES = [
  { id: 'open', name: 'Red Open', color: '#8a3324', desc: '5-plank open wagon' },
  { id: 'coal', name: 'Brambley Coal', color: '#26262a', desc: 'Colliery 7-plank with coal' },
  { id: 'van', name: 'Grey Van', color: '#7a8188', desc: 'Covered goods van' },
  { id: 'tank', name: 'Oil Tank', color: '#d9cfa8', desc: 'Ashcombe Oil tank wagon' },
  { id: 'cattle', name: 'Cattle Wagon', color: '#6a4630', desc: 'Lime-washed cattle truck' },
  { id: 'crates', name: 'Crate Flat', color: '#2f6ea3', desc: 'Low-sided wagon with crates' },
  { id: 'timber', name: 'Timber Bolster', color: '#a7824f', desc: 'Bolster wagon with logs' },
  { id: 'salt', name: 'Salt Van', color: '#d8b23e', desc: 'Nooksalt pitched-roof van' },
];

function underframe(k, opts = {}) {
  const B = M.black;
  for (const z of [-1.08, 1.08]) k.box(opts.sole || B, 4.9, 0.3, 0.12, 0, 0.9, z);
  for (const s of [1, -1]) addBufferEnd(k, s, 2.45, 3.0, 1.05, 0.85, opts.head || B, 2.4);
  k.box(M.timberDark, 4.86, 0.1, 2.12, 0, 1.1, 0);
  for (const x of [-1.5, 1.5]) for (const z of [-1.08, 1.08]) {
    k.box(B, 0.55, 0.45, 0.05, x, 0.62, z * 1.02);
    k.box(B, 0.24, 0.26, 0.2, x, 0.46, z * 1.06);
    k.box(B, 1.15, 0.06, 0.1, x, 0.8, z * 1.07);
    k.box(B, 0.9, 0.06, 0.1, x, 0.73, z * 1.07);
  }
  // brake gear
  k.box(B, 1.7, 0.06, 0.05, 0.1, 0.62, 1.2, 0, 0, 0.15);
  k.box(B, 0.12, 0.3, 0.12, 0, 0.6, 0.8);
  k.box(B, 0.05, 0.1, 1.9, 0, 0.45, 0);
}

function buildWagon(type) {
  const k = new Kit();
  const B = M.black;
  let spokes = type === 'tank' || type === 'cattle' ? 8 : 0;
  if (type === 'open' || type === 'coal') {
    const tall = type === 'coal';
    const h = tall ? 1.42 : 1.02;
    const base = tall ? '#26262a' : '#8a3324';
    const bodyMat = std(base, 0.85, 0);
    const cy = 1.15 + h / 2;
    underframe(k);
    for (const s of [-1, 1]) k.box(bodyMat, 4.9, h, 0.08, 0, cy, s * 1.12);
    for (const s of [-1, 1]) k.box(bodyMat, 0.08, h, 2.32, s * 2.41, cy, 0);
    const text = tall
      ? [{ s: 'BRAMBLEY', size: 92, x: 0.5, y: 0.34, color: '#f4f1e8', spacing: 4 }, { s: 'COLLIERY  ·  No 412', size: 34, x: 0.5, y: 0.72, color: '#f4f1e8' }]
      : [{ s: 'N V R', size: 70, x: 0.3, y: 0.62, color: '#f2eee2' }, { s: '1047', size: 40, x: 0.78, y: 0.4, color: '#f2eee2' }];
    const side = texPanel({ w: 512, h: tall ? 160 : 120, base, planks: tall ? 7 : 5, text, grime: 0.7 });
    const sideMat = panelMat(side, 0.85);
    for (const s of [-1, 1]) decal(k, sideMat, 4.9, h, 0, cy, s * 1.162, s);
    const endC = texPanel({ w: 256, h: 120, base, planks: tall ? 7 : 5, grime: 0.7 });
    const endMat = panelMat(endC, 0.85);
    for (const s of [-1, 1]) decal(k, endMat, 2.3, h, s * 2.452, cy, 0, 1, s * Math.PI / 2);
    // strapping
    for (const x of [-2.2, -0.75, 0.75, 2.2]) for (const s of [-1, 1]) k.box(B, 0.09, h + 0.02, 0.03, x, cy, s * 1.175);
    if (!tall) { for (const s of [-1, 1]) { k.box(B, 0.05, h, 0.03, -0.45, cy, s * 1.18); k.box(B, 0.05, h, 0.03, 0.45, cy, s * 1.18); } }
    k.box(M.timberDark, 4.75, 0.05, 2.17, 0, 1.2, 0);
    if (tall) {
      const coalG = new THREE.PlaneGeometry(4.74, 2.16, 30, 14);
      coalG.rotateX(-Math.PI / 2);
      const p = coalG.attributes.position;
      for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); const e = Math.min(1, (2.37 - Math.abs(x)) * 2) * Math.min(1, (1.08 - Math.abs(z)) * 3); p.setY(i, e * (0.35 + 0.12 * noise(x * 2 + 9, z * 2)) + 0.05 * Math.random()); }
      coalG.computeVertexNormals();
      k.geo(M.coal, coalG, 0, 2.3, 0);
    }
  } else if (type === 'van' || type === 'cattle' || type === 'salt') {
    underframe(k);
    const roofMat = type === 'van' ? std(0xd8d6cf, 0.9) : type === 'cattle' ? std(0xcfcbc0, 0.9) : std(0x585e63, 0.8);
    if (type === 'van') {
      const bodyMat = std('#7a8188', 0.8);
      k.box(bodyMat, 4.8, 1.95, 2.36, 0, 2.125, 0);
      const side = texPanel({ w: 512, h: 210, base: '#7a8188', vplanks: 22, grime: 0.55, text: [{ s: 'N V R', size: 50, x: 0.17, y: 0.3, color: '#f4f1e8' }, { s: '2310', size: 34, x: 0.83, y: 0.3, color: '#f4f1e8' }, { s: '10 T', size: 26, x: 0.83, y: 0.78, color: '#f4f1e8' }] });
      const sideMat = panelMat(side, 0.8);
      for (const s of [-1, 1]) decal(k, sideMat, 4.8, 1.95, 0, 2.125, s * 1.182, s);
      for (const s of [-1, 1]) {
        // door frame and strapping
        k.box(B, 1.5, 0.08, 0.04, 0, 3.0, s * 1.2); k.box(B, 1.5, 0.08, 0.04, 0, 1.25, s * 1.2);
        for (const x of [-0.75, 0.75]) k.box(B, 0.08, 1.85, 0.04, x, 2.12, s * 1.2);
        k.box(B, 0.08, 2.35, 0.04, 0, 2.12, s * 1.205, 0, 0, Math.atan2(1.85, 1.5) - Math.PI / 2 + 0.0);
        for (const x of [-2.35, 2.35]) k.box(B, 0.1, 1.95, 0.04, x, 2.125, s * 1.2);
        k.box(B, 0.05, 1.8, 0.05, -1.6, 2.1, s * 1.205, 0, 0, 0.6);
        k.box(B, 0.05, 1.8, 0.05, 1.6, 2.1, s * 1.205, 0, 0, -0.6);
      }
      const ends = texPanel({ w: 256, h: 200, base: '#7a8188', vplanks: 10, grime: 0.55 });
      const endMat = panelMat(ends, 0.8);
      for (const s of [-1, 1]) decal(k, endMat, 2.36, 1.95, s * 2.402, 2.125, 0, 1, s * Math.PI / 2);
    } else if (type === 'cattle') {
      const brown = std('#6a4630', 0.85), lime = std('#e6e2d6', 0.95);
      k.box(lime, 4.8, 0.85, 2.3, 0, 1.58, 0);
      const lw = texPanel({ w: 512, h: 90, base: '#e2ddd0', planks: 3, grime: 0.9, text: [{ s: 'N V R', size: 34, x: 0.2, y: 0.5, color: '#3a2a1e' }, { s: '3121', size: 26, x: 0.82, y: 0.5, color: '#3a2a1e' }] });
      const lwMat = panelMat(lw, 0.95);
      for (const s of [-1, 1]) decal(k, lwMat, 4.8, 0.85, 0, 1.58, s * 1.152, s);
      k.box(B, 4.7, 1.2, 2.1, 0, 2.6, 0);
      for (const y of [2.15, 2.45, 2.75]) for (const s of [-1, 1]) k.box(brown, 4.8, 0.16, 0.08, 0, y, s * 1.12);
      for (const x of [-2.36, -1.2, 0, 1.2, 2.36]) for (const s of [-1, 1]) k.box(brown, 0.12, 1.25, 0.1, x, 2.6, s * 1.13);
      for (const s of [-1, 1]) k.box(brown, 0.1, 1.25, 2.3, s * 2.36, 2.6, 0);
      for (const s of [-1, 1]) k.box(brown, 4.86, 0.12, 0.1, 0, 3.2, s * 1.13);
    } else {
      const yel = std('#d8b23e', 0.8);
      k.box(yel, 4.8, 1.5, 2.34, 0, 1.9, 0);
      const side = texPanel({ w: 512, h: 160, base: '#d8b23e', vplanks: 0, grime: 0.4, text: [{ s: 'NOOKSALT', size: 78, x: 0.5, y: 0.42, color: '#8a1d17', spacing: 3, shadow: true }, { s: 'ROCK SALT  ·  No 9', size: 24, x: 0.5, y: 0.8, color: '#3b2b10' }] });
      const sideMat = panelMat(side, 0.8);
      for (const s of [-1, 1]) decal(k, sideMat, 4.8, 1.5, 0, 1.9, s * 1.172, s);
      for (const x of [-2.36, 2.36]) for (const s of [-1, 1]) k.box(B, 0.1, 1.5, 0.04, x, 1.9, s * 1.19);
      // pitched roof gable ends
      const gable = [[-1.17, 2.65], [1.17, 2.65], [0, 3.3]];
      for (const s of [-1, 1]) k.geo(yel, extrudeShape(gable, 0.1), s * 2.35, 0, 0, 0, Math.PI / 2, 0);
      for (const s of [-1, 1]) {
        const pitch = Math.atan2(0.65, 1.17);
        k.box(roofMat, 5.0, 0.06, 1.42, 0, 2.98, s * 0.6, s * pitch, 0, 0);
      }
      k.cyl(roofMat, 0.05, 0.05, 5.0, 0, 3.31, 0, 'x', 6);
      // roof hatch
      k.box(roofMat, 0.6, 0.12, 0.5, 0, 3.12, -0.35, -Math.atan2(0.65, 1.17), 0, 0);
    }
    if (type !== 'salt') {
      const roofPts = [];
      for (let i = 0; i <= 14; i++) { const t = -1 + 2 * i / 14; roofPts.push([t * 1.3, 3.1 + 0.3 * (1 - t * t)]); }
      for (let i = 14; i >= 0; i--) { const t = -1 + 2 * i / 14; roofPts.push([t * 1.3, 3.16 + 0.3 * (1 - t * t)]); }
      k.geo(roofMat, extrudeShape(roofPts, 5.05), 0, type === 'cattle' ? 0.1 : 0, 0, 0, Math.PI / 2, 0);
    }
  } else if (type === 'tank') {
    underframe(k, { head: M.red });
    const tc = canvas(1024, 512), g = tc.getContext('2d');
    g.fillStyle = '#d9cfa8'; g.fillRect(0, 0, 1024, 512);
    for (let i = 0; i < 300; i++) { g.fillStyle = `rgba(0,0,0,${Math.random() * 0.04})`; g.fillRect(Math.random() * 1024, Math.random() * 512, 3 + Math.random() * 10, 20 + Math.random() * 80); }
    for (const [cx, rot] of [[256, -Math.PI / 2], [768, Math.PI / 2]]) {
      g.save(); g.translate(cx, 256); g.rotate(rot);
      g.fillStyle = '#9b1d1d'; g.font = 'bold 70px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('ASHCOMBE OIL', 0, -28);
      g.font = 'bold 30px Georgia, serif'; g.fillStyle = '#222'; g.fillText('PETROLEUM SPIRIT · No 66', 0, 42);
      g.restore();
    }
    // weld seams
    g.fillStyle = 'rgba(60,50,30,0.35)';
    for (const y of [140, 372]) g.fillRect(0, y, 1024, 3);
    const tankMat = std(0xffffff, 0.55, 0.1, { map: toTex(tc) });
    const tg = new THREE.CylinderGeometry(0.95, 0.95, 4.5, 40, 1, true, -Math.PI / 2);
    k.geo(tankMat, tg, 0, 2.2, 0, 0, 0, -Math.PI / 2);
    const capMat = std('#d9cfa8', 0.55, 0.1);
    for (const s of [-1, 1]) {
      const cap = new THREE.SphereGeometry(1.93, 32, 6, 0, TAU, 0, 0.515);
      k.geo(capMat, cap, s * 0.57, 2.2, 0, 0, 0, -s * Math.PI / 2);
    }
    k.cyl(capMat, 0.36, 0.38, 0.4, 0, 3.25, 0, 'y', 20);
    k.cyl(M.black, 0.4, 0.4, 0.06, 0, 3.46, 0, 'y', 20);
    for (const x of [-1.6, 1.6]) { k.box(B, 0.3, 0.45, 2.2, x, 1.35, 0); for (const s of [-1, 1]) k.cyl(B, 0.03, 0.03, 2.1, x, 2.2, s * 0.98, 'y', 6); }
    for (const x of [-1.6, 1.6]) k.geo(B, new THREE.TorusGeometry(0.97, 0.03, 6, 32), x, 2.2, 0, 0, Math.PI / 2, 0);
    // ladder + walkway
    for (const s of [-1, 1]) {
      k.box(M.timberDark, 4.6, 0.05, 0.35, 0, 1.2, s * 1.05);
      for (const dz of [-0.15, 0.15]) k.box(B, 0.04, 1.9, 0.04, 0.6 + dz, 2.1, s * 1.02, 0.32 * s, 0, 0);
    }
    for (let i = 0; i < 6; i++) for (const s of [-1, 1]) k.box(B, 0.34, 0.03, 0.03, 0.6, 1.35 + i * 0.3, s * (1.07 - i * 0.075));
    k.box(B, 0.4, 0.4, 0.4, 0, 0.95, 0);
  } else if (type === 'crates') {
    underframe(k);
    const blueWood = std(0xffffff, 0.8, 0, { map: toTex(texWood('#2f6ea3', 4, 256, 256)) });
    const plain = std(0xffffff, 0.8, 0, { map: toTex(texWood('#b28a58', 5, 256, 256)) });
    const sideMat = std('#5b5148', 0.85);
    for (const s of [-1, 1]) k.box(sideMat, 4.9, 0.35, 0.08, 0, 1.33, s * 1.12);
    for (const s of [-1, 1]) k.box(sideMat, 0.08, 0.35, 2.32, s * 2.41, 1.33, 0);
    const ccan = texPanel({ w: 256, h: 256, base: '#2f6ea3', planks: 4, grime: 0.3, text: [{ s: 'FRAGILE', size: 40, x: 0.5, y: 0.35, color: '#f1eee4' }, { s: '↑ THIS WAY UP', size: 22, x: 0.5, y: 0.65, color: '#f1eee4', font: 'Arial' }] });
    const crateLabel = panelMat(ccan, 0.8);
    const crate = (w, h, d, x, z, mat) => {
      k.box(mat, w, h, d, x, 1.2 + h / 2, z);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(M.timberDark, 0.08, h + 0.01, 0.08, x + sx * (w / 2 - 0.03), 1.2 + h / 2, z + sz * (d / 2 - 0.03));
      k.box(M.timberDark, w + 0.02, 0.08, 0.08, x, 1.2 + h - 0.04, z + d / 2 - 0.02);
    };
    crate(1.5, 1.2, 1.9, -1.4, 0, blueWood);
    for (const s of [-1, 1]) decal(k, crateLabel, 1.3, 1.0, -1.4, 1.8, s * 0.952 + s * 0.001, s);
    crate(1.2, 0.9, 1.0, 0.3, 0.45, plain);
    crate(1.2, 0.8, 0.85, 0.3, -0.5, blueWood);
    // tarpaulin-covered load
    const tarp = std('#2f3a2c', 0.95);
    const tg = new THREE.BoxGeometry(1.4, 1.1, 1.9, 6, 6, 6);
    const tp = tg.attributes.position;
    for (let i = 0; i < tp.count; i++) { const y = tp.getY(i); if (y > 0) { tp.setX(i, tp.getX(i) * 0.92); tp.setZ(i, tp.getZ(i) * 0.94); } tp.setY(i, y + Math.sin(tp.getX(i) * 6) * 0.02); }
    tg.computeVertexNormals();
    k.geo(tarp, tg, 1.65, 1.76, 0);
    for (const x of [1.25, 2.05]) k.box(std('#c8b48a', 0.9), 0.04, 0.04, 1.95, x, 2.33, 0);
  } else if (type === 'timber') {
    underframe(k);
    for (const x of [-1.4, 1.4]) {
      k.box(B, 0.3, 0.22, 2.3, x, 1.27, 0);
      for (const s of [-1, 1]) k.box(B, 0.1, 1.0, 0.1, x, 1.75, s * 1.1);
    }
    const bc = canvas(256, 256), g = bc.getContext('2d');
    g.fillStyle = '#5a4430'; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(${Math.random() < .5 ? '20,14,8' : '140,120,90'},${0.15 + Math.random() * 0.3})`; g.fillRect(Math.random() * 256, Math.random() * 256, 1 + Math.random() * 3, 20 + Math.random() * 60); }
    const bark = std(0xffffff, 0.95, 0, { map: toTex(bc) });
    const ec = canvas(128, 128), eg = ec.getContext('2d');
    eg.fillStyle = '#c9a06a'; eg.fillRect(0, 0, 128, 128);
    for (let r = 4; r < 64; r += 4 + Math.random() * 3) { eg.strokeStyle = `rgba(120,80,40,${0.3 + Math.random() * 0.3})`; eg.lineWidth = 1.5; eg.beginPath(); eg.arc(64 + Math.random() * 2, 64, r, 0, TAU); eg.stroke(); }
    const endM = std(0xffffff, 0.9, 0, { map: toTex(ec) });
    const logs = [[-0.6, 0.3, 0.3], [0, 0.3, 0.3], [0.6, 0.3, 0.29], [-0.3, 0.82, 0.27], [0.3, 0.82, 0.28], [0, 1.28, 0.24]];
    logs.forEach(([z, y, r], i) => {
      const len = 5.3 + (i % 3) * 0.15;
      const xo = (i % 2 ? 0.1 : -0.1);
      k.cyl(bark, r, r * 1.03, len, xo, 1.38 + y, z, 'x', 12);
      for (const s of [-1, 1]) k.geo(endM, new THREE.CircleGeometry(r * 0.96, 12), xo + s * (len / 2 + 0.005), 1.38 + y, z, 0, s * Math.PI / 2, 0);
    });
    // chains over load
    for (const x of [-1.4, 1.4]) k.box(M.blackMetal, 0.03, 0.03, 1.4, x + 0.12, 2.6, 0, 0, 0, 0);
  }
  const body = k.build();
  const root = new THREE.Group();
  root.add(body);
  const wheels = [];
  for (const x of [-1.5, 1.5]) { const w = makeWheelset(0.46, spokes, x); root.add(w); wheels.push(w); }
  return { root, wheels, len: WAG_LEN, axleHalf: 1.5, hookX: 2.6, bufY: 1.05 };
}
