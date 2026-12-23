import * as THREE from 'three';
import {
  COLOR_PALETTES,
  WRAP_STYLES,
  RIBBON_COLORS,
  VASE_PRESETS,
  VASE_MATERIALS,
  buildVase,
} from './flowers3d.js';
import { FLOWER_CATALOG, buildBouquetFromConfig } from './presets.js';
import { AsciiRenderer } from './asciiRenderer.js';
import { renderInstaxCanvas, downloadOrShareInstax } from './instax.js';
import { GalleryStore } from './storage.js';

/* ================= STATE ================= */
const store = new GalleryStore();

const appState = {
  renderMode: 'ascii', // 'ascii' | '3d'
  asciiDensity: 'medium', // 'coarse' | 'medium' | 'fine'
  viewMode: 'bouquet', // 'bouquet' | 'both'
  showWrap: true,
  autoSpin: true,
  activeGalleryId: 'official-1',

  // Working bouquet config (cloned from active gallery item or customized)
  bouquet: structuredClone(store.getAll()[0]),

  // Working vase config
  vase: {
    preset: 'none',
    neck: 0.42,
    belly: 0.85,
    height: 0.52,
    materialId: 'milk_ceramic',
  },

  // Instax modal config
  instaxFrame: 'white',
  instaxCaption: '',
  instaxDate: true,
};

/* ================= THREE.JS SCENE SETUP ================= */
const stageEl = document.getElementById('stage');
const webglCanvas = document.getElementById('webglCanvas');

const webglRenderer = new THREE.WebGLRenderer({
  canvas: webglCanvas,
  antialias: true,
  alpha: true,
  powerPreference: 'high-performance',
  preserveDrawingBuffer: true, // Needed for PNG export capture
});
webglRenderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
webglRenderer.toneMapping = THREE.ACESFilmicToneMapping;
webglRenderer.toneMappingExposure = 1.15;

const scene = new THREE.Scene();

const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 60);
camera.position.set(0, 2.8, 8.8);
camera.lookAt(0, 0.05, 0);

// Sculptural high-contrast studio lighting (silky petals + crisp 3D depth on blooms & vases!)
const hemiLight = new THREE.HemisphereLight(0xfffaf6, 0x735262, 0.78);
scene.add(hemiLight);

const keyLight = new THREE.DirectionalLight(0xfff7f0, 1.55);
keyLight.position.set(4.5, 7.5, 5.2);
scene.add(keyLight);

const fillLight = new THREE.DirectionalLight(0xffdce9, 0.45);
fillLight.position.set(-5.2, 2.2, 3.2);
scene.add(fillLight);

const rimLight = new THREE.DirectionalLight(0xfff0e4, 0.98);
rimLight.position.set(0.4, 5.2, -5.8);
scene.add(rimLight);

// Pivot group rotated by drag + auto-spin
const pivot = new THREE.Group();
scene.add(pivot);

let currentArrangement = new THREE.Group();
pivot.add(currentArrangement);

const asciiRenderer = new AsciiRenderer();

/* ================= REBUILD 3D ARRANGEMENT ================= */
function disposeObject3D(obj) {
  obj.traverse((child) => {
    if (child.isMesh) {
      if (child.geometry && !child.geometry.userData?.shared) {
        child.geometry.dispose();
      }
      if (child.material) {
        const mats = Array.isArray(child.material) ? child.material : [child.material];
        mats.forEach((m) => {
          if (!m.userData?.shared) m.dispose();
        });
      }
    }
  });
}

