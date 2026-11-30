// Sends finished drawings to the owner's Google Photos album "Doodle Dash".
// Google Photos refuses uploads straight from a web page, so they go through a
// small Google Apps Script relay (server/photos-relay.gs) in the owner's account.
// Only a device where a grown-up typed the upload code sends anything; the code
// lives on that device, never in this public repo.
import { listUploads, dropUpload, fileName } from './gallery.js';

export const RELAY = 'https://script.google.com/macros/s/AKfycbyVdcyeBsdPv45lE1CZ0pCxiWarhOzHYYLtHYzbK-3Hqyw2ZEZWw1eN2H3jAh9rM9fGSA/exec';
const KEY = 'dd-photos-code';

export function getCode() { try { return localStorage.getItem(KEY) || ''; } catch (e) { return ''; } }
export function setCode(c) { try { if (c) localStorage.setItem(KEY, c); else localStorage.removeItem(KEY); } catch (e) { /* ignore */ } }
export const enabled = () => !!getCode() && RELAY.startsWith('https://');

const b64 = (blob) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = rej; r.readAsDataURL(blob); });

async function post(body) {
  // text/plain keeps this a "simple" request, which Apps Script accepts from any site.
  const r = await fetch(RELAY, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) });
  return r.json();
}

// Checks a code with the relay before saving it.
export async function testCode(code) {
  try { const j = await post({ key: code, ping: true }); return j.ok ? 'ok' : (j.error === 'wrong code' ? 'wrong' : 'error'); } catch (e) { return 'offline'; }
}

let busy = false;
// Upload everything waiting, oldest first. Returns how many went up.
export async function flush(onEach) {
  if (busy || !enabled()) return 0;
  busy = true; let n = 0;
  try {
    for (const rec of await listUploads()) {
      let j;
      try { j = await post({ key: getCode(), name: fileName(rec), caption: `${rec.artist} · ${rec.title} · ${rec.date}`, png: await b64(rec.png) }); } catch (e) { break; }
      if (!j || !j.ok) { if (j && j.error === 'wrong code') break; break; }
      await dropUpload(rec.id); n++;
      if (onEach) onEach(rec);
    }
  } finally { busy = false; }
  return n;
}
export async function waiting() { return (await listUploads()).length; }
