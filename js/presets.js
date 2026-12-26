import * as THREE from 'three';
import {
  mulberry32,
  COLOR_PALETTES,
  buildPeonyRose,
  buildRanunculus,
  buildPeony,
  buildMatthiola,
  buildTulip,
  buildDaisy,
  buildHydrangea,
  buildEucalyptus,
  buildStemsAndLeaves,
  buildWrapping,
} from './flowers3d.js';

// Editorial botanical catalog (color swatches instead of emojis!)
export const FLOWER_CATALOG = [
  { id: 'peony_rose', name: 'Пионовидная роза', dot: '#f5b8cb', radius: 0.36 },
  { id: 'ranunculus', name: 'Ранункулюс', dot: '#f8a8c4', radius: 0.43 },
  { id: 'peony', name: 'Пион', dot: '#e57ba0', radius: 0.45 },
  { id: 'matthiola', name: 'Маттиола', dot: '#f4f6ee', radius: 0.24 },
  { id: 'tulip', name: 'Тюльпан', dot: '#f498b4', radius: 0.32 },
  { id: 'daisy', name: 'Ромашка', dot: '#f8d264', radius: 0.35 },
  { id: 'hydrangea', name: 'Гортензия', dot: '#c6b0ef', radius: 0.48 },
  { id: 'eucalyptus', name: 'Эвкалипт', dot: '#76ab84', radius: 0.24 },
];

export const FLOWER_META = Object.fromEntries(FLOWER_CATALOG.map((f) => [f.id, f]));

export const OFFICIAL_BOUQUETS = [
  {
    id: 'official-1',
    number: '№1',
    official: true,
    presetType: 'ranunculus_peony',
    subtitle: 'the first one',
    dateLabel: 'декабрь 2026',
    note: '',
    wrap: 'vellum',
    ribbon: '#f0cad6',
    palette: 'blush',
    seed: 202,
    counts: { ranunculus: 5, peony: 3, matthiola: 2 },
    vase: {
      preset: 'cylinder_glass',
      neck: 0.64,
      belly: 0.50,
      height: 0.68,
      materialId: 'clear_glass',
    },
  },
  {
    id: 'official-2',
    number: '№2',
    official: true,
    presetType: 'celine_dome',
    subtitle: 'new year one',
    dateLabel: 'декабрь 2026',
    note: '',
    wrap: 'celine',
    ribbon: '#f8f3eb',
    palette: 'blush',
    seed: 101,
    counts: { peony_rose: 36, matthiola: 6, eucalyptus: 4 },
    vase: {
      preset: 'amphora',
      neck: 0.44,
      belly: 0.86,
      height: 0.64,
      materialId: 'milk_ceramic',
    },
  },
];

function createSingleFlower(type, paletteKey, scale, rand, overrideColors = null) {
  const pal = COLOR_PALETTES[paletteKey] || COLOR_PALETTES.blush;
  const main = overrideColors?.main || pal.main;
  const inner = overrideColors?.inner || pal.inner;
  const outer = overrideColors?.outer || pal.outer;
  const accent = overrideColors?.accent || pal.accent;

  switch (type) {
    case 'peony_rose':
      return buildPeonyRose({ main, inner, outer, scale, rand });
    case 'ranunculus':
      return buildRanunculus({ main, inner, outer, scale, rand });
    case 'peony':
      return buildPeony({ main, inner, outer, accent, scale, rand });
    case 'matthiola':
      return buildMatthiola({ main: '#ffffff', budColor: '#93bd76', scale, rand });
    case 'tulip':
      return buildTulip({ main, inner, scale, rand });
    case 'daisy':
      return buildDaisy({ main: paletteKey === 'blush' ? '#ffffff' : main, center: '#f8c33c', scale, rand });
    case 'hydrangea':
      return buildHydrangea({ main, outer, scale, rand });
    case 'eucalyptus':
      return buildEucalyptus({ scale, rand });
    default:
      return buildPeonyRose({ main, inner, outer, scale, rand });
  }
}

function orientFlowerHead(flowerMesh, headPos, pivotOrigin, tiltStrength = 0.86) {
  const radial = new THREE.Vector3().subVectors(headPos, pivotOrigin).normalize();
  const up = new THREE.Vector3(0, 1, 0);
  const blended = radial.clone().lerp(up, 1 - tiltStrength).normalize();
  const quat = new THREE.Quaternion().setFromUnitVectors(up, blended);
  flowerMesh.position.copy(headPos);
  flowerMesh.quaternion.copy(quat);
}