function rebuildScene({ refitCamera = true } = {}) {
  pivot.remove(currentArrangement);
  disposeObject3D(currentArrangement);
  currentArrangement = new THREE.Group();

  // If no vase is selected, never stay stuck on vase-only view
  if (appState.vase.preset === 'none' && appState.viewMode === 'vase') {
    appState.viewMode = 'both';
  }

  const hasVase = appState.vase.preset !== 'none';
  const wantBouquet = appState.viewMode === 'both' || appState.viewMode === 'bouquet';
  const wantVase = hasVase && (appState.viewMode === 'both' || appState.viewMode === 'vase');

  let vaseObj = null;
  if (wantVase) {
    vaseObj = buildVase({
      preset: appState.vase.preset,
      neck: appState.vase.neck,
      belly: appState.vase.belly,
      height: appState.vase.height,
      materialId: appState.vase.materialId,
    });
  }

  let bouquetObj = null;
  if (wantBouquet) {
    bouquetObj = buildBouquetFromConfig(appState.bouquet, {
      showWrap: appState.showWrap,
    });
  }

  // Position vase & bouquet harmoniously so stems drop inside vase neck!
  if (bouquetObj && vaseObj && vaseObj.group) {
    const vaseBaseY = -2.15;
    vaseObj.group.position.y = vaseBaseY;
    currentArrangement.add(vaseObj.group);

    const rimY = vaseBaseY + vaseObj.topY;
    const bouquetY = appState.showWrap ? rimY + 0.85 : rimY + 0.42;
    bouquetObj.group.position.y = bouquetY;
    bouquetObj.group.scale.setScalar(0.88);
    currentArrangement.add(bouquetObj.group);
  } else if (bouquetObj) {
    bouquetObj.group.position.y = 0.25;
    currentArrangement.add(bouquetObj.group);
  } else if (vaseObj && vaseObj.group) {
    vaseObj.group.position.y = -vaseObj.totalHeight * 0.45;
    vaseObj.group.scale.setScalar(1.22);
    currentArrangement.add(vaseObj.group);
  }

  // Center & smoothly auto-fit camera distance
  const box = new THREE.Box3().setFromObject(currentArrangement);
  if (!box.isEmpty()) {
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    if (Number.isFinite(center.y)) {
      currentArrangement.position.x -= center.x;
      currentArrangement.position.y -= center.y;
      currentArrangement.position.z -= center.z;
    }
    const vFov = (camera.fov * Math.PI) / 180;
    const hFov = 2 * Math.atan(Math.tan(vFov * 0.5) * Math.max(0.45, camera.aspect));
    const distV = (Math.max(size.y, 2.4) * 0.5) / Math.tan(vFov * 0.5);
    const distH = (Math.max(size.x, 2.2) * 0.5) / Math.tan(hFov * 0.5);
    const fitDist = Math.max(distV, distH) * 1.32;
    if (Number.isFinite(fitDist)) {
      const clamped = THREE.MathUtils.clamp(fitDist, 6.2, 14.5);
      if (refitCamera || clamped > zoomDist + 0.55) {
        zoomDist = clamped;
      }
    }
  }

  pivot.add(currentArrangement);
  syncStageControls();
  updateStageBadge();
}

function syncStageControls() {
  const viewSegment = document.getElementById('viewSegment');
  const activeMode = (appState.viewMode === 'both' && appState.vase.preset !== 'none') ? 'both' : 'bouquet';
  viewSegment.querySelectorAll('.seg-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.view === activeMode);
  });

  wrapToggleBtn.classList.remove('hidden');
  wrapToggleBtn.classList.toggle('active', appState.showWrap && appState.bouquet.wrap !== 'none');
}

function updateStageBadge() {
  const titleEl = document.getElementById('activeTitle');
  const subEl = document.getElementById('activeSub');
  if (appState.viewMode === 'vase' && appState.vase.preset !== 'none') {
    const vp = VASE_PRESETS[appState.vase.preset];
    const vm = VASE_MATERIALS[appState.vase.materialId];
    titleEl.textContent = vp ? vp.name : 'Ваза';
    subEl.textContent = vm ? vm.name.toLowerCase() : '';
  } else {
    titleEl.textContent = appState.bouquet.number || store.nextNumberLabel();
    subEl.textContent = appState.bouquet.subtitle || (appState.bouquet.official ? '' : buildAutoSubtitle(appState.bouquet.counts));
  }
}

function buildAutoSubtitle(counts) {
  if (!counts) return 'кастомный букет';
  const names = FLOWER_CATALOG
    .filter((f) => (counts[f.id] || 0) > 0)
    .slice(0, 3)
    .map((f) => f.name.toLowerCase());
  return names.join(' · ') || 'кастомный букет';
}

/* ================= INTERACTIVE CAMERA ORBIT (TOUCH + MOUSE) ================= */
let rotY = 0.0;
let rotX = 0.08;
let velY = 0;
let velX = 0;
let zoomDist = 9.0;
let isDragging = false;
let lastX = 0;
let lastY = 0;
let pinchStartDist = 0;
let pinchStartZoom = 9.0;
const activePointers = new Map();

stageEl.addEventListener('pointerdown', (e) => {
  if (e.target.closest('button')) return;
  activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  stageEl.setPointerCapture(e.pointerId);

  if (activePointers.size === 1) {
    isDragging = true;
    lastX = e.clientX;
    lastY = e.clientY;
    velX = 0;
    velY = 0;
  } else if (activePointers.size === 2) {
    isDragging = false;
    const pts = Array.from(activePointers.values());
    pinchStartDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    pinchStartZoom = zoomDist;
  }
});

