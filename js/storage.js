import { OFFICIAL_BOUQUETS } from './presets.js';

const STORAGE_KEY = 'bouquet_atelier_gallery_v3';
const ADMIN_PIN = '1104'; // Default admin PIN (Жансырым can change anytime!)

// Optional remote sync endpoint (e.g. Cloudflare Worker / Supabase REST)
// Leave empty for pure localStorage mode; plug in URL + key when deploying cloud sync.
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
        if (Array.isArray(parsed) && parsed.length >= 2) {
          // Keep official subtitles synced cleanly without wiping saved custom bouquets
          for (const off of OFFICIAL_BOUQUETS) {
            const match = parsed.find((x) => x.id === off.id);
            if (match && !match.customTitle) {
              match.subtitle = off.subtitle;
            }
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
      if (Array.isArray(remoteItems) && remoteItems.length >= 2) {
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
    // Keep №1, №2 intact; sequentially number subsequent entries unless custom-titled
    this.items.forEach((item, idx) => {
      if (!item.customTitle) {
        item.number = `№${idx + 1}`;
      }
    });
  }

  addBouquet(config, { official = false, customTitle = '' } = {}) {
    const num = customTitle || this.nextNumberLabel();
    const entry = {
      id: `b-${Date.now()}-${Math.floor(Math.random() * 999)}`,
      number: num,
      customTitle: !!customTitle,
      official,
      presetType: config.presetType || null,
      subtitle: config.subtitle || 'кастомный букет',
      wrap: config.wrap || 'vellum',
      ribbon: config.ribbon || '#f5efe6',
      palette: config.palette || 'blush',
      seed: config.seed || Math.floor(Math.random() * 99999),
      counts: { ...(config.counts || {}) },
      vase: config.vase ? { ...config.vase } : null,
      createdAt: new Date().toISOString(),
    };
    this.items.push(entry);
    this.renumberCustom();
    this.saveLocal();
    return entry;
  }

  deleteBouquet(id) {
    const idx = this.items.findIndex((b) => b.id === id);
    if (idx === -1) return false;
    // Prevent accidental deletion of №1 & №2 unless admin explicitly confirms
    if (this.items[idx].official && !this.isAdmin) return false;
    this.items.splice(idx, 1);
    this.renumberCustom();
    this.saveLocal();
    return true;
  }

  renameBouquet(id, newLabel) {
    const item = this.getById(id);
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
