/*
 * Local picture gallery for "make your own background".
 * Uploads are kept in IndexedDB so they survive a reload or a closed tab.
 * Nothing leaves the device: no network calls, no uploads, no sync.
 */
const DB_NAME = 'rpm-gallery';
const DB_VERSION = 1;
const STORE = 'pictures';
const THUMB_WIDTH = 240;

export const GALLERY_LIMIT = 24;
const MAX_TOTAL_BYTES = 96 * 1024 * 1024;

let dbPromise = null;

const supported = () => typeof indexedDB !== 'undefined' && typeof createImageBitmap === 'function';

function openDB() {
  if (!supported()) return Promise.reject(new Error('Gallery storage is unavailable in this browser.'));
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE)) {
          const store = db.createObjectStore(STORE, { keyPath: 'id' });
          store.createIndex('added', 'added');
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('Gallery storage is unavailable.'));
      request.onblocked = () => reject(new Error('Gallery storage is blocked by another tab.'));
    });
    dbPromise.catch(() => { dbPromise = null; });
  }
  return dbPromise;
}

function done(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Gallery storage failed.'));
  });
}

function committed(transaction) {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error || new Error('Gallery storage failed.'));
    transaction.onabort = () => reject(transaction.error || new Error('Gallery storage failed.'));
  });
}

function newId() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

async function makeThumb(bitmap) {
  const width = Math.min(THUMB_WIDTH, bitmap.width);
  const height = Math.max(1, Math.round((bitmap.height * width) / bitmap.width));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  context.imageSmoothingQuality = 'high';
  context.drawImage(bitmap, 0, 0, width, height);
  return canvas.toDataURL('image/jpeg', 0.72);
}

export function gallerySupported() {
  return supported();
}

/** Newest first, metadata only (blob stays in the database). */
export async function listPictures() {
  const db = await openDB();
  const rows = (await done(db.transaction(STORE, 'readonly').objectStore(STORE).getAll())) || [];
  return rows
    .sort((a, b) => (b.added || 0) - (a.added || 0))
    .map(({ blob, ...meta }) => meta);
}

export async function readPicture(id) {
  const db = await openDB();
  return done(db.transaction(STORE, 'readonly').objectStore(STORE).get(id));
}

/** Store an uploaded picture; trims the oldest entries past the limits. */
export async function addPicture(file) {
  const db = await openDB();
  const bitmap = await createImageBitmap(file);
  let thumb;
  try {
    thumb = await makeThumb(bitmap);
    const record = {
      id: newId(),
      name: file.name || 'picture',
      type: file.type || 'image/png',
      size: file.size || 0,
      width: bitmap.width,
      height: bitmap.height,
      added: Date.now(),
      thumb,
      blob: file,
    };
    const transaction = db.transaction(STORE, 'readwrite');
    transaction.objectStore(STORE).put(record);
    await committed(transaction);
    await trim(record.id);
    return record;
  } finally {
    if (bitmap.close) bitmap.close();
  }
}

async function deleteMany(ids) {
  if (!ids.length) return;
  const db = await openDB();
  const transaction = db.transaction(STORE, 'readwrite');
  const store = transaction.objectStore(STORE);
  for (const id of ids) store.delete(id);
  await committed(transaction);
}

async function trim(keepId) {
  const db = await openDB();
  const rows = (await done(db.transaction(STORE, 'readonly').objectStore(STORE).getAll())) || [];
  const oldestFirst = rows.sort((a, b) => (a.added || 0) - (b.added || 0));
  let total = oldestFirst.reduce((sum, row) => sum + (row.size || 0), 0);
  const drop = [];
  for (const row of oldestFirst) {
    if (oldestFirst.length - drop.length <= GALLERY_LIMIT && total <= MAX_TOTAL_BYTES) break;
    if (row.id === keepId) continue;
    drop.push(row.id);
    total -= row.size || 0;
  }
  await deleteMany(drop);
  return drop;
}

export async function removePicture(id) {
  await deleteMany([id]);
}

export async function clearPictures() {
  const db = await openDB();
  const transaction = db.transaction(STORE, 'readwrite');
  transaction.objectStore(STORE).clear();
  await committed(transaction);
}
