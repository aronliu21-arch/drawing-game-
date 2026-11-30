// Doodle Dash → Google Photos relay (Google Apps Script web app).
// Google Photos blocks uploads sent straight from a web page, so the host's
// game posts each finished drawing here and this script adds it to the
// "Doodle Dash" album in the owner's Google Photos.
// The upload code is kept in Script Properties (key CODE), never in this repo.
const API = 'https://photoslibrary.googleapis.com/v1/';

function doPost(e) {
  try {
    const d = JSON.parse(e.postData.contents);
    const code = PropertiesService.getScriptProperties().getProperty('CODE');
    if (!code || d.key !== code) return out_({ ok: false, error: 'wrong code' });
    if (d.ping) return out_({ ok: true });
    const name = String(d.name || 'drawing.png').slice(0, 200);
    const up = UrlFetchApp.fetch(API + 'uploads', {
      method: 'post', contentType: 'application/octet-stream', payload: Utilities.base64Decode(d.png), muteHttpExceptions: true,
      headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken(), 'X-Goog-Upload-Content-Type': 'image/png', 'X-Goog-Upload-Protocol': 'raw', 'X-Goog-Upload-File-Name': name },
    });
    if (up.getResponseCode() >= 300) throw new Error('upload ' + up.getContentText());
    const res = api_('mediaItems:batchCreate', { albumId: albumId_(), newMediaItems: [{ description: String(d.caption || '').slice(0, 1000), simpleMediaItem: { uploadToken: up.getContentText(), fileName: name } }] });
    const r = res.newMediaItemResults && res.newMediaItemResults[0];
    return out_({ ok: !!(r && r.mediaItem), status: r && r.status });
  } catch (err) {
    return out_({ ok: false, error: String(err).slice(0, 300) });
  }
}

function api_(path, body) {
  const r = UrlFetchApp.fetch(API + path, { method: 'post', contentType: 'application/json', payload: JSON.stringify(body), muteHttpExceptions: true, headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() } });
  if (r.getResponseCode() >= 300) throw new Error(path + ' ' + r.getContentText());
  return JSON.parse(r.getContentText());
}

// Create the album once (by this app, so the Photos API may add to it).
function albumId_() {
  const p = PropertiesService.getScriptProperties();
  let id = p.getProperty('ALBUM');
  if (id) return id;
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    id = p.getProperty('ALBUM');
    if (!id) { id = api_('albums', { album: { title: 'Doodle Dash' } }).id; p.setProperty('ALBUM', id); }
    return id;
  } finally { lock.releaseLock(); }
}

function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

// Run once from the editor: asks for permission and creates the album.
function setup() { Logger.log('Album id: ' + albumId_()); }
