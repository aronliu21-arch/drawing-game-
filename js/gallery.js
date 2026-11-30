// Saved drawings. Each finished drawing is kept on the artist's own device
// (IndexedDB, so a few hundred PNGs fit) until a grown-up deletes it.
//   {id, artist, title, date:'YYYY-MM-DD', ts, png:Blob, exported:bool}
import { W, H } from './canvas.js';

const DB = 'doodle-dash', OS = 'drawings', UP = 'uploads';
let dbp = null;
function db() {
  if (!dbp) dbp = new Promise((res, rej) => {
    const r = indexedDB.open(DB, 2);
    r.onupgradeneeded = () => {
      const d = r.result;
      if (!d.objectStoreNames.contains(OS)) d.createObjectStore(OS, { keyPath: 'id' });
      if (!d.objectStoreNames.contains(UP)) d.createObjectStore(UP, { keyPath: 'id' });
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  return dbp;
}
async function tx(mode, fn, store = OS) {
  const d = await db();
  return new Promise((res, rej) => {
    const t = d.transaction(store, mode), s = t.objectStore(store);
    const out = fn(s);
    t.oncomplete = () => res(out && 'result' in out ? out.result : undefined);
    t.onerror = () => rej(t.error);
  });
}

export const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const clean = (s) => String(s || '').replace(/[\\/:*?"<>|]/g, '').trim() || 'Someone';
export const fileName = (d) => `${clean(d.artist)} - ${clean(d.title)} - ${d.date}.png`;

const STRIP = 56;
// PNG of the board with a small "Artist · Title · Date" strip under it.
export function renderPng(boardCanvas, artist, title, date) {
  const c = document.createElement('canvas'); c.width = W; c.height = H + STRIP;
  const x = c.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
  x.drawImage(boardCanvas, 0, 0, W, H);
  x.fillStyle = '#e7f5ff'; x.fillRect(0, H, W, STRIP);
  x.fillStyle = '#1b2a3a'; x.font = 'bold 26px ui-rounded, system-ui, sans-serif'; x.textBaseline = 'middle';
  x.fillText(`${artist} · ${title} · ${date}`, 20, H + STRIP / 2);
  x.textAlign = 'right'; x.fillStyle = '#5c6b7a'; x.font = '20px ui-rounded, system-ui, sans-serif';
  x.fillText('Doodle Dash ✏️', W - 20, H + STRIP / 2);
  return new Promise((res) => c.toBlob(res, 'image/png'));
}

export async function saveDrawing(boardCanvas, artist, title) {
  try {
    const date = today();
    const png = await renderPng(boardCanvas, artist, title, date);
    if (!png) return;
    const rec = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), artist, title, date, ts: Date.now(), png, exported: false };
    await tx('readwrite', (s) => s.put(rec));
    try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch (e) { /* ignore */ }
  } catch (e) { /* storage unavailable: skip quietly */ }
}

export async function listDrawings() {
  try { const all = await tx('readonly', (s) => s.getAll()); return (all || []).sort((a, b) => a.ts - b.ts); } catch (e) { return []; }
}
export async function markExported(ids) {
  try { await tx('readwrite', (s) => { for (const r of ids) s.put({ ...r, exported: true }); }); } catch (e) { /* ignore */ }
}
export async function markNew(recs) {
  try { await tx('readwrite', (s) => { for (const r of recs) s.put({ ...r, exported: false }); }); } catch (e) { /* ignore */ }
}
export async function deleteDrawings(ids) {
  try { await tx('readwrite', (s) => { for (const id of ids) s.delete(id); }); } catch (e) { /* ignore */ }
}

// Unique names inside one batch: a second "Lucas - frog - date" gets " (2)".
export function toFiles(recs) {
  const used = new Map();
  return recs.map((r) => {
    let n = fileName(r); const k = n.toLowerCase(); const c = (used.get(k) || 0) + 1; used.set(k, c);
    if (c > 1) n = n.replace(/\.png$/, ` (${c}).png`);
    return new File([r.png], n, { type: 'image/png', lastModified: r.ts });
  });
}

// ---- Google Photos upload queue (host device only) ----
// Each finished drawing waits here until the relay confirms it is in the album.
export async function queueUpload(boardCanvas, artist, title) {
  try {
    const date = today();
    const png = await renderPng(boardCanvas, artist, title, date);
    if (!png) return;
    const rec = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), artist, title, date, ts: Date.now(), png };
    await tx('readwrite', (s) => s.put(rec), UP);
  } catch (e) { /* storage unavailable */ }
}
export async function listUploads() {
  try { const all = await tx('readonly', (s) => s.getAll(), UP); return (all || []).sort((a, b) => a.ts - b.ts); } catch (e) { return []; }
}
export async function dropUpload(id) { try { await tx('readwrite', (s) => s.delete(id), UP); } catch (e) { /* ignore */ } }
