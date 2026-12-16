import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

// ===========================================================================
//  Utilities
// ===========================================================================
const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = t => t * t * (3 - 2 * t);

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
let rand = mulberry32(12345);           // scenery randomness (deterministic)
const rr = (a, b) => a + (b - a) * rand();

// value noise for textures
function makeNoise(seed) {
  const r = mulberry32(seed);
  const P = new Float32Array(256 * 256);
  for (let i = 0; i < P.length; i++) P[i] = r();
  const at = (x, y) => P[((y & 255) << 8) | (x & 255)];
  function n(x, y) {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = x - xi, yf = y - yi;
    const u = smooth(xf), v = smooth(yf);
    return lerp(lerp(at(xi, yi), at(xi + 1, yi), u), lerp(at(xi, yi + 1), at(xi + 1, yi + 1), u), v);
  }
  return function fbm(x, y, oct = 4) {
    let s = 0, a = 0.5, f = 1, norm = 0;
    for (let i = 0; i < oct; i++) { s += a * n(x * f, y * f); norm += a; a *= 0.5; f *= 2.03; }
    return s / norm;
  };
}
const noise = makeNoise(7);

// ===========================================================================
//  Procedural canvas textures
// ===========================================================================
const texCache = {};
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function toTex(c, repeat = [1, 1], srgb = true) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat[0], repeat[1]);
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function speckle(ctx, w, h, n, cols, sz = [1, 3]) {
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = cols[(Math.random() * cols.length) | 0];
    const s = sz[0] + Math.random() * (sz[1] - sz[0]);
    ctx.fillRect(Math.random() * w, Math.random() * h, s, s);
  }
}

function texGravel() {
  if (texCache.gravel) return texCache.gravel;
  const c = canvas(512, 512), g = c.getContext('2d');
  g.fillStyle = '#7d776d'; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 9000; i++) {
    const v = 70 + Math.random() * 110;
    const tint = Math.random() < 0.15 ? [20, 5, -10] : [0, 0, 0];
    g.fillStyle = `rgb(${v + tint[0]},${v * 0.97 + tint[1]},${v * 0.92 + tint[2]})`;
    const s = 2 + Math.random() * 5;
    g.beginPath();
    g.ellipse(Math.random() * 512, Math.random() * 512, s, s * (0.6 + Math.random() * 0.4), Math.random() * 3, 0, TAU);
    g.fill();
  }
  speckle(g, 512, 512, 3000, ['#3b3833', '#55504a', '#2c2a27'], [1, 3]);
  return (texCache.gravel = toTex(c, [1, 1]));
}

function texWood(base = '#6b4a2e', planks = 0, w = 256, h = 256) {
  const c = canvas(w, h), g = c.getContext('2d');
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 260; i++) {
    const y = Math.random() * h;
    g.strokeStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,240,220'},${0.04 + Math.random() * 0.08})`;
    g.lineWidth = 0.5 + Math.random() * 2;
    g.beginPath(); g.moveTo(0, y);
    for (let x = 0; x <= w; x += 16) g.lineTo(x, y + Math.sin(x * 0.03 + i) * 1.5);
    g.stroke();
  }
  if (planks) {
    for (let i = 1; i < planks; i++) {
      const y = (i * h) / planks;
      g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillRect(0, y - 1, w, 2);
      g.fillStyle = 'rgba(255,255,255,0.08)'; g.fillRect(0, y + 1, w, 1);
    }
  }
  return c;
}