stageEl.addEventListener('pointermove', (e) => {
  if (!activePointers.has(e.pointerId)) return;
  activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

  if (activePointers.size === 2) {
    const pts = Array.from(activePointers.values());
    const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    if (pinchStartDist > 0) {
      zoomDist = THREE.MathUtils.clamp(pinchStartZoom * (pinchStartDist / dist), 4.2, 22.0);
    }
    return;
  }

  if (!isDragging) return;
  const dx = e.clientX - lastX;
  const dy = e.clientY - lastY;
  lastX = e.clientX;
  lastY = e.clientY;

  velY = dx * 0.0095;
  velX = dy * 0.0065;
  rotY += velY;
  rotX = THREE.MathUtils.clamp(rotX + velX, -0.55, 0.95);
});

function releasePointer(e) {
  activePointers.delete(e.pointerId);
  if (activePointers.size === 0) isDragging = false;
}
stageEl.addEventListener('pointerup', releasePointer);
stageEl.addEventListener('pointercancel', releasePointer);

stageEl.addEventListener('wheel', (e) => {
  e.preventDefault();
  zoomDist = THREE.MathUtils.clamp(zoomDist + e.deltaY * 0.005, 4.2, 22.0);
}, { passive: false });

/* ================= RESIZE & RENDER LOOP ================= */
function handleResize() {
  const rect = stageEl.getBoundingClientRect();
  const w = Math.max(120, rect.width);
  const h = Math.max(120, rect.height);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  webglRenderer.setSize(w, h, false);
  asciiRenderer.resize(w, h);
}
window.addEventListener('resize', handleResize);
new ResizeObserver(handleResize).observe(stageEl);

const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, clock.getDelta());
  const elapsed = clock.elapsedTime;

  if (!isDragging) {
    rotY += velY;
    rotX = THREE.MathUtils.clamp(rotX + velX, -0.55, 0.95);
    velY *= 0.92;
    velX *= 0.92;
    if (appState.autoSpin) {
      rotY += dt * 0.42;
    }
  }

  pivot.rotation.y = rotY;
  pivot.rotation.x = rotX;

  // Subtle floating breath
  pivot.position.y = Math.sin(elapsed * 1.4) * 0.04;

  camera.position.z = THREE.MathUtils.lerp(camera.position.z, zoomDist, 0.14);
  camera.position.y = THREE.MathUtils.lerp(camera.position.y, zoomDist * 0.34, 0.14);
  camera.lookAt(0, 0.05, 0);

  if (appState.renderMode === 'ascii') {
    asciiRenderer.render(webglRenderer, scene, camera, elapsed);
  } else {
    webglRenderer.setClearColor(0x0c0b0d, 0);
    webglRenderer.render(scene, camera);
  }
}

/* ================= UI RENDERING & BINDINGS ================= */
const toastEl = document.getElementById('toast');
function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  clearTimeout(window.__t);
  window.__t = setTimeout(() => toastEl.classList.remove('show'), 2200);
}

// Top render mode switcher (ASCII / Soft 3D)
const densityBtn = document.getElementById('densityBtn');
const densityLabel = document.getElementById('densityLabel');
document.querySelectorAll('.mode-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.mode-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    appState.renderMode = btn.dataset.render;
    densityBtn.classList.toggle('hidden', appState.renderMode !== 'ascii');
  });
});

// ASCII density cycler
const DENSITIES = [
  { key: 'coarse', label: 'S', name: 'крупные символы' },
  { key: 'medium', label: 'M', name: 'средняя детализация' },
  { key: 'fine', label: 'L', name: 'чёткий ASCII' },
];
let densIdx = 1;
densityBtn.addEventListener('click', () => {
  densIdx = (densIdx + 1) % DENSITIES.length;
  const d = DENSITIES[densIdx];
  appState.asciiDensity = d.key;
  densityLabel.textContent = d.label;
  asciiRenderer.setDensity(d.key);
  showToast(`ASCII: ${d.name}`);
});

// Stage quick pills
const wrapToggleBtn = document.getElementById('wrapToggleBtn');
let lastActiveWrap = 'vellum';
wrapToggleBtn.addEventListener('click', () => {
  if (appState.showWrap && appState.bouquet.wrap !== 'none') {
    lastActiveWrap = appState.bouquet.wrap;
    appState.showWrap = false;
  } else {
    appState.showWrap = true;
    if (!appState.bouquet.wrap || appState.bouquet.wrap === 'none') {
      appState.bouquet.wrap = lastActiveWrap || 'vellum';
      syncBuilderUI();
    }
  }
  rebuildScene({ refitCamera: false });
});

// Prevent double-tap zoom inside dock on iOS Safari
document.getElementById('dock').addEventListener('dblclick', (e) => {
  e.preventDefault();
});

