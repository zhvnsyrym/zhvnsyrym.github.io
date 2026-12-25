import { OFFICIAL_BOUQUETS } from './presets.js';

const STORAGE_KEY = 'bouquet_atelier_gallery_v3';
const ADMIN_SALT = 'flora-admin-salt-v1:';
const ADMIN_PIN_HASH = '0ee3e4d59abbd97dd718ce21747cfd6f0d148e5a0b63dfe1b76c5d8760088a6f';
const MAX_COLLECTION_ITEMS = 40;

// Firebase Realtime Database endpoint (europe-west1)
const FIREBASE_COLLECTION_URL =
  'https://flora-6a404-default-rtdb.europe-west1.firebasedatabase.app/flora/collection.json';

function normalizeItems(list) {
  const arr = Array.isArray(list) ? list.filter(Boolean) : Object.values(list || {}).filter(Boolean);
  if (arr.length === 0) return structuredClone(OFFICIAL_BOUQUETS);

  for (const off of OFFICIAL_BOUQUETS) {
    const match = arr.find((x) => x.id === off.id);
    if (match) {
      if (!match.subtitle && !match.customTitle) match.subtitle = off.subtitle;
      if (!match.vase) match.vase = structuredClone(off.vase);
      if (match.dateLabel === undefined) match.dateLabel = off.dateLabel;
      if (match.note === undefined) match.note = '';
    }
  }

  for (const item of arr) {
    if (!item.vase || item.vase.preset === 'none') {
      item.vase = { preset: 'ceramic_round', neck: 0.44, belly: 0.84, height: 0.56, materialId: 'milk_ceramic' };
    }
    if (item.note === undefined) item.note = '';
    if (!item.dateLabel) item.dateLabel = formatRuMonthYear(item.createdAt);
  }
  return arr;
}

export class GalleryStore {
  constructor() {
    this.items = this.loadLocal();
    this.isAdmin = new URLSearchParams(window.location.search).has('admin');
    this.lastUpdatedAt = 0;
    this._pushTimer = null;
  }

