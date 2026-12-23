import * as THREE from 'three';

// Deterministic PRNG for reproducible organic geometry
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Clean, true-to-life floral palettes (zero muddy browns!)
export const COLOR_PALETTES = {
  blush: { name: 'Пудровый', main: '#f9c7d6', inner: '#e483a2', outer: '#fff0f5', accent: '#b31f52' },
  cream: { name: 'Кремовый', main: '#faeede', inner: '#e5bfa5', outer: '#fffbf6', accent: '#b7cca0' },
  white: { name: 'Белый', main: '#f6f6f2', inner: '#d4dec8', outer: '#ffffff', accent: '#8cb374' },
  peach: { name: 'Персик', main: '#fcc6ab', inner: '#e88b68', outer: '#ffeadc', accent: '#d96b48' },
  berry: { name: 'Винный', main: '#d44269', inner: '#7a1533', outer: '#f58ca8', accent: '#540a20' },
  lavender: { name: 'Лаванда', main: '#ccb7f2', inner: '#8d6ec9', outer: '#efe8ff', accent: '#694ba6' },
  butter: { name: 'Солнечный', main: '#fbe088', inner: '#e0a938', outer: '#fff6cf', accent: '#c9881c' },
};

export const WRAP_STYLES = {
  none: { name: 'Без обёртки', outer: null, inner: null, mid: null, opacity: 0 },
  vellum: { name: 'Белая калька', outer: '#cfd0d8', inner: '#e4e4ec', mid: null, opacity: 0.42, ribbon: '#f0cad6' },
  celine: { name: 'Шампань + какао', outer: '#ebd2bc', inner: '#faf3ea', mid: '#a3808c', opacity: 0.97, ribbon: '#faf5ed' },
  craft: { name: 'Тёплый крафт', outer: '#cfa780', inner: '#f2e6d8', mid: null, opacity: 0.96, ribbon: '#7c5538' },
  blush: { name: 'Пудровая', outer: '#e8beca', inner: '#fdf0f4', mid: '#ba8494', opacity: 0.94, ribbon: '#fcf4f6' },
  graphite: { name: 'Графит', outer: '#322d32', inner: '#4f474f', mid: null, opacity: 0.96, ribbon: '#e2d2be' },
};

export const RIBBON_COLORS = [
  { id: 'cream', name: 'Молочная', hex: '#f8f3eb' },
  { id: 'blush', name: 'Пыльно-розовая', hex: '#ecc0ce' },
  { id: 'burgundy', name: 'Бордо', hex: '#942442' },
  { id: 'sage', name: 'Шалфей', hex: '#9eb896' },
  { id: 'noir', name: 'Чёрная', hex: '#282428' },
];

export const VASE_MATERIALS = {
  milk_ceramic: { name: 'Молочная керамика', color: '#ede6dc', roughness: 0.48, metalness: 0.03, transmission: 0, opacity: 1 },
  clear_glass: { name: 'Прозрачное стекло', color: '#d8e8f0', roughness: 0.08, metalness: 0.04, transmission: 0.72, opacity: 0.34, transparent: true },
  smoked_glass: { name: 'Дымчатое стекло', color: '#75707a', roughness: 0.14, metalness: 0.08, transmission: 0.50, opacity: 0.52, transparent: true },
  terracotta: { name: 'Терракота', color: '#c47a5b', roughness: 0.74, metalness: 0.02, transmission: 0, opacity: 1 },
  blush_ceramic: { name: 'Розовая керамика', color: '#e4bcc6', roughness: 0.44, metalness: 0.04, transmission: 0, opacity: 1 },
  matte_noir: { name: 'Матовый графит', color: '#2e2a2f', roughness: 0.62, metalness: 0.10, transmission: 0, opacity: 1 },
};

// ================= SHARED SMOOTH VELVET BOTANICAL MATERIALS =================
const SHARED_PETAL_MAT = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.56,
  metalness: 0.01,
  emissive: new THREE.Color('#2b141e'),
  emissiveIntensity: 0.28,
  side: THREE.DoubleSide,
});
SHARED_PETAL_MAT.userData.shared = true;

const SHARED_STEM_MAT = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.66,
  metalness: 0.01,
  emissive: new THREE.Color('#0d1c0d'),
  emissiveIntensity: 0.18,
  side: THREE.DoubleSide,
});
SHARED_STEM_MAT.userData.shared = true;

// ================= FAST GEOMETRY ACCUMULATOR =================
const _tmpMat = new THREE.Matrix4();
const _tmpQuat = new THREE.Quaternion();
const _tmpPos = new THREE.Vector3();
const _tmpScale = new THREE.Vector3();
const _tmpV = new THREE.Vector3();
const _tmpN = new THREE.Vector3();
const _tmpNormMat = new THREE.Matrix3();
const _tmpColor = new THREE.Color();

export class GeometryAccumulator {
  constructor() {
    this.positions = [];
    this.normals = [];
    this.colors = [];
  }