const spinToggleBtn = document.getElementById('spinToggleBtn');
spinToggleBtn.addEventListener('click', () => {
  appState.autoSpin = !appState.autoSpin;
  spinToggleBtn.classList.toggle('active', appState.autoSpin);
});

function pickRandomVase() {
  const presetKeys = Object.keys(VASE_PRESETS).filter((k) => k !== 'none');
  const matKeys = Object.keys(VASE_MATERIALS);
  const key = presetKeys[Math.floor(Math.random() * presetKeys.length)];
  const vp = VASE_PRESETS[key];
  appState.vase.preset = key;
  appState.vase.neck = vp.neck;
  appState.vase.belly = vp.belly;
  appState.vase.height = vp.height;
  appState.vase.materialId = matKeys[Math.floor(Math.random() * matKeys.length)];
  syncVaseUI();
}

document.querySelectorAll('#viewSegment .seg-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const mode = btn.dataset.view;
    if (mode === 'both') {
      pickRandomVase();
      appState.viewMode = 'both';
      switchDockTab('vase');
    } else {
      appState.viewMode = 'bouquet';
    }
    rebuildScene();
  });
});

// Dock tabs
document.querySelectorAll('.tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
    document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById(`panel-${btn.dataset.tab}`).classList.add('active');
  });
});

/* ---- TAB 1: GALLERY ---- */
const galleryStrip = document.getElementById('galleryStrip');
const saveBouquetBtn = document.getElementById('saveBouquetBtn');

