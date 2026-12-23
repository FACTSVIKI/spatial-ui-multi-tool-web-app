import { esc, icon, toast, pickMedia, lib, saveFile, job, chime, settings, fmtTime, lsGet, lsSet, uid, clamp, askJSON, thumbHTML, baseName, confirmBox, go, dialog, seg, bindSeg } from '../core.js';
import { Engine, exportProject, sizeFor, decodeAudio, generateMusic, MOODS, GRADES, clipDur, projectDur, CAPTION_STYLES, parseSubs } from '../media.js';

const KEY = 'jc.editor.project';
let root, P, eng, sel = null, zoom = 0, musicBuf = null, musicKey = '', saveT;
const blank = () => ({ name: 'Untitled project', aspect: '16:9', res: '1080', clips: [], overlays: [], music: { mood: null, itemId: null, volume: 0.25 }, captions: null });

export default {
  async mount(r, arg) {
    root = r; P = Object.assign(blank(), lsGet(KEY, {}));
    if (arg?.add) { const it = await lib.get(arg.add); if (it) addItem(it, false); }
    if (arg?.clips) { if (arg.aspect) P.aspect = arg.aspect; for (const c of arg.clips) { const it = await lib.get(c.id); if (it) P.clips.push(newClip(it, c.in, c.out)); } }
    await attachItems(); render(); await rebuild();
  },
  unmount() { eng && eng.destroy(); eng = null; persist(); },
  onKey(e) {
    if (e.key === ' ') { e.preventDefault(); toggle(); }
    else if (e.key.toLowerCase() === 's') split();
    else if (e.key === 'Delete' || e.key === 'Backspace') removeSel();
    else if (e.key === 'ArrowRight') seek((eng?.t || 0) + 1 / 30 * (e.shiftKey ? 30 : 1));
    else if (e.key === 'ArrowLeft') seek((eng?.t || 0) - 1 / 30 * (e.shiftKey ? 30 : 1));
  },
};
function persist() { clearTimeout(saveT); saveT = setTimeout(() => lsSet(KEY, P), 200); }
async function attachItems() {
  for (const c of P.clips) if (!c.item) { const it = await lib.get(c.itemId); Object.defineProperty(c, 'item', { value: it, writable: true, enumerable: false, configurable: true }); }
  P.clips = P.clips.filter((c) => c.item);
}
function newClip(it, a, b) {
  const c = { id: uid(), itemId: it.id, kind: it.kind === 'image' ? 'image' : 'video', name: it.name, in: a ?? 0, out: b ?? (it.duration || 4), speed: 1, volume: 1, fit: 'contain', grade: {}, gradeKey: 'none', mirror: false, transition: 'cut', dur: 4 };
  Object.defineProperty(c, 'item', { value: it, writable: true, enumerable: false, configurable: true });
  return c;
}
function addItem(it, re = true) {
  if (it.kind === 'audio') { P.music = { ...P.music, itemId: it.id, mood: null }; musicKey = ''; }
  else if (it.kind === 'video' || it.kind === 'image') P.clips.push(newClip(it));
  else return toast('That file type cannot go on the timeline', 'err');
  persist(); if (re) rebuild();
}
function proj() {
  const { W, H } = sizeFor(P.aspect, Math.min(+P.res, 720));
  if (!proj.o) proj.o = {};
  return Object.assign(proj.o, { W, H, fps: settings.fps, clips: P.clips, overlays: P.overlays, captions: P.captions, audio: proj.o.audio || [], master: { volume: 1 } });
}
async function musicTrack(total) {
  if (P.music.itemId) { if (musicKey !== 'f' + P.music.itemId) { const it = await lib.get(P.music.itemId); musicBuf = it ? await decodeAudio(it.blob).catch(() => null) : null; musicKey = 'f' + P.music.itemId; } }
  else if (P.music.mood) { const k = P.music.mood + Math.ceil(total / 30); if (musicKey !== k) { musicBuf = await generateMusic(P.music.mood, Math.min(180, Math.max(10, total + 1))); musicKey = k; } }
  else musicBuf = null;
  return musicBuf ? [{ buffer: musicBuf, start: 0, volume: P.music.volume, loop: musicBuf.duration < total }] : [];
}
async function rebuild() {
  const t = eng ? eng.t : 0; eng && eng.destroy(); eng = null;
  const cv = root.querySelector('#cv'); if (!cv) return;
  const p = proj(); p.audio = await musicTrack(projectDur(p) || 1);
  eng = new Engine(p, cv); await eng.prepare();
  eng.onTime = (x) => { paintHead(x); }; eng.onEnd = () => setPP(false);
  if (t) await eng.seek(Math.min(t, eng.duration())); else eng.draw(0);
  paintTimeline(); paintHead(eng.t);
}
const redraw = () => { if (eng) eng.draw(eng.t); persist(); };
function toggle() { if (!eng || !P.clips.length) return; if (eng.playing) { eng.pause(); setPP(false); } else { eng.play(); setPP(true); } }
function setPP(on) { const b = root.querySelector('#pp'); if (b) b.innerHTML = icon(on ? 'pause' : 'play'); }
function seek(t) { if (eng) eng.seek(clamp(t, 0, eng.duration())).then(() => paintHead(eng.t)); }