  add(geo, { pos = [0, 0, 0], rot = [0, 0, 0], rotOrder = 'YXZ', scale = 1, color = '#ffffff', matrix = null } = {}) {
    const nonIdx = geo.index ? geo.toNonIndexed() : geo;
    const pAttr = nonIdx.attributes.position;
    const nAttr = nonIdx.attributes.normal;
    const cAttr = nonIdx.attributes.color;

    if (matrix) {
      _tmpMat.copy(matrix);
    } else {
      _tmpPos.set(pos[0], pos[1], pos[2]);
      const euler = new THREE.Euler(rot[0], rot[1], rot[2], rotOrder);
      _tmpQuat.setFromEuler(euler);
      if (Array.isArray(scale)) _tmpScale.set(scale[0], scale[1], scale[2]);
      else _tmpScale.set(scale, scale, scale);
      _tmpMat.compose(_tmpPos, _tmpQuat, _tmpScale);
    }
    _tmpNormMat.getNormalMatrix(_tmpMat);
    _tmpColor.set(color);

    const cr = _tmpColor.r;
    const cg = _tmpColor.g;
    const cb = _tmpColor.b;

    for (let i = 0; i < pAttr.count; i++) {
      _tmpV.fromBufferAttribute(pAttr, i).applyMatrix4(_tmpMat);
      this.positions.push(_tmpV.x, _tmpV.y, _tmpV.z);

      if (nAttr) {
        _tmpN.fromBufferAttribute(nAttr, i).applyMatrix3(_tmpNormMat).normalize();
        this.normals.push(_tmpN.x, _tmpN.y, _tmpN.z);
      } else {
        this.normals.push(0, 1, 0);
      }

      if (cAttr) {
        this.colors.push(cr * cAttr.getX(i), cg * cAttr.getY(i), cb * cAttr.getZ(i));
      } else {
        this.colors.push(cr, cg, cb);
      }
    }

    if (geo.index) nonIdx.dispose();
  }

  build() {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    return geo;
  }
}

// ================= TRUE ROUNDED SPOON PETAL GEOMETRY (ZERO SHARP SPEAR TIPS!) =================
function createRoundedPetalGeometry({
  width = 0.50,
  length = 0.62,
  cup = 0.16,
  curl = 0.08,
  ruffle = 0.025,
  roundCap = 0.66, // v where circular semicircular dome begins
  baseShade = 0.62,
  tipShade = 1.04,
  segW = 7,
  segL = 8,
} = {}) {
  const geo = new THREE.PlaneGeometry(width, length, segW, segL);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);

  for (let i = 0; i < pos.count; i++) {
    const rawX = pos.getX(i);
    const rawY = pos.getY(i);
    const v = Math.max(0, Math.min(1, (rawY + length / 2) / length)); // 0 base -> 1 tip
    const u = Math.max(-1, Math.min(1, rawX / (width / 2))); // -1 .. 1

    // Smooth semicircular top cap + gently tapered base (true rose/peony/tulip petal!)
    let wProfile;
    if (v < roundCap) {
      wProfile = 0.28 + 0.72 * Math.sin((v / roundCap) * (Math.PI * 0.5));
    } else {
      const vt = (v - roundCap) / (1 - roundCap);
      // Smooth full circular arc at top
      wProfile = Math.sqrt(Math.max(0.0, 1.0 - vt * vt * 0.96));
    }

    const x = u * (width * 0.5) * wProfile;
    const yOut = v * length;

    // Silky concave spoon cupping + subtle outward tip curl + gentle organic wave
    const cupZ = (1 - u * u) * cup * Math.sin(v * Math.PI * 0.88);
    const tipCurl = Math.pow(v, 2.6) * curl;
    const wave = Math.sin(u * Math.PI * 2.0) * ruffle * Math.pow(v, 1.6);
    const z = cupZ - tipCurl + wave;

    pos.setXYZ(i, x, yOut, z);

    // Soft velvety radial shading (never dark/muddy!)
    const shade = baseShade + (tipShade - baseShade) * Math.pow(v, 0.72);
    colors[i * 3] = shade;
    colors[i * 3 + 1] = shade;
    colors[i * 3 + 2] = shade;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  geo.userData.shared = true;
  return geo;
}

