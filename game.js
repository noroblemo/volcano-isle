/* Volcano Isle — compact offline 3D open-world browser game. */
(() => {
'use strict';

const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const TAU = Math.PI * 2;
// The Blender model is authored at ~50 units tall. The world treats a human as
// ~22 units, close to the buggy and smuggler scale, so scale it once at build.
const AVATAR_SCALE = 0.44;
const EYE_HEIGHT = 17.5;
const BOOT_SPAN = 4;

function mulberry32(seed) {
  return function () {
    seed |= 0; seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
const rng = mulberry32(20261127);
const rnd = (a = 1, b = 0) => b + (a - b) * rng();
const rndi = (a, b) => Math.floor(rnd(b + 1, a));
const dist2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const fmt2 = (n) => String(n).padStart(2, '0');

function hash2(x, z) {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}
function noise2(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z);
  const xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  return lerp(lerp(hash2(xi, zi), hash2(xi + 1, zi), u),
              lerp(hash2(xi, zi + 1), hash2(xi + 1, zi + 1), u), v);
}
function fbm(x, z, octaves = 4) {
  let amp = 0.5, freq = 1, sum = 0, norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * noise2(x * freq, z * freq);
    norm += amp; amp *= 0.5; freq *= 2.03;
  }
  return sum / norm;
}
function flatTo(h, x, z, cx, cz, radius, target) {
  const d = Math.hypot(x - cx, z - cz);
  if (d >= radius) return h;
  return lerp(h, target, smoothstep(radius, radius * 0.34, d));
}

const R = 4000;
const AIRFIELD = { x: -2900, z: 900, y: 42 };
const CAMP_DEFS = [
  { name: 'NORTH COVE', x: 2500, z: -1700, y: 195 },
  { name: 'RIDGE CAMP', x: -1500, z: 2300, y: 225 },
  { name: 'BLACK SAND', x: -2600, z: -1200, y: 220 }
];
const LAKE_LEVEL = 536;

function islandHeight(x, z) {
  const r = Math.hypot(x, z) / R;
  if (r > 1.20) return -90 - (r - 1.20) * 1300;
  const coast = 32 + 350 * Math.pow(Math.max(0, 1 - r), 1.7);
  const ridges = (fbm(x * 0.00046, z * 0.00046, 4) - 0.36) * 300 * Math.max(0, 1 - r * 0.52);
  const a = Math.atan2(z, x);
  const spine = Math.pow(Math.max(0, Math.sin(a * 2.4 + 0.7)), 3) * 270 * Math.max(0, 1 - r);
  const vr = Math.hypot(x, z) / 1360;
  const cone = vr < 1.34 ? 1040 * Math.pow(Math.max(0, 1 - vr / 1.34), 1.55) : 0;
  let h = coast + ridges + spine + cone;
  const crater = Math.hypot(x, z) / 360;
  if (crater < 1) h -= 530 * Math.pow(1 - crater, 1.35);
  if (crater < 0.73) h = Math.min(h, LAKE_LEVEL - 22 + fbm(x * 0.004, z * 0.004, 3) * 10);
  h += 46 * (fbm(x * 0.0031, z * 0.0031, 3) - 0.5) * Math.max(0, 1 - r * 0.6);
  h = flatTo(h, x, z, AIRFIELD.x, AIRFIELD.z, 420, AIRFIELD.y);
  for (const c of CAMP_DEFS) h = flatTo(h, x, z, c.x, c.z, 170, c.y);
  if (r > 0.88 && h < 130) {
    const beach = 12 + fbm(x * 0.008, z * 0.008, 3) * 48;
    h = lerp(h, beach, smoothstep(0.88, 1.06, r));
  }
  return h;
}
const CRATER_HEIGHT = islandHeight(0, 0);
const normalScratch = new THREE.Vector3();
function terrainNormal(x, z) {
  const d = 12;
  const hL = groundHeight(x - d, z), hR = groundHeight(x + d, z);
  const hD = groundHeight(x, z - d), hU = groundHeight(x, z + d);
  return normalScratch.set(hL - hR, 2 * d, hD - hU).normalize();
}

/* ---------- settings ---------- */
const OUTFITS = {
  Explorer: {
    desc: 'Fedora, field coat and satchel — the classic island kit.',
    coat: '#6b4a2b', shirt: '#d8c49a', strap: '#35220f', satchel: '#4a301d',
    skin: '#b98a65', eyes: '#1c1712', hat: '#5a3a24', band: '#2e1d12',
    arm: '#6b4a2b', hand: '#b98a65', trouser: '#9c8b62', boot: '#3a2718', whip: '#2e1d12'
  },
  Ranger: {
    desc: 'Pine-green trail layers for the forest ridges.',
    coat: '#31543c', shirt: '#d7d2b2', strap: '#3b2d1f', satchel: '#6c4b2a',
    skin: '#b98a65', eyes: '#1c1712', hat: '#2e4734', band: '#c88935',
    arm: '#2e4734', hand: '#b98a65', trouser: '#4d5840', boot: '#29231b', whip: '#3b2d1f'
  },
  NightOps: {
    desc: 'Low-light greys for smuggler camps after dark.',
    coat: '#2c3638', shirt: '#8aa09a', strap: '#171d1d', satchel: '#243033',
    skin: '#b98a65', eyes: '#10191b', hat: '#222a2c', band: '#e07628',
    arm: '#222a2c', hand: '#8d725f', trouser: '#333d3e', boot: '#15191a', whip: '#171d1d'
  },
  Volcano: {
    desc: 'Ember-orange jacket built for the black sand.',
    coat: '#963c24', shirt: '#e3c9a2', strap: '#3a241c', satchel: '#5c3222',
    skin: '#b98a65', eyes: '#1c1712', hat: '#4e2e22', band: '#ffb52e',
    arm: '#963c24', hand: '#b98a65', trouser: '#4b4038', boot: '#241d19', whip: '#3a241c'
  },
  Safari: {
    desc: 'Sun-bleached khaki for long, hot crossings.',
    coat: '#b6a173', shirt: '#efe4c3', strap: '#5d4a31', satchel: '#7c5a36',
    skin: '#c7956d', eyes: '#1c1712', hat: '#8d7b52', band: '#4e3d27',
    arm: '#b6a173', hand: '#c7956d', trouser: '#8f8665', boot: '#4b3827', whip: '#5d4a31'
  }
};
const OUTFIT_ALIAS = { torso: 'coat', head: 'skin', hatBand: 'band', arm: 'arm', hand: 'hand', leg: 'trouser', boot: 'boot' };
function outfitColor(partName, palette) {
  const base = partName.replace(/[LR]$/, '');
  return palette[base] || palette[OUTFIT_ALIAS[base] || base] || null;
}
const DEFAULT_SETTINGS = {
  quality: 'Medium', renderScale: 85, shadows: true, vegetation: 62,
  drawDistance: 12000, particles: 60, rain: true, autoQuality: true,
  fov: 72, followDistance: 100, shake: 100, sensitivity: 100, invertY: false,
  aim: true, master: 75, music: 55, sfx: 85, wind: 45, dayLength: 420, liveWorld: true, hints: true,
  outfit: 'Explorer'
};
const QUALITY = {
  Low:      { pixel: 0.62, shadow: 512,  fog: 0.000120, veg: 38,  particles: 30, scale: 65 },
  Medium:   { pixel: 0.82, shadow: 1024, fog: 0.000085, veg: 62,  particles: 60, scale: 85 },
  High:     { pixel: 1.00, shadow: 1536, fog: 0.000060, veg: 80,  particles: 80, scale: 100 },
  Epic:     { pixel: 1.15, shadow: 2048, fog: 0.000045, veg: 95,  particles: 95, scale: 100 },
  Cinematic:{ pixel: 1.30, shadow: 2048, fog: 0.000037, veg: 100, particles: 100, scale: 100 }
};
const SETTING_BOUNDS = {
  renderScale: [50, 120], vegetation: [0, 100], particles: [0, 100],
  drawDistance: [3000, 30000], fov: [60, 100], followDistance: [50, 180],
  shake: [0, 150], sensitivity: [30, 200], master: [0, 100], music: [0, 100],
  sfx: [0, 100], wind: [0, 100], dayLength: [90, 900]
};
function loadSettings() {
  try {
    const raw = JSON.parse(localStorage.getItem('volcano-isle-settings') || '{}');
    const out = Object.assign({}, DEFAULT_SETTINGS, raw);
    if (!QUALITY[out.quality]) out.quality = DEFAULT_SETTINGS.quality;
    if (!OUTFITS[out.outfit]) out.outfit = DEFAULT_SETTINGS.outfit;
    for (const [key, bounds] of Object.entries(SETTING_BOUNDS)) {
      const v = Number(out[key]);
      out[key] = Number.isFinite(v) ? clamp(v, bounds[0], bounds[1]) : DEFAULT_SETTINGS[key];
    }
    for (const key of ['shadows', 'rain', 'autoQuality', 'invertY', 'liveWorld', 'hints', 'aim']) {
      out[key] = typeof raw[key] === 'boolean' ? raw[key] : DEFAULT_SETTINGS[key];
    }
    return out;
  } catch (e) { return Object.assign({}, DEFAULT_SETTINGS); }
}
const settings = loadSettings();
function saveSettings() {
  try { localStorage.setItem('volcano-isle-settings', JSON.stringify(settings)); } catch (e) {}
}
let saveTimer = 0;
function queueSaveSettings() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveSettings, 400);
}
function applySettings() {
  const q = QUALITY[settings.quality] || QUALITY.High;
  const ratio = clamp((window.devicePixelRatio || 1) * q.pixel * settings.renderScale / 100, 0.45, 2);
  renderer.setPixelRatio(ratio);
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  const shadowsOn = settings.shadows && settings.quality !== 'Low' && settings.renderScale >= 70;
  if (renderer.shadowMap.enabled !== shadowsOn) {
    renderer.shadowMap.enabled = shadowsOn;
    scene.traverse((o) => {
      if (!o.material) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) m.needsUpdate = true;
    });
  }
  sun.castShadow = shadowsOn;
  sun.shadow.radius = settings.quality === 'Low' ? 1 : 2.4;
  sun.shadow.normalBias = 1.2;
  fireLightsAllowed = shadowsOn && settings.particles >= 45;
  for (const f of fireLights) f.light.visible = false;
  if (sun.shadow.mapSize.x !== q.shadow) {
    sun.shadow.mapSize.set(q.shadow, q.shadow);
    if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
  }
  camera.fov = settings.fov;
  camera.updateProjectionMatrix();
  const fogTarget = q.fog * (15000 / clamp(settings.drawDistance, 3000, 30000));
  baseFogDensity = fogTarget;
  scene.fog.density = fogTarget;
  for (const entry of vegMeshes) {
    entry.mesh.count = Math.max(1, Math.floor(entry.full * settings.vegetation / 100));
  }
  if (rainPoints) {
    const max = rainPoints.geometry.attributes.position.count;
    rainPoints.geometry.setDrawRange(0, Math.floor(max * settings.particles / 100 * (settings.rain ? 1 : 0)));
  }
  if (rainStreaks) {
    const max = rainStreaks.geometry.attributes.position.count;
    const count = Math.floor(max * settings.particles / 100 * (settings.rain ? 1 : 0) / 2) * 2;
    rainStreaks.geometry.setDrawRange(0, count);
  }
  updateAudio(0);
  $('qualityTag').textContent = settings.quality.toUpperCase();
  queueSaveSettings();
}

/* ---------- renderer / scene ---------- */
const canvas = $('game');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
} catch (err) {
  const detail = $('loadingDetail');
  if (detail) detail.textContent = 'WEBGL UNAVAILABLE — ENABLE HARDWARE ACCELERATION OR TRY A MODERN BROWSER';
  console.error(err);
  return;
}
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

/* Procedural detail textures keep the world self-contained and add natural grain
   instead of flat, toy-like colours. Generated once, never uploaded from disk. */
const texRng = mulberry32(99331);
function makeDetailTexture(size, base, contrast, mode = 'mottle', srgb = true) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let n;
      if (mode === 'wood') n = 0.5 + Math.sin(x * 0.42 + Math.sin(y * 0.035) * 2.6) * 0.24 + (texRng() - 0.5) * 0.34;
      else if (mode === 'weave') n = ((x % 4 === 0) || (y % 4 === 0)) ? 0.12 : 0.55 + texRng() * 0.28;
      else if (mode === 'grain') n = 0.5 + Math.sin(y * 0.7) * 0.08 + (texRng() - 0.5) * 0.28;
      else n = noise2(x * 0.075, y * 0.075) * 0.62 + texRng() * 0.38;
      const v = clamp(base + (n - 0.5) * contrast, 0, 255) | 0;
      const i = (y * size + x) * 4;
      img.data[i] = v; img.data[i + 1] = v; img.data[i + 2] = v; img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  return t;
}
const TEX = {
  terrain: makeDetailTexture(128, 218, 38, 'mottle'),
  rock: makeDetailTexture(128, 202, 52, 'mottle'),
  wood: makeDetailTexture(128, 210, 42, 'wood'),
  fabric: makeDetailTexture(128, 216, 30, 'weave'),
  leaf: makeDetailTexture(128, 212, 40, 'mottle'),
  metal: makeDetailTexture(128, 214, 24, 'grain'),
  bump: makeDetailTexture(128, 128, 82, 'mottle', false)
};
TEX.terrain.repeat.set(110, 110);
TEX.rock.repeat.set(2, 2);
TEX.wood.repeat.set(2, 2);
TEX.fabric.repeat.set(2, 2);
TEX.leaf.repeat.set(1.5, 1.5);
TEX.metal.repeat.set(2, 2);
TEX.bump.repeat.set(4, 4);

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x8fa89d, 0.000058);
const camera = new THREE.PerspectiveCamera(settings.fov, window.innerWidth / window.innerHeight, 0.25, 90000);

const hemi = new THREE.HemisphereLight(0xbcd9e6, 0x3d3324, 0.8);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffe0ab, 2.5);
sun.position.set(12000, 18000, 9000);
sun.castShadow = true;
sun.shadow.camera.left = -700; sun.shadow.camera.right = 700;
sun.shadow.camera.top = 700; sun.shadow.camera.bottom = -700;
sun.shadow.camera.near = 10; sun.shadow.camera.far = 4200;
sun.shadow.bias = -0.0006;
scene.add(sun, sun.target);
const amb = new THREE.AmbientLight(0x8fa6b8, 0.25);
scene.add(amb);

const M = {
  sand: new THREE.MeshStandardMaterial({ color: 0xbda578, map: TEX.terrain, bumpMap: TEX.bump, bumpScale: 2.2, roughness: 1 }),
  grass: new THREE.MeshStandardMaterial({ color: 0x476142, map: TEX.leaf, roughness: 1 }),
  leaf: new THREE.MeshStandardMaterial({ color: 0xffffff, map: TEX.leaf, roughness: 0.94, side: THREE.DoubleSide }),
  trunk: new THREE.MeshStandardMaterial({ color: 0x6b4d36, map: TEX.wood, bumpMap: TEX.bump, bumpScale: 1.1, roughness: 1 }),
  rock: new THREE.MeshStandardMaterial({ color: 0x67675f, map: TEX.rock, bumpMap: TEX.bump, bumpScale: 1.5, roughness: 1, flatShading: true }),
  darkRock: new THREE.MeshStandardMaterial({ color: 0x3d3e39, map: TEX.rock, bumpMap: TEX.bump, bumpScale: 1.2, roughness: 1, flatShading: true }),
  wood: new THREE.MeshStandardMaterial({ color: 0x6b4b2e, map: TEX.wood, bumpMap: TEX.bump, bumpScale: 0.9, roughness: 0.96 }),
  plank: new THREE.MeshStandardMaterial({ color: 0x8a6840, map: TEX.wood, roughness: 0.94 }),
  canvas: new THREE.MeshStandardMaterial({ color: 0xdcd6be, map: TEX.fabric, roughness: 1, side: THREE.DoubleSide }),
  metal: new THREE.MeshStandardMaterial({ color: 0x3c4642, map: TEX.metal, roughness: 0.38, metalness: 0.62 }),
  barrel: new THREE.MeshStandardMaterial({ color: 0xb8412d, map: TEX.metal, roughness: 0.5, metalness: 0.35 }),
  ember: new THREE.MeshStandardMaterial({ color: 0xffa32e, emissive: 0xff6a12, emissiveIntensity: 2.8 }),
  cloth: new THREE.MeshStandardMaterial({ color: 0x344b3e, map: TEX.fabric, roughness: 1 }),
  skin: new THREE.MeshStandardMaterial({ color: 0xb98a65, roughness: 0.92 }),
  red: new THREE.MeshStandardMaterial({ color: 0xa8322b, map: TEX.fabric, roughness: 0.95 }),
  boar: new THREE.MeshStandardMaterial({ color: 0x5d4634, map: TEX.fabric, roughness: 1 }),
  bone: new THREE.MeshStandardMaterial({ color: 0xe0d9c1, roughness: 0.95 })
};
const vec = (x, y, z) => new THREE.Vector3(x, y, z);
const dummy = new THREE.Object3D();
const vegMeshes = [];
let rainPoints = null;
let rainStreaks = null;
let cloudMaterial = null;

/* ---------- terrain ---------- */
let terrain = null;
let terrainField = null;
// Exact triangle interpolation matching PlaneGeometry's index layout. Bilinear
// sampling differed from the rendered surface by metres on the volcano slopes.
function groundHeight(x, z) {
  if (!terrainField) return islandHeight(x, z);
  const { min, cell, seg, heights } = terrainField;
  const fx = clamp((x - min) / cell, 0, seg - 0.0001);
  const fz = clamp((z - min) / cell, 0, seg - 0.0001);
  const i = Math.floor(fx), j = Math.floor(fz);
  const tx = fx - i, tz = fz - j;
  const row = j * (seg + 1) + i;
  const h00 = heights[row], h10 = heights[row + 1];
  const h01 = heights[row + seg + 1], h11 = heights[row + seg + 2];
  // PlaneGeometry splits this cell along the (i,j+1)-(i+1,j) diagonal:
  // lower-left triangle when tx + tz <= 1, upper-right triangle otherwise.
  if (tx + tz <= 1) return h00 + (h10 - h00) * tx + (h01 - h00) * tz;
  return h01 * (1 - tx) + h11 * (tx + tz - 1) + h10 * (1 - tz);
}
// March a ray against the height field. Far cheaper than raycasting 165k
// triangles, and used for camera collision, weapon occlusion and AI sight.
function heightRayDistance(origin, dir, maxDist, margin = 0) {
  const steps = Math.min(96, Math.max(8, Math.ceil(maxDist / 22)));
  let prevT = 0;
  let prevDiff = origin.y - Math.max(groundHeight(origin.x, origin.z), 0) - margin;
  if (prevDiff <= 0) return 0;
  for (let i = 1; i <= steps; i++) {
    const t = maxDist * i / steps;
    const x = origin.x + dir.x * t, y = origin.y + dir.y * t, z = origin.z + dir.z * t;
    const diff = y - Math.max(groundHeight(x, z), 0) - margin;
    if (diff <= 0) {
      let lo = prevT, hi = t;
      for (let k = 0; k < 6; k++) {
        const m = (lo + hi) * 0.5;
        const mx = origin.x + dir.x * m, my = origin.y + dir.y * m, mz = origin.z + dir.z * m;
        if (my - Math.max(groundHeight(mx, mz), 0) - margin <= 0) hi = m; else lo = m;
      }
      return lo;
    }
    prevT = t; prevDiff = diff;
  }
  return Infinity;
}
function buildTerrain() {
  const size = R * 2.45;
  const seg = 288;
  const g = new THREE.PlaneGeometry(size, size, seg, seg);
  g.rotateX(-Math.PI / 2);
  const pos = g.attributes.position;

  // Heights first, then derive normals from the mesh itself: avoids four
  // extra islandHeight() evaluations per vertex and lets us afford more detail.
  const heights = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    const y = islandHeight(pos.getX(i), pos.getZ(i));
    pos.setY(i, y);
    heights[i] = y;
  }
  terrainField = { min: -size / 2, cell: size / seg, seg, heights };
  g.computeVertexNormals();

  const colors = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  const n = new THREE.Vector3();
  const sand = new THREE.Color(0xbfa77a);
  const grass = new THREE.Color(0x4b6b45);
  const forest = new THREE.Color(0x304c35);
  const ash = new THREE.Color(0x454640);
  const rock = new THREE.Color(0x5d5e57);
  const hot = new THREE.Color(0x8a3d24);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const y = pos.getY(i);
    n.fromBufferAttribute(g.attributes.normal, i);
    const slope = 1 - n.y;
    const jitter = (fbm(x * 0.012, z * 0.012, 2) - 0.5) * 0.14;
    if (y < 8) c.copy(sand);
    else if (y < 150) c.copy(sand).lerp(grass, smoothstep(8, 150, y));
    else if (y < 520) c.copy(grass).lerp(forest, smoothstep(150, 520, y));
    else if (y < 820) c.copy(forest).lerp(ash, smoothstep(520, 820, y));
    else c.copy(ash).lerp(rock, smoothstep(820, 1050, y));
    if (slope > 0.28) c.lerp(rock, smoothstep(0.28, 0.62, slope) * 0.8);
    if (Math.hypot(x, z) < 520 && y > 520) c.lerp(hot, 0.24 + 0.2 * Math.sin(x * 0.02) * Math.sin(z * 0.02));
    c.offsetHSL(0, 0, jitter);
    colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrain = new THREE.Mesh(g, new THREE.MeshStandardMaterial({
    vertexColors: true, map: TEX.terrain, bumpMap: TEX.bump, bumpScale: 3.2,
    roughness: 0.98, metalness: 0
  }));
  terrain.receiveShadow = true;
  terrain.castShadow = false;
  scene.add(terrain);

  const lakeGeo = new THREE.CircleGeometry(322, 64);
  lakeGeo.rotateX(-Math.PI / 2);
  const lake = new THREE.Mesh(lakeGeo, new THREE.MeshPhysicalMaterial({
    color: 0x2b8f9a, roughness: 0.14, metalness: 0.08, transparent: true, opacity: 0.88,
    emissive: 0x0b3b44, emissiveIntensity: 0.25
  }));
  lake.position.y = LAKE_LEVEL;
  scene.add(lake);
}