function render() {
  root.innerHTML = `<div class="vh" style="margin-bottom:14px"><div><div class="eyebrow">Editor</div><input type="text" id="pname" value="${esc(P.name)}" style="font:800 26px 'Plus Jakarta Sans';background:none;border:0;padding:0;box-shadow:none" aria-label="Project name"></div>
    <div class="row"><div class="aspect" id="asp" style="gap:4px">${['16:9', '9:16', '1:1', '4:5'].map((a) => `<button data-a="${a}" class="${P.aspect === a ? 'on' : ''}" style="width:54px;padding:6px 0">${a}</button>`).join('')}</div><button class="btn ghost" id="newp">${icon('plus')} New</button><button class="btn pri" id="exp">${icon('down')} Export</button></div></div>
  <div class="ed">
    <div class="panel bin" style="padding:14px"><div class="row between"><h3>Media</h3><button class="btn sm" id="imp">${icon('plus')} Import</button></div><p class="small dim" style="margin:4px 0 10px">Click to add to the end of the timeline. Audio becomes the music track.</p><div class="thumbs" id="bin"></div></div>
    <div class="panel" style="padding:14px"><div class="screen" id="scr"><canvas id="cv"></canvas></div>
      <div class="transport"><button class="btn icon" id="pp" aria-label="Play">${icon('play')}</button><span class="tc" id="tc">0:00.0 / 0:00.0</span><span class="sp"></span>
      <button class="btn sm" id="sp" data-tip="Split the clip under the playhead (S)">${icon('scissors')} Split</button><button class="btn sm" id="addT">${icon('text')} Title</button><button class="btn sm" id="ai">${icon('spark')} AI director</button></div></div>
    <div class="panel" style="padding:14px" id="insp"></div>
    <div class="panel tl" style="padding:12px 14px"><div class="row between"><div class="row"><b class="small">Timeline</b><span class="small dim" id="tlinfo"></span></div><div class="row"><span class="small dim">Zoom</span><input type="range" id="zm" min="0" max="1" step="0.01" value="${zoom}" style="width:140px"></div></div>
      <div class="tracks" id="tracks"></div></div>
  </div>`;
  root.querySelector('#pname').oninput = (e) => { P.name = e.target.value; persist(); };
  root.querySelectorAll('#asp button').forEach((b) => b.onclick = () => { P.aspect = b.dataset.a; root.querySelectorAll('#asp button').forEach((x) => x.classList.toggle('on', x === b)); persist(); rebuild(); });
  root.querySelector('#newp').onclick = async () => { if (P.clips.length && !await confirmBox('Start a new project?', 'The current timeline will be cleared. Your media stays in the library.', 'Start new')) return; P = blank(); sel = null; persist(); render(); rebuild(); };
  root.querySelector('#imp').onclick = async () => { const its = await pickMedia({ accept: 'any', multiple: true, title: 'Import media' }); its.forEach((i) => addItem(i, false)); rebuild(); paintBin(); };
  root.querySelector('#pp').onclick = toggle;
  root.querySelector('#sp').onclick = split;
  root.querySelector('#addT').onclick = () => { const t = eng?.t || 0; const o = { id: uid(), text: 'Your title', start: t, end: Math.min(t + 3, Math.max(t + 1, eng?.duration() || 3)), pos: 'center', size: 0.08, color: '#ffffff', bg: '' }; P.overlays.push(o); sel = { type: 'text', id: o.id }; redraw(); paintTimeline(); paintInsp(); };
  root.querySelector('#ai').onclick = director;
  root.querySelector('#exp').onclick = exportDlg;
  root.querySelector('#zm').oninput = (e) => { zoom = +e.target.value; paintTimeline(); };
  paintBin(); paintInsp();
}
async function paintBin() {
  const items = (await lib.all()).filter((i) => i.kind !== 'other'), b = root.querySelector('#bin'); if (!b) return;
  b.innerHTML = items.length ? items.map(thumbHTML).join('') : `<div class="empty" style="grid-column:1/-1">${icon('folder')}Import a video, photo or song</div>`;
  b.querySelectorAll('.thumb').forEach((t) => t.onclick = async () => { addItem(await lib.get(t.dataset.id)); });
}
function pps() { const tr = root.querySelector('#tracks'), D = Math.max(1, projectDur(proj())), w = (tr?.clientWidth || 800) - 4; return (w / D) * (1 + zoom * 9); }
function paintTimeline() {
  const tr = root.querySelector('#tracks'); if (!tr) return;
  const p = proj(), D = projectDur(p), k = pps(), W = Math.max(tr.clientWidth - 4, D * k);
  root.querySelector('#tlinfo').textContent = `${P.clips.length} clip${P.clips.length === 1 ? '' : 's'} · ${fmtTime(D, true)}`;
  const step = [0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300].find((s) => s * k > 70) || 600;
  let acc = 0;
  tr.innerHTML = `<div style="position:relative;width:${W}px"><div class="ruler" id="ru">${Array.from({ length: Math.floor(D / step) + 1 }, (_, i) => `<span style="left:${i * step * k}px">${fmtTime(i * step)}</span>`).join('')}</div>
    <div class="trk" data-tr="v"><span class="lab">Video</span>${P.clips.map((c) => { const d = clipDur(c), x = acc * k; acc += d; return `<button class="blk ${c.kind === 'image' ? 'img' : ''} ${sel?.id === c.id ? 'sel' : ''}" data-c="${c.id}" style="left:${x}px;width:${Math.max(6, d * k - 2)}px;${c.item?.thumb ? `background-image:linear-gradient(rgba(76,29,149,.55),rgba(76,29,149,.7)),url('${c.item.thumb}');background-size:auto 100%` : ''}">${esc(c.name)}${c.speed !== 1 ? ' · ' + c.speed + '×' : ''}</button>`; }).join('')}</div>
    <div class="trk thin" data-tr="t"><span class="lab">Text</span>${P.overlays.map((o) => `<button class="blk txt ${sel?.id === o.id ? 'sel' : ''}" data-o="${o.id}" style="left:${o.start * k}px;width:${Math.max(6, (o.end - o.start) * k - 2)}px">${esc(o.text)}</button>`).join('')}${P.captions ? `<button class="blk txt ${sel?.type === 'cap' ? 'sel' : ''}" data-cap style="left:0;width:${Math.max(30, D * k)}px;opacity:.6;top:auto;height:8px;bottom:2px;padding:0" aria-label="Captions"></button>` : ''}</div>
    <div class="trk thin" data-tr="a"><span class="lab">Music</span>${P.music.itemId || P.music.mood ? `<button class="blk aud ${sel?.type === 'music' ? 'sel' : ''}" data-m style="left:0;width:${Math.max(30, D * k - 2)}px">${icon('music')} ${P.music.mood ? esc(MOODS[P.music.mood].name) + ' (generated)' : 'Music file'} · ${Math.round(P.music.volume * 100)}%</button>` : `<button class="blk aud" data-m style="left:0;width:180px;opacity:.5">${icon('plus')} Add music</button>`}</div>
    <div class="playhead" id="ph"></div></div>`;
  tr.querySelectorAll('[data-c]').forEach((b) => b.onclick = (e) => { e.stopPropagation(); sel = { type: 'clip', id: b.dataset.c }; paintTimeline(); paintInsp(); });
  tr.querySelectorAll('[data-o]').forEach((b) => b.onclick = (e) => { e.stopPropagation(); sel = { type: 'text', id: b.dataset.o }; paintTimeline(); paintInsp(); });
  tr.querySelectorAll('[data-m]').forEach((b) => b.onclick = (e) => { e.stopPropagation(); sel = { type: 'music' }; paintTimeline(); paintInsp(); });
  tr.querySelectorAll('[data-cap]').forEach((b) => b.onclick = (e) => { e.stopPropagation(); sel = { type: 'cap' }; paintTimeline(); paintInsp(); });
  const inner = tr.firstElementChild;
  const seekAt = (e) => { const r = inner.getBoundingClientRect(); seek((e.clientX - r.left) / k); };
  inner.addEventListener('pointerdown', (e) => { if (e.target.closest('.blk')) return; seekAt(e); const mv = (ev) => seekAt(ev); window.addEventListener('pointermove', mv); window.addEventListener('pointerup', () => window.removeEventListener('pointermove', mv), { once: true }); });
  paintHead(eng?.t || 0);
}
function paintHead(t) {
  const ph = root.querySelector('#ph'); if (ph) ph.style.left = t * pps() + 'px';
  const tc = root.querySelector('#tc'); if (tc) tc.textContent = fmtTime(t, true) + ' / ' + fmtTime(projectDur(proj()), true);
}
function clipAt(t) { let acc = 0; for (const c of P.clips) { const d = clipDur(c); if (t < acc + d) return { c, lt: t - acc, acc }; acc += d; } return null; }
function split() {
  if (!eng) return; const t = eng.t, hit = clipAt(t); if (!hit || hit.lt < 0.1 || clipDur(hit.c) - hit.lt < 0.1) return toast('Move the playhead inside a clip to split it');
  const c = hit.c, i = P.clips.indexOf(c), b = { ...c, id: uid() };
  Object.defineProperty(b, 'item', { value: c.item, writable: true, enumerable: false, configurable: true });
  if (c.kind === 'video') { const cut = c.in + hit.lt * c.speed; b.in = cut; c.out = cut; } else { b.dur = c.dur - hit.lt; c.dur = hit.lt; }
  P.clips.splice(i + 1, 0, b); sel = { type: 'clip', id: b.id }; persist(); rebuild(); paintInsp();
}
function removeSel() {
  if (!sel) return;
  if (sel.type === 'clip') P.clips = P.clips.filter((c) => c.id !== sel.id);
  else if (sel.type === 'text') P.overlays = P.overlays.filter((o) => o.id !== sel.id);
  else if (sel.type === 'music') { P.music = { mood: null, itemId: null, volume: P.music.volume }; musicKey = ''; }
  else if (sel.type === 'cap') P.captions = null;
  sel = null; persist(); rebuild(); paintInsp();
}

