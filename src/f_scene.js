// ===========================================================================
//  Scenery
// ===========================================================================
const BOARD = { x0: -38, x1: 58, z0: -27, z1: 13 };
const SCENE = { lamps: [], windowMats: [], lampMats: [], levers: [], signs: [] };

// Box with UVs scaled to world size so tiled textures keep their scale
function scaledBox(w, h, d, s = 1) {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv;
  // face order: +x, -x, +y, -y, +z, -z ; 4 verts each
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) {
    const k = f * 4 + i;
    uv.setXY(k, uv.getX(k) * dims[f][0] * s, uv.getY(k) * dims[f][1] * s);
  }
  return g;
}

function signCanvas(lines, w = 512, h = 160, bg = '#f3efe3', fg = '#1b2a3a', border = '#1b2a3a') {
  const c = canvas(w, h), g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  g.strokeStyle = border; g.lineWidth = 8; g.strokeRect(8, 8, w - 16, h - 16);
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  lines.forEach((l, i) => {
    g.font = `bold ${l.size}px Georgia, serif`;
    try { g.letterSpacing = (l.spacing || 2) + 'px'; } catch (e) { }
    g.fillText(l.s, w / 2, h * (lines.length === 1 ? 0.52 : (i === 0 ? 0.38 : 0.72)));
  });
  // enamel chips
  for (let i = 0; i < 10; i++) { g.fillStyle = 'rgba(40,30,20,0.5)'; g.beginPath(); g.arc(Math.random() * w, Math.random() < .5 ? 12 + Math.random() * 6 : h - 14 - Math.random() * 6, 2 + Math.random() * 4, 0, TAU); g.fill(); }
  return c;
}

function addSign(scene, lines, x, z, ry = 0, w = 3.4, h = 1.06, postH = 1.6) {
  const k = new Kit();
  const mat = std(0xffffff, 0.45, 0.05, { map: toTex(signCanvas(lines)) });
  k.geo(mat, new THREE.PlaneGeometry(w, h), 0, postH + h / 2, 0.04);
  k.box(M.black, w + 0.12, h + 0.12, 0.06, 0, postH + h / 2, 0);
  for (const s of [-1, 1]) k.box(M.black, 0.1, postH + h, 0.1, s * w * 0.35, (postH + h) / 2, -0.06);
  const g = k.build();
  g.position.set(x, 0, z); g.rotation.y = ry;
  scene.add(g);
  return g;
}

function buildBufferStop(scene, r, u, facing) {
  // facing: +1 => stops vehicles travelling +u (siding ends), -1 => headshunt end
  const p = worldAt(r, u);
  const k = new Kit();
  const beamC = canvas(256, 64), g = beamC.getContext('2d');
  for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#f0ece0' : '#b0201a'; g.beginPath(); g.moveTo(i * 40 - 20, 64); g.lineTo(i * 40 + 20, 0); g.lineTo(i * 40 + 60, 0); g.lineTo(i * 40 + 20, 64); g.fill(); }
  const beamMat = std(0xffffff, 0.6, 0, { map: toTex(beamC) });
  const by = RAIL_Y + 1.05;
  k.box(beamMat, 0.35, 0.45, 2.9, 0.35, by, 0);
  for (const z of [-0.85, 0.85]) {
    k.cyl(M.black, 0.15, 0.15, 0.3, 0.05, by, z, 'x', 12);
    k.cyl(M.steel, 0.22, 0.22, 0.05, -0.1, by, z, 'x', 16);
  }
  // rail-built frame
  for (const z of [-GAUGE / 2 - 0.035, GAUGE / 2 + 0.035]) {
    k.box(M.rust, 0.09, 1.3, 0.09, 0.45, RAIL_Y + 0.62, z, 0, 0, 0);
    k.box(M.rust, 0.09, 2.2, 0.09, 1.2, RAIL_Y + 0.65, z, 0, 0, 0.62);
    k.box(M.rust, 1.6, 0.09, 0.09, 1.0, RAIL_Y + 0.05, z);
  }
  k.box(M.timberDark, 1.6, 0.4, 3.2, 1.2, 0.25, 0);
  // lamp
  k.box(M.black, 0.08, 0.5, 0.08, 0.35, by + 0.48, 0);
  k.box(M.black, 0.26, 0.3, 0.26, 0.35, by + 0.85, 0);
  const g2 = k.build();
  const lampLens = new THREE.MeshStandardMaterial({ color: 0x661010, emissive: 0xff2010, emissiveIntensity: 0.4 });
  const lens = new THREE.Mesh(new THREE.CircleGeometry(0.08, 12), lampLens);
  lens.position.set(0.21, by + 0.85, 0); lens.rotation.y = -Math.PI / 2;
  g2.add(lens);
  SCENE.lampMats.push({ m: lampLens, day: 0.4, night: 3.0 });
  g2.position.set(p.x, 0, p.z);
  g2.rotation.y = p.h + (facing > 0 ? 0 : Math.PI);
  scene.add(g2);
}

// --------------------------------------------------------------------------
//  Ground frame levers for the points
// --------------------------------------------------------------------------
function buildLever(scene, j, x, z, label) {
  const grp = new THREE.Group(); grp.position.set(x, 0, z);
  const k = new Kit();
  k.box(M.timberDark, 1.6, 0.3, 0.8, 0, 0.15, 0);
  k.box(M.black, 1.2, 0.25, 0.2, 0, 0.42, 0);
  const plate = std(0xffffff, 0.5, 0.1, { map: toTex(signCanvas([{ s: label, size: 120 }], 160, 160, '#1d3348', '#f3efe3', '#f3efe3')) });
  k.geo(plate, new THREE.PlaneGeometry(0.5, 0.5), 0, 0.5, 0.42);
  k.box(M.black, 0.56, 0.56, 0.04, 0, 0.5, 0.4);
  grp.add(k.build());
  const lever = new THREE.Group(); lever.position.set(0, 0.45, 0);
  const lk = new Kit();
  lk.box(M.black, 0.08, 1.5, 0.08, 0, 0.75, 0);
  lk.box(M.white, 0.1, 0.25, 0.1, 0, 1.45, 0);
  lk.cyl(M.steel, 0.025, 0.025, 0.3, 0.07, 1.2, 0, 'y', 6);
  lever.add(lk.build());
  grp.add(lever);
  // point indicator: disc on a post
  const ind = new THREE.Group(); ind.position.set(0.95, 0, -0.1);
  const ik = new Kit();
  ik.box(M.black, 0.07, 1.6, 0.07, 0, 0.8, 0);
  ind.add(ik.build());
  const discC = canvas(128, 128), dg = discC.getContext('2d');
  dg.fillStyle = '#f2efe6'; dg.beginPath(); dg.arc(64, 64, 62, 0, TAU); dg.fill();
  dg.fillStyle = '#b3241c'; dg.beginPath(); dg.arc(64, 64, 50, 0, TAU); dg.fill();
  dg.fillStyle = '#f2efe6'; dg.fillRect(14, 54, 100, 20);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(0.32, 24), new THREE.MeshStandardMaterial({ map: toTex(discC), side: THREE.DoubleSide, roughness: 0.5 }));
  disc.position.y = 1.7; disc.castShadow = true;
  ind.add(disc);
  grp.add(ind);
  // glowing selection ring
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.25, 0.06, 8, 40), new THREE.MeshBasicMaterial({ color: 0xffd36b, transparent: true, opacity: 0 }));
  ring.rotation.x = Math.PI / 2; ring.position.y = 0.08;
  grp.add(ring);
  const hit = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.4, 1.8), new THREE.MeshBasicMaterial({ visible: false }));
  hit.position.y = 1.0; hit.userData = { kind: 'lever', j };
  grp.add(hit);
  grp.traverse(o => { if (o.isMesh && o !== hit) o.castShadow = true; });
  scene.add(grp);
  const L = { j, grp, lever, disc, ring, hit, angle: -0.45 };
  SCENE.levers[j] = L;
  return L;
}

