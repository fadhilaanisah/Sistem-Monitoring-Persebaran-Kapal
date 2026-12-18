const DB_NAME = 'ais-maritime-monitoring';
const DB_VERSION = 1;
const STORE = 'datasets';
const ACTIVE_KEY = 'active';

function openDatabase() {
  return new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) {
      reject(new Error('Browser ini tidak mendukung IndexedDB.'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) {
        request.result.createObjectStore(STORE);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Basis data browser gagal dibuka.'));
  });
}

export async function saveDataset(dataset) {
  const db = await openDatabase();
  try {
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(dataset, ACTIVE_KEY);
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error || new Error('Dataset tidak dapat disimpan.'));
      tx.onabort = () => reject(tx.error || new Error('Penyimpanan dataset dibatalkan.'));
    });
  } finally {
    db.close();
  }
}

export async function loadDataset() {
  const db = await openDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const request = db.transaction(STORE, 'readonly').objectStore(STORE).get(ACTIVE_KEY);
      request.onsuccess = () => resolve(request.result || null);
      request.onerror = () => reject(request.error || new Error('Dataset tidak dapat dibaca.'));
    });
  } finally {
    db.close();
  }
}

export async function deleteDataset() {
  const db = await openDatabase();
  try {
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).delete(ACTIVE_KEY);
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error || new Error('Dataset tidak dapat dihapus.'));
    });
  } finally {
    db.close();
  }
}

const DEFAULTS = { cpa: 0.5, tcpa: 20 };
export function getSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem('ais-monitoring-settings') || '{}');
    return {
      cpa: Number.isFinite(+saved.cpa) && +saved.cpa >= 0.1 && +saved.cpa <= 3 ? +saved.cpa : DEFAULTS.cpa,
      tcpa: Number.isFinite(+saved.tcpa) && +saved.tcpa >= 5 && +saved.tcpa <= 60 ? +saved.tcpa : DEFAULTS.tcpa
    };
  } catch (error) {
    console.warn('Pengaturan lokal tidak dapat dibaca; nilai awal digunakan.', error);
    return { ...DEFAULTS };
  }
}

export function saveSettings(settings) {
  localStorage.setItem('ais-monitoring-settings', JSON.stringify(settings));
}
