import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  COLOR_PALETTES,
  WRAP_STYLES,
  RIBBON_COLORS,
  VASE_PRESETS,
  VASE_MATERIALS,
  FLOWER_SHADER_UNIFORMS,
} from './flowers3d.js';
import { FLOWER_CATALOG } from './presets.js';
import { buildCollectorShelf, buildBouquetInVaseUnit, buildDustMotes } from './shelf3d.js';
import { AsciiRenderer } from './asciiRenderer.js';
import { renderInstaxCanvas, downloadOrShareInstax } from './instax.js';
import { GalleryStore } from './storage.js';

/* ================= STATE ================= */
const store = new GalleryStore();

const appState = {
  sceneMode: 'shelf',       // 'shelf' | 'closeup'
  renderMode: '3d',         // '3d' | 'ascii'
  asciiDensity: 'medium',   // 'coarse' | 'medium' | 'fine'
  displayMode: 'vase',      // 'vase' | 'wrap' | 'stems' (in closeup mode)
  autoSpin: true,
  activeDrawer: null,       // null | 'builder' | 'vase' | 'memory'

  // Active bouquet (either existing shelf item or unsaved draft when isDraft = true)
  activeId: store.getAll()[0]?.id || null,
  isDraft: false,
  bouquet: structuredClone(store.getAll()[0]),

  // Export Polaroid config
  instaxFrame: 'white',
  instaxCaption: '',
  instaxDate: true,
};

/* ================= THREE.JS STUDIO & GALLERY RENDERER ================= */
const stageEl = document.getElementById('stage');
const webglCanvas = document.getElementById('webglCanvas');

const webglRenderer = new THREE.WebGLRenderer({
  canvas: webglCanvas,
  antialias: true,
  alpha: false,
  powerPreference: 'high-performance',
  preserveDrawingBuffer: true,
});
webglRenderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
webglRenderer.toneMapping = THREE.ACESFilmicToneMapping;
webglRenderer.toneMappingExposure = 1.08;
webglRenderer.shadowMap.enabled = true;
webglRenderer.shadowMap.type = THREE.PCFSoftShadowMap;
// Render static shadow map only on scene rebuilds -> massive 60 FPS GPU win!
webglRenderer.shadowMap.autoUpdate = false;
webglRenderer.shadowMap.needsUpdate = true;

const scene = new THREE.Scene();
scene.background = new THREE.Color('#0e0c0f');
scene.fog = new THREE.FogExp2('#0e0c0f', 0.022);

// Procedural Studio IBL (RoomEnvironment -> realistic glass refraction & ceramic glaze reflections!)
const pmrem = new THREE.PMREMGenerator(webglRenderer);
pmrem.compileEquirectangularShader();
const roomEnv = new RoomEnvironment();
scene.environment = pmrem.fromScene(roomEnv, 0.04).texture;
scene.environmentIntensity = 0.55;
roomEnv.dispose();
pmrem.dispose();

const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 80);
camera.position.set(0, 3.0, 12.5);

// Warm museum-gallery lighting rig with real soft shadows!
const hemiLight = new THREE.HemisphereLight(0xfff8f2, 0x45353e, 0.72);
scene.add(hemiLight);

const keyLight = new THREE.DirectionalLight(0xfff2e4, 1.55);
keyLight.position.set(5.5, 9.5, 7.5);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(1024, 1024);
keyLight.shadow.camera.near = 1;
keyLight.shadow.camera.far = 30;
keyLight.shadow.camera.left = -11;
keyLight.shadow.camera.right = 11;
keyLight.shadow.camera.top = 9;
keyLight.shadow.camera.bottom = -5;
keyLight.shadow.bias = -0.0005;
keyLight.shadow.radius = 3.5;
scene.add(keyLight);

const fillLight = new THREE.DirectionalLight(0xffdce9, 0.45);
fillLight.position.set(-6.0, 3.5, 4.5);
scene.add(fillLight);

const rimLight = new THREE.DirectionalLight(0xffebd6, 0.85);
rimLight.position.set(0.5, 5.5, -6.5);
scene.add(rimLight);

// Scene containers
const shelfRoot = new THREE.Group();
scene.add(shelfRoot);

const closeupPivot = new THREE.Group();
closeupPivot.visible = false;
scene.add(closeupPivot);

const dustMotes = buildDustMotes(65, 20);
scene.add(dustMotes);

let shelfData = null;
let closeupUnit = null;

const asciiRenderer = new AsciiRenderer();