function texBrick(col = [150, 70, 50]) {
  const key = 'brick' + col.join();
  if (texCache[key]) return texCache[key];
  const c = canvas(512, 512), g = c.getContext('2d');
  g.fillStyle = '#b7ad9b'; g.fillRect(0, 0, 512, 512);
  const bh = 16, bw = 46;
  for (let row = 0; row < 512 / bh; row++) {
    const off = (row % 2) * bw / 2;
    for (let x = -bw; x < 512 + bw; x += bw) {
      const k = 0.75 + Math.random() * 0.4;
      const burnt = Math.random() < 0.08 ? 0.6 : 1;
      g.fillStyle = `rgb(${col[0] * k * burnt | 0},${col[1] * k * burnt | 0},${col[2] * k * burnt | 0})`;
      g.fillRect(x + off + 1.5, row * bh + 1.5, bw - 3, bh - 3);
    }
  }
  speckle(g, 512, 512, 4000, ['rgba(0,0,0,0.15)', 'rgba(255,255,255,0.08)'], [1, 2]);
  // grime streaks
  for (let i = 0; i < 40; i++) {
    const x = Math.random() * 512;
    const grd = g.createLinearGradient(0, 0, 0, 512);
    grd.addColorStop(0, 'rgba(20,15,10,0)'); grd.addColorStop(1, 'rgba(20,15,10,0.18)');
    g.fillStyle = grd; g.fillRect(x, 0, 6 + Math.random() * 20, 512);
  }
  return (texCache[key] = c);
}

function texSlate() {
  if (texCache.slate) return texCache.slate;
  const c = canvas(512, 512), g = c.getContext('2d');
  g.fillStyle = '#3d4248'; g.fillRect(0, 0, 512, 512);
  const rh = 20, sw = 28;
  for (let row = 0; row < 512 / rh; row++) {
    const off = (row % 2) * sw / 2;
    for (let x = -sw; x < 512 + sw; x += sw) {
      const k = 45 + Math.random() * 30;
      g.fillStyle = `rgb(${k},${k + 4},${k + 10})`;
      g.fillRect(x + off + 1, row * rh, sw - 2, rh - 2);
    }
    g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(0, row * rh + rh - 2, 512, 2);
  }
  speckle(g, 512, 512, 2500, ['rgba(120,140,110,0.25)', 'rgba(0,0,0,0.2)'], [1, 3]);
  return (texCache.slate = c);
}

function texCorrugated(color = '#8a8f8c', rust = 0.4) {
  const c = canvas(256, 256), g = c.getContext('2d');
  for (let x = 0; x < 256; x++) {
    const s = 0.5 + 0.5 * Math.sin(x / 256 * TAU * 16);
    const v = 0.7 + 0.3 * s;
    g.fillStyle = shade(color, v); g.fillRect(x, 0, 1, 256);
  }
  for (let i = 0; i < 60 * rust; i++) {
    const x = Math.random() * 256, y = Math.random() * 256;
    const grd = g.createRadialGradient(x, y, 0, x, y, 6 + Math.random() * 24);
    grd.addColorStop(0, 'rgba(120,60,25,0.55)'); grd.addColorStop(1, 'rgba(120,60,25,0)');
    g.fillStyle = grd; g.fillRect(x - 30, y - 30, 60, 60);
  }
  return c;
}

function shade(hex, k) {
  const c = new THREE.Color(hex);
  return `rgb(${clamp(c.r * 255 * k, 0, 255) | 0},${clamp(c.g * 255 * k, 0, 255) | 0},${clamp(c.b * 255 * k, 0, 255) | 0})`;
}