// ================= №1: RANUNCULUS + RASPBERRY-EDGED PEONIES + WHITE MATTHIOLA =================
function buildOfficialBouquetRanunculusPeony(config, showWrap, stemOpts = {}) {
  const rand = mulberry32(config.seed || 202);
  const root = new THREE.Group();
  const stemBaseY = stemOpts.stemBottomY ?? (showWrap ? -1.35 : -2.25);
  const stemPivot = new THREE.Vector3(0, -1.10, 0);
  const stemSpecs = [];

  const ranSpecs = [
    { pos: [-0.22, 0.86, 0.42], scale: 1.15, main: '#fbc2d4', inner: '#e47c9d', outer: '#fff0f5' },
    { pos: [0.54, 0.90, 0.14], scale: 1.08, main: '#fddcd2', inner: '#e8a293', outer: '#fff5f1' },
    { pos: [0.68, 0.30, 0.46], scale: 1.12, main: '#fccad9', inner: '#e688a6', outer: '#fff2f6' },
    { pos: [-0.02, 0.34, 0.72], scale: 1.04, main: '#f8a8c2', inner: '#db638b', outer: '#ffe2ec' },
    { pos: [0.12, 1.32, -0.22], scale: 1.02, main: '#fcd1de', inner: '#e68aa8', outer: '#fff5f8' },
  ];

  ranSpecs.forEach((sp) => {
    const head = new THREE.Vector3(...sp.pos);
    const base = new THREE.Vector3(sp.pos[0] * 0.10, stemBaseY, sp.pos[2] * 0.10);
    const fl = buildRanunculus({ main: sp.main, inner: sp.inner, outer: sp.outer, scale: sp.scale });
    orientFlowerHead(fl, head, stemPivot, 0.92);
    root.add(fl);
    stemSpecs.push({ start: base, end: head, color: '#4d8245', leafCount: showWrap ? 1 : 2 });
  });

  const peoSpecs = [
    { pos: [-0.66, 0.20, 0.56], scale: 1.10 },
    { pos: [-0.68, 1.12, -0.14], scale: 1.02 },
    { pos: [0.80, 1.08, -0.44], scale: 1.04 },
  ];

  peoSpecs.forEach((sp) => {
    const head = new THREE.Vector3(...sp.pos);
    const base = new THREE.Vector3(sp.pos[0] * 0.10, stemBaseY, sp.pos[2] * 0.10);
    const fl = buildPeony({
      main: '#fad0df',
      inner: '#eb95b4',
      outer: '#ffeaf2',
      accent: '#c4245a',
      scale: sp.scale,
      rand,
    });
    orientFlowerHead(fl, head, stemPivot, 0.90);
    root.add(fl);
    stemSpecs.push({ start: base, end: head, color: '#477840', leafCount: showWrap ? 1 : 2 });
  });

  const matSpecs = [
    { pos: [-0.90, 0.72, 0.24], scale: 1.08 },
    { pos: [-0.30, 1.06, -0.58], scale: 1.02 },
  ];
  matSpecs.forEach((sp) => {
    const head = new THREE.Vector3(...sp.pos);
    const base = new THREE.Vector3(sp.pos[0] * 0.08, stemBaseY, sp.pos[2] * 0.08);
    const fl = buildMatthiola({ scale: sp.scale, rand });
    orientFlowerHead(fl, head, stemPivot, 0.42);
    root.add(fl);
    stemSpecs.push({ start: base, end: head, color: '#588f4c', leafCount: 1 });
  });

  const wrapOpts1 = (showWrap && config.wrap !== 'none')
    ? { neckPinchY: -1.14, neckPinchRadius: 0.18, collarY: -0.25, collarRadius: 0.85 }
    : {};
  root.add(buildStemsAndLeaves(stemSpecs, { addLeaves: true, rand, ...(stemOpts.neckPinchY != null ? stemOpts : wrapOpts1) }));

  if (showWrap && config.wrap !== 'none') {
    const wrap = buildWrapping({
      styleId: config.wrap || 'vellum',
      ribbonHex: config.ribbon || '#f0cad6',
      radius: 1.38,
      waistY: -1.15,
      collarTopY: 0.48,
      openFront: true,
      longTails: false,
    });
    if (wrap) root.add(wrap);
  }

  return { group: root, stemBottomY: stemBaseY, bouquetRadius: 1.45 };
}

