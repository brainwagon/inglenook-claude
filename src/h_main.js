// ===========================================================================
//  Game
// ===========================================================================
const $ = id => document.getElementById(id);
const GAME = window.GAME = {
  state: 'title', puzzle: null, moves: 0, lastDir: 0, rough: 0, time: 0, timing: false,
  undo: [], restState: null, won: false, hintsUsed: 0, demo: false,
  tod: 'day', assist: true, badges: true, camMode: 'orbit', timeScale: 1,
  keys: {}, latch: false, lever: 0, vmax: 5.0, wonAt: 0,
};
const ROUGH_SPEED = 2.3;
const STORE_KEY = 'inglenook-sidings-v1';
let STORE = { settings: {}, solved: 0, stars: 0, best: {}, daily: {}, seenHelp: false };
try { Object.assign(STORE, JSON.parse(localStorage.getItem(STORE_KEY) || '{}')); } catch (e) { }
function persist() { try { localStorage.setItem(STORE_KEY, JSON.stringify(STORE)); } catch (e) { } }

// ---------------------------------------------------------------------------
//  Renderer / scene
// ---------------------------------------------------------------------------
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.outputColorSpace = THREE.SRGBColorSpace;
$('stage').appendChild(renderer.domElement);

const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.45;
scene.fog = new THREE.Fog(0x9fb4c4, 140, 300);

const camera = new THREE.PerspectiveCamera(38, window.innerWidth / window.innerHeight, 0.3, 900);
camera.position.set(4, 42, 62);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(8, 0, -5);
controls.enableDamping = true; controls.dampingFactor = 0.08;
controls.maxPolarAngle = 1.48; controls.minDistance = 7; controls.maxDistance = 140;
controls.screenSpacePanning = true;

const hemi = new THREE.HemisphereLight(0xcfe3ff, 0x5a4a32, 0.9);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff0d8, 2.8);
sun.position.set(-40, 70, 45);
sun.target.position.set(10, 0, -6);
sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096);
const sc = sun.shadow.camera; sc.left = -62; sc.right = 62; sc.top = 45; sc.bottom = -45; sc.near = 10; sc.far = 220;
sun.shadow.bias = -0.0003; sun.shadow.normalBias = 0.03;
scene.add(sun, sun.target);

initMaterials();
buildRoutes();
buildTrackMeshes(scene);
buildScenery(scene);

// lamp lights (enabled at night)
const lampLights = SCENE.lamps.map(p => { const l = new THREE.PointLight(0xffc77a, 0, 22, 1.6); l.position.copy(p); scene.add(l); return l; });

// ---------------------------------------------------------------------------
//  Rolling stock
// ---------------------------------------------------------------------------
{
  const lm = buildLoco();
  SIM.loco = new Vehicle('loco', lm);
  scene.add(lm.root);
  SIM.vehicles.push(SIM.loco);
  WAGON_TYPES.forEach((t, i) => {
    const m = buildWagon(t.id);
    const v = new Vehicle('wagon', m, i);
    scene.add(m.root);
    SIM.wagons.push(v); SIM.vehicles.push(v);
  });
}
const locoLight = new THREE.PointLight(0xffd59a, 0, 14, 1.8);
SIM.loco.model.root.add(locoLight); locoLight.position.set(4.6, 1.6, 0);
const cabLight = new THREE.PointLight(0xff7a2a, 0, 5, 2);
SIM.loco.model.root.add(cabLight); cabLight.position.set(-1.6, 2.6, 0);

// wagon number badges (target position)
function badgeTex(n) {
  const c = canvas(128, 128), g = c.getContext('2d');
  g.fillStyle = 'rgba(0,0,0,0.35)'; g.beginPath(); g.arc(66, 68, 54, 0, TAU); g.fill();
  const gr = g.createLinearGradient(0, 10, 0, 118); gr.addColorStop(0, '#ffe7a3'); gr.addColorStop(1, '#d19a2a');
  g.fillStyle = gr; g.beginPath(); g.arc(64, 64, 54, 0, TAU); g.fill();
  g.strokeStyle = '#4a3208'; g.lineWidth = 6; g.stroke();
  g.fillStyle = '#2a1a04'; g.font = 'bold 72px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(String(n), 64, 70);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const badgeTexs = [1, 2, 3, 4, 5].map(badgeTex);
for (const w of SIM.wagons) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: badgeTexs[0], depthTest: true, transparent: true }));
  s.scale.set(1.1, 1.1, 1); s.position.set(0, 4.6, 0); s.visible = false; s.renderOrder = 5;
  w.model.root.add(s); w.badge = s;
}

// selection rings
function ringTex() {
  const c = canvas(256, 128), g = c.getContext('2d');
  g.strokeStyle = 'rgba(255,214,107,1)'; g.lineWidth = 10; g.shadowColor = '#ffcf5a'; g.shadowBlur = 16;
  g.beginPath(); g.roundRect(14, 14, 228, 100, 30); g.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const ringMat = new THREE.MeshBasicMaterial({ map: ringTex(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
function makeRing() { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), ringMat.clone()); m.rotation.x = -Math.PI / 2; m.visible = false; const g = new THREE.Group(); g.add(m); scene.add(g); return g; }
const hoverRing = makeRing(), hintRing = makeRing();
hintRing.children[0].material.color.set(0x7fe0ff);
const cplRing = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.06, 8, 30), new THREE.MeshBasicMaterial({ color: 0xffd36b, transparent: true, opacity: 0.95, depthTest: false }));
cplRing.renderOrder = 10; cplRing.visible = false; scene.add(cplRing);
const hintCpl = cplRing.clone(); hintCpl.material = cplRing.material.clone(); hintCpl.material.color.set(0x7fe0ff); scene.add(hintCpl);
function placeRing(ring, v) {
  if (!v) { ring.children[0].visible = false; return; }
  const p = v.pose();
  ring.position.set(p.x, 0.08, p.z); ring.rotation.y = p.h;
  ring.children[0].scale.set(v.len + 0.8, 3.6, 1);
  ring.children[0].visible = true;
}
function couplingPos(v) {
  const p = new THREE.Vector3(v.len / 2, v.model.bufY, 0);
  return v.model.root.localToWorld(p);
}

// ---------------------------------------------------------------------------
//  Smoke & steam particles
// ---------------------------------------------------------------------------
const PART_N = 700;
const partGeo = new THREE.BufferGeometry();
const pPos = new Float32Array(PART_N * 3), pSize = new Float32Array(PART_N), pAlpha = new Float32Array(PART_N), pCol = new Float32Array(PART_N * 3);
partGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
partGeo.setAttribute('size', new THREE.BufferAttribute(pSize, 1));
partGeo.setAttribute('alpha', new THREE.BufferAttribute(pAlpha, 1));
partGeo.setAttribute('pcolor', new THREE.BufferAttribute(pCol, 3));
const smokeTex = (() => {
  const c = canvas(128, 128), g = c.getContext('2d');
  for (let i = 0; i < 18; i++) {
    const x = 64 + rr(-22, 22), y = 64 + rr(-22, 22), r = rr(20, 44);
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  }
  return new THREE.CanvasTexture(c);
})();
const partMat = new THREE.ShaderMaterial({
  uniforms: { map: { value: smokeTex }, scale: { value: window.innerHeight * 0.6 }, light: { value: 1 } },
  vertexShader: `uniform float scale; attribute float size; attribute float alpha; attribute vec3 pcolor; varying float vA; varying vec3 vC;
    void main(){ vA=alpha; vC=pcolor; vec4 mv=modelViewMatrix*vec4(position,1.0); gl_PointSize=size*scale/(-mv.z); gl_Position=projectionMatrix*mv; }`,
  fragmentShader: `uniform sampler2D map; uniform float light; varying float vA; varying vec3 vC;
    void main(){ vec4 t=texture2D(map, gl_PointCoord); gl_FragColor=vec4(vC*light, t.a*vA); }`,
  transparent: true, depthWrite: false,
});
const particles = new THREE.Points(partGeo, partMat);
particles.frustumCulled = false; scene.add(particles);
const P = []; for (let i = 0; i < PART_N; i++) P.push({ life: 0 });
let pNext = 0;
function emit(pos, vel, size, life, col, a = 0.8, grow = 1.6) {
  const p = P[pNext]; pNext = (pNext + 1) % PART_N;
  p.x = pos.x; p.y = pos.y; p.z = pos.z; p.vx = vel.x; p.vy = vel.y; p.vz = vel.z;
  p.s0 = size; p.grow = grow; p.life = life; p.max = life; p.c = col; p.a = a;
}
function updateParticles(dt) {
  const wind = 0.6;
  for (let i = 0; i < PART_N; i++) {
    const p = P[i];
    if (p.life <= 0) { pAlpha[i] = 0; pSize[i] = 0; continue; }
    p.life -= dt;
    const t = 1 - p.life / p.max;
    p.vx *= 0.985; p.vz *= 0.985; p.vy *= 0.99; p.vx += wind * dt * 0.6; p.vz -= wind * dt * 0.3;
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    pPos[i * 3] = p.x; pPos[i * 3 + 1] = p.y; pPos[i * 3 + 2] = p.z;
    pSize[i] = p.s0 * (1 + t * p.grow * 3);
    pAlpha[i] = p.a * (t < 0.1 ? t / 0.1 : 1 - (t - 0.1) / 0.9) * (1 - t * 0.3);
    pCol[i * 3] = p.c[0]; pCol[i * 3 + 1] = p.c[1]; pCol[i * 3 + 2] = p.c[2];
  }
  partGeo.attributes.position.needsUpdate = true; partGeo.attributes.size.needsUpdate = true;
  partGeo.attributes.alpha.needsUpdate = true; partGeo.attributes.pcolor.needsUpdate = true;
}
const _v3 = new THREE.Vector3();
function chimneyPos() { return SIM.loco.model.root.localToWorld(_v3.set(3.05, 3.75, 0)); }
function puffSmoke(strength) {
  const c = chimneyPos();
  const n = 2 + Math.round(strength * 3);
  const hv = SIM.speed;
  const h = SIM.loco.model.root.rotation.y;
  for (let i = 0; i < n; i++) {
    const g = rr(0.35, 0.55);
    emit(c, { x: Math.cos(h) * hv * 0.5 + rr(-0.3, 0.3), y: rr(2.5, 4.5) * (0.6 + strength), z: -Math.sin(h) * hv * 0.5 + rr(-0.3, 0.3) }, rr(0.9, 1.4), rr(2.2, 3.4), [g, g, g * 1.02], 0.55 + strength * 0.3);
  }
}
function steamCocks() {
  for (const s of [-1, 1]) for (let i = 0; i < 10; i++) {
    const p = SIM.loco.model.root.localToWorld(new THREE.Vector3(3.3, 0.75, s * 1.05));
    const h = SIM.loco.model.root.rotation.y;
    const out = new THREE.Vector3(Math.cos(h) * 1.5, 0, -Math.sin(h) * 1.5);
    const side = new THREE.Vector3(Math.sin(h) * s, 0, Math.cos(h) * s).multiplyScalar(rr(1.5, 3));
    emit(p, { x: out.x + side.x + rr(-.5, .5), y: rr(0.2, 1.2), z: out.z + side.z + rr(-.5, .5) }, rr(0.5, 0.9), rr(0.8, 1.6), [0.97, 0.97, 0.97], 0.6, 2.2);
  }
}
let idleSmokeT = 0;