function paintInsp() {
  const el = root.querySelector('#insp'); if (!el) return;
  if (!sel) { el.innerHTML = `<h3>Inspector</h3><p class="small mute" style="margin-top:6px">Select a clip, title or the music track on the timeline to change it.</p>
    <div class="list small" style="margin-top:14px"><div class="li"><span class="kbd">Space</span>Play / pause</div><div class="li"><span class="kbd">S</span>Split at playhead</div><div class="li"><span class="kbd">Del</span>Remove selected</div><div class="li"><span class="kbd">← →</span>Step a frame (Shift: a second)</div></div>
    <button class="btn sm" style="margin-top:14px" id="impcap">${icon('cc')} Import captions (SRT/VTT)</button><input type="file" id="capf" accept=".srt,.vtt" hidden>`;
    el.querySelector('#impcap').onclick = () => el.querySelector('#capf').click();
    el.querySelector('#capf').onchange = async (e) => { const f = e.target.files[0]; if (!f) return; const cues = parseSubs(await f.text()); if (!cues.length) return toast('No captions found in that file', 'err'); P.captions = { cues, style: settings.captionStyle, pos: 'bottom' }; redraw(); paintTimeline(); };
    return;
  }
  if (sel.type === 'clip') {
    const c = P.clips.find((x) => x.id === sel.id); if (!c) { sel = null; return paintInsp(); }
    const md = c.item?.duration || c.out;
    el.innerHTML = `<div class="row between"><h3 style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap" id="cn"></h3><button class="btn sm icon ghost" id="del" aria-label="Remove clip">${icon('trash')}</button></div>
    <div class="stack" style="gap:12px;margin-top:12px">
    ${c.kind === 'video' ? `<div class="grid g2"><label class="f">Start (s)<input type="number" step="0.1" min="0" max="${md}" id="in" value="${c.in.toFixed(2)}"></label><label class="f">End (s)<input type="number" step="0.1" min="0" max="${md}" id="out" value="${c.out.toFixed(2)}"></label></div>
      <div class="row"><button class="btn sm" id="setIn">Start at playhead</button><button class="btn sm" id="setOut">End at playhead</button></div>
      <label class="f">Speed <span class="dim" id="spv">${c.speed}×</span><input type="range" id="spd" min="0.25" max="4" step="0.25" value="${c.speed}"></label>
      <label class="f">Volume <input type="range" id="vol" min="0" max="2" step="0.05" value="${c.volume}"></label>` : `<label class="f">Duration (s)<input type="number" step="0.5" min="0.5" id="dur" value="${c.dur}"></label>`}
    <div><div class="small mute" style="font-weight:600;margin-bottom:6px">Fit</div>${seg('fit', [['contain', 'Fit'], ['cover', 'Fill'], ['blur', 'Blur fill']], c.fit)}</div>
    <div><div class="small mute" style="font-weight:600;margin-bottom:6px">Look</div><div class="chips">${Object.entries(GRADES).map(([k, g]) => `<button class="chip ${c.gradeKey === k ? 'on' : ''}" data-g="${k}">${g.name}</button>`).join('')}</div></div>
    ${['bright:Brightness:0.5:1.5', 'contrast:Contrast:0.5:1.8', 'sat:Saturation:0:2', 'temp:Temperature:-0.5:0.5', 'vignette:Vignette:0:0.8'].map((s) => { const [k, l, a, b] = s.split(':'); const v = c.grade[k] ?? (k === 'temp' || k === 'vignette' ? 0 : 1); return `<label class="f">${l}<input type="range" data-gr="${k}" min="${a}" max="${b}" step="0.01" value="${v}"></label>`; }).join('')}
    <div class="setrow"><div><b>Mirror</b></div><label class="tog"><input type="checkbox" id="mir" ${c.mirror ? 'checked' : ''}><span></span></label></div>
    <div class="setrow"><div><b>Fade in</b></div><label class="tog"><input type="checkbox" id="fade" ${c.transition === 'fade' ? 'checked' : ''}><span></span></label></div>
    <div class="row"><button class="btn sm" id="ml">← Move</button><button class="btn sm" id="mr">Move →</button><button class="btn sm" id="dup">Duplicate</button></div></div>`;
    el.querySelector('#cn').textContent = c.name;
    const num = (id, f) => { const x = el.querySelector(id); if (x) x.onchange = () => { f(+x.value); persist(); rebuild(); }; };
    num('#in', (v) => { c.in = clamp(v, 0, c.out - 0.1); }); num('#out', (v) => { c.out = clamp(v, c.in + 0.1, md); }); num('#dur', (v) => { c.dur = Math.max(0.5, v); });
    const hit = () => clipAt(eng?.t || 0);
    el.querySelector('#setIn') && (el.querySelector('#setIn').onclick = () => { const h = hit(); if (h?.c !== c) return toast('Put the playhead inside this clip'); c.in = c.in + h.lt * c.speed; persist(); rebuild(); paintInsp(); });
    el.querySelector('#setOut') && (el.querySelector('#setOut').onclick = () => { const h = hit(); if (h?.c !== c) return toast('Put the playhead inside this clip'); c.out = c.in + h.lt * c.speed; persist(); rebuild(); paintInsp(); });
    const spd = el.querySelector('#spd'); if (spd) { spd.oninput = () => { el.querySelector('#spv').textContent = spd.value + '×'; }; spd.onchange = () => { c.speed = +spd.value; persist(); rebuild(); }; }
    const vol = el.querySelector('#vol'); if (vol) vol.oninput = () => { c.volume = +vol.value; const v = eng?.els[P.clips.indexOf(c)]; if (v?._g) v._g.gain.value = c.volume; persist(); };
    bindSeg(el, (k, v) => { c[k] = v; redraw(); });
    el.querySelectorAll('[data-g]').forEach((b) => b.onclick = () => { c.gradeKey = b.dataset.g; const g = { ...GRADES[b.dataset.g] }; delete g.name; c.grade = g; redraw(); paintInsp(); });
    el.querySelectorAll('[data-gr]').forEach((r) => r.oninput = () => { c.grade = { ...c.grade, [r.dataset.gr]: +r.value }; c.gradeKey = 'custom'; redraw(); });
    el.querySelector('#mir').onchange = (e) => { c.mirror = e.target.checked; redraw(); };
    el.querySelector('#fade').onchange = (e) => { c.transition = e.target.checked ? 'fade' : 'cut'; redraw(); };
    const mv = (d) => { const i = P.clips.indexOf(c), j = i + d; if (j < 0 || j >= P.clips.length) return; [P.clips[i], P.clips[j]] = [P.clips[j], P.clips[i]]; persist(); rebuild(); };
    el.querySelector('#ml').onclick = () => mv(-1); el.querySelector('#mr').onclick = () => mv(1);
    el.querySelector('#dup').onclick = () => { const b = { ...c, id: uid(), grade: { ...c.grade } }; Object.defineProperty(b, 'item', { value: c.item, writable: true, enumerable: false, configurable: true }); P.clips.splice(P.clips.indexOf(c) + 1, 0, b); persist(); rebuild(); };
    el.querySelector('#del').onclick = removeSel;
  } else if (sel.type === 'text') {
    const o = P.overlays.find((x) => x.id === sel.id); if (!o) { sel = null; return paintInsp(); }
    el.innerHTML = `<div class="row between"><h3>Title</h3><button class="btn sm icon ghost" id="del" aria-label="Remove title">${icon('trash')}</button></div><div class="stack" style="gap:12px;margin-top:12px">
      <label class="f">Text<textarea id="tx" style="min-height:70px"></textarea></label>
      <div class="grid g2"><label class="f">Start (s)<input type="number" step="0.1" id="st" value="${o.start.toFixed(1)}"></label><label class="f">End (s)<input type="number" step="0.1" id="en" value="${o.end.toFixed(1)}"></label></div>
      <div>${seg('pos', [['top', 'Top'], ['center', 'Middle'], ['bottom', 'Bottom']], o.pos)}</div>
      <label class="f">Size<input type="range" id="sz" min="0.03" max="0.16" step="0.005" value="${o.size}"></label>
      <div class="grid g2"><label class="f">Colour<input type="color" id="co" value="${o.color}" style="width:100%;height:38px;border:0;background:none"></label><label class="f">Box behind<select id="bg"><option value="">None (outline)</option><option value="rgba(0,0,0,.65)" ${o.bg.includes('0,0,0') ? 'selected' : ''}>Dark</option><option value="#facc15" ${o.bg === '#facc15' ? 'selected' : ''}>Yellow</option><option value="#8b5cf6" ${o.bg === '#8b5cf6' ? 'selected' : ''}>Accent</option></select></label></div></div>`;
    const tx = el.querySelector('#tx'); tx.value = o.text; tx.oninput = () => { o.text = tx.value; redraw(); paintTimelineSoon(); };
    el.querySelector('#st').onchange = (e) => { o.start = Math.max(0, +e.target.value); o.end = Math.max(o.end, o.start + 0.2); redraw(); paintTimeline(); };
    el.querySelector('#en').onchange = (e) => { o.end = Math.max(o.start + 0.2, +e.target.value); redraw(); paintTimeline(); };
    bindSeg(el, (k, v) => { o[k] = v; redraw(); });
    el.querySelector('#sz').oninput = (e) => { o.size = +e.target.value; redraw(); };
    el.querySelector('#co').oninput = (e) => { o.color = e.target.value; redraw(); };
    el.querySelector('#bg').onchange = (e) => { o.bg = e.target.value; redraw(); };
    el.querySelector('#del').onclick = removeSel;
  } else if (sel.type === 'music') {
    el.innerHTML = `<h3>Music</h3><p class="small mute" style="margin:4px 0 12px">Generate a royalty-free bed on your device, or use your own audio file.</p>
      <div class="chips">${Object.entries(MOODS).map(([k, m]) => `<button class="chip ${P.music.mood === k ? 'on' : ''}" data-md="${k}">${m.name}</button>`).join('')}</div>
      <button class="btn sm" id="file" style="margin-top:10px">${icon('folder')} Use an audio file</button>
      <label class="f" style="margin-top:12px">Level<input type="range" id="mv" min="0" max="1" step="0.02" value="${P.music.volume}"></label>
      <button class="btn sm ghost danger" id="rm" style="margin-top:8px">Remove music</button>`;
    el.querySelectorAll('[data-md]').forEach((b) => b.onclick = async () => { P.music = { ...P.music, mood: b.dataset.md, itemId: null }; musicKey = ''; persist(); paintInsp(); await rebuild(); });
    el.querySelector('#file').onclick = async () => { const it = await pickMedia({ accept: 'audio', title: 'Choose music' }); if (it) { P.music = { ...P.music, itemId: it.id, mood: null }; musicKey = ''; persist(); await rebuild(); paintInsp(); } };
    el.querySelector('#mv').onchange = (e) => { P.music.volume = +e.target.value; persist(); rebuild(); };
    el.querySelector('#rm').onclick = removeSel;
  } else if (sel.type === 'cap') {
    el.innerHTML = `<h3>Captions</h3><p class="small mute" style="margin:4px 0 12px">${P.captions.cues.length} lines.</p><label class="f">Look<select id="cs">${CAPTION_STYLES.map((s) => `<option value="${s.id}" ${s.id === P.captions.style ? 'selected' : ''}>${s.name}</option>`).join('')}</select></label><div style="margin-top:10px">${seg('pos', [['top', 'Top'], ['middle', 'Middle'], ['bottom', 'Bottom']], P.captions.pos)}</div><button class="btn sm ghost danger" id="rm" style="margin-top:12px">Remove captions</button>`;
    el.querySelector('#cs').onchange = (e) => { P.captions.style = e.target.value; redraw(); };
    bindSeg(el, (k, v) => { P.captions.pos = v; redraw(); });
    el.querySelector('#rm').onclick = removeSel;
  }
}
let ptT; const paintTimelineSoon = () => { clearTimeout(ptT); ptT = setTimeout(paintTimeline, 300); };