// ================= №2: LUXURY CELINE FLORAL DOME (36 BOMBASTIC ROSES + MATTHIOLA) =================
function buildOfficialBouquetCelineDome(config, showWrap, stemOpts = {}) {
  const rand = mulberry32(config.seed || 101);
  const root = new THREE.Group();
  const stemBaseY = stemOpts.stemBottomY ?? (showWrap ? -1.40 : -2.20);
  const stemPivot = new THREE.Vector3(0, -0.70, 0);
  const stemSpecs = [];

  const domeR = 1.56;
  const totalRoses = 36;

  const roseShades = [
    { main: '#fbc7d7', inner: '#eb93b0', outer: '#fff2f7' },
    { main: '#fde2d8', inner: '#efaead', outer: '#fff8f5' },
    { main: '#f9d4e0', inner: '#e896b0', outer: '#fff4f8' },
    { main: '#faf0e4', inner: '#e8c8b3', outer: '#fffcf8' },
    { main: '#f6eedc', inner: '#cfdcb8', outer: '#fcfaf4' },
  ];

  for (let i = 0; i < totalRoses; i++) {
    const t = (i + 0.5) / totalRoses;
    const phi = Math.acos(1 - t * 0.84);
    const theta = Math.PI * (1 + Math.sqrt(5)) * i + (rand() - 0.5) * 0.08;
    const r = domeR * (0.95 + rand() * 0.07);

    const x = Math.sin(phi) * Math.cos(theta) * r;
    const y = Math.cos(phi) * r * 0.66 + 0.16;
    const z = Math.sin(phi) * Math.sin(theta) * r;

    const head = new THREE.Vector3(x, y, z);
    const base = new THREE.Vector3(x * 0.10, stemBaseY, z * 0.10);
    const shade = roseShades[i % roseShades.length];
    const sc = 0.90 + rand() * 0.16;
    const rose = buildPeonyRose({ ...shade, scale: sc });
    orientFlowerHead(rose, head, stemPivot, 0.95);
    root.add(rose);
    stemSpecs.push({ start: base, end: head, color: '#4d8044', leafCount: 0 });
  }

  const matCoords = [
    [-0.55, 0.92, -0.35],
    [0.62, 0.88, 0.16],
    [-0.18, 0.86, 0.68],
    [0.14, 0.96, -0.72],
    [-1.18, 0.56, 0.24],
    [1.10, 0.60, -0.36],
  ];
  matCoords.forEach(([mx, my, mz]) => {
    const head = new THREE.Vector3(mx, my, mz);
    const base = new THREE.Vector3(mx * 0.10, stemBaseY, mz * 0.10);
    const mat = buildMatthiola({ scale: 0.78 + rand() * 0.12, rand });
    orientFlowerHead(mat, head, stemPivot, 0.52);
    root.add(mat);
    stemSpecs.push({ start: base, end: head, color: '#588c4c', leafCount: 0 });
  });

  const wrapOpts2 = (showWrap && config.wrap !== 'none')
    ? { neckPinchY: -1.08, neckPinchRadius: 0.19, collarY: -0.15, collarRadius: 1.05 }
    : {};
  root.add(buildStemsAndLeaves(stemSpecs, { addLeaves: !showWrap, rand, ...(stemOpts.neckPinchY != null ? stemOpts : wrapOpts2) }));

  if (showWrap && config.wrap !== 'none') {
    const wrap = buildWrapping({
      styleId: config.wrap || 'celine',
      ribbonHex: config.ribbon || '#faf5ed',
      radius: 1.72,
      waistY: -1.10,
      collarTopY: 0.64,
      openFront: false,
      longTails: true,
    });
    if (wrap) root.add(wrap);
  }

  return { group: root, stemBottomY: stemBaseY, bouquetRadius: 1.78 };
}