// Weathered paint panel for vehicle bodies with lettering
function texPanel(opts) {
  const { w = 512, h = 256, base = '#7a2e22', planks = 0, text = [], grime = 0.5, rivets = false, vplanks = 0, diag = false } = opts;
  const c = canvas(w, h), g = c.getContext('2d');
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  // subtle variation
  for (let i = 0; i < 400; i++) {
    g.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,255,255'},${Math.random() * 0.035})`;
    g.fillRect(Math.random() * w, Math.random() * h, 4 + Math.random() * 40, 1 + Math.random() * 3);
  }
  if (planks) for (let i = 1; i < planks; i++) {
    const y = (i * h) / planks;
    g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(0, y - 1.5, w, 2.5);
    g.fillStyle = 'rgba(255,255,255,0.10)'; g.fillRect(0, y + 1, w, 1.2);
  }
  if (vplanks) for (let i = 1; i < vplanks; i++) {
    const x = (i * w) / vplanks;
    g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillRect(x - 1, 0, 2, h);
    g.fillStyle = 'rgba(255,255,255,0.08)'; g.fillRect(x + 1, 0, 1, h);
  }
  if (rivets) {
    g.fillStyle = 'rgba(0,0,0,0.35)';
    for (let x = 8; x < w; x += 22) { g.fillRect(x, 6, 3, 3); g.fillRect(x, h - 9, 3, 3); }
  }
  for (const t of text) {
    g.save();
    g.fillStyle = t.color || '#f2efe6';
    g.font = `${t.weight || 'bold'} ${t.size}px ${t.font || 'Georgia, "Times New Roman", serif'}`;
    g.textAlign = t.align || 'center'; g.textBaseline = 'middle';
    if (t.shadow) { g.shadowColor = 'rgba(0,0,0,0.6)'; g.shadowBlur = 2; g.shadowOffsetX = 1; g.shadowOffsetY = 1; }
    if (t.spacing) { try { g.letterSpacing = t.spacing + 'px'; } catch (e) { } }
    g.fillText(t.s, t.x * w, t.y * h);
    g.restore();
  }
  // grime: darker toward bottom, streaks
  const grd = g.createLinearGradient(0, 0, 0, h);
  grd.addColorStop(0, 'rgba(30,25,20,0)'); grd.addColorStop(1, `rgba(30,25,20,${0.45 * grime})`);
  g.fillStyle = grd; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 30 * grime; i++) {
    g.fillStyle = `rgba(25,20,15,${0.05 + Math.random() * 0.08})`;
    g.fillRect(Math.random() * w, Math.random() * h * 0.4, 2 + Math.random() * 6, h);
  }
  return c;
}

// ===========================================================================
//  Materials
// ===========================================================================
const M = {};
function std(color, rough = 0.7, metal = 0, extra = {}) {
  return new THREE.MeshStandardMaterial(Object.assign({ color, roughness: rough, metalness: metal }, extra));
}
function initMaterials() {
  M.black = std(0x1d1d1f, 0.6, 0.2);
  M.blackMetal = std(0x18181a, 0.45, 0.6);
  M.steel = std(0x8a8d90, 0.35, 0.85);
  M.railTop = std(0xd8d6d2, 0.3, 1.0);
  M.rust = std(0x5e3a26, 0.9, 0.3);
  M.brass = std(0xc9a14a, 0.28, 1.0);
  M.copper = std(0xb8693d, 0.3, 1.0);
  M.red = std(0xa8201a, 0.55, 0.05);
  M.white = std(0xeeeae0, 0.6, 0);
  M.cream = std(0xe7dcc0, 0.6, 0);
  M.glass = std(0x223040, 0.05, 0.6, { transparent: true, opacity: 0.55 });
  M.wheel = std(0x2a2726, 0.55, 0.55);
  M.wheelTyre = std(0x9a9692, 0.3, 0.9);
  M.coal = std(0x101012, 0.45, 0.1);
  M.lampLens = std(0xfff0c0, 0.2, 0, { emissive: 0x000000 });
  M.sleeper = std(0xffffff, 0.92, 0, { map: toTex(texWood('#5a4632', 0, 128, 128)) });
  M.ballast = std(0xffffff, 0.95, 0, { map: texGravel() });
  M.ballast.map.repeat.set(1, 1);
  M.concrete = std(0xa39e94, 0.9, 0);
  M.timber = std(0xffffff, 0.85, 0, { map: toTex(texWood('#7a5a3a', 0)) });
  M.timberDark = std(0xffffff, 0.85, 0, { map: toTex(texWood('#4a3a2a', 0)) });
  M.green = std(0x1f4a2e, 0.45, 0.1);
  M.leaf = std(0x3d5f2a, 0.85, 0);
}
