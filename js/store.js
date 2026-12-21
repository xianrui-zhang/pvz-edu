/* ============================================
 * store.js — 本地数据存储层（IndexedDB，自动降级）
 * 数据库 pvz-edu-db：
 *   - stats : 学习答题记录（自增主键，可长期累计）
 *   - kv    : 自定义题库等键值数据
 * 浏览器不支持/禁用 IndexedDB 时自动退回 localStorage（再退回内存）
 * ============================================ */
'use strict';

const LocalDB = {
  DB_NAME: 'pvz-edu-db',
  DB_VER: 1,
  _db: null,
  _idb: false,
  _memStats: [],
  _memKV: {},
  ready: null,

  _lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
  _lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
  _lsRemove(k) { try { localStorage.removeItem(k); } catch (e) {} },

  init() {
    this.ready = new Promise((resolve) => {
      let done = false;
      const finish = () => { if (!done) { done = true; resolve(this); } };
      try {
        if (!window.indexedDB) { finish(); return; }
        const req = indexedDB.open(this.DB_NAME, this.DB_VER);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains('stats')) {
            const st = db.createObjectStore('stats', { keyPath: 'id', autoIncrement: true });
            st.createIndex('time', 'time');
            st.createIndex('kp', 'kp');
            st.createIndex('subject', 'subject');
          }
          if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv', { keyPath: 'key' });
        };
        req.onsuccess = () => {
          this._db = req.result;
          this._idb = true;
          this._db.onversionchange = () => { try { this._db.close(); } catch (e) {} };
          finish();
        };
        req.onerror = () => { console.warn('IndexedDB 打开失败，改用 localStorage 存储', req.error); finish(); };
        req.onblocked = () => { console.warn('IndexedDB 被其他页面占用，暂用 localStorage 存储'); finish(); };
      } catch (e) {
        console.warn('IndexedDB 不可用，改用 localStorage 存储', e);
        finish();
      }
    });
    return this.ready;
  },

  usingIDB() { return this._idb && !!this._db; },

  _req(r) {
    return new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  },

  async loadStats() {
    if (this.usingIDB()) {
      try {
        const store = this._db.transaction('stats', 'readonly').objectStore('stats');
        return (await this._req(store.getAll())) || [];
      } catch (e) { console.warn('读取 IndexedDB 统计失败', e); return []; }
    }
    // 降级：localStorage（不可用时退回内存）
    try {
      const raw = this._lsGet('pvzEduStats');
      if (raw) return JSON.parse(raw) || [];
    } catch (e) {}
    return this._memStats.slice();
  },

  async addStat(rec) {
    if (this.usingIDB()) {
      return new Promise((resolve, reject) => {
        try {
          const tx = this._db.transaction('stats', 'readwrite');
          tx.objectStore('stats').add(rec);
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
          tx.onabort = () => reject(tx.error);
        } catch (e) { reject(e); }
      });
    }
    this._memStats.push(rec);
    if (this._memStats.length > 2000) this._memStats = this._memStats.slice(-2000);
    try { this._lsSet('pvzEduStats', JSON.stringify(this._memStats)); } catch (e) {}
  },

  async clearStats() {
    this._memStats = [];
    this._lsRemove('pvzEduStats');
    if (this.usingIDB()) {
      await new Promise((resolve, reject) => {
        try {
          const tx = this._db.transaction('stats', 'readwrite');
          tx.objectStore('stats').clear();
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        } catch (e) { reject(e); }
      });
    }
  },

  async getKV(key) {
    if (this.usingIDB()) {
      try {
        const store = this._db.transaction('kv', 'readonly').objectStore('kv');
        const row = await this._req(store.get(key));
        return row ? row.value : null;
      } catch (e) { console.warn('读取 IndexedDB 配置失败', key, e); return null; }
    }
    try {
      const raw = this._lsGet('pvzEduKV:' + key);
      if (raw) return JSON.parse(raw);
    } catch (e) {}
    return this._memKV[key] !== undefined ? this._memKV[key] : null;
  },

  async setKV(key, value) {
    this._memKV[key] = value;
    if (this.usingIDB()) {
      return new Promise((resolve, reject) => {
        try {
          const tx = this._db.transaction('kv', 'readwrite');
          tx.objectStore('kv').put({ key, value });
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        } catch (e) { reject(e); }
      });
    }
    try { this._lsSet('pvzEduKV:' + key, JSON.stringify(value)); } catch (e) {}
  },

  async removeKV(key) {
    delete this._memKV[key];
    if (this.usingIDB()) {
      return new Promise((resolve, reject) => {
        try {
          const tx = this._db.transaction('kv', 'readwrite');
          tx.objectStore('kv').delete(key);
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        } catch (e) { reject(e); }
      });
    }
    this._lsRemove('pvzEduKV:' + key);
  },
};

LocalDB.init();