function renderGallery() {
  const items = store.getAll();
  galleryStrip.innerHTML = '';
  saveBouquetBtn.textContent = `Сохранить как ${store.nextNumberLabel()}`;

  items.forEach((item) => {
    const card = document.createElement('div');
    card.className = 'gal-card' + (item.id === appState.activeGalleryId ? ' active' : '');
    const subText = item.subtitle || (item.official ? '' : buildAutoSubtitle(item.counts));
    card.innerHTML = `
      <div class="gal-num">
        <span>${item.number}</span>
      </div>
      ${subText ? `<div class="gal-sub">${subText}</div>` : ''}
      <div class="gal-admin-btns">
        <button type="button" class="gal-mini-act ren">имя</button>
        <button type="button" class="gal-mini-act del">удалить</button>
      </div>
    `;

    card.addEventListener('click', (e) => {
      if (e.target.closest('.gal-mini-act')) return;
      appState.activeGalleryId = item.id;
      appState.bouquet = structuredClone(item);
      if (item.vase) {
        appState.vase = { ...appState.vase, ...item.vase };
        syncVaseUI();
      }
      if (appState.viewMode === 'vase') {
        appState.viewMode = 'both';
        document.querySelectorAll('#viewSegment .seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.view === 'both'));
      }
      syncBuilderUI();
      renderGallery();
      rebuildScene();
    });

    card.querySelector('.ren').addEventListener('click', (e) => {
      e.stopPropagation();
      const next = prompt('Новое название / номер:', item.number);
      if (next && store.renameBouquet(item.id, next)) {
        if (appState.activeGalleryId === item.id) appState.bouquet.number = next.trim();
        renderGallery();
        updateStageBadge();
        showToast('Переименовано');
      }
    });

    card.querySelector('.del').addEventListener('click', (e) => {
      e.stopPropagation();
      if (item.official && !confirm(`Точно удалить официальный букет ${item.number}?`)) return;
      if (store.deleteBouquet(item.id)) {
        const all = store.getAll();
        if (appState.activeGalleryId === item.id && all.length) {
          appState.activeGalleryId = all[0].id;
          appState.bouquet = structuredClone(all[0]);
          syncBuilderUI();
          rebuildScene();
        }
        renderGallery();
        showToast('Удалено');
      }
    });

    galleryStrip.appendChild(card);
  });

  // "+" quick-create card right next to №1, №2...
  const addCard = document.createElement('button');
  addCard.type = 'button';
  addCard.className = 'gal-card gal-add-card';
  addCard.title = 'Собрать новый букет';
  addCard.setAttribute('aria-label', 'Собрать новый букет');
  addCard.textContent = '+';
  addCard.addEventListener('click', () => {
    generateRandomBouquet();
    switchDockTab('builder');
  });
  galleryStrip.appendChild(addCard);
}

function switchDockTab(tabKey) {
  document.querySelectorAll('.tab-btn').forEach((b) => b.classList.toggle('active', b.dataset.tab === tabKey));
  document.querySelectorAll('.tab-panel').forEach((p) => p.classList.toggle('active', p.id === `panel-${tabKey}`));
}

function startFreshCustomBouquet() {
  appState.activeGalleryId = null;
  appState.bouquet = {
    id: null,
    number: store.nextNumberLabel() + ' (черновик)',
    official: false,
    presetType: null,
    subtitle: '',
    wrap: 'vellum',
    ribbon: '#ecc0ce',
    palette: 'blush',
    seed: Math.floor(Math.random() * 99999),
    counts: { ranunculus: 4, peony: 2, matthiola: 2 },
  };
  appState.bouquet.subtitle = buildAutoSubtitle(appState.bouquet.counts);
  appState.showWrap = true;
  wrapToggleBtn.classList.add('active');
  if (appState.viewMode === 'vase') {
    appState.viewMode = 'both';
    document.querySelectorAll('#viewSegment .seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.view === 'both'));
  }
  renderGallery();
  syncBuilderUI();
  rebuildScene();
}

function generateRandomBouquet() {
  const mainPool = ['peony_rose', 'ranunculus', 'peony', 'tulip', 'daisy', 'hydrangea'];
  const accentPool = ['matthiola', 'eucalyptus'];
  const palettes = [...Object.keys(COLOR_PALETTES), 'mix'];
  const wraps = Object.keys(WRAP_STYLES);

  // Shuffle main pool and pick 2-3 harmonious flower varieties
  const shuffled = [...mainPool].sort(() => Math.random() - 0.5);
  const pickCount = 2 + Math.floor(Math.random() * 2); // 2 or 3
  const counts = {};

  for (let i = 0; i < pickCount; i++) {
    const fl = shuffled[i];
    const qty = fl === 'hydrangea' ? (2 + Math.floor(Math.random() * 3)) : (3 + Math.floor(Math.random() * 5));
    counts[fl] = qty;
  }

  // 75% chance to add delicate Matthiola or Eucalyptus accent
  if (Math.random() < 0.78) {
    const acc = accentPool[Math.floor(Math.random() * accentPool.length)];
    counts[acc] = 2 + Math.floor(Math.random() * 3);
  }

  const pal = palettes[Math.floor(Math.random() * palettes.length)];
  const wrap = wraps[Math.floor(Math.random() * wraps.length)];
  const ribbonObj = RIBBON_COLORS[Math.floor(Math.random() * RIBBON_COLORS.length)];

  appState.activeGalleryId = null;
  appState.bouquet = {
    id: null,
    number: store.nextNumberLabel(),
    official: false,
    presetType: null,
    subtitle: buildAutoSubtitle(counts),
    wrap,
    ribbon: ribbonObj.hex,
    palette: pal,
    seed: Math.floor(Math.random() * 99999),
    counts,
  };
  appState.showWrap = wrap !== 'none';
  wrapToggleBtn.classList.toggle('active', appState.showWrap);
  if (appState.viewMode === 'vase') {
    appState.viewMode = 'both';
    document.querySelectorAll('#viewSegment .seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.view === 'both'));
  }
  renderGallery();
  syncBuilderUI();
  rebuildScene();
}

/* ---- TAB 2: CUSTOM BOUQUET BUILDER ---- */
const flowerGrid = document.getElementById('flowerGrid');
const flowerTotalHint = document.getElementById('flowerTotalHint');
const paletteRow = document.getElementById('paletteRow');
const wrapRow = document.getElementById('wrapRow');
const ribbonRow = document.getElementById('ribbonRow');

function ensureCustomMode() {
  // Detach from official handcrafted preset layout as soon as user edits flowers/palette
  if (appState.bouquet.presetType || appState.bouquet.official) {
    appState.bouquet.presetType = null;
    appState.bouquet.official = false;
    appState.bouquet.number = store.nextNumberLabel();
    appState.bouquet.subtitle = buildAutoSubtitle(appState.bouquet.counts);
    appState.activeGalleryId = null;
    renderGallery();
  }
}

let flowerRowsInitialized = false;

function initFlowerRows() {
  if (flowerRowsInitialized) return;
  flowerRowsInitialized = true;
  flowerGrid.innerHTML = '';

  FLOWER_CATALOG.forEach((fl) => {
    const row = document.createElement('div');
    row.className = 'fl-row';
    row.dataset.flowerId = fl.id;
    row.innerHTML = `
      <span class="fl-name">${fl.icon} ${fl.name}</span>
      <span class="fl-stepper">
        <button type="button" class="step-btn" data-d="-1">−</button>
        <span class="step-val">0</span>
        <button type="button" class="step-btn" data-d="1">+</button>
      </span>
    `;
    row.querySelectorAll('.step-btn').forEach((sb) => {
      sb.addEventListener('click', (e) => {
        e.preventDefault();
        ensureCustomMode();
        const next = Math.max(0, Math.min(20, (appState.bouquet.counts[fl.id] || 0) + Number(sb.dataset.d)));
        appState.bouquet.counts[fl.id] = next;
        appState.bouquet.subtitle = buildAutoSubtitle(appState.bouquet.counts);
        syncBuilderUI();
        rebuildScene({ refitCamera: false });
      });
    });
    flowerGrid.appendChild(row);
  });
}

function syncBuilderUI() {
  initFlowerRows();
  const counts = appState.bouquet.counts || {};
  let total = 0;

  FLOWER_CATALOG.forEach((fl) => {
    const qty = counts[fl.id] || 0;
    total += qty;
    const row = flowerGrid.querySelector(`[data-flower-id="${fl.id}"]`);
    if (row) {
      row.classList.toggle('has', qty > 0);
      const valEl = row.querySelector('.step-val');
      if (valEl) valEl.textContent = String(qty);
    }
  });
  flowerTotalHint.textContent = `${total} шт.`;

  // Palettes
  paletteRow.innerHTML = '';
  const allPals = [...Object.entries(COLOR_PALETTES), ['mix', { name: 'Микс', main: 'linear-gradient(135deg,#f6c7d0,#f7de8a,#cbb8ea)' }]];
  allPals.forEach(([key, pal]) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'swatch' + (appState.bouquet.palette === key ? ' active' : '');
    btn.innerHTML = `<span class="swatch-dot" style="background:${pal.main}"></span><span>${pal.name}</span>`;
    btn.addEventListener('click', () => {
      ensureCustomMode();
      appState.bouquet.palette = key;
      syncBuilderUI();
      rebuildScene();
    });
    paletteRow.appendChild(btn);
  });

  // Wraps
  wrapRow.innerHTML = '';
  Object.entries(WRAP_STYLES).forEach(([key, w]) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'chip' + (appState.bouquet.wrap === key ? ' active' : '');
    btn.textContent = w.name;
    btn.addEventListener('click', () => {
      appState.bouquet.wrap = key;
      appState.showWrap = key !== 'none';
      wrapToggleBtn.classList.toggle('active', appState.showWrap);
      syncBuilderUI();
      rebuildScene();
    });
    wrapRow.appendChild(btn);
  });

  // Ribbons
  ribbonRow.innerHTML = '';
  RIBBON_COLORS.forEach((rb) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'swatch' + (appState.bouquet.ribbon === rb.hex ? ' active' : '');
    btn.innerHTML = `<span class="swatch-dot" style="background:${rb.hex}"></span><span>${rb.name}</span>`;
    btn.addEventListener('click', () => {
      appState.bouquet.ribbon = rb.hex;
      syncBuilderUI();
      rebuildScene();
    });
    ribbonRow.appendChild(btn);
  });
}