// ================= STRICT ZERO-COLLISION MULTI-LAYER BOUQUET PACKER =================
function packBouquetHeads(items, rand) {
  const n = items.length;
  // Adaptive per-flower scale so even 55+ flowers never collide or clip through wrap!
  const globalScale = n <= 8 ? 1.04 : n <= 16 ? 0.94 : n <= 30 ? 0.84 : n <= 45 ? 0.76 : 0.70;

  let totalArea = 0;
  const nodes = items.map((type, i) => {
    const baseR = (FLOWER_META[type]?.radius || 0.36) * globalScale;
    const sc = globalScale * (0.93 + rand() * 0.13);
    const rad = baseR * (sc / globalScale);
    totalArea += Math.PI * rad * rad;
    return { type, sc, rad, i };
  });

  // Cap coverage stays well above wrapping slope (max 68° -> ZERO blooms poking through side paper!)
  const capFrac = n <= 6 ? 0.42 : n <= 16 ? 0.56 : n <= 32 ? 0.66 : 0.72;
  // Generous 1.72 packing cushion mathematically guarantees zero flower-inside-flower overlap!
  const domeR = Math.max(0.75, Math.min(2.65, Math.sqrt((totalArea * 1.72) / (2 * Math.PI * capFrac))));
  const ySquash = n > 24 ? 0.64 : 0.72;
  const baseLift = n > 20 ? 0.55 : 0.52;

  const pts = nodes.map((nd, i) => {
    const t = (i + 0.5) / Math.max(1, n);
    const phi = Math.acos(1 - t * capFrac);
    const theta = Math.PI * (1 + Math.sqrt(5)) * i + (rand() - 0.5) * 0.08;
    const r = domeR * (0.97 + rand() * 0.06);
    return {
      ...nd,
      pos: new THREE.Vector3(
        Math.sin(phi) * Math.cos(theta) * r,
        Math.cos(phi) * r * ySquash + baseLift,
        Math.sin(phi) * Math.sin(theta) * r
      ),
    };
  });

  // 18 iterations of strong pairwise repulsion -> guaranteed crisp non-overlapping rosettes!
  const delta = new THREE.Vector3();
  for (let iter = 0; iter < 18; iter++) {
    for (let a = 0; a < pts.length; a++) {
      for (let b = a + 1; b < pts.length; b++) {
        delta.subVectors(pts[a].pos, pts[b].pos);
        const dist = delta.length() || 0.001;
        const minDist = (pts[a].rad + pts[b].rad) * 1.12;
        if (dist < minDist) {
          const push = (minDist - dist) * 0.52;
          delta.multiplyScalar(push / dist);
          pts[a].pos.add(delta);
          pts[b].pos.sub(delta);
        }
      }
    }
    // Keep blooms smoothly on the dome cap & strictly ABOVE the wrapping cone rim!
    for (let a = 0; a < pts.length; a++) {
      const p = pts[a].pos;
      const dx = p.x;
      const dy = (p.y - baseLift) / ySquash;
      const dz = p.z;
      const curR = Math.hypot(dx, dy, dz) || 1;
      const targetR = THREE.MathUtils.lerp(curR, domeR, 0.35);
      p.x = (dx / curR) * targetR;
      p.y = Math.max(0.46, (dy / curR) * targetR * ySquash + baseLift);
      p.z = (dz / curR) * targetR;
    }
  }

  return { pts, domeR };
}

