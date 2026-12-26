import * as THREE from 'three';
import { buildVase } from './flowers3d.js';
import { buildBouquetFromConfig } from './presets.js';

// ================= PROCEDURAL ARCHITECTURAL TEXTURES (WALNUT WOOD + MINERAL PLASTER) =================
function createWalnutTexture() {
  const w = 512;
  const h = 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');

  // Rich warm smoked walnut base
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#3a2b24');
  bg.addColorStop(0.5, '#2f221c');
  bg.addColorStop(1, '#261b16');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle organic longitudinal wood grain fibers
  for (let i = 0; i < 140; i++) {
    const y = (i / 140) * h;
    const isLight = i % 3 === 0;
    ctx.strokeStyle = isLight ? 'rgba(116, 86, 68, 0.14)' : 'rgba(18, 12, 9, 0.22)';
    ctx.lineWidth = 0.8 + (i % 4) * 0.6;
    ctx.beginPath();
    ctx.moveTo(0, y);
    const wave = Math.sin(i * 0.28) * 5;
    ctx.bezierCurveTo(w * 0.33, y + wave, w * 0.66, y - wave, w, y + Math.cos(i) * 2);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2.5, 1);
  return tex;
}

function createPlasterWallTexture() {
  const s = 512;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d');

  // Warm charcoal-taupe gallery plaster wall
  ctx.fillStyle = '#171417';
  ctx.fillRect(0, 0, s, s);

  // Soft cloudy mineral plaster mottling
  for (let i = 0; i < 60; i++) {
    const x = ((i * 97) % s);
    const y = ((i * 151) % s);
    const r = 45 + (i % 5) * 26;
    const g = ctx.createRadialGradient(x, y, 4, x, y, r);
    const warm = i % 2 === 0;
    g.addColorStop(0, warm ? 'rgba(54, 44, 49, 0.12)' : 'rgba(10, 8, 10, 0.14)');
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  return tex;
}

// Soft radial contact shadow placed directly beneath every vase so it feels grounded on the wood
function createContactShadowTexture() {
  const s = 128;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(s / 2, s / 2, 6, s / 2, s / 2, s / 2);
  g.addColorStop(0, 'rgba(0, 0, 0, 0.62)');
  g.addColorStop(0.55, 'rgba(0, 0, 0, 0.25)');
  g.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);
  const tex = new THREE.CanvasTexture(c);
  return tex;
}