document.getElementById('shuffleBtn').addEventListener('click', () => {
  ensureCustomMode();
  appState.bouquet.seed = Math.floor(Math.random() * 99999);
  rebuildScene();
});

document.getElementById('randomBtn').addEventListener('click', () => {
  generateRandomBouquet();
});

saveBouquetBtn.addEventListener('click', () => {
  const cfg = structuredClone(appState.bouquet);
  cfg.subtitle = buildAutoSubtitle(cfg.counts);
  cfg.vase = { ...appState.vase };
  const saved = store.addBouquet(cfg, { official: false });
  appState.activeGalleryId = saved.id;
  appState.bouquet = structuredClone(saved);
  renderGallery();
  updateStageBadge();
  showToast(`Сохранено в галерею как ${saved.number}`);
});

/* ---- TAB 3: VASE BUILDER ---- */
const vasePresetRow = document.getElementById('vasePresetRow');
const vaseMatRow = document.getElementById('vaseMatRow');
const vaseSlidersWrap = document.getElementById('vaseSlidersWrap');
const slNeck = document.getElementById('vaseNeck');
const slBelly = document.getElementById('vaseBelly');
const slHeight = document.getElementById('vaseHeight');

function syncVaseUI() {
  vasePresetRow.innerHTML = '';
  Object.entries(VASE_PRESETS).forEach(([key, vp]) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'chip' + (appState.vase.preset === key ? ' active' : '');
    btn.textContent = vp.name;
    btn.addEventListener('click', () => {
      appState.vase.preset = key;
      if (key !== 'none') {
        appState.vase.neck = vp.neck;
        appState.vase.belly = vp.belly;
        appState.vase.height = vp.height;
        appState.viewMode = 'both';
      } else {
        appState.viewMode = 'bouquet';
      }
      syncVaseUI();
      rebuildScene();
    });
    vasePresetRow.appendChild(btn);
  });

  vaseSlidersWrap.style.opacity = appState.vase.preset === 'none' ? '0.35' : '1';
  vaseSlidersWrap.style.pointerEvents = appState.vase.preset === 'none' ? 'none' : 'auto';
  slNeck.value = Math.round(appState.vase.neck * 100);
  slBelly.value = Math.round(appState.vase.belly * 100);
  slHeight.value = Math.round(appState.vase.height * 100);

  vaseMatRow.innerHTML = '';
  Object.entries(VASE_MATERIALS).forEach(([key, vm]) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'swatch' + (appState.vase.materialId === key ? ' active' : '');
    btn.innerHTML = `<span class="swatch-dot" style="background:${vm.color}"></span><span>${vm.name}</span>`;
    btn.addEventListener('click', () => {
      appState.vase.materialId = key;
      if (appState.vase.preset === 'none') appState.vase.preset = 'ceramic_round';
      appState.viewMode = 'both';
      syncVaseUI();
      rebuildScene();
    });
    vaseMatRow.appendChild(btn);
  });
}

