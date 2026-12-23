import { $, $$, esc, icon, applySettings, settings, dialog, bindTilt, lib } from './core.js';
import home from './views/home.js';
import aivideo from './views/aivideo.js';
import clips from './views/clips.js';
import voice from './views/voice.js';
import dub from './views/dub.js';
import editor from './views/editor.js';
import record from './views/record.js';
import captions from './views/captions.js';
import transform from './views/transform.js';
import tools from './views/tools.js';
import prefs from './views/settings.js';

export const NAV = [
  { id: 'home', label: 'Home', icon: 'home', key: '0', view: home, desc: 'Your start page' },
  { id: 'ai-video', label: 'AI Video', icon: 'video', key: '1', view: aivideo, tint: '#8b5cf6', desc: 'Script to a finished video' },
  { id: 'ai-clips', label: 'AI Clips', icon: 'clips', key: '2', view: clips, tint: '#ec4899', desc: 'Shorts from a long video' },
  { id: 'ai-voice', label: 'AI Voice', icon: 'voice', key: '3', view: voice, tint: '#06b6d4', desc: 'Script to narration' },
  { id: 'ai-dub', label: 'AI Dub', icon: 'dub', key: '4', view: dub, tint: '#14b8a6', desc: 'Dub or explain any video' },
  { id: 'editor', label: 'Editor', icon: 'editor', key: '5', view: editor, tint: '#3b82f6', desc: 'Timeline editor' },
  { id: 'record', label: 'Record', icon: 'record', key: '6', view: record, tint: '#ef4444', desc: 'Screen + camera recorder' },
  { id: 'captions', label: 'Captions', icon: 'cc', key: '7', view: captions, tint: '#f97316', desc: 'Styled word-by-word captions' },
  { id: 'transform', label: 'Transform', icon: 'transform', key: '8', view: transform, tint: '#a855f7', desc: 'Stage pipelines for batches' },
  { id: 'tools', label: 'Tools', icon: 'tools', key: '9', view: tools, tint: '#10b981', desc: 'Creator toolbox' },
  { id: 'preferences', label: 'Settings', icon: 'gear', key: ',', view: prefs, hidden: true, desc: 'Defaults, appearance, storage' },
];

window.__NAV = NAV;
applySettings();
const stage = $('#stage');
$('#railItems').innerHTML = NAV.filter((n) => !n.hidden && n.id !== 'home').reduce((a, n) => a + `<a class="ri" href="#${n.id}" data-id="${n.id}" style="--tint:${n.tint || 'var(--ac)'}" title="${esc(n.label)} (${n.key})"><span class="ic">${icon(n.icon)}</span>${esc(n.label)}</a>`, `<a class="ri" href="#home" data-id="home" title="Home (0)"><span class="ic">${icon('home')}</span>Home</a>`);

let current = null, currentId = '';
export function go(id, arg) {
  window.__navArg = arg;
  if (location.hash.slice(1) === id) route(); else location.hash = id;
}
window.__go = go;
async function route() {
  const id = (location.hash.slice(1) || 'home').split('?')[0];
  const nav = NAV.find((n) => n.id === id) || NAV[0];
  if (current && current.unmount) { try { current.unmount(); } catch {} }
  currentId = nav.id;
  $$('#railItems .ri').forEach((a) => a.classList.toggle('on', a.dataset.id === nav.id));
  stage.innerHTML = '';
  const root = document.createElement('div'); root.className = 'view'; root.style.setProperty('--tint', nav.tint || 'var(--ac)'); stage.appendChild(root);
  stage.scrollTop = 0;
  current = nav.view;
  const arg = window.__navArg; window.__navArg = null;
  try { await nav.view.mount(root, arg); } catch (e) { console.error(e); root.innerHTML = `<div class="panel"><h2>Something went wrong</h2><p class="mute" style="margin-top:8px"></p></div>`; root.querySelector('p').textContent = String(e && e.message || e); }
  bindTilt(root);
  document.title = (nav.id === 'home' ? 'JinnCreator Studio' : nav.label + ' · JinnCreator');
}
window.addEventListener('hashchange', route);
route();

// parallax depth for the environment
window.addEventListener('pointermove', (e) => {
  if (settings.motion === 'off') return;
  const r = document.documentElement; r.style.setProperty('--mx', ((e.clientX / innerWidth) - 0.5).toFixed(3)); r.style.setProperty('--my', ((e.clientY / innerHeight) - 0.5).toFixed(3));
}, { passive: true });