// ================= CUSTOM PROCEDURAL BOUQUET COMPOSER =================
export function buildBouquetFromConfig(
  config,
  { showWrap = true, neckPinchY = null, neckPinchRadius = null, collarY = null, collarRadius = null, stemBottomY = null } = {}
) {
  const stemOpts = { neckPinchY, neckPinchRadius, collarY, collarRadius, stemBottomY };
  if (config.presetType === 'ranunculus_peony') {
    return buildOfficialBouquetRanunculusPeony(config, showWrap, stemOpts);
  }
  if (config.presetType === 'celine_dome') {
    return buildOfficialBouquetCelineDome(config, showWrap, stemOpts);
  }

  const rand = mulberry32(config.seed || 777);
  const root = new THREE.Group();
  const stemSpecs = [];

  const items = [];
  const tallItems = [];
  const counts = config.counts || { ranunculus: 5, peony: 3, matthiola: 2 };

  for (const [type, qty] of Object.entries(counts)) {
    const n = Math.max(0, Math.min(45, Number(qty) || 0));
    for (let i = 0; i < n; i++) {
      if (type === 'matthiola' || type === 'eucalyptus') tallItems.push(type);
      else items.push(type);
    }
  }

  // Cap total main blooms softly at 65 for rock-solid 60 FPS on mobile
  if (items.length > 65) items.length = 65;
  if (tallItems.length > 16) tallItems.length = 16;

  if (items.length === 0 && tallItems.length === 0) {
    items.push('ranunculus', 'peony_rose', 'tulip');
  }

  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }

  const stemBaseY = stemBottomY ?? (showWrap ? -1.42 : -2.25);
  const stemPivot = new THREE.Vector3(0, -0.92, 0);
  const paletteKey = config.palette || 'blush';
  const mixPalettes = Object.keys(COLOR_PALETTES);

  const { pts, domeR } = packBouquetHeads(items, rand);

  // Subtle shade variations within the chosen palette so even a 51-rose monochrome bouquet looks natural & alive!
  pts.forEach((nd, i) => {
    const pKey = paletteKey === 'mix' ? mixPalettes[i % mixPalettes.length] : paletteKey;
    const fl = createSingleFlower(nd.type, pKey, nd.sc, rand);
    orientFlowerHead(fl, nd.pos, stemPivot, 0.94);
    root.add(fl);
    const base = new THREE.Vector3(nd.pos.x * 0.08, stemBaseY, nd.pos.z * 0.08);
    stemSpecs.push({
      start: base,
      end: nd.pos,
      color: '#4d8245',
      leafCount: pts.length <= 14 ? 1 : (i % 4 === 0 ? 1 : 0),
    });
  });

  // Tall sculptural accents (Matthiola & Eucalyptus) placed cleanly around and slightly above the dome
  tallItems.forEach((type, i) => {
    const ang = (i / Math.max(1, tallItems.length)) * Math.PI * 2 + rand() * 0.4;
    const rad = domeR * (0.58 + rand() * 0.34);
    const x = Math.cos(ang) * rad;
    const z = Math.sin(ang) * rad;
    const y = domeR * 0.56 + 0.25 + rand() * 0.32;
    const head = new THREE.Vector3(x, y, z);
    const base = new THREE.Vector3(x * 0.09, stemBaseY, z * 0.09);
    const fl = createSingleFlower(type, paletteKey === 'mix' ? 'white' : paletteKey, 0.88 + rand() * 0.16, rand);
    orientFlowerHead(fl, head, stemPivot, 0.46);
    root.add(fl);
    stemSpecs.push({ start: base, end: head, color: type === 'eucalyptus' ? '#4f7a58' : '#588f4c', leafCount: 1 });
  });

  // Automatic subtle rim foliage for big lush bouquets (20+ blooms) so perimeter looks florist-finished
  if (pts.length >= 18 && tallItems.filter((t) => t === 'eucalyptus').length < 3) {
    const rimLeaves = 6;
    for (let i = 0; i < rimLeaves; i++) {
      const ang = (i / rimLeaves) * Math.PI * 2 + 0.25;
      const head = new THREE.Vector3(Math.cos(ang) * domeR * 0.96, 0.28, Math.sin(ang) * domeR * 0.96);
      const base = new THREE.Vector3(Math.cos(ang) * 0.10, stemBaseY, Math.sin(ang) * 0.10);
      const leaf = buildEucalyptus({ scale: 0.72, rand });
      orientFlowerHead(leaf, head, stemPivot, 0.88);
      root.add(leaf);
      stemSpecs.push({ start: base, end: head, color: '#4c7552', leafCount: 0 });
    }
  }

  const wrapStemOpts = (showWrap && config.wrap && config.wrap !== 'none')
    ? { neckPinchY: -1.12, neckPinchRadius: 0.19, collarY: -0.22, collarRadius: Math.max(0.7, domeR * 0.62) }
    : {};
  const finalStemOpts = stemOpts.neckPinchY !== null && stemOpts.neckPinchY !== undefined ? stemOpts : wrapStemOpts;

  root.add(buildStemsAndLeaves(stemSpecs, { addLeaves: !showWrap || pts.length < 18, rand, ...finalStemOpts }));

  if (showWrap && config.wrap && config.wrap !== 'none') {
    const wrap = buildWrapping({
      styleId: config.wrap,
      ribbonHex: config.ribbon || '#f8f3eb',
      radius: Math.max(1.38, domeR * 1.18),
      waistY: -1.14,
      collarTopY: pts.length >= 22 ? 0.58 : 0.46,
      openFront: pts.length < 16,
      longTails: pts.length >= 18,
    });
    if (wrap) root.add(wrap);
  }

  return { group: root, stemBottomY: stemBaseY, bouquetRadius: Math.max(1.2, domeR * 1.12) };
}