// ================= PAUL NYLANDER CONTINUOUS PARAMETRIC 3D ROSE & RANUNCULUS SURFACE =================
// Produces museum-grade, silky continuous spiraling petals with ZERO sharp corners!
function createParametricSpiralFlowerGeometry({
  uSegs = 10,
  vSegs = 135,
  thetaStart = -2 * Math.PI,
  thetaEnd = 15 * Math.PI,
  petalFreq = 3.6,     // 3.6 = classic Bombastic garden rose, 4.8 = tight ranunculus spiral
  openRate = 8.0,      // higher = tighter cupped dome (ranunculus/bombastic)
  cupFactor = 1.95653,
  cupOffset = 1.27689,
  ruffleAmp = 0.0,
  heightScale = 0.82,
  radiusScale = 0.44,
} = {}) {
  const cols = uSegs + 1;
  const rows = vSegs + 1;
  const vertCount = cols * rows;

  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const indices = [];

  for (let iv = 0; iv <= vSegs; iv++) {
    const vNorm = iv / vSegs;
    const theta = thetaStart + vNorm * (thetaEnd - thetaStart);
    const phi = (Math.PI * 0.5) * Math.exp(-theta / (openRate * Math.PI));

    const rawMod = (petalFreq * theta) % (2 * Math.PI);
    const posMod = rawMod < 0 ? rawMod + 2 * Math.PI : rawMod;
    const tMod = 1 - posMod / Math.PI;
    const X = 1 - 0.5 * Math.pow(1.25 * tMod * tMod - 0.25, 2);

    const sinT = Math.sin(theta);
    const cosT = Math.cos(theta);
    const sinP = Math.sin(phi);
    const cosP = Math.cos(phi);

    for (let iu = 0; iu <= uSegs; iu++) {
      const u = iu / uSegs; // 0 = base inside bloom, 1 = outer lip of petal
      const yCurve = cupFactor * u * u * Math.pow(cupOffset * u - 1, 2) * sinP;
      const r = X * (u * sinP + yCurve * cosP);
      const wave = ruffleAmp > 0 ? Math.sin(theta * 9.0) * ruffleAmp * u * u : 0;

      const px = r * sinT * radiusScale;
      const pz = r * cosT * radiusScale;
      const py = (X * (u * cosP - yCurve * sinP) + wave) * radiusScale * heightScale;

      const idx = iv * cols + iu;
      positions[idx * 3] = px;
      positions[idx * 3 + 1] = py;
      positions[idx * 3 + 2] = pz;

      // Store u (petal base->tip) and vNorm (inner->outer spiral) in UV for velvety gradient coloring!
      uvs[idx * 2] = u;
      uvs[idx * 2 + 1] = vNorm;
    }
  }

  for (let iv = 0; iv < vSegs; iv++) {
    for (let iu = 0; iu < uSegs; iu++) {
      const a = iv * cols + iu;
      const b = a + 1;
      const c = (iv + 1) * cols + iu;
      const d = c + 1;
      // Outward/upward facing winding so top petals catch key studio light silkily!
      indices.push(a, b, c);
      indices.push(b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.userData.shared = true;
  return geo;
}

// Bake smooth inner->mid->outer velvety pastel colors onto a cached parametric spiral geometry
function tintSpiralGeometry(baseGeo, { inner, main, outer, tipBoost = 1.06, centerShadow = 0.72 }) {
  const geo = baseGeo.clone();
  geo.userData.shared = false;
  const uv = geo.attributes.uv;
  const count = uv.count;
  const colors = new Float32Array(count * 3);

  const cIn = new THREE.Color(inner);
  const cMid = new THREE.Color(main);
  const cOut = new THREE.Color(outer);
  const tmp = new THREE.Color();

  for (let i = 0; i < count; i++) {
    const u = uv.getX(i);     // 0 inner base -> 1 petal rim
    const vNorm = uv.getY(i); // 0 tight spiral center -> 1 outer petals

    // Color transitions from richer pink spiral center -> main pastel blush -> creamy outer petals
    if (vNorm < 0.45) {
      tmp.copy(cIn).lerp(cMid, vNorm / 0.45);
    } else {
      tmp.copy(cMid).lerp(cOut, (vNorm - 0.45) / 0.55);
    }

    // Subtle crevice shading near petal base (u=0) and luminous pastel glow at petal edge (u=1)!
    const rimShade = centerShadow + (tipBoost - centerShadow) * Math.pow(u, 0.75);
    colors[i * 3] = Math.min(1, tmp.r * rimShade);
    colors[i * 3 + 1] = Math.min(1, tmp.g * rimShade);
    colors[i * 3 + 2] = Math.min(1, tmp.b * rimShade);
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

// Smooth botanical leaf geometry
function createLeafGeometry({ width = 0.24, length = 0.62, arch = 0.14 } = {}) {
  const geo = new THREE.PlaneGeometry(width, length, 4, 6);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);

  for (let i = 0; i < pos.count; i++) {
    const rawX = pos.getX(i);
    const rawY = pos.getY(i);
    const v = Math.max(0, Math.min(1, (rawY + length / 2) / length));
    const u = Math.max(-1, Math.min(1, rawX / (width / 2)));

    const w = Math.sin(Math.pow(v, 0.62) * Math.PI);
    const x = u * (width * 0.5) * w;
    const yOut = v * length;
    const z = Math.sin(v * Math.PI) * arch - Math.abs(u) * 0.03;
    pos.setXYZ(i, x, yOut, z);

    const shade = 0.68 + 0.36 * v;
    colors[i * 3] = shade;
    colors[i * 3 + 1] = shade;
    colors[i * 3 + 2] = shade;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  geo.userData.shared = true;
  return geo;
}

// ================= GEOMETRY CACHE =================
const GEO_CACHE = {};
function getBaseParametric(key, opts) {
  if (!GEO_CACHE[key]) GEO_CACHE[key] = createParametricSpiralFlowerGeometry(opts);
  return GEO_CACHE[key];
}
function getRoundedPetal(key, opts) {
  if (!GEO_CACHE[key]) GEO_CACHE[key] = createRoundedPetalGeometry(opts);
  return GEO_CACHE[key];
}
function getCachedLeaf(key, opts) {
  if (!GEO_CACHE[key]) GEO_CACHE[key] = createLeafGeometry(opts);
  return GEO_CACHE[key];
}
function getSphere(key, r, ws = 10, hs = 8) {
  if (!GEO_CACHE[key]) {
    const g = new THREE.SphereGeometry(r, ws, hs);
    g.userData.shared = true;
    GEO_CACHE[key] = g;
  }
  return GEO_CACHE[key];
}
function getCylinder(key, rt, rb, h, segs = 6) {
  if (!GEO_CACHE[key]) {
    const g = new THREE.CylinderGeometry(rt, rb, h, segs);
    g.userData.shared = true;
    GEO_CACHE[key] = g;
  }
  return GEO_CACHE[key];
}

// Small green calyx tucked cleanly UNDERNEATH the flower (never poking through petals!)
function buildCalyxMesh(radius = 0.11, yOffset = -0.10, color = '#4f8246') {
  const acc = new GeometryAccumulator();
  acc.add(getSphere('calyx_cup', radius, 8, 6), { pos: [0, yOffset, 0], scale: [1, 0.72, 1], color });
  return new THREE.Mesh(acc.build(), SHARED_STEM_MAT);
}

// Soft velvety bud cushion tucked inside the spiral center (eliminates any dark inner hole!)
function buildHeartBudMesh(radius = 0.095, yOffset = 0.055, color = '#f29eb8') {
  const acc = new GeometryAccumulator();
  acc.add(getSphere('heart_bud', radius, 10, 8), { pos: [0, yOffset, 0], scale: [1, 0.72, 1], color });
  return new THREE.Mesh(acc.build(), SHARED_PETAL_MAT);
}

// ================= 1. RANUNCULUS (Silky tight multi-ring spiral rosette — Hero of №1!) =================
export function buildRanunculus({ main = '#f9c2d3', inner = '#ea88a8', outer = '#ffedf3', scale = 1 } = {}) {
  const base = getBaseParametric('ranunculus_spiral_v2', {
    uSegs: 9,
    vSegs: 155,
    thetaStart: 0.0,
    thetaEnd: 20 * Math.PI,
    petalFreq: 4.45,
    openRate: 11.5,
    cupFactor: 1.72,
    cupOffset: 1.24,
    ruffleAmp: 0.015,
    heightScale: 0.74,
    radiusScale: 0.44,
  });

  const geo = tintSpiralGeometry(base, { inner, main, outer, tipBoost: 1.06, centerShadow: 0.84 });
  const group = new THREE.Group();
  const blossom = new THREE.Mesh(geo, SHARED_PETAL_MAT);
  blossom.position.y = -0.02;
  group.add(blossom);
  group.add(buildHeartBudMesh(0.115, 0.14, inner));
  group.add(buildCalyxMesh(0.11, -0.08, '#4e8045'));
  group.scale.setScalar(scale);
  return group;
}

// ================= 2. PEONY ROSE / BOMBASTIC (Silky Paul Nylander garden rose — Hero of №2!) =================
export function buildPeonyRose({ main = '#f9c7d6', inner = '#ea8ea9', outer = '#fff0f5', scale = 1 } = {}) {
  const base = getBaseParametric('peony_rose_spiral_v2', {
    uSegs: 8,
    vSegs: 115,
    thetaStart: 0.0,
    thetaEnd: 14.5 * Math.PI,
    petalFreq: 3.55,
    openRate: 8.8,
    cupFactor: 1.95,
    cupOffset: 1.27,
    ruffleAmp: 0.018,
    heightScale: 0.86,
    radiusScale: 0.37,
  });

  const geo = tintSpiralGeometry(base, { inner, main, outer, tipBoost: 1.06, centerShadow: 0.84 });
  const group = new THREE.Group();
  const blossom = new THREE.Mesh(geo, SHARED_PETAL_MAT);
  group.add(blossom);
  group.add(buildHeartBudMesh(0.095, 0.13, inner));
  group.add(buildCalyxMesh(0.09, -0.07, '#588a4e'));
  group.scale.setScalar(scale);
  return group;
}

// ================= 3. PEONY (Plump rounded ruffled cloud with raspberry outer edge — Hero of №1!) =================
export function buildPeony({ main = '#fad0df', inner = '#eb95b4', outer = '#ffeaf2', accent = '#c4245a', scale = 1, rand = Math.random } = {}) {
  const group = new THREE.Group();

  // Inner ruffled blush cloud (continuous silky spiral core!)
  const coreBase = getBaseParametric('peony_core_spiral_v2', {
    uSegs: 8,
    vSegs: 120,
    thetaStart: 0.0,
    thetaEnd: 16 * Math.PI,
    petalFreq: 2.85,
    openRate: 10.5,
    cupFactor: 2.05,
    cupOffset: 1.30,
    ruffleAmp: 0.048,
    heightScale: 0.94,
    radiusScale: 0.38,
  });
  const coreGeo = tintSpiralGeometry(coreBase, { inner, main, outer, tipBoost: 1.06, centerShadow: 0.85 });
  const coreMesh = new THREE.Mesh(coreGeo, SHARED_PETAL_MAT);
  coreMesh.position.y = 0.02;
  group.add(coreMesh);
  group.add(buildHeartBudMesh(0.11, 0.17, inner));

  // Broad rounded cupped pale-pink outer bowl petals + subtle raspberry outer base guard petals
  const acc = new GeometryAccumulator();
  const bowlPetal = getRoundedPetal('peony_bowl_v2', {
    width: 0.44,
    length: 0.46,
    cup: 0.18,
    curl: -0.02,
    ruffle: 0.028,
    roundCap: 0.62,
    baseShade: 0.82,
    tipShade: 1.05,
    segW: 6,
    segL: 7,
  });

  const nOuter = 10;
  for (let i = 0; i < nOuter; i++) {
    const ang = (i / nOuter) * Math.PI * 2 + (rand() - 0.5) * 0.14;
    const isRaspberry = i === 1 || i === 5;
    const r = 0.15;
    acc.add(bowlPetal, {
      pos: [Math.cos(ang) * r, isRaspberry ? -0.06 : -0.02, Math.sin(ang) * r],
      rot: [isRaspberry ? 0.86 : 0.64 + rand() * 0.14, -ang + Math.PI / 2, 0],
      scale: isRaspberry ? 0.84 : 0.98,
      color: isRaspberry ? accent : main,
    });
  }

  group.add(new THREE.Mesh(acc.build(), SHARED_PETAL_MAT));
  group.add(buildCalyxMesh(0.12, -0.08, '#4a7a42'));
  group.scale.setScalar(scale);
  return group;
}

// ================= 4. MATTHIOLA (Delicate white rounded 4-petal spire + soft sage buds on top) =================
export function buildMatthiola({ main = '#ffffff', budColor = '#93bd76', scale = 1, rand = Math.random } = {}) {
  const acc = new GeometryAccumulator();
  const fPetal = getRoundedPetal('mat_petal', {
    width: 0.11,
    length: 0.14,
    cup: 0.02,
    curl: 0.03,
    ruffle: 0.008,
    roundCap: 0.58,
    baseShade: 0.78,
    tipShade: 1.06,
    segW: 4,
    segL: 4,
  });

  // Slender green stalk
  acc.add(getCylinder('mat_stalk_v3', 0.016, 0.026, 1.15, 6), { pos: [0, 0.56, 0], color: '#5c8c4c' });

  // Delicate spiral of crisp white 4-petal star florets along lower 72%
  for (let i = 0; i < 16; i++) {
    const t = i / 15;
    const y = 0.10 + t * 0.72;
    const ang = i * 2.35 + (rand() - 0.5) * 0.2;
    const r = 0.055 + (1 - t) * 0.075;
    const sc = 0.78 + (1 - t) * 0.36;
    const fx = Math.cos(ang) * r;
    const fz = Math.sin(ang) * r;

    for (let k = 0; k < 4; k++) {
      const pAng = (k / 4) * Math.PI * 2 + ang;
      acc.add(fPetal, {
        pos: [fx, y, fz],
        rot: [1.10, pAng, 0],
        scale: sc,
        color: main,
      });
    }
  }

  // Small delicate oval sage-green buds clustered neatly at apex
  const budGeo = getSphere('mat_bud_v3', 0.036, 7, 6);
  for (let i = 0; i < 9; i++) {
    const t = i / 8;
    const ang = i * 2.4;
    const r = 0.012 + (1 - t) * 0.055;
    acc.add(budGeo, {
      pos: [Math.cos(ang) * r, 0.84 + t * 0.28, Math.sin(ang) * r],
      scale: [0.85, 1.22, 0.85],
      color: budColor,
    });
  }

  const mesh = new THREE.Mesh(acc.build(), SHARED_PETAL_MAT);
  mesh.scale.setScalar(scale);
  return mesh;
}

// ================= 5. TULIP (Smooth rounded silky chalice) =================
export function buildTulip({ main = '#f8aec4', inner = '#de6d90', scale = 1, rand = Math.random } = {}) {
  const acc = new GeometryAccumulator();
  const pGeo = getRoundedPetal('tul_v3', {
    width: 0.34,
    length: 0.68,
    cup: 0.18,
    curl: -0.09,
    ruffle: 0.005,
    roundCap: 0.68,
    baseShade: 0.65,
    tipShade: 1.05,
    segW: 6,
    segL: 7,
  });

  for (let i = 0; i < 6; i++) {
    const isInner = i < 3;
    const ang = ((i % 3) / 3) * Math.PI * 2 + (isInner ? 0 : Math.PI / 3) + (rand() - 0.5) * 0.05;
    const r = isInner ? 0.08 : 0.11;
    acc.add(pGeo, {
      pos: [Math.cos(ang) * r, 0, Math.sin(ang) * r],
      rot: [isInner ? 0.16 : 0.28, -ang + Math.PI / 2, 0],
      scale: isInner ? 0.94 : 1.0,
      color: isInner ? inner : main,
    });
  }

  const mesh = new THREE.Mesh(acc.build(), SHARED_PETAL_MAT);
  mesh.scale.setScalar(scale);
  return mesh;
}

// ================= 6. DAISY / CHAMOMILE (Bright golden sun disc + 14 rounded white petals) =================
export function buildDaisy({ main = '#ffffff', center = '#f8c33c', scale = 1, rand = Math.random } = {}) {
  const acc = new GeometryAccumulator();
  acc.add(getSphere('dai_disc_v3', 0.14, 10, 7), { pos: [0, 0.06, 0], scale: [1, 0.55, 1], color: center });

  const pGeo = getRoundedPetal('dai_v3', {
    width: 0.11,
    length: 0.42,
    cup: 0.015,
    curl: 0.06,
    ruffle: 0,
    roundCap: 0.72,
    baseShade: 0.82,
    tipShade: 1.05,
    segW: 4,
    segL: 5,
  });

  const n = 14;
  for (let i = 0; i < n; i++) {
    const ang = (i / n) * Math.PI * 2 + (rand() - 0.5) * 0.03;
    acc.add(pGeo, {
      pos: [Math.cos(ang) * 0.11, 0.05, Math.sin(ang) * 0.11],
      rot: [1.36 + (i % 2) * 0.06, -ang + Math.PI / 2, 0],
      color: main,
    });
  }

  const mesh = new THREE.Mesh(acc.build(), SHARED_PETAL_MAT);
  mesh.scale.setScalar(scale);
  return mesh;
}

// ================= 7. HYDRANGEA (Plump cloud of rounded 4-petal star florets) =================
export function buildHydrangea({ main = '#ccb7f2', outer = '#efe8ff', scale = 1, rand = Math.random } = {}) {
  const acc = new GeometryAccumulator();
  const fGeo = getRoundedPetal('hyd_v3', {
    width: 0.15,
    length: 0.17,
    cup: 0.025,
    curl: 0.02,
    ruffle: 0.006,
    roundCap: 0.58,
    baseShade: 0.65,
    tipShade: 1.06,
    segW: 4,
    segL: 4,
  });

  acc.add(getSphere('hyd_core_v3', 0.22, 8, 6), { pos: [0, 0.14, 0], color: '#7a63ad' });

  const count = 24;
  const dummy = new THREE.Object3D();
  for (let i = 0; i < count; i++) {
    const phi = Math.acos(1 - ((i + 0.5) / count) * 1.12);
    const theta = Math.PI * (1 + Math.sqrt(5)) * i;
    const rad = 0.34 + (rand() - 0.5) * 0.04;
    const x = Math.sin(phi) * Math.cos(theta) * rad;
    const y = Math.cos(phi) * rad * 0.85 + 0.14;
    const z = Math.sin(phi) * Math.sin(theta) * rad;

    dummy.position.set(x, y, z);
    dummy.lookAt(x * 2, y * 2, z * 2);
    dummy.updateMatrix();

    const col = i % 2 === 0 ? main : outer;
    for (let k = 0; k < 4; k++) {
      const pMat = new THREE.Matrix4().makeRotationY((k / 4) * Math.PI * 2);
      const tiltMat = new THREE.Matrix4().makeRotationX(1.22);
      const finalM = new THREE.Matrix4().copy(dummy.matrix).multiply(pMat).multiply(tiltMat);
      acc.add(fGeo, { matrix: finalM, color: col });
    }
  }

  const mesh = new THREE.Mesh(acc.build(), SHARED_PETAL_MAT);
  mesh.scale.setScalar(scale);
  return mesh;
}

// ================= 8. EUCALYPTUS SPRIG (Graceful round silver-green coin leaves) =================
export function buildEucalyptus({ scale = 1, rand = Math.random } = {}) {
  const acc = new GeometryAccumulator();
  acc.add(getCylinder('euc_stem_v3', 0.014, 0.022, 1.25, 5), { pos: [0, 0.62, 0], color: '#517d5a' });

  const leafGeo = getRoundedPetal('euc_coin', {
    width: 0.20,
    length: 0.22,
    cup: 0.02,
    curl: 0.01,
    ruffle: 0,
    roundCap: 0.50,
    baseShade: 0.76,
    tipShade: 1.04,
    segW: 4,
    segL: 4,
  });

  for (let i = 0; i < 6; i++) {
    const y = 0.18 + i * 0.18;
    const sc = 1.02 - i * 0.08;
    const twist = (i % 2) * (Math.PI / 2) + (rand() - 0.5) * 0.15;
    for (const side of [-1, 1]) {
      acc.add(leafGeo, {
        pos: [Math.cos(twist) * 0.03 * side, y, Math.sin(twist) * 0.03 * side],
        rot: [0.92, twist + (side > 0 ? 0 : Math.PI), 0],
        scale: sc,
        color: '#76ab84',
      });
    }
  }

  const mesh = new THREE.Mesh(acc.build(), SHARED_STEM_MAT);
  mesh.scale.setScalar(scale);
  return mesh;
}

// ================= MERGED STEMS + BOTANICAL LEAVES =================
export function buildStemsAndLeaves(stemSpecs, { addLeaves = true, rand = Math.random } = {}) {
  const acc = new GeometryAccumulator();
  const leafGeo = getCachedLeaf('stem_leaf_v3', { width: 0.22, length: 0.58, arch: 0.12 });

  for (const sp of stemSpecs) {
    const { start, end, color = '#4d8245', leafCount = 1 } = sp;
    const mid = new THREE.Vector3().addVectors(start, end).multiplyScalar(0.5);
    mid.x *= 0.82;
    mid.z *= 0.82;
    const curve = new THREE.QuadraticBezierCurve3(start, mid, end);
    const tubeGeo = new THREE.TubeGeometry(curve, 8, 0.028, 6, false);
    acc.add(tubeGeo, { color });
    tubeGeo.dispose();

    if (addLeaves && leafCount > 0) {
      for (let k = 0; k < leafCount; k++) {
        const t = 0.48 + k * 0.18 + (rand() - 0.5) * 0.06;
        const pt = curve.getPoint(Math.min(0.80, Math.max(0.32, t)));
        const outAng = Math.atan2(end.z, end.x) + (k % 2 === 0 ? 0.55 : -0.55);
        acc.add(leafGeo, {
          pos: [pt.x, pt.y, pt.z],
          rot: [1.02 + rand() * 0.22, -outAng + Math.PI / 2, 0],
          scale: 0.72 + rand() * 0.28,
          color: '#5a9452',
        });
      }
    }
  }

  return new THREE.Mesh(acc.build(), SHARED_STEM_MAT);
}

// ================= CLEAN ARCHITECTURAL FLORIST WRAPPING =================
export function buildWrapping({
  styleId = 'vellum',
  ribbonHex = '#f5efe6',
  radius = 1.42,
  waistY = -1.10,
  collarTopY = 0.25,
  openFront = true,
  longTails = false,
} = {}) {
  const style = WRAP_STYLES[styleId];
  if (!style || styleId === 'none') return null;

  const g = new THREE.Group();
  const isTranslucent = style.opacity < 0.85;
  const coneH = Math.max(0.90, collarTopY - waistY);

  function createCollar(topR, botR, h, yBottom, folds, colorHex, opacity, backLift) {
    const segRad = 48;
    const segH = 10;
    const geo = new THREE.CylinderGeometry(topR, botR, h, segRad, segH, true);
    const pos = geo.attributes.position;

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const t = Math.max(0, Math.min(1, (y + h / 2) / h));
      const ang = Math.atan2(z, x);

      // Front is +Z (sin(ang) > 0) -> dips cleanly below blooms; Back (-Z) rises softly as paper fan!
      const frontFactor = openFront ? Math.sin(ang) : 0;
      const heightShift = (-frontFactor * backLift) * Math.pow(t, 1.3);

      const pleat = Math.sin(ang * folds) * (0.02 + 0.08 * Math.pow(t, 1.8));
      const r = Math.hypot(x, z);
      const flare = 1 + 0.16 * Math.pow(t, 2.0);
      const newR = r * flare + pleat;
      const scaleR = r > 0.0001 ? newR / r : 1;

      pos.setXYZ(i, x * scaleR, yBottom + t * h + heightShift, z * scaleR);
    }

    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({
      color: colorHex,
      roughness: isTranslucent ? 0.38 : 0.72,
      metalness: 0.02,
      transparent: opacity < 1,
      opacity,
      side: THREE.DoubleSide,
      depthWrite: opacity > 0.85,
    });
    return new THREE.Mesh(geo, mat);
  }

  g.add(createCollar(radius * 1.08, 0.22, coneH, waistY, 6, style.outer, style.opacity, openFront ? 0.56 : 0.10));

  if (style.mid) {
    g.add(createCollar(radius * 1.13, 0.23, coneH * 0.94, waistY + 0.02, 7, style.mid, 0.95, openFront ? 0.42 : 0.06));
  }

  if (style.inner) {
    g.add(createCollar(radius * 0.98, 0.19, coneH * 0.88, waistY + 0.06, 9, style.inner, Math.min(0.92, style.opacity + 0.12), openFront ? 0.30 : 0.04));
  }

  // Lower flared skirt below the ribbon tie
  const skirtH = 0.76;
  g.add(createCollar(0.22, 0.52, skirtH, waistY - skirtH, 5, style.outer, style.opacity, 0));

  // Satin ribbon band + bow + flowing tails
  const ribMat = new THREE.MeshStandardMaterial({
    color: ribbonHex || style.ribbon || '#f8f3eb',
    roughness: 0.34,
    metalness: 0.06,
    side: THREE.DoubleSide,
  });

  const band = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.046, 8, 24), ribMat);
  band.rotation.x = Math.PI / 2;
  band.position.y = waistY;
  g.add(band);

  for (const side of [-1, 1]) {
    const loop = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.036, 7, 18), ribMat);
    loop.position.set(side * 0.16, waistY + 0.02, 0.25);
    loop.rotation.set(0.25, side * 0.45, side * 0.35);
    loop.scale.set(1.25, 0.72, 0.6);
    g.add(loop);
  }

  const tailLen = longTails ? 1.85 : 1.0;
  for (const side of [-1, 1]) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.05, waistY, 0.26),
      new THREE.Vector3(side * 0.24, waistY - tailLen * 0.35, 0.32),
      new THREE.Vector3(side * 0.15, waistY - tailLen * 0.72, 0.27),
      new THREE.Vector3(side * 0.32, waistY - tailLen, 0.34),
    ]);
    const tube = new THREE.TubeGeometry(curve, 14, 0.032, 6, false);
    const tail = new THREE.Mesh(tube, ribMat);
    tail.scale.set(1.4, 1, 0.32);
    g.add(tail);
  }

  return g;
}