// ---------------------------------------------------------------------------
//  Solver worker
// ---------------------------------------------------------------------------
const SOLVER = { ready: false, worker: null, seq: 0, pending: new Map() };
{
  const src = `${SolverCore.toString()}
  ${workerMain.toString()}
  workerMain();`;
  try {
    SOLVER.worker = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
    SOLVER.worker.onmessage = e => {
      const m = e.data;
      if (m.type === 'ready') { SOLVER.ready = true; SOLVER.size = m.size; onSolverReady(); return; }
      const cb = SOLVER.pending.get(m.id); if (cb) { SOLVER.pending.delete(m.id); cb(m.result); }
    };
  } catch (e) { console.error('worker failed', e); }
}
function workerMain() {
  let S = null;
  setTimeout(() => { S = SolverCore(); postMessage({ type: 'ready', size: S.size }); }, 10);
  function rng(seed) { return function () { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const DISTS = [[5, 3, 0], [5, 0, 3], [5, 2, 1], [5, 1, 2], [4, 3, 1], [4, 1, 3], [4, 2, 2], [3, 3, 2], [3, 2, 3], [2, 3, 3], [4, 2, 2], [5, 2, 1], [3, 3, 2]];
  const BANDS = { easy: [5, 15], medium: [17, 21], hard: [23, 27], expert: [29, 99] };
  function canon(start, target) {
    const map = {}; target.forEach((id, i) => map[id] = String(i + 1));
    const f = l => l.map(id => map[id] || '0').join('');
    return [f(start[0]), f(start[1]), f(start[2]), f(start[3])];
  }
  function gen(diff, seed) {
    const r = rng(seed);
    const band = BANDS[diff] || BANDS.medium;
    let best = null;
    for (let tries = 0; tries < 3000; tries++) {
      const ids = [0, 1, 2, 3, 4, 5, 6, 7];
      for (let i = 7; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; }
      const d = DISTS[Math.floor(r() * DISTS.length)];
      const start = [[], ids.slice(0, d[0]), ids.slice(d[0], d[0] + d[1]), ids.slice(d[0] + d[1])];
      const pool = [0, 1, 2, 3, 4, 5, 6, 7];
      for (let i = 7; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
      const target = pool.slice(0, 5);
      const v = S.value(canon(start, target));
      if (v === 0 || v === Infinity) continue;
      const cand = { start, target, par: v };
      if (v >= band[0] && v <= band[1]) return cand;
      if (!best || Math.abs(v - band[0]) < Math.abs(best.par - band[0])) best = cand;
    }
    return best;
  }
  onmessage = e => {
    const m = e.data;
    const wait = () => { if (!S) return setTimeout(wait, 50); let result;
      if (m.type === 'gen') result = gen(m.diff, m.seed);
      else if (m.type === 'value') result = S.value(m.st);
      else if (m.type === 'best') result = S.bestMove(m.st);
      else if (m.type === 'solution') result = S.solution(m.st);
      postMessage({ id: m.id, result }); };
    wait();
  };
}
function solverCall(msg) {
  return new Promise(res => { const id = ++SOLVER.seq; SOLVER.pending.set(id, res); SOLVER.worker.postMessage(Object.assign({ id }, msg)); });
}
function canonical(abs, target) {
  const map = {}; target.forEach((id, i) => map[id] = String(i + 1));
  const f = l => l.map(id => map[id] || '0').join('');
  return [f(abs.T), f(abs.S[1]), f(abs.S[2]), f(abs.S[3])];
}

// ---------------------------------------------------------------------------
//  Puzzle codes
// ---------------------------------------------------------------------------
const LET = 'abcdefgh';
function puzzleCode(p) {
  const s = [1, 2, 3].map(r => p.start[r].map(i => LET[i]).join('') || '-').join('.');
  return s + ':' + p.target.map(i => LET[i]).join('');
}
function parseCode(code) {
  const m = /^\s*([a-h-]*)\.([a-h-]*)\.([a-h-]*):([a-h]{5})\s*$/i.exec(code || '');
  if (!m) return null;
  const st = [[], ...[m[1], m[2], m[3]].map(s => s === '-' ? [] : s.toLowerCase().split('').map(c => LET.indexOf(c)))];
  const tg = m[4].toLowerCase().split('').map(c => LET.indexOf(c));
  const all = [].concat(st[1], st[2], st[3]).sort().join('');
  if (all !== '01234567' || new Set(tg).size !== 5) return null;
  if (st[1].length > 5 || st[2].length > 3 || st[3].length > 3) return null;
  return { start: st, target: tg };
}

// ---------------------------------------------------------------------------
//  Points
// ---------------------------------------------------------------------------
function togglePoint(j, quiet = false) {
  const lockV = pointLocked(j);
  if (lockV) {
    if (!quiet) { toast(`Point ${j === 1 ? 'A' : 'B'} is locked — ${lockV.kind === 'loco' ? 'the loco' : 'a wagon'} is standing on it.`, 'warn'); flashLever(j); AUDIO.ui(220); }
    return false;
  }
  if (GAME.state !== 'play' && GAME.state !== 'title') return false;
  SIM.points[j].set ^= 1;
  GAME._restDirty = true;
  AUDIO.lever();
  updatePointsUI();
  return true;
}
function flashLever(j) { SCENE.levers[j].flash = 1; }

// ---------------------------------------------------------------------------
//  Thumbnails of the stock for the UI
// ---------------------------------------------------------------------------
const THUMBS = {};
function makeThumbs() {
  const r2 = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  r2.setSize(240, 120); r2.outputColorSpace = THREE.SRGBColorSpace; r2.toneMapping = THREE.ACESFilmicToneMapping;
  const s2 = new THREE.Scene();
  s2.environment = scene.environment; s2.environmentIntensity = 0.6;
  s2.add(new THREE.HemisphereLight(0xffffff, 0x444444, 1.4));
  const dl = new THREE.DirectionalLight(0xffffff, 2.2); dl.position.set(3, 6, 8); s2.add(dl);
  const cam = new THREE.PerspectiveCamera(24, 2, 0.1, 100);
  const shot = (root, len) => {
    const clone = root.clone(true);
    clone.position.set(0, 0, 0); clone.rotation.set(0, 0, 0);
    clone.visible = true;
    clone.traverse(o => { if (o.isSprite) o.visible = false; });
    s2.add(clone);
    const d = len * 1.55;
    cam.position.set(d * 0.32, 2.6, d); cam.lookAt(0, 1.9, 0);
    r2.render(s2, cam);
    s2.remove(clone);
    return r2.domElement.toDataURL();
  };
  THUMBS.loco = shot(SIM.loco.model.root, 8.6);
  SIM.wagons.forEach((w, i) => { THUMBS[i] = shot(w.model.root, 6.6); });
  r2.dispose();
}

// ---------------------------------------------------------------------------
//  Time of day
// ---------------------------------------------------------------------------
const TOD = {
  day: { hemi: [0xcfe3ff, 0x5a4a32, 0.9], sun: [0xfff0d8, 2.8, [-40, 70, 45]], fog: 0x9fb4c4, exp: 1.0, back: 0xffffff, env: 0.45, night: 0, bg: 'day' },
  golden: { hemi: [0xffc89a, 0x3a2a20, 0.55], sun: [0xff8f3a, 3.6, [-80, 22, 30]], fog: 0xc98a5a, exp: 1.0, back: 0xffb27a, env: 0.3, night: 0.3, bg: 'golden' },
  night: { hemi: [0x31406a, 0x0b0a10, 0.28], sun: [0x8ea8e0, 0.45, [30, 60, -30]], fog: 0x0e1424, exp: 1.15, back: 0x1d2742, env: 0.12, night: 1, bg: 'night' },
};
function setTOD(name) {
  const t = TOD[name] || TOD.day; GAME.tod = name;
  hemi.color.set(t.hemi[0]); hemi.groundColor.set(t.hemi[1]); hemi.intensity = t.hemi[2];
  sun.color.set(t.sun[0]); sun.intensity = t.sun[1]; sun.position.set(...t.sun[2]);
  scene.fog.color.set(t.fog);
  renderer.toneMappingExposure = t.exp;
  SCENE.backMat.color.set(t.back); SCENE.skyCap.color.set(t.back).multiply(new THREE.Color(0x5b8fc4)); SCENE.floorMat.color.set(t.back).multiply(new THREE.Color(0x3f5a30));
  scene.environmentIntensity = t.env;
  const n = t.night;
  lampLights.forEach(l => l.intensity = n * 60);
  SCENE.lampGlass.emissiveIntensity = 0.05 + n * 3;
  SCENE.winMat.emissiveIntensity = n * 1.4;
  SCENE.lampMats.forEach(o => o.m.emissiveIntensity = lerp(o.day, o.night, n));
  SIM.loco.model.lensMat.emissiveIntensity = n * 4;
  locoLight.intensity = n * 25;
  cabLight.intensity = 2 + n * 10;
  partMat.uniforms.light.value = lerp(1, 0.35, n);
  if (typeof setHalos === 'function') setHalos(n);
  document.body.dataset.tod = t.bg;
  STORE.settings.tod = name; persist();
}

// ---------------------------------------------------------------------------
//  HUD / UI helpers
// ---------------------------------------------------------------------------
let toastTimer = 0;
function toast(msg, kind = 'info', ms = 3200) {
  const el = $('toast');
  el.textContent = msg; el.className = 'show ' + kind;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => el.className = '', ms);
}
function fmtTime(t) { t = Math.floor(t); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); }
function wagonName(id) { return WAGON_TYPES[id].name; }
function thumbImg(id, cls = '') {
  const src = id === 'loco' ? THUMBS.loco : THUMBS[id];
  const name = id === 'loco' ? 'Locomotive “Bramble”' : wagonName(id);
  return `<img class="thumb ${cls}" src="${src}" alt="${name}" title="${name}">`;
}

function buildTargetCard() {
  const p = GAME.puzzle; if (!p) return;
  let h = `<div class="slot loco">${thumbImg('loco')}</div>`;
  p.target.forEach((id, i) => { h += `<div class="slot" data-i="${i}">${thumbImg(id)}<span class="num">${i + 1}</span><span class="tick">✓</span><span class="nm">${wagonName(id)}</span></div>`; });
  $('targetRow').innerHTML = h;
}
function updateTargetProgress() {
  const p = GAME.puzzle; if (!p) return;
  const s1 = siding1Wagons().map(w => w.type);
  const slots = $('targetRow').querySelectorAll('.slot[data-i]');
  slots.forEach((el, i) => {
    const ok = s1[i] === p.target[i] && s1.slice(0, i + 1).every((t, k) => t === p.target[k]);
    el.classList.toggle('ok', !!ok);
  });
}

let consistSig = '';
function updateConsist() {
  const blk = block(SIM.loco);
  const sig = blk.map(v => v.kind === 'loco' ? 'L' : v.type).join(',') + '|' + (Math.abs(SIM.speed) > 0.01 ? 'm' : 's');
  if (sig === consistSig) return;
  consistSig = sig;
  const moving = Math.abs(SIM.speed) > 0.01;
  let h = '';
  blk.forEach((v, i) => {
    h += `<div class="cv">${thumbImg(v.kind === 'loco' ? 'loco' : v.type, v.kind)}</div>`;
    if (i < blk.length - 1) h += `<button class="cut" data-u="${SIM.vehicles.indexOf(v)}" ${moving ? 'disabled' : ''} title="Uncouple here">✂</button>`;
  });
  if (blk.length === 1) h += '<div class="empty">Loco running light</div>';
  $('consistRow').innerHTML = h;
  $('consistRow').querySelectorAll('.cut').forEach(b => b.onclick = () => doUncouple(SIM.vehicles[+b.dataset.u]));
}

function updatePointsUI() {
  const A = SIM.points[1].set, B = SIM.points[2].set;
  $('ptAlbl').textContent = A === 0 ? 'to Siding 1' : 'to point B';
  $('ptBlbl').textContent = B === 0 ? 'to Siding 2' : 'to Siding 3';
  $('ptA').classList.toggle('div', A === 1);
  $('ptB').classList.toggle('div', B === 1);
  $('ptA').classList.toggle('locked', !!pointLocked(1));
  $('ptB').classList.toggle('locked', !!pointLocked(2));
  $('ptB').classList.toggle('dim', A === 0);
}

function updateStats() {
  $('stMoves').textContent = GAME.moves;
  $('stPar').textContent = GAME.puzzle && GAME.puzzle.par != null ? GAME.puzzle.par : '…';
  $('stTime').textContent = fmtTime(GAME.time);
  $('stRough').textContent = GAME.rough;
  $('stMoves').parentElement.classList.toggle('over', GAME.puzzle && GAME.moves > GAME.puzzle.par);
}

function updateBadges() {
  const p = GAME.puzzle;
  for (const w of SIM.wagons) {
    const i = p ? p.target.indexOf(w.type) : -1;
    w.badge.visible = GAME.badges && i >= 0 && w.model.root.visible;
    if (i >= 0) w.badge.material.map = badgeTexs[i];
  }
}

// ---------------------------------------------------------------------------
//  Puzzle lifecycle
// ---------------------------------------------------------------------------
function startPuzzle(p, label) {
  AP.stop();
  GAME.puzzle = p; GAME.label = label;
  p.code = puzzleCode(p);
  placeVehicles(p);
  GAME.moves = 0; GAME.lastDir = 0; GAME.rough = 0; GAME.time = 0; GAME.timing = false;
  GAME.undo = []; GAME.won = false; GAME.hintsUsed = 0; GAME.demo = false; GAME.lever = 0; GAME.timeScale = 1;
  $('throttle').value = 0;
  $('puzzleName').textContent = label;
  $('puzzleCode').textContent = p.code;
  buildTargetCard(); updateBadges(); consistSig = ''; updateConsist(); updatePointsUI(); updateStats();
  hideHint();
  GAME.state = 'play';
  showOverlay(null);
  document.body.classList.add('playing');
  if (p.par == null) solverCall({ type: 'value', st: canonical({ T: [], S: p.start }, p.target) }).then(v => { p.par = v; updateStats(); });
  STORE.last = { code: p.code, label }; persist();
  setTimeout(() => AUDIO.whistle(0.6), 400);
  if (GAME.camMode === 'cine') setCamMode('orbit');
  flyTo('overview');
  tip('drive', 'Hold → (or the ▶ button) to drive toward the sidings. Release to stop. Drive gently into wagons to couple.');
}
function newPuzzle(diff) {
  if (!SOLVER.ready) { toast('The solver is still warming up…'); return; }
  const seed = (Math.random() * 1e9) | 0;
  showOverlay('loading');
  solverCall({ type: 'gen', diff, seed }).then(p => {
    const num = (seed % 9000) + 1000;
    startPuzzle({ start: p.start, target: p.target, par: p.par, diff }, `Puzzle #${num} · ${diff[0].toUpperCase() + diff.slice(1)}`);
  });
}
function dailyPuzzle() {
  if (!SOLVER.ready) { toast('The solver is still warming up…'); return; }
  const d = new Date();
  const key = d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
  showOverlay('loading');
  solverCall({ type: 'gen', diff: 'medium', seed: key * 7919 }).then(p => {
    startPuzzle({ start: p.start, target: p.target, par: p.par, diff: 'daily', daily: key }, `Daily puzzle · ${d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}`);
  });
}
function restartPuzzle() {
  if (!GAME.puzzle) return;
  const p = GAME.puzzle; startPuzzle(p, GAME.label);
  toast('Puzzle restarted');
}

function pushUndo() {
  GAME.undo.push({ s: GAME.restState || saveState(), moves: GAME.moves, lastDir: GAME.lastDir, rough: GAME.rough });
  if (GAME.undo.length > 200) GAME.undo.shift();
}
function doUndo() {
  if (AP.active) return;
  if (Math.abs(SIM.speed) > 0.01) { toast('Stop the train first'); return; }
  const u = GAME.undo.pop();
  if (!u) { toast('Nothing to undo'); return; }
  loadState(u.s);
  GAME.moves = u.moves; GAME.lastDir = u.lastDir; GAME.rough = u.rough;
  GAME.restState = saveState();
  consistSig = ''; updatePointsUI(); updateStats(); hideHint();
  AUDIO.ui(500);
  toast('Move undone');
}

function doUncouple(v) {
  if (GAME.state !== 'play') return;
  if (Math.abs(SIM.speed) > 0.01) { toast('Stop before uncoupling — the shunter needs a stationary train!', 'warn'); return; }
  if (!v.cplF) return;
  const a = v.kind === 'loco' ? 'the loco' : wagonName(v.type), b = v.cplF.kind === 'loco' ? 'the loco' : wagonName(v.cplF.type);
  uncouple(v);
  AUDIO.clank(0.35);
  consistSig = '';
  toast(`Uncoupled ${a} from ${b}`);
  GAME.restState = saveState();
  tip('points', 'Use 1 / 2 (or click levers A and B) to set the points. They lock while anything stands on them.');
}

function checkWin() {
  if (GAME.won || !GAME.puzzle || GAME.state !== 'play') return;
  if (Math.abs(SIM.speed) > 0.01) return;
  const s1 = siding1Wagons().map(w => w.type);
  if (s1.length === 5 && s1.every((t, i) => t === GAME.puzzle.target[i])) {
    GAME.won = true; GAME.timing = false;
    setTimeout(onWin, 700);
  }
}
function onWin() {
  AP.stop();
  const p = GAME.puzzle, par = p.par || GAME.moves;
  const stars = GAME.demo ? 0 : (GAME.moves <= par ? 3 : GAME.moves <= par + Math.max(4, par * 0.25) ? 2 : 1);
  AUDIO.whistle(1.3); setTimeout(() => AUDIO.fanfare(), 900);
  for (let i = 0; i < 40; i++) setTimeout(() => puffSmoke(1), i * 40);
  if (!GAME.demo) {
    STORE.solved = (STORE.solved || 0) + 1; STORE.stars = (STORE.stars || 0) + stars;
    const prev = STORE.best[p.code];
    if (!prev || GAME.moves < prev) STORE.best[p.code] = GAME.moves;
    if (p.daily) STORE.daily[p.daily] = GAME.moves;
    persist();
  }
  $('winStars').innerHTML = GAME.demo ? '<span class="demoNote">Demonstration run</span>' : [0, 1, 2].map(i => `<span class="star ${i < stars ? 'on' : ''}">★</span>`).join('');
  $('winMoves').textContent = GAME.moves; $('winPar').textContent = par;
  $('winTime').textContent = fmtTime(GAME.time); $('winRough').textContent = GAME.rough;
  $('winMsg').textContent = GAME.demo ? 'That is how the experts do it.' :
    GAME.moves < par ? 'Under par?! The yard foreman is speechless.' :
      GAME.moves === par ? 'A perfect shunt — matched the optimal solution!' :
        stars === 2 ? 'Neatly done. A few spare moves to shave off.' : 'Train made up! Can you do it in fewer moves?';
  $('winTotals').textContent = `Puzzles solved: ${STORE.solved} · Stars: ${STORE.stars}`;
  showOverlay('win');
  confetti();
}

// ---------------------------------------------------------------------------
//  Hints & autopilot
// ---------------------------------------------------------------------------
let hintData = null;
function hideHint() { $('hintBox').classList.add('hidden'); hintData = null; placeRing(hintRing, null); hintCpl.visible = false; for (const j of [1, 2]) SCENE.levers[j].hint = false; }
function describeMove(mv, abs) {
  const X = mv.x, C = abs.S[X], T = abs.T;
  const comb = T.concat(C);
  const steps = [];
  const want1 = X === 1 ? 0 : 1, want2 = X === 3 ? 1 : 0;
  const ptxt = [];
  if (SIM.points[1].set !== want1) ptxt.push(`point A → ${X === 1 ? 'Siding 1' : 'B'}`);
  if (X > 1 && SIM.points[2].set !== want2) ptxt.push(`point B → Siding ${X}`);
  if (ptxt.length) steps.push(`Set ${ptxt.join(' and ')}.`);
  if (C.length) steps.push(`${T.length ? 'Propel your train into' : 'Run into'} <b>Siding ${X}</b> and couple up to the ${C.length === 1 ? 'wagon' : C.length + ' wagons'} there.`);
  else steps.push(`Propel your ${T.length === 1 ? 'wagon' : T.length + ' wagons'} into <b>Siding ${X}</b>.`);
  if (mv.m > 0) {
    if (mv.n === 0) steps.push(`Uncouple the loco and leave all ${mv.m} there.`);
    else steps.push(`Leave the outer ${mv.m === 1 ? 'wagon' : mv.m + ' wagons'} — uncouple between <b>${wagonName(comb[mv.n - 1])}</b> and <b>${wagonName(comb[mv.n])}</b>.`);
  }
  if (mv.n > 0) steps.push(`Draw ${mv.n === 1 ? 'one wagon' : mv.n + ' wagons'} back to the headshunt.`);
  else if (!mv.final) steps.push('Return to the headshunt.');
  return steps;
}
function requestHint() {
  if (GAME.state !== 'play' || GAME.won) return;
  if (!SOLVER.ready) { toast('Solver still warming up…'); return; }
  const abs = abstractState();
  if (!abs) { toast('Bring the loco back into the headshunt (clear of point A) with its train for a hint.', 'warn', 4200); return; }
  const st = canonical(abs, GAME.puzzle.target);
  solverCall({ type: 'best', st }).then(mv => {
    if (!mv) return;
    GAME.hintsUsed++;
    mv.final = mv.cost === 1;
    hintData = { mv, abs };
    const steps = describeMove(mv, abs);
    solverCall({ type: 'value', st }).then(v => { $('hintLeft').textContent = `${v} move${v === 1 ? '' : 's'} to finish from here (optimal)`; });
    $('hintSteps').innerHTML = steps.map(s => `<li>${s}</li>`).join('');
    $('hintBox').classList.remove('hidden');
    // 3D cues
    const want1 = mv.x === 1 ? 0 : 1, want2 = mv.x === 3 ? 1 : 0;
    SCENE.levers[1].hint = SIM.points[1].set !== want1;
    SCENE.levers[2].hint = mv.x > 1 && SIM.points[2].set !== want2;
    const comb = abs.T.concat(abs.S[mv.x]);
    if (mv.m > 0 && mv.n > 0) { hintData.cut = SIM.wagons[comb[mv.n - 1]]; hintData.leave = SIM.wagons[comb[mv.n]]; }
    else if (mv.m > 0) { hintData.cut = SIM.loco; hintData.leave = SIM.wagons[comb[0]]; }
  });
}

const AP = {
  active: false, tasks: [], cur: null, mode: null, coupled: false,
  stop() { if (this.active) { this.active = false; this.tasks = []; this.cur = null; GAME.timeScale = 1; document.body.classList.remove('autopilot'); } },
  start(mode) {
    if (GAME.state !== 'play' || GAME.won) return;
    const abs = abstractState();
    if (!abs) { toast('Return to the headshunt first so the driver knows where we are.', 'warn'); return; }
    this.active = true; this.mode = mode; this.tasks = []; this.cur = null;
    document.body.classList.add('autopilot');
    if (mode === 'solve') GAME.demo = true;
    hideHint();
    this.plan();
  },
  plan() {
    const abs = abstractState();
    if (!abs) { this.stop(); toast('Autopilot lost track of the yard', 'warn'); return; }
    const st = canonical(abs, GAME.puzzle.target);
    const thinking = { t: 'thinking', ready: false };
    this.tasks.push(thinking);
    solverCall({ type: 'best', st }).then(mv => {
      if (!this.active) return;
      // The 'thinking' step may already be current (a frame ran before the solver replied):
      // release it, or the driver waits on it forever.
      thinking.ready = true;
      this.tasks = [];
      if (!mv) { this.stop(); return; }
      const final = mv.cost === 1;
      const X = mv.x, C = abs.S[X];
      this.tasks.push({ t: 'point', j: 1, set: X === 1 ? 0 : 1 });
      if (X > 1) this.tasks.push({ t: 'point', j: 2, set: X === 2 ? 0 : 1 });
      this.tasks.push({ t: 'wait', time: 0.4 });
      if (C.length) this.tasks.push({ t: 'couple' });
      if (mv.m > 0) { this.tasks.push({ t: 'tobuffer' }); this.tasks.push({ t: 'wait', time: 0.4 }); this.tasks.push({ t: 'cut', n: mv.n }); this.tasks.push({ t: 'wait', time: 0.6 }); }
      else this.tasks.push({ t: 'wait', time: 0.4 });
      if (!final) this.tasks.push({ t: 'home' });
      this.tasks.push({ t: 'wait', time: 0.5 });
      this.tasks.push({ t: this.mode === 'solve' ? 'next' : 'end' });
    });
  },
  profile(dir, dist) {
    const v = Math.min(GAME.vmax * 0.95, Math.sqrt(2 * 1.5 * Math.max(0, dist - 0.02)) + 0.3);
    return dist < 0.03 ? 0 : dir * v;
  },
  update(dt) {
    if (!this.active) return null;
    if (!this.cur) this.cur = this.tasks.shift() || null;
    const c = this.cur; if (!c) return 0;
    const done = () => { this.cur = null; };
    switch (c.t) {
      case 'thinking': if (c.ready) done(); return 0;
      case 'wait': c.time -= dt; if (c.time <= 0) done(); return 0;
      case 'point':
        if (Math.abs(SIM.speed) > 0.01) return 0;
        if (SIM.points[c.j].set !== c.set) { if (!togglePoint(c.j, true)) { this.stop(); toast('Autopilot: points locked', 'warn'); return 0; } this.tasks.unshift({ t: 'wait', time: 0.7 }); }
        done(); return 0;
      case 'couple': {
        if (c.started && Math.abs(SIM.speed) < 0.01 && this.coupled) { this.coupled = false; done(); return 0; }
        if (!c.started) { c.started = true; this.coupled = false; }
        const ah = clearanceAhead(1);
        if (ah.kind !== 'vehicle') { done(); return 0; }
        return this.profile(1, ah.dist + 0.5) || 0.3;
      }
      case 'tobuffer': {
        const ah = clearanceAhead(1);
        if (ah.dist < 0.03 && Math.abs(SIM.speed) < 0.01) { done(); return 0; }
        return this.profile(1, ah.dist);
      }
      case 'cut': {
        const blk = block(SIM.loco);
        const v = blk[c.n];
        if (v && v.cplF) { uncouple(v); AUDIO.clank(0.35); consistSig = ''; GAME.restState = saveState(); }
        done(); return 0;
      }
      case 'home': {
        const ah = clearanceAhead(-1);
        if (ah.dist < 0.03 && Math.abs(SIM.speed) < 0.01) { done(); return 0; }
        return this.profile(-1, ah.dist);
      }
      case 'next': done(); if (!GAME.won) this.plan(); return 0;
      case 'end': done(); this.stop(); return 0;
    }
    return 0;
  },
};

// ---------------------------------------------------------------------------
//  Camera modes
// ---------------------------------------------------------------------------
const CAM_VIEWS = {
  overview: { pos: [6, 44, 58], tgt: [8, 0, -5] },
  low: { pos: [-34, 6, 22], tgt: [6, 2, -3] },
  yard: { pos: [58, 18, 14], tgt: [18, 1, -4] },
};
let fly = null;
function flyTo(name) {
  const v = CAM_VIEWS[name]; if (!v) return;
  fly = { t: 0, p0: camera.position.clone(), t0: controls.target.clone(), p1: new THREE.Vector3(...v.pos), t1: new THREE.Vector3(...v.tgt) };
}
function setCamMode(m) {
  GAME.camMode = m;
  controls.enabled = m !== 'cab';
  $('camLabel').textContent = { orbit: 'Free camera', follow: 'Follow loco', cab: 'Cab view', cine: 'Cinematic' }[m];
  if (m === 'orbit') flyTo('overview');
  if (m === 'follow') { const p = SIM.loco.pose(); fly = { t: 0, p0: camera.position.clone(), t0: controls.target.clone(), p1: new THREE.Vector3(p.x - 8, 16, p.z + 24), t1: new THREE.Vector3(p.x, 1.5, p.z) }; }
}
function cycleCam() {
  const order = ['orbit', 'follow', 'cab'];
  setCamMode(order[(order.indexOf(GAME.camMode) + 1) % order.length]);
}
let lookDir = 1, shake = 0;

// ---------------------------------------------------------------------------
//  Input
// ---------------------------------------------------------------------------
const raycaster = new THREE.Raycaster();
const mouse = new THREE.Vector2();
let hover = null, downPos = null;
const hitTargets = [];
for (const v of SIM.vehicles) { hitTargets.push(v.hit, v.bodyHit); }
for (const j of [1, 2]) hitTargets.push(SCENE.levers[j].hit);

function pick(ev) {
  const r = renderer.domElement.getBoundingClientRect();
  mouse.x = ((ev.clientX - r.left) / r.width) * 2 - 1;
  mouse.y = -((ev.clientY - r.top) / r.height) * 2 + 1;
  raycaster.setFromCamera(mouse, camera);
  const hits = raycaster.intersectObjects(hitTargets, false);
  let best = null;
  for (const h of hits) {
    const u = h.object.userData;
    if (u.kind === 'coupling' && (!u.v.cplF || !u.v.model.root.visible)) continue;
    if (u.kind === 'vehicle' && !u.v.model.root.visible) continue;
    const pri = u.kind === 'coupling' ? 0 : u.kind === 'lever' ? 1 : 2;
    if (!best || pri < best.pri || (pri === best.pri && h.distance < best.d)) best = { pri, d: h.distance, u };
  }
  return best ? best.u : null;
}
renderer.domElement.addEventListener('pointermove', ev => {
  if (GAME.state !== 'play') { hover = null; return; }
  hover = pick(ev);
  const tt = $('tooltip');
  if (hover) {
    let txt = '';
    if (hover.kind === 'coupling') { const a = hover.v, b = a.cplF; txt = `✂ Uncouple ${a.kind === 'loco' ? 'loco' : wagonName(a.type)} | ${b.kind === 'loco' ? 'loco' : wagonName(b.type)}`; }
    else if (hover.kind === 'lever') { const j = hover.j; txt = `Point ${j === 1 ? 'A' : 'B'} — click to switch${pointLocked(j) ? ' (locked: occupied)' : ''}`; }
    else if (hover.kind === 'vehicle') {
      const v = hover.v;
      if (v.kind === 'loco') txt = 'Loco “Bramble” — click to whistle';
      else { const i = GAME.puzzle ? GAME.puzzle.target.indexOf(v.type) : -1; txt = `${wagonName(v.type)} — ${WAGON_TYPES[v.type].desc}${i >= 0 ? ` · wanted at position ${i + 1}` : ' · not needed'}`; }
    }
    tt.textContent = txt; tt.style.left = ev.clientX + 16 + 'px'; tt.style.top = ev.clientY + 14 + 'px'; tt.classList.add('show');
    renderer.domElement.style.cursor = hover.kind === 'coupling' ? 'crosshair' : 'pointer';
  } else { tt.classList.remove('show'); renderer.domElement.style.cursor = ''; }
});
renderer.domElement.addEventListener('pointerdown', ev => { downPos = [ev.clientX, ev.clientY]; AUDIO.init(); });
renderer.domElement.addEventListener('pointerup', ev => {
  if (!downPos || Math.hypot(ev.clientX - downPos[0], ev.clientY - downPos[1]) > 6) return;
  if (GAME.state !== 'play' || AP.active) return;
  const h = pick(ev);
  if (!h) return;
  if (h.kind === 'coupling') doUncouple(h.v);
  else if (h.kind === 'lever') togglePoint(h.j);
  else if (h.kind === 'vehicle' && h.v.kind === 'loco') { AUDIO.whistle(0.7); for (let i = 0; i < 8; i++) setTimeout(() => { const c = SIM.loco.model.root.localToWorld(new THREE.Vector3(-0.95, 4.1, 0.4)); emit(c, { x: rr(-.3, .3), y: rr(2, 3), z: rr(-.3, .3) }, 0.5, 1.2, [1, 1, 1], 0.7); }, i * 60); }
});

// keyboard: direction relative to the screen
function screenDirSign() {
  const a = new THREE.Vector3(0, 0, 0).project(camera), b = new THREE.Vector3(10, 0, 0).project(camera);
  if (GAME.camMode === 'cab') return 1;
  return b.x >= a.x ? 1 : -1;
}
window.addEventListener('keydown', ev => {
  if (ev.target && (ev.target.tagName === 'INPUT' && ev.target.type === 'text')) return;
  AUDIO.init();
  const k = ev.key;
  if (k === 'Escape') { if (GAME.state === 'play' && overlayOpen()) showOverlay(null); else if (GAME.state === 'play') showOverlay('pause'); return; }
  if (GAME.state !== 'play') return;
  GAME.keys[k.toLowerCase()] = true;
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' '].includes(k)) ev.preventDefault();
  if (AP.active) { if (k === ' ') { AP.stop(); toast('Autopilot stopped'); } return; }
  switch (k.toLowerCase()) {
    case ' ': GAME.lever = 0; $('throttle').value = 0; break;
    case '1': case 'q': togglePoint(1); break;
    case '2': case 'e': togglePoint(2); break;
    case 'h': requestHint(); break;
    case 'z': case 'backspace': doUndo(); break;
    case 'c': cycleCam(); break;
    case 'w': AUDIO.whistle(0.7); break;
    case 'r': if (ev.shiftKey) restartPuzzle(); break;
    case 'n': GAME.badges = !GAME.badges; updateBadges(); break;
  }
});
window.addEventListener('keyup', ev => { GAME.keys[ev.key.toLowerCase()] = false; if (!anyDriveKey()) GAME.latch = false; });
function anyDriveKey() { const K = GAME.keys; return K['arrowleft'] || K['arrowright'] || K['a'] || K['d']; }