function addRodding(scene, x0, z0, x1, z1) {
  const len = Math.hypot(x1 - x0, z1 - z0);
  const m = new THREE.Mesh(new THREE.BoxGeometry(len, 0.05, 0.05), M.rust);
  m.position.set((x0 + x1) / 2, 0.3, (z0 + z1) / 2);
  m.rotation.y = -Math.atan2(z1 - z0, x1 - x0);
  m.castShadow = true;
  scene.add(m);
}

// --------------------------------------------------------------------------
//  Ground texture painted from the track plan
// --------------------------------------------------------------------------
function buildGround(scene) {
  const W = BOARD.x1 - BOARD.x0, D = BOARD.z1 - BOARD.z0;
  const ppu = 18;
  const cw = Math.round(W * ppu), ch = Math.round(D * ppu);
  const c = canvas(cw, ch), g = c.getContext('2d');
  const toPx = (x, z) => [(x - BOARD.x0) * ppu, (z - BOARD.z0) * ppu];
  // yard mask: cinder area around tracks + building aprons
  const mask = canvas(cw, ch), mg = mask.getContext('2d');
  mg.fillStyle = '#000'; mg.fillRect(0, 0, cw, ch);
  mg.strokeStyle = '#fff'; mg.lineCap = 'round'; mg.lineJoin = 'round';
  mg.filter = 'blur(14px)';
  for (const pc of trackPieces()) {
    mg.lineWidth = 7.5 * ppu;
    mg.beginPath();
    for (let u = pc.a; u <= pc.b; u += 0.5) { const p = worldAt(pc.r, u); const q = toPx(p.x, p.z); if (u === pc.a) mg.moveTo(...q); else mg.lineTo(...q); }
    mg.stroke();
  }
  mg.fillStyle = '#fff';
  const rect = (x0, z0, x1, z1) => { const a = toPx(x0, z0), b = toPx(x1, z1); mg.fillRect(a[0], a[1], b[0] - a[0], b[1] - a[1]); };
  rect(4, -24, 40, -10);   // goods yard apron
  rect(-30, -15, -8, -6);  // oil depot
  rect(20, 2, 44, 8);      // coal staithes
  mg.filter = 'none';
  const md = mg.getImageData(0, 0, cw, ch).data;
  const img = g.createImageData(cw, ch);
  const d = img.data;
  const nz2 = makeNoise(99);
  for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
    const i = (y * cw + x) * 4;
    const wx = x / ppu, wz = y / ppu;
    const n1 = noise(wx * 0.35, wz * 0.35, 4), n2 = nz2(wx * 2.2, wz * 2.2, 3), n3 = noise(wx * 9, wz * 9, 2);
    const yard = md[i] / 255;
    // grass
    let gr = [70 + 50 * n1 + 25 * n3, 92 + 55 * n1 + 20 * n2, 42 + 25 * n2];
    if (n2 > 0.62) gr = [gr[0] * 1.15 + 20, gr[1] * 1.05 + 10, gr[2]];        // dry patches
    if (n1 < 0.35) gr = [gr[0] * 0.8, gr[1] * 0.9, gr[2] * 0.8];
    // cinders / ash yard
    const cv = 52 + 40 * n2 + 30 * n3;
    let cy = [cv * 1.02, cv * 0.97, cv * 0.9];
    if (n1 > 0.6) cy = [cy[0] * 1.25 + 10, cy[1] * 1.15 + 4, cy[2]];   // earthy
    const t = clamp((yard - 0.35 + (n2 - 0.5) * 0.5) * 2.4, 0, 1);
    d[i] = lerp(gr[0], cy[0], t); d[i + 1] = lerp(gr[1], cy[1], t); d[i + 2] = lerp(gr[2], cy[2], t); d[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  // oil stains & puddles near tracks
  for (let i = 0; i < 70; i++) {
    const pc = trackPieces()[(Math.random() * 5) | 0];
    const p = worldAt(pc.r, rr(pc.a, pc.b));
    const [px, py] = toPx(p.x + rr(-3, 3), p.z + rr(-3, 3));
    const grd = g.createRadialGradient(px, py, 0, px, py, rr(6, 30));
    grd.addColorStop(0, 'rgba(15,12,10,0.35)'); grd.addColorStop(1, 'rgba(15,12,10,0)');
    g.fillStyle = grd; g.fillRect(px - 40, py - 40, 80, 80);
  }
  // road along the front
  g.save();
  const r0 = toPx(BOARD.x0, 8.2), r1 = toPx(BOARD.x1, 12.2);
  const rg = g.createLinearGradient(0, r0[1], 0, r1[1]);
  rg.addColorStop(0, 'rgba(120,105,80,0)'); rg.addColorStop(0.15, 'rgba(128,112,86,0.95)'); rg.addColorStop(0.85, 'rgba(118,104,80,0.95)'); rg.addColorStop(1, 'rgba(120,105,80,0)');
  g.fillStyle = rg; g.fillRect(0, r0[1], cw, r1[1] - r0[1]);
  g.strokeStyle = 'rgba(70,58,44,0.35)'; g.lineWidth = 7;
  for (const zz of [9.4, 10.9]) { const a = toPx(0, zz); g.beginPath(); g.moveTo(0, a[1]); for (let x = 0; x < cw; x += 30) g.lineTo(x, a[1] + Math.sin(x * 0.01) * 4); g.stroke(); }
  // track to the yard gate
  const gA = toPx(20, 8.5), gB = toPx(26, 2.5);
  g.strokeStyle = 'rgba(110,96,72,0.8)'; g.lineWidth = 4 * ppu; g.beginPath(); g.moveTo(...gA); g.lineTo(...gB); g.stroke();
  g.restore();
  speckle(g, cw, ch, 40000, ['rgba(0,0,0,0.12)', 'rgba(255,255,240,0.07)', 'rgba(60,80,30,0.12)'], [1, 2]);
  const tex = toTex(c);
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  const geo = new THREE.PlaneGeometry(W, D, 1, 1);
  geo.rotateX(-Math.PI / 2);
  const mat = std(0xffffff, 0.97, 0, { map: tex });
  const ground = new THREE.Mesh(geo, mat);
  ground.position.set((BOARD.x0 + BOARD.x1) / 2, 0, (BOARD.z0 + BOARD.z1) / 2);
  ground.receiveShadow = true;
  scene.add(ground);
  SCENE.yardMask = { data: md, cw, ch, toPx };
  return ground;
}

function isYard(x, z) {
  const Y = SCENE.yardMask; const [px, py] = Y.toPx(x, z);
  if (px < 0 || py < 0 || px >= Y.cw || py >= Y.ch) return 1;
  return Y.data[((py | 0) * Y.cw + (px | 0)) * 4] / 255;
}

// grass tufts
function buildGrass(scene) {
  const c = canvas(128, 128), g = c.getContext('2d');
  for (let i = 0; i < 70; i++) {
    const x = 64 + rr(-40, 40), h = rr(50, 120);
    g.strokeStyle = `rgb(${rr(60, 120) | 0},${rr(100, 150) | 0},${rr(40, 70) | 0})`;
    g.lineWidth = rr(1.5, 3.5);
    g.beginPath(); g.moveTo(x, 128); g.quadraticCurveTo(x + rr(-10, 10), 128 - h / 2, x + rr(-25, 25), 128 - h); g.stroke();
  }
  const mat = new THREE.MeshStandardMaterial({ map: toTex(c), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 1 });
  const g1 = new THREE.PlaneGeometry(1, 1); g1.translate(0, 0.5, 0);
  const g2 = g1.clone(); g2.rotateY(Math.PI / 2);
  const geo = mergeGeometries([g1, g2]);
  const N = 1500;
  const inst = new THREE.InstancedMesh(geo, mat, N);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), col = new THREE.Color();
  let n = 0, tries = 0;
  while (n < N && tries++ < 40000) {
    const x = rr(BOARD.x0 + 0.5, BOARD.x1 - 0.5), z = rr(BOARD.z0 + 0.5, BOARD.z1 - 0.5);
    const y = isYard(x, z);
    if (z > 8 && z < 12.2) continue;
    if (y > 0.35 && rand() > 0.04) continue;
    const s = rr(0.25, 0.7) * (y > 0.35 ? 0.6 : 1);
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rr(0, TAU));
    m4.compose(new THREE.Vector3(x, 0, z), q, new THREE.Vector3(s * 1.2, s, s * 1.2));
    inst.setMatrixAt(n, m4);
    col.setHSL(rr(0.2, 0.28), rr(0.35, 0.55), rr(0.35, 0.55));
    inst.setColorAt(n, col);
    n++;
  }
  inst.count = n;
  inst.receiveShadow = true;
  scene.add(inst);
}