/* ================= SAFE DISPOSAL ================= */
function disposeObject3D(obj) {
  if (!obj) return;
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

/* ================= BUILD / REBUILD SHELF & CLOSEUP ================= */
function rebuildShelf() {
  if (shelfData?.group) {
    shelfRoot.remove(shelfData.group);
    disposeObject3D(shelfData.group);
  }
  const items = store.getAll();
  shelfData = buildCollectorShelf(items);
  shelfRoot.add(shelfData.group);
  renderShelfStrip();

  // Keep camera pan comfortably inside shelf bounds
  const minPan = shelfData.minX;
  const maxPan = shelfData.maxX;
  shelfTargetPanX = THREE.MathUtils.clamp(shelfTargetPanX, minPan, maxPan);
  webglRenderer.shadowMap.needsUpdate = true;
  updateShelfArrows();
}

function rebuildCloseup({ refitCamera = true } = {}) {
  if (closeupUnit) {
    closeupPivot.remove(closeupUnit);
    disposeObject3D(closeupUnit);
  }

  closeupUnit = buildBouquetInVaseUnit(appState.bouquet, {
    displayMode: appState.displayMode,
  });

  // Center vertically & compute smooth framing
  const box = new THREE.Box3().setFromObject(closeupUnit);
  if (!box.isEmpty()) {
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    if (Number.isFinite(center.y)) {
      closeupUnit.position.x -= center.x;
      closeupUnit.position.y -= center.y;
      closeupUnit.position.z -= center.z;
    }

    const vFov = (camera.fov * Math.PI) / 180;
    const hFov = 2 * Math.atan(Math.tan(vFov * 0.5) * Math.max(0.45, camera.aspect));
    const distV = (Math.max(size.y, 2.6) * 0.5) / Math.tan(vFov * 0.5);
    const distH = (Math.max(size.x, 2.2) * 0.5) / Math.tan(hFov * 0.5);
    const fitDist = Math.max(distV, distH) * 1.38;
    if (Number.isFinite(fitDist)) {
      const clamped = THREE.MathUtils.clamp(fitDist, 5.8, 15.5);
      if (refitCamera || clamped > closeZoom + 0.6) {
        closeZoom = clamped;
      }
    }
  }

  closeupPivot.add(closeupUnit);
  webglRenderer.shadowMap.needsUpdate = true;
  updateFocusMeta();
  syncDisplayButtons();
}

/* ================= SCENE MODE TRANSITIONS (SHELF <-> CLOSEUP) ================= */
const brandBtn = document.getElementById('brandBtn');
const backShelfBtn = document.getElementById('backShelfBtn');
const focusMeta = document.getElementById('focusMeta');
const shelfBar = document.getElementById('shelfBar');
const closeupBar = document.getElementById('closeupBar');
const shelfPrevBtn = document.getElementById('shelfPrevBtn');
const shelfNextBtn = document.getElementById('shelfNextBtn');

function updateShelfArrows() {
  const show = appState.sceneMode === 'shelf' && shelfData && shelfData.slotMeta.length > 1;
  shelfPrevBtn.classList.toggle('hidden', !show);
  shelfNextBtn.classList.toggle('hidden', !show);
  if (!show) return;
  shelfPrevBtn.disabled = shelfTargetPanX <= shelfData.minX + 0.15;
  shelfNextBtn.disabled = shelfTargetPanX >= shelfData.maxX - 0.15;
}

function stepShelfSlot(dir) {
  if (!shelfData || !shelfData.slotMeta.length) return;
  const slots = shelfData.slotMeta;
  // Find nearest slot to current pan and step cleanly to next/prev slot
  let bestIdx = 0;
  let bestDist = Infinity;
  slots.forEach((s, i) => {
    const d = Math.abs(s.x - shelfTargetPanX);
    if (d < bestDist) {
      bestDist = d;
      bestIdx = i;
    }
  });
  const nextIdx = THREE.MathUtils.clamp(bestIdx + dir, 0, slots.length - 1);
  shelfTargetPanX = slots[nextIdx].x;
  // Give flowers a subtle spring nudge matching step direction
  swayVelX += -dir * 0.65;
  updateShelfArrows();
}

shelfPrevBtn.addEventListener('click', () => stepShelfSlot(-1));
shelfNextBtn.addEventListener('click', () => stepShelfSlot(1));

function computeShelfDistance() {
  if (!shelfData) return 12.5;
  const aspect = Math.max(0.42, camera.aspect);
  const vFov = (camera.fov * Math.PI) / 180;
  const hFov = 2 * Math.atan(Math.tan(vFov * 0.5) * aspect);
  // Portrait mobile: comfortably frame 2 full bouquets side-by-side; Desktop: frame all bouquets + '+' pedestal!
  const visibleSpan = aspect < 0.78
    ? Math.min(8.2, shelfData.shelfWidth * 0.72)
    : Math.min(14.8, shelfData.shelfWidth * 0.96);
  const distH = (visibleSpan * 0.5) / Math.tan(hFov * 0.5);
  const distV = 3.25 / Math.tan(vFov * 0.5);
  return THREE.MathUtils.clamp(Math.max(distH, distV), 8.6, 18.5);
}

function enterShelfMode({ focusId = null } = {}) {
  closeDrawer();
  appState.sceneMode = 'shelf';
  appState.isDraft = false;

  shelfRoot.visible = true;
  closeupPivot.visible = false;
  dustMotes.visible = true;
  scene.fog.density = 0.022;

  brandBtn.classList.remove('hidden');
  backShelfBtn.classList.add('hidden');
  focusMeta.classList.add('hidden');
  shelfBar.classList.remove('hidden');
  closeupBar.classList.add('hidden');

  rebuildShelf();

  if (focusId && shelfData) {
    const slot = shelfData.slotMeta.find((s) => s.id === focusId);
    if (slot) shelfTargetPanX = slot.x;
  } else if (shelfData) {
    // On desktop center on the whole shelf (including '+' pedestal); on portrait mobile center cleanly across №1 & №2!
    if (camera.aspect < 0.78) {
      const bouquetSlots = shelfData.slotMeta.filter((s) => !s.isAddSlot);
      if (bouquetSlots.length >= 2) {
        shelfTargetPanX = (bouquetSlots[0].x + bouquetSlots[1].x) * 0.5;
      } else if (bouquetSlots.length === 1) {
        shelfTargetPanX = bouquetSlots[0].x;
      }
    } else {
      shelfTargetPanX = 0;
    }
  }
  shelfTargetDist = computeShelfDistance();
  updateShelfArrows();
}

function enterCloseupMode(item, { isDraft = false, openDrawerName = null, displayMode = 'vase' } = {}) {
  appState.sceneMode = 'closeup';
  appState.isDraft = isDraft;
  appState.activeId = isDraft ? null : item.id;
  appState.bouquet = structuredClone(item);
  appState.displayMode = displayMode;
  captionEditedManually = false;

  shelfRoot.visible = false;
  closeupPivot.visible = true;
  dustMotes.visible = false;
  scene.fog.density = 0.0;
  stageEl.style.cursor = 'grab';

  brandBtn.classList.add('hidden');
  backShelfBtn.classList.remove('hidden');
  focusMeta.classList.remove('hidden');
  shelfBar.classList.add('hidden');
  closeupBar.classList.remove('hidden');
  updateShelfArrows();

  rotY = 0.12;
  rotX = 0.10;
  velY = 0;
  velX = 0;

  syncBuilderUI();
  syncVaseUI();
  syncMemoryUI();
  rebuildCloseup({ refitCamera: true });

  // Jump closeup camera nicely into position from gentle glide
  camPos.set(0, closeZoom * 0.28, closeZoom * 1.15);
  camLook.set(0, 0.05, 0);

  if (openDrawerName) {
    openDrawer(openDrawerName);
  } else {
    closeDrawer();
  }
}

backShelfBtn.addEventListener('click', () => {
  enterShelfMode({ focusId: appState.activeId });
});

/* ================= CAMERA & INTERACTION STATE ================= */
const camPos = new THREE.Vector3(0, 2.9, 13.5);
const camLook = new THREE.Vector3(0, 1.85, 0);
const desiredPos = new THREE.Vector3();
const desiredLook = new THREE.Vector3();

// Shelf pan / parallax & elastic flower spring physics
let shelfPanX = 0;
let prevShelfPanX = 0;
let shelfTargetPanX = 0;
let shelfDist = 12.0;
let shelfTargetDist = 12.0;
let shelfParallaxX = 0;
let shelfParallaxY = 0;

// Global GPU flower sway spring (damped harmonic oscillator!)
let swayX = 0;
let swayZ = 0;
let swayVelX = 0;
let swayVelZ = 0;
let lastHoverX = 0;
let lastHoverY = 0;
let lastHoverRaycastMs = 0;
let hoveredSlotId = null;

// Closeup orbit / zoom
let rotY = 0.12;
let rotX = 0.10;
let velY = 0;
let velX = 0;
let closeZoom = 9.0;

// Pointer + Raycasting
const raycaster = new THREE.Raycaster();
const pointerNDC = new THREE.Vector2();
const activePointers = new Map();
let isDragging = false;
let pointerDownPos = { x: 0, y: 0 };
let pointerMoved = 0;
let lastX = 0;
let lastY = 0;
let pinchStartDist = 0;
let pinchStartZoom = 9.0;

stageEl.addEventListener('pointerdown', (e) => {
  activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  stageEl.setPointerCapture(e.pointerId);

  if (activePointers.size === 1) {
    isDragging = true;
    pointerDownPos = { x: e.clientX, y: e.clientY };
    pointerMoved = 0;
    lastX = e.clientX;
    lastY = e.clientY;
    velX = 0;
    velY = 0;
  } else if (activePointers.size === 2) {
    isDragging = false;
    pointerMoved = 999;
    const pts = Array.from(activePointers.values());
    pinchStartDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    pinchStartZoom = appState.sceneMode === 'shelf' ? shelfTargetDist : closeZoom;
  }
});

stageEl.addEventListener('pointermove', (e) => {
  if (!activePointers.has(e.pointerId)) {
    // Living mouse-brush physics: moving cursor over flowers makes them gently lean & spring back!
    if (e.pointerType === 'mouse') {
      const rect = stageEl.getBoundingClientRect();
      const hdx = e.clientX - lastHoverX;
      const hdy = e.clientY - lastHoverY;
      lastHoverX = e.clientX;
      lastHoverY = e.clientY;
      const moveMag = Math.hypot(hdx, hdy);

      if (appState.sceneMode === 'shelf') {
        shelfParallaxX = ((e.clientX - rect.left) / rect.width - 0.5) * 0.65;
        shelfParallaxY = ((e.clientY - rect.top) / rect.height - 0.5) * 0.30;

        // Throttled raycast (every ~45ms) for hover cursor & per-bouquet spring brush!
        const now = performance.now();
        if (shelfData && (now - lastHoverRaycastMs > 45 || hoveredSlotId)) {
          lastHoverRaycastMs = now;
          pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
          pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
          raycaster.setFromCamera(pointerNDC, camera);
          const hits = raycaster.intersectObjects(shelfData.hitTargets, false);
          if (hits.length) {
            const data = hits[0].object.userData;
            hoveredSlotId = data.id || '__add__';
            stageEl.style.cursor = 'pointer';
            if (data.slotType === 'bouquet' && moveMag > 0.5 && moveMag < 120) {
              const slot = shelfData.slotMeta.find((s) => s.id === data.id);
              if (slot) {
                slot.velZ += THREE.MathUtils.clamp(-hdx * 0.012, -0.45, 0.45);
                slot.velX += THREE.MathUtils.clamp(hdy * 0.008, -0.35, 0.35);
              }
              swayVelX += THREE.MathUtils.clamp(hdx * 0.014, -0.5, 0.5);
            }
          } else {
            hoveredSlotId = null;
            stageEl.style.cursor = 'grab';
          }
        }
      } else if (moveMag > 0.5 && moveMag < 120) {
        // Gentle air-brush sway when sweeping mouse across a bouquet in closeup mode!
        swayVelX += THREE.MathUtils.clamp(hdx * 0.012, -0.4, 0.4);
        swayVelZ += THREE.MathUtils.clamp(hdy * 0.010, -0.35, 0.35);
      }
    }
    return;
  }

  activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

  if (activePointers.size === 2) {
    const pts = Array.from(activePointers.values());
    const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    if (pinchStartDist > 0) {
      const nextZ = pinchStartZoom * (pinchStartDist / dist);
      if (appState.sceneMode === 'shelf') {
        shelfTargetDist = THREE.MathUtils.clamp(nextZ, 6.8, 19.0);
      } else {
        closeZoom = THREE.MathUtils.clamp(nextZ, 4.0, 22.0);
      }
    }
    return;
  }

  if (!isDragging) return;
  const dx = e.clientX - lastX;
  const dy = e.clientY - lastY;
  lastX = e.clientX;
  lastY = e.clientY;
  pointerMoved += Math.hypot(dx, dy);

  if (appState.sceneMode === 'shelf') {
    const panSpeed = shelfDist * 0.00155;
    const minP = shelfData ? shelfData.minX - 0.6 : -4;
    const maxP = shelfData ? shelfData.maxX + 0.6 : 4;
    shelfTargetPanX = THREE.MathUtils.clamp(shelfTargetPanX - dx * panSpeed, minP, maxP);
    updateShelfArrows();
  } else {
    velY = dx * 0.0095;
    velX = dy * 0.0065;
    rotY += velY;
    rotX = THREE.MathUtils.clamp(rotX + velX, -0.52, 0.92);
    // Elastic bouquet flex while spinning!
    swayVelX += THREE.MathUtils.clamp(-dx * 0.018, -0.6, 0.6);
    swayVelZ += THREE.MathUtils.clamp(-dy * 0.014, -0.5, 0.5);
  }
});

function handleStageTap(clientX, clientY) {
  if (appState.sceneMode !== 'shelf' || !shelfData) return;
  const rect = stageEl.getBoundingClientRect();
  pointerNDC.x = ((clientX - rect.left) / rect.width) * 2 - 1;
  pointerNDC.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointerNDC, camera);

  const hits = raycaster.intersectObjects(shelfData.hitTargets, false);
  if (!hits.length) return;
  const data = hits[0].object.userData;
  if (data.slotType === 'add') {
    startNewBouquetFlow();
  } else if (data.slotType === 'bouquet') {
    const item = store.getById(data.id);
    if (item) enterCloseupMode(item, { isDraft: false, displayMode: 'vase' });
  }
}