// on-screen hold buttons
function holdBtn(id, dir) {
  const el = $(id);
  const on = e => { e.preventDefault(); AUDIO.init(); GAME.hold = dir; el.classList.add('down'); };
  const off = () => { if (GAME.hold === dir) GAME.hold = 0; el.classList.remove('down'); GAME.latch = false; };
  el.addEventListener('pointerdown', on); el.addEventListener('pointerup', off); el.addEventListener('pointerleave', off); el.addEventListener('pointercancel', off);
}
holdBtn('btnRev', -1); holdBtn('btnFwd', 1);
$('throttle').addEventListener('input', e => { GAME.lever = +e.target.value / 100; });
$('throttle').addEventListener('dblclick', e => { GAME.lever = 0; e.target.value = 0; });

// ---------------------------------------------------------------------------
//  Main loop
// ---------------------------------------------------------------------------
const clock = new THREE.Clock();
let chuffAcc = 0, tickAcc = 0, cineT = 0, hudT = 0;
function driveTarget() {
  if (AP.active) return AP.update(GAME.dtSim);
  if (GAME.state !== 'play' || GAME.won || overlayOpen()) return 0;
  const K = GAME.keys;
  const slow = K['shift'] ? 0.3 : 1;
  if (GAME.hold) return GAME.latch ? 0 : GAME.hold * GAME.vmax * slow;
  let kd = 0;
  if (K['arrowright'] || K['d']) kd += 1;
  if (K['arrowleft'] || K['a']) kd -= 1;
  if (kd) return GAME.latch ? 0 : kd * screenDirSign() * GAME.vmax * slow;
  return GAME.lever * GAME.vmax;
}
function physics(dt) {
  GAME.dtSim = dt;
  let vt = driveTarget();
  if (GAME.assist && vt !== 0 && !AP.active) {
    const ah = clearanceAhead(Math.sign(vt));
    const vl = Math.sqrt(2 * 2.0 * Math.max(0, ah.dist - 0.2)) + 0.7;
    vt = Math.sign(vt) * Math.min(Math.abs(vt), vl);
  }
  const blk = block(SIM.loco);
  const nW = blk.length - 1;
  const acc = 1.7 / (1 + 0.07 * nW), brake = 3.2;
  let v = SIM.speed;
  if (v !== 0 && Math.sign(vt) !== Math.sign(v)) { const nv = v - Math.sign(v) * brake * dt; v = Math.sign(nv) !== Math.sign(v) ? 0 : nv; }
  else if (Math.abs(vt) > Math.abs(v)) v = Math.sign(vt) * Math.min(Math.abs(vt), Math.abs(v) + acc * dt);
  else v = Math.sign(vt || v) * Math.max(Math.abs(vt), Math.abs(v) - brake * dt);
  if (Math.abs(v) < 0.005 && vt === 0) v = 0;
  // start of a new move?
  if (v !== 0 && Math.sign(v) !== GAME.lastDir) {
    if (GAME.state === 'play') {
      pushUndo();
      GAME.moves++; GAME.lastDir = Math.sign(v);
      GAME.timing = true;
      steamCocks(); AUDIO.hiss(1.0, 0.12);
      hideHint();
      if (GAME.moves === 6) tip('hint', 'Stuck? Press H for a hint from the solver — it knows the optimal next move.');
    }
  }
  SIM.speed = v;
  if (v === 0) return;
  let d = v * dt;
  const steps = Math.ceil(Math.abs(d) / 0.05);
  const ds = d / steps;
  let moved = 0;
  for (let i = 0; i < steps; i++) {
    const res = stepBlock(ds);
    moved += Math.abs(res.moved);
    if (res.event) { handleEvent(res.event, Math.abs(v)); break; }
  }
  chuffAcc += moved; tickAcc += moved;
  const circ = TAU * 0.62 / 4;
  if (chuffAcc > circ) {
    chuffAcc -= circ; if (chuffAcc > circ) chuffAcc = 0;
    const effort = clamp(0.35 + Math.abs(vt) / GAME.vmax * 0.5 + nW * 0.04, 0.2, 1);
    const pan = clamp(SIM.loco.model.root.position.clone().project(camera).x, -1, 1) * 0.7;
    AUDIO.chuff(effort, pan); puffSmoke(effort);
  }
  if (tickAcc > 9.1) {
    tickAcc = 0;
    blk.forEach((veh, i) => setTimeout(() => { const pan = clamp(veh.model.root.position.clone().project(camera).x, -1, 1) * 0.8; AUDIO.tick(pan, 0.1); setTimeout(() => AUDIO.tick(pan, 0.08), 90 / Math.max(0.5, Math.abs(SIM.speed))); }, i * 1000 * WAG_LEN / Math.max(1, Math.abs(SIM.speed) * 8)));
  }
}
function handleEvent(ev, impact) {
  SIM.speed = 0;
  GAME.lever = 0; $('throttle').value = 0;
  if (anyDriveKey() || GAME.hold) GAME.latch = true;
  const rough = impact > ROUGH_SPEED;
  if (ev.type === 'couple') {
    AUDIO.clank(clamp(impact / 2, 0.4, 1.6));
    consistSig = '';
    if (AP.active) AP.coupled = true;
    if (rough && GAME.state === 'play') { GAME.rough++; shake = 0.6; toast(`Rough shunt! ${(impact * 2.237).toFixed(0)} mph — the guard spilled his tea.`, 'warn'); }
    else if (!AP.active) { toast(`Coupled to ${ev.b.kind === 'loco' ? 'the loco' : wagonName(ev.b.type)}`); tip('couple', 'Coupled! To leave wagons behind, stop and click a coupling in the yard — or a ✂ under “Your train”.'); }
  } else if (ev.type === 'buffer') {
    AUDIO.thud(clamp(impact / 2, 0.3, 1.5));
    if (rough && GAME.state === 'play') { GAME.rough++; shake = 0.8; toast('Crunch! You hit the buffer stops too hard.', 'warn'); }
  } else if (ev.type === 'against') {
    toast(`Stop! Point ${ev.j === 1 ? 'A' : 'B'} is set against you. Switch it before backing out.`, 'warn', 4000);
    flashLever(ev.j); AUDIO.ui(220);
  } else if (ev.type === 'foul') {
    const o = ev.o;
    toast(`Stop! ${o.kind === 'loco' ? 'The loco' : 'The ' + wagonName(o.type)} is foul of the points — you'd sideswipe it.`, 'warn', 4200);
    AUDIO.ui(220);
    if (AP.active) { AP.stop(); }
  }
}

