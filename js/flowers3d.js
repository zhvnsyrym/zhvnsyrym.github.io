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

// Curated botanical palettes (clean porcelain/editorial tones, zero muddy browns)
export const COLOR_PALETTES = {
  blush: { name: 'Пудровый', main: '#f9c8d8', inner: '#e688a8', outer: '#fff1f6', accent: '#b31f52' },
  cream: { name: 'Кремовый', main: '#f9ecdc', inner: '#e4be9e', outer: '#fffbf6', accent: '#b8cda0' },
  white: { name: 'Белый', main: '#f6f6f2', inner: '#d4dec8', outer: '#ffffff', accent: '#8cb374' },
  peach: { name: 'Персик', main: '#fdc7ac', inner: '#e88b68', outer: '#ffece0', accent: '#d96b48' },
  berry: { name: 'Винный', main: '#d44269', inner: '#7a1533', outer: '#f58ca8', accent: '#540a20' },
  lavender: { name: 'Лаванда', main: '#cdb9f2', inner: '#8f70cb', outer: '#f1ebff', accent: '#694ba6' },
  butter: { name: 'Солнечный', main: '#fbe08a', inner: '#e0a938', outer: '#fff7d4', accent: '#c9881c' },
};

export const WRAP_STYLES = {
  none: { name: 'Без обёртки', outer: null, inner: null, mid: null, opacity: 0 },
  vellum: { name: 'Белая калька', outer: '#d6d6de', inner: '#ececf2', mid: null, opacity: 0.44, ribbon: '#f0cad6' },
  celine: { name: 'Шампань + какао', outer: '#ebd2bc', inner: '#faf3ea', mid: '#9e7c88', opacity: 0.97, ribbon: '#faf5ed' },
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
  milk_ceramic: { name: 'Молочная керамика', color: '#ede6dc', roughness: 0.36, metalness: 0.02, clearcoat: 0.62, clearcoatRoughness: 0.22, opacity: 1 },
  clear_glass: { name: 'Прозрачное стекло', color: '#e4f2f8', roughness: 0.04, metalness: 0.04, clearcoat: 1.0, clearcoatRoughness: 0.04, opacity: 0.24, transparent: true, envMapIntensity: 2.0 },
  smoked_glass: { name: 'Дымчатое стекло', color: '#787380', roughness: 0.06, metalness: 0.08, clearcoat: 0.95, clearcoatRoughness: 0.06, opacity: 0.42, transparent: true, envMapIntensity: 1.7 },
  terracotta: { name: 'Терракота', color: '#c47a5b', roughness: 0.78, metalness: 0.01, clearcoat: 0.08, clearcoatRoughness: 0.6, opacity: 1 },
  blush_ceramic: { name: 'Розовая керамика', color: '#e6bec8', roughness: 0.34, metalness: 0.03, clearcoat: 0.68, clearcoatRoughness: 0.18, opacity: 1 },
  matte_noir: { name: 'Матовый графит', color: '#2b272c', roughness: 0.64, metalness: 0.08, clearcoat: 0.16, clearcoatRoughness: 0.46, opacity: 1 },
};

// ================= PROCEDURAL BOTANICAL PETAL VEIN & SILK TEXTURES =================
function createPetalMaps() {
  const size = 256;
  const albedoC = document.createElement('canvas');
  albedoC.width = size;
  albedoC.height = size;
  const ctx = albedoC.getContext('2d');

  // Soft white-to-ivory luminous petal base (multiplied by vertex color!)
  const grad = ctx.createLinearGradient(0, size, 0, 0);
  grad.addColorStop(0.0, '#e3dde0');
  grad.addColorStop(0.28, '#f6f3f5');
  grad.addColorStop(0.85, '#ffffff');
  grad.addColorStop(1.0, '#ffffff');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Delicate radiating botanical petal veins
  ctx.lineCap = 'round';
  for (let i = -9; i <= 9; i++) {
    const spread = i / 9;
    const alpha = 0.045 + (1 - Math.abs(spread)) * 0.05;
    ctx.strokeStyle = `rgba(170, 140, 154, ${alpha.toFixed(3)})`;
    ctx.lineWidth = i === 0 ? 1.8 : 1.0;
    ctx.beginPath();
    ctx.moveTo(size * 0.5 + spread * 14, size);
    ctx.quadraticCurveTo(
      size * 0.5 + spread * size * 0.32,
      size * 0.48,
      size * 0.5 + spread * size * 0.52,
      4
    );
    ctx.stroke();
  }

  // Fine silky micro-grain
  const img = ctx.getImageData(0, 0, size, size);
  const d = img.data;
  for (let p = 0; p < d.length; p += 4) {
    const n = (((p * 1103515245 + 12345) >>> 16) & 15) - 7;
    d[p] = Math.min(255, Math.max(0, d[p] + n * 0.45));
    d[p + 1] = Math.min(255, Math.max(0, d[p + 1] + n * 0.45));
    d[p + 2] = Math.min(255, Math.max(0, d[p + 2] + n * 0.45));
  }
  ctx.putImageData(img, 0, 0);

  const map = new THREE.CanvasTexture(albedoC);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.ClampToEdgeWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;

  // Matching subtle bump texture for velvet silk petal ridges
  const bump = new THREE.CanvasTexture(albedoC);
  bump.wrapS = THREE.ClampToEdgeWrapping;
  bump.wrapT = THREE.ClampToEdgeWrapping;

  return { map, bump };
}