/* ---------- water ---------- */
let waterMat = null;
function buildWater() {
  const geo = new THREE.PlaneGeometry(90000, 90000, 160, 160);
  geo.rotateX(-Math.PI / 2);
  waterMat = new THREE.ShaderMaterial({
    fog: true,
    transparent: true,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 }, uDay: { value: 1 },
      uDeep: { value: new THREE.Color(0x0a3542) },
      uShallow: { value: new THREE.Color(0x338f87) },
      uSun: { value: new THREE.Color(0xffd39a) },
      uSunDir: { value: vec(0.7, 0.35, 0.4).normalize() },
      fogColor: { value: scene.fog.color },
      fogDensity: { value: scene.fog.density }
    },
    vertexShader: `
      uniform float uTime;
      varying vec3 vWorld;
      varying float vWave;
      #include <fog_pars_vertex>
      void main() {
        vec3 p = position;
        float w = sin(p.x * 0.0028 + uTime * 0.9) * cos(p.z * 0.0032 - uTime * 0.7)
                + 0.35 * sin(p.x * 0.0061 - uTime * 1.3) * cos(p.z * 0.0053 + uTime * 1.1);
        p.y += w * 6.0;
        vWave = w;
        vec4 wp = modelMatrix * vec4(p, 1.0);
        vWorld = wp.xyz;
        vec4 mvPosition = viewMatrix * wp;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      uniform float uTime; uniform float uDay;
      uniform vec3 uDeep; uniform vec3 uShallow; uniform vec3 uSun; uniform vec3 uSunDir;
      varying vec3 vWorld; varying float vWave;
      #include <fog_pars_fragment>
      void main() {
        vec3 N = vec3(-0.035 * cos(vWorld.x * 0.0028 + uTime * 0.9), 1.0, 0.035 * sin(vWorld.z * 0.0032 - uTime * 0.7));
        N = normalize(N);
        vec3 V = normalize(cameraPosition - vWorld);
        float fres = pow(1.0 - max(dot(V, N), 0.0), 3.0);
        float shore = 1.0 - smoothstep(3600.0, 5400.0, length(vWorld.xz));
        float bands = sin(vWorld.x * 0.045 + uTime * 1.7) * sin(vWorld.z * 0.037 - uTime * 1.2);
        float sparkle = pow(max(bands, 0.0), 26.0) * uDay;
        float glint = pow(max(dot(reflect(-normalize(uSunDir), N), V), 0.0), 80.0) * uDay;
        vec3 col = mix(uDeep, uShallow, clamp(vWave * 0.38 + shore * 0.45 + 0.24, 0.0, 1.0));
        col = mix(col, vec3(0.56, 0.69, 0.71), fres * 0.32);
        col += uSun * (sparkle * 0.42 + glint * 0.85);
        float foam = smoothstep(4100.0, 4500.0, length(vWorld.xz)) * (1.0 - smoothstep(4500.0, 4950.0, length(vWorld.xz)));
        col += vec3(0.12, 0.17, 0.16) * foam * (0.5 + 0.5 * bands);
        col += vec3(0.025, 0.055, 0.06) * (1.0 - uDay);
        gl_FragColor = vec4(col, 0.95);
        #include <fog_fragment>
        #include <colorspace_fragment>
      }`
  });
  const water = new THREE.Mesh(geo, waterMat);
  water.position.y = -3;
  water.renderOrder = -1;
  scene.add(water);
}