function animateScene(dt, t) {
  for (const j of [1, 2]) {
    const P = SIM.points[j];
    P.anim += (P.set - P.anim) * Math.min(1, dt * 7);
    setBlades(j, P.anim);
    const L = SCENE.levers[j];
    L.lever.rotation.z = lerp(0.5, -0.5, P.anim);
    L.disc.rotation.y = P.anim * Math.PI / 2;
    L.flash = Math.max(0, (L.flash || 0) - dt * 1.5);
    const hov = hover && hover.kind === 'lever' && hover.j === j;
    const target = L.flash > 0 ? 0.9 * Math.abs(Math.sin(t * 14)) : L.hint ? 0.5 + 0.5 * Math.sin(t * 5) : hov ? 0.9 : 0;
    L.ring.material.opacity += (target - L.ring.material.opacity) * Math.min(1, dt * 10);
    L.ring.material.color.set(L.flash > 0 ? 0xff5040 : L.hint ? 0x7fe0ff : 0xffd36b);
  }
  for (const v of SIM.vehicles) v.updateMesh();
  // hover visuals
  if (hover && hover.kind === 'vehicle') placeRing(hoverRing, hover.v); else placeRing(hoverRing, null);
  if (hover && hover.kind === 'coupling' && hover.v.cplF) {
    cplRing.visible = true; cplRing.position.copy(couplingPos(hover.v));
    cplRing.rotation.y = hover.v.model.root.rotation.y + Math.PI / 2;
    cplRing.scale.setScalar(1 + 0.08 * Math.sin(t * 8));
  } else cplRing.visible = false;
  if (hintData && hintData.cut && hintData.cut.cplF) {
    hintCpl.visible = true; hintCpl.position.copy(couplingPos(hintData.cut));
    hintCpl.rotation.y = hintData.cut.model.root.rotation.y + Math.PI / 2;
    hintCpl.scale.setScalar(1 + 0.15 * Math.sin(t * 5));
  } else hintCpl.visible = false;
  if (hintData && hintData.leave) placeRing(hintRing, hintData.leave); else placeRing(hintRing, null);
  hintRing.children[0].material.opacity = 0.6 + 0.4 * Math.sin(t * 5);
  for (const w of SIM.wagons) if (w.badge.visible) w.badge.position.y = 4.6 + 0.12 * Math.sin(t * 2 + w.type);
  // fire flicker
  SIM.loco.model.fireMat.emissiveIntensity = 0.7 + 0.4 * Math.sin(t * 13) * Math.sin(t * 7.3);
  cabLight.intensity = (2 + TOD[GAME.tod].night * 10) * (0.85 + 0.15 * Math.sin(t * 11));
  // idle smoke
  idleSmokeT -= dt;
  if (idleSmokeT < 0) {
    idleSmokeT = Math.abs(SIM.speed) > 0.05 ? 0.25 : 0.45;
    const c = chimneyPos(); const g = rr(0.5, 0.65);
    emit(c, { x: rr(-.2, .2), y: rr(1.0, 1.6), z: rr(-.2, .2) }, 0.8, 3.5, [g, g, g], 0.3, 1.8);
    if (rand() < 0.15) { const p = SIM.loco.model.root.localToWorld(new THREE.Vector3(-0.45, 3.45, 0)); emit(p, { x: rr(-.2, .2), y: 1.8, z: rr(-.2, .2) }, 0.4, 1.0, [1, 1, 1], 0.5); }
  }
}