const PETAL_MAPS = createPetalMaps();

// Shared GPU uniforms for real-time living breeze + elastic spring sway on flowers & stems (0ms CPU!)
export const FLOWER_SHADER_UNIFORMS = {
  uTime: { value: 0 },
  uSway: { value: new THREE.Vector2(0, 0) },
};

function attachBotanicalMotionShader(mat, { addTranslucency = false } = {}) {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = FLOWER_SHADER_UNIFORMS.uTime;
    shader.uniforms.uSway = FLOWER_SHADER_UNIFORMS.uSway;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;
        uniform vec2 uSway;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec4 wPosBot = modelMatrix * vec4(transformed, 1.0);
        // Strictly anchored inside the vase/wrap below y=2.15 so stems NEVER leave the vase wall!
        // Only the upper blooms & tips gently rustle organically ("колосятся") with per-flower phase!
        float flex = smoothstep(2.05, 4.15, wPosBot.y);
        float flexCurve = flex * flex;
        float p1 = wPosBot.x * 2.6 + wPosBot.z * 2.2;
        float p2 = wPosBot.x * 4.7 - wPosBot.z * 3.9 + wPosBot.y * 1.6;
        // Multi-harmonic natural rustling breeze (each flower bobs at its own gentle rhythm!)
        float rustleX = sin(uTime * 1.45 + p1) * 0.036 + sin(uTime * 2.85 + p2) * 0.016;
        float rustleZ = cos(uTime * 1.25 + p1 * 1.15) * 0.032 + cos(uTime * 2.45 + p2) * 0.014;
        float rustleY = sin(uTime * 1.9 + p2) * 0.012;
        // Soft traveling phase-shifted response to shelf motion / mouse brush (no stiff pendulum!)
        float phaseMod = 0.72 + 0.38 * sin(p1 * 1.3);
        transformed.x += (rustleX + uSway.x * phaseMod) * flexCurve;
        transformed.z += (rustleZ + uSway.y * phaseMod) * flexCurve;
        transformed.y += rustleY * flexCurve;`
      );

    if (addTranslucency) {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <dithering_fragment>',
        `vec3 viewDirF = normalize(vViewPosition);
        float rimF = pow(1.0 - abs(dot(normalize(normal), viewDirF)), 2.2);
        gl_FragColor.rgb += gl_FragColor.rgb * vec3(1.08, 0.92, 0.98) * rimF * 0.24;
        #include <dithering_fragment>`
      );
    }
  };
}

// Museum-grade velvety botanical materials with GPU living breeze, spring inertia & soft Fresnel glow!
export const SHARED_PETAL_MAT = new THREE.MeshPhysicalMaterial({
  vertexColors: true,
  map: PETAL_MAPS.map,
  bumpMap: PETAL_MAPS.bump,
  bumpScale: 0.012,
  roughness: 0.48,
  metalness: 0.0,
  sheen: 0.9,
  sheenRoughness: 0.40,
  sheenColor: new THREE.Color('#ffebf2'),
  emissive: new THREE.Color('#2a1520'),
  emissiveIntensity: 0.16,
  side: THREE.DoubleSide,
});
attachBotanicalMotionShader(SHARED_PETAL_MAT, { addTranslucency: true });
SHARED_PETAL_MAT.userData.shared = true;

export const SHARED_STEM_MAT = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.56,
  metalness: 0.02,
  emissive: new THREE.Color('#0c1b0d'),
  emissiveIntensity: 0.14,
  side: THREE.DoubleSide,
});
attachBotanicalMotionShader(SHARED_STEM_MAT, { addTranslucency: false });
SHARED_STEM_MAT.userData.shared = true;

// ================= FAST GEOMETRY ACCUMULATOR (WITH UV SUPPORT!) =================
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
    this.uvs = [];
    this.colors = [];
  }

  add(geo, { pos = [0, 0, 0], rot = [0, 0, 0], rotOrder = 'YXZ', scale = 1, color = '#ffffff', matrix = null } = {}) {
    const nonIdx = geo.index ? geo.toNonIndexed() : geo;
    const pAttr = nonIdx.attributes.position;
    const nAttr = nonIdx.attributes.normal;
    const uAttr = nonIdx.attributes.uv;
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

      if (uAttr) {
        this.uvs.push(uAttr.getX(i), uAttr.getY(i));
      } else {
        this.uvs.push(0.5, 0.5);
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
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    return geo;
  }
}