function releasePointer(e) {
  const wasSingleTap = isDragging && pointerMoved < 10 && activePointers.size === 1;
  activePointers.delete(e.pointerId);
  if (activePointers.size === 0) isDragging = false;
  if (wasSingleTap) {
    handleStageTap(e.clientX, e.clientY);
  }
}
stageEl.addEventListener('pointerup', releasePointer);
stageEl.addEventListener('pointercancel', releasePointer);

stageEl.addEventListener('wheel', (e) => {
  e.preventDefault();
  if (appState.sceneMode === 'shelf') {
    // Natural horizontal carousel scroll along the shelf with any mouse wheel or trackpad!
    const minP = shelfData ? shelfData.minX - 0.6 : -4;
    const maxP = shelfData ? shelfData.maxX + 0.6 : 4;
    const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    shelfTargetPanX = THREE.MathUtils.clamp(shelfTargetPanX + delta * 0.0075, minP, maxP);
    updateShelfArrows();
  } else {
    closeZoom = THREE.MathUtils.clamp(closeZoom + e.deltaY * 0.005, 4.0, 22.0);
  }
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
  if (appState.sceneMode === 'shelf') {
    shelfTargetDist = computeShelfDistance();
  }
}
window.addEventListener('resize', handleResize);
new ResizeObserver(handleResize).observe(stageEl);

const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, clock.getDelta());
  const elapsed = clock.elapsedTime;

  // Update GPU living breeze + spring sway physics (runs on GPU -> 0ms overhead!)
  FLOWER_SHADER_UNIFORMS.uTime.value = elapsed;

  if (appState.sceneMode === 'shelf') {
    prevShelfPanX = shelfPanX;
    shelfPanX = THREE.MathUtils.lerp(shelfPanX, shelfTargetPanX, 0.11);
    shelfDist = THREE.MathUtils.lerp(shelfDist, shelfTargetDist, 0.11);
    const shelfMoveVel = (shelfPanX - prevShelfPanX) / Math.max(0.008, dt);

    // Inject shelf panning momentum into flower spring sway!
    swayVelX += THREE.MathUtils.clamp(-shelfMoveVel * 0.032, -0.9, 0.9);

    // Update each bouquet's independent damped spring on the shelf
    if (shelfData?.slotMeta) {
      const stiffness = 46;
      const damping = 5.8;
      for (const slot of shelfData.slotMeta) {
        if (!slot.swayPivot) continue;
        // Shelf motion imparts natural inertial lag to every bouquet
        slot.velZ += THREE.MathUtils.clamp(shelfMoveVel * 0.016, -0.5, 0.5);
        const ax = -stiffness * slot.springX - damping * slot.velX;
        const az = -stiffness * slot.springZ - damping * slot.velZ;
        slot.velX += ax * dt;
        slot.velZ += az * dt;
        slot.springX = THREE.MathUtils.clamp(slot.springX + slot.velX * dt, -0.22, 0.22);
        slot.springZ = THREE.MathUtils.clamp(slot.springZ + slot.velZ * dt, -0.26, 0.26);
        slot.swayPivot.rotation.x = slot.springX;
        slot.swayPivot.rotation.z = slot.springZ;
      }
    }

    desiredPos.set(
      shelfPanX + shelfParallaxX,
      2.65 - shelfParallaxY,
      shelfDist
    );
    desiredLook.set(shelfPanX, 1.72, 0);

    camPos.lerp(desiredPos, 0.12);
    camLook.lerp(desiredLook, 0.12);
    camera.position.copy(camPos);
    camera.lookAt(camLook);

    const posAttr = dustMotes.geometry.attributes.position;
    const { phases, basePos } = dustMotes.userData;
    for (let i = 0; i < phases.length; i++) {
      const ph = phases[i];
      posAttr.setXYZ(
        i,
        basePos[i * 3] + Math.sin(elapsed * 0.35 + ph) * 0.18,
        basePos[i * 3 + 1] + Math.cos(elapsed * 0.42 + ph * 1.3) * 0.14,
        basePos[i * 3 + 2]
      );
    }
    posAttr.needsUpdate = true;

    const addSlot = shelfData?.slotMeta?.find((s) => s.isAddSlot);
    if (addSlot?.ringMesh) {
      addSlot.ringMesh.rotation.z = elapsed * 0.14;
      addSlot.ringMesh.material.opacity = 0.72 + Math.sin(elapsed * 1.8) * 0.22;
    }
  } else {
    if (!isDragging) {
      rotY += velY;
      rotX = THREE.MathUtils.clamp(rotX + velX, -0.52, 0.92);
      velY *= 0.92;
      velX *= 0.92;
      if (appState.autoSpin) {
        rotY += dt * 0.36;
      }
    }

    closeupPivot.rotation.y = rotY;
    closeupPivot.rotation.x = rotX;
    closeupPivot.position.y = Math.sin(elapsed * 1.3) * 0.035;

    const drawerOffsetY = (appState.activeDrawer && window.innerWidth < 860) ? -0.95 : 0.0;
    const drawerOffsetX = (appState.activeDrawer && window.innerWidth >= 860) ? 1.15 : 0.0;

    desiredPos.set(drawerOffsetX, closeZoom * 0.30, closeZoom);
    desiredLook.set(drawerOffsetX, drawerOffsetY, 0);

    camPos.lerp(desiredPos, 0.13);
    camLook.lerp(desiredLook, 0.13);
    camera.position.copy(camPos);
    camera.lookAt(camLook);
  }

  // Integrate global GPU petal/stem spring oscillator
  const gStiff = 42;
  const gDamp = 5.4;
  swayVelX += (-gStiff * swayX - gDamp * swayVelX) * dt;
  swayVelZ += (-gStiff * swayZ - gDamp * swayVelZ) * dt;
  swayX = THREE.MathUtils.clamp(swayX + swayVelX * dt, -0.32, 0.32);
  swayZ = THREE.MathUtils.clamp(swayZ + swayVelZ * dt, -0.32, 0.32);
  FLOWER_SHADER_UNIFORMS.uSway.value.set(swayX, swayZ);

  if (appState.renderMode === 'ascii') {
    asciiRenderer.render(webglRenderer, scene, camera, elapsed);
  } else {
    webglRenderer.setRenderTarget(null);
    webglRenderer.setClearColor(0x0e0c0f, 1);
    webglRenderer.render(scene, camera);
  }
}