function updateCamera(dt, t) {
  if (fly) {
    fly.t = Math.min(1, fly.t + dt / 1.4);
    const e = smooth(fly.t);
    camera.position.lerpVectors(fly.p0, fly.p1, e);
    controls.target.lerpVectors(fly.t0, fly.t1, e);
    if (fly.t >= 1) fly = null;
  }
  if (GAME.camMode === 'cine') {
    cineT += dt * 0.05;
    const r = 52, cx = 8, cz = -4;
    camera.position.set(cx + Math.sin(cineT) * r, 20 + 6 * Math.sin(cineT * 0.7), cz + Math.cos(cineT) * r * 0.8 + 10);
    controls.target.set(cx, 0, cz);
    camera.lookAt(controls.target);
    return;
  }
  if (GAME.camMode === 'follow' && !fly) {
    const p = SIM.loco.model.root.position;
    const blk = block(SIM.loco);
    const mid = new THREE.Vector3(); blk.forEach(v => mid.add(v.model.root.position)); mid.divideScalar(blk.length);
    const desired = mid.clone().lerp(p, 0.4); desired.y = 1.5;
    const delta = desired.sub(controls.target).multiplyScalar(Math.min(1, dt * 2.5));
    controls.target.add(delta); camera.position.add(delta);
  }
  if (GAME.camMode === 'cab') {
    if (Math.abs(SIM.speed) > 0.05) lookDir = Math.sign(SIM.speed);
    const root = SIM.loco.model.root;
    const eye = root.localToWorld(new THREE.Vector3(lookDir > 0 ? -1.3 : -2.6, 3.55, 1.75));
    const look = root.localToWorld(new THREE.Vector3(lookDir * 40, 0.6, 0.4));
    camera.position.lerp(eye, Math.min(1, dt * 8));
    const cur = new THREE.Vector3(); camera.getWorldDirection(cur);
    const want = look.sub(camera.position).normalize();
    cur.lerp(want, Math.min(1, dt * 4));
    camera.lookAt(camera.position.clone().add(cur));
    return;
  }
  controls.update();
  // keep target on the board
  controls.target.x = clamp(controls.target.x, BOARD.x0, BOARD.x1);
  controls.target.z = clamp(controls.target.z, BOARD.z0, BOARD.z1);
  if (shake > 0) {
    shake = Math.max(0, shake - dt * 1.5);
    camera.position.x += (Math.random() - 0.5) * shake * 0.5; camera.position.y += (Math.random() - 0.5) * shake * 0.5;
  }
}