// ================= TRUE ROUNDED SPOON PETAL GEOMETRY =================
function createRoundedPetalGeometry({
  width = 0.50,
  length = 0.62,
  cup = 0.16,
  curl = 0.08,
  ruffle = 0.025,
  roundCap = 0.66,
  baseShade = 0.70,
  tipShade = 1.05,
  segW = 7,
  segL = 8,
} = {}) {
  const geo = new THREE.PlaneGeometry(width, length, segW, segL);
  const pos = geo.attributes.position;
  const uvAttr = geo.attributes.uv;
  const colors = new Float32Array(pos.count * 3);

  for (let i = 0; i < pos.count; i++) {
    const rawX = pos.getX(i);
    const rawY = pos.getY(i);
    const v = Math.max(0, Math.min(1, (rawY + length / 2) / length));
    const u = Math.max(-1, Math.min(1, rawX / (width / 2)));

    let wProfile;
    if (v < roundCap) {
      wProfile = 0.26 + 0.74 * Math.sin((v / roundCap) * (Math.PI * 0.5));
    } else {
      const vt = (v - roundCap) / (1 - roundCap);
      wProfile = Math.sqrt(Math.max(0.0, 1.0 - vt * vt * 0.96));
    }

    const x = u * (width * 0.5) * wProfile;
    const yOut = v * length;

    const cupZ = (1 - u * u) * cup * Math.sin(v * Math.PI * 0.88);
    const tipCurl = Math.pow(v, 2.5) * curl;
    const wave = Math.sin(u * Math.PI * 2.0) * ruffle * Math.pow(v, 1.5);
    const z = cupZ - tipCurl + wave;

    pos.setXYZ(i, x, yOut, z);
    uvAttr.setXY(i, u * 0.5 + 0.5, v);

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

// ================= PAUL NYLANDER CONTINUOUS PARAMETRIC SPIRAL FLOWER =================
function createParametricSpiralFlowerGeometry({
  uSegs = 9,
  vSegs = 135,
  thetaStart = 0.0,
  thetaEnd = 16 * Math.PI,
  petalFreq = 3.6,
  openRate = 9.0,
  cupFactor = 1.92,
  cupOffset = 1.27,
  ruffleAmp = 0.015,
  heightScale = 0.84,
  radiusScale = 0.42,
} = {}) {
  const cols = uSegs + 1;
  const rows = vSegs + 1;
  const vertCount = cols * rows;

  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const meta = new Float32Array(vertCount * 2); // [u, vNorm] for tinting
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
      const u = iu / uSegs;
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

      // Map U along each scalloped petal and V from base -> outer rim so petal veins radiate cleanly!
      uvs[idx * 2] = posMod / (2 * Math.PI);
      uvs[idx * 2 + 1] = u;

      meta[idx * 2] = u;
      meta[idx * 2 + 1] = vNorm;
    }
  }

  for (let iv = 0; iv < vSegs; iv++) {
    for (let iu = 0; iu < uSegs; iu++) {
      const a = iv * cols + iu;
      const b = a + 1;
      const c = (iv + 1) * cols + iu;
      const d = c + 1;
      indices.push(a, b, c);
      indices.push(b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  // Gently blend tight inner-coil normals upward so inner heart NEVER catches dark shadow pits!
  const norm = geo.attributes.normal;
  for (let i = 0; i < vertCount; i++) {
    const vNorm = meta[i * 2 + 1];
    if (vNorm < 0.32) {
      const blend = (1 - vNorm / 0.32) * 0.65;
      const nx = norm.getX(i) * (1 - blend);
      const ny = norm.getY(i) * (1 - blend) + blend;
      const nz = norm.getZ(i) * (1 - blend);
      const len = Math.hypot(nx, ny, nz) || 1;
      norm.setXYZ(i, nx / len, ny / len, nz / len);
    }
  }

  geo.userData.shared = true;
  geo.userData.meta = meta;
  return geo;
}

function tintSpiralGeometry(baseGeo, { inner, main, outer, tipBoost = 1.07, centerShadow = 0.86 }) {
  const geo = baseGeo.clone();
  geo.userData.shared = false;
  const meta = baseGeo.userData.meta;
  const count = geo.attributes.position.count;
  const colors = new Float32Array(count * 3);

  const cIn = new THREE.Color(inner);
  const cMid = new THREE.Color(main);
  const cOut = new THREE.Color(outer);
  const tmp = new THREE.Color();

  for (let i = 0; i < count; i++) {
    const u = meta[i * 2];
    const vNorm = meta[i * 2 + 1];

    if (vNorm < 0.44) {
      tmp.copy(cIn).lerp(cMid, vNorm / 0.44);
    } else {
      tmp.copy(cMid).lerp(cOut, (vNorm - 0.44) / 0.56);
    }

    const rimShade = centerShadow + (tipBoost - centerShadow) * Math.pow(u, 0.72);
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

function buildCalyxMesh(radius = 0.11, yOffset = -0.09, color = '#4f8246') {
  const acc = new GeometryAccumulator();
  acc.add(getSphere('calyx_cup', radius, 8, 6), { pos: [0, yOffset, 0], scale: [1, 0.72, 1], color });
  const m = new THREE.Mesh(acc.build(), SHARED_STEM_MAT);
  m.castShadow = true;
  return m;
}

function buildHeartBudMesh(radius = 0.11, yOffset = 0.14, color = '#f2a4be') {
  const acc = new GeometryAccumulator();
  acc.add(getSphere('heart_bud', radius, 10, 8), { pos: [0, yOffset, 0], scale: [1, 0.65, 1], color });
  return new THREE.Mesh(acc.build(), SHARED_PETAL_MAT);
}

// ================= 1. RANUNCULUS (Silky multi-ring spiral rosette) =================
export function buildRanunculus({ main = '#f9c2d3', inner = '#ea88a8', outer = '#ffedf3', scale = 1 } = {}) {
  const base = getBaseParametric('ranunculus_v4', {
    uSegs: 9,
    vSegs: 155,
    thetaStart: 0.0,
    thetaEnd: 21 * Math.PI,
    petalFreq: 4.55,
    openRate: 12.0,
    cupFactor: 1.72,
    cupOffset: 1.24,
    ruffleAmp: 0.015,
    heightScale: 0.74,
    radiusScale: 0.44,
  });

  const geo = tintSpiralGeometry(base, { inner, main, outer, tipBoost: 1.07, centerShadow: 0.88 });
  const group = new THREE.Group();
  const blossom = new THREE.Mesh(geo, SHARED_PETAL_MAT);
  blossom.position.y = -0.02;
  blossom.castShadow = true;
  blossom.receiveShadow = true;
  group.add(blossom);
  group.add(buildHeartBudMesh(0.11, 0.16, inner));
  group.add(buildCalyxMesh(0.11, -0.08, '#4e8045'));
  group.scale.setScalar(scale);
  return group;
}

// ================= 2. PEONY ROSE / BOMBASTIC (Garden rose with reflexed outer ring) =================
export function buildPeonyRose({ main = '#f9c7d6', inner = '#ea8ea9', outer = '#fff0f5', scale = 1 } = {}) {
  const base = getBaseParametric('peony_rose_v4', {
    uSegs: 8,
    vSegs: 118,
    thetaStart: 0.0,
    thetaEnd: 15 * Math.PI,
    petalFreq: 3.6,
    openRate: 9.0,
    cupFactor: 1.95,
    cupOffset: 1.27,
    ruffleAmp: 0.02,
    heightScale: 0.86,
    radiusScale: 0.37,
  });

  const geo = tintSpiralGeometry(base, { inner, main, outer, tipBoost: 1.07, centerShadow: 0.88 });
  const group = new THREE.Group();
  const blossom = new THREE.Mesh(geo, SHARED_PETAL_MAT);
  blossom.castShadow = true;
  blossom.receiveShadow = true;
  group.add(blossom);
  group.add(buildHeartBudMesh(0.095, 0.15, inner));
  group.add(buildCalyxMesh(0.09, -0.07, '#588a4e'));
  group.scale.setScalar(scale);
  return group;
}

// ================= 3. PEONY (Lush Sarah Bernhardt ruffled cloud + raspberry outer edge) =================
export function buildPeony({ main = '#fad0df', inner = '#eb95b4', outer = '#ffeaf2', accent = '#c4245a', scale = 1, rand = Math.random } = {}) {
  const group = new THREE.Group();

  const coreBase = getBaseParametric('peony_core_v4', {
    uSegs: 8,
    vSegs: 125,
    thetaStart: 0.0,
    thetaEnd: 17 * Math.PI,
    petalFreq: 2.9,
    openRate: 11.2,
    cupFactor: 2.08,
    cupOffset: 1.30,
    ruffleAmp: 0.052,
    heightScale: 0.96,
    radiusScale: 0.39,
  });
  const coreGeo = tintSpiralGeometry(coreBase, { inner, main, outer, tipBoost: 1.07, centerShadow: 0.88 });
  const coreMesh = new THREE.Mesh(coreGeo, SHARED_PETAL_MAT);
  coreMesh.position.y = 0.02;
  coreMesh.castShadow = true;
  coreMesh.receiveShadow = true;
  group.add(coreMesh);
  group.add(buildHeartBudMesh(0.11, 0.18, inner));

  const acc = new GeometryAccumulator();
  const bowlPetal = getRoundedPetal('peony_bowl_v4', {
    width: 0.45,
    length: 0.47,
    cup: 0.19,
    curl: -0.02,
    ruffle: 0.03,
    roundCap: 0.62,
    baseShade: 0.84,
    tipShade: 1.06,
    segW: 6,
    segL: 7,
  });

  const nOuter = 11;
  for (let i = 0; i < nOuter; i++) {
    const ang = (i / nOuter) * Math.PI * 2 + (rand() - 0.5) * 0.12;
    const isRaspberry = i === 1 || i === 5;
    const r = 0.15;
    acc.add(bowlPetal, {
      pos: [Math.cos(ang) * r, isRaspberry ? -0.05 : -0.01, Math.sin(ang) * r],
      rot: [isRaspberry ? 0.84 : 0.62 + rand() * 0.14, -ang + Math.PI / 2, 0],
      scale: isRaspberry ? 0.86 : 1.0,
      color: isRaspberry ? accent : main,
    });
  }

  const outerMesh = new THREE.Mesh(acc.build(), SHARED_PETAL_MAT);
  outerMesh.castShadow = true;
  outerMesh.receiveShadow = true;
  group.add(outerMesh);
  group.add(buildCalyxMesh(0.12, -0.08, '#4a7a42'));
  group.scale.setScalar(scale);
  return group;
}

// ================= 4. MATTHIOLA (White veined star-floret spire + sage buds) =================
export function buildMatthiola({ main = '#ffffff', budColor = '#93bd76', scale = 1, rand = Math.random } = {}) {
  const acc = new GeometryAccumulator();
  const fPetal = getRoundedPetal('mat_petal_v4', {
    width: 0.115,
    length: 0.145,
    cup: 0.022,
    curl: 0.032,
    ruffle: 0.008,
    roundCap: 0.58,
    baseShade: 0.82,
    tipShade: 1.06,
    segW: 4,
    segL: 4,
  });

  acc.add(getCylinder('mat_stalk_v4', 0.016, 0.026, 1.15, 6), { pos: [0, 0.56, 0], color: '#5c8c4c' });

  for (let i = 0; i < 16; i++) {
    const t = i / 15;
    const y = 0.10 + t * 0.72;
    const ang = i * 2.35 + (rand() - 0.5) * 0.18;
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

  const budGeo = getSphere('mat_bud_v4', 0.036, 7, 6);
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
  mesh.castShadow = true;
  mesh.scale.setScalar(scale);
  return mesh;
}

// ================= 5. TULIP (Plump silky overlapping chalice + tulip leaves) =================
export function buildTulip({ main = '#f8aec4', inner = '#de6d90', scale = 1, rand = Math.random } = {}) {
  const acc = new GeometryAccumulator();
  const pGeo = getRoundedPetal('tul_v4', {
    width: 0.38,
    length: 0.68,
    cup: 0.22,
    curl: -0.13,
    ruffle: 0.005,
    roundCap: 0.64,
    baseShade: 0.72,
    tipShade: 1.06,
    segW: 6,
    segL: 7,
  });

  for (let i = 0; i < 6; i++) {
    const isInner = i < 3;
    const ang = ((i % 3) / 3) * Math.PI * 2 + (isInner ? 0 : Math.PI / 3) + (rand() - 0.5) * 0.05;
    const r = isInner ? 0.075 : 0.105;
    acc.add(pGeo, {
      pos: [Math.cos(ang) * r, -0.02, Math.sin(ang) * r],
      rot: [isInner ? 0.14 : 0.26, -ang + Math.PI / 2, 0],
      scale: isInner ? 0.94 : 1.0,
      color: isInner ? inner : main,
    });
  }

  // Soft stamen center tucked inside chalice
  acc.add(getSphere('tul_heart', 0.06, 7, 5), { pos: [0, 0.16, 0], scale: [1, 1.3, 1], color: '#f3d57a' });

  const mesh = new THREE.Mesh(acc.build(), SHARED_PETAL_MAT);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.scale.setScalar(scale);
  return mesh;
}

// ================= 6. DAISY / CHAMOMILE (Textured golden disc + 18 crisp ray petals) =================
export function buildDaisy({ main = '#ffffff', center = '#f8c33c', scale = 1, rand = Math.random } = {}) {
  const acc = new GeometryAccumulator();
  acc.add(getSphere('dai_disc_v4', 0.145, 12, 8), { pos: [0, 0.06, 0], scale: [1, 0.52, 1], color: center });

  const pGeo = getRoundedPetal('dai_v4', {
    width: 0.105,
    length: 0.42,
    cup: 0.015,
    curl: 0.07,
    ruffle: 0,
    roundCap: 0.72,
    baseShade: 0.86,
    tipShade: 1.06,
    segW: 4,
    segL: 5,
  });

  const n = 18;
  for (let i = 0; i < n; i++) {
    const ang = (i / n) * Math.PI * 2 + (rand() - 0.5) * 0.04;
    acc.add(pGeo, {
      pos: [Math.cos(ang) * 0.11, 0.05, Math.sin(ang) * 0.11],
      rot: [1.34 + (i % 2) * 0.08 + (rand() - 0.5) * 0.05, -ang + Math.PI / 2, 0],
      scale: 0.94 + rand() * 0.12,
      color: main,
    });
  }

  const mesh = new THREE.Mesh(acc.build(), SHARED_PETAL_MAT);
  mesh.castShadow = true;
  mesh.scale.setScalar(scale);
  return mesh;
}

// ================= 7. HYDRANGEA (Plump cloud of 44 overlapping veined florets — matches palette cleanly!) =================
export function buildHydrangea({ main = '#cdb9f2', outer = '#f1ebff', scale = 1, rand = Math.random } = {}) {
  const acc = new GeometryAccumulator();
  const fGeo = getRoundedPetal('hyd_v5', {
    width: 0.16,
    length: 0.18,
    cup: 0.028,
    curl: 0.02,
    ruffle: 0.008,
    roundCap: 0.58,
    baseShade: 0.78,
    tipShade: 1.06,
    segW: 4,
    segL: 4,
  });

  // Softly shaded core matching the hydrangea's OWN palette (NEVER a random purple ball!)
  const coreCol = new THREE.Color(main).multiplyScalar(0.84);
  acc.add(getSphere('hyd_core_v5', 0.20, 8, 6), { pos: [0, 0.14, 0], color: '#' + coreCol.getHexString() });

  const count = 42;
  const dummy = new THREE.Object3D();
  for (let i = 0; i < count; i++) {
    const phi = Math.acos(1 - ((i + 0.5) / count) * 1.18);
    const theta = Math.PI * (1 + Math.sqrt(5)) * i;
    const rad = 0.30 + (rand() - 0.5) * 0.04;
    const x = Math.sin(phi) * Math.cos(theta) * rad;
    const y = Math.cos(phi) * rad * 0.85 + 0.15;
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
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.scale.setScalar(scale);
  return mesh;
}

// ================= 8. EUCALYPTUS SPRIG (Graceful round silver-green coin leaves) =================
export function buildEucalyptus({ scale = 1, rand = Math.random } = {}) {
  const acc = new GeometryAccumulator();
  acc.add(getCylinder('euc_stem_v4', 0.014, 0.022, 1.25, 5), { pos: [0, 0.62, 0], color: '#517d5a' });

  const leafGeo = getRoundedPetal('euc_coin_v4', {
    width: 0.21,
    length: 0.23,
    cup: 0.02,
    curl: 0.01,
    ruffle: 0,
    roundCap: 0.50,
    baseShade: 0.78,
    tipShade: 1.05,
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
  mesh.castShadow = true;
  mesh.scale.setScalar(scale);
  return mesh;
}

// ================= MERGED STEMS + BOTANICAL LEAVES (STRICTLY CONTAINED INSIDE VASE & WRAP!) =================
export function buildStemsAndLeaves(
  stemSpecs,
  { addLeaves = true, rand = Math.random, neckPinchY = null, neckPinchRadius = null, collarY = null, collarRadius = null } = {}
) {
  const acc = new GeometryAccumulator();
  const leafGeo = getCachedLeaf('stem_leaf_v4', { width: 0.22, length: 0.58, arch: 0.12 });

  for (const sp of stemSpecs) {
    const { start, end, color = '#4d8245', leafCount = 1 } = sp;
    let curve;

    if (neckPinchY !== null && neckPinchRadius !== null) {
      // Strictly contained inside the vase's ACTUAL narrowest neck AND mouth rim with zero Catmull-Rom overshoot!
      const horizR = Math.hypot(end.x, end.z) || 0.001;
      const maxNeckR = Math.max(0.05, neckPinchRadius * 0.66 - 0.035);
      const scaleNeck = Math.min(1, maxNeckR / horizR);
      const neckPt = new THREE.Vector3(end.x * scaleNeck, neckPinchY, end.z * scaleNeck);

      const maxBotR = Math.max(0.05, maxNeckR * 0.85);
      const botScale = Math.min(1, maxBotR / Math.max(0.001, Math.hypot(start.x, start.z)));
      const safeStart = new THREE.Vector3(start.x * botScale, start.y, start.z * botScale);

      // Extra mid-neck anchor just below rim prevents Catmull-Rom spline from bowing outward through narrow necks!
      const rawColR = (collarRadius !== null && collarRadius !== undefined) ? collarRadius : neckPinchRadius;
      const maxColR = Math.max(0.05, Math.min(rawColR * 0.68 - 0.035, maxNeckR * 1.18));
      const colY = (collarY !== null && collarY !== undefined && collarY > neckPinchY + 0.06)
        ? collarY
        : neckPinchY + 0.18;
      const colScale = Math.min(1, maxColR / horizR);
      const colPt = new THREE.Vector3(end.x * colScale, colY, end.z * colScale);

      // Build sampled polyline and hard-clamp every point below collarY so stems NEVER exit the neck wall
      const rawCurve = new THREE.CatmullRomCurve3([safeStart, neckPt, colPt, end], false, 'centripetal', 0.5);
      const sampled = rawCurve.getPoints(12);
      const maxAllowR = Math.min(maxNeckR, maxColR) + 0.015;
      for (let si = 0; si < sampled.length; si++) {
        const pt = sampled[si];
        if (pt.y <= colY + 0.04) {
          const r = Math.hypot(pt.x, pt.z);
          if (r > maxAllowR && r > 0.0001) {
            const k = maxAllowR / r;
            pt.x *= k;
            pt.z *= k;
          }
        }
      }
      curve = new THREE.CatmullRomCurve3(sampled, false, 'centripetal', 0.5);
    } else {
      const mid = new THREE.Vector3().addVectors(start, end).multiplyScalar(0.5);
      mid.x *= 0.62;
      mid.z *= 0.62;
      curve = new THREE.QuadraticBezierCurve3(start, mid, end);
    }

    const tubeGeo = new THREE.TubeGeometry(curve, 10, 0.024, 5, false);
    acc.add(tubeGeo, { color });
    tubeGeo.dispose();

    if (addLeaves && leafCount > 0) {
      for (let k = 0; k < leafCount; k++) {
        const t = neckPinchY !== null ? (0.76 + k * 0.08) : (0.52 + k * 0.16);
        const pt = curve.getPoint(Math.min(0.86, Math.max(0.42, t)));
        const outAng = Math.atan2(end.z, end.x) + (k % 2 === 0 ? 0.55 : -0.55);
        acc.add(leafGeo, {
          pos: [pt.x, pt.y, pt.z],
          rot: [1.02 + rand() * 0.20, -outAng + Math.PI / 2, 0],
          scale: 0.68 + rand() * 0.24,
          color: '#5a9452',
        });
      }
    }
  }

  const mesh = new THREE.Mesh(acc.build(), SHARED_STEM_MAT);
  mesh.castShadow = true;
  return mesh;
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
    const mat = new THREE.MeshPhysicalMaterial({
      color: colorHex,
      roughness: isTranslucent ? 0.36 : 0.72,
      metalness: 0.01,
      sheen: 0.25,
      transparent: opacity < 1,
      opacity,
      side: THREE.DoubleSide,
      depthWrite: opacity > 0.85,
    });
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = !isTranslucent;
    m.receiveShadow = true;
    return m;
  }

  g.add(createCollar(radius * 1.08, 0.22, coneH, waistY, 6, style.outer, style.opacity, openFront ? 0.56 : 0.10));

  if (style.mid) {
    g.add(createCollar(radius * 1.13, 0.23, coneH * 0.94, waistY + 0.02, 7, style.mid, 0.95, openFront ? 0.42 : 0.06));
  }

  if (style.inner) {
    g.add(createCollar(radius * 0.98, 0.19, coneH * 0.88, waistY + 0.06, 9, style.inner, Math.min(0.92, style.opacity + 0.12), openFront ? 0.30 : 0.04));
  }

  const skirtH = 0.76;
  g.add(createCollar(0.22, 0.52, skirtH, waistY - skirtH, 5, style.outer, style.opacity, 0));

  const ribMat = new THREE.MeshPhysicalMaterial({
    color: ribbonHex || style.ribbon || '#f8f3eb',
    roughness: 0.30,
    metalness: 0.04,
    sheen: 0.6,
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

// ================= PROCEDURAL STUDIO 3D VASE BUILDER (GLAZED CERAMIC & CRYSTAL GLASS) =================
export const VASE_PRESETS = {
  none: { name: 'Без вазы' },
  ceramic_round: { name: 'Кувшин', neck: 0.42, belly: 0.88, height: 0.52, fluted: 0, wave: 0 },
  cylinder_glass: { name: 'Цилиндр', neck: 0.68, belly: 0.52, height: 0.72, fluted: 0, wave: 0 },
  fluted: { name: 'Рифлёная', neck: 0.54, belly: 0.78, height: 0.60, fluted: 16, wave: 0 },
  amphora: { name: 'Амфора', neck: 0.38, belly: 0.86, height: 0.68, fluted: 0, wave: 0 },
  wave: { name: 'Волна', neck: 0.58, belly: 0.72, height: 0.62, fluted: 0, wave: 1 },
};

export function buildVase({
  preset = 'ceramic_round',
  neck = 0.48,
  belly = 0.75,
  height = 0.58,
  materialId = 'milk_ceramic',
} = {}) {
  if (preset === 'none') return { group: null, topY: 0, neckRadius: 0.5, totalHeight: 0 };

  const spec = VASE_PRESETS[preset] || VASE_PRESETS.ceramic_round;
  const h = 1.65 + height * 1.25;
  const rBase = 0.46 + belly * 0.30;
  const rBelly = 0.56 + belly * 0.62;
  const rNeck = 0.30 + neck * 0.52;
  const rRim = rNeck * (preset === 'amphora' ? 1.18 : 1.06);

  const pts = [];
  const steps = 28;
  pts.push(new THREE.Vector2(0.001, 0));
  pts.push(new THREE.Vector2(rBase * 0.90, 0.02));
  pts.push(new THREE.Vector2(rBase, 0.07));

  let actualMinNeckR = Infinity;
  let actualNeckY = h * 0.82;
  const fluteInset = spec.fluted ? 0.93 : 1.0;

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const y = 0.08 + t * (h - 0.08);
    let r;
    if (preset === 'cylinder_glass') {
      r = THREE.MathUtils.lerp(rBase, rNeck, t) + Math.sin(t * Math.PI) * (belly - 0.5) * 0.28;
    } else if (preset === 'wave') {
      r = THREE.MathUtils.lerp(rBase, rRim, t) + Math.sin(t * Math.PI * 2.5) * (0.12 + belly * 0.15);
    } else {
      const bellyCurve = Math.sin(Math.pow(t, 0.72) * Math.PI);
      const neckPinch = Math.exp(-Math.pow((t - 0.82) / 0.16, 2));
      r = THREE.MathUtils.lerp(rBase, rRim, t) + bellyCurve * (rBelly - rBase) * 0.84 - neckPinch * (rBelly - rNeck) * 0.54;
    }
    const clampedR = Math.max(0.28, r);
    pts.push(new THREE.Vector2(clampedR, y));

    if (t >= 0.45) {
      const innerWallR = clampedR * fluteInset;
      if (innerWallR < actualMinNeckR) {
        actualMinNeckR = innerWallR;
        actualNeckY = y;
      }
    }
  }

  // Smooth lip rolling inside the mouth (keep inner lip >= actualMinNeckR so mouth never pinches tighter unexpectedly)
  const rimInnerR = Math.max(0.22, Math.min(rRim - 0.07, actualMinNeckR));
  pts.push(new THREE.Vector2(Math.max(0.24, rRim - 0.04), h + 0.02));
  pts.push(new THREE.Vector2(rimInnerR, h - 0.16));
  actualMinNeckR = Math.min(actualMinNeckR, rimInnerR);

  const radialSegs = spec.fluted ? 64 : 44;
  const geo = new THREE.LatheGeometry(pts, radialSegs);

  if (spec.fluted) {
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const ang = Math.atan2(z, x);
      const t = Math.min(1, Math.max(0, y / h));
      const rib = 1 + Math.sin(ang * spec.fluted) * 0.048 * Math.sin(t * Math.PI);
      pos.setXYZ(i, x * rib, y, z * rib);
    }
    geo.computeVertexNormals();
  }

  const mDef = VASE_MATERIALS[materialId] || VASE_MATERIALS.milk_ceramic;
  const mat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(mDef.color),
    roughness: mDef.roughness,
    metalness: mDef.metalness,
    clearcoat: mDef.clearcoat ?? 0.35,
    clearcoatRoughness: mDef.clearcoatRoughness ?? 0.22,
    envMapIntensity: mDef.envMapIntensity ?? 1.0,
    reflectivity: mDef.transparent ? 1.0 : 0.5,
    transparent: !!mDef.transparent,
    opacity: mDef.opacity ?? 1,
    depthWrite: !mDef.transparent,
    side: THREE.DoubleSide,
  });

  const group = new THREE.Group();
  const vaseMesh = new THREE.Mesh(geo, mat);
  vaseMesh.castShadow = !mDef.transparent;
  vaseMesh.receiveShadow = true;
  group.add(vaseMesh);

  // Realistic translucent water column + delicate glistening meniscus ring inside glass vases
  if (mDef.transparent) {
    const waterH = h * 0.48;
    const waterR = Math.min(rBelly, rBase * 0.96) * 0.86;
    const waterCol = new THREE.Mesh(
      new THREE.CylinderGeometry(waterR, waterR * 0.96, waterH - 0.08, 32, 1, false),
      new THREE.MeshPhysicalMaterial({
        color: '#cce6f0',
        transparent: true,
        opacity: 0.15,
        roughness: 0.05,
        clearcoat: 1.0,
        depthWrite: false,
      })
    );
    waterCol.position.y = 0.08 + (waterH - 0.08) * 0.5;
    group.add(waterCol);

    const meniscus = new THREE.Mesh(
      new THREE.TorusGeometry(waterR * 0.99, 0.012, 8, 36),
      new THREE.MeshBasicMaterial({
        color: '#e8f5fa',
        transparent: true,
        opacity: 0.48,
      })
    );
    meniscus.rotation.x = Math.PI / 2;
    meniscus.position.y = waterH;
    group.add(meniscus);
  }

  return {
    group,
    topY: h,
    neckRadius: actualMinNeckR,
    neckY: actualNeckY,
    rimRadius: rimInnerR,
    totalHeight: h,
  };
}