/* ================= TOAST & MODE SWITCHERS ================= */
const toastEl = document.getElementById('toast');
function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  clearTimeout(window.__t);
  window.__t = setTimeout(() => toastEl.classList.remove('show'), 2200);
}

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

/* ================= SHELF STRIP UI ================= */
const shelfStrip = document.getElementById('shelfStrip');
const shelfCountLabel = document.getElementById('shelfCountLabel');

function renderShelfStrip() {
  const items = store.getAll();
  shelfCountLabel.textContent = `коллекция · ${items.length}`;
  shelfStrip.innerHTML = '';

  items.forEach((item) => {
    const pill = document.createElement('button');
    pill.type = 'button';
    pill.className = 'shelf-pill';

    const numSpan = document.createElement('span');
    numSpan.className = 'shelf-pill-num';
    numSpan.textContent = item.number;
    pill.appendChild(numSpan);

    if (item.subtitle) {
      const subSpan = document.createElement('span');
      subSpan.className = 'shelf-pill-sub';
      subSpan.textContent = item.subtitle;
      pill.appendChild(subSpan);
    }

    const delSpan = document.createElement('span');
    delSpan.className = 'shelf-pill-del';
    delSpan.title = 'Удалить';
    delSpan.textContent = '×';
    pill.appendChild(delSpan);

    pill.addEventListener('click', (e) => {
      if (e.target.classList.contains('shelf-pill-del')) {
        e.stopPropagation();
        if (item.official && !confirm(`Точно убрать ${item.number}?`)) return;
        if (store.deleteBouquet(item.id)) {
          rebuildShelf();
          showToast('Убрано с полки');
        }
        return;
      }
      enterCloseupMode(item, { isDraft: false, displayMode: 'vase' });
    });

    shelfStrip.appendChild(pill);
  });

  // "+ Новый" quick-create pill
  const addPill = document.createElement('button');
  addPill.type = 'button';
  addPill.className = 'shelf-pill add-pill';
  addPill.innerHTML = `<span class="shelf-pill-num">+</span><span class="shelf-pill-sub">Новый букет</span>`;
  addPill.addEventListener('click', () => startNewBouquetFlow());
  shelfStrip.appendChild(addPill);
}