function updateHUD(dt) {
  if (GAME.state !== 'play') return;
  if (GAME.timing && !GAME.won) GAME.time += dt;
  hudT -= dt;
  if (hudT > 0) return;
  hudT = 0.1;
  const mph = Math.abs(SIM.speed) * 2.237;
  $('speedo').innerHTML = `${mph.toFixed(1)}<small> mph ${SIM.speed > 0.01 ? '▶' : SIM.speed < -0.01 ? '◀' : '■'}</small>`;
  const needle = clamp(SIM.speed / GAME.vmax, -1, 1);
  $('needle').style.transform = `rotate(${needle * 70}deg)`;
  const dir = Math.abs(SIM.speed) > 0.01 ? Math.sign(SIM.speed) : (GAME.lastDir || 1);
  const ah = clearanceAhead(dir);
  const what = ah.kind === 'vehicle' ? (ah.target.kind === 'loco' ? 'loco' : wagonName(ah.target.type)) : (ah.route === 0 ? 'headshunt stops' : `Siding ${ah.route} stops`);
  $('clearance').textContent = `${dir > 0 ? '▶' : '◀'} ${Math.max(0, ah.dist).toFixed(1)} m to ${what}`;
  $('clearance').classList.toggle('near', ah.dist < 6);
  updateStats(); updateConsist(); updatePointsUI(); updateTargetProgress(); drawMap();
  $('btnHint').disabled = !SOLVER.ready;
  $('btnSolve').disabled = !SOLVER.ready;
}