[
  [slNeck, 'neck'],
  [slBelly, 'belly'],
  [slHeight, 'height'],
].forEach(([el, prop]) => {
  el.addEventListener('input', () => {
    appState.vase[prop] = Number(el.value) / 100;
    rebuildScene();
  });
});

/* ================= INSTAX MODAL ================= */
const instaxModal = document.getElementById('instaxModal');
const instaxPreviewImg = document.getElementById('instaxPreviewImg');
const instaxCaption = document.getElementById('instaxCaption');
const instaxDateCheck = document.getElementById('instaxDateCheck');
const flashOverlay = document.getElementById('flashOverlay');
let lastInstaxCanvas = null;

function refreshInstaxPreview() {
  // Ensure latest frame is drawn to active canvas before capturing
  if (appState.renderMode === '3d') {
    webglRenderer.render(scene, camera);
  } else {
    asciiRenderer.render(webglRenderer, scene, camera, clock.elapsedTime);
  }

  const src = webglCanvas;
  lastInstaxCanvas = renderInstaxCanvas({
    sourceCanvas: src,
    frameId: appState.instaxFrame,
    caption: appState.instaxCaption,
    showDate: appState.instaxDate,
    isAsciiMode: appState.renderMode === 'ascii',
  });
  instaxPreviewImg.src = lastInstaxCanvas.toDataURL('image/png');
}

let captionEditedManually = false;

function defaultExportCaption() {
  if (appState.viewMode === 'vase' && appState.vase.preset !== 'none') {
    const vp = VASE_PRESETS[appState.vase.preset];
    return vp ? vp.name.toLowerCase() : 'ваза';
  }
  const num = appState.bouquet.number || '';
  const sub = appState.bouquet.official ? appState.bouquet.subtitle : '';
  return sub ? `${num} · ${sub}` : num;
}

document.getElementById('instaxOpenBtn').addEventListener('click', () => {
  // Camera shutter flash effect
  flashOverlay.classList.add('flash');
  requestAnimationFrame(() => {
    setTimeout(() => flashOverlay.classList.remove('flash'), 60);
  });

  if (!captionEditedManually) {
    instaxCaption.value = defaultExportCaption();
    appState.instaxCaption = instaxCaption.value;
  }
  refreshInstaxPreview();
  instaxModal.classList.add('open');
});

document.getElementById('instaxCloseBtn').addEventListener('click', () => instaxModal.classList.remove('open'));
instaxModal.addEventListener('click', (e) => {
  if (e.target === instaxModal) instaxModal.classList.remove('open');
});

document.querySelectorAll('#frameRow .chip').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('#frameRow .chip').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    appState.instaxFrame = btn.dataset.frame;
    refreshInstaxPreview();
  });
});

instaxCaption.addEventListener('input', () => {
  captionEditedManually = instaxCaption.value.trim().length > 0;
  appState.instaxCaption = instaxCaption.value;
  refreshInstaxPreview();
});

instaxDateCheck.addEventListener('change', () => {
  appState.instaxDate = instaxDateCheck.checked;
  refreshInstaxPreview();
});

document.getElementById('instaxSaveBtn').addEventListener('click', async () => {
  if (!lastInstaxCanvas) return;
  await downloadOrShareInstax(lastInstaxCanvas, `flora-export-${Date.now()}.png`, false);
  showToast('Сохранено');
});

