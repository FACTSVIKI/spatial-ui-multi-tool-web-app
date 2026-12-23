// Core: helpers, settings, library (IndexedDB), capabilities, dialogs, toasts, router.

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const icon = (id, cls = '') => `<svg class="${cls}"><use href="#i-${id}"/></svg>`;
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

export function fmtTime(s, ms = false) {
  if (!isFinite(s) || s < 0) s = 0;
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = Math.floor(s % 60);
  const base = (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(sec).padStart(2, '0');
  return ms ? base + '.' + String(Math.floor((s % 1) * 10)) : base;
}
export function fmtBytes(b) {
  if (!b && b !== 0) return '';
  const u = ['B', 'KB', 'MB', 'GB']; let i = 0;
  while (b >= 1024 && i < 3) { b /= 1024; i++; }
  return (i ? b.toFixed(b < 10 ? 1 : 0) : b) + ' ' + u[i];
}
export function h(html) { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; }
export function baseName(n) { return String(n || 'file').replace(/\.[a-z0-9]+$/i, ''); }

// ---------- settings ----------
const SKEY = 'jc.settings.v1';
export const DEFAULTS = {
  accent: 'purple', space: 'comfortable', text: 'normal', motion: 'on', hoverTips: true,
  exportFormat: 'auto', resolution: '1080', fps: 30, quality: 'balanced', audioFormat: 'mp3',
  loudness: -14, noise: 'balanced', captionStyle: 'clean', captionPos: 'bottom', captionFont: 'Plus Jakarta Sans',
  aiEnabled: true, aiTier: 'default', autosave: 30, saveExports: true, notifySound: true, recentCount: 20,
  dubLang: 'Hindi', voiceName: 'buttery', voiceRate: 1,
};
export const ACCENTS = { purple: ['#8b5cf6', '#a78bfa'], blue: ['#3b82f6', '#60a5fa'], green: ['#10b981', '#34d399'], orange: ['#f97316', '#fb923c'], pink: ['#ec4899', '#f472b6'] };
export const settings = (() => {
  let s = { ...DEFAULTS };
  try { Object.assign(s, JSON.parse(localStorage.getItem(SKEY) || '{}')); } catch {}
  return s;
})();
export function saveSettings(patch) {
  Object.assign(settings, patch || {});
  try { localStorage.setItem(SKEY, JSON.stringify(settings)); } catch {}
  applySettings();
}
export function applySettings() {
  const r = document.documentElement, a = ACCENTS[settings.accent] || ACCENTS.purple;
  r.style.setProperty('--ac', a[0]); r.style.setProperty('--ac2', a[1]);
  r.style.setProperty('--acs', a[0] + '2e');
  r.dataset.space = settings.space; r.dataset.text = settings.text; r.dataset.motion = settings.motion;
}
export function lsGet(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } }
export function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }

// ---------- library (IndexedDB) ----------
let dbp;
function db() {
  if (dbp) return dbp;
  dbp = new Promise((res, rej) => {
    try {
      const r = indexedDB.open('jinncreator', 1);
      r.onupgradeneeded = () => { r.result.createObjectStore('files', { keyPath: 'id' }); };
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    } catch (e) { rej(e); }
  });
  return dbp;
}
const memLib = new Map(); // fallback when IDB is missing
const listeners = new Set();
export const lib = {
  on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  emit() { listeners.forEach((f) => { try { f(); } catch {} }); },
  async put(item) {
    try { const d = await db(); await new Promise((res, rej) => { const t = d.transaction('files', 'readwrite'); t.objectStore('files').put(item); t.oncomplete = res; t.onerror = () => rej(t.error); }); }
    catch { memLib.set(item.id, item); }
    lib.emit(); return item;
  },
  async add(blob, meta = {}) {
    const item = { id: uid(), name: meta.name || blob.name || 'Untitled', type: blob.type || meta.type || '', size: blob.size, blob, created: Date.now(), source: meta.source || 'upload', starred: false, ...meta };
    item.kind = kindOf(item.type, item.name);
    try { Object.assign(item, await probe(blob, item.kind)); } catch {}
    return lib.put(item);
  },
  async all() {
    let out = [];
    try { const d = await db(); out = await new Promise((res, rej) => { const r = d.transaction('files').objectStore('files').getAll(); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); }
    catch { out = [...memLib.values()]; }
    return out.sort((a, b) => b.created - a.created);
  },
  async get(id) {
    try { const d = await db(); return await new Promise((res) => { const r = d.transaction('files').objectStore('files').get(id); r.onsuccess = () => res(r.result); r.onerror = () => res(null); }); }
    catch { return memLib.get(id); }
  },
  async del(id) {
    try { const d = await db(); await new Promise((res) => { const t = d.transaction('files', 'readwrite'); t.objectStore('files').delete(id); t.oncomplete = res; t.onerror = res; }); } catch { memLib.delete(id); }
    lib.emit();
  },
  async update(id, patch) { const it = await lib.get(id); if (it) { Object.assign(it, patch); await lib.put(it); } },
  async clear(source) { for (const it of await lib.all()) if (!source || it.source === source) await lib.del(it.id); },
};
export function kindOf(type = '', name = '') {
  if (type.startsWith('video') || /\.(mp4|mov|mkv|webm|m4v|avi)$/i.test(name)) return 'video';
  if (type.startsWith('audio') || /\.(mp3|wav|m4a|aac|flac|ogg|opus)$/i.test(name)) return 'audio';
  if (type.startsWith('image') || /\.(png|jpe?g|gif|webp|bmp)$/i.test(name)) return 'image';
  return 'other';
}
const urlCache = new WeakMap();
export function urlOf(item) {
  const b = item.blob || item;
  if (!urlCache.has(b)) urlCache.set(b, URL.createObjectURL(b));
  return urlCache.get(b);
}
async function probe(blob, kind) {
  const url = URL.createObjectURL(blob);
  try {
    if (kind === 'video' || kind === 'audio') {
      const m = document.createElement(kind === 'video' ? 'video' : 'audio');
      m.preload = 'metadata'; m.muted = true; m.src = url;
      await new Promise((res, rej) => { m.onloadedmetadata = res; m.onerror = () => rej(new Error('Unreadable media')); setTimeout(() => rej(new Error('timeout')), 15000); });
      let duration = m.duration;
      if (!isFinite(duration)) { // webm from MediaRecorder lacks duration until scanned
        m.currentTime = 1e7; await new Promise((r) => { m.ondurationchange = r; m.onseeked = r; setTimeout(r, 3000); }); duration = m.duration; m.currentTime = 0;
      }
      const out = { duration: isFinite(duration) ? duration : 0 };
      if (kind === 'video') {
        out.w = m.videoWidth; out.h = m.videoHeight;
        try {
          m.currentTime = Math.min(1, (out.duration || 2) * 0.2);
          await new Promise((r) => { m.onseeked = r; setTimeout(r, 4000); });
          out.thumb = frameData(m, 320);
        } catch {}
      }
      return out;
    }
    if (kind === 'image') {
      const im = new Image(); im.src = url; await im.decode();
      return { w: im.naturalWidth, h: im.naturalHeight, thumb: frameData(im, 320) };
    }
  } finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
  return {};
}
export function frameData(src, maxW = 320) {
  const w0 = src.videoWidth || src.naturalWidth || src.width, h0 = src.videoHeight || src.naturalHeight || src.height;
  if (!w0) return '';
  const w = Math.min(maxW, w0), hh = Math.round(h0 * w / w0);
  const c = document.createElement('canvas'); c.width = w; c.height = hh;
  c.getContext('2d').drawImage(src, 0, 0, w, hh);
  return c.toDataURL('image/jpeg', 0.72);
}

// ---------- capabilities (Claude runtime) ----------
const capCache = {};
export function cap(name) {
  if (!(name in capCache)) {
    capCache[name] = (async () => {
      try {
        if (!window.claude || typeof window.claude.use !== 'function') return null;
        return await Promise.race([window.claude.use(name), sleep(20000).then(() => null)]);
      } catch { return null; }
    })();
  }
  return capCache[name];
}
export const inClaude = () => !!(window.claude && typeof window.claude.use === 'function');

// Ask Claude. Returns text. Throws {code,message}.
export async function ask(prompt, opts = {}) {
  if (!settings.aiEnabled) throw { code: 'disabled', message: 'AI features are turned off in Settings.' };
  const s = await cap('sample');
  if (!s) throw { code: 'unavailable', message: 'Claude is not available in this view. Open the app inside Claude to use AI features.' };
  const o = { modelTier: opts.tier || settings.aiTier, ...opts };
  delete o.tier;
  const r = await s(prompt, o);
  return r.text;
}
export async function askJSON(prompt, opts = {}) {
  const t = await ask(prompt + '\n\nReply with JSON only, no prose, no code fences.', opts);
  const m = t.match(/[\[{][\s\S]*[\]}]/);
  if (!m) throw { code: 'parse', message: 'Claude replied without JSON.' };
  return JSON.parse(m[0]);
}

// ---------- saving files ----------
const OK_EXT = /\.(gif|png|jpe?g|webp|mp4|webm|txt|json|md|csv|mp3|m4a|html|svg|pdf|zip)$/i;
export async function saveFile(blob, filename) {
  const d = await cap('downloads');
  if (d) {
    let name = filename;
    if (!OK_EXT.test(name)) name = name + '.txt';
    try { await d.save({ filename: name, data: blob }); toast('Saved ' + name, 'ok'); return true; }
    catch (e) {
      if (e && e.code === 'declined') { toast('Save cancelled'); return false; }
      if (e && e.code === 'rate_limited') { toast('A save prompt is already open — try again in a moment', 'err'); return false; }
      if (e && e.code === 'rejected_extension') { toast('This file type cannot be saved from this view', 'err'); return false; }
      if (e && e.code === 'host_unavailable') { toast('This app cannot save files here — open it in a browser on a computer', 'err'); return false; }
      if (inClaude()) { toast('Saving is not available here', 'err'); return false; }
    }
  }
  try {
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    toast('Downloading ' + filename, 'ok'); return true;
  } catch { toast('Saving is not available here', 'err'); return false; }
}
export async function copyText(t) {
  try { await navigator.clipboard.writeText(t); toast('Copied', 'ok'); }
  catch { toast('Copy was blocked — select the text and copy it yourself', 'err'); }
}

// ---------- toasts / tips ----------
export function toast(msg, kind = '') {
  const t = h(`<div class="toast ${kind}">${kind === 'ok' ? icon('check') : kind === 'err' ? icon('info') : ''}<span></span></div>`);
  t.querySelector('span').textContent = msg;
  $('#toasts').appendChild(t);
  setTimeout(() => { t.style.transition = 'opacity .3s'; t.style.opacity = 0; setTimeout(() => t.remove(), 320); }, kind === 'err' ? 5200 : 2800);
}
export function chime() {
  if (!settings.notifySound) return;
  try {
    const c = new AudioContext(), o = c.createOscillator(), g = c.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(880, c.currentTime); o.frequency.setValueAtTime(1320, c.currentTime + 0.12);
    g.gain.setValueAtTime(0.0001, c.currentTime); g.gain.exponentialRampToValueAtTime(0.12, c.currentTime + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 0.5);
    o.connect(g).connect(c.destination); o.start(); o.stop(c.currentTime + 0.55); setTimeout(() => c.close(), 800);
  } catch {}
}

// ---------- dialogs ----------
export function dialog({ title, sub = '', body = '', foot = '', size = '', onClose } = {}) {
  const s = h(`<div class="scrim" role="dialog" aria-modal="true"><div class="dialog ${size}">
    <div class="dh"><div><h2></h2>${sub ? '<p></p>' : ''}</div><button class="btn ghost icon" data-x aria-label="Close">${icon('x')}</button></div>
    <div class="db"></div>${foot !== null ? '<div class="df"></div>' : ''}</div></div>`);
  s.querySelector('h2').textContent = title || '';
  if (sub) s.querySelector('.dh p').textContent = sub;
  const b = s.querySelector('.db'); typeof body === 'string' ? (b.innerHTML = body) : b.appendChild(body);
  const f = s.querySelector('.df'); if (f) typeof foot === 'string' ? (f.innerHTML = foot) : f.appendChild(foot);
  if (f && !foot) f.remove();
  const prevFocus = document.activeElement;
  const close = () => { s.remove(); document.removeEventListener('keydown', onKey, true); onClose && onClose(); prevFocus && prevFocus.focus && prevFocus.focus(); };
  const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
  document.addEventListener('keydown', onKey, true);
  s.addEventListener('mousedown', (e) => { if (e.target === s) close(); });
  s.querySelector('[data-x]').onclick = close;
  $('#layer').appendChild(s);
  setTimeout(() => { const fi = s.querySelector('input,textarea,select,button:not([data-x])'); fi && fi.focus(); }, 30);
  return { el: s, body: b, foot: f, close };
}
export function confirmBox(title, text, okLabel = 'Continue', danger = false) {
  return new Promise((res) => {
    const d = dialog({ title, size: 'sm', body: `<p class="mute"></p>`, foot: `<button class="btn ghost" data-c>Cancel</button><button class="btn ${danger ? 'danger' : 'pri'}" data-o></button>`, onClose: () => res(false) });
    d.body.querySelector('p').textContent = text; d.foot.querySelector('[data-o]').textContent = okLabel;
    d.foot.querySelector('[data-c]').onclick = () => d.close();
    d.foot.querySelector('[data-o]').onclick = () => { res(true); d.close(); };
  });
}

// Job progress dialog
export function job(title, stages = []) {
  let cancelled = false; const handlers = [];
  const d = dialog({
    title, size: 'sm', body: `<div class="stack"><div class="row between"><b class="jl">Starting…</b><span class="tc jp">0%</span></div><div class="prog ind"><i></i></div>
    ${stages.length ? `<div class="stagelist">${stages.map((s, i) => `<div data-s="${i}"><i>${i + 1}</i><span>${esc(s)}</span></div>`).join('')}</div>` : ''}
    <p class="small dim">Keep this tab visible while it runs — browsers slow down hidden tabs.</p></div>`,
    foot: `<button class="btn ghost" data-c>Cancel</button>`,
    onClose: () => { cancelled = true; handlers.forEach((f) => f()); },
  });
  d.foot.querySelector('[data-c]').onclick = () => d.close();
  const api = {
    get cancelled() { return cancelled; },
    onCancel(f) { handlers.push(f); },
    set(p, label) {
      const pr = d.el.querySelector('.prog'); if (p == null) pr.classList.add('ind'); else { pr.classList.remove('ind'); pr.querySelector('i').style.width = clamp(p * 100, 0, 100) + '%'; d.el.querySelector('.jp').textContent = Math.round(p * 100) + '%'; }
      if (label) d.el.querySelector('.jl').textContent = label;
    },
    stage(i) { $$('[data-s]', d.el).forEach((x) => { const n = +x.dataset.s; x.className = n < i ? 'ok' : n === i ? 'run' : ''; x.querySelector('i').innerHTML = n < i ? '✓' : n + 1; }); },
    done() { handlers.length = 0; cancelled = false; d.close(); },
  };
  return api;
}

// ---------- media picker ----------
export function pickMedia({ accept = 'video', title, sub, multiple = false } = {}) {
  return new Promise(async (resolve) => {
    let tab = 'library', filter = 'all', q = '', sel = new Set(), items = [];
    const acceptAttr = { video: 'video/*', audio: 'audio/*,video/*', image: 'image/*', any: 'video/*,audio/*,image/*', media: 'video/*,image/*' }[accept] || '*/*';
    const okKind = (k) => accept === 'any' ? k !== 'other' : accept === 'audio' ? (k === 'audio' || k === 'video') : accept === 'media' ? (k === 'video' || k === 'image') : k === accept;
    const body = h(`<div class="stack">
      <div class="row"><div class="seg" style="flex:none"><button data-t="library" class="on">${icon('folder')} Library</button><button data-t="made">Made here</button><button data-t="link">${icon('link')} From a link</button></div><span class="sp"></span>
      <label class="btn sm">${icon('up')} Browse…<input type="file" accept="${acceptAttr}" ${multiple ? 'multiple' : ''} hidden></label></div>
      <div class="pane"></div></div>`);
    const d = dialog({ title: title || 'Choose a file', sub: sub || (multiple ? 'Pick one or more' : 'Pick one'), body, foot: `<span class="small dim selinfo">Nothing selected</span><span class="sp"></span><button class="btn ghost" data-c>Cancel</button><button class="btn pri" data-u disabled>Use this file</button>`, onClose: () => resolve(multiple ? [] : null) });
    const done = (val) => { resolve(val); d.close(); };
    const fin = body.querySelector('input[type=file]');
    const takeFiles = async (files) => {
      const added = [];
      for (const f of files) added.push(await lib.add(f, { source: 'upload' }));
      if (added.length) done(multiple ? added : added[0]);
    };
    fin.onchange = () => takeFiles([...fin.files]);
    d.el.addEventListener('dragover', (e) => { e.preventDefault(); });
    d.el.addEventListener('drop', (e) => { e.preventDefault(); takeFiles([...e.dataTransfer.files]); });
    d.foot.querySelector('[data-c]').onclick = () => d.close();
    d.foot.querySelector('[data-u]').onclick = () => { const arr = items.filter((i) => sel.has(i.id)); done(multiple ? arr : arr[0]); };
    body.querySelectorAll('[data-t]').forEach((b) => b.onclick = () => { tab = b.dataset.t; body.querySelectorAll('[data-t]').forEach((x) => x.classList.toggle('on', x === b)); render(); });
    async function render() {
      const pane = body.querySelector('.pane');
      if (tab === 'link') {
        pane.innerHTML = `<div class="stack"><label class="f">Direct link to a media file<input type="url" placeholder="https://example.com/video.mp4"></label>
        <div class="note">${icon('info')}<span>Only direct file links from servers that allow it can be fetched by a browser. Video-site pages (YouTube, Instagram) need their own download first. Only fetch material you own or are licensed to use.</span></div>
        <div class="row end"><button class="btn pri" data-f>Fetch file</button></div></div>`;
        pane.querySelector('[data-f]').onclick = async () => {
          const url = pane.querySelector('input').value.trim(); if (!/^https?:\/\//.test(url)) return toast('Enter a full https:// link', 'err');
          try { const it = await fetchToLibrary(url); done(multiple ? [it] : it); } catch (e) { toast(e.message || 'Could not fetch that link', 'err'); }
        };
        return;
      }
      items = (await lib.all()).filter((i) => okKind(i.kind) && (tab === 'made' ? i.source !== 'upload' : true) && (filter === 'starred' ? i.starred : true) && (!q || i.name.toLowerCase().includes(q)));
      if (filter === 'recent') items = items.slice(0, 12);
      pane.innerHTML = `<div class="stack"><div class="row"><input type="search" placeholder="Search by name…" style="flex:1" value="${esc(q)}"><div class="chips"><button class="chip ${filter === 'all' ? 'on' : ''}" data-fl="all">All</button><button class="chip ${filter === 'recent' ? 'on' : ''}" data-fl="recent">Recent</button><button class="chip ${filter === 'starred' ? 'on' : ''}" data-fl="starred">Starred</button></div></div>
        ${items.length ? `<div class="thumbs">${items.map(thumbHTML).join('')}</div>` : `<div class="drop"><div class="empty">${icon('folder')}<b>Nothing here yet</b><span>Drop a file onto this window or press Browse.</span></div></div>`}</div>`;
      const si = pane.querySelector('input[type=search]'); si.oninput = () => { q = si.value.toLowerCase(); const pos = si.selectionStart; render().then(() => { const n = body.querySelector('input[type=search]'); n.focus(); n.setSelectionRange(pos, pos); }); };
      pane.querySelectorAll('[data-fl]').forEach((b) => b.onclick = () => { filter = b.dataset.fl; render(); });
      pane.querySelectorAll('.thumb').forEach((t) => {
        t.onclick = () => { const id = t.dataset.id; if (!multiple) sel.clear(); sel.has(id) ? sel.delete(id) : sel.add(id); upd(); };
        t.ondblclick = () => { const it = items.find((i) => i.id === t.dataset.id); done(multiple ? [it] : it); };
      });
      upd();
    }
    function upd() {
      body.querySelectorAll('.thumb').forEach((t) => t.classList.toggle('sel', sel.has(t.dataset.id)));
      const n = sel.size; d.foot.querySelector('[data-u]').disabled = !n;
      d.foot.querySelector('.selinfo').textContent = n ? (n === 1 ? items.find((i) => sel.has(i.id))?.name : n + ' selected') : 'Nothing selected';
    }
    render();
  });
}
export function thumbHTML(i) {
  const bg = i.thumb ? `style="background-image:url('${i.thumb}')"` : '';
  const ic = i.kind === 'audio' ? icon('music') : i.kind === 'image' ? '' : i.thumb ? '' : icon('video');
  return `<button class="thumb" data-id="${esc(i.id)}" type="button"><div class="im" ${bg}>${ic}${i.duration ? `<span class="du">${fmtTime(i.duration)}</span>` : ''}</div>
  ${i.starred ? `<span class="st">${icon('star')}</span>` : ''}<div class="nm">${esc(i.name)}</div><div class="mt">${i.w ? i.w + '×' + i.h + ' · ' : ''}${fmtBytes(i.size)}</div></button>`;
}
export async function fetchToLibrary(url) {
  let r;
  try { r = await fetch(url, { mode: 'cors' }); } catch { throw new Error('The browser blocked this link (the server does not allow it, or this view blocks outside requests).'); }
  if (!r.ok) throw new Error('The server answered ' + r.status);
  const b = await r.blob();
  const name = decodeURIComponent(url.split('?')[0].split('/').pop() || 'download');
  return lib.add(new File([b], name, { type: b.type }), { source: 'link' });
}

// ---------- drop zone helper ----------
export function dropZone(el, onFiles) {
  el.addEventListener('dragover', (e) => { e.preventDefault(); el.classList.add('over'); });
  el.addEventListener('dragleave', () => el.classList.remove('over'));
  el.addEventListener('drop', async (e) => { e.preventDefault(); el.classList.remove('over'); const fs = [...e.dataTransfer.files]; if (fs.length) onFiles(fs); });
}

// ---------- seg helper ----------
export function seg(name, opts, val) {
  return `<div class="seg" data-seg="${name}">${opts.map(([v, l]) => `<button type="button" data-v="${esc(v)}" class="${String(v) === String(val) ? 'on' : ''}">${l}</button>`).join('')}</div>`;
}
export function bindSeg(root, fn) {
  root.querySelectorAll('[data-seg]').forEach((s) => s.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-v]'); if (!b) return;
    s.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
    fn(s.dataset.seg, b.dataset.v);
  }));
}
export function tog(name, on) { return `<label class="tog"><input type="checkbox" data-tog="${name}" ${on ? 'checked' : ''}><span></span></label>`; }