async function director() {
  if (!P.clips.length) return toast('Add some clips first', 'err');
  const d = dialog({ title: 'AI director', sub: 'Say what you want changed. Claude plans the edits; you see them on the timeline straight away.', size: 'md',
    body: `<textarea id="ask" placeholder="e.g. Make it feel warm and cinematic, speed up the second clip, add a title “Day one in Leh” at the start, and some calm music"></textarea><div class="chips" style="margin-top:10px">${['Make it punchy for Reels', 'Cinematic look on everything', 'Add an intro title and an end title', 'Calm music, fade every clip in'].map((s) => `<button class="chip" data-s>${s}</button>`).join('')}</div><p class="small dim" id="st" style="margin-top:10px"></p>`,
    foot: `<button class="btn ghost" data-c>Cancel</button><button class="btn pri" data-go>${icon('spark')} Apply edits</button>` });
  d.body.querySelectorAll('[data-s]').forEach((b) => b.onclick = () => d.body.querySelector('#ask').value = b.textContent);
  d.foot.querySelector('[data-c]').onclick = d.close;
  d.foot.querySelector('[data-go]').onclick = async (e) => {
    const req = d.body.querySelector('#ask').value.trim(); if (!req) return;
    const goBtn = e.currentTarget; goBtn.disabled = true; d.body.querySelector('#st').textContent = 'Planning edits…';
    const summary = { aspect: P.aspect, duration: +projectDur(proj()).toFixed(1), clips: P.clips.map((c, i) => ({ index: i, name: c.name, kind: c.kind, seconds: +clipDur(c).toFixed(1), in: c.in, out: c.out, speed: c.speed, look: c.gradeKey })), titles: P.overlays.map((o) => ({ text: o.text, start: o.start, end: o.end })), music: P.music.mood || (P.music.itemId ? 'file' : 'none') };
    try {
      const ops = await askJSON(`You are a video editor assistant. Current project: ${JSON.stringify(summary)}.\nRequest: "${req}"\nReturn a JSON array of operations, chosen only from:\n{"op":"look","clip":index|"all","preset":one of ${JSON.stringify(Object.keys(GRADES))}}\n{"op":"adjust","clip":index|"all","bright":0.5-1.5,"contrast":0.5-1.8,"sat":0-2,"temp":-0.5-0.5,"vignette":0-0.8}\n{"op":"speed","clip":index,"value":0.25-4}\n{"op":"trim","clip":index,"in":seconds,"out":seconds}\n{"op":"move","clip":index,"to":index}\n{"op":"delete","clip":index}\n{"op":"title","text":string,"start":seconds,"end":seconds,"pos":"top"|"center"|"bottom"}\n{"op":"music","mood":one of ${JSON.stringify(Object.keys(MOODS))} or "none","volume":0-1}\n{"op":"fade","clip":index|"all","on":true|false}\n{"op":"fit","clip":index|"all","value":"contain"|"cover"|"blur"}\n{"op":"aspect","value":"16:9"|"9:16"|"1:1"|"4:5"}\nUse times on the final timeline for titles.`);
      const n = applyOps(Array.isArray(ops) ? ops : []); d.close(); persist(); await rebuild(); paintInsp(); toast(`Applied ${n} edit${n === 1 ? '' : 's'}`, 'ok');
    } catch (er) { d.body.querySelector('#st').textContent = er.message || 'Could not plan edits'; goBtn.disabled = false; }
  };
}
function applyOps(ops) {
  let n = 0; const tgt = (c) => c === 'all' ? P.clips : P.clips[c] ? [P.clips[c]] : [];
  const del = [];
  for (const o of ops) {
    try {
      if (o.op === 'look' && GRADES[o.preset]) tgt(o.clip).forEach((c) => { const g = { ...GRADES[o.preset] }; delete g.name; c.grade = g; c.gradeKey = o.preset; n++; });
      else if (o.op === 'adjust') tgt(o.clip).forEach((c) => { for (const k of ['bright', 'contrast', 'sat', 'temp', 'vignette']) if (o[k] != null) c.grade = { ...c.grade, [k]: +o[k] }; c.gradeKey = 'custom'; n++; });
      else if (o.op === 'speed') tgt(o.clip).forEach((c) => { c.speed = clamp(+o.value || 1, 0.25, 4); n++; });
      else if (o.op === 'trim') tgt(o.clip).forEach((c) => { if (c.kind !== 'video') return; const md = c.item?.duration || c.out; c.in = clamp(+o.in || 0, 0, md - 0.2); c.out = clamp(+o.out || md, c.in + 0.2, md); n++; });
      else if (o.op === 'move' && P.clips[o.clip]) { const [c] = P.clips.splice(o.clip, 1); P.clips.splice(clamp(o.to, 0, P.clips.length), 0, c); n++; }
      else if (o.op === 'delete' && P.clips[o.clip]) { del.push(P.clips[o.clip]); n++; }
      else if (o.op === 'title' && o.text) { P.overlays.push({ id: uid(), text: String(o.text), start: Math.max(0, +o.start || 0), end: Math.max((+o.start || 0) + 0.5, +o.end || 3), pos: ['top', 'center', 'bottom'].includes(o.pos) ? o.pos : 'center', size: 0.08, color: '#ffffff', bg: '' }); n++; }
      else if (o.op === 'music') { P.music = o.mood === 'none' ? { mood: null, itemId: null, volume: P.music.volume } : { mood: MOODS[o.mood] ? o.mood : 'calm', itemId: null, volume: clamp(+o.volume || 0.25, 0, 1) }; musicKey = ''; n++; }
      else if (o.op === 'fade') tgt(o.clip).forEach((c) => { c.transition = o.on === false ? 'cut' : 'fade'; n++; });
      else if (o.op === 'fit') tgt(o.clip).forEach((c) => { if (['contain', 'cover', 'blur'].includes(o.value)) { c.fit = o.value; n++; } });
      else if (o.op === 'aspect' && ['16:9', '9:16', '1:1', '4:5'].includes(o.value)) { P.aspect = o.value; n++; render(); }
    } catch {}
  }
  P.clips = P.clips.filter((c) => !del.includes(c));
  return n;
}