function frame() {
  requestAnimationFrame(frame);
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;
  const sdt = dt * (AP.active ? GAME.timeScale : 1);
  physics(sdt);
  if (Math.abs(SIM.speed) < 0.001 && GAME.state === 'play') { if (!GAME.restState || GAME._restDirty) { GAME.restState = saveState(); GAME._restDirty = false; } }
  else GAME._restDirty = true;
  checkWin();
  animateScene(dt, t);
  updateParticles(dt);
  updateCamera(dt, t);
  updateHUD(dt);
  renderer.render(scene, camera);
}

// ---------------------------------------------------------------------------
//  Live track diagram
// ---------------------------------------------------------------------------
const MAP = { cv: $('minimap'), x0: -30, x1: 52, z0: -11.2, z1: 1.6 };
MAP.ctx = MAP.cv.getContext('2d');
MAP.s = (MAP.cv.width - 40) / (MAP.x1 - MAP.x0);
MAP.pt = (x, z) => [20 + (x - MAP.x0) * MAP.s, 26 + (z - MAP.z0) * MAP.s * 1.55];
MAP.pieces = trackPieces().map(pc => { const pts = []; for (let u = Math.max(0, pc.a); u <= pc.b; u += 0.6) { const p = worldAt(pc.r, u); pts.push(MAP.pt(p.x, p.z)); } return { name: pc.name, pts }; });
function drawMap() {
  const g = MAP.ctx, W = MAP.cv.width, H = MAP.cv.height;
  g.clearRect(0, 0, W, H);
  const A = SIM.points[1].set, B = SIM.points[2].set;
  const active = { H: true, S1: A === 0, L: A === 1, S2: A === 1 && B === 0, S3: A === 1 && B === 1 };
  g.lineCap = 'round';
  for (const pass of [0, 1]) for (const pc of MAP.pieces) {
    const on = active[pc.name];
    if ((pass === 1) !== on) continue;
    g.strokeStyle = on ? '#efe4c4' : 'rgba(239,228,196,0.28)'; g.lineWidth = on ? 4 : 3;
    g.beginPath(); pc.pts.forEach((p, i) => i ? g.lineTo(...p) : g.moveTo(...p)); g.stroke();
  }
  // buffers & clearance marks
  g.fillStyle = '#c0392b';
  for (let r = 1; r <= 3; r++) { const p = worldAt(r, TRACK.ubuf[r] + 0.3), q = MAP.pt(p.x, p.z); g.fillRect(q[0], q[1] - 7, 4, 14); }
  { const q = MAP.pt(worldAt(1, -0.3).x, 0); g.fillRect(q[0] - 4, q[1] - 7, 4, 14); }
  g.font = 'bold 15px Georgia'; g.fillStyle = '#f1d58c'; g.textBaseline = 'middle';
  for (let r = 1; r <= 3; r++) { const p = worldAt(r, TRACK.ubuf[r]), q = MAP.pt(p.x, p.z); g.fillText(`S${r}`, q[0] + 9, q[1]); }
  const qh = MAP.pt(-27, 0); g.fillText('HEADSHUNT', qh[0] + 4, qh[1] + 18);
  // point labels
  for (const [j, u, r] of [[1, TRACK.J1, 1], [2, TRACK.J2, 2]]) {
    const p = worldAt(r, u), q = MAP.pt(p.x, p.z);
    const locked = !!pointLocked(j);
    g.fillStyle = locked ? '#7a3a2a' : '#24425e'; g.beginPath(); g.arc(q[0] - 2, q[1] + 15, 9, 0, TAU); g.fill();
    g.fillStyle = '#fff'; g.font = 'bold 12px Georgia'; g.textAlign = 'center'; g.fillText(j === 1 ? 'A' : 'B', q[0] - 2, q[1] + 16); g.textAlign = 'left';
  }
  // vehicles
  const p = GAME.puzzle;
  for (const v of SIM.vehicles) {
    if (!v.model.root.visible) continue;
    const ps = v.pose(), q = MAP.pt(ps.x, ps.z);
    const q2 = MAP.pt(ps.x + Math.cos(ps.h), ps.z - Math.sin(ps.h));
    g.save(); g.translate(q[0], q[1]); g.rotate(Math.atan2(q2[1] - q[1], q2[0] - q[0]));
    const L = (v.len - 0.5) * MAP.s, Wd = 16;
    g.fillStyle = v.kind === 'loco' ? '#2c6b40' : WAGON_TYPES[v.type].color;
    g.strokeStyle = v.kind === 'loco' ? '#f1d58c' : 'rgba(0,0,0,0.7)'; g.lineWidth = 2;
    g.beginPath(); g.roundRect(-L / 2, -Wd / 2, L, Wd, 3); g.fill(); g.stroke();
    if (v.kind === 'loco') { g.fillStyle = '#111'; g.fillRect(L / 2 - 8, -3, 5, 6); }
    if (v.cplF) { g.strokeStyle = '#f1d58c'; g.lineWidth = 2; g.beginPath(); g.moveTo(L / 2, 0); g.lineTo(L / 2 + 0.5 * MAP.s, 0); g.stroke(); }
    g.restore();
    const ti = p && v.kind === 'wagon' ? p.target.indexOf(v.type) : -1;
    if (ti >= 0) {
      g.fillStyle = '#e8b64c'; g.beginPath(); g.arc(q[0], q[1] - 16, 9, 0, TAU); g.fill();
      g.fillStyle = '#2a1a04'; g.font = 'bold 13px Georgia'; g.textAlign = 'center'; g.fillText(ti + 1, q[0], q[1] - 15); g.textAlign = 'left';
    }
  }
}

// lamp halos (night)
const haloTex = (() => { const c = canvas(64, 64), g = c.getContext('2d'); const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,220,150,1)'); gr.addColorStop(0.25, 'rgba(255,190,110,0.45)'); gr.addColorStop(1, 'rgba(255,170,80,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
const halos = [];
function addHalo(parent, pos, size) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }));
  s.position.copy(pos); s.scale.set(size, size, 1); parent.add(s); halos.push(s);
}
SCENE.lamps.forEach(p => addHalo(scene, p, 3.2));
addHalo(SIM.loco.model.root, new THREE.Vector3(3.95, 1.38, 0.85), 1.4);
addHalo(SIM.loco.model.root, new THREE.Vector3(3.95, 1.38, -0.85), 1.4);
addHalo(SIM.loco.model.root, new THREE.Vector3(-3.95, 1.38, 0.85), 1.4);
function setHalos(n) { halos.forEach(h => h.material.opacity = n * 0.9); }