// Museum brass-on-dark shelf plaque mounted on the front wood edge below each bouquet
function createPlaqueTexture(numLabel, subLabel) {
  const w = 512;
  const h = 112;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');

  // Brushed dark bronze plaque card
  ctx.fillStyle = '#1d1716';
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = 'rgba(232, 198, 178, 0.34)';
  ctx.lineWidth = 3;
  ctx.strokeRect(4, 4, w - 8, h - 8);

  const label = subLabel ? `${numLabel}  ·  ${subLabel}` : numLabel;
  ctx.fillStyle = '#f2e6dc';
  ctx.font = '500 34px "Golos Text", -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label.slice(0, 26), w / 2, h / 2 + 1);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// Glowing dashed ghost pedestal for the "+ next bouquet" slot on the shelf
function createAddPedestalTexture() {
  const s = 256;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, s, s);

  // Subtle warm radial shimmer
  const g = ctx.createRadialGradient(s / 2, s / 2, 8, s / 2, s / 2, 114);
  g.addColorStop(0, 'rgba(241, 182, 197, 0.14)');
  g.addColorStop(0.75, 'rgba(241, 182, 197, 0.05)');
  g.addColorStop(1, 'rgba(241, 182, 197, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);

  // Crisp dashed circle
  ctx.strokeStyle = 'rgba(241, 182, 197, 0.55)';
  ctx.lineWidth = 4;
  ctx.setLineDash([12, 10]);
  ctx.beginPath();
  ctx.arc(s / 2, s / 2, 92, 0, Math.PI * 2);
  ctx.stroke();

  // Minimal centered "+"
  ctx.setLineDash([]);
  ctx.strokeStyle = 'rgba(246, 239, 233, 0.72)';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(s / 2 - 22, s / 2);
  ctx.lineTo(s / 2 + 22, s / 2);
  ctx.moveTo(s / 2, s / 2 - 22);
  ctx.lineTo(s / 2, s / 2 + 22);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const SHARED_SHELF_ASSETS = {
  woodTex: null,
  wallTex: null,
  shadowTex: null,
  addTex: null,
};

function getShelfAssets() {
  if (!SHARED_SHELF_ASSETS.woodTex) {
    SHARED_SHELF_ASSETS.woodTex = createWalnutTexture();
    SHARED_SHELF_ASSETS.wallTex = createPlasterWallTexture();
    SHARED_SHELF_ASSETS.shadowTex = createContactShadowTexture();
    SHARED_SHELF_ASSETS.addTex = createAddPedestalTexture();
  }
  return SHARED_SHELF_ASSETS;
}

// Assemble a single bouquet standing cleanly in its vase on y = 0 (ready for shelf OR closeup!)
export function buildBouquetInVaseUnit(item, { displayMode = 'vase' } = {}) {
  const unit = new THREE.Group();
  const hasVase = item.vase && item.vase.preset && item.vase.preset !== 'none';

  // Default shelf display always shows a vase (falls back to sleek ceramic pitcher if none saved)
  const useVase = displayMode === 'vase';
  const showWrap = displayMode === 'wrap';

  const vaseCfg = hasVase
    ? item.vase
    : { preset: 'ceramic_round', neck: 0.44, belly: 0.84, height: 0.56, materialId: 'milk_ceramic' };

  let vaseObj = null;
  if (useVase) {
    vaseObj = buildVase(vaseCfg);
  }

  const bouquetScale = 0.76;
  let bouquetObj = null;

  if (vaseObj && vaseObj.group) {
    // Use the vase's EXACT physical minimum inner neck radius & height so stems NEVER clip even at 0% neck + 100% belly!
    const bouquetY = vaseObj.topY + 0.30;
    const pinchWorldY = vaseObj.neckY ?? (vaseObj.topY * 0.82);
    const localNeckY = (pinchWorldY - bouquetY) / bouquetScale;
    const localRimY = (vaseObj.topY - 0.02 - bouquetY) / bouquetScale;
    const localBottomY = (0.18 - bouquetY) / bouquetScale;
    const localNeckR = vaseObj.neckRadius / bouquetScale;
    const localRimR = (vaseObj.rimRadius ?? vaseObj.neckRadius) / bouquetScale;

    bouquetObj = buildBouquetFromConfig(item, {
      showWrap: false,
      neckPinchY: localNeckY,
      neckPinchRadius: localNeckR * 0.86,
      collarY: localRimY,
      collarRadius: localRimR * 0.90,
      stemBottomY: localBottomY,
    });

    vaseObj.group.position.y = 0;
    unit.add(vaseObj.group);

    // NO rigid pendulum hinge! Stems stay physically rooted inside the vase;
    // organic per-flower rustling happens smoothly above the vase rim in GPU vertex shader!
    bouquetObj.group.scale.setScalar(bouquetScale);
    bouquetObj.group.position.y = bouquetY;
    unit.add(bouquetObj.group);

    // Grounded soft contact shadow right at y = 0.012
    const assets = getShelfAssets();
    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(2.35, 2.35),
      new THREE.MeshBasicMaterial({
        map: assets.shadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.85,
      })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.012;
    unit.add(shadow);
  } else {
    bouquetObj = buildBouquetFromConfig(item, { showWrap });
    bouquetObj.group.position.y = 2.05;
    unit.add(bouquetObj.group);
  }

  return unit;
}

// ================= COMPLETE 3D COLLECTOR'S SHELF SCENE BUILDER =================
export const SLOT_SPACING = 3.95;

export function buildCollectorShelf(items) {
  const assets = getShelfAssets();
  const root = new THREE.Group();
  const hitTargets = []; // Invisible raycast hit cylinders for effortless tapping on mobile & desktop!
  const slotMeta = [];   // { id, x, isAddSlot }

  const totalSlots = items.length + 1; // N bouquets + 1 inviting "+ next bouquet" slot!
  const shelfWidth = Math.max(10.5, totalSlots * SLOT_SPACING + 2.8);
  const shelfDepth = 2.65;
  const shelfThickness = 0.28;
  const shelfTopY = 0;

  // Center slots nicely along the wooden shelf
  const startX = -((totalSlots - 1) * SLOT_SPACING) * 0.5;

  // 1. Floating Smoked Walnut Wooden Shelf Plank
  const plankGeo = new THREE.BoxGeometry(shelfWidth, shelfThickness, shelfDepth);
  const plankMat = new THREE.MeshPhysicalMaterial({
    map: assets.woodTex,
    roughness: 0.48,
    metalness: 0.04,
    clearcoat: 0.22,
    clearcoatRoughness: 0.38,
  });
  const plank = new THREE.Mesh(plankGeo, plankMat);
  plank.position.set(0, shelfTopY - shelfThickness * 0.5, 0);
  plank.receiveShadow = true;
  plank.castShadow = true;
  root.add(plank);

  // Thin warm antique-brass inlay strip running along the front edge of the shelf
  const trim = new THREE.Mesh(
    new THREE.BoxGeometry(shelfWidth - 0.04, 0.022, 0.025),
    new THREE.MeshStandardMaterial({ color: '#b89472', roughness: 0.36, metalness: 0.72 })
  );
  trim.position.set(0, shelfTopY - 0.022, shelfDepth * 0.5 + 0.004);
  root.add(trim);

  // Minimalist dark bronze underside brackets
  const bracketMat = new THREE.MeshStandardMaterial({ color: '#1b1716', roughness: 0.55, metalness: 0.5 });
  const bracketCount = Math.max(2, Math.min(5, Math.ceil(shelfWidth / 6)));
  for (let i = 0; i < bracketCount; i++) {
    const bx = -shelfWidth * 0.36 + (i / Math.max(1, bracketCount - 1)) * (shelfWidth * 0.72);
    const br = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.52, shelfDepth * 0.72), bracketMat);
    br.position.set(bx, shelfTopY - shelfThickness - 0.24, -0.25);
    root.add(br);
  }

  // 2. Soft Architectural Plaster Gallery Wall behind the shelf
  const wallWidth = Math.max(32, shelfWidth + 18);
  const wall = new THREE.Mesh(
    new THREE.PlaneGeometry(wallWidth, 24),
    new THREE.MeshStandardMaterial({
      map: assets.wallTex,
      roughness: 0.92,
      metalness: 0.0,
    })
  );
  wall.position.set(0, 3.5, -shelfDepth * 0.5 - 0.05);
  wall.receiveShadow = true;
  root.add(wall);

  // Subtle recessed architectural gallery molding / horizon line on the wall
  const molding = new THREE.Mesh(
    new THREE.BoxGeometry(wallWidth, 0.035, 0.04),
    new THREE.MeshStandardMaterial({ color: '#241f22', roughness: 0.85 })
  );
  molding.position.set(0, 4.95, -shelfDepth * 0.5 - 0.02);
  root.add(molding);

  // 3. Place each collected bouquet in its vase along the shelf + engraved plaque!
  items.forEach((item, idx) => {
    const x = startX + idx * SLOT_SPACING;
    const slotGroup = new THREE.Group();
    slotGroup.position.set(x, shelfTopY, 0.05);

    const arrangement = buildBouquetInVaseUnit(item, { displayMode: 'vase' });
    slotGroup.add(arrangement);

    // Subtle soft warm wall-halo behind each bouquet (gallery spotlight pool!)
    const halo = new THREE.Mesh(
      new THREE.PlaneGeometry(4.6, 5.2),
      new THREE.MeshBasicMaterial({
        map: createSpotlightHaloTexture(),
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    halo.position.set(0, 2.65, -shelfDepth * 0.5 + 0.02);
    slotGroup.add(halo);

    // Engraved museum plaque on front wood bevel of the shelf
    const plaqueTex = createPlaqueTexture(item.number, item.subtitle || '');
    const plaque = new THREE.Mesh(
      new THREE.PlaneGeometry(1.75, 0.38),
      new THREE.MeshStandardMaterial({
        map: plaqueTex,
        roughness: 0.42,
        metalness: 0.25,
      })
    );
    plaque.position.set(0, -shelfThickness * 0.52, shelfDepth * 0.5 + 0.012);
    slotGroup.add(plaque);

    // Invisible generous hit target for easy clicking/tapping on the 3D bouquet!
    const hitMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(1.65, 1.35, 4.4, 12),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hitMesh.position.set(0, 2.2, 0);
    hitMesh.userData = { slotType: 'bouquet', id: item.id, x, index: idx };
    slotGroup.add(hitMesh);
    hitTargets.push(hitMesh);

    root.add(slotGroup);
    slotMeta.push({
      id: item.id,
      x,
      isAddSlot: false,
      group: slotGroup,
    });
  });

  // 4. Inviting "+ next bouquet" pedestal at the right end of the shelf!
  const addX = startX + items.length * SLOT_SPACING;
  const addGroup = new THREE.Group();
  addGroup.position.set(addX, shelfTopY, 0.05);

  const ring = new THREE.Mesh(
    new THREE.PlaneGeometry(1.95, 1.95),
    new THREE.MeshBasicMaterial({
      map: assets.addTex,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.02;
  addGroup.add(ring);

  // Subtle floating upright translucent silhouette hint above the + pedestal
  const addPlaqueTex = createPlaqueTexture(`№${items.length + 1}`, 'добавить');
  const addPlaque = new THREE.Mesh(
    new THREE.PlaneGeometry(1.75, 0.38),
    new THREE.MeshStandardMaterial({
      map: addPlaqueTex,
      roughness: 0.45,
      metalness: 0.2,
    })
  );
  addPlaque.position.set(0, -shelfThickness * 0.52, shelfDepth * 0.5 + 0.012);
  addGroup.add(addPlaque);

  const addHit = new THREE.Mesh(
    new THREE.CylinderGeometry(1.45, 1.45, 3.6, 12),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  addHit.position.set(0, 1.8, 0);
  addHit.userData = { slotType: 'add', x: addX };
  addGroup.add(addHit);
  hitTargets.push(addHit);

  root.add(addGroup);
  slotMeta.push({ id: '__add__', x: addX, isAddSlot: true, group: addGroup, ringMesh: ring });

  return {
    group: root,
    hitTargets,
    slotMeta,
    minX: startX,
    maxX: addX,
    shelfWidth,
  };
}

let _cachedHaloTex = null;
function createSpotlightHaloTexture() {
  if (_cachedHaloTex) return _cachedHaloTex;
  const s = 256;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(s / 2, s * 0.42, 10, s / 2, s * 0.5, s * 0.5);
  g.addColorStop(0, 'rgba(255, 224, 198, 0.55)');
  g.addColorStop(0.5, 'rgba(241, 182, 197, 0.16)');
  g.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);
  _cachedHaloTex = new THREE.CanvasTexture(c);
  return _cachedHaloTex;
}

// Atmospheric floating warm golden dust motes in gallery light
export function buildDustMotes(count = 65, spreadX = 18) {
  const positions = new Float32Array(count * 3);
  const phases = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    positions[i * 3] = (Math.random() - 0.5) * spreadX;
    positions[i * 3 + 1] = 0.3 + Math.random() * 5.2;
    positions[i * 3 + 2] = -0.8 + Math.random() * 3.0;
    phases[i] = Math.random() * Math.PI * 2;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

  // Soft glowing circular mote sprite
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 32;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(16, 16, 1, 16, 16, 15);
  g.addColorStop(0, 'rgba(255, 236, 220, 0.9)');
  g.addColorStop(0.5, 'rgba(245, 200, 210, 0.35)');
  g.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 32, 32);
  const sprite = new THREE.CanvasTexture(c);

  const mat = new THREE.PointsMaterial({
    size: 0.085,
    map: sprite,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const points = new THREE.Points(geo, mat);
  points.userData = { phases, basePos: positions.slice() };
  return points;
}