// tooltips on hover for [data-tip]
let tipEl;
document.addEventListener('pointerover', (e) => {
  const t = e.target.closest('[data-tip]'); if (!t || !settings.hoverTips) return;
  tipEl && tipEl.remove(); tipEl = document.createElement('div'); tipEl.className = 'tip'; tipEl.textContent = t.dataset.tip; document.body.appendChild(tipEl);
  const r = t.getBoundingClientRect(); tipEl.style.left = Math.min(innerWidth - 270, r.right + 8) + 'px'; tipEl.style.top = Math.max(8, r.top) + 'px';
  t.addEventListener('pointerleave', () => { tipEl && tipEl.remove(); tipEl = null; }, { once: true });
});

// command palette
export function palette() {
  const toolList = (tools.list || []).map((t) => ({ label: t.name, sub: 'Tool · ' + t.desc, act: () => go('tools', t.id), ic: t.icon }));
  const items = [
    ...NAV.map((n) => ({ label: n.label, sub: n.desc, act: () => go(n.id), ic: n.icon, k: n.key })),
    ...toolList,
    { label: 'Open the media library', sub: 'Everything you added or made', act: () => go('tools', 'library'), ic: 'folder' },
    { label: 'Keyboard shortcuts', sub: 'Every key in one list', act: () => shortcuts(), ic: 'help', k: '?' },
  ];
  let q = '', sel = 0;
  const body = document.createElement('div');
  body.innerHTML = `<input type="search" placeholder="Search for a tool, a page or an action…" aria-label="Search"><div class="pres"></div>`;
  const d = dialog({ title: '', body, foot: null });
  d.el.querySelector('.dialog').classList.add('palette'); d.el.querySelector('.dh').remove(); d.body.style.padding = '0';
  const inp = body.querySelector('input'), res = body.querySelector('.pres');
  const list = () => items.filter((i) => !q || (i.label + ' ' + i.sub).toLowerCase().includes(q));
  const draw = () => { const l = list(); sel = Math.min(sel, Math.max(0, l.length - 1)); res.innerHTML = l.map((i, k) => `<button class="${k === sel ? 'on' : ''}" data-k="${k}">${icon(i.ic || 'arrow')}<span><b>${esc(i.label)}</b><small>${esc(i.sub)}</small></span>${i.k ? `<span class="k kbd">${esc(i.k)}</span>` : ''}</button>`).join('') || '<div class="empty">No match</div>'; res.querySelectorAll('button').forEach((b) => b.onclick = () => { d.close(); l[+b.dataset.k].act(); }); };
  inp.oninput = () => { q = inp.value.toLowerCase(); sel = 0; draw(); };
  inp.onkeydown = (e) => { const l = list(); if (e.key === 'ArrowDown') { sel = Math.min(l.length - 1, sel + 1); draw(); e.preventDefault(); } if (e.key === 'ArrowUp') { sel = Math.max(0, sel - 1); draw(); e.preventDefault(); } if (e.key === 'Enter' && l[sel]) { d.close(); l[sel].act(); } };
  draw(); setTimeout(() => inp.focus(), 40);
}
window.__palette = palette;
function shortcuts() {
  const rows = [...NAV.map((n) => [n.key, n.label]), ['Ctrl / ⌘ K', 'Search everything'], ['?', 'This list'], ['Space', 'Play / pause in players'], ['I / O', 'Mark clip start / end (AI Clips)'], ['S', 'Split at playhead (Editor)'], ['Delete', 'Remove selected (Editor)'], ['Esc', 'Close a dialog']];
  dialog({ title: 'Keyboard shortcuts', size: 'sm', body: `<div class="list">${rows.map(([k, l]) => `<div class="li"><span class="sp">${esc(l)}</span><span class="kbd">${esc(k)}</span></div>`).join('')}</div>` });
}
$('#helpBtn').onclick = shortcuts;
document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); palette(); return; }
  const tag = (e.target.tagName || '').toLowerCase();
  if (['input', 'textarea', 'select'].includes(tag) || e.target.isContentEditable || e.ctrlKey || e.metaKey || e.altKey || $('#layer').children.length) return;
  const n = NAV.find((x) => x.key === e.key); if (n) { e.preventDefault(); go(n.id); return; }
  if (e.key === '?') { e.preventDefault(); shortcuts(); }
  if (current && current.onKey) current.onKey(e);
});
lib.on(() => { if (currentId === 'home' && current.refresh) current.refresh(); });