/* ================= CLOSEUP BAR & DRAWER CONTROLLER ================= */
const drawerEl = document.getElementById('drawer');
const drawerBackdrop = document.getElementById('drawerBackdrop');
const drawerTitle = document.getElementById('drawerTitle');

const DRAWER_TITLES = {
  builder: 'Состав букета',
  vase: 'Ваза',
  memory: 'Заметка на полке',
};

function openDrawer(name) {
  appState.activeDrawer = name;
  drawerTitle.textContent = DRAWER_TITLES[name] || '';
  document.querySelectorAll('.drawer-panel').forEach((p) => p.classList.toggle('active', p.id === `panel-${name}`));
  document.querySelectorAll('.action-pill[data-drawer]').forEach((b) => b.classList.toggle('active', b.dataset.drawer === name));
  drawerEl.classList.add('open');
  drawerBackdrop.classList.add('open');
  drawerEl.setAttribute('aria-hidden', 'false');

  if (name === 'vase' && appState.displayMode !== 'vase') {
    appState.displayMode = 'vase';
    rebuildCloseup({ refitCamera: true });
  }
  if (name === 'memory') syncMemoryUI();
}

function closeDrawer() {
  appState.activeDrawer = null;
  drawerEl.classList.remove('open');
  drawerBackdrop.classList.remove('open');
  drawerEl.setAttribute('aria-hidden', 'true');
  document.querySelectorAll('.action-pill[data-drawer]').forEach((b) => b.classList.remove('active'));
}

document.getElementById('drawerCloseBtn').addEventListener('click', closeDrawer);
drawerBackdrop.addEventListener('click', closeDrawer);
drawerEl.addEventListener('dblclick', (e) => e.preventDefault());

document.querySelectorAll('.action-pill[data-drawer]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const target = btn.dataset.drawer;
    if (appState.activeDrawer === target) closeDrawer();
    else openDrawer(target);
  });
});

const spinToggleBtn = document.getElementById('spinToggleBtn');
spinToggleBtn.addEventListener('click', () => {
  appState.autoSpin = !appState.autoSpin;
  spinToggleBtn.classList.toggle('active', appState.autoSpin);
});

function syncDisplayButtons() {
  document.querySelectorAll('#displaySegment .seg-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.display === appState.displayMode);
  });
}

document.querySelectorAll('#displaySegment .seg-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    appState.displayMode = btn.dataset.display;
    rebuildCloseup({ refitCamera: true });
  });
});

function updateFocusMeta() {
  document.getElementById('activeTitle').textContent = appState.bouquet.number || store.nextNumberLabel();
  document.getElementById('activeDate').textContent = appState.bouquet.dateLabel || '';
  document.getElementById('activeSub').textContent = appState.bouquet.subtitle || '';
  const noteEl = document.getElementById('activeNotePreview');
  const note = (appState.bouquet.note || '').trim();
  noteEl.textContent = note;
  noteEl.classList.toggle('hidden', !note);
}

/* ================= NEW BOUQUET / RANDOM / SCALE PRESETS ================= */
function pickRandomVaseObj() {
  const presetKeys = Object.keys(VASE_PRESETS).filter((k) => k !== 'none');
  const matKeys = Object.keys(VASE_MATERIALS);
  const key = presetKeys[Math.floor(Math.random() * presetKeys.length)];
  const vp = VASE_PRESETS[key];
  return {
    preset: key,
    neck: vp.neck,
    belly: vp.belly,
    height: vp.height,
    materialId: matKeys[Math.floor(Math.random() * matKeys.length)],
  };
}

