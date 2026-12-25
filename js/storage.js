import { OFFICIAL_BOUQUETS } from './presets.js';

const STORAGE_KEY = 'bouquet_atelier_gallery_v3';
const ADMIN_PIN = '1104';

const REMOTE_CONFIG = {
  endpoint: '',
  apiKey: '',
};

export class GalleryStore {
  constructor() {
    this.items = this.loadLocal();
    this.isAdmin = new URLSearchParams(window.location.search).has('admin');
  }

  loadLocal() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length >= 1) {
          // Ensure official items receive default vases/subtitles/dates without losing user edits or №3+
          for (const off of OFFICIAL_BOUQUETS) {
            const match = parsed.find((x) => x.id === off.id);
            if (match) {
              if (!match.subtitle && !match.customTitle) match.subtitle = off.subtitle;
              if (!match.vase) match.vase = structuredClone(off.vase);
              if (match.dateLabel === undefined) match.dateLabel = off.dateLabel;
              if (match.note === undefined) match.note = '';
            }
          }
          // Guarantee every custom bouquet also has a default vase for the 3D shelf
          for (const item of parsed) {
            if (!item.vase || item.vase.preset === 'none') {
              item.vase = { preset: 'ceramic_round', neck: 0.44, belly: 0.84, height: 0.56, materialId: 'milk_ceramic' };
            }
            if (item.note === undefined) item.note = '';
            if (!item.dateLabel) item.dateLabel = formatRuMonthYear(item.createdAt);
          }
          return parsed;
        }
      }
    } catch {}
    return structuredClone(OFFICIAL_BOUQUETS);
  }

  saveLocal() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.items));
    } catch {}
    this.pushRemote().catch(() => {});
  }

  async syncFromRemote() {
    if (!REMOTE_CONFIG.endpoint) return false;
    try {
      const res = await fetch(REMOTE_CONFIG.endpoint, {
        headers: REMOTE_CONFIG.apiKey ? { Authorization: `Bearer ${REMOTE_CONFIG.apiKey}` } : {},
      });
      if (!res.ok) return false;
      const remoteItems = await res.json();
      if (Array.isArray(remoteItems) && remoteItems.length >= 1) {
        this.items = remoteItems;
        localStorage.setItem(STORAGE_KEY, JSON.stringify(this.items));
        return true;
      }
    } catch {}
    return false;
  }

  async pushRemote() {
    if (!REMOTE_CONFIG.endpoint) return;
    await fetch(REMOTE_CONFIG.endpoint, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        ...(REMOTE_CONFIG.apiKey ? { Authorization: `Bearer ${REMOTE_CONFIG.apiKey}` } : {}),
      },
      body: JSON.stringify(this.items),
    });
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
    this.saveLocal();
    return entry;
  }

  updateBouquet(id, patch) {
    const item = this.items.find((b) => b.id === id);
    if (!item) return null;
    Object.assign(item, patch);
    if (patch.counts) item.counts = { ...patch.counts };
    if (patch.vase) item.vase = { ...patch.vase };
    this.saveLocal();
    return item;
  }

  deleteBouquet(id) {
    const idx = this.items.findIndex((b) => b.id === id);
    if (idx === -1) return false;
    if (this.items[idx].official && !this.isAdmin) return false;
    this.items.splice(idx, 1);
    this.renumberCustom();
    this.saveLocal();
    return true;
  }

  renameBouquet(id, newLabel) {
    const item = this.items.find((b) => b.id === id);
    if (!item || !newLabel.trim()) return false;
    item.number = newLabel.trim().slice(0, 24);
    item.customTitle = true;
    this.saveLocal();
    return true;
  }

  resetToOfficial() {
    this.items = structuredClone(OFFICIAL_BOUQUETS);
    this.saveLocal();
  }

  exportJSON() {
    return JSON.stringify(this.items, null, 2);
  }

  importJSON(jsonStr) {
    const parsed = JSON.parse(jsonStr);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      throw new Error('Некорректный формат галереи');
    }
    this.items = parsed;
    this.saveLocal();
    return true;
  }

  verifyPin(pin) {
    if (String(pin).trim() === ADMIN_PIN) {
      this.isAdmin = true;
      return true;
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