  loadLocal() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length >= 1) {
          return normalizeItems(parsed);
        }
      }
    } catch {}
    return structuredClone(OFFICIAL_BOUQUETS);
  }

  saveLocal({ immediateRemote = false } = {}) {
    this.lastUpdatedAt = Date.now();
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.items));
    } catch {}
    this.schedulePushRemote(immediateRemote ? 0 : 450);
  }

  schedulePushRemote(delayMs = 450) {
    clearTimeout(this._pushTimer);
    if (delayMs <= 0) {
      this.pushRemote().catch(() => {});
      return;
    }
    this._pushTimer = setTimeout(() => {
      this.pushRemote().catch(() => {});
    }, delayMs);
  }

  async syncFromRemote() {
    if (!FIREBASE_COLLECTION_URL) return false;
    try {
      const res = await fetch(`${FIREBASE_COLLECTION_URL}?t=${Date.now()}`, { cache: 'no-store' });
      if (!res.ok) return false;
      const payload = await res.json();

      // First-ever load on empty DB -> seed initial №1 & №2 cleanly
      if (!payload || !payload.items) {
        await this.pushRemote();
        return false;
      }

      const remoteItems = normalizeItems(payload.items);
      const prevJson = JSON.stringify(this.items);
      const nextJson = JSON.stringify(remoteItems);

      if (nextJson !== prevJson) {
        this.items = remoteItems;
        this.lastUpdatedAt = Number(payload.updatedAt) || Date.now();
        try {
          localStorage.setItem(STORAGE_KEY, nextJson);
        } catch {}
        return true;
      }
    } catch {}
    return false;
  }

  async pushRemote() {
    if (!FIREBASE_COLLECTION_URL || !this.items.length) return false;
    // Build clean JSON-safe items matching strict RTDB validation rules (max 40 bouquets)
    const cleanItems = this.items.slice(0, MAX_COLLECTION_ITEMS).map((item) => {
      const cleanCounts = {};
      for (const [k, v] of Object.entries(item.counts || {})) {
        const n = Math.max(0, Math.min(65, Math.round(Number(v) || 0)));
        if (n > 0) cleanCounts[String(k).slice(0, 24)] = n;
      }
      const v = item.vase || {};
      const entry = {
        id: String(item.id || `b-${Date.now()}`).slice(0, 64),
        number: String(item.number || '№1').slice(0, 32),
        customTitle: !!item.customTitle,
        official: !!item.official,
        subtitle: String(item.subtitle || '').slice(0, 60),
        dateLabel: String(item.dateLabel || '').slice(0, 40),
        note: String(item.note || '').slice(0, 320),
        wrap: String(item.wrap || 'vellum').slice(0, 24),
        ribbon: String(item.ribbon || '#f5efe6').slice(0, 16),
        palette: String(item.palette || 'blush').slice(0, 24),
        seed: Number(item.seed) || 101,
        counts: cleanCounts,
        vase: {
          preset: String(v.preset || 'ceramic_round').slice(0, 24),
          neck: Number(v.neck ?? 0.44),
          belly: Number(v.belly ?? 0.84),
          height: Number(v.height ?? 0.56),
          materialId: String(v.materialId || 'milk_ceramic').slice(0, 24),
        },
        createdAt: String(item.createdAt || new Date().toISOString()).slice(0, 40),
      };
      if (item.presetType) entry.presetType = String(item.presetType).slice(0, 32);
      return entry;
    });

    const res = await fetch(FIREBASE_COLLECTION_URL, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        items: cleanItems,
        updatedAt: Date.now(),
      }),
    });
    return res.ok;
  }

  getAll() {
    return this.items;
  }

  getById(id) {
    return this.items.find((b) => b.id === id) || this.items[0];
  }

  nextNumberLabel() {
    return `№${this.items.length + 1}`;
  }

  renumberCustom() {
    this.items.forEach((item, idx) => {
      if (!item.customTitle) {
        item.number = `№${idx + 1}`;
      }
    });
  }

  addBouquet(config, { official = false, customTitle = '' } = {}) {
    const num = customTitle || this.nextNumberLabel();
    const defaultVase =
      config.vase && config.vase.preset !== 'none'
        ? { ...config.vase }
        : { preset: 'ceramic_round', neck: 0.44, belly: 0.84, height: 0.56, materialId: 'milk_ceramic' };

    const entry = {
      id: `b-${Date.now()}-${Math.floor(Math.random() * 999)}`,
      number: num,
      customTitle: !!customTitle,
      official,
      presetType: config.presetType || null,
      subtitle: config.subtitle || '',
      dateLabel: config.dateLabel || formatRuDayMonth(new Date()),
      note: config.note || '',
      wrap: config.wrap || 'vellum',
      ribbon: config.ribbon || '#f5efe6',
      palette: config.palette || 'blush',
      seed: config.seed || Math.floor(Math.random() * 99999),
      counts: { ...(config.counts || {}) },
      vase: defaultVase,
      createdAt: new Date().toISOString(),
    };
    this.items.push(entry);
    this.renumberCustom();
    this.saveLocal({ immediateRemote: true });
    return entry;
  }

  updateBouquet(id, patch, { immediate = false } = {}) {
    const item = this.items.find((b) => b.id === id);
    if (!item) return null;
    Object.assign(item, patch);
    if (patch.counts) item.counts = { ...patch.counts };
    if (patch.vase) item.vase = { ...patch.vase };
    this.saveLocal({ immediateRemote: immediate });
    return item;
  }

  deleteBouquet(id) {
    const idx = this.items.findIndex((b) => b.id === id);
    if (idx === -1) return false;
    if (this.items[idx].official && !this.isAdmin) return false;
    this.items.splice(idx, 1);
    this.renumberCustom();
    this.saveLocal({ immediateRemote: true });
    return true;
  }

  renameBouquet(id, newLabel) {
    const item = this.items.find((b) => b.id === id);
    if (!item || !newLabel.trim()) return false;
    item.number = newLabel.trim().slice(0, 24);
    item.customTitle = true;
    this.saveLocal({ immediateRemote: true });
    return true;
  }

  resetToOfficial() {
    this.items = structuredClone(OFFICIAL_BOUQUETS);
    this.saveLocal({ immediateRemote: true });
  }

  exportJSON() {
    return JSON.stringify(this.items, null, 2);
  }

  importJSON(jsonStr) {
    const parsed = JSON.parse(jsonStr);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      throw new Error('Некорректный формат галереи');
    }
    this.items = normalizeItems(parsed);
    this.saveLocal({ immediateRemote: true });
    return true;
  }

  async verifyPin(pin) {
    const raw = ADMIN_SALT + String(pin).trim();
    if (window.crypto && window.crypto.subtle) {
      const buf = new TextEncoder().encode(raw);
      const digest = await window.crypto.subtle.digest('SHA-256', buf);
      const hex = Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
      if (hex === ADMIN_PIN_HASH) {
        this.isAdmin = true;
        return true;
      }
    }
    return false;
  }
}

function formatRuDayMonth(d) {
  const months = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
  return `${d.getDate()} ${months[d.getMonth()]}`;
}

function formatRuMonthYear(iso) {
  const d = iso ? new Date(iso) : new Date();
  const months = ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь'];
  return `${months[d.getMonth()]} ${d.getFullYear()}`;
}