function makeRandomBouquetConfig() {
  const mainPool = ['peony_rose', 'ranunculus', 'peony', 'tulip', 'daisy', 'hydrangea'];
  const accentPool = ['matthiola', 'eucalyptus'];
  const palettes = [...Object.keys(COLOR_PALETTES), 'mix'];
  const wraps = Object.keys(WRAP_STYLES).filter((w) => w !== 'none');

  const shuffled = [...mainPool].sort(() => Math.random() - 0.5);
  const pickCount = 2 + Math.floor(Math.random() * 2);
  const counts = {};

  for (let i = 0; i < pickCount; i++) {
    const fl = shuffled[i];
    counts[fl] = fl === 'hydrangea' ? (2 + Math.floor(Math.random() * 3)) : (4 + Math.floor(Math.random() * 6));
  }
  if (Math.random() < 0.8) {
    const acc = accentPool[Math.floor(Math.random() * accentPool.length)];
    counts[acc] = 2 + Math.floor(Math.random() * 4);
  }

  const pal = palettes[Math.floor(Math.random() * palettes.length)];
  const wrap = wraps[Math.floor(Math.random() * wraps.length)];
  const ribbonObj = RIBBON_COLORS[Math.floor(Math.random() * RIBBON_COLORS.length)];
  const today = new Date();
  const months = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];

  return {
    id: null,
    number: store.nextNumberLabel(),
    official: false,
    presetType: null,
    subtitle: buildAutoSubtitle(counts),
    dateLabel: `${today.getDate()} ${months[today.getMonth()]}`,
    note: '',
    wrap,
    ribbon: ribbonObj.hex,
    palette: pal,
    seed: Math.floor(Math.random() * 99999),
    counts,
    vase: pickRandomVaseObj(),
  };
}

function startNewBouquetFlow() {
  const cfg = makeRandomBouquetConfig();
  enterCloseupMode(cfg, { isDraft: true, openDrawerName: 'builder', displayMode: 'vase' });
}

function buildAutoSubtitle(counts) {
  if (!counts) return '';
  const names = FLOWER_CATALOG
    .filter((f) => (counts[f.id] || 0) > 0)
    .slice(0, 2)
    .map((f) => f.name.toLowerCase());
  return names.join(' · ');
}

/* ================= DRAWER 1: BOUQUET BUILDER ================= */
const flowerGrid = document.getElementById('flowerGrid');
const flowerTotalHint = document.getElementById('flowerTotalHint');
const paletteRow = document.getElementById('paletteRow');
const wrapRow = document.getElementById('wrapRow');
const ribbonRow = document.getElementById('ribbonRow');
const saveBouquetBtn = document.getElementById('saveBouquetBtn');