document.getElementById('instaxShareBtn').addEventListener('click', async () => {
  if (!lastInstaxCanvas) return;
  const res = await downloadOrShareInstax(lastInstaxCanvas, `flora-export-${Date.now()}.png`, true);
  if (res === 'downloaded') showToast('Сохранено');
});

/* ================= HIDDEN ADMIN MODE ================= */
const brandBtn = document.getElementById('brandBtn');
const adminDot = document.getElementById('adminDot');
const adminModal = document.getElementById('adminModal');
const adminPinInput = document.getElementById('adminPinInput');

function syncAdminUI() {
  document.body.classList.toggle('admin-mode', store.isAdmin);
  adminDot.classList.toggle('on', store.isAdmin);
}

let brandTaps = 0;
let brandTapTimer = null;
brandBtn.addEventListener('click', () => {
  if (store.isAdmin) {
    showToast('Режим админа уже активен');
    return;
  }
  brandTaps++;
  clearTimeout(brandTapTimer);
  brandTapTimer = setTimeout(() => { brandTaps = 0; }, 1400);
  if (brandTaps >= 5) {
    brandTaps = 0;
    adminPinInput.value = '';
    adminModal.classList.add('open');
    setTimeout(() => adminPinInput.focus(), 100);
  }
});

document.getElementById('adminModalClose').addEventListener('click', () => adminModal.classList.remove('open'));
document.getElementById('adminPinSubmit').addEventListener('click', () => {
  if (store.verifyPin(adminPinInput.value)) {
    adminModal.classList.remove('open');
    syncAdminUI();
    showToast('Админ-режим включён');
  } else {
    showToast('Неверный PIN');
  }
});

document.getElementById('adminExitBtn').addEventListener('click', () => {
  store.isAdmin = false;
  syncAdminUI();
  showToast('Вышли из админки');
});

document.getElementById('adminSaveOfficialBtn').addEventListener('click', () => {
  const cfg = structuredClone(appState.bouquet);
  cfg.subtitle = buildAutoSubtitle(cfg.counts);
  const saved = store.addBouquet(cfg, { official: true });
  appState.activeGalleryId = saved.id;
  appState.bouquet = structuredClone(saved);
  renderGallery();
  updateStageBadge();
  showToast(`Добавлен официальный ${saved.number}`);
});

document.getElementById('adminExportBtn').addEventListener('click', async () => {
  const json = store.exportJSON();
  try {
    await navigator.clipboard.writeText(json);
    showToast('JSON галереи скопирован в буфер');
  } catch {
    prompt('Скопируй JSON галереи:', json);
  }
});

document.getElementById('adminImportBtn').addEventListener('click', () => {
  const raw = prompt('Вставь JSON галереи:');
  if (!raw) return;
  try {
    store.importJSON(raw);
    appState.activeGalleryId = store.getAll()[0].id;
    appState.bouquet = structuredClone(store.getAll()[0]);
    renderGallery();
    syncBuilderUI();
    rebuildScene();
    showToast('Галерея обновлена');
  } catch {
    showToast('Ошибка формата JSON');
  }
});

document.getElementById('adminResetBtn').addEventListener('click', () => {
  if (!confirm('Сбросить галерею к исходным №1 и №2?')) return;
  store.resetToOfficial();
  appState.activeGalleryId = store.getAll()[0].id;
  appState.bouquet = structuredClone(store.getAll()[0]);
  renderGallery();
  syncBuilderUI();
  rebuildScene();
  showToast('Сброшено к №1 и №2');
});

/* ================= BOOT ================= */
const bootParams = new URLSearchParams(window.location.search);
if (bootParams.get('b') === '2' && store.getAll()[1]) {
  appState.activeGalleryId = store.getAll()[1].id;
  appState.bouquet = structuredClone(store.getAll()[1]);
}
if (bootParams.get('mode') === '3d') {
  appState.renderMode = '3d';
  document.querySelectorAll('.mode-btn').forEach((b) => b.classList.toggle('active', b.dataset.render === '3d'));
  densityBtn.classList.add('hidden');
}
if (bootParams.get('wrap') === '0') {
  appState.showWrap = false;
  wrapToggleBtn.classList.remove('active');
}
if (bootParams.get('spin') === '0') {
  appState.autoSpin = false;
  spinToggleBtn.classList.remove('active');
}

syncAdminUI();
renderGallery();
syncBuilderUI();
syncVaseUI();
handleResize();
rebuildScene();
camera.position.z = zoomDist;
camera.position.y = zoomDist * 0.34;
animate();
store.syncFromRemote().then((updated) => {
  if (updated) {
    renderGallery();
    rebuildScene();
  }
});