// first-time coaching tips
STORE.tips = STORE.tips || {};
function tip(id, text) {
  if (STORE.tips[id] || GAME.demo || AP.active) return;
  STORE.tips[id] = 1; persist();
  setTimeout(() => toast('💡 ' + text, 'tip', 7000), 300);
}

// ---------------------------------------------------------------------------
//  Overlays
// ---------------------------------------------------------------------------
function overlayOpen() { return [...document.querySelectorAll('.overlay')].some(o => !o.classList.contains('hidden')); }
function showOverlay(name) {
  document.querySelectorAll('.overlay').forEach(o => o.classList.toggle('hidden', o.id !== 'ov-' + name));
}
function onSolverReady() {
  $('solverStatus').textContent = `Solver ready · ${SOLVER.size.toLocaleString()} yard states mapped`;
  document.querySelectorAll('[data-needs-solver]').forEach(b => b.disabled = false);
  updateStats();
}

function confetti() {
  const c = $('confetti'), g = c.getContext('2d');
  c.width = window.innerWidth; c.height = window.innerHeight;
  const cols = ['#e8b64c', '#b3241c', '#2f6ea3', '#1d4a2b', '#f2efe6'];
  const parts = Array.from({ length: 160 }, () => ({ x: Math.random() * c.width, y: -20 - Math.random() * c.height * 0.5, vx: rr(-1, 1), vy: rr(2, 5), r: rr(0, TAU), vr: rr(-0.2, 0.2), s: rr(6, 12), c: cols[(Math.random() * cols.length) | 0] }));
  let n = 0;
  const step = () => {
    g.clearRect(0, 0, c.width, c.height);
    for (const p of parts) { p.x += p.vx; p.y += p.vy; p.r += p.vr; p.vx += Math.sin(n * 0.05 + p.y * 0.01) * 0.05; g.save(); g.translate(p.x, p.y); g.rotate(p.r); g.fillStyle = p.c; g.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); g.restore(); }
    if (n++ < 260) requestAnimationFrame(step); else g.clearRect(0, 0, c.width, c.height);
  };
  step();
}

// buttons
function bind(id, fn) { const el = $(id); if (el) el.addEventListener('click', e => { AUDIO.init(); AUDIO.ui(); fn(e); }); }
document.querySelectorAll('[data-diff]').forEach(b => b.addEventListener('click', () => { AUDIO.init(); AUDIO.ui(); newPuzzle(b.dataset.diff); }));
bind('btnDaily', dailyPuzzle);
bind('btnHowTo', () => showOverlay('help'));
bind('btnHelp', () => showOverlay('help'));
bind('helpClose', () => { STORE.seenHelp = true; persist(); showOverlay(GAME.state === 'play' ? null : 'title'); });
bind('btnHint', requestHint);
bind('hintClose', hideHint);
bind('hintShow', () => { if (hintData) { AP.start('step'); } });
bind('btnUndo', doUndo);
let confirmAction = null;
function askConfirm(title, text, yes, action) {
  $('confirmTitle').textContent = title; $('confirmText').textContent = text; $('confirmYes').textContent = yes;
  confirmAction = action; showOverlay('confirm'); $('confirmYes').focus();
}
bind('confirmYes', () => { const a = confirmAction; confirmAction = null; showOverlay(null); if (a) a(); });
bind('confirmNo', () => { confirmAction = null; showOverlay(null); });
bind('btnRestart', () => askConfirm('Restart puzzle?', 'Put every wagon back where it started and reset the move count.', 'Restart', restartPuzzle));
bind('btnNew', () => showOverlay('newgame'));
bind('btnSolve', () => { if (AP.active) { AP.stop(); return; } askConfirm('Watch a demonstration?', 'The driver will finish the puzzle the optimal way from where you are now. This run won’t count for stars.', 'Start demo', () => { AP.start('solve'); GAME.timeScale = 2; }); });
bind('btnFast', () => { GAME.timeScale = GAME.timeScale >= 4 ? 1 : GAME.timeScale * 2; $('btnFast').textContent = `⏩ ${GAME.timeScale}×`; });
bind('btnStopAP', () => { AP.stop(); toast('Autopilot stopped'); });
bind('btnCam', cycleCam);
bind('btnSettings', () => showOverlay('settings'));
bind('settingsClose', () => showOverlay(GAME.state === 'play' ? null : 'title'));
bind('btnTitle', () => { showOverlay('title'); });
bind('ptA', () => togglePoint(1));
bind('ptB', () => togglePoint(2));
bind('btnStop', () => { GAME.lever = 0; $('throttle').value = 0; if (AP.active) AP.stop(); });
bind('winNext', () => showOverlay('newgame'));
bind('winReplay', () => restartPuzzle());
bind('winClose', () => showOverlay(null));
bind('pauseResume', () => showOverlay(null));
bind('pauseMenu', () => showOverlay('title'));
bind('ngClose', () => showOverlay(GAME.state === 'play' ? null : 'title'));
bind('btnCopyCode', () => { navigator.clipboard && navigator.clipboard.writeText(GAME.puzzle.code); toast('Puzzle code copied: ' + GAME.puzzle.code); });
bind('btnLoadCode', () => {
  const p = parseCode($('codeInput').value);
  if (!p) { toast('That code is not a valid puzzle (format: abc.de.fgh:abcde)', 'warn'); return; }
  startPuzzle(p, 'Custom puzzle');
});
bind('puzzleCode', () => $('btnCopyCode').click());
bind('btnContinue', () => {
  const l = STORE.last && parseCode(STORE.last.code);
  if (l) startPuzzle(l, STORE.last.label); else newPuzzle('easy');
});
document.querySelectorAll('[data-view]').forEach(b => b.addEventListener('click', () => { if (GAME.camMode !== 'orbit') setCamMode('orbit'); flyTo(b.dataset.view); }));

// settings
const setTodSel = $('setTod'), setAssist = $('setAssist'), setBadges = $('setBadges'), setVol = $('setVol'), setShadows = $('setShadows');
setTodSel.value = STORE.settings.tod || 'day';
setAssist.checked = STORE.settings.assist !== false;
setBadges.checked = STORE.settings.badges !== false;
setVol.value = STORE.settings.vol != null ? STORE.settings.vol : 70;
setShadows.checked = STORE.settings.shadows !== false;
function applySettings() {
  setTOD(setTodSel.value);
  GAME.assist = setAssist.checked; GAME.badges = setBadges.checked; updateBadges();
  AUDIO.setVolume(setVol.value / 100);
  renderer.shadowMap.enabled = setShadows.checked;
  scene.traverse(o => { if (o.material) { const ms = Array.isArray(o.material) ? o.material : [o.material]; ms.forEach(m => m.needsUpdate = true); } });
  Object.assign(STORE.settings, { tod: setTodSel.value, assist: GAME.assist, badges: GAME.badges, vol: +setVol.value, shadows: setShadows.checked });
  persist();
}
[setTodSel, setAssist, setBadges, setVol, setShadows].forEach(el => el.addEventListener('change', applySettings));
setVol.addEventListener('input', () => AUDIO.setVolume(setVol.value / 100));
bind('btnMute', () => { AUDIO.setMuted(!AUDIO.muted); $('btnMute').classList.toggle('off', AUDIO.muted); $('btnMute').textContent = AUDIO.muted ? '🔇' : '🔊'; });
document.querySelectorAll('[data-tod]').forEach(b => b.addEventListener('click', () => { setTodSel.value = b.dataset.tod; applySettings(); }));

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  partMat.uniforms.scale.value = window.innerHeight * 0.6;
});

// ---------------------------------------------------------------------------
//  Boot
// ---------------------------------------------------------------------------
applySettings();
// a pretty idle arrangement behind the title screen
placeVehicles({ start: [[], [0, 3, 5], [1, 6, 2], [4, 7]], target: [0, 1, 2, 3, 4] });
SIM.loco.u = 18; SIM.wagons[4].u = -100;
{ const w = SIM.wagons[4]; w.model.root.visible = true; w.u = SIM.loco.b + 3; w.route = 0; SIM.loco.cplF = w; w.cplR = SIM.loco; w.u = SIM.loco.b + WAG_LEN / 2; }
SIM.wagons[7].model.root.visible = true; SIM.wagons[7].route = 0; SIM.wagons[7].u = -100;
for (const v of SIM.vehicles) v.updateMesh();
SIM.wagons[7].model.root.visible = false;
makeThumbs();
setCamMode('cine');
showOverlay('title');
$('btnContinue').style.display = STORE.last ? '' : 'none';
$('titleStats').textContent = STORE.solved ? `Puzzles solved: ${STORE.solved} · Stars earned: ${STORE.stars}` : '';
document.querySelectorAll('[data-needs-solver]').forEach(b => b.disabled = true);
$('loader').classList.add('done');
frame();
window.__dbg = { newPuzzle, requestHint, hover: () => hover, SIM, GAME, TRACK, AP, block, clearanceAhead, abstractState, stepBlock, startPuzzle, togglePoint, uncouple, saveState, camera, controls, solverCall, canonical, setCamMode, flyTo, renderer };