function exportDlg() {
  if (!P.clips.length) return toast('Add clips to the timeline first', 'err');
  let res = P.res, fmt = settings.exportFormat;
  const D = projectDur(proj());
  const d = dialog({ title: 'Export video', sub: `${fmtTime(D)} · ${P.aspect} · renders in real time on this device`, size: 'sm',
    body: `<div class="stack"><div><div class="small mute" style="font-weight:600;margin-bottom:6px">Resolution</div>${seg('res', [['720', '720p'], ['1080', '1080p'], ['1440', '1440p'], ['2160', '4K']], res)}</div><div><div class="small mute" style="font-weight:600;margin-bottom:6px">Format</div>${seg('fmt', [['auto', 'Best'], ['mp4', 'MP4'], ['webm', 'WebM']], fmt)}</div></div>`,
    foot: `<button class="btn ghost" data-c>Cancel</button><button class="btn pri" data-go>${icon('down')} Export</button>` });
  bindSeg(d.body, (k, v) => { if (k === 'res') res = v; else fmt = v; });
  d.foot.querySelector('[data-c]').onclick = d.close;
  d.foot.querySelector('[data-go]').onclick = async () => {
    d.close(); P.res = res; persist(); eng && eng.pause(); setPP(false);
    const { W, H } = sizeFor(P.aspect, res);
    const p = { W, H, fps: settings.fps, clips: P.clips, overlays: P.overlays, captions: P.captions, audio: await musicTrack(D), master: { volume: 1 } };
    const j = job('Exporting ' + P.name, ['Render', 'Save']);
    try { j.stage(0); const { blob, ext } = await exportProject(p, { job: j, format: fmt, onProgress: (x) => j.set(x, 'Rendering ' + Math.round(x * 100) + '%') }); j.stage(1); const it = await lib.add(new File([blob], baseName(P.name) + '.' + ext, { type: blob.type }), { source: 'editor' }); j.done(); chime(); paintBin(); await saveFile(it.blob, it.name); }
    catch (e) { j.done(); if (e.code !== 'cancelled') toast(e.message || 'Export failed', 'err'); }
  };
}
void go;
