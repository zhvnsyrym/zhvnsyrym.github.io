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

export const FLOWER_CATALOG = [
  { id: 'peony_rose', name: 'Пионовидная роза', icon: '🌹' },
  { id: 'ranunculus', name: 'Ранункулюс', icon: '🌸' },
  { id: 'peony', name: 'Пион', icon: '🌺' },
  { id: 'matthiola', name: 'Маттиола', icon: '🤍' },
  { id: 'tulip', name: 'Тюльпан', icon: '🌷' },
  { id: 'daisy', name: 'Ромашка', icon: '🌼' },
  { id: 'hydrangea', name: 'Гортензия', icon: '🪻' },
  { id: 'eucalyptus', name: 'Эвкалипт', icon: '🌿' },
];

export const OFFICIAL_BOUQUETS = [
  {
    id: 'official-1',
    number: '№1',
    official: true,
    presetType: 'ranunculus_peony',
    subtitle: 'the first one',
    wrap: 'vellum',
    ribbon: '#f0cad6',
    palette: 'blush',
    seed: 202,
    counts: { ranunculus: 5, peony: 3, matthiola: 2 },
  },
  {
    id: 'official-2',
    number: '№2',
    official: true,
    presetType: 'celine_dome',
    subtitle: 'new year one',
    wrap: 'celine',
    ribbon: '#f8f3eb',
    palette: 'blush',
    seed: 101,
    counts: { peony_rose: 30, matthiola: 6, eucalyptus: 4 },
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

// Orient flower smoothly outward along its stem vector from bouquet center
function orientFlowerHead(flowerMesh, headPos, pivotOrigin, tiltStrength = 0.85) {
  const radial = new THREE.Vector3().subVectors(headPos, pivotOrigin).normalize();
  const up = new THREE.Vector3(0, 1, 0);
  const blended = radial.clone().lerp(up, 1 - tiltStrength).normalize();
  const quat = new THREE.Quaternion().setFromUnitVectors(up, blended);
  flowerMesh.position.copy(headPos);
  flowerMesh.quaternion.copy(quat);
}

// ================= №1: RANUNCULUS + RASPBERRY-EDGED PEONIES + WHITE MATTHIOLA =================
// Faithful to the real gifted bouquet (photos 2 & 3):
// 5 lush porcelain-pink spiral ranunculus + 3 plump blush peonies with raspberry outer edges + 2 white Matthiola spires
function buildOfficialBouquetRanunculusPeony(config, showWrap) {
  const rand = mulberry32(config.seed || 202);
  const root = new THREE.Group();
  const stemBaseY = showWrap ? -1.35 : -2.25;
  const stemPivot = new THREE.Vector3(0, -1.10, 0);
  const stemSpecs = [];

  // 5 silky concentric spiral ranunculus — cleanly spaced so each rosette kisses its neighbor without colliding!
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

  // 3 plump blush peonies with signature raspberry-crimson outer edge strokes
  const peoSpecs = [
    { pos: [-0.66, 0.20, 0.56], scale: 1.10 },
    { pos: [-0.68, 1.12, -0.14], scale: 1.02 },
    { pos: [0.80, 1.08, -0.44], scale: 1.04 },
  ];

  peoSpecs.forEach((sp) => {
    const head = new THREE.Vector3(...sp.pos);
    const base = new THREE.Vector3(sp.pos[0] * 0.10, stemBaseY, sp.pos[2] * 0.10);
    const fl = buildPeony({
      main: '#f9c8d8',
      inner: '#e288a8',
      outer: '#fff2f6',
      accent: '#b01c50',
      scale: sp.scale,
      rand,
    });
    orientFlowerHead(fl, head, stemPivot, 0.90);
    root.add(fl);
    stemSpecs.push({ start: base, end: head, color: '#477840', leafCount: showWrap ? 1 : 2 });
  });

  // 2 delicate white Matthiola spires on upper-left rising gently above the bouquet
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

  root.add(buildStemsAndLeaves(stemSpecs, { addLeaves: true, rand }));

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

// ================= №2: LUXURY CELINE FLORAL DOME (30 SILKY BOMBASTIC ROSES + MATTHIOLA) =================
// Faithful to photo 1: plush hemispherical dome of porcelain-pink & cream Bombastic peony roses
// with delicate white Matthiola accents and warm champagne/mauve wrap + long ivory ribbons!
function buildOfficialBouquetCelineDome(config, showWrap) {
  const rand = mulberry32(config.seed || 101);
  const root = new THREE.Group();
  const stemBaseY = showWrap ? -1.40 : -2.20;
  const stemPivot = new THREE.Vector3(0, -0.70, 0);
  const stemSpecs = [];

  const domeR = 1.56;
  const totalRoses = 36;

  // Authentic Céline Floral porcelain blush, baby pink, cream & ivory-sage Bombastic palette!
  const roseShades = [
    { main: '#fbc7d7', inner: '#eb93b0', outer: '#fff2f7' },
    { main: '#fde2d8', inner: '#efaead', outer: '#fff8f5' },
    { main: '#f9d4e0', inner: '#e896b0', outer: '#fff4f8' },
    { main: '#faf0e4', inner: '#e8c8b3', outer: '#fffcf8' },
    { main: '#f6eedc', inner: '#cfdcb8', outer: '#fcfaf4' },
  ];

  // Plush Fibonacci dome reaching down right into the Céline champagne paper collar (zero stem gap!)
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

  // 6 delicate white Matthiola accents peeking gracefully above the rose dome (just like photo 1!)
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

  root.add(buildStemsAndLeaves(stemSpecs, { addLeaves: !showWrap, rand }));

  // Sculpted champagne + dusty-mauve Céline Floral collar snugly cupping the dome + long flowing ivory ribbons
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

// ================= CUSTOM PROCEDURAL BOUQUET COMPOSER =================
export function buildBouquetFromConfig(config, { showWrap = true } = {}) {
  if (config.presetType === 'ranunculus_peony') {
    return buildOfficialBouquetRanunculusPeony(config, showWrap);
  }
  if (config.presetType === 'celine_dome') {
    return buildOfficialBouquetCelineDome(config, showWrap);
  }

  const rand = mulberry32(config.seed || 777);
  const root = new THREE.Group();
  const stemSpecs = [];

  const items = [];
  const tallItems = [];
  const counts = config.counts || { ranunculus: 5, peony: 3, matthiola: 2 };

  for (const [type, qty] of Object.entries(counts)) {
    const n = Math.max(0, Math.min(24, Number(qty) || 0));
    for (let i = 0; i < n; i++) {
      if (type === 'matthiola' || type === 'eucalyptus') tallItems.push(type);
      else items.push(type);
    }
  }

  if (items.length === 0 && tallItems.length === 0) {
    items.push('ranunculus', 'peony_rose', 'tulip');
  }

  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }

  const stemBaseY = showWrap ? -1.35 : -2.25;
  const stemPivot = new THREE.Vector3(0, -0.95, 0);
  const totalMain = items.length;
  const domeR = Math.min(1.62, 0.72 + Math.sqrt(Math.max(1, totalMain)) * 0.22);
  const paletteKey = config.palette || 'blush';
  const mixPalettes = Object.keys(COLOR_PALETTES);

  items.forEach((type, i) => {
    const t = (i + 0.5) / Math.max(1, totalMain);
    const phi = Math.acos(1 - t * (totalMain > 10 ? 0.68 : 0.56));
    const theta = Math.PI * (1 + Math.sqrt(5)) * i + (rand() - 0.5) * 0.14;
    const r = domeR * (0.90 + rand() * 0.16);

    const x = Math.sin(phi) * Math.cos(theta) * r;
    const y = Math.cos(phi) * r * 0.72 + 0.42 + (rand() - 0.5) * 0.12;
    const z = Math.sin(phi) * Math.sin(theta) * r;

    const head = new THREE.Vector3(x, y, z);
    const base = new THREE.Vector3(x * 0.10, stemBaseY, z * 0.10);

    const pKey = paletteKey === 'mix' ? mixPalettes[i % mixPalettes.length] : paletteKey;
    const sc = (totalMain > 16 ? 0.86 : 1.02) + rand() * 0.14;
    const fl = createSingleFlower(type, pKey, sc, rand);
    orientFlowerHead(fl, head, stemPivot, 0.92);
    root.add(fl);
    stemSpecs.push({ start: base, end: head, color: '#4d8245', leafCount: totalMain <= 12 ? 1 : (i % 3 === 0 ? 1 : 0) });
  });

  tallItems.forEach((type, i) => {
    const ang = (i / Math.max(1, tallItems.length)) * Math.PI * 2 + rand() * 0.4;
    const rad = domeR * (0.65 + rand() * 0.28);
    const x = Math.cos(ang) * rad;
    const z = Math.sin(ang) * rad;
    const y = 0.72 + rand() * 0.35;
    const head = new THREE.Vector3(x, y, z);
    const base = new THREE.Vector3(x * 0.10, stemBaseY, z * 0.10);
    const fl = createSingleFlower(type, paletteKey === 'mix' ? 'white' : paletteKey, 0.90 + rand() * 0.14, rand);
    orientFlowerHead(fl, head, stemPivot, 0.46);
    root.add(fl);
    stemSpecs.push({ start: base, end: head, color: type === 'eucalyptus' ? '#4f7a58' : '#588f4c', leafCount: 1 });
  });

  root.add(buildStemsAndLeaves(stemSpecs, { addLeaves: true, rand }));

  if (showWrap && config.wrap && config.wrap !== 'none') {
    const wrap = buildWrapping({
      styleId: config.wrap,
      ribbonHex: config.ribbon || '#f8f3eb',
      radius: Math.max(1.25, domeR * 1.12),
      waistY: -1.12,
      collarTopY: 0.42,
      openFront: totalMain < 14,
      longTails: totalMain >= 16,
    });
    if (wrap) root.add(wrap);
  }

  return { group: root, stemBottomY: stemBaseY, bouquetRadius: Math.max(1.2, domeR * 1.1) };
}