// tilt effect for .tilt elements
export function bindTilt(root) {
  root.querySelectorAll('.tilt').forEach((c) => {
    c.addEventListener('pointermove', (e) => {
      const r = c.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
      c.style.setProperty('--ry', (x * 7).toFixed(2) + 'deg'); c.style.setProperty('--rx', (-y * 7).toFixed(2) + 'deg');
    });
    c.addEventListener('pointerleave', () => { c.style.setProperty('--rx', '0deg'); c.style.setProperty('--ry', '0deg'); });
  });
}

export const go = (id, arg) => window.__go && window.__go(id, arg);
export const openPalette = () => window.__palette && window.__palette();
// Shared "a file is loaded" header
export function fileBar(item, extra = '') {
  return `<div class="filebar"><div class="pv" style="${item.thumb ? `background-image:url('${item.thumb}')` : ''}"></div><div class="sp"><div class="eyebrow">Your ${esc(item.kind || 'file')}</div><h3 class="fn"></h3><p class="small mute">${item.duration ? fmtTime(item.duration) + ' · ' : ''}${item.w ? item.w + '×' + item.h + ' · ' : ''}${fmtBytes(item.size)}</p>${extra}</div></div>`;
}
export function setName(root, sel, name) { const e = root.querySelector(sel); if (e) e.textContent = name; }