function detachFromOfficialIfNeeded() {
  if (appState.bouquet.presetType) {
    appState.bouquet.presetType = null;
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
      <span class="fl-label">
        <span class="fl-dot" style="background:${fl.dot}"></span>
        <span class="fl-name">${fl.name}</span>
      </span>
      <span class="fl-stepper">
        <button type="button" class="step-btn" data-d="-1">−</button>
        <span class="step-val">0</span>
        <button type="button" class="step-btn" data-d="1">+</button>
      </span>
    `;
    row.querySelectorAll('.step-btn').forEach((sb) => {
      sb.addEventListener('click', (e) => {
        e.preventDefault();
        detachFromOfficialIfNeeded();
        if (!appState.bouquet.counts) appState.bouquet.counts = {};
        const cur = appState.bouquet.counts[fl.id] || 0;
        const next = Math.max(0, Math.min(45, cur + Number(sb.dataset.d)));
        appState.bouquet.counts[fl.id] = next;
        if (appState.isDraft) appState.bouquet.subtitle = buildAutoSubtitle(appState.bouquet.counts);
        syncBuilderUI();
        rebuildCloseup({ refitCamera: false });
      });
    });
    flowerGrid.appendChild(row);
  });
}

// Size quick-presets (9 / 19 / 35 / 51 stems!)
document.querySelectorAll('#sizePresetRow .chip').forEach((btn) => {
  btn.addEventListener('click', () => {
    const targetTotal = Number(btn.dataset.size) || 19;
    detachFromOfficialIfNeeded();
    const counts = { ...(appState.bouquet.counts || {}) };
    const activeKeys = FLOWER_CATALOG.map((f) => f.id).filter((id) => (counts[id] || 0) > 0);
    const keys = activeKeys.length ? activeKeys : ['peony_rose', 'ranunculus', 'matthiola'];

    const currentSum = keys.reduce((s, k) => s + (counts[k] || 1), 0);
    const nextCounts = {};
    let assigned = 0;
    keys.forEach((k, idx) => {
      const base = counts[k] || 1;
      const val = idx === keys.length - 1
        ? Math.max(1, targetTotal - assigned)
        : Math.max(1, Math.round((base / currentSum) * targetTotal));
      nextCounts[k] = Math.min(45, val);
      assigned += nextCounts[k];
    });

    appState.bouquet.counts = nextCounts;
    if (appState.isDraft) appState.bouquet.subtitle = buildAutoSubtitle(nextCounts);
    syncBuilderUI();
    rebuildCloseup({ refitCamera: true });
  });
});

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

  document.querySelectorAll('#sizePresetRow .chip').forEach((c) => {
    c.classList.toggle('active', Math.abs(Number(c.dataset.size) - total) <= 2);
  });

  saveBouquetBtn.textContent = appState.isDraft
    ? `Поставить на полку как ${store.nextNumberLabel()}`
    : `Сохранить изменения (${appState.bouquet.number})`;

  // Palettes
  paletteRow.innerHTML = '';
  const allPals = [...Object.entries(COLOR_PALETTES), ['mix', { name: 'Микс', main: 'linear-gradient(135deg,#f6c7d0,#f7de8a,#cbb8ea)' }]];
  allPals.forEach(([key, pal]) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'swatch' + (appState.bouquet.palette === key ? ' active' : '');
    btn.innerHTML = `<span class="swatch-dot" style="background:${pal.main}"></span><span>${pal.name}</span>`;
    btn.addEventListener('click', () => {
      detachFromOfficialIfNeeded();
      appState.bouquet.palette = key;
      syncBuilderUI();
      rebuildCloseup({ refitCamera: false });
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
      if (key !== 'none') appState.displayMode = 'wrap';
      syncBuilderUI();
      rebuildCloseup({ refitCamera: true });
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
      appState.displayMode = 'wrap';
      syncBuilderUI();
      rebuildCloseup({ refitCamera: false });
    });
    ribbonRow.appendChild(btn);
  });
}

document.getElementById('shuffleBtn').addEventListener('click', () => {
  detachFromOfficialIfNeeded();
  appState.bouquet.seed = Math.floor(Math.random() * 99999);
  rebuildCloseup({ refitCamera: false });
});

document.getElementById('randomBtn').addEventListener('click', () => {
  const rnd = makeRandomBouquetConfig();
  if (!appState.isDraft) {
    // Keep identity if editing existing bouquet, replace flowers/palette/wrap
    rnd.id = appState.bouquet.id;
    rnd.number = appState.bouquet.number;
    rnd.subtitle = appState.bouquet.subtitle;
    rnd.dateLabel = appState.bouquet.dateLabel;
    rnd.note = appState.bouquet.note;
    rnd.vase = appState.bouquet.vase;
  }
  appState.bouquet = rnd;
  syncBuilderUI();
  syncVaseUI();
  rebuildCloseup({ refitCamera: true });
});

saveBouquetBtn.addEventListener('click', () => {
  if (appState.isDraft) {
    const saved = store.addBouquet(appState.bouquet, { official: false });
    appState.activeId = saved.id;
    appState.isDraft = false;
    appState.bouquet = structuredClone(saved);
    showToast(`${saved.number} поставлен на полку`);
    enterShelfMode({ focusId: saved.id });
  } else if (appState.activeId) {
    store.updateBouquet(appState.activeId, {
      presetType: appState.bouquet.presetType,
      counts: appState.bouquet.counts,
      palette: appState.bouquet.palette,
      wrap: appState.bouquet.wrap,
      ribbon: appState.bouquet.ribbon,
      seed: appState.bouquet.seed,
      vase: appState.bouquet.vase,
    }, { immediate: true });
    closeDrawer();
    showToast('Сохранено на полке');
  }
});

/* ================= DRAWER 2: VASE CUSTOMIZER ================= */
const vasePresetRow = document.getElementById('vasePresetRow');
const vaseMatRow = document.getElementById('vaseMatRow');
const slNeck = document.getElementById('vaseNeck');
const slBelly = document.getElementById('vaseBelly');
const slHeight = document.getElementById('vaseHeight');

function persistVaseIfExisting() {
  if (!appState.isDraft && appState.activeId) {
    store.updateBouquet(appState.activeId, { vase: appState.bouquet.vase });
  }
}

function syncVaseUI() {
  if (!appState.bouquet.vase || appState.bouquet.vase.preset === 'none') {
    appState.bouquet.vase = { preset: 'ceramic_round', neck: 0.44, belly: 0.84, height: 0.56, materialId: 'milk_ceramic' };
  }
  const v = appState.bouquet.vase;

  vasePresetRow.innerHTML = '';
  Object.entries(VASE_PRESETS).forEach(([key, vp]) => {
    if (key === 'none') return;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'chip' + (v.preset === key ? ' active' : '');
    btn.textContent = vp.name;
    btn.addEventListener('click', () => {
      v.preset = key;
      v.neck = vp.neck;
      v.belly = vp.belly;
      v.height = vp.height;
      appState.displayMode = 'vase';
      persistVaseIfExisting();
      syncVaseUI();
      rebuildCloseup({ refitCamera: false });
    });
    vasePresetRow.appendChild(btn);
  });

  slNeck.value = Math.round(v.neck * 100);
  slBelly.value = Math.round(v.belly * 100);
  slHeight.value = Math.round(v.height * 100);

  vaseMatRow.innerHTML = '';
  Object.entries(VASE_MATERIALS).forEach(([key, vm]) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'swatch' + (v.materialId === key ? ' active' : '');
    btn.innerHTML = `<span class="swatch-dot" style="background:${vm.color}"></span><span>${vm.name}</span>`;
    btn.addEventListener('click', () => {
      v.materialId = key;
      appState.displayMode = 'vase';
      persistVaseIfExisting();
      syncVaseUI();
      rebuildCloseup({ refitCamera: false });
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
    if (!appState.bouquet.vase) return;
    appState.bouquet.vase[prop] = Number(el.value) / 100;
    appState.displayMode = 'vase';
    persistVaseIfExisting();
    rebuildCloseup({ refitCamera: false });
  });
});

/* ================= DRAWER 3: MEMORY NOTE & PLAQUE ================= */
const memSubtitleInput = document.getElementById('memSubtitleInput');
const memDateInput = document.getElementById('memDateInput');
const memNoteInput = document.getElementById('memNoteInput');
const deleteBouquetBtn = document.getElementById('deleteBouquetBtn');

function syncMemoryUI() {
  memSubtitleInput.value = appState.bouquet.subtitle || '';
  memDateInput.value = appState.bouquet.dateLabel || '';
  memNoteInput.value = appState.bouquet.note || '';
  const canDelete = !appState.isDraft && (!appState.bouquet.official || store.isAdmin);
  deleteBouquetBtn.classList.toggle('hidden', !canDelete);
}

document.getElementById('saveMemoryBtn').addEventListener('click', () => {
  appState.bouquet.subtitle = memSubtitleInput.value.trim();
  appState.bouquet.dateLabel = memDateInput.value.trim();
  appState.bouquet.note = memNoteInput.value.trim();

  if (appState.isDraft) {
    const saved = store.addBouquet(appState.bouquet, { official: false });
    appState.activeId = saved.id;
    appState.isDraft = false;
    appState.bouquet = structuredClone(saved);
    showToast(`${saved.number} добавлен на полку`);
  } else if (appState.activeId) {
    store.updateBouquet(appState.activeId, {
      subtitle: appState.bouquet.subtitle,
      dateLabel: appState.bouquet.dateLabel,
      note: appState.bouquet.note,
    }, { immediate: true });
    showToast('Заметка сохранена');
  }
  updateFocusMeta();
  closeDrawer();
});

deleteBouquetBtn.addEventListener('click', () => {
  if (!appState.activeId) return;
  if (appState.bouquet.official && !confirm(`Точно убрать ${appState.bouquet.number}?`)) return;
  if (store.deleteBouquet(appState.activeId)) {
    showToast('Убрано с полки');
    enterShelfMode();
  }
});

/* ================= EXPORT POLAROID MODAL ================= */
const instaxModal = document.getElementById('instaxModal');
const instaxPreviewImg = document.getElementById('instaxPreviewImg');
const instaxCaption = document.getElementById('instaxCaption');
const instaxDateCheck = document.getElementById('instaxDateCheck');
const flashOverlay = document.getElementById('flashOverlay');
let lastInstaxCanvas = null;
let captionEditedManually = false;

function defaultExportCaption() {
  if (appState.sceneMode === 'shelf') {
    return 'flora · for Dariya';
  }
  const num = appState.bouquet.number || '';
  const sub = appState.bouquet.subtitle || '';
  return sub ? `${num} · ${sub}` : num;
}

function refreshInstaxPreview() {
  if (appState.renderMode === '3d') {
    webglRenderer.setRenderTarget(null);
    webglRenderer.render(scene, camera);
  } else {
    asciiRenderer.render(webglRenderer, scene, camera, clock.elapsedTime);
  }

  lastInstaxCanvas = renderInstaxCanvas({
    sourceCanvas: webglCanvas,
    frameId: appState.instaxFrame,
    caption: appState.instaxCaption,
    showDate: appState.instaxDate,
    isAsciiMode: appState.renderMode === 'ascii',
  });
  instaxPreviewImg.src = lastInstaxCanvas.toDataURL('image/png');
}

document.getElementById('instaxOpenBtn').addEventListener('click', () => {
  flashOverlay.classList.add('flash');
  requestAnimationFrame(() => setTimeout(() => flashOverlay.classList.remove('flash'), 60));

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
const adminDot = document.getElementById('adminDot');
const adminModal = document.getElementById('adminModal');
const adminPinInput = document.getElementById('adminPinInput');

function syncAdminUI() {
  document.body.classList.toggle('admin-mode', store.isAdmin);
  adminDot.classList.toggle('on', store.isAdmin);
}

let tapCount = 0;
let tapTimer = null;
brandBtn.addEventListener('click', () => {
  tapCount += 1;
  clearTimeout(tapTimer);
  tapTimer = setTimeout(() => { tapCount = 0; }, 1400);
  if (tapCount >= 5) {
    tapCount = 0;
    if (store.isAdmin) {
      showToast('Админ-режим активен');
    } else {
      adminPinInput.value = '';
      adminModal.classList.add('open');
      setTimeout(() => adminPinInput.focus(), 100);
    }
  }
});

document.getElementById('adminModalClose').addEventListener('click', () => adminModal.classList.remove('open'));
adminModal.addEventListener('click', (e) => {
  if (e.target === adminModal) adminModal.classList.remove('open');
});

document.getElementById('adminPinSubmit').addEventListener('click', async () => {
  if (await store.verifyPin(adminPinInput.value)) {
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

document.getElementById('adminExportBtn').addEventListener('click', async () => {
  const json = store.exportJSON();
  try {
    await navigator.clipboard.writeText(json);
    showToast('JSON коллекции скопирован');
  } catch {
    prompt('Скопируй JSON коллекции:', json);
  }
});

document.getElementById('adminImportBtn').addEventListener('click', () => {
  const raw = prompt('Вставь JSON коллекции:');
  if (!raw) return;
  try {
    store.importJSON(raw);
    rebuildShelf();
    showToast('Коллекция обновлена');
  } catch {
    showToast('Ошибка формата JSON');
  }
});

document.getElementById('adminResetBtn').addEventListener('click', () => {
  if (!confirm('Сбросить полку к исходным №1 и №2?')) return;
  store.resetToOfficial();
  enterShelfMode();
  showToast('Сброшено к №1 и №2');
});

/* ================= BOOT ================= */
syncAdminUI();
handleResize();

const bootParams = new URLSearchParams(window.location.search);
if (bootParams.get('mode') === 'ascii') {
  appState.renderMode = 'ascii';
  document.querySelectorAll('.mode-btn').forEach((b) => b.classList.toggle('active', b.dataset.render === 'ascii'));
  densityBtn.classList.remove('hidden');
}
if (bootParams.get('spin') === '0') {
  appState.autoSpin = false;
  spinToggleBtn.classList.remove('active');
}

if (bootParams.get('view') === 'closeup') {
  const idx = bootParams.get('b') === '2' ? 1 : 0;
  const item = store.getAll()[idx] || store.getAll()[0];
  if (bootParams.get('size') === '51') {
    const big = makeRandomBouquetConfig();
    big.number = '№3';
    big.subtitle = 'гранд · 51';
    big.palette = 'blush';
    big.counts = { peony_rose: 25, ranunculus: 14, peony: 8, matthiola: 4 };
    enterCloseupMode(big, { isDraft: true, displayMode: 'vase' });
  } else {
    enterCloseupMode(item, { isDraft: false, displayMode: bootParams.get('display') || 'vase' });
  }
  camPos.set(0, closeZoom * 0.30, closeZoom);
  camLook.set(0, 0, 0);
} else {
  enterShelfMode();
  shelfPanX = shelfTargetPanX;
  shelfDist = shelfTargetDist;
  camPos.set(shelfPanX, 2.65, shelfDist);
  camLook.set(shelfPanX, 1.72, 0);
}

animate();

store.syncFromRemote().then((updated) => {
  if (updated) {
    if (appState.sceneMode === 'shelf') {
      rebuildShelf();
    } else if (!appState.isDraft && appState.activeId) {
      const fresh = store.getById(appState.activeId);
      if (fresh) {
        appState.bouquet = structuredClone(fresh);
        syncBuilderUI();
        syncVaseUI();
        syncMemoryUI();
        rebuildCloseup({ refitCamera: false });
      }
    }
  }
});

// Auto-sync whenever returning to the browser tab (so newly gifted bouquets appear automatically!)
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  store.syncFromRemote().then((updated) => {
    if (updated && appState.sceneMode === 'shelf') {
      rebuildShelf();
    }
  });
});