/* ---------- sky ---------- */
let skyMat = null, skyMesh = null, sunDisc = null, moonDisc = null;
function buildSky() {
  skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      uTop: { value: new THREE.Color(0x3d7bb0) },
      uHorizon: { value: new THREE.Color(0xd8b98c) },
      uBottom: { value: new THREE.Color(0x0b151a) },
      uSunColor: { value: new THREE.Color(0xffd39a) },
      uSunDir: { value: vec(0.7, 0.5, 0.4) },
      uNight: { value: 0 }
    },
    vertexShader: `
      varying vec3 vDir;
      void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `
      uniform vec3 uTop,uHorizon,uBottom,uSunColor,uSunDir; uniform float uNight;
      varying vec3 vDir;
      float h21(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453123); }
      void main(){
        vec3 d = normalize(vDir);
        float h = d.y;
        vec3 col = mix(uHorizon, uTop, smoothstep(-0.02, 0.65, h));
        col = mix(uBottom, col, smoothstep(-0.34, 0.02, h));
        float sd = max(dot(d, normalize(uSunDir)), 0.0);
        col += uSunColor * pow(sd, 380.0) * 3.2 * (1.0-uNight);
        col += uSunColor * pow(sd, 7.0) * 0.20 * (1.0-uNight);
        vec2 uv = vec2(atan(d.z,d.x)/6.28318+0.5, asin(clamp(d.y,-1.0,1.0))/3.14159+0.5);
        vec2 cell = floor(uv*vec2(720.0,360.0));
        float star = step(0.9984, h21(cell)) * step(0.02, d.y) * uNight;
        col += vec3(star) * (0.6 + 0.4*h21(cell+7.3));
        gl_FragColor = vec4(col,1.0);
        #include <colorspace_fragment>
      }`
  });
  skyMesh = new THREE.Mesh(new THREE.SphereGeometry(50000, 32, 20), skyMat);
  skyMesh.renderOrder = -1000;
  scene.add(skyMesh);
  sunDisc = new THREE.Mesh(new THREE.SphereGeometry(620, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffe2a8, fog: false }));
  moonDisc = new THREE.Mesh(new THREE.SphereGeometry(420, 16, 12), new THREE.MeshBasicMaterial({ color: 0xd8e6f2, fog: false }));
  scene.add(sunDisc, moonDisc);
}

const camps = [];
const campMarkers = [];
const fireLights = [];
let fireLightsAllowed = true;
const lightScratch = new THREE.Vector3();
const birds = [];
const lavaSmoke = [];
const worldProps = new THREE.Group();
scene.add(worldProps);

/* ---------- object collision ----------
   Static props use a spatial hash of ground-level cylinders. Enemies, barrels
   and the parked buggy use a small dynamic list rebuilt each frame. This is
   intentionally cheaper than raycasting merged terrain/meshes every step. */
const COLLISION_CELL = 140;
const PLAYER_RADIUS = 4.6;
const collisionGrid = new Map();
const dynamicColliders = [];
function colliderCell(x, z) {
  return Math.floor(x / COLLISION_CELL) + ':' + Math.floor(z / COLLISION_CELL);
}
function addCollider(x, z, radius, height, y = groundHeight(x, z), dynamic = false) {
  const c = { x, z, r: radius, h: height, y };
  if (dynamic) dynamicColliders.push(c);
  else {
    const key = colliderCell(x, z);
    let bucket = collisionGrid.get(key);
    if (!bucket) { bucket = []; collisionGrid.set(key, bucket); }
    bucket.push(c);
  }
  return c;
}
function forNearbyColliders(x, z, visit) {
  const cx = Math.floor(x / COLLISION_CELL), cz = Math.floor(z / COLLISION_CELL);
  for (let ix = cx - 1; ix <= cx + 1; ix++) {
    for (let iz = cz - 1; iz <= cz + 1; iz++) {
      const bucket = collisionGrid.get(ix + ':' + iz);
      if (bucket) for (const c of bucket) visit(c);
    }
  }
  for (const c of dynamicColliders) visit(c);
}
function updateDynamicColliders() {
  dynamicColliders.length = 0;
  const buggy = vehicles.buggy && vehicles.buggy.group;
  if (buggy && buggy.visible && player.mode !== 'buggy') {
    addCollider(buggy.position.x, buggy.position.z, 15, 26, buggy.position.y, true);
  }
  for (const e of enemies) {
    if (e.dead) continue;
    const r = e.kind === 'boar' ? 12 : 9;
    addCollider(e.group.position.x, e.group.position.z, r, 30, e.group.position.y, true);
  }
  for (const b of barrels) {
    if (b.exploded) continue;
    addCollider(b.pos.x, b.pos.z, 7.5, 15, b.group.position.y, true);
  }
}
function resolveFootCollisions(prevX, prevZ) {
  const foot = player.pos.y - EYE_HEIGHT;
  // Two passes let a diagonal approach slide around a corner instead of sticking.
  for (let pass = 0; pass < 2; pass++) {
    let moved = false;
    forNearbyColliders(player.pos.x, player.pos.z, (c) => {
      if (foot > c.y + c.h - 1.5) return;
      let dx = player.pos.x - c.x, dz = player.pos.z - c.z;
      const min = c.r + PLAYER_RADIUS;
      let d2 = dx * dx + dz * dz;
      if (d2 >= min * min) return;
      let d = Math.sqrt(d2);
      if (d < 0.001) {
        dx = prevX - c.x; dz = prevZ - c.z;
        d = Math.hypot(dx, dz);
        if (d < 0.001) { dx = 1; dz = 0; d = 1; }
      }
      const nx = dx / d, nz = dz / d;
      const push = min - d + 0.08;
      player.pos.x += nx * push;
      player.pos.z += nz * push;
      const into = player.vel.x * nx + player.vel.z * nz;
      if (into < 0) { player.vel.x -= into * nx; player.vel.z -= into * nz; }
      moved = true;
    });
    if (!moved) break;
  }
}

function validPlant(x, z, h, minH, maxH) {
  if (h < minH || h > maxH) return false;
  if (Math.hypot(x - AIRFIELD.x, z - AIRFIELD.z) < 460) return false;
  if (Math.hypot(x, z) < 560 && h > 430) return false;
  for (const c of CAMP_DEFS) if (Math.hypot(x - c.x, z - c.z) < 215) return false;
  if (terrainNormal(x, z).y < 0.80) return false;
  return true;
}
function plantSpot(minR, maxR, minH, maxH) {
  for (let i = 0; i < 40; i++) {
    const a = rnd(TAU);
    const rr = Math.sqrt(rnd(maxR * maxR, minR * minR));
    const x = Math.cos(a) * rr, z = Math.sin(a) * rr;
    const h = groundHeight(x, z);
    if (validPlant(x, z, h, minH, maxH)) return { x, z, h };
  }
  return null;
}

/* ---------- vegetation ---------- */
function makeFrondGeometry() {
  const g = new THREE.BufferGeometry();
  const pos = [], uv = [], idx = [];
  const seg = 7;
  for (let i = 0; i <= seg; i++) {
    const t = i / seg;
    const x = t * 27;
    const y = -Math.pow(t, 1.7) * 6.5;
    const half = 0.35 + Math.sin(t * Math.PI) * 3.6;
    pos.push(x, y, -half, x, y, half);
    uv.push(t, 0, t, 1);
    if (i < seg) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
function buildVegetation() {
  const trunkGeo = new THREE.CylinderGeometry(1.35, 3.1, 20, 7, 2);
  trunkGeo.translate(0, 10, 0);
  const frondGeo = makeFrondGeometry();
  const palmCount = 540;
  const trunkMesh = new THREE.InstancedMesh(trunkGeo, M.trunk, palmCount);
  const frondMesh = new THREE.InstancedMesh(frondGeo, M.leaf, palmCount * 6);
  trunkMesh.frustumCulled = false; frondMesh.frustumCulled = false;
  trunkMesh.receiveShadow = true;
  let pi = 0, fi = 0;
  for (let i = 0; i < palmCount; i++) {
    const p = plantSpot(R * 0.16, R * 0.98, 24, 550);
    if (!p) continue;
    const s = rnd(1.25, 0.72);
    const yaw = rnd(TAU);
    addCollider(p.x, p.z, 3.2 * s, 22 * s, p.h);
    dummy.position.set(p.x, p.h, p.z);
    dummy.rotation.set(0, yaw, rnd(0.09, -0.09));
    dummy.scale.set(s, s, s);
    dummy.updateMatrix();
    trunkMesh.setMatrixAt(pi++, dummy.matrix);
    const top = p.h + 20 * s;
    for (let j = 0; j < 6; j++) {
      if (fi >= frondMesh.count) break;
      dummy.position.set(p.x, top, p.z);
      dummy.rotation.set(-0.28 - rnd(0.34), yaw + j * TAU / 6 + rnd(0.18, -0.18), rnd(0.12, -0.12), 'YXZ');
      dummy.scale.set(s * rnd(1.15, 0.85), s, s);
      dummy.updateMatrix();
      frondMesh.setMatrixAt(fi, dummy.matrix);
      const tint = new THREE.Color().setHSL(0.27 + rnd(0.05, -0.03), rnd(0.42, 0.28), rnd(0.33, 0.19));
      frondMesh.setColorAt(fi, tint);
      fi++;
    }
  }
  trunkMesh.count = pi; frondMesh.count = fi;
  trunkMesh.instanceMatrix.needsUpdate = true;
  frondMesh.instanceMatrix.needsUpdate = true;
  if (frondMesh.instanceColor) frondMesh.instanceColor.needsUpdate = true;
  worldProps.add(trunkMesh, frondMesh);
  vegMeshes.push({ mesh: trunkMesh, full: pi }, { mesh: frondMesh, full: fi });

  const bushGeo = new THREE.IcosahedronGeometry(4.5, 0);
  bushGeo.translate(0, 3.2, 0);
  const bushMesh = new THREE.InstancedMesh(bushGeo, M.leaf, 980);
  let bi = 0;
  for (let i = 0; i < 980; i++) {
    const p = plantSpot(R * 0.12, R * 1.02, 18, 740);
    if (!p) continue;
    dummy.position.set(p.x, p.h, p.z);
    dummy.rotation.set(rnd(0.4), rnd(TAU), rnd(0.4));
    const s = rnd(1.8, 0.65);
    addCollider(p.x, p.z, 4.2 * s, 8 * s, p.h);
    dummy.scale.set(s * rnd(1.3, 0.8), s * rnd(1.1, 0.6), s * rnd(1.3, 0.8));
    dummy.updateMatrix();
    bushMesh.setMatrixAt(bi, dummy.matrix);
    bushMesh.setColorAt(bi, new THREE.Color().setHSL(0.28 + rnd(0.05, -0.04), rnd(0.4, 0.23), rnd(0.26, 0.13)));
    bi++;
  }
  bushMesh.count = bi;
  bushMesh.instanceMatrix.needsUpdate = true;
  if (bushMesh.instanceColor) bushMesh.instanceColor.needsUpdate = true;
  bushMesh.frustumCulled = false;
  worldProps.add(bushMesh);
  vegMeshes.push({ mesh: bushMesh, full: bi });

  const rockGeo = new THREE.DodecahedronGeometry(6, 0);
  const rockMesh = new THREE.InstancedMesh(rockGeo, M.rock, 720);
  let ri = 0;
  for (let i = 0; i < 720; i++) {
    const a = rnd(TAU), rr = Math.sqrt(rnd(R * R * 1.08, R * R * 0.08));
    const x = Math.cos(a) * rr, z = Math.sin(a) * rr;
    const h = groundHeight(x, z);
    if (h < 6 || h > 1080) continue;
    dummy.position.set(x, h + rnd(1.5), z);
    dummy.rotation.set(rnd(TAU), rnd(TAU), rnd(TAU));
    const s = rnd(2.6, 0.5);
    addCollider(x, z, 6 * s, 10 * s, h);
    dummy.scale.set(s * rnd(1.6, 0.6), s * rnd(0.9, 0.35), s * rnd(1.5, 0.6));
    dummy.updateMatrix();
    rockMesh.setMatrixAt(ri, dummy.matrix);
    rockMesh.setColorAt(ri, new THREE.Color().setHSL(0.09, rnd(0.12, 0.02), rnd(0.42, 0.2)));
    ri++;
  }
  rockMesh.count = ri;
  rockMesh.instanceMatrix.needsUpdate = true;
  if (rockMesh.instanceColor) rockMesh.instanceColor.needsUpdate = true;
  rockMesh.frustumCulled = false;
  worldProps.add(rockMesh);
  vegMeshes.push({ mesh: rockMesh, full: ri });

  const grassGeo = new THREE.ConeGeometry(1.5, 6, 3);
  grassGeo.translate(0, 3, 0);
  const grassMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: TEX.leaf, roughness: 1, side: THREE.DoubleSide });
  const grassMesh = new THREE.InstancedMesh(grassGeo, grassMat, 1500);
  let gi = 0;
  for (let i = 0; i < 1500; i++) {
    const p = plantSpot(R * 0.1, R, 30, 650);
    if (!p) continue;
    dummy.position.set(p.x, p.h, p.z);
    dummy.rotation.set(rnd(0.18, -0.18), rnd(TAU), rnd(0.18, -0.18));
    const s = rnd(1.5, 0.6);
    dummy.scale.set(s, s * rnd(1.4, 0.7), s);
    dummy.updateMatrix();
    grassMesh.setMatrixAt(gi, dummy.matrix);
    grassMesh.setColorAt(gi, new THREE.Color().setHSL(0.25 + rnd(0.06, -0.02), rnd(0.5, 0.3), rnd(0.31, 0.18)));
    gi++;
  }
  grassMesh.count = gi;
  grassMesh.instanceMatrix.needsUpdate = true;
  if (grassMesh.instanceColor) grassMesh.instanceColor.needsUpdate = true;
  grassMesh.frustumCulled = false;
  worldProps.add(grassMesh);
  vegMeshes.push({ mesh: grassMesh, full: gi });
}

/* ---------- archipelago ---------- */
function buildArchipelago() {
  const islandMat = new THREE.MeshStandardMaterial({ color: 0x4c6548, map: TEX.rock, roughness: 1, flatShading: true });
  const farMat = new THREE.MeshStandardMaterial({ color: 0x43564e, map: TEX.rock, roughness: 1, flatShading: true });
  const geo = new THREE.IcosahedronGeometry(1, 1);
  const palmTrunk = new THREE.CylinderGeometry(1, 2.2, 12, 5);
  const palmTop = new THREE.ConeGeometry(9, 5, 5);
  const group = new THREE.Group();
  for (let i = 0; i < 17; i++) {
    const a = (i / 17) * TAU + rnd(0.24, -0.24);
    const dist = rnd(22400, 6800);
    const x = Math.cos(a) * dist, z = Math.sin(a) * dist;
    const sx = rnd(1500, 620), sy = rnd(470, 150), sz = rnd(1300, 520);
    const mesh = new THREE.Mesh(geo, i % 3 === 0 ? farMat : islandMat);
    mesh.position.set(x, -sy * 0.48, z);
    mesh.scale.set(sx, sy, sz);
    mesh.rotation.y = rnd(TAU);
    group.add(mesh);
    const palms = rndi(3, 8);
    for (let p = 0; p < palms; p++) {
      const px = x + rnd(sx * 0.55, -sx * 0.55), pz = z + rnd(sz * 0.55, -sz * 0.55);
      const py = -sy * 0.48 + sy * Math.sqrt(Math.max(0.05, 1 - Math.pow((px - x) / sx, 2) - Math.pow((pz - z) / sz, 2)));
      if (py < 4) continue;
      const t = new THREE.Mesh(palmTrunk, M.trunk);
      t.position.set(px, py + 5, pz);
      t.scale.setScalar(rnd(1.4, 0.8));
      const top = new THREE.Mesh(palmTop, M.leaf);
      top.position.set(px, py + 12 * t.scale.y, pz);
      top.scale.setScalar(rnd(1.3, 0.8));
      group.add(t, top);
    }
  }
  mergeStaticGroup(group);
  worldProps.add(group);
}

/* ---------- landmarks ---------- */
function box(w, h, d, mat, x, y, z, ry = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z); m.rotation.y = ry;
  m.castShadow = true; m.receiveShadow = true;
  return m;
}
// Rounded box for close-up props; keeps the paper/low-poly look but removes
// hard corner highlights on vehicles, pickups and characters.
function softBox(w, h, d, r, mat, x, y, z, ry = 0) {
  const rad = Math.min(r, w * 0.45, h * 0.45, d * 0.45);
  const g = new THREE.BoxGeometry(w, h, d, 3, 3, 3);
  const p = g.attributes.position, n = g.attributes.normal;
  const hw = w / 2 - rad, hh = h / 2 - rad, hd = d / 2 - rad;
  for (let i = 0; i < p.count; i++) {
    const px = p.getX(i), py = p.getY(i), pz = p.getZ(i);
    const cx = clamp(px, -hw, hw), cy = clamp(py, -hh, hh), cz = clamp(pz, -hd, hd);
    let dx = px - cx, dy = py - cy, dz = pz - cz;
    const len = Math.hypot(dx, dy, dz) || 1;
    dx /= len; dy /= len; dz /= len;
    p.setXYZ(i, cx + dx * rad, cy + dy * rad, cz + dz * rad);
    n.setXYZ(i, dx, dy, dz);
  }
  p.needsUpdate = true; n.needsUpdate = true;
  const m = new THREE.Mesh(g, mat);
  m.position.set(x, y, z); m.rotation.y = ry;
  m.castShadow = true; m.receiveShadow = true;
  return m;
}
function cylinder(rt, rb, h, mat, x, y, z, sides = 8) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, Math.max(10, sides)), mat);
  m.position.set(x, y, z);
  m.castShadow = true; m.receiveShadow = true;
  return m;
}
function buildPirateShip() {
  const g = new THREE.Group();
  g.position.set(4550, 2, -1450);
  g.rotation.y = -0.55;
  addCollider(4550, -1450, 78, 30, 2);
  g.add(box(156, 24, 40, M.wood, 0, 10, 0));
  g.add(box(130, 5, 34, M.plank, 0, 23, 0));
  const bow = new THREE.Mesh(new THREE.ConeGeometry(21, 58, 4), M.wood);
  bow.rotation.z = -Math.PI / 2; bow.rotation.y = Math.PI / 4;
  bow.position.set(103, 10, 0); bow.scale.set(1, 1, 0.65);
  g.add(bow);
  g.add(box(156, 5, 6, M.darkRock, 0, 4, 21));
  g.add(box(156, 5, 6, M.darkRock, 0, 4, -21));
  for (const mx of [-38, 34]) {
    g.add(cylinder(1.7, 2.4, 105, M.wood, mx, 68, 0, 6));
    const sail = new THREE.Mesh(new THREE.PlaneGeometry(62, 58), M.canvas);
    sail.position.set(mx, 78, 0); sail.rotation.y = Math.PI / 2;
    g.add(sail);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(22, 12), new THREE.MeshStandardMaterial({ color: 0x151816, side: THREE.DoubleSide }));
    flag.position.set(mx + 11, 116, 0); flag.rotation.y = Math.PI / 2;
    g.add(flag);
  }
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(3, 8, 6), M.ember);
  lamp.position.set(-64, 30, 0); g.add(lamp);
  const l = new THREE.PointLight(0xffb14a, 18, 260, 2); l.position.copy(lamp.position); g.add(l);
  fireLights.push({ light: l, phase: 0 });
  mergeStaticGroup(g);
  worldProps.add(g);
}
function mergeGeos(geos) {
  if (geos.length === 1) return geos[0];
  const parts = geos.map((g) => g.index ? g.toNonIndexed() : g);
  const useUv = parts.every((g) => !!g.attributes.uv);
  const useColor = parts.every((g) => !!g.attributes.color);
  const total = parts.reduce((n, g) => n + g.attributes.position.count, 0);
  const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3);
  const uv = useUv ? new Float32Array(total * 2) : null;
  const col = useColor ? new Float32Array(total * 3) : null;
  let at = 0;
  for (const g of parts) {
    const count = g.attributes.position.count;
    pos.set(g.attributes.position.array, at * 3);
    if (g.attributes.normal) nor.set(g.attributes.normal.array, at * 3);
    if (uv && g.attributes.uv) uv.set(g.attributes.uv.array, at * 2);
    if (col && g.attributes.color) col.set(g.attributes.color.array, at * 3);
    at += count;
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  if (uv) merged.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  if (col) merged.setAttribute('color', new THREE.BufferAttribute(col, 3));
  merged.computeBoundingSphere();
  for (const g of parts) if (!geos.includes(g)) g.dispose();
  for (const g of geos) g.dispose();
  return merged;
}

function mergeStaticGroup(group) {
  const buckets = new Map();
  const originals = [];
  group.traverse((o) => {
    if (!o.isMesh || !o.geometry || !o.material || o.isInstancedMesh || o.userData.merged || o.userData.noMerge) return;
    originals.push(o);
    o.updateMatrix();
    const materials = Array.isArray(o.material) ? o.material : [o.material];
    for (let mi = 0; mi < materials.length; mi++) {
      const mat = materials[mi];
      if (!mat.isMeshStandardMaterial && !mat.isMeshLambertMaterial && !mat.isMeshPhongMaterial) return;
      const key = mat.uuid + '|' + (o.castShadow ? 1 : 0) + '|' + (o.receiveShadow ? 1 : 0);
      if (!buckets.has(key)) buckets.set(key, { mat, castShadow: o.castShadow, receiveShadow: o.receiveShadow, geos: [] });
      const src = o.geometry;
      const geo = src.clone();
      if (materials.length > 1) {
        const groups = geo.groups.slice();
        geo.clearGroups();
        for (const grp of groups) if (grp.materialIndex === mi) geo.addGroup(grp.start, grp.count, 0);
      }
      geo.applyMatrix4(o.matrix);
      if (!geo.attributes.normal) geo.computeVertexNormals();
      buckets.get(key).geos.push(geo);
    }
  });
  for (const { mat, castShadow, receiveShadow, geos } of buckets.values()) {
    if (!geos.length) continue;
    const merged = mergeGeos(geos);
    const mesh = new THREE.Mesh(merged, mat);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = receiveShadow;
    mesh.frustumCulled = false;
    mesh.userData.merged = true;
    group.add(mesh);
  }
  for (const o of originals) {
    if (o.parent) o.parent.remove(o);
    if (o.geometry) o.geometry.dispose();
  }
  return group;
}

function buildDock() {
  const g = new THREE.Group();
  for (let i = 0; i < 22; i++) {
    const x = 3260 + i * 26;
    const h = Math.max(groundHeight(x, 640), 3.2);
    g.add(box(23, 1.5, 220, M.plank, x, h + 2, 640));
    if (i % 3 === 0) for (const z of [540, 740]) {
      g.add(cylinder(2.2, 2.6, 22, M.wood, x, 1, z, 6));
      addCollider(x, z, 3.2, 24, 1);
    }
  }
  mergeStaticGroup(g);
  worldProps.add(g);
}
function buildRuin() {
  const g = new THREE.Group();
  const x = -1050, z = 1680, y = groundHeight(x, z);
  for (const dx of [-26, 26]) {
    g.add(box(18, 74, 18, M.rock, x + dx, y + 37, z));
    g.add(box(22, 5, 22, M.darkRock, x + dx, y + 76, z));
    addCollider(x + dx, z, 12, 76, y);
  }
  g.add(box(78, 13, 20, M.rock, x, y + 84, z));
  g.add(box(54, 4, 24, M.darkRock, x, y + 93, z));
  for (let i = 0; i < 12; i++) {
    const leaf = new THREE.Mesh(new THREE.ConeGeometry(2, 14, 3), M.leaf);
    leaf.position.set(x + rnd(40, -40), y + rnd(90, 40), z + rnd(18, -18));
    leaf.rotation.z = rnd(0.8, -0.8);
    g.add(leaf);
  }
  mergeStaticGroup(g);
  worldProps.add(g);
}
function buildShipwreck() {
  const g = new THREE.Group();
  const x = 2380, z = 2740, y = Math.max(groundHeight(x, z), 3);
  const hull = box(150, 20, 38, M.wood, x, y + 5, z, 0.7);
  hull.rotation.z = 0.19; g.add(hull);
  addCollider(x, z, 62, 20, y);
  g.add(box(110, 4, 32, M.darkRock, x, y + 14, z, 0.7));
  const mast = cylinder(1.8, 2.4, 74, M.wood, x + 10, y + 42, z, 6);
  mast.rotation.z = 0.5; g.add(mast);
  for (let i = 0; i < 8; i++) g.add(box(rnd(30, 12), 3, rnd(12, 5), M.plank, x + rnd(90, -90), y + rnd(8, 1), z + rnd(45, -45), rnd(TAU)));
  mergeStaticGroup(g);
  worldProps.add(g);
}
function buildWatchtower() {
  const c = CAMP_DEFS[0];
  const g = new THREE.Group();
  const y = groundHeight(c.x + 92, c.z + 76);
  for (const dx of [-13, 13]) for (const dz of [-13, 13]) {
    g.add(box(5, 58, 5, M.wood, c.x + 92 + dx, y + 29, c.z + 76 + dz));
    addCollider(c.x + 92 + dx, c.z + 76 + dz, 4, 58, y);
  }
  g.add(box(42, 4, 42, M.plank, c.x + 92, y + 59, c.z + 76));
  g.add(box(46, 3, 46, M.wood, c.x + 92, y + 79, c.z + 76));
  for (const dx of [-20, 20]) for (const dz of [-20, 20]) g.add(box(3, 18, 3, M.wood, c.x + 92 + dx, y + 69, c.z + 76 + dz));
  mergeStaticGroup(g);
  worldProps.add(g);
}
function makeBeacon(color) {
  const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.24, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(7, 20, 520, 8, 1, true), mat);
  const cap = new THREE.Mesh(new THREE.SphereGeometry(11, 10, 8), new THREE.MeshBasicMaterial({ color, fog: false }));
  cap.position.y = 260;
  const g = new THREE.Group(); g.add(beam, cap);
  return { group: g, mat, cap };
}
function buildCamps() {
  CAMP_DEFS.forEach((def, index) => {
    const c = Object.assign({}, def, { index, enemies: [], barrels: [], cleared: false });
    const y = groundHeight(c.x, c.z);
    const g = new THREE.Group();
    const s = new THREE.Group();
    g.add(s);
    for (const [dx, dz, rot] of [[-48, 20, 0.35], [44, -18, -0.5], [10, 62, 0.1]]) {
      const tent = new THREE.Mesh(new THREE.ConeGeometry(30, 28, 4), index === 2 ? M.darkRock : M.cloth);
      tent.position.set(c.x + dx, groundHeight(c.x + dx, c.z + dz) + 14, c.z + dz);
      tent.rotation.y = rot + Math.PI / 4;
      tent.castShadow = true;
      s.add(tent);
      addCollider(c.x + dx, c.z + dz, 18, 28, groundHeight(c.x + dx, c.z + dz));
    }
    for (let i = 0; i < 5; i++) {
      const dx = rnd(70, -70), dz = rnd(70, -70);
      s.add(box(rnd(18, 10), rnd(14, 8), rnd(18, 10), M.wood, c.x + dx, groundHeight(c.x + dx, c.z + dz) + 5, c.z + dz, rnd(TAU)));
      addCollider(c.x + dx, c.z + dz, 8, 14, groundHeight(c.x + dx, c.z + dz));
    }
    const fx = c.x + 15, fz = c.z + 5, fy = groundHeight(fx, fz);
    addCollider(fx, fz, 9, 10, fy);
    for (let i = 0; i < 5; i++) {
      const log = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 2.5, 32, 5), M.wood);
      log.position.set(fx, fy + 3, fz); log.rotation.set(Math.PI / 2, 0, (i / 5) * Math.PI);
      s.add(log);
    }
    mergeStaticGroup(s);
    const flame = new THREE.Mesh(new THREE.ConeGeometry(9, 24, 6), M.ember);
    flame.position.set(fx, fy + 16, fz); g.add(flame);
    const light = new THREE.PointLight(0xffa838, 34, 420, 2);
    light.position.set(fx, fy + 20, fz); g.add(light);
    fireLights.push({ light, phase: rnd(TAU), flame });
    worldProps.add(g);
    const beacon = makeBeacon(0xff5b4e);
    beacon.group.position.set(c.x, y + 8, c.z);
    worldProps.add(beacon.group);
    campMarkers.push(beacon);
    camps.push(c);
  });
}
function buildLandmarks() {
  buildPirateShip(); buildDock(); buildRuin(); buildShipwreck(); buildWatchtower(); buildCamps();
}

/* ---------- entities ---------- */
const enemies = [];
const barrels = [];
const pickups = [];
const hitTargets = [];
const hitMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false });
const SPAWN = { x: 3400, z: 700, y: islandHeight(3400, 700) };
const MAG_SIZE = 30;

const player = {
  mode: 'foot', pos: vec(SPAWN.x, SPAWN.y + EYE_HEIGHT, SPAWN.z),
  vel: vec(0, 0, 0), yaw: Math.atan2(SPAWN.x, SPAWN.z), pitch: -0.04,
  health: 100, ammo: MAG_SIZE, reserve: 180, grounded: true, invuln: 0,
  speed: 0, throttle: 0, bank: 0, airPitch: 0,
  gliderUnlocked: false, planeUnlocked: false, finalComplete: false,
  glideDistance: 0, planeDistance: 0, kills: 0, wildlifeKills: 0,
  paused: false, reloadTimer: 0, fireTimer: 0, aiming: false, sprinting: false,
  stepTimer: 0, wasGrounded: true
};

function addHitSphere(group, entity, y, radius, head) {
  const s = new THREE.Mesh(new THREE.SphereGeometry(radius, 8, 6), hitMat);
  // Raycaster still tests hidden meshes in r160; skipping their draw saves 40+ calls.
  s.visible = false;
  s.position.set(0, y, 0);
  s.userData.entity = entity;
  s.userData.head = !!head;
  group.add(s);
  hitTargets.push(s);
  return s;
}
function createSmuggler(x, z, camp) {
  const g = new THREE.Group();
  const y = groundHeight(x, z);
  g.position.set(x, y, z);
  const legs = [];
  for (const dx of [-4.5, 4.5]) {
    const leg = box(4, 15, 5, M.darkRock, dx, 7.5, 0);
    g.add(leg); legs.push(leg);
  }
  g.add(cylinder(7.5, 9, 20, M.cloth, 0, 25, 0, 12));
  const head = new THREE.Mesh(new THREE.SphereGeometry(5.2, 12, 9), M.skin);
  head.position.y = 41; g.add(head);
  const band = cylinder(5.6, 5.3, 3.4, camp.index === 2 ? M.darkRock : M.red, 0, 45, 0, 8);
  g.add(band);
  const brim = cylinder(9, 9, 1.2, M.wood, 0, 47, 0, 14);
  g.add(brim);
  const gun = box(4, 4, 24, M.metal, 7, 28, -10);
  g.add(gun);
  g.scale.setScalar(0.56);
  const enemy = {
    kind: 'smuggler', group: g, home: vec(x, y, z), hp: 100, maxHp: 100,
    speed: rnd(12, 8), aggro: 430, attack: 0, wander: rnd(4), target: null,
    strafe: rng() < 0.5 ? -1 : 1, dead: false, deathTimer: 0, phase: rnd(TAU), legs, camp, hit: null
  };
  enemy.hit = addHitSphere(g, enemy, 25, 8.5, false);
  addHitSphere(g, enemy, 41, 5.8, true);
  g.userData.entity = enemy;
  scene.add(g); enemies.push(enemy);
  if (camp) camp.enemies.push(enemy);
  return enemy;
}
function createBoar(x, z) {
  const g = new THREE.Group();
  const y = groundHeight(x, z);
  g.position.set(x, y, z);
  const body = new THREE.Mesh(new THREE.IcosahedronGeometry(9, 0), M.boar);
  body.scale.set(1.5, 0.85, 0.9); body.position.y = 12; body.castShadow = true; g.add(body);
  const head = new THREE.Mesh(new THREE.IcosahedronGeometry(6, 0), M.boar);
  head.position.set(0, 11, -13); g.add(head);
  for (const dx of [-3, 3]) {
    const tusk = new THREE.Mesh(new THREE.ConeGeometry(1.3, 7, 5), M.bone);
    tusk.position.set(dx, 8, -18); tusk.rotation.x = -0.6; g.add(tusk);
  }
  const legs = [];
  for (const dx of [-7, 7]) for (const dz of [-7, 7]) {
    const leg = box(3, 10, 3, M.darkRock, dx, 5, dz);
    g.add(leg); legs.push(leg);
  }
  const enemy = {
    kind: 'boar', group: g, home: vec(x, y, z), hp: 78, maxHp: 78,
    speed: rnd(20, 14), aggro: 190, attack: 0, wander: rnd(4), target: null,
    charge: 0, chargeDir: null, dead: false, deathTimer: 0, phase: rnd(TAU), legs, camp: null, hit: null
  };
  enemy.hit = addHitSphere(g, enemy, 12, 9, false);
  g.userData.entity = enemy;
  scene.add(g); enemies.push(enemy);
  return enemy;
}
function createBarrel(x, z, camp) {
  const g = new THREE.Group();
  const y = groundHeight(x, z);
  g.position.set(x, y, z);
  const body = new THREE.Mesh(new THREE.CylinderGeometry(5.5, 5.5, 13, 10), M.barrel);
  body.position.y = 6.5; body.castShadow = true; g.add(body);
  for (const yy of [2.5, 10.5]) g.add(cylinder(5.8, 5.8, 1.2, M.metal, 0, yy, 0, 10));
  const cap = new THREE.Mesh(new THREE.SphereGeometry(1.8, 6, 5), M.ember);
  cap.position.y = 13.4; g.add(cap);
  const barrel = { group: g, body, pos: vec(x, y + 6, z), hp: 30, exploded: false, camp };
  body.userData.entity = barrel;
  hitTargets.push(body);
  scene.add(g); barrels.push(barrel);
  if (camp) camp.barrels.push(barrel);
  return barrel;
}
function createPickup(x, z, type) {
  const g = new THREE.Group();
  const y = groundHeight(x, z);
  g.position.set(x, y + 5, z);
  const mat = type === 'health' ? new THREE.MeshStandardMaterial({ color: 0x59d08a, emissive: 0x1c6b3b, emissiveIntensity: 0.7 })
                                : new THREE.MeshStandardMaterial({ color: 0xffc142, emissive: 0x8a5a12, emissiveIntensity: 0.6 });
  const core = softBox(9, 9, 9, 1.6, mat, 0, 0, 0);
  g.add(core);
  g.add(box(13, 2, 2, M.canvas, 0, 0, 4.7));
  const p = { group: g, pos: vec(x, y, z), type, collected: false, phase: rnd(TAU) };
  scene.add(g); pickups.push(p);
  return p;
}
function buildEntities() {
  for (const camp of camps) {
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + rnd(0.5, -0.5);
      const rr = rnd(115, 55);
      createSmuggler(camp.x + Math.cos(a) * rr, camp.z + Math.sin(a) * rr, camp);
    }
    for (let i = 0; i < 3; i++) {
      const a = rnd(TAU), rr = rnd(110, 45);
      createBarrel(camp.x + Math.cos(a) * rr, camp.z + Math.sin(a) * rr, camp);
    }
    createPickup(camp.x + rnd(60, -60), camp.z + rnd(60, -60), camp.index === 1 ? 'health' : 'ammo');
  }
  for (let i = 0; i < 17; i++) {
    const spot = plantSpot(R * 0.2, R * 0.92, 28, 620);
    if (spot) createBoar(spot.x, spot.z);
  }
  createBarrel(-1050, 1700, null);
  createBarrel(-1000, 1690, null);
  createPickup(-1050, 1740, 'health');
}

/* ---------- adventurer model (built in Blender) ---------- */
let adventurer = null;
function applyOutfit() {
  if (!adventurer) return;
  const palette = OUTFITS[settings.outfit] || OUTFITS.Explorer;
  for (const [name, mat] of Object.entries(adventurer.materials)) {
    const color = outfitColor(name, palette);
    if (color) mat.color.set(color);
  }
}
function buildAdventurer() {
  const data = window.ADVENTURER_MODEL;
  if (!data || !data.parts || !data.parts.length) return;
  const root = new THREE.Group();
  const groups = Object.create(null);
  const materials = Object.create(null);
  const defs = Object.create(null);
  for (const part of data.parts) {
    defs[part.name] = part;
    const g = new THREE.Group();
    g.position.set(part.pivot[0], part.pivot[1], part.pivot[2]);
    const flat = [];
    for (const v of part.v) flat.push(v[0], v[1], v[2]);
    const indices = [];
    for (const face of part.f) for (const i of face) indices.push(i);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(flat, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(part.color), roughness: 0.86, metalness: 0.02, flatShading: false
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    g.add(mesh);
    groups[part.name] = g;
    materials[part.name] = mat;
  }
  for (const part of data.parts) {
    const group = groups[part.name];
    if (part.parent && groups[part.parent]) {
      const p = defs[part.parent].pivot;
      group.position.set(part.pivot[0] - p[0], part.pivot[1] - p[1], part.pivot[2] - p[2]);
      groups[part.parent].add(group);
    } else {
      root.add(group);
    }
  }
  root.scale.setScalar(AVATAR_SCALE);
  root.visible = false;
  scene.add(root);
  adventurer = { root, parts: groups, materials };
  applyOutfit();
}
function updateAdventurer(dt) {
  if (!adventurer) return;
  const wasVisible = adventurer.root.visible;
  const visible = player.mode === 'foot';
  adventurer.root.visible = visible;
  if (!visible) return;
  // Sample the rotated boot footprint, not just the centre point. On ridges a
  // single centre sample let one boot sink several metres into the mesh.
  const c = Math.cos(player.yaw), s = Math.sin(player.yaw);
  let highest = -Infinity;
  for (const ox of [-BOOT_SPAN, 0, BOOT_SPAN]) {
    for (const oz of [-BOOT_SPAN, 0, BOOT_SPAN]) {
      const wx = player.pos.x + ox * c + oz * s;
      const wz = player.pos.z - ox * s + oz * c;
      highest = Math.max(highest, groundHeight(wx, wz));
    }
  }
  const targetY = Math.max(player.pos.y - EYE_HEIGHT, highest) + 0.2;
  // Rise quickly so boots never sink, settle gently when walking downhill.
  const rate = targetY > adventurer.root.position.y ? 24 : 10;
  const y = wasVisible ? lerp(adventurer.root.position.y, targetY, 1 - Math.exp(-dt * rate)) : targetY;
  const speed = Math.hypot(player.vel.x, player.vel.z);
  const walk = clamp(speed / 16, 0, 1);
  const sprintBoost = clamp((speed - 16) / 16, 0, 1);
  const bob = Math.abs(Math.sin(player.phase * 17)) * (0.16 + 0.08 * sprintBoost) * walk;
  adventurer.root.position.set(player.pos.x, y + bob, player.pos.z);
  adventurer.root.rotation.set(0, player.yaw, 0);
  const swing = Math.sin(player.phase * 9) * (0.55 + 0.22 * sprintBoost) * walk;
  const p = adventurer.parts;
  if (p.armL) p.armL.rotation.x = swing;
  if (p.armR) p.armR.rotation.x = -swing;
  if (p.legL) p.legL.rotation.x = -swing;
  if (p.legR) p.legR.rotation.x = swing;
  const localX = player.vel.x * c - player.vel.z * s;
  const lean = clamp(localX * (0.005 + 0.003 * sprintBoost), -0.16, 0.16);
  if (p.torso) p.torso.rotation.z = lerp(p.torso.rotation.z, -lean, 1 - Math.exp(-dt * 8));
  if (p.head) p.head.rotation.x = lerp(p.head.rotation.x, clamp(-player.pitch * 0.3, -0.22, 0.22), 1 - Math.exp(-dt * 8));
}

/* ---------- vehicles ---------- */
const vehicles = {};
function buildVehicles() {
  const buggy = new THREE.Group();
  buggy.add(softBox(15, 5, 24, 1.6, new THREE.MeshStandardMaterial({ color: 0xe9a32b, roughness: 0.55, metalness: 0.2 }), 0, 7, 0));
  buggy.add(softBox(13, 4, 10, 1.2, M.darkRock, 0, 11, 2));
  for (const dx of [-7.5, 7.5]) for (const dz of [-8, 8]) {
    const w = new THREE.Mesh(new THREE.CylinderGeometry(5.2, 5.2, 3.2, 14), M.darkRock);
    w.rotation.z = Math.PI / 2; w.position.set(dx, 5, dz); w.castShadow = true;
    buggy.add(w); (buggy.userData.wheels || (buggy.userData.wheels = [])).push(w);
  }
  for (const dx of [-5, 5]) buggy.add(cylinder(0.8, 0.8, 14, M.metal, dx, 17, -2, 6));
  buggy.add(box(14, 2, 2, M.metal, 0, 24, -2));
  for (const dx of [-5, 5]) buggy.add(new THREE.Mesh(new THREE.SphereGeometry(2, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffe9b0 })));
  buggy.children.slice(-2).forEach((m, i) => m.position.set(i ? 5 : -5, 9, -12));
  buggy.visible = false;
  scene.add(buggy);
  vehicles.buggy = { group: buggy, wheels: buggy.userData.wheels };

  const glider = new THREE.Group();
  const wing = softBox(26, 0.8, 6.5, 0.32, new THREE.MeshStandardMaterial({ color: 0xf0e5c8, roughness: 0.8, side: THREE.DoubleSide }), 0, 4, 0);
  glider.add(wing);
  glider.add(box(4, 4, 14, M.wood, 0, 3, 0));
  glider.add(box(2, 8, 2, M.metal, 0, 5, 0));
  const pilot = new THREE.Mesh(new THREE.SphereGeometry(3, 8, 6), M.skin);
  pilot.position.set(0, 1, 2); glider.add(pilot);
  for (const dx of [-9, 9]) glider.add(cylinder(0.5, 0.5, 9, M.metal, dx, 1.5, 0, 5).rotateZ(Math.PI / 2));
  glider.visible = false;
  scene.add(glider);
  vehicles.glider = { group: glider };

  const plane = new THREE.Group();
  plane.add(softBox(8, 7, 38, 2.1, new THREE.MeshStandardMaterial({ color: 0xe9dfc6, roughness: 0.55, metalness: 0.15 }), 0, 4, 0));
  plane.add(new THREE.Mesh(new THREE.ConeGeometry(4.2, 13, 8), M.metal));
  plane.children[plane.children.length - 1].rotation.x = -Math.PI / 2;
  plane.children[plane.children.length - 1].position.set(0, 4, -24);
  plane.add(softBox(38, 0.9, 8, 0.35, new THREE.MeshStandardMaterial({ color: 0xf1e8d2, roughness: 0.7 }), 0, 4, 0));
  plane.add(softBox(15, 0.8, 6, 0.3, M.metal, 0, 5, -14));
  plane.add(box(2, 9, 2, M.metal, 0, 9, -13));
  for (const dx of [-7.5, 7.5]) {
    plane.add(box(3.5, 3, 28, new THREE.MeshStandardMaterial({ color: 0xd9d4c3, roughness: 0.7 }), dx, -2, 1));
    plane.add(box(1, 6, 1, M.metal, dx, 2, 8));
  }
  const prop = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const blade = box(1.6, 14, 0.6, M.metal, 0, 0, 0);
    blade.rotation.z = i * Math.PI / 3;
    prop.add(blade);
  }
  prop.position.set(0, 4, -31);
  plane.add(prop);
  plane.visible = false;
  scene.add(plane);
  vehicles.plane = { group: plane, prop };

  vehicles.buggy.group.position.set(SPAWN.x + 55, groundHeight(SPAWN.x + 55, SPAWN.z + 22), SPAWN.z + 22);
  vehicles.buggy.group.rotation.y = player.yaw;
}
function buildLivingWorld() {
  const wingGeo = new THREE.BoxGeometry(7, 0.3, 1.6);
  const birdMat = new THREE.MeshStandardMaterial({ color: 0x2f3a35, roughness: 1 });
  for (let i = 0; i < 18; i++) {
    const g = new THREE.Group();
    const left = new THREE.Mesh(wingGeo, birdMat), right = new THREE.Mesh(wingGeo, birdMat);
    left.position.x = -3.5; right.position.x = 3.5;
    g.add(left, right);
    g.userData = { a: rnd(TAU), r: rnd(2600, 900), y: rnd(1250, 620), speed: rnd(0.16, 0.07), wings: [left, right], phase: rnd(TAU) };
    scene.add(g); birds.push(g);
  }
  const smokeMat = new THREE.MeshBasicMaterial({ color: 0x6d6b64, transparent: true, opacity: 0.28, depthWrite: false });
  for (let i = 0; i < 22; i++) {
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(rnd(34, 14), 0), smokeMat.clone());
    m.userData = { t: rnd(1), drift: rnd(TAU), size: m.geometry.parameters.radius };
    scene.add(m); lavaSmoke.push(m);
  }
}

/* ---------- audio ----------
   Everything is synthesised at runtime: no audio files, no network, no license
   baggage. The music is a slow D-minor pad/arpeggio loop; weather and vehicles
   get their own continuous layers. */
const audio = {
  ctx: null, masterGain: null, sfxGain: null, musicGain: null, windGain: null, rainGain: null,
  wind: null, rain: null, noise: null, engine: null, engineGain: null, engineFilter: null,
  musicTimer: 0, musicStep: 0, nextNoteTime: 0
};
const MUSIC_PROG = [
  [50, 53, 57], [46, 50, 53], [41, 45, 48], [48, 52, 55],
  [43, 46, 50], [46, 50, 53], [50, 53, 57], [45, 49, 52]
];
const MUSIC_ARP = [62, 65, 67, 69, 72, 74, 72, 69];
const MUSIC_STEP = 60 / 76 / 2;
const midiFreq = (n) => 440 * Math.pow(2, (n - 69) / 12);

function initAudio() {
  if (audio.ctx) {
    if (audio.ctx.state === 'suspended') {
      try { const p = audio.ctx.resume(); if (p && p.catch) p.catch(() => {}); } catch (e) {}
    }
    return;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  try {
    audio.ctx = new AC();
    audio.masterGain = audio.ctx.createGain();
    audio.sfxGain = audio.ctx.createGain();
    audio.musicGain = audio.ctx.createGain();
    audio.windGain = audio.ctx.createGain();
    audio.rainGain = audio.ctx.createGain();
    audio.engineGain = audio.ctx.createGain();
    audio.windGain.gain.value = 0;
    audio.rainGain.gain.value = 0;
    audio.engineGain.gain.value = 0;
    audio.masterGain.connect(audio.ctx.destination);
    audio.sfxGain.connect(audio.masterGain);
    audio.musicGain.connect(audio.masterGain);
    audio.windGain.connect(audio.masterGain);
    audio.rainGain.connect(audio.masterGain);
    audio.engineGain.connect(audio.sfxGain);

    const len = Math.floor(audio.ctx.sampleRate * 3);
    const buf = audio.ctx.createBuffer(1, len, audio.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * 0.5;
    audio.noise = buf;

    const windSrc = audio.ctx.createBufferSource();
    windSrc.buffer = buf; windSrc.loop = true;
    const windFilter = audio.ctx.createBiquadFilter();
    windFilter.type = 'lowpass'; windFilter.frequency.value = 620;
    windSrc.connect(windFilter); windFilter.connect(audio.windGain);
    windSrc.start(); audio.wind = windSrc;

    const rainSrc = audio.ctx.createBufferSource();
    rainSrc.buffer = buf; rainSrc.loop = true; rainSrc.playbackRate.value = 1.35;
    const rainHigh = audio.ctx.createBiquadFilter();
    rainHigh.type = 'highpass'; rainHigh.frequency.value = 900;
    const rainLow = audio.ctx.createBiquadFilter();
    rainLow.type = 'lowpass'; rainLow.frequency.value = 5600;
    rainSrc.connect(rainHigh); rainHigh.connect(rainLow); rainLow.connect(audio.rainGain);
    rainSrc.start(); audio.rain = rainSrc;

    const engine = audio.ctx.createOscillator();
    engine.type = 'sawtooth'; engine.frequency.value = 58;
    const engineFilter = audio.ctx.createBiquadFilter();
    engineFilter.type = 'lowpass'; engineFilter.frequency.value = 380;
    engine.connect(engineFilter); engineFilter.connect(audio.engineGain);
    engine.start(); audio.engine = engine; audio.engineFilter = engineFilter;

    applySettings();
    startMusic();
  } catch (e) {}
}
function musicNote(note, time, dur, gain, type = 'sine', cutoff = 1800, attack = 0.02) {
  if (!audio.ctx || !audio.musicGain) return;
  const o = audio.ctx.createOscillator(), g = audio.ctx.createGain(), f = audio.ctx.createBiquadFilter();
  o.type = type; o.frequency.setValueAtTime(midiFreq(note), time);
  f.type = 'lowpass'; f.frequency.value = cutoff;
  g.gain.setValueAtTime(0.0001, time);
  g.gain.linearRampToValueAtTime(gain, time + attack);
  g.gain.setValueAtTime(gain, time + Math.max(attack, dur * 0.55));
  g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
  o.connect(f); f.connect(g); g.connect(audio.musicGain);
  o.start(time); o.stop(time + dur + 0.05);
}
function musicNoise(time, dur, gain, cutoff) {
  if (!audio.ctx || !audio.noise || !audio.musicGain) return;
  const src = audio.ctx.createBufferSource(); src.buffer = audio.noise;
  const f = audio.ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = cutoff; f.Q.value = 0.7;
  const g = audio.ctx.createGain();
  g.gain.setValueAtTime(gain, time);
  g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
  src.connect(f); f.connect(g); g.connect(audio.musicGain);
  src.start(time); src.stop(time + dur + 0.02);
}
function scheduleMusic() {
  if (!audio.ctx || audio.ctx.state !== 'running' || settings.music <= 0) {
    if (audio.ctx) audio.nextNoteTime = audio.ctx.currentTime + 0.12;
    return;
  }
  if (audio.nextNoteTime < audio.ctx.currentTime - 0.4) audio.nextNoteTime = audio.ctx.currentTime + 0.05;
  while (audio.nextNoteTime < audio.ctx.currentTime + 0.55) {
    const s = audio.musicStep;
    const chord = MUSIC_PROG[Math.floor(s / 8) % MUSIC_PROG.length];
    const t = audio.nextNoteTime;
    if (s % 8 === 0) {
      for (const n of chord) musicNote(n, t, MUSIC_STEP * 7.4, 0.026, 'sine', 1500, 0.55);
      musicNote(chord[0] - 12, t, MUSIC_STEP * 6.6, 0.070, 'triangle', 420, 0.05);
    }
    musicNote(MUSIC_ARP[s % MUSIC_ARP.length], t, MUSIC_STEP * 1.5, 0.034, 'triangle', 2600, 0.008);
    if (s % 2 === 0) musicNoise(t, 0.045, 0.010, 5200);
    audio.nextNoteTime += MUSIC_STEP;
    audio.musicStep++;
  }
}
function startMusic() {
  if (audio.musicTimer || !audio.ctx) return;
  audio.nextNoteTime = audio.ctx.currentTime + 0.12;
  audio.musicTimer = setInterval(scheduleMusic, 180);
  scheduleMusic();
}
function smoothAudio(param, target, dt, rate) {
  param.value = dt > 0 ? lerp(param.value, target, 1 - Math.exp(-dt * rate)) : target;
}
function updateEngineAudio(dt) {
  if (!audio.ctx || !audio.engineGain || !audio.engine || audio.ctx.state !== 'running') return;
  let target = 0, freq = 58;
  if (player.mode === 'buggy') {
    target = 0.055 + Math.min(0.075, Math.abs(player.speed) / 850);
    freq = 58 + Math.abs(player.speed) * 1.35;
  } else if (player.mode === 'plane') {
    target = 0.045 + Math.min(0.085, player.speed / 1900);
    freq = 88 + player.speed * 0.62;
  } else if (player.mode === 'glider') {
    target = 0.014 + Math.min(0.030, player.speed / 4200);
    freq = 105 + player.speed * 0.28;
  }
  smoothAudio(audio.engineGain.gain, target * settings.sfx / 100, dt, 10);
  smoothAudio(audio.engine.frequency, freq, dt, 8);
}
function updateAudio(dt) {
  if (!audio.ctx || !audio.masterGain) return;
  smoothAudio(audio.masterGain.gain, settings.master / 100, dt, 12);
  smoothAudio(audio.musicGain.gain, settings.music / 100 * 0.6, dt, 6);
  smoothAudio(audio.sfxGain.gain, settings.sfx / 100, dt, 12);
  let wind = settings.wind / 100 * (0.035 + weather.intensity * 0.22);
  if (player.mode === 'buggy') wind += settings.wind / 100 * Math.abs(player.speed) / 1100;
  else if (player.mode === 'glider') wind += settings.wind / 100 * player.speed / 850;
  else if (player.mode === 'plane') wind += settings.wind / 100 * player.speed / 620;
  smoothAudio(audio.windGain.gain, clamp(wind, 0, 0.35), dt, 5);
  const rain = settings.rain ? clamp(weather.intensity * 0.24 * (0.6 + settings.wind / 200), 0, 0.26) : 0;
  smoothAudio(audio.rainGain.gain, rain, dt, 4);
  updateEngineAudio(dt);
}
function tone(freq, dur, gain, type = 'sine', slide = 0) {
  if (!audio.ctx || settings.master <= 0) return;
  const t = audio.ctx.currentTime;
  const o = audio.ctx.createOscillator(), g = audio.ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(audio.sfxGain); o.start(t); o.stop(t + dur + 0.02);
}
function noiseBurst(dur, gain, cutoff = 1800) {
  if (!audio.ctx || !audio.noise || settings.master <= 0) return;
  const t = audio.ctx.currentTime;
  const src = audio.ctx.createBufferSource(); src.buffer = audio.noise;
  const f = audio.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cutoff;
  const g = audio.ctx.createGain();
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f); f.connect(g); g.connect(audio.sfxGain);
  src.start(t); src.stop(t + dur + 0.02);
}
function sfx(name) {
  if (!audio.ctx) return;
  if (name === 'shot') { noiseBurst(0.09, 0.30, 3200); tone(170, 0.08, 0.16, 'square', -90); }
  else if (name === 'boom') { noiseBurst(0.75, 0.75, 900); tone(74, 0.6, 0.45, 'sine', -42); }
  else if (name === 'hit') { tone(420, 0.06, 0.12, 'triangle', -180); }
  else if (name === 'pickup') { tone(560, 0.12, 0.14, 'sine', 260); }
  else if (name === 'unlock') { tone(440, 0.14, 0.16, 'triangle', 220); setTimeout(() => tone(660, 0.22, 0.14, 'triangle', 220), 120); }
  else if (name === 'thunder') { noiseBurst(1.7, 0.45, 420); tone(58, 1.5, 0.20, 'sine', -24); }
  else if (name === 'hurt') { tone(130, 0.22, 0.25, 'sawtooth', -60); }
  else if (name === 'step') { noiseBurst(0.055, 0.045, 820); tone(96, 0.05, 0.025, 'sine', -28); }
  else if (name === 'sprintStep') { noiseBurst(0.07, 0.070, 1150); tone(112, 0.05, 0.035, 'sine', -34); }
  else if (name === 'jump') { tone(190, 0.13, 0.085, 'triangle', 130); }
  else if (name === 'land') { noiseBurst(0.11, 0.095, 620); tone(84, 0.12, 0.080, 'sine', -34); }
  else if (name === 'reload') { noiseBurst(0.05, 0.060, 2400); setTimeout(() => noiseBurst(0.05, 0.075, 1800), 180); }
  else if (name === 'empty') { tone(180, 0.04, 0.050, 'square', -40); }
  else if (name === 'down') { tone(240, 0.22, 0.110, 'sawtooth', -150); noiseBurst(0.12, 0.085, 700); }
  else if (name === 'ui') { tone(520, 0.05, 0.045, 'triangle', 120); }
}

/* ---------- particles / explosions ---------- */
const particles = [];
const tracers = [];
const shockwaves = [];
const pendingExplosions = [];
const lavaBombs = [];
const MAX_PARTICLES = 520;
const particleGeo = new THREE.IcosahedronGeometry(1, 0);
const particleInstGeo = particleGeo.clone();
const particleAlpha = new THREE.InstancedBufferAttribute(new Float32Array(MAX_PARTICLES), 1);
particleInstGeo.setAttribute('instanceAlpha', particleAlpha);
const particleMat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false });
particleMat.onBeforeCompile = (shader) => {
  shader.vertexShader = 'attribute float instanceAlpha;\nvarying float vAlpha;\n' +
    shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvAlpha = instanceAlpha;');
  shader.fragmentShader = 'varying float vAlpha;\n' +
    shader.fragmentShader.replace('#include <dithering_fragment>', 'gl_FragColor.a *= vAlpha;\n#include <dithering_fragment>');
};
const particleColor = new THREE.Color();
const particleMesh = new THREE.InstancedMesh(particleInstGeo, particleMat, MAX_PARTICLES);
particleMesh.setColorAt(0, particleColor.set(0xffffff));
particleMesh.count = 0;
particleMesh.frustumCulled = false;
scene.add(particleMesh);
const particlePool = [];
const ringGeo = new THREE.RingGeometry(0.82, 1, 32);
ringGeo.rotateX(-Math.PI / 2);
let shakeAmount = 0;

function addShake(amount) { shakeAmount = Math.min(2.6, shakeAmount + amount); }
function spawnParticle(pos, vel, life, size, color, gravity = 0, opacity = 1) {
  const max = Math.floor(MAX_PARTICLES * settings.particles / 100);
  if (particles.length >= max) return;
  particles.push({ pos: pos.clone(), vel: vel.clone(), life, maxLife: life, size, color, base: opacity, gravity });
}
function spawnDust(pos, color = 0x9d8a68, count = 8) {
  for (let i = 0; i < count; i++) {
    spawnParticle(pos, vec(rnd(14, -14), rnd(16, 3), rnd(14, -14)), rnd(1.1, 0.5), rnd(3.5, 1.2), color, 12, 0.5);
  }
}
function spawnTracer(from, to, color = 0xffd08a) {
  const geo = new THREE.BufferGeometry().setFromPoints([from.clone(), to.clone()]);
  const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.85, depthWrite: false });
  const line = new THREE.Line(geo, mat);
  scene.add(line); tracers.push({ line, life: 0.09, maxLife: 0.09 });
}
function spawnShockwave(pos, color, maxRadius = 170) {
  const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false });
  const ring = new THREE.Mesh(ringGeo, mat);
  ring.position.copy(pos); ring.scale.setScalar(4);
  scene.add(ring);
  shockwaves.push({ ring, life: 0.65, maxLife: 0.65, maxRadius });
}
function spawnExplosionAt(pos, scale = 1) {
  sfx('boom');
  addShake(1.15 * scale);
  spawnShockwave(pos, 0xffa24a, 200 * scale);
  for (let i = 0; i < Math.floor(24 * scale); i++) {
    const a = rnd(TAU), s = rnd(90, 25) * scale;
    spawnParticle(pos, vec(Math.cos(a) * s, rnd(110, 20) * scale, Math.sin(a) * s), rnd(1.1, 0.45), rnd(7, 2.5), i % 3 ? 0xff7a1e : 0xffd36a, 48, 0.95);
  }
  for (let i = 0; i < Math.floor(13 * scale); i++) {
    spawnParticle(pos, vec(rnd(30, -30), rnd(48, 12), rnd(30, -30)), rnd(2.6, 1.3), rnd(15, 7), 0x3d3b36, -4, 0.34);
  }
  const radius = 230 * scale;
  for (const enemy of enemies) {
    if (enemy.dead || enemy.group.position.distanceTo(pos) > radius) continue;
    damageEnemy(enemy, 180 * scale * (1 - enemy.group.position.distanceTo(pos) / (radius * 1.5)));
  }
  for (const b of barrels) {
    if (!b.exploded && b.group.position.distanceTo(pos) < radius * 0.85) pendingExplosions.push({ t: rnd(0.28, 0.08), barrel: b });
  }
}
function explodeBarrel(b) {
  if (!b || b.exploded) return;
  b.exploded = true;
  b.group.visible = false;
  spawnExplosionAt(b.pos, 1);
}
function updateParticles(dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life -= dt;
    if (p.life <= 0) { particles.splice(i, 1); continue; }
    p.vel.y -= p.gravity * dt;
    p.pos.addScaledVector(p.vel, dt);
  }
  // One instanced draw replaces up to 520 individual meshes/materials.
  for (let i = 0; i < particles.length; i++) {
    const p = particles[i], k = clamp(p.life / p.maxLife, 0, 1);
    dummy.position.copy(p.pos);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(p.size * (0.45 + 0.55 * k));
    dummy.updateMatrix();
    particleMesh.setMatrixAt(i, dummy.matrix);
    particleMesh.setColorAt(i, particleColor.set(p.color));
    particleAlpha.array[i] = p.base * k;
  }
  particleMesh.count = particles.length;
  if (particles.length) {
    particleMesh.instanceMatrix.needsUpdate = true;
    if (particleMesh.instanceColor) particleMesh.instanceColor.needsUpdate = true;
    particleAlpha.needsUpdate = true;
  }
  for (let i = tracers.length - 1; i >= 0; i--) {
    const t = tracers[i]; t.life -= dt;
    t.line.material.opacity = Math.max(0, 0.85 * t.life / t.maxLife);
    if (t.life <= 0) { scene.remove(t.line); t.line.geometry.dispose(); t.line.material.dispose(); tracers.splice(i, 1); }
  }
  for (let i = shockwaves.length - 1; i >= 0; i--) {
    const s = shockwaves[i]; s.life -= dt;
    const k = 1 - s.life / s.maxLife;
    s.ring.scale.setScalar(4 + k * s.maxRadius);
    s.ring.material.opacity = 0.7 * (1 - k);
    if (s.life <= 0) { scene.remove(s.ring); s.ring.material.dispose(); shockwaves.splice(i, 1); }
  }
  for (let i = pendingExplosions.length - 1; i >= 0; i--) {
    pendingExplosions[i].t -= dt;
    if (pendingExplosions[i].t <= 0) { explodeBarrel(pendingExplosions[i].barrel); pendingExplosions.splice(i, 1); }
  }
  shakeAmount *= Math.exp(-dt * 5.5);
}

/* ---------- environment ---------- */
let baseFogDensity = 0.000058;
let dayTime = 0.31;
let dayFactor = 1;
const sunDir = vec(0.7, 0.3, 0.4);
const clouds = [];
const weather = { mode: 'clear', intensity: 0, target: 0, timer: 88, flash: 0, bolt: 9 };
let lavaTimer = 16;
const skyDayTop = new THREE.Color(0x3f7fb5), skyNightTop = new THREE.Color(0x081426);
const skyDayHorizon = new THREE.Color(0xc8d6cf), skyDawnHorizon = new THREE.Color(0xe6a66c), skyNightHorizon = new THREE.Color(0x101d24);
const fogDay = new THREE.Color(0x9bb3a6), fogNight = new THREE.Color(0x14212a), fogDawn = new THREE.Color(0xc79b73);
const cloudClear = new THREE.Color(0xe8e8dc), cloudStorm = new THREE.Color(0x535f67);
const colA = new THREE.Color(), colB = new THREE.Color();
let splashTimer = 0;

function createRain() {
  const max = 1500;
  const arr = new Float32Array(max * 3);
  for (let i = 0; i < max; i++) {
    arr[i * 3] = rnd(190, -190); arr[i * 3 + 1] = rnd(210, -110); arr[i * 3 + 2] = rnd(190, -190);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(arr, 3));
  const mat = new THREE.PointsMaterial({ color: 0xc7d9e2, size: 2.3, transparent: true, opacity: 0.55, depthWrite: false });
  rainPoints = new THREE.Points(g, mat);
  rainPoints.frustumCulled = false;
  scene.add(rainPoints);

  // Slanted line segments read as falling rain much better than points alone.
  const segs = 900;
  const lines = new Float32Array(segs * 6);
  for (let i = 0; i < segs; i++) {
    const o = i * 6, x = rnd(190, -190), y = rnd(210, -110), z = rnd(190, -190);
    const len = rnd(17, 8), slant = rnd(8, 3);
    lines[o] = x; lines[o + 1] = y; lines[o + 2] = z;
    lines[o + 3] = x + slant; lines[o + 4] = y + len; lines[o + 5] = z;
  }
  const lg = new THREE.BufferGeometry();
  lg.setAttribute('position', new THREE.BufferAttribute(lines, 3));
  const lm = new THREE.LineBasicMaterial({ color: 0xd6e9f0, transparent: true, opacity: 0.42, depthWrite: false });
  rainStreaks = new THREE.LineSegments(lg, lm);
  rainStreaks.frustumCulled = false;
  rainStreaks.visible = false;
  scene.add(rainStreaks);
}
function createClouds() {
  const geo = new THREE.IcosahedronGeometry(1, 1);
  const mat = new THREE.MeshStandardMaterial({ color: 0xe8e8dc, roughness: 1, transparent: true, opacity: 0.72, depthWrite: false, flatShading: true });
  cloudMaterial = mat;
  for (let i = 0; i < 36; i++) {
    const c = new THREE.Mesh(geo, mat);
    c.position.set(rnd(19000, -19000), rnd(3900, 2400), rnd(19000, -19000));
    c.scale.set(rnd(520, 230), rnd(75, 32), rnd(260, 100));
    c.userData.speed = rnd(14, 5);
    scene.add(c); clouds.push(c);
  }
}
function spawnLavaBomb() {
  const a = rnd(TAU), speed = rnd(190, 90);
  const p = vec(rnd(80, -80), CRATER_HEIGHT + 120, rnd(80, -80));
  const m = new THREE.Mesh(new THREE.IcosahedronGeometry(rnd(12, 7), 0), M.ember);
  m.position.copy(p); scene.add(m);
  lavaBombs.push({ mesh: m, vel: vec(Math.cos(a) * speed, rnd(320, 210), Math.sin(a) * speed), life: 9 });
}
function updateLavaBombs(dt) {
  for (let i = lavaBombs.length - 1; i >= 0; i--) {
    const b = lavaBombs[i];
    b.life -= dt; b.vel.y -= 115 * dt; b.mesh.position.addScaledVector(b.vel, dt);
    const ground = groundHeight(b.mesh.position.x, b.mesh.position.z);
    if (b.mesh.position.y <= ground || b.life <= 0) {
      spawnExplosionAt(vec(b.mesh.position.x, Math.max(ground, b.mesh.position.y), b.mesh.position.z), 0.75);
      scene.remove(b.mesh);
      b.mesh.geometry.dispose();
      lavaBombs.splice(i, 1);
    }
  }
}
function updateEnvironment(dt, inMenu = false) {
  if (!inMenu) dayTime = (dayTime + dt / Math.max(90, settings.dayLength)) % 1;
  const angle = (dayTime - 0.25) * TAU;
  const elevation = Math.sin(angle);
  sunDir.set(Math.cos(angle) * 0.78, elevation, Math.sin(angle * 0.63) * 0.52).normalize();
  dayFactor = smoothstep(-0.16, 0.24, elevation);

  sun.color.copy(colA.set(0xff9a58).lerp(colB.set(0xfff0d0), smoothstep(0.02, 0.55, elevation)));
  sun.intensity = lerp(0.34, 2.95, dayFactor) + weather.flash * 2.6;
  hemi.intensity = lerp(0.26, 0.92, dayFactor);
  amb.intensity = lerp(0.18, 0.30, dayFactor);
  const target = inMenu ? vec(0, 400, 0) : player.pos;
  sun.position.copy(target).addScaledVector(sunDir, 2300);
  sun.target.position.copy(target);
  sun.target.updateMatrixWorld();

  skyMat.uniforms.uSunDir.value.copy(sunDir);
  skyMat.uniforms.uNight.value = 1 - dayFactor;
  skyMat.uniforms.uTop.value.copy(colA.copy(skyNightTop).lerp(skyDayTop, dayFactor));
  const horizonGlow = 1 - smoothstep(0.02, 0.55, Math.abs(elevation));
  skyMat.uniforms.uHorizon.value.copy(colA.copy(skyNightHorizon).lerp(skyDawnHorizon, horizonGlow));
  skyMat.uniforms.uHorizon.value.lerp(skyDayHorizon, smoothstep(0.18, 0.65, elevation));
  skyMat.uniforms.uBottom.value.copy(colA.set(0x050a0d).lerp(colB.set(0x244650), dayFactor));
  waterMat.uniforms.uDay.value = dayFactor;
  waterMat.uniforms.uTime.value += dt;
  waterMat.uniforms.uSunDir.value.copy(sunDir);

  scene.fog.color.copy(colA.copy(fogNight).lerp(fogDawn, 1 - smoothstep(0.0, 0.32, Math.abs(elevation))));
  scene.fog.color.lerp(fogDay, smoothstep(0.12, 0.55, elevation));
  if (weather.intensity > 0.05) scene.fog.color.lerp(colB.set(0x5d6d6c), weather.intensity * 0.5);
  scene.fog.density = baseFogDensity * (1 + weather.intensity * 1.8);
  waterMat.uniforms.fogColor.value.copy(scene.fog.color);
  waterMat.uniforms.fogDensity.value = scene.fog.density;

  weather.timer -= dt;
  if (weather.timer <= 0) {
    const roll = rng();
    weather.mode = roll < 0.48 ? 'clear' : roll < 0.80 ? 'rain' : 'storm';
    weather.target = weather.mode === 'clear' ? 0 : weather.mode === 'rain' ? 0.62 : 1;
    weather.timer = rnd(150, 70);
    weather.bolt = rnd(9, 3);
    if (!inMenu) toast(weather.mode === 'clear' ? 'WEATHER CLEARING' : weather.mode === 'rain' ? 'RAIN ROLLING IN' : 'STORM FRONT', 'good', 'Visibility will drop');
  }
  weather.intensity = lerp(weather.intensity, weather.target, 1 - Math.exp(-dt * 0.55));
  weather.flash = Math.max(0, weather.flash - dt * 5.6);
  if (weather.mode === 'storm' && settings.rain) {
    weather.bolt -= dt;
    if (weather.bolt <= 0) { weather.bolt = rnd(12, 4); weather.flash = 1; sfx('thunder'); }
  }
  if (!settings.rain) {
    weather.target = 0;
    if (weather.intensity < 0.02) weather.mode = 'clear';
  }

  const raining = settings.rain && weather.intensity > 0.01;
  const windDrift = (8 + weather.intensity * 22) * dt;
  if (rainPoints) {
    rainPoints.position.copy(camera.position);
    rainPoints.visible = raining;
    rainPoints.material.opacity = raining ? 0.36 + weather.intensity * 0.2 : 0;
    if (raining) {
      const arr = rainPoints.geometry.attributes.position.array;
      const fall = (260 + weather.intensity * 320) * dt;
      for (let i = 0; i < arr.length; i += 3) {
        arr[i] += windDrift;
        if (arr[i] > 190) arr[i] -= 380;
        arr[i + 1] -= fall;
        if (arr[i + 1] < -110) arr[i + 1] += 320;
      }
      rainPoints.geometry.attributes.position.needsUpdate = true;
    }
  }
  if (rainStreaks) {
    rainStreaks.position.copy(camera.position);
    rainStreaks.visible = raining;
    rainStreaks.material.opacity = raining ? 0.24 + weather.intensity * 0.24 : 0;
    if (raining) {
      const arr = rainStreaks.geometry.attributes.position.array;
      const fall = (300 + weather.intensity * 360) * dt;
      for (let i = 0; i < arr.length; i += 6) {
        for (const o of [i, i + 3]) {
          arr[o] += windDrift;
          if (arr[o] > 190) arr[o] -= 380;
          arr[o + 1] -= fall;
          if (arr[o + 1] < -110) arr[o + 1] += 320;
        }
      }
      rainStreaks.geometry.attributes.position.needsUpdate = true;
    }
  }
  if (cloudMaterial) {
    cloudMaterial.color.copy(cloudClear).lerp(cloudStorm, weather.intensity * 0.88);
    cloudMaterial.opacity = 0.72 + weather.intensity * 0.18;
  }
  if (!inMenu && raining && weather.intensity > 0.12) {
    splashTimer -= dt;
    if (splashTimer <= 0) {
      splashTimer = 0.09 / Math.max(0.35, weather.intensity);
      const a = rnd(TAU), d = rnd(110, 25);
      const sx = player.pos.x + Math.cos(a) * d, sz = player.pos.z + Math.sin(a) * d;
      const sy = Math.max(groundHeight(sx, sz), 0) + 1.5;
      spawnParticle(vec(sx, sy, sz), vec(rnd(8, -8), rnd(16, 7), rnd(8, -8)), rnd(0.45, 0.24), rnd(2.2, 1.1), 0xbcd9e0, 18, 0.42);
    }
  } else splashTimer = 0;
  for (const c of clouds) {
    c.position.x += c.userData.speed * dt * (1 + weather.intensity * 1.5);
    if (c.position.x > 21000) c.position.x = -21000;
  }
  let activeLights = 0;
  for (const f of fireLights) {
    f.phase += dt * 7;
    f.light.intensity = (f.light.userData.base || (f.light.userData.base = f.light.intensity)) * (0.78 + 0.22 * Math.sin(f.phase));
    f.light.visible = fireLightsAllowed && activeLights < 3 &&
      dist2(f.light.getWorldPosition(lightScratch), camera.position) < 900;
    if (f.light.visible) activeLights++;
    if (f.flame) f.flame.scale.set(0.9 + 0.15 * Math.sin(f.phase * 1.7), 0.88 + 0.2 * Math.sin(f.phase), 0.9 + 0.15 * Math.cos(f.phase));
  }
  for (const b of birds) {
    b.visible = settings.liveWorld;
    if (!settings.liveWorld) continue;
    const u = b.userData; u.a += u.speed * dt;
    b.position.set(Math.cos(u.a) * u.r, u.y + Math.sin(u.a * 3) * 26, Math.sin(u.a) * u.r);
    b.rotation.y = -u.a + Math.PI / 2;
    u.wings[0].rotation.z = Math.sin(performance.now() * 0.008 + u.phase) * 0.5;
    u.wings[1].rotation.z = -u.wings[0].rotation.z;
  }
  for (const s of lavaSmoke) {
    s.visible = settings.liveWorld;
    if (!settings.liveWorld) continue;
    const u = s.userData; u.t += dt * rnd(0.14, 0.07);
    if (u.t > 1) { u.t = 0; u.drift = rnd(TAU); }
    const spread = u.t * 190;
    s.position.set(Math.cos(u.drift) * spread, CRATER_HEIGHT + 90 + u.t * 620, Math.sin(u.drift) * spread);
    s.scale.setScalar(0.7 + u.t * 3.1);
    s.material.opacity = 0.26 * (1 - u.t);
  }
  if (!inMenu && settings.liveWorld) {
    lavaTimer -= dt;
    if (lavaTimer <= 0) { lavaTimer = rnd(26, 14); spawnLavaBomb(); }
    updateLavaBombs(dt);
  }
  sunDisc.position.copy(target).addScaledVector(sunDir, 34000);
  moonDisc.position.copy(target).addScaledVector(sunDir, -34000);
  sunDisc.visible = elevation > 0.02;
  moonDisc.visible = elevation < -0.02;
}

/* ---------- movement and vehicles ---------- */
const keys = Object.create(null);
function inputCode(e) {
  if (e.code && e.code !== 'Unidentified') return e.code;
  const k = e.key;
  if (!k) return '';
  if (k === ' ') return 'Space';
  if (k === 'Shift') return 'ShiftLeft';
  if (k === 'Control') return 'ControlLeft';
  if (k === 'Alt') return 'AltLeft';
  if (k === 'Escape') return 'Escape';
  if (k.startsWith('Arrow')) return k;
  if (k.length === 1 && /[a-z]/i.test(k)) return 'Key' + k.toUpperCase();
  if (k.length === 1 && /[0-9]/.test(k)) return 'Digit' + k;
  return k;
}
const raycaster = new THREE.Raycaster();
function hasLineOfSight(from, to) {
  const dx = to.x - from.x, dz = to.z - from.z;
  const len = Math.hypot(dx, dz);
  if (len < 2) return true;
  const steps = Math.min(40, Math.max(4, Math.ceil(len / 26)));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const x = from.x + dx * t, z = from.z + dz * t;
    if (lerp(from.y, to.y, t) < Math.max(groundHeight(x, z), 0) + 2) return false;
  }
  return true;
}
const forwardFromYaw = (y) => vec(-Math.sin(y), 0, -Math.cos(y));
const rightFromYaw = (y) => vec(Math.cos(y), 0, -Math.sin(y));
let planeBeacon = null;
player.regenDelay = 0;
player.phase = 0;

function setVehicleVisibility() {
  vehicles.buggy.group.visible = true;
  vehicles.glider.group.visible = !!vehicles.glider.deployed;
  vehicles.plane.group.visible = !!vehicles.plane.deployed;
  if (adventurer) adventurer.root.visible = player.mode === 'foot';
}
function enterVehicle(mode) {
  if (player.mode === mode) return;
  const f = forwardFromYaw(player.yaw);
  if (mode === 'buggy') {
    const g = vehicles.buggy.group;
    if (dist2(g.position, player.pos) > 170) {
      g.position.set(player.pos.x + f.x * 16, groundHeight(player.pos.x + f.x * 16, player.pos.z + f.z * 16), player.pos.z + f.z * 16);
    }
    g.rotation.y = player.yaw;
    player.speed = 0;
  } else if (mode === 'glider') {
    if (!player.gliderUnlocked) { showHint('Clear all three camps to unlock the glider'); return; }
    const g = vehicles.glider.group;
    g.position.set(player.pos.x + f.x * 12, Math.max(player.pos.y + 105, groundHeight(player.pos.x, player.pos.z) + 105), player.pos.z + f.z * 12);
    g.rotation.set(0, player.yaw, 0);
    vehicles.glider.deployed = true;
    player.speed = 72; player.airPitch = -0.04;
  } else if (mode === 'plane') {
    if (!player.planeUnlocked) { showHint('Glide 500 m to unlock the floatplane'); return; }
    const g = vehicles.plane.group;
    const px = player.pos.x + f.x * 130, pz = player.pos.z + f.z * 130;
    // Launch already flying: a cold taxi stall made the final objective look broken.
    g.position.set(px, Math.max(groundHeight(px, pz) + 45, player.pos.y + 30, 45), pz);
    g.rotation.set(0, player.yaw, 0);
    vehicles.plane.deployed = true;
    player.speed = 74; player.throttle = 1; player.airPitch = 0;
  }
  player.mode = mode;
  player.sprinting = false;
  camTransition = 1;
  player.vel.set(0, 0, 0);
  player.bank = 0;
  player.grounded = false; player.wasGrounded = false; player.stepTimer = 0;
  setVehicleVisibility();
  toast(mode === 'buggy' ? 'BUGGY — WASD DRIVE · E EXIT' : mode === 'glider' ? 'GLIDER — W DIVE · S CLIMB · A/D BANK' : 'FLOATPLANE — W THROTTLE · ↑↓ PITCH · E EXIT', 'good');
}
function exitVehicle() {
  if (player.mode === 'foot') return;
  const group = player.mode === 'buggy' ? vehicles.buggy.group : player.mode === 'glider' ? vehicles.glider.group : vehicles.plane.group;
  const r = rightFromYaw(player.yaw);
  const nx = group.position.x + r.x * 12, nz = group.position.z + r.z * 12;
  player.pos.set(nx, Math.max(groundHeight(nx, nz) + EYE_HEIGHT, group.position.y + 2), nz);
  player.mode = 'foot';
  player.sprinting = false;
  camTransition = 1;
  player.speed = 0; player.throttle = 0; player.vel.set(0, 0, 0);
  player.bank = 0; player.airPitch = 0; player.grounded = false; player.wasGrounded = false; player.stepTimer = 0;
  setVehicleVisibility();
}
function updatePlayer(dt) {
  player.fireTimer = Math.max(0, player.fireTimer - dt);
  player.invuln = Math.max(0, player.invuln - dt);
  player.regenDelay = Math.max(0, player.regenDelay - dt);
  if (player.regenDelay <= 0 && player.health > 0 && player.health < 100) player.health = Math.min(100, player.health + dt * 3.2);
  if (player.reloadTimer > 0) {
    player.reloadTimer -= dt;
    if (player.reloadTimer <= 0) {
      const need = MAG_SIZE - player.ammo;
      const take = Math.min(need, player.reserve);
      player.ammo += take; player.reserve -= take;
      toast('MAGAZINE READY', 'good');
    }
  }
  const f = forwardFromYaw(player.yaw), r = rightFromYaw(player.yaw);
  const moveSpeed = Math.hypot(player.vel.x, player.vel.z);
  player.phase += dt * (1 + clamp(moveSpeed / 32, 0, 1) * 0.75);

  if (player.mode === 'foot') {
    const mx = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0);
    const mz = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0);
    const wish = f.clone().multiplyScalar(mz).add(r.clone().multiplyScalar(mx));
    if (wish.lengthSq() > 0) wish.normalize();
    const sprint = keys.ShiftLeft || keys.ShiftRight;
    player.sprinting = sprint && wish.lengthSq() > 0;
    let speed = sprint ? 32 : 16;
    if (groundHeight(player.pos.x, player.pos.z) < 4) speed *= 0.7;
    const target = wish.multiplyScalar(speed);
    const k = 1 - Math.exp(-dt * 11);
    player.vel.x = lerp(player.vel.x, target.x, k);
    player.vel.z = lerp(player.vel.z, target.z, k);
    if (keys.Space && player.grounded) { player.vel.y = 34; player.grounded = false; player.wasGrounded = false; sfx('jump'); }
    player.vel.y -= 80 * dt;
    const prevX = player.pos.x, prevZ = player.pos.z;
    player.pos.addScaledVector(player.vel, dt);
    const ground = Math.max(groundHeight(player.pos.x, player.pos.z), 0.5) + EYE_HEIGHT;
    if (player.pos.y < ground) { player.pos.y = ground; player.vel.y = 0; }
    const wasGrounded = player.wasGrounded;
    player.grounded = player.pos.y <= ground + 0.01;
    player.wasGrounded = player.grounded;
    if (player.grounded && !wasGrounded) {
      sfx('land');
      spawnDust(player.pos.clone().add(vec(0, -EYE_HEIGHT + 1, 0)), groundHeight(player.pos.x, player.pos.z) < 5 ? 0xbed7d8 : 0x9d8a68, 4);
    }
    if (player.grounded && moveSpeed > 3) {
      player.stepTimer -= dt;
      if (player.stepTimer <= 0) {
        sfx(player.sprinting ? 'sprintStep' : 'step');
        player.stepTimer = player.sprinting ? 0.28 : 0.43;
      }
    } else player.stepTimer = 0;
    if (player.sprinting && player.grounded && rng() < dt * 9) {
      spawnDust(player.pos.clone().add(vec(0, -EYE_HEIGHT + 1, 0)), groundHeight(player.pos.x, player.pos.z) < 5 ? 0xbed7d8 : 0x9d8a68, 2);
    }
    updateDynamicColliders();
    resolveFootCollisions(prevX, prevZ);
  } else if (player.mode === 'buggy') {
    const g = vehicles.buggy.group;
    const throttle = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0);
    const steer = (keys.KeyA ? 1 : 0) - (keys.KeyD ? 1 : 0);
    const boost = keys.ShiftLeft || keys.ShiftRight ? 1.55 : 1;
    player.speed += throttle * 42 * boost * dt;
    if (keys.Space) player.speed -= 68 * dt;
    player.speed *= Math.exp(-dt * (throttle ? 0.42 : 1.35));
    player.speed = clamp(player.speed, -14, 78 * boost);
    player.yaw += steer * dt * (0.55 + Math.abs(player.speed) / 100);
    const dir = forwardFromYaw(player.yaw);
    g.position.x += dir.x * player.speed * dt;
    g.position.z += dir.z * player.speed * dt;
    const gh = groundHeight(g.position.x, g.position.z);
    if (gh < 3) { g.position.x -= dir.x * player.speed * dt; g.position.z -= dir.z * player.speed * dt; player.speed *= 0.82; }
    g.position.y = lerp(g.position.y, Math.max(gh, 2) + 1.5, 1 - Math.exp(-dt * 9));
    g.rotation.y = player.yaw;
    const n = terrainNormal(g.position.x, g.position.z);
    g.rotation.x = lerp(g.rotation.x, Math.asin(clamp(n.z, -0.5, 0.5)), 1 - Math.exp(-dt * 5));
    g.rotation.z = lerp(g.rotation.z, -Math.asin(clamp(n.x, -0.5, 0.5)), 1 - Math.exp(-dt * 5));
    for (const w of vehicles.buggy.wheels) w.rotation.x += player.speed * dt * 0.28;
    player.pos.copy(g.position).add(vec(0, 5, 0));
    if (Math.abs(player.speed) > 12 && rng() < dt * 12) spawnDust(g.position.clone().addScaledVector(dir, -12), gh < 5 ? 0xbed7d8 : 0x9d8a68, 2);
  } else if (player.mode === 'glider') {
    const g = vehicles.glider.group;
    const dive = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0);
    const bank = (keys.KeyA ? 1 : 0) - (keys.KeyD ? 1 : 0);
    const boost = keys.ShiftLeft || keys.ShiftRight ? 1.35 : 1;
    player.speed = clamp(player.speed + dive * 26 * dt - 4.5 * dt + (boost - 1) * 26 * dt, 22, 125);
    player.airPitch = lerp(player.airPitch, dive ? -dive * 0.30 : 0, 1 - Math.exp(-dt * 3));
    player.bank = lerp(player.bank, bank * 0.55, 1 - Math.exp(-dt * 4));
    player.yaw += bank * dt * (0.30 + player.speed / 240);
    const dir = forwardFromYaw(player.yaw);
    const before = g.position.clone();
    g.position.x += dir.x * player.speed * dt;
    g.position.z += dir.z * player.speed * dt;
    g.position.y += (Math.sin(player.airPitch) * player.speed - 5.5) * dt;
    g.rotation.set(player.airPitch, player.yaw, player.bank, 'YXZ');
    const gh = groundHeight(g.position.x, g.position.z);
    if (g.position.y > gh + 18) player.glideDistance += dist2(before, g.position);
    if (g.position.y < gh + 4) {
      g.position.y = gh + 4;
      player.speed *= Math.exp(-dt * 2.2);
      if (rng() < dt * 8) spawnDust(g.position, 0x9d8a68, 2);
    }
    player.pos.copy(g.position);
  } else if (player.mode === 'plane') {
    const g = vehicles.plane.group;
    const thr = keys.KeyW ? 1 : keys.KeyS ? -0.55 : 0;
    player.throttle = lerp(player.throttle, thr < 0 ? 0 : thr, 1 - Math.exp(-dt * 1.4));
    const liftReady = player.speed > 55;
    player.speed += (player.throttle * 44 - (liftReady ? 7 : 12) - (keys.Space ? 26 : 0)) * dt;
    player.speed = clamp(player.speed, 0, 185);
    const pitchInput = (keys.ArrowUp ? 1 : 0) + (keys.ArrowDown ? -1 : 0);
    const steer = (keys.KeyA ? 1 : 0) - (keys.KeyD ? 1 : 0);
    player.airPitch = lerp(player.airPitch, pitchInput * 0.26, 1 - Math.exp(-dt * 2.6));
    player.bank = lerp(player.bank, steer * 0.38, 1 - Math.exp(-dt * 3.4));
    player.yaw += steer * dt * (liftReady ? 0.55 : 0.28);
    const dir = forwardFromYaw(player.yaw);
    const before = g.position.clone();
    g.position.x += dir.x * player.speed * dt;
    g.position.z += dir.z * player.speed * dt;
    const gh = groundHeight(g.position.x, g.position.z);
    if (liftReady) {
      g.position.y += (Math.sin(player.airPitch) * player.speed + (player.speed - 55) * 0.18) * dt;
      if (g.position.y > 700) g.position.y = lerp(g.position.y, 700, dt * 0.4);
    } else {
      g.position.y = lerp(g.position.y, Math.max(gh, 0) + 4.5, 1 - Math.exp(-dt * 4));
    }
    if (g.position.y < gh + 4.5) {
      g.position.y = gh + 4.5;
      if (player.throttle < 0.1) player.speed *= Math.exp(-dt * 1.6);
    }
    g.rotation.set(liftReady ? player.airPitch : 0, player.yaw, player.bank, 'YXZ');
    vehicles.plane.prop.rotation.z += player.speed * dt * 0.9;
    if (liftReady && g.position.y > gh + 15) player.planeDistance += dist2(before, g.position);
    player.pos.copy(g.position);
    if (player.speed > 18 && rng() < dt * 22) {
      const wakePos = g.position.clone().addScaledVector(dir, -18);
      wakePos.y = Math.max(groundHeight(wakePos.x, wakePos.z), 0) + 2;
      spawnParticle(wakePos, vec(rnd(8, -8), rnd(8, 1), rnd(8, -8)), rnd(0.9, 0.4), rnd(4, 1.5), 0xd9eef0, 4, 0.6);
    }
  }
}

let camTransition = 0;
const camLook = vec(0, 0, 0);
function cameraFloorAt(x, z, margin = 4) { return Math.max(groundHeight(x, z), 0) + margin; }
function keepCameraAboveWorld(margin = 4) {
  const floor = cameraFloorAt(camera.position.x, camera.position.z, margin);
  if (camera.position.y < floor) camera.position.y = floor;
}
function updateCamera(dt) {
  if (gameState === 'menu' || (gameState === 'panel' && panelReturn === 'menu')) {
    const t = performance.now() * 0.000052;
    camera.position.set(Math.cos(t) * 7100, 2350 + Math.sin(t * 1.7) * 380, Math.sin(t) * 7100);
    camera.lookAt(0, 540, 0);
    return;
  }
  const shake = shakeAmount * settings.shake / 100;
  const jitter = vec(rnd(shake, -shake), rnd(shake, -shake) * 0.6, rnd(shake, -shake));
  // A mode change eases between two very different rigs instead of snapping.
  const switching = camTransition > 0;
  camTransition = Math.max(0, camTransition - dt);
  const ease = switching ? 2.8 : 1;
  let look;
  if (player.mode === 'foot') {
    // Third-person orbit at human scale. Cheap height-field marching replaces a
    // 165k-triangle raycast, so terrain collision costs the same on every machine.
    const cp = Math.cos(player.pitch);
    const orbit = vec(-Math.sin(player.yaw) * cp, Math.sin(player.pitch), -Math.cos(player.yaw) * cp);
    const pivot = player.pos.clone().add(vec(0, 2, 0));
    const aiming = player.aiming && settings.aim;
    const dist = settings.followDistance * (aiming ? 0.17 : 0.28);
    const shoulder = aiming ? 3.6 : 2.2;
    const desired = pivot.clone().addScaledVector(orbit, -dist).addScaledVector(rightFromYaw(player.yaw), shoulder);
    const toCam = desired.clone().sub(pivot);
    const len = toCam.length();
    if (len > 0.5) {
      toCam.divideScalar(len);
      const hitDist = heightRayDistance(pivot, toCam, len, 2.5);
      if (hitDist < len) desired.copy(pivot).addScaledVector(toCam, Math.max(1.5, hitDist - 1));
    }
    desired.y = Math.max(desired.y, cameraFloorAt(desired.x, desired.z, 3));
    camera.position.lerp(desired, 1 - Math.exp(-dt * 12 / ease));
    camera.position.add(jitter.multiplyScalar(0.25));
    keepCameraAboveWorld(3);
    look = camera.position.clone().addScaledVector(orbit, aiming ? 150 : 120);
  } else {
    const dist = settings.followDistance * (player.mode === 'plane' ? 0.72 : player.mode === 'glider' ? 0.42 : 0.25);
    const height = player.mode === 'plane' ? 17 : player.mode === 'glider' ? 10 : 7;
    const dir = forwardFromYaw(player.yaw);
    const desired = player.pos.clone().addScaledVector(dir, -dist).add(vec(0, height, 0));
    desired.y = Math.max(desired.y, cameraFloorAt(desired.x, desired.z));
    camera.position.lerp(desired, 1 - Math.exp(-dt * 5.5 / ease));
    camera.position.add(jitter.multiplyScalar(0.35));
    keepCameraAboveWorld();
    look = player.pos.clone().addScaledVector(dir, 34).add(vec(0, 8 + player.airPitch * 55, 0));
  }
  look.y = Math.max(look.y, cameraFloorAt(look.x, look.z));
  camLook.lerp(look, 1 - Math.exp(-dt * (switching ? 3.5 : 12)));
  camera.lookAt(camLook);
  const targetFov = settings.fov
    + (player.mode === 'plane' ? player.speed / 14 : player.mode === 'buggy' ? Math.abs(player.speed) / 12 : 0)
    + (player.mode === 'foot' && player.sprinting && !player.aiming ? 4 : 0)
    - (player.mode === 'foot' && player.aiming && settings.aim ? 8 : 0);
  const nextFov = lerp(camera.fov, targetFov, 1 - Math.exp(-dt * 3));
  if (Math.abs(nextFov - camera.fov) > 0.01) {
    camera.fov = nextFov;
    camera.updateProjectionMatrix();
  }
}

/* ---------- combat ---------- */
function showHitmarker() {
  const el = $('hitmarker');
  el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
}
function reload() {
  if (player.mode !== 'foot' || player.reloadTimer > 0 || player.reserve <= 0 || player.ammo >= MAG_SIZE) return;
  player.reloadTimer = 1.35;
  sfx('reload');
  showHint('RELOADING', 1.35, true);
}
function shoot() {
  if (gameState !== 'playing' || player.mode !== 'foot' || player.fireTimer > 0 || player.reloadTimer > 0) return;
  if (player.ammo <= 0) { player.fireTimer = 0.25; sfx('empty'); reload(); return; }
  player.ammo--; player.fireTimer = 0.15;
  sfx('shot'); addShake(0.16);
  const aiming = player.aiming && settings.aim;
  const speed = Math.hypot(player.vel.x, player.vel.z);
  const spread = aiming ? 0.0015 : speed > 3 ? 0.010 : 0.0045;
  const dir = new THREE.Vector3(); camera.getWorldDirection(dir);
  dir.addScaledVector(rightFromYaw(player.yaw), rnd(spread, -spread));
  dir.y += rnd(spread, -spread);
  dir.normalize();
  player.pitch = clamp(player.pitch + (aiming ? 0.003 : 0.007), -1.25, 0.85);
  raycaster.set(camera.position, dir);
  raycaster.far = 1800;
  const hits = raycaster.intersectObjects(hitTargets, false).filter((h) => {
    const e = h.object.userData.entity;
    return e && !(e.dead || e.exploded);
  });
  let best = hits[0] || null;
  const terrainDist = heightRayDistance(camera.position, dir, 1800, 0);
  if (terrainDist < 1800 && (!best || terrainDist < best.distance)) {
    best = { distance: terrainDist, point: camera.position.clone().addScaledVector(dir, terrainDist), object: null };
  }
  const point = best ? best.point.clone() : camera.position.clone().addScaledVector(dir, 1400);
  let muzzle = camera.position.clone().addScaledVector(dir, 3).addScaledVector(rightFromYaw(player.yaw), 0.5).add(vec(0, -0.6, 0));
  if (player.mode === 'foot' && adventurer) {
    adventurer.root.updateMatrixWorld();
    muzzle = adventurer.root.localToWorld(vec(8, 26, -5));
  }
  spawnTracer(muzzle, point);
  spawnParticle(muzzle, vec(rnd(5, -5), rnd(5, -2), rnd(5, -5)), 0.08, 2.2, 0xffd27a, 0, 0.9);
  if (best && best.object && best.object.userData.entity) {
    const ent = best.object.userData.entity;
    if (ent.kind === 'smuggler' || ent.kind === 'boar') damageEnemy(ent, best.object.userData.head ? 90 : 42);
    else explodeBarrel(ent);
  } else if (best) spawnDust(best.point, 0xa39372, 4);
}
function damageEnemy(enemy, amount) {
  if (!enemy || enemy.dead) return;
  enemy.hp -= amount;
  showHitmarker(); sfx('hit');
  enemy.aggro = 9999;
  enemy.target = player.pos.clone();
  if (enemy.hp <= 0) killEnemy(enemy);
}
function killEnemy(enemy) {
  if (enemy.dead) return;
  enemy.dead = true;
  enemy.deathTimer = 1.6;
  enemy.group.rotation.z = 1.25;
  enemy.group.position.y -= 2;
  spawnDust(enemy.group.position, enemy.kind === 'boar' ? 0x6a5741 : 0x8a3d32, 7);
  if (enemy.kind === 'boar') {
    player.wildlifeKills++;
    if (rng() < 0.45) createPickup(enemy.group.position.x, enemy.group.position.z, 'health');
  } else {
    player.kills++;
    if (rng() < 0.55) createPickup(enemy.group.position.x, enemy.group.position.z, rng() < 0.5 ? 'ammo' : 'health');
  }
  if (enemy.camp && enemy.camp.enemies.every((e) => e.dead) && !enemy.camp.cleared) {
    enemy.camp.cleared = true;
    const beacon = campMarkers[enemy.camp.index];
    beacon.mat.color.setHex(0x59d08a);
    beacon.cap.material.color.setHex(0x59d08a);
    player.health = Math.min(100, player.health + 15);
    player.reserve += 30;
    createPickup(enemy.camp.x, enemy.camp.z, 'ammo');
    createPickup(enemy.camp.x + 16, enemy.camp.z, 'health');
    toast(enemy.camp.name + ' CLEARED', 'good', 'Resupply dropped at the camp');
    sfx('unlock');
  }
  updateObjectives();
}
function damagePlayer(amount, source) {
  if (player.invuln > 0 || player.health <= 0 || gameState !== 'playing') return;
  player.health = Math.max(0, player.health - amount);
  player.invuln = 0.28;
  player.regenDelay = 5;
  addShake(0.45); sfx('hurt');
  const flash = $('damageFlash');
  flash.style.opacity = '0.75';
  setTimeout(() => { flash.style.opacity = '0'; }, 140);
  if (player.health <= 0) respawn();
}
function respawn() {
  exitVehicle();
  player.pos.set(SPAWN.x, SPAWN.y + EYE_HEIGHT, SPAWN.z);
  player.health = 100; player.ammo = Math.max(player.ammo, MAG_SIZE);
  player.vel.set(0, 0, 0);
  toast('RESPAWNED AT THE BEACH', 'bad', 'Progress kept');
}

/* ---------- entity updates ---------- */
function updateEnemies(dt) {
  for (const enemy of enemies) {
    if (enemy.dead) {
      enemy.deathTimer -= dt;
      enemy.group.position.y -= dt * 1.5;
      if (enemy.deathTimer <= 0) enemy.group.visible = false;
      continue;
    }
    const p = enemy.group.position;
    const d = dist2(p, player.pos);
    const dy = Math.abs(player.pos.y - p.y);
    let move = null;
    let speed = enemy.speed;
    if (d < enemy.aggro && dy < 260 && player.health > 0) {
      const dir = vec(player.pos.x - p.x, 0, player.pos.z - p.z).normalize();
      if (enemy.kind === 'boar') {
        enemy.attack -= dt;
        if (enemy.charge > 0) {
          enemy.charge -= dt;
          move = enemy.chargeDir || dir;
          speed *= 2.2;
          if (rng() < dt * 10) spawnDust(p, 0x6a5741, 2);
          if (d < 16 && dy < 30 && enemy.attack <= 0) {
            enemy.attack = 1.6; enemy.charge = 0;
            damagePlayer(18, 'boar'); spawnDust(player.pos, 0x8a3d32, 4);
          }
        } else if (d < 52 && d > 12 && dy < 30 && enemy.attack <= 0 && hasLineOfSight(p.clone().add(vec(0, 8, 0)), player.pos)) {
          // Short telegraph before the charge gives players time to side-step.
          enemy.charge = 0.7; enemy.chargeDir = dir.clone(); enemy.attack = 1.7;
          spawnDust(p, 0x6a5741, 5);
          showHint('BOAR CHARGING — STEP ASIDE', 0.9, true);
        } else {
          if (d > 17) move = dir;
          speed *= 1.35;
          if (d < 20 && dy < 30 && enemy.attack <= 0) {
            enemy.attack = 1.3; damagePlayer(12, 'boar'); spawnDust(player.pos, 0x8a3d32, 3);
          }
        }
      } else {
        if (rng() < dt * 0.22) enemy.strafe *= -1;
        const side = vec(-dir.z, 0, dir.x).multiplyScalar(enemy.strafe);
        if (d > 105) move = dir.clone().addScaledVector(side, 0.34).normalize();
        else if (d < 70) move = side;
        enemy.attack -= dt;
        if (d < 400 && dy < 180 && enemy.attack <= 0) {
          enemy.attack = rnd(4.2, 2.8);
          const from = p.clone().add(vec(0, 18, 0));
          const to = player.pos.clone().add(vec(rnd(12, -12), rnd(6, -10), rnd(12, -12)));
          if (hasLineOfSight(from, to)) {
            spawnTracer(from, to, 0xff9c5a);
            const dodge = Math.hypot(player.vel.x, player.vel.z) > 20 ? 0.68 : 1;
            const focus = player.aiming && settings.aim ? 1.12 : 1;
            if (rng() < clamp((0.55 - d / 900) * dodge * focus, 0.08, 0.6)) damagePlayer(8, 'smuggler');
          }
        }
      }
    } else {
      enemy.wander -= dt;
      if (enemy.wander <= 0 || !enemy.target) {
        enemy.wander = rnd(6, 2);
        const a = rnd(TAU), rr = rnd(130, 20);
        enemy.target = vec(enemy.home.x + Math.cos(a) * rr, 0, enemy.home.z + Math.sin(a) * rr);
      }
      const td = Math.hypot(enemy.target.x - p.x, enemy.target.z - p.z);
      if (td > 14) move = vec((enemy.target.x - p.x) / td, 0, (enemy.target.z - p.z) / td);
      speed *= 0.35;
    }
    if (move) {
      p.x += move.x * speed * dt;
      p.z += move.z * speed * dt;
      enemy.group.rotation.y = Math.atan2(-move.x, -move.z);
      enemy.phase += dt * speed * 0.35;
      if (enemy.legs) for (let i = 0; i < enemy.legs.length; i++) enemy.legs[i].rotation.x = Math.sin(enemy.phase + i * Math.PI) * 0.45;
    }
    const gh = groundHeight(p.x, p.z);
    if (gh < 6) {
      p.x = lerp(p.x, enemy.home.x, dt * 2);
      p.z = lerp(p.z, enemy.home.z, dt * 2);
    }
    p.y = gh;
  }
}
function updatePickups(dt) {
  for (let i = pickups.length - 1; i >= 0; i--) {
    const p = pickups[i];
    if (p.collected) continue;
    p.phase += dt * 2.2;
    p.group.rotation.y += dt * 1.4;
    p.group.position.y = p.pos.y + 5 + Math.sin(p.phase) * 1.5;
    if (player.mode === 'foot' && dist2(p.group.position, player.pos) < 17) {
      p.collected = true;
      p.group.visible = false;
      if (p.type === 'health') { player.health = Math.min(100, player.health + 38); toast('+38 HEALTH', 'good'); }
      else { player.reserve += 90; toast('+90 RESERVE AMMO', 'good'); }
      sfx('pickup');
    }
  }
}
function updateObjectives() {
  const cleared = camps.filter((c) => c.cleared).length;
  if (cleared === 3 && !player.gliderUnlocked) {
    player.gliderUnlocked = true;
    toast('GLIDER UNLOCKED — PRESS G', 'good', 'Launch from high ground');
    sfx('unlock');
  }
  if (player.gliderUnlocked && !player.planeUnlocked && player.glideDistance >= 500) {
    player.planeUnlocked = true;
    toast('FLOATPLANE UNLOCKED — PRESS F', 'good', 'The final flight is yours');
    sfx('unlock');
    planeBeacon = makeBeacon(0x8fd6ff);
    planeBeacon.group.position.set(AIRFIELD.x, AIRFIELD.y + 8, AIRFIELD.z);
    worldProps.add(planeBeacon.group);
  }
  if (player.planeUnlocked && !player.finalComplete && player.planeDistance >= 2000) {
    player.finalComplete = true;
    $('finalBanner').classList.remove('hidden');
    toast('EXPEDITION COMPLETE', 'good', 'Keep exploring the archipelago');
    sfx('unlock');
  }

  let title, sub, count, progress;
  if (!player.gliderUnlocked) {
    title = 'CLEAR THE SMUGGLER CAMPS';
    sub = 'Find the red camp markers on the map';
    count = cleared + ' / 3'; progress = cleared / 3;
  } else if (!player.planeUnlocked) {
    title = 'GLIDE 500 METRES';
    sub = 'Press G to launch · W dive · S climb · A/D bank';
    count = Math.floor(player.glideDistance) + ' / 500 m';
    progress = clamp(player.glideDistance / 500, 0, 1);
  } else if (!player.finalComplete) {
    title = 'FLY THE FLOATPLANE';
    sub = 'Press F to launch · W throttle · ↑↓ pitch · fly 2 km';
    count = Math.floor(player.planeDistance) + ' / 2000 m';
    progress = clamp(player.planeDistance / 2000, 0, 1);
  } else {
    title = 'FREE FLIGHT';
    sub = 'Smugglers down · island explored · archipelago open';
    count = 'DONE'; progress = 1;
  }
  $('objectiveTitle').textContent = title;
  $('objectiveSub').textContent = sub;
  $('objectiveCount').textContent = count;
  $('objectiveBar').firstElementChild.style.width = (progress * 100).toFixed(1) + '%';
}

/* ---------- UI ---------- */
let gameState = 'menu';
let panelReturn = 'menu';
let settingsTab = 'Graphics';
let lastTime = performance.now();
let fpsSmooth = 60;
let lowFpsTime = 0;
let highFpsTime = 0;
let qualityCooldown = 0;
let autoQualityStep = 0;
let hintTimer = 0;
let hintLockUntil = 0;
let hudTick = 0;
let suppressLockPause = false;
let dragLook = false;
let dragMoved = false;
let mouseFire = false;
let mouseButton = -1;
let pauseGuardUntil = 0;
let lastDragX = 0, lastDragY = 0;

function toast(text, type = '', sub = '') {
  const box = $('notifications');
  const el = document.createElement('div');
  el.className = 'toast ' + type;
  el.innerHTML = String(text) + (sub ? '<small>' + String(sub) + '</small>' : '');
  box.appendChild(el);
  while (box.children.length > 4) box.removeChild(box.firstChild);
  setTimeout(() => { if (el.parentNode) el.parentNode.removeChild(el); }, 4200);
}
function showHint(text, duration = 2.4, priority = false) {
  if (!settings.hints) return;
  const el = $('hint');
  // Refreshing the same hint every 0.35 s restarted its fade animation.
  if (el.textContent !== text || el.classList.contains('hidden')) {
    el.textContent = text;
    el.classList.remove('hidden');
  }
  hintTimer = duration;
  if (priority) hintLockUntil = performance.now() + duration * 1000;
}
function clearMouseState() {
  mouseFire = false;
  dragLook = false;
  dragMoved = false;
  mouseButton = -1;
  player.aiming = false;
}
function showScreen(name) {
  $('menu').classList.toggle('hidden', name !== 'menu');
  $('panelScreen').classList.toggle('hidden', name !== 'panel');
  $('pauseScreen').classList.toggle('hidden', name !== 'paused');
  const inGame = name === 'playing' || name === 'paused';
  $('hud').classList.toggle('hidden', !inGame);
  $('crosshair').classList.toggle('hidden', name !== 'playing');
  if (name !== 'playing') $('hint').classList.add('hidden');
}
function requestLock() {
  if (gameState !== 'playing' || document.pointerLockElement === canvas) return;
  try {
    const p = canvas.requestPointerLock();
    if (p && p.catch) p.catch(() => showHint('POINTER LOCK UNAVAILABLE — DRAG LMB OR RMB TO LOOK', 4.5, true));
  } catch (e) {
    showHint('POINTER LOCK UNAVAILABLE — DRAG LMB OR RMB TO LOOK', 4.5, true);
  }
}
function releaseLock() {
  suppressLockPause = true;
  clearMouseState();
  if (document.pointerLockElement) document.exitPointerLock();
  else suppressLockPause = false;
}
function openPause() {
  if (gameState !== 'playing') return;
  gameState = 'paused';
  // Esc can both exit pointer lock and reach keydown in some browsers.
  // Ignore an immediate second Esc so the pause menu does not vanish.
  pauseGuardUntil = performance.now() + 350;
  clearMouseState();
  releaseLock();
  showScreen('paused');
}
function resume() {
  gameState = 'playing';
  pauseGuardUntil = 0;
  showScreen('playing');
  requestLock();
}
function closePanel() {
  gameState = panelReturn;
  pauseGuardUntil = 0;
  showScreen(panelReturn);
  clearMouseState();
  if (panelReturn === 'playing') requestLock();
}
function openPanel(type, from) {
  panelReturn = from;
  gameState = 'panel';
  releaseLock();
  showScreen('panel');
  $('panelTitle').textContent = type === 'settings' ? 'SETTINGS' : type === 'help' ? 'HOW TO PLAY' : type === 'outfit' ? 'OUTFIT' : 'GARAGE';
  $('panelCard').className = 'panel wide';
  if (type === 'settings') renderSettings();
  else if (type === 'help') renderHelp();
  else if (type === 'outfit') renderOutfit();
  else renderGarage();
}
function resetWorld() {
  exitVehicle();
  player.mode = 'foot';
  player.pos.set(SPAWN.x, SPAWN.y + EYE_HEIGHT, SPAWN.z);
  player.vel.set(0, 0, 0);
  player.aiming = false;
  player.sprinting = false;
  player.grounded = true; player.wasGrounded = true; player.stepTimer = 0;
  player.yaw = Math.atan2(SPAWN.x, SPAWN.z);
  player.pitch = -0.04;
  player.health = 100; player.ammo = MAG_SIZE; player.reserve = 180;
  player.speed = 0; player.throttle = 0; player.bank = 0; player.airPitch = 0;
  player.gliderUnlocked = false; player.planeUnlocked = false; player.finalComplete = false;
  player.glideDistance = 0; player.planeDistance = 0; player.kills = 0; player.wildlifeKills = 0;
  player.invuln = 0; player.regenDelay = 0; player.fireTimer = 0; player.reloadTimer = 0;
  for (const e of enemies) {
    e.dead = false; e.hp = e.maxHp; e.deathTimer = 0; e.aggro = e.kind === 'boar' ? 190 : 430;
    e.group.visible = true; e.group.position.copy(e.home); e.group.rotation.set(0, rnd(TAU), 0);
    e.target = null; e.wander = rnd(4); e.attack = rnd(3);
    e.charge = 0; e.chargeDir = null; e.strafe = rng() < 0.5 ? -1 : 1;
  }
  for (const b of barrels) { b.exploded = false; b.group.visible = true; }
  for (const p of pickups) { p.collected = false; p.group.visible = true; }
  for (const c of camps) c.cleared = false;
  for (let i = 0; i < campMarkers.length; i++) {
    campMarkers[i].mat.color.setHex(0xff5b4e);
    campMarkers[i].cap.material.color.setHex(0xff5b4e);
  }
  if (planeBeacon) { worldProps.remove(planeBeacon.group); planeBeacon = null; }
  vehicles.glider.deployed = false; vehicles.plane.deployed = false;
  vehicles.buggy.group.position.set(SPAWN.x + 55, groundHeight(SPAWN.x + 55, SPAWN.z + 22), SPAWN.z + 22);
  vehicles.buggy.group.rotation.set(0, player.yaw, 0);
  vehicles.buggy.group.visible = true;
  vehicles.glider.group.visible = false; vehicles.plane.group.visible = false;
  for (const arr of [particles, tracers, shockwaves, pendingExplosions, lavaBombs]) {
    for (const item of arr) {
      if (item.mesh) {
        scene.remove(item.mesh);
        if (arr === particles) {
          particlePool.push(item.mesh);
        } else {
          if (item.mesh.geometry && item.mesh.geometry !== particleGeo && item.mesh.geometry !== ringGeo) item.mesh.geometry.dispose();
          if (item.mesh.material && item.mesh.material.dispose) item.mesh.material.dispose();
        }
      }
      if (item.line) { scene.remove(item.line); item.line.geometry.dispose(); item.line.material.dispose(); }
      if (item.ring) {
        scene.remove(item.ring);
        if (item.ring.material && item.ring.material.dispose) item.ring.material.dispose();
      }
    }
    arr.length = 0;
  }
  particleMesh.count = 0;
  dayTime = 0.31; weather.mode = 'clear'; weather.intensity = 0; weather.target = 0; weather.timer = 88; weather.flash = 0;
  lavaTimer = 16;
  $('finalBanner').classList.add('hidden');
  $('damageFlash').style.opacity = '0';
  updateObjectives();
}
function startGame() {
  initAudio();
  resetWorld();
  gameState = 'playing';
  camTransition = 0;
  updateCamera(1);
  showScreen('playing');
  const load = $('loading');
  if (load && load.parentNode) load.parentNode.removeChild(load);
  toast('ISLAND SANDBOX ONLINE', 'good', 'Clear the camps · Esc for menu');
  requestLock();
}

/* settings panel */
function settingRow(label, desc, control, value) {
  return '<div class="setting-row"><div class="setting-label"><b>' + label + '</b><small>' + desc + '</small></div>' + control + '<div class="setting-val">' + value + '</div></div>';
}
function rangeControl(key, min, max, step, val, suffix = '%') {
  return '<input type="range" data-set="' + key + '" min="' + min + '" max="' + max + '" step="' + step + '" value="' + val + '">';
}
function toggleControl(key) {
  return '<button class="toggle ' + (settings[key] ? 'on' : '') + '" data-toggle="' + key + '"><i></i></button>';
}
function segControl(key, values) {
  return '<div class="seg">' + values.map((v) => '<button data-set="' + key + '" data-value="' + v + '" class="' + (settings[key] === v ? 'on' : '') + '">' + v + '</button>').join('') + '</div>';
}
function renderSettings() {
  const tabs = ['Camera', 'Control', 'Graphics', 'Optimization', 'Audio', 'World'];
  let rows = '';
  if (settingsTab === 'Camera') {
    rows = settingRow('Field of view', 'Wider view in vehicles', rangeControl('fov', 60, 100, 1, settings.fov), settings.fov + '°') +
      settingRow('Chase distance', 'How far the camera sits back', rangeControl('followDistance', 50, 180, 5, settings.followDistance), settings.followDistance + '%') +
      settingRow('Camera shake', 'Impact and explosion movement', rangeControl('shake', 0, 150, 5, settings.shake), settings.shake + '%') +
      settingRow('Invert vertical look', 'Flip mouse Y axis', toggleControl('invertY'), settings.invertY ? 'ON' : 'OFF');
  } else if (settingsTab === 'Control') {
    rows = settingRow('Mouse sensitivity', 'Aim and look speed', rangeControl('sensitivity', 30, 200, 5, settings.sensitivity), settings.sensitivity + '%') +
      settingRow('Precision aim', 'Hold RMB to steady the camera', toggleControl('aim'), settings.aim ? 'ON' : 'OFF') +
      '<div class="card"><h4>ON FOOT</h4><p>WASD move · SHIFT sprint · SPACE jump · hold RMB to aim · hold LMB to fire · R reload · B buggy · G glider · F floatplane<br>No pointer lock? Drag with LMB or RMB to look; a drag will not fire.</p></div>' +
      '<div class="card" style="margin-top:10px"><h4>IN VEHICLES</h4><p>WASD drive / steer / bank · ARROW UP/DOWN pitch plane · SHIFT boost · SPACE brake · E exit</p></div>';
  } else if (settingsTab === 'Graphics') {
    rows = settingRow('Quality preset', 'Scales resolution, shadows and detail', segControl('quality', ['Low', 'Medium', 'High', 'Epic', 'Cinematic']), settings.quality) +
      settingRow('Render scale', 'Main sharpness / performance slider', rangeControl('renderScale', 50, 120, 5, settings.renderScale), settings.renderScale + '%') +
      settingRow('Shadows', settings.quality === 'Low' ? 'Unavailable in Low quality' : 'Dynamic sun shadows', toggleControl('shadows'), (settings.shadows && settings.quality !== 'Low') ? 'ON' : 'OFF') +
      settingRow('Vegetation', 'Palms, bushes and grass density', rangeControl('vegetation', 0, 100, 5, settings.vegetation), settings.vegetation + '%') +
      settingRow('Particles', 'Sparks, smoke and rain density', rangeControl('particles', 0, 100, 5, settings.particles), settings.particles + '%') +
      settingRow('View distance', 'Fog and far scenery', rangeControl('drawDistance', 3000, 30000, 1000, settings.drawDistance), (settings.drawDistance / 1000).toFixed(0) + ' km');
  } else if (settingsTab === 'Optimization') {
    rows = settingRow('Auto quality', 'Lower render scale if FPS drops', toggleControl('autoQuality'), settings.autoQuality ? 'ON' : 'OFF') +
      settingRow('View distance', 'Lower this first if FPS is poor', rangeControl('drawDistance', 3000, 30000, 1000, settings.drawDistance), (settings.drawDistance / 1000).toFixed(0) + ' km') +
      settingRow('Render scale', '50% is the emergency setting', rangeControl('renderScale', 50, 120, 5, settings.renderScale), settings.renderScale + '%') +
      '<div class="card"><h4>RECOMMENDED</h4><p>4–8 GB: Low · 8–16 GB: Medium · 16–32 GB: High · 32 GB+: Epic. Press 1/2/3/4/5 in game for quick presets.</p></div>';
  } else if (settingsTab === 'Audio') {
    rows = settingRow('Master volume', 'Everything', rangeControl('master', 0, 100, 5, settings.master), settings.master + '%') +
      settingRow('Music', 'Slow ambient island theme', rangeControl('music', 0, 100, 5, settings.music), settings.music + '%') +
      settingRow('Effects', 'Gunfire, footsteps, explosions', rangeControl('sfx', 0, 100, 5, settings.sfx), settings.sfx + '%') +
      settingRow('Wind', 'Ambient wind and flight speeds', rangeControl('wind', 0, 100, 5, settings.wind), settings.wind + '%');
  } else {
    rows = settingRow('Day length', 'Seconds for a full day/night cycle', rangeControl('dayLength', 90, 900, 30, settings.dayLength), Math.round(settings.dayLength) + 's') +
      settingRow('Rain and storms', 'Allow weather events', toggleControl('rain'), settings.rain ? 'ON' : 'OFF') +
      settingRow('Living world', 'Birds, smoke and volcanic bombs', toggleControl('liveWorld'), settings.liveWorld ? 'ON' : 'OFF') +
      settingRow('Context hints', 'Show key prompts in game', toggleControl('hints'), settings.hints ? 'ON' : 'OFF');
  }
  $('panelContent').innerHTML = '<div class="tabs">' + tabs.map((t) => '<button class="tab ' + (settingsTab === t ? 'active' : '') + '" data-tab="' + t + '">' + t + '</button>').join('') + '</div>' + rows;
}
function renderHelp() {
  $('panelContent').innerHTML = `
    <h3>The run</h3>
    <p>The island is <b>about 8 km across</b>. Clear the three red smuggler camps, take the <b>glider</b>, fly 500 m, then launch the <b>floatplane</b> for the final archipelago flight.</p>
    <div class="cols">
      <div class="card"><h4>Overlay</h4><p>Third-person over-the-shoulder view; the camera pulls in near terrain instead of clipping through it. Red beams mark active camps. Yellow barrels chain-explode.</p></div>
      <div class="card"><h4>Survival</h4><p>Health slowly regenerates out of combat. Green and amber crates restore health and reserve ammo. Boars charge; smugglers shoot from cover.</p></div>
    </div>
    <h3 style="margin-top:18px">Controls</h3>
    <div class="key-grid">
      <div><span>Move</span><kbd>W A S D</kbd></div><div><span>Sprint / boost</span><kbd>SHIFT</kbd></div><div><span>Jump / brake</span><kbd>SPACE</kbd></div>
      <div><span>Fire (hold)</span><kbd>LMB</kbd></div><div><span>Precision aim</span><kbd>RMB</kbd></div><div><span>Look without lock</span><kbd>Drag LMB / RMB</kbd></div><div><span>Reload</span><kbd>R</kbd></div><div><span>Exit vehicle</span><kbd>E</kbd></div>
      <div><span>Buggy</span><kbd>B</kbd></div><div><span>Glider</span><kbd>G</kbd></div><div><span>Floatplane</span><kbd>F</kbd></div>
      <div><span>Plane pitch</span><kbd>↑ climb · ↓ dive</kbd></div><div><span>Pause / menu</span><kbd>ESC</kbd></div><div><span>Quick quality</span><kbd>1 – 5</kbd></div>
    </div>`;
}
function renderOutfit() {
  const cards = Object.entries(OUTFITS).map(([name, o]) => {
    const swatches = [o.coat, o.shirt, o.hat, o.trouser].map((c) => '<i style="background:' + c + '"></i>').join('');
    return '<button class="outfit-card ' + (settings.outfit === name ? 'on' : '') + '" data-outfit="' + name + '">' +
      '<span class="swatches">' + swatches + '</span><b>' + name + '</b><small>' + o.desc + '</small></button>';
  }).join('');
  $('panelContent').innerHTML = '<p>Choose the explorer you take onto the island. Outfits are cosmetic and save automatically.</p>' +
    '<div class="outfit-grid">' + cards + '</div>' +
    '<div class="card" style="margin-top:14px"><h4>LOOK</h4><p>Every outfit uses the same fedora, satchel and whip silhouette. Change it here or from the pause menu — even mid-expedition.</p></div>';
}
function renderGarage() {
  $('panelContent').innerHTML = `
    <p>Three ways across the island. Everything unlocks through play — no purchases, no account.</p>
    <div class="cols three">
      <div class="card"><span class="pill">AVAILABLE</span><h4>DUNE BUGGY</h4><p>Fast beach and ridge travel. Press <b>B</b> anywhere to call it. Shift boosts, Space brakes.</p></div>
      <div class="card"><span class="pill">CLEAR CAMPS</span><h4>RIDGE GLIDER</h4><p>Launches above you with <b>G</b>. W dives for speed, S climbs, A/D bank.</p></div>
      <div class="card"><span class="pill">GLIDE 500 M</span><h4>FLOATPLANE</h4><p>The final sequence. Press <b>F</b>, throttle with W, pitch with ↑↓, and fly the archipelago.</p></div>
    </div>
    <div class="card" style="margin-top:14px"><h4>WORLD</h4><p>Volcanic crater lake, black-sand coves, dense palms, pirate ship, dock, ruin arch, shipwreck and 17 backdrop islands. Weather, day/night, birds, smoke and lava bombs run live.</p></div>`;
}

/* HUD */
function drawMinimap() {
  const c = $('minimap'), ctx = c.getContext('2d');
  const cx = 90, cy = 90, scale = 78 / (R * 1.16);
  const px = (x) => cx + x * scale, py = (z) => cy + z * scale;
  ctx.clearRect(0, 0, 180, 180);
  ctx.fillStyle = '#0c1712'; ctx.fillRect(0, 0, 180, 180);
  ctx.strokeStyle = 'rgba(143,214,255,.18)'; ctx.lineWidth = 1;
  for (let i = 1; i <= 3; i++) { ctx.beginPath(); ctx.arc(cx, cy, i * 22, 0, TAU); ctx.stroke(); }
  ctx.fillStyle = '#263b30'; ctx.beginPath(); ctx.arc(cx, cy, R * scale, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#48634f'; ctx.stroke();
  ctx.fillStyle = '#5c4a38'; ctx.beginPath(); ctx.arc(cx, cy, 7, 0, TAU); ctx.fill();
  for (const camp of camps) {
    ctx.fillStyle = camp.cleared ? '#59d08a' : '#ff5b4e';
    ctx.beginPath(); ctx.arc(px(camp.x), py(camp.z), 4.2, 0, TAU); ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,91,78,.55)';
  for (const e of enemies) if (!e.dead && dist2(e.group.position, player.pos) < 1800) {
    ctx.fillRect(px(e.group.position.x) - 1, py(e.group.position.z) - 1, 2, 2);
  }
  if (player.planeUnlocked) {
    ctx.fillStyle = '#8fd6ff';
    ctx.beginPath(); ctx.arc(px(AIRFIELD.x), py(AIRFIELD.z), 4, 0, TAU); ctx.fill();
  }
  const dir = forwardFromYaw(player.yaw);
  const right = rightFromYaw(player.yaw);
  const x = px(player.pos.x), y = py(player.pos.z);
  const accent = ctx.createLinearGradient(x - 8, y - 8, x + 8, y + 8);
  accent.addColorStop(0, '#ff6f1a');
  accent.addColorStop(0.55, '#ffad21');
  accent.addColorStop(1, '#ffe14a');
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.moveTo(x + dir.x * 8, y + dir.z * 8);
  ctx.lineTo(x - dir.x * 5 + right.x * 4, y - dir.z * 5 + right.z * 4);
  ctx.lineTo(x - dir.x * 5 - right.x * 4, y - dir.z * 5 - right.z * 4);
  ctx.closePath(); ctx.fill();
}
function contextualHint() {
  if (!settings.hints || gameState !== 'playing' || performance.now() < hintLockUntil) return;
  if (player.mode === 'foot') {
    if (player.planeUnlocked) showHint('F — LAUNCH FLOATPLANE · ' + Math.floor(player.planeDistance) + ' / 2000 m flown', 0.5);
    else if (player.gliderUnlocked) showHint('G — LAUNCH GLIDER · ' + Math.floor(player.glideDistance) + ' / 500 m', 0.5);
    else if (dist2(vehicles.buggy.group.position, player.pos) < 170) showHint('B — DRIVE THE BUGGY', 0.5);
  } else if (player.mode === 'buggy') showHint('WASD DRIVE · SHIFT BOOST · SPACE BRAKE · E EXIT', 0.5);
  else if (player.mode === 'glider') {
    const g = vehicles.glider.group;
    const gh = groundHeight(g.position.x, g.position.z);
    showHint(g.position.y < gh + 25 ? 'CLIMB — DISTANCE COUNTS IN THE AIR · S CLIMB' : 'W DIVE · S CLIMB · A/D BANK · E EXIT', 0.5);
  } else {
    const g = vehicles.plane.group;
    showHint(player.speed < 55 ? 'W THROTTLE TO TAKE OFF · ↑↓ PITCH · E EXIT' : '↑ CLIMB · ↓ DIVE · A/D TURN · E EXIT', 0.5);
  }
}
const hudCache = Object.create(null);
function setHudText(id, value) {
  if (hudCache[id] === value) return;
  hudCache[id] = value;
  $(id).textContent = value;
}
function setHudWidth(id, value) {
  const key = id + ':width';
  if (hudCache[key] === value) return;
  hudCache[key] = value;
  $(id).style.width = value;
}
function updateHUD(dt) {
  hudTick += dt;
  const hrs = Math.floor(dayTime * 24), mins = Math.floor(((dayTime * 24) % 1) * 60);
  setHudText('clock', fmt2(hrs) + ':' + fmt2(mins));
  setHudText('period', dayFactor > 0.72 ? 'DAY' : dayFactor > 0.22 ? (dayTime < 0.5 ? 'DAWN' : 'DUSK') : 'NIGHT');
  setHudText('weather', weather.mode.toUpperCase() + (weather.intensity > 0.1 ? ' ' + Math.round(weather.intensity * 100) + '%' : ''));
  setHudText('fps', Math.round(fpsSmooth) + ' FPS');
  setHudWidth('healthBar', Math.round(player.health) + '%');
  setHudText('healthNum', Math.max(0, Math.round(player.health)));
  setHudWidth('ammoBar', (player.ammo / MAG_SIZE * 100).toFixed(1) + '%');
  setHudText('ammoNum', player.ammo + ' / ' + player.reserve);
  setHudText('vehicleTag', player.mode === 'foot' ? 'ON FOOT' : player.mode.toUpperCase());
  const crosshair = $('crosshair');
  if (crosshair.classList.contains('aiming') !== (player.aiming && settings.aim)) crosshair.classList.toggle('aiming', player.aiming && settings.aim);
  const status = player.mode === 'foot'
    ? (player.sprinting ? 'SPRINTING · RMB aim · LMB fire · R reload' : 'WASD move · SHIFT sprint · RMB aim · LMB fire · R reload')
    : player.mode === 'buggy' ? 'WASD drive · SHIFT boost · SPACE brake · E exit'
    : player.mode === 'glider' ? 'W dive · S climb · A/D bank · E exit'
    : 'W throttle · ↑↓ pitch · A/D turn · E exit';
  setHudText('statusLine', player.reloadTimer > 0 ? 'RELOADING…' : status);
  if (hintTimer > 0) { hintTimer -= dt; if (hintTimer <= 0) $('hint').classList.add('hidden'); }
  if (hudTick > 0.35) {
    hudTick = 0;
    drawMinimap();
    contextualHint();
    if (gameState === 'playing') updateObjectives();
  }
}

function updateAutoQuality(rawDt) {
  if (!settings.autoQuality) { lowFpsTime = 0; highFpsTime = 0; return; }
  qualityCooldown = Math.max(0, qualityCooldown - rawDt);
  // Real elapsed time matters here: clamped dt made detection slow at low FPS.
  if (fpsSmooth < 30) lowFpsTime += rawDt; else lowFpsTime = Math.max(0, lowFpsTime - rawDt);
  if (fpsSmooth > 58) highFpsTime += rawDt; else highFpsTime = 0;
  let changed = '';
  if (lowFpsTime > 4 && qualityCooldown <= 0) {
    if (settings.renderScale > 50) {
      settings.renderScale = Math.max(50, settings.renderScale - 10);
      autoQualityStep++;
      changed = 'RENDER SCALE ' + settings.renderScale + '%';
    } else if (settings.vegetation > 30) {
      settings.vegetation = Math.max(30, settings.vegetation - 15);
      changed = 'VEGETATION ' + settings.vegetation + '%';
    } else if (settings.particles > 30) {
      settings.particles = Math.max(30, settings.particles - 15);
      changed = 'PARTICLES ' + settings.particles + '%';
    } else if (settings.shadows) {
      settings.shadows = false;
      changed = 'SHADOWS OFF';
    } else if (settings.rain) {
      settings.rain = false;
      changed = 'RAIN OFF';
    }
    if (changed) {
      applySettings();
      if (gameState === 'playing') toast('AUTO QUALITY — ' + changed, 'good', 'Adjust in Settings');
      lowFpsTime = 0; highFpsTime = 0; qualityCooldown = 6;
    } else lowFpsTime = 0;
  } else if (highFpsTime > 14 && qualityCooldown <= 0 && autoQualityStep > 0) {
    autoQualityStep--;
    settings.renderScale = Math.min(100, settings.renderScale + 10);
    applySettings();
    if (gameState === 'playing') toast('AUTO QUALITY — RENDER SCALE ' + settings.renderScale + '%', 'good', 'Performance recovered');
    highFpsTime = 0; qualityCooldown = 10;
  }
}

/* ---------- events ---------- */
$('menu').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-action]');
  if (!btn) return;
  initAudio();
  sfx('ui');
  const a = btn.dataset.action;
  if (a === 'play') startGame();
  else openPanel(a, 'menu');
});
$('pauseScreen').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-pause]');
  if (!btn) return;
  const a = btn.dataset.pause;
  if (a === 'resume') resume();
  else if (a === 'restart') startGame();
  else if (a === 'menu') { gameState = 'menu'; showScreen('menu'); releaseLock(); }
  else openPanel(a, 'paused');
});
$('panelBack').addEventListener('click', closePanel);
$('fullscreenBtn').addEventListener('click', () => {
  initAudio();
  if (!document.fullscreenElement) {
    try { const p = document.documentElement.requestFullscreen(); if (p && p.catch) p.catch(() => {}); } catch (e) {}
  }
  else document.exitFullscreen();
});
$('panelContent').addEventListener('click', (e) => {
  sfx('ui');
  const outfit = e.target.closest('[data-outfit]');
  if (outfit) {
    settings.outfit = outfit.dataset.outfit;
    applyOutfit();
    queueSaveSettings();
    renderOutfit();
    return;
  }
  const tab = e.target.closest('[data-tab]');
  if (tab) { settingsTab = tab.dataset.tab; renderSettings(); return; }
  const tog = e.target.closest('[data-toggle]');
  if (tog) { const k = tog.dataset.toggle; settings[k] = !settings[k]; applySettings(); renderSettings(); return; }
  const seg = e.target.closest('button[data-set]');
  if (seg) {
    settings[seg.dataset.set] = seg.dataset.value;
    if (seg.dataset.set === 'quality') {
      const q = QUALITY[settings.quality];
      settings.vegetation = q.veg; settings.particles = q.particles;
      settings.renderScale = settings.quality === 'Low' ? 60 : settings.quality === 'Medium' ? 80 : 100;
    }
    applySettings(); renderSettings(); return;
  }
});
$('panelContent').addEventListener('input', (e) => {
  const input = e.target.closest('input[type=range][data-set]');
  if (!input) return;
  const key = input.dataset.set;
  settings[key] = Number(input.value);
  const out = input.parentNode.querySelector('.setting-val');
  if (out) out.textContent = key === 'drawDistance' ? (settings[key] / 1000).toFixed(0) + ' km'
    : key === 'dayLength' ? Math.round(settings[key]) + 's'
    : key === 'fov' ? settings[key] + '°' : settings[key] + '%';
  applySettings();
});
window.addEventListener('keydown', (e) => {
  const code = inputCode(e);
  keys[code] = true;
  initAudio();
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code) && gameState === 'playing') e.preventDefault();
  if (e.repeat) return;
  if (code === 'Escape') {
    if (gameState === 'playing') openPause();
    else if (gameState === 'paused') { if (performance.now() >= pauseGuardUntil) resume(); }
    else if (gameState === 'panel') closePanel();
    return;
  }
  if (gameState !== 'playing') return;
  if (code === 'KeyE') exitVehicle();
  else if (code === 'KeyB') enterVehicle('buggy');
  else if (code === 'KeyG') enterVehicle('glider');
  else if (code === 'KeyF') enterVehicle('plane');
  else if (code === 'KeyR') reload();
  else if (/^Digit[1-5]$/.test(code)) {
    const names = ['Low', 'Medium', 'High', 'Epic', 'Cinematic'];
    settings.quality = names[Number(code.slice(-1)) - 1];
    const q = QUALITY[settings.quality];
    settings.vegetation = q.veg; settings.particles = q.particles;
    settings.renderScale = settings.quality === 'Low' ? 60 : settings.quality === 'Medium' ? 80 : 100;
    applySettings(); renderSettings();
    toast('QUALITY — ' + settings.quality.toUpperCase(), 'good');
  }
});
window.addEventListener('keyup', (e) => { keys[inputCode(e)] = false; });
window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; clearMouseState(); });
function applyLook(dx, dy) {
  const s = settings.sensitivity / 100;
  const lookScale = (player.mode === 'glider' || player.mode === 'plane') ? 0.0011 : 0.0021;
  player.yaw -= dx * lookScale * s;
  const inv = settings.invertY ? -1 : 1;
  if (player.mode === 'foot') {
    // Over-the-shoulder camera would dive toward the ground when looking far up.
    player.pitch = clamp(player.pitch - dy * 0.0021 * s * inv, -1.25, 0.85);
  }
}
window.addEventListener('mousemove', (e) => {
  if (gameState !== 'playing') return;
  const locked = document.pointerLockElement === canvas;
  if (!locked) {
    if (!dragLook) return;
    const dx = e.clientX - lastDragX, dy = e.clientY - lastDragY;
    if (Math.abs(dx) + Math.abs(dy) > 3) dragMoved = true;
    lastDragX = e.clientX; lastDragY = e.clientY;
    applyLook(dx, dy);
    return;
  }
  applyLook(e.movementX, e.movementY);
});
canvas.addEventListener('mousedown', (e) => {
  initAudio();
  if (gameState !== 'playing') return;
  if (document.pointerLockElement !== canvas) requestLock();
  dragLook = true;
  dragMoved = false;
  mouseButton = e.button;
  lastDragX = e.clientX; lastDragY = e.clientY;
  // Fire on the next frame, not here: a drag-to-look gesture must not shoot.
  if (e.button === 0) mouseFire = true;
  else if (e.button === 2 && settings.aim && player.mode === 'foot') player.aiming = true;
});
window.addEventListener('mouseup', (e) => {
  if (e.button === 0) mouseFire = false;
  if (e.button === 2) player.aiming = false;
  if (e.button === mouseButton || mouseButton === -1) {
    dragLook = false;
    dragMoved = false;
    mouseButton = -1;
  }
});
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
document.addEventListener('pointerlockchange', () => {
  if (document.pointerLockElement === canvas) {
    suppressLockPause = false;
    dragLook = false;
    dragMoved = false;
    return;
  }
  clearMouseState();
  if (!document.pointerLockElement && gameState === 'playing' && !suppressLockPause) openPause();
  suppressLockPause = false;
});
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  applySettings();
});

/* ---------- boot / loop ---------- */
function animate(now) {
  requestAnimationFrame(animate);
  const rawDt = Math.max(0.001, (now - lastTime) / 1000);
  const dt = Math.min(0.05, rawDt);
  lastTime = now;
  fpsSmooth = lerp(fpsSmooth, 1 / rawDt, 0.08);
  updateAutoQuality(Math.min(0.5, rawDt));
  if (gameState === 'playing') {
    updatePlayer(dt);
    updateAdventurer(dt);
    updateEnemies(dt);
    updatePickups(dt);
    updateParticles(dt);
    updateEnvironment(dt);
    updateAudio(dt);
    updateCamera(dt);
    if (mouseFire && !dragMoved && player.mode === 'foot') shoot();
    updateHUD(dt);
  } else {
    updateParticles(dt * 0.35);
    updateEnvironment(dt * 0.55, true);
    updateAudio(dt);
    updateCamera(dt);
  }
  skyMesh.position.copy(camera.position);
  renderer.render(scene, camera);
}
function init() {
  const detail = $('loadingDetail');
  try {
    detail.textContent = 'building island'; buildTerrain(); buildWater(); buildSky(); createRain(); createClouds();
    detail.textContent = 'planting jungle'; buildVegetation(); buildArchipelago();
    detail.textContent = 'placing landmarks'; buildLandmarks();
    detail.textContent = 'spawning the living world'; buildEntities(); buildVehicles(); buildLivingWorld();
    detail.textContent = 'building the adventurer'; buildAdventurer();
    applySettings(); resetWorld();
    gameState = 'menu'; showScreen('menu');
    if (window.matchMedia && matchMedia('(pointer: coarse)').matches && !matchMedia('(pointer: fine)').matches) {
      $('touchNotice').classList.remove('hidden');
    }
    const load = $('loading');
    load.classList.add('done');
    setTimeout(() => { if (load.parentNode) load.parentNode.removeChild(load); }, 520);
    lastTime = performance.now();
    requestAnimationFrame(animate);
  } catch (err) {
    detail.textContent = 'ERROR: ' + err.message;
    console.error(err);
  }
}
window.IslandDebug = {
  player, camps, enemies, barrels, weather, collisionGrid, dynamicColliders,
  killEnemy, enterVehicle, exitVehicle, explodeBarrel, updateObjectives,
  get mode() { return gameState; },
  get day() { return dayTime; },
  get adventurer() { return adventurer; },
  get camera() { return camera; },
  get terrain() { return terrain; },
  get audio() { return audio; },
  get rainStreaks() { return rainStreaks; },
  get cloudMaterial() { return cloudMaterial; },
  get particles() { return particles; },
  groundHeight
};
setTimeout(init, 70);
})();