// --------------------------------------------------------------------------
//  Trees: low-poly clustered foliage
// --------------------------------------------------------------------------
function buildTrees(scene, spots) {
  const k = new Kit();
  const leafMats = [std(0x3e6a2c, 0.9, 0, { flatShading: true }), std(0x4f7a32, 0.9, 0, { flatShading: true }), std(0x2f5a2a, 0.9, 0, { flatShading: true })];
  const bark = std(0x4a3a2c, 0.95);
  for (const [x, z, s, type] of spots) {
    const h = 3.2 * s;
    if (type === 'conifer') {
      k.cyl(bark, 0.12 * s, 0.22 * s, h * 0.5, x, h * 0.25, z, 'y', 6);
      for (let i = 0; i < 4; i++) {
        const cg = new THREE.ConeGeometry((1.9 - i * 0.38) * s, 1.9 * s, 8, 1);
        jitter(cg, 0.12 * s);
        k.geo(leafMats[2], cg, x, h * 0.4 + i * 1.05 * s, z, 0, rr(0, 3), 0);
      }
    } else {
      k.cyl(bark, 0.16 * s, 0.3 * s, h, x, h / 2, z, 'y', 7);
      for (let i = 0; i < 3; i++) k.cyl(bark, 0.05 * s, 0.1 * s, 1.6 * s, x + rr(-.4, .4) * s, h * 0.85, z + rr(-.4, .4) * s, 'y', 5);
      const nb = 5 + ((rand() * 4) | 0);
      for (let i = 0; i < nb; i++) {
        const r = rr(1.1, 1.8) * s;
        const ig = new THREE.IcosahedronGeometry(r, 1);
        jitter(ig, 0.25 * r);
        const a = rr(0, TAU), d = rr(0.3, 1.4) * s;
        k.geo(leafMats[(rand() * 2) | 0], ig, x + Math.cos(a) * d, h + rr(0, 1.8) * s, z + Math.sin(a) * d);
      }
    }
  }
  scene.add(k.build());
}
function jitter(g, amt) {
  g.deleteAttribute('normal');
  const merged = mergeVerticesSimple(g);
  const p = merged.attributes.position;
  for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + rr(-amt, amt), p.getY(i) + rr(-amt, amt), p.getZ(i) + rr(-amt, amt));
  merged.computeVertexNormals();
  g.copy(merged.toNonIndexed());
  g.computeVertexNormals();
}
function mergeVerticesSimple(g) {
  // weld by position so jitter keeps the surface closed
  const p = g.attributes.position, map = new Map(), idx = [], pos = [];
  const src = g.index ? g.index.array : null;
  const count = src ? src.length : p.count;
  for (let i = 0; i < count; i++) {
    const vi = src ? src[i] : i;
    const key = `${p.getX(vi).toFixed(3)},${p.getY(vi).toFixed(3)},${p.getZ(vi).toFixed(3)}`;
    let id = map.get(key);
    if (id === undefined) { id = pos.length / 3; map.set(key, id); pos.push(p.getX(vi), p.getY(vi), p.getZ(vi)); }
    idx.push(id);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setIndex(idx);
  return out;
}

// --------------------------------------------------------------------------
//  Buildings & props
// --------------------------------------------------------------------------
function buildGoodsShed(k, x, z) {
  // brick goods warehouse, long side facing the tracks (south, +z)
  const W = 24, D = 8, H = 6.5;
  const brick = std(0xffffff, 0.92, 0, { map: toTex(texBrick([150, 72, 52]), [1, 1]) });
  brick.map.repeat.set(0.22, 0.22);
  const slate = std(0xffffff, 0.8, 0.05, { map: toTex(texSlate()) }); slate.map.repeat.set(0.25, 0.25);
  const stone = std(0xb9b09c, 0.9);
  k.geo(brick, scaledBox(W, H, D), x, H / 2, z);
  k.box(stone, W + 0.3, 0.3, D + 0.3, x, 0.15, z);
  k.box(stone, W + 0.3, 0.25, D + 0.3, x, H - 0.1, z);
  // pitched roof
  const pitch = 0.5, half = D / 2 + 0.5, rl = half / Math.cos(pitch);
  for (const s of [-1, 1]) k.geo(slate, scaledBox(W + 1, 0.2, rl), x, H + Math.sin(pitch) * rl / 2, z + s * (half - Math.cos(pitch) * rl / 2), s * pitch, 0, 0);
  const gable = [[-D / 2, H], [D / 2, H], [0, H + Math.tan(pitch) * D / 2]];
  for (const s of [-1, 1]) k.geo(brick, extrudeShape(gable, 0.3), x + s * (W / 2 - 0.15), 0, z, 0, Math.PI / 2, 0);
  k.box(M.black, W + 1, 0.15, 0.25, x, H + Math.tan(pitch) * (D / 2 + 0.5) + 0.05, z);
  // doors & windows on the track face
  const door = std(0xffffff, 0.8, 0, { map: toTex(texWood('#3e5a3a', 0, 256, 256)) });
  for (const dx of [-7, 0, 7]) {
    k.box(door, 3.0, 3.6, 0.2, x + dx, 1.8 + 1.0, z + D / 2 + 0.02);
    k.box(stone, 3.6, 0.35, 0.35, x + dx, 4.8, z + D / 2 + 0.05);
  }
  for (const dx of [-10.5, -3.5, 3.5, 10.5]) {
    const wx = x + dx, wz = z + D / 2 + 0.06;
    k.box(stone, 1.7, 0.2, 0.3, wx, 2.9, wz);
    k.box(stone, 1.7, 0.3, 0.3, wx, 5.25, wz);
    k.geo(SCENE.winMat, new THREE.PlaneGeometry(1.4, 2.2), wx, 4.0, wz + 0.02);
    for (let i = -1; i <= 1; i++) k.box(M.white, 0.05, 2.2, 0.05, wx + i * 0.45, 4.0, wz + 0.06);
    for (let j = -1; j <= 1; j += 2) k.box(M.white, 1.4, 0.05, 0.05, wx, 4.0 + j * 0.37, wz + 0.06);
  }
  // sign
  const sc = signCanvas([{ s: 'NOOK VALLEY RAILWAY', size: 46, spacing: 4 }, { s: 'GOODS  WAREHOUSE', size: 54, spacing: 6 }], 1024, 200, '#1d3348', '#efe6cf', '#c9a14a');
  const signM = std(0xffffff, 0.5, 0.1, { map: toTex(sc) });
  k.geo(signM, new THREE.PlaneGeometry(10, 1.95), x, H - 0.65, z + D / 2 + 0.08);
  // canopy over loading bank
  const corr = std(0xffffff, 0.55, 0.5, { map: toTex(texCorrugated('#7d8380', 0.6)) });
  corr.map.repeat.set(4, 1);
  k.box(corr, W - 2, 0.08, 3.4, x, 5.1, z + D / 2 + 1.6, -0.12, 0, 0);
  for (const dx of [-10, -5, 0, 5, 10]) k.box(M.green, 0.15, 3.2, 0.15, x + dx, 3.5, z + D / 2 + 3.0);
  for (const dx of [-10, -5, 0, 5, 10]) k.box(M.green, 0.12, 0.12, 3.2, x + dx, 4.95, z + D / 2 + 1.6, -0.12, 0, 0);
  // chimney stack
  k.geo(brick, scaledBox(1.0, 3.0, 1.0), x - 8, H + 2.6, z - 1.5);
  k.cyl(std(0x8a4a33, 0.9), 0.18, 0.18, 0.5, x - 8.2, H + 4.3, z - 1.5, 'y', 8);
}

function buildLoadingBank(k, x0, x1, zEdge, zBack) {
  const h = 1.05;
  const stone = std(0xffffff, 0.9, 0, { map: toTex(texBrick([120, 112, 100])) }); stone.map.repeat.set(0.4, 0.4);
  const top = std(0x8f877a, 0.95);
  const w = x1 - x0, d = zEdge - zBack;
  k.geo(stone, scaledBox(w, h, d), (x0 + x1) / 2, h / 2, (zEdge + zBack) / 2);
  k.box(std(0xd8d2c2, 0.8), w, 0.08, 0.4, (x0 + x1) / 2, h + 0.04, zEdge - 0.2);
  k.box(top, w - 0.01, 0.05, d - 0.4, (x0 + x1) / 2, h + 0.02, (zEdge + zBack) / 2 - 0.2);
}

function propBarrel(k, x, z, y = 0, mat) {
  k.cyl(mat, 0.32, 0.32, 0.9, x, y + 0.45, z, 'y', 14);
  for (const yy of [0.15, 0.75]) k.cyl(M.blackMetal, 0.335, 0.335, 0.06, x, y + yy, z, 'y', 14);
}
function propCrate(k, x, z, y = 0, s = 1, rot = 0) {
  k.box(M.timber, 0.9 * s, 0.8 * s, 0.9 * s, x, y + 0.4 * s, z, 0, rot, 0);
}

function buildOilDepot(k, x, z) {
  const tc = canvas(1024, 256), g = tc.getContext('2d');
  g.fillStyle = '#d9cfa8'; g.fillRect(0, 0, 1024, 256);
  for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(60,40,20,${Math.random() * 0.05})`; g.fillRect(Math.random() * 1024, Math.random() * 256, 2 + Math.random() * 6, 30 + Math.random() * 100); }
  g.fillStyle = '#9b1d1d'; g.font = 'bold 64px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('ASHCOMBE OIL', 256, 128); g.fillText('ASHCOMBE OIL', 768, 128);
  for (let y = 40; y < 256; y += 54) { g.fillStyle = 'rgba(70,55,30,0.35)'; g.fillRect(0, y, 1024, 2); }
  const tankM = std(0xffffff, 0.6, 0.15, { map: toTex(tc) });
  const capM = std(0xc9bf98, 0.6, 0.15);
  for (const [dx, r, h] of [[0, 2.6, 5.2], [6.5, 2.2, 4.4]]) {
    const cg = new THREE.CylinderGeometry(r, r, h, 36, 1, true);
    k.geo(tankM, cg, x + dx, h / 2 + 0.4, z);
    k.lathe(capM, [[r, 0], [r * 0.7, 0.35], [0.3, 0.55], [0, 0.56]], x + dx, h + 0.4, z, 'y', 36);
    k.cyl(M.concrete, r + 0.3, r + 0.3, 0.4, x + dx, 0.2, z, 'y', 36);
    // ladder
    for (const s of [-0.22, 0.22]) k.box(M.black, 0.05, h, 0.05, x + dx + s, h / 2 + 0.4, z + r + 0.18);
    for (let y = 0.6; y < h; y += 0.35) k.box(M.black, 0.45, 0.04, 0.04, x + dx, y + 0.4, z + r + 0.18);
  }
  // bund wall
  const bund = std(0xffffff, 0.9, 0, { map: toTex(texBrick([128, 120, 108])) }); bund.map.repeat.set(0.5, 0.5);
  const bx0 = x - 3.6, bx1 = x + 9.4, bz0 = z - 3.4, bz1 = z + 3.4;
  k.geo(bund, scaledBox(bx1 - bx0, 0.8, 0.3), (bx0 + bx1) / 2, 0.4, bz1);
  k.geo(bund, scaledBox(bx1 - bx0, 0.8, 0.3), (bx0 + bx1) / 2, 0.4, bz0);
  k.geo(bund, scaledBox(0.3, 0.8, bz1 - bz0), bx0, 0.4, (bz0 + bz1) / 2);
  k.geo(bund, scaledBox(0.3, 0.8, bz1 - bz0), bx1, 0.4, (bz0 + bz1) / 2);
  // pipework to the siding
  k.cyl(M.blackMetal, 0.12, 0.12, 9, x + 3.2, 0.6, z + 5.0, 'z', 8);
  k.cyl(M.blackMetal, 0.12, 0.12, 6.5, x + 3.2 + 3.2, 0.6, z + 9.5, 'x', 8);
  // pump hut
  const corr = std(0xffffff, 0.6, 0.4, { map: toTex(texCorrugated('#5e6a5f', 0.8)) }); corr.map.repeat.set(2, 1);
  k.geo(corr, scaledBox(2.4, 2.4, 2.0, 0.6), x + 11.5, 1.2, z + 1.5);
  k.box(M.black, 2.7, 0.1, 2.3, x + 11.5, 2.45, z + 1.5, 0.08, 0, 0);
  k.box(door2(), 0.8, 1.8, 0.05, x + 11.5, 0.9, z + 2.52);
  for (let i = 0; i < 6; i++) propBarrel(k, x + 13.3 + (i % 3) * 0.7, z + 3.6 + Math.floor(i / 3) * 0.7, 0, i % 2 ? M.red : std(0x2c4a6a, 0.6, 0.3));
}
let _door2 = null;
function door2() { return _door2 || (_door2 = std(0xffffff, 0.8, 0, { map: toTex(texWood('#5a3a2a', 0)) })); }

function buildWaterTower(k, x, z) {
  const brick = std(0xffffff, 0.92, 0, { map: toTex(texBrick([140, 68, 48])) }); brick.map.repeat.set(0.3, 0.3);
  k.geo(brick, scaledBox(4.2, 4.2, 4.2), x, 2.1, z);
  k.box(M.concrete, 4.6, 0.3, 4.6, x, 4.35, z);
  const tk = canvas(256, 128), g = tk.getContext('2d');
  g.fillStyle = '#26282a'; g.fillRect(0, 0, 256, 128);
  for (let x2 = 0; x2 < 256; x2 += 64) { g.fillStyle = 'rgba(255,255,255,0.08)'; g.fillRect(x2, 0, 3, 128); }
  for (let y = 0; y < 128; y += 42) { g.fillStyle = 'rgba(255,255,255,0.08)'; g.fillRect(0, y, 256, 3); }
  g.fillStyle = 'rgba(0,0,0,0.6)'; for (let x2 = 4; x2 < 256; x2 += 8) for (let y = 4; y < 128; y += 42) g.fillRect(x2, y, 2, 2);
  for (let i = 0; i < 30; i++) { const gx = Math.random() * 256; const gr = g.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, 'rgba(120,60,20,0.4)'); gr.addColorStop(1, 'rgba(120,60,20,0)'); g.fillStyle = gr; g.fillRect(gx, 0, 3 + Math.random() * 8, 128); }
  const tm = std(0xffffff, 0.55, 0.5, { map: toTex(tk) });
  k.geo(tm, scaledBox(4.8, 2.4, 4.8, 0.2), x, 5.7, z);
  k.box(M.blackMetal, 4.9, 0.12, 4.9, x, 6.92, z);
  // doors
  k.box(door2(), 1.2, 2.2, 0.08, x, 1.1, z + 2.12);
  // water crane next to the headshunt
}
function buildWaterCrane(k, x, z) {
  k.cyl(M.blackMetal, 0.3, 0.4, 0.4, x, 0.2, z, 'y', 14);
  k.cyl(M.blackMetal, 0.17, 0.2, 3.4, x, 2.0, z, 'y', 12);
  k.lathe(M.blackMetal, [[0.25, 0], [0.18, 0.3], [0.1, 0.4], [0, 0.42]], x, 3.7, z, 'y', 12);
  k.cyl(M.blackMetal, 0.13, 0.13, 2.2, x, 3.5, z - 1.0, 'z', 10);
  k.cyl(M.black, 0.1, 0.07, 1.3, x, 2.85, z - 2.1, 'y', 8);
  k.cyl(M.red, 0.05, 0.05, 0.9, x + 0.3, 3.5, z, 'x', 6);
}

function buildStaithes(k, x0, z0) {
  const conc = std(0xffffff, 0.92, 0, { map: toTex(texBrick([128, 122, 112])) }); conc.map.repeat.set(0.4, 0.4);
  const bays = 4, bw = 4.4;
  for (let i = 0; i <= bays; i++) k.geo(conc, scaledBox(0.35, 1.1, 4.2), x0 + i * bw, 0.55, z0 + 2.1);
  k.geo(conc, scaledBox(bays * bw + 0.35, 1.4, 0.35), x0 + bays * bw / 2, 0.7, z0 + 4.2);
  for (let i = 0; i < bays; i++) {
    const hg = new THREE.PlaneGeometry(bw - 0.4, 4.0, 18, 18);
    hg.rotateX(-Math.PI / 2);
    const p = hg.attributes.position;
    const hh = rr(1.0, 1.7);
    for (let j = 0; j < p.count; j++) { const x = p.getX(j), zz = p.getZ(j); const e = Math.max(0, 1 - Math.hypot(x / ((bw - 0.2) / 2), (zz - 0.9) / 3.0)); p.setY(j, hh * Math.pow(e, 0.6) + 0.08 * Math.random() * e); }
    hg.computeVertexNormals();
    k.geo(i % 2 ? std(0x1b1b1e, 0.35, 0.2) : std(0x3a332c, 0.85), hg, x0 + i * bw + bw / 2, 0.02, z0 + 2.0);
  }
  // sacks & weighing machine
  const sack = std(0x8a7656, 0.95);
  for (let i = 0; i < 7; i++) k.geo(sack, new THREE.SphereGeometry(0.33, 8, 6), x0 + bays * bw + 1.2 + (i % 3) * 0.55, 0.28 + Math.floor(i / 3) * 0.4, z0 + 1.2 + (i % 2) * 0.3, 0, 0, 0, 1, 0.75, 0.8);
  k.box(M.green, 0.8, 1.0, 0.6, x0 + bays * bw + 1.6, 0.5, z0 + 3.4);
}

function buildLampPost(scene, k, x, z) {
  k.lathe(M.green, [[0.22, 0], [0.18, 0.15], [0.12, 0.6], [0.08, 0.8]], x, 0, z, 'y', 12);
  k.cyl(M.green, 0.07, 0.08, 4.6, x, 3.1, z, 'y', 8);
  k.box(M.green, 0.7, 0.05, 0.05, x, 5.0, z);
  k.lathe(M.green, [[0.28, 0], [0.32, 0.05], [0.18, 0.3], [0.04, 0.42], [0, 0.45]], x, 5.85, z, 'y', 4);
  k.cyl(M.green, 0.12, 0.16, 0.12, x, 5.4, z, 'y', 4);
  const glow = SCENE.lampGlass;
  k.geo(glow, new THREE.CylinderGeometry(0.27, 0.18, 0.5, 4, 1, true), x, 5.6, z, 0, Math.PI / 4, 0);
  SCENE.lamps.push(new THREE.Vector3(x, 5.6, z));
}

function buildTelegraph(scene, k, xs, z) {
  const pole = std(0x5c4632, 0.95);
  const tops = [];
  for (const x of xs) {
    k.cyl(pole, 0.11, 0.15, 7.2, x, 3.6, z, 'y', 7);
    k.box(pole, 0.12, 0.12, 1.8, x, 6.7, z);
    for (const dz of [-0.7, -0.25, 0.25, 0.7]) { k.cyl(M.white, 0.05, 0.05, 0.16, x, 6.84, z + dz, 'y', 6); tops.push([x, z + dz]); }
  }
  const wireMat = new THREE.LineBasicMaterial({ color: 0x1a1a1a });
  for (const dz of [-0.7, -0.25, 0.25, 0.7]) {
    for (let i = 0; i < xs.length - 1; i++) {
      const pts = [];
      for (let t = 0; t <= 1; t += 0.1) pts.push(new THREE.Vector3(lerp(xs[i], xs[i + 1], t), 6.92 - 0.45 * Math.sin(t * Math.PI), z + dz));
      scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), wireMat));
    }
  }
}

function buildFence(k, x0, x1, z) {
  const wood = std(0x6c5a46, 0.95);
  for (let x = x0; x <= x1; x += 2.4) k.box(wood, 0.14, 1.5, 0.14, x, 0.75, z);
  for (const y of [0.45, 1.15]) k.box(wood, x1 - x0, 0.12, 0.06, (x0 + x1) / 2, y, z + 0.08);
}

// --------------------------------------------------------------------------
//  Baseboard, fascia, backscene
// --------------------------------------------------------------------------
function buildBaseboard(scene) {
  const { x0, x1, z0, z1 } = BOARD;
  const W = x1 - x0, D = z1 - z0;
  const fasc = canvas(1024, 128), g = fasc.getContext('2d');
  g.fillStyle = '#20352a'; g.fillRect(0, 0, 1024, 128);
  for (let i = 0; i < 200; i++) { g.fillStyle = `rgba(255,255,255,${Math.random() * 0.025})`; g.fillRect(Math.random() * 1024, Math.random() * 128, 40 + Math.random() * 200, 1); }
  g.fillStyle = '#c9a14a'; g.fillRect(0, 6, 1024, 3); g.fillRect(0, 119, 1024, 3);
  const fm = std(0xffffff, 0.45, 0.1, { map: toTex(fasc) });
  fm.map.repeat.set(3, 1);
  const k = new Kit();
  const T = 2.4;
  k.geo(fm, scaledBox(W + 0.4, T, 0.3, 0.06), (x0 + x1) / 2, -T / 2 + 0.05, z1 + 0.15);
  k.geo(fm, scaledBox(0.3, T, D + 0.6, 0.06), x0 - 0.15, -T / 2 + 0.05, (z0 + z1) / 2);
  k.geo(fm, scaledBox(0.3, T, D + 0.6, 0.06), x1 + 0.15, -T / 2 + 0.05, (z0 + z1) / 2);
  k.box(std(0x2a2018, 0.8), W, T - 0.2, D, (x0 + x1) / 2, -T / 2, (z0 + z1) / 2);
  // brass name plaque
  const pc = canvas(1024, 160), pg = pc.getContext('2d');
  const gr = pg.createLinearGradient(0, 0, 0, 160);
  gr.addColorStop(0, '#f3d98a'); gr.addColorStop(0.5, '#c99c3e'); gr.addColorStop(1, '#8c6420');
  pg.fillStyle = gr; pg.fillRect(0, 0, 1024, 160);
  pg.strokeStyle = '#5b3f12'; pg.lineWidth = 6; pg.strokeRect(10, 10, 1004, 140);
  pg.fillStyle = '#2b1d08'; pg.font = 'bold 70px Georgia, serif'; pg.textAlign = 'center'; pg.textBaseline = 'middle';
  try { pg.letterSpacing = '10px'; } catch (e) { }
  pg.fillText('INGLENOOK SIDINGS', 512, 84);
  const plaque = new THREE.Mesh(new THREE.PlaneGeometry(14, 2.2), std(0xffffff, 0.3, 0.85, { map: toTex(pc) }));
  plaque.position.set(10, -1.15, z1 + 0.32);
  scene.add(plaque);
  const board = k.build();
  scene.add(board);

  // 360° painted panorama around the layout
  const bw = 4096, bh = 1024, HOR = 780;
  const bc = canvas(bw, bh), b = bc.getContext('2d');
  const sky = b.createLinearGradient(0, 0, 0, HOR);
  sky.addColorStop(0, '#5b8fc4'); sky.addColorStop(0.6, '#a9c9e2'); sky.addColorStop(1, '#e6e4d4');
  b.fillStyle = sky; b.fillRect(0, 0, bw, HOR + 40);
  for (let i = 0; i < 90; i++) {
    const cx = Math.random() * bw, cy = 120 + Math.random() * 380, s = 30 + Math.random() * 80 * (cy / 400);
    for (let j = 0; j < 8; j++) {
      const gx = cx + (Math.random() - 0.5) * s * 3, gy = cy + (Math.random() - 0.5) * s * 0.45;
      const gg = b.createRadialGradient(gx, gy, 0, gx, gy, s);
      gg.addColorStop(0, 'rgba(255,255,255,0.5)'); gg.addColorStop(0.6, 'rgba(250,250,255,0.25)'); gg.addColorStop(1, 'rgba(255,255,255,0)');
      b.fillStyle = gg; b.fillRect(gx - s, gy - s, s * 2, s * 2);
    }
  }
  const layers = [['#a3b6bc', HOR - 60, 70, 0.002], ['#86a08c', HOR - 25, 55, 0.004], ['#6a8a5a', HOR + 5, 40, 0.007]];
  layers.forEach(([col, base, amp, f], li) => {
    b.fillStyle = col; b.beginPath(); b.moveTo(0, bh);
    for (let x = 0; x <= bw; x += 8) b.lineTo(x, base - amp * noise(x * f + li * 50, li * 3.3, 4) * 1.6 + amp * 0.4);
    b.lineTo(bw, bh); b.fill();
    if (li >= 1) for (let i = 0; i < 700; i++) {
      const x = Math.random() * bw; const y = base - amp * noise(x * f + li * 50, li * 3.3, 4) * 1.6 + amp * 0.4 + 4 + Math.random() * 60;
      b.fillStyle = `rgba(40,64,36,${0.25 + Math.random() * 0.3})`;
      b.beginPath(); b.ellipse(x, y, 1 + Math.random() * li * 1.6, 0.8 + Math.random() * li, 0, 0, TAU); b.fill();
    }
  });
  // fields in the foreground band
  const fg = b.createLinearGradient(0, HOR + 30, 0, bh);
  fg.addColorStop(0, '#6f8f52'); fg.addColorStop(1, '#3f5a30');
  b.fillStyle = fg; b.fillRect(0, HOR + 30, bw, bh - HOR - 30);
  for (let i = 0; i < 160; i++) {
    const y = HOR + 30 + Math.random() * (bh - HOR - 30), x = Math.random() * bw, w = 80 + Math.random() * 300;
    b.fillStyle = `rgba(${Math.random() < 0.5 ? '120,140,70' : '70,95,45'},0.22)`; b.fillRect(x, y, w, 4 + Math.random() * 14);
    b.fillStyle = 'rgba(35,55,30,0.3)'; b.fillRect(x, y, w, 2);
  }
  // village, church and viaduct on the horizon
  const village = (vx) => {
    b.fillStyle = '#7d8a8c';
    b.fillRect(vx + 70, HOR - 70, 22, 60); b.beginPath(); b.moveTo(vx + 66, HOR - 70); b.lineTo(vx + 81, HOR - 112); b.lineTo(vx + 96, HOR - 70); b.fill();
    for (let i = 0; i < 10; i++) { const x = vx + i * 26 + Math.random() * 10, w = 18 + Math.random() * 8; b.fillStyle = '#8f9a98'; b.fillRect(x, HOR - 28, w, 16); b.fillStyle = '#6e7474'; b.beginPath(); b.moveTo(x - 2, HOR - 28); b.lineTo(x + w / 2, HOR - 38); b.lineTo(x + w + 2, HOR - 28); b.fill(); }
  };
  village(1300); village(3200);
  b.fillStyle = '#8a948e'; b.fillRect(400, HOR - 40, 460, 10);
  for (let i = 0; i < 11; i++) { b.fillRect(400 + i * 42, HOR - 30, 8, 36); }
  b.strokeStyle = 'rgba(200,200,190,0.5)'; b.lineWidth = 2;
  for (let i = 0; i < 4; i++) { b.beginPath(); b.moveTo(2200 + i * 30, HOR - 40); b.bezierCurveTo(2210 + i * 30, HOR - 120, 2300 + i * 40, HOR - 160, 2400 + i * 50, HOR - 200); b.stroke(); }
  const bt = toTex(bc); bt.wrapS = THREE.MirroredRepeatWrapping; bt.wrapT = THREE.ClampToEdgeWrapping; bt.repeat.set(2, 1);
  const backMat = new THREE.MeshBasicMaterial({ map: bt, side: THREE.BackSide, fog: false });
  SCENE.backMat = backMat;
  const PH = 200, PR = 190;
  const back = new THREE.Mesh(new THREE.CylinderGeometry(PR, PR, PH, 96, 1, true), backMat);
  // horizon (canvas row HOR) lands at world y ~ 4
  back.position.set(10, 4 + PH * (HOR / bh - 0.5), -5);
  scene.add(back);
  const capMat = new THREE.MeshBasicMaterial({ color: 0x5b8fc4, side: THREE.BackSide, fog: false });
  const cap = new THREE.Mesh(new THREE.CircleGeometry(PR, 64), capMat);
  cap.rotation.x = Math.PI / 2; cap.position.set(10, back.position.y + PH / 2 - 0.5, -5);
  scene.add(cap); SCENE.skyCap = capMat;
  const floor = new THREE.Mesh(new THREE.CircleGeometry(PR, 64), new THREE.MeshBasicMaterial({ color: 0x3f5a30, fog: true }));
  floor.rotation.x = -Math.PI / 2; floor.position.set(10, back.position.y - PH / 2 + 0.5, -5);
  scene.add(floor); SCENE.floorMat = floor.material;
  SCENE.backscene = back;
}

function buildScenery(scene) {
  SCENE.winMat = new THREE.MeshStandardMaterial({ color: 0x2a3440, roughness: 0.15, metalness: 0.4, emissive: 0xffb15a, emissiveIntensity: 0 });
  SCENE.lampGlass = new THREE.MeshStandardMaterial({ color: 0xfff1c8, roughness: 0.2, emissive: 0xffc46a, emissiveIntensity: 0.05, transparent: true, opacity: 0.85 });
  buildBaseboard(scene);
  buildGround(scene);
  const k = new Kit();
  buildGoodsShed(k, 22, -19.5);
  buildLoadingBank(k, 12, 33, -10.85, -15.5);
  for (let i = 0; i < 5; i++) propCrate(k, 14 + i * 1.1, -13.5 + (i % 2) * 0.4, 1.05, rr(0.7, 1.1), rr(0, 1));
  for (let i = 0; i < 4; i++) propBarrel(k, 29 + i * 0.75, -13.8, 1.05, std(0x6a4a2a, 0.8));
  buildOilDepot(k, -24, -11);
  buildWaterTower(k, -26, 6.0);
  buildWaterCrane(k, -14, 2.6);
  buildStaithes(k, 22, 2.6);
  buildLampPost(scene, k, -6, 3.2);
  buildLampPost(scene, k, 13, 2.8);
  buildLampPost(scene, k, 34, -12.0);
  buildLampPost(scene, k, 44, 3.0);
  buildLampPost(scene, k, -20, -4.5);
  buildTelegraph(scene, k, [-34, -18, -2, 14, 30, 46], 7.4);
  buildFence(k, BOARD.x0 + 0.5, BOARD.x1 - 0.5, BOARD.z0 + 0.6);
  // small huts
  const corr = std(0xffffff, 0.6, 0.4, { map: toTex(texCorrugated('#5d4535', 0.25)) }); corr.map.repeat.set(2, 1);
  k.geo(corr, scaledBox(3, 2.6, 2.4, 0.6), 4, 1.3, 6.2);
  k.box(M.black, 3.4, 0.1, 2.8, 4, 2.65, 6.2, -0.1, 0, 0);
  k.box(door2(), 0.8, 1.9, 0.05, 4.6, 0.95, 7.42);
  k.geo(SCENE.winMat, new THREE.PlaneGeometry(0.7, 0.6), 3.3, 1.7, 7.42);
  // ground clutter
  for (let i = 0; i < 6; i++) propCrate(k, rr(-10, -2), rr(-6, -4), 0, rr(0.6, 1), rr(0, 2));
  for (let i = 0; i < 8; i++) k.box(M.timberDark, 2.6, 0.14, 0.26, rr(-24, -16), 0.07 + (i % 4) * 0.14, -2.6 - Math.floor(i / 4) * 0.4, 0, 0.02 * i, 0); // old sleepers stack
  scene.add(k.build());
  // trees
  const spots = [];
  const addT = (x, z, s, t = 'oak') => spots.push([x, z, s, t]);
  for (let x = BOARD.x0 + 2; x < BOARD.x1 - 2; x += rr(3.5, 6)) {
    if (x > 8 && x < 36) continue;
    addT(x, BOARD.z0 + rr(2, 4), rr(1.0, 1.5), rand() < 0.3 ? 'conifer' : 'oak');
  }
  for (let i = 0; i < 6; i++) addT(BOARD.x1 - rr(2, 6), rr(-20, 6), rr(0.9, 1.3), rand() < 0.4 ? 'conifer' : 'oak');
  for (let i = 0; i < 4; i++) addT(BOARD.x0 + rr(2, 5), rr(-22, -4), rr(0.9, 1.3));
  addT(-4, -17, 1.2); addT(2, -21, 1.4, 'conifer'); addT(40, -18, 1.1); addT(48, -8, 1.0, 'conifer');
  addT(-31, 0.5, 0.8); addT(52, 7, 1.0);
  buildTrees(scene, spots);
  buildGrass(scene);
  // buffer stops
  buildBufferStop(scene, 1, 0, -1);
  for (let r = 1; r <= 3; r++) buildBufferStop(scene, r, TRACK.ubuf[r], 1);
  // fouling posts at the clearance points
  for (let r = 1; r <= 3; r++) {
    const p = worldAt(r, TRACK.uc[r]);
    const side = r === 1 ? 1 : (r === 3 ? -1 : 0);
    const k2 = new Kit();
    const fp = canvas(32, 64), fg = fp.getContext('2d');
    for (let i = 0; i < 4; i++) { fg.fillStyle = i % 2 ? '#111' : '#f2f0ea'; fg.fillRect(0, i * 16, 32, 16); }
    k2.geo(std(0xffffff, 0.6, 0, { map: toTex(fp) }), new THREE.BoxGeometry(0.16, 0.8, 0.16), 0, 0.4, 0);
    const m = k2.build();
    const nx = -Math.sin(p.h), nz = -Math.cos(p.h);
    const off = r === 2 ? -1.6 : (r === 1 ? -1.65 : 1.65);
    m.position.set(p.x + nx * off, 0, p.z + nz * off);
    scene.add(m);
  }
  // signs
  const s1 = worldAt(1, TRACK.ubuf[1]); addSign(scene, [{ s: 'SIDING 1', size: 52 }, { s: '5 WAGONS', size: 36 }], s1.x + 4.0, s1.z + 3.2, -0.25);
  const s2 = worldAt(2, TRACK.ubuf[2]); addSign(scene, [{ s: 'SIDING 2', size: 52 }, { s: '3 WAGONS', size: 36 }], s2.x + 3.8, s2.z + 0.2, -0.25);
  const s3 = worldAt(3, TRACK.ubuf[3]); addSign(scene, [{ s: 'SIDING 3', size: 52 }, { s: '3 WAGONS', size: 36 }], s3.x + 3.8, s3.z - 0.6, -0.25);
  addSign(scene, [{ s: 'HEADSHUNT', size: 50 }, { s: 'LOCO + 3', size: 36 }], -29.5, 3.4, 0.25);
  // levers & rodding
  const lA = buildLever(scene, 1, -1.6, 2.6, 'A');
  const j2 = worldAt(2, TRACK.J2);
  const lB = buildLever(scene, 2, j2.x - 1.6, j2.z - 2.9, 'B');
  addRodding(scene, -1.6, 2.2, 0.6, 0.9);
  addRodding(scene, j2.x - 1.6, j2.z - 2.5, j2.x + 0.5, j2.z - 1.1);
}