// ================= PROCEDURAL 3D VASE BUILDER (LATHE + MORPH) =================
export const VASE_PRESETS = {
  none: { name: 'Без вазы' },
  ceramic_round: { name: 'Кувшин', neck: 0.42, belly: 0.92, height: 0.50, fluted: 0, wave: 0 },
  cylinder_glass: { name: 'Цилиндр', neck: 0.70, belly: 0.54, height: 0.76, fluted: 0, wave: 0 },
  fluted: { name: 'Рифлёная', neck: 0.56, belly: 0.78, height: 0.62, fluted: 14, wave: 0 },
  amphora: { name: 'Амфора', neck: 0.36, belly: 0.84, height: 0.72, fluted: 0, wave: 0 },
  wave: { name: 'Волна', neck: 0.60, belly: 0.72, height: 0.65, fluted: 0, wave: 1 },
};

export function buildVase({
  preset = 'ceramic_round',
  neck = 0.5,
  belly = 0.7,
  height = 0.6,
  materialId = 'milk_ceramic',
} = {}) {
  if (preset === 'none') return { group: null, topY: 0, neckRadius: 0.5, totalHeight: 0 };

  const spec = VASE_PRESETS[preset] || VASE_PRESETS.ceramic_round;
  const h = 1.55 + height * 1.45;
  const rBase = 0.48 + belly * 0.34;
  const rBelly = 0.58 + belly * 0.68;
  const rNeck = 0.28 + neck * 0.58;
  const rRim = rNeck * (preset === 'amphora' ? 1.18 : 1.05);

  const pts = [];
  const steps = 26;
  pts.push(new THREE.Vector2(0.001, 0));
  pts.push(new THREE.Vector2(rBase * 0.92, 0.02));

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const y = 0.04 + t * (h - 0.04);
    let r;
    if (preset === 'cylinder_glass') {
      r = THREE.MathUtils.lerp(rBase, rNeck, t) + Math.sin(t * Math.PI) * (belly - 0.5) * 0.35;
    } else if (preset === 'wave') {
      r = THREE.MathUtils.lerp(rBase, rRim, t) + Math.sin(t * Math.PI * 2.5) * (0.14 + belly * 0.16);
    } else {
      const bellyCurve = Math.sin(Math.pow(t, 0.72) * Math.PI);
      const neckPinch = Math.exp(-Math.pow((t - 0.82) / 0.16, 2));
      r = THREE.MathUtils.lerp(rBase, rRim, t) + bellyCurve * (rBelly - rBase) * 0.85 - neckPinch * (rBelly - rNeck) * 0.55;
    }
    pts.push(new THREE.Vector2(Math.max(0.18, r), y));
  }

  pts.push(new THREE.Vector2(Math.max(0.14, rRim - 0.06), h));
  pts.push(new THREE.Vector2(Math.max(0.12, rRim - 0.08), h - 0.16));

  const radialSegs = spec.fluted ? 52 : 36;
  const geo = new THREE.LatheGeometry(pts, radialSegs);

  if (spec.fluted) {
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const ang = Math.atan2(z, x);
      const t = Math.min(1, Math.max(0, y / h));
      const rib = 1 + Math.sin(ang * spec.fluted) * 0.045 * Math.sin(t * Math.PI);
      pos.setXYZ(i, x * rib, y, z * rib);
    }
    geo.computeVertexNormals();
  }

  const mDef = VASE_MATERIALS[materialId] || VASE_MATERIALS.milk_ceramic;
  const mat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(mDef.color),
    roughness: mDef.roughness,
    metalness: mDef.metalness,
    transmission: mDef.transmission || 0,
    thickness: mDef.transmission ? 0.35 : 0,
    ior: 1.46,
    transparent: !!mDef.transparent,
    opacity: mDef.opacity ?? 1,
    side: THREE.DoubleSide,
  });

  const group = new THREE.Group();
  group.add(new THREE.Mesh(geo, mat));

  if (mDef.transparent) {
    const waterGeo = new THREE.CircleGeometry(rBelly * 0.72, 24);
    const waterMat = new THREE.MeshStandardMaterial({
      color: '#cbe2ea',
      transparent: true,
      opacity: 0.26,
      roughness: 0.1,
      side: THREE.DoubleSide,
    });
    const water = new THREE.Mesh(waterGeo, waterMat);
    water.rotation.x = -Math.PI / 2;
    water.position.y = h * 0.45;
    group.add(water);
  }

  return { group, topY: h, neckRadius: rNeck, totalHeight: h };
}
