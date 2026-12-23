import { esc, icon, toast, pickMedia, lib, urlOf, saveFile, job, chime, settings, fmtTime, fmtBytes, baseName, seg, bindSeg, tog, thumbHTML, confirmBox, go, fetchToLibrary, inClaude, dialog, fileBar, setName, sleep } from '../core.js';
import { exportProject, sizeFor, decodeAudio, exportAudio, cleanVoice, measureLUFS, applyGain, peakOf, separate, generateMusic, MOODS, drawWave, Engine, pickMime, bitrateFor, envelope } from '../media.js';

const T = [
  { id: 'resize', name: 'Resize & Reframe', cat: 'video', icon: 'clips', tint: '#8b5cf6', desc: 'Change the shape for Shorts, Reels or a square post — fit it, crop it or fill the sides with a blur.', speed: '~real time' },
  { id: 'compress', name: 'Compress', cat: 'video', icon: 'down', tint: '#8b5cf6', desc: 'Make the file smaller — pick a quality, or set an exact size to aim for.', speed: '~real time' },
  { id: 'convert', name: 'Convert Format', cat: 'video', icon: 'transform', tint: '#8b5cf6', desc: 'Change the file format — MP4, WebM, an audio track, or a still frame.', speed: '~real time' },
  { id: 'watermark', name: 'Watermark Remover', cat: 'video', icon: 'wand', tint: '#8b5cf6', desc: 'Hide a watermark or channel logo by drawing a box over it — blurred or pixelated.', speed: '~real time', own: true },
  { id: 'extract', name: 'Extract Audio', cat: 'audio', icon: 'music', tint: '#06b6d4', desc: 'Save a video\'s soundtrack as a separate audio file — MP3 or WAV.', speed: 'seconds' },
  { id: 'clean', name: 'Clean Voice', cat: 'audio', icon: 'mic', tint: '#06b6d4', desc: 'Take out background hiss, electrical hum and harsh room sound. Compare before and after.', speed: 'seconds' },
  { id: 'loud', name: 'Match Loudness', cat: 'audio', icon: 'voice', tint: '#06b6d4', desc: 'Bring the volume to the level YouTube, podcasts or television expect, without clipping.', speed: 'seconds' },
  { id: 'music', name: 'Music Library', cat: 'audio', icon: 'music', tint: '#06b6d4', desc: 'Compose royalty-free background music on your device — pick a mood and a length.', speed: 'seconds' },
  { id: 'vo', name: 'Voiceover Studio', cat: 'audio', icon: 'mic', tint: '#06b6d4', desc: 'Record your own narration take by take, clean it up and save it.', speed: 'live', mic: true },
  { id: 'separate', name: 'Separate Voice & Music', cat: 'audio', icon: 'voice', tint: '#06b6d4', desc: 'Split one stereo recording into a voice track and a music track (centre-channel method).', speed: 'seconds' },
  { id: 'info', name: 'Check & Clean File Info', cat: 'files', icon: 'info', tint: '#f59e0b', desc: 'See the hidden details saved inside a file — camera, date, software, location — and save a clean copy.', speed: 'seconds' },
  { id: 'url', name: 'Download from URL', cat: 'files', icon: 'link', tint: '#f59e0b', desc: 'Save a media file from a direct link, for material you own or are licensed to use.', speed: 'network', net: true, own: true },
  { id: 'frame', name: 'Frame Grabber', cat: 'video', icon: 'image', tint: '#8b5cf6', desc: 'Save any frame of a video as a full-resolution PNG or JPEG still.', speed: 'instant' },
];
let root;
export default {
  list: T,
  async mount(r, arg) { root = r; if (arg === 'library') return library(); const t = T.find((x) => x.id === arg); t ? open(t) : grid(); },
};
let filter = 'all', q = '';
function grid() {
  const cats = [['all', 'All tools', T.length], ['here', 'Runs here', T.filter((t) => !t.net).length], ['video', 'Video', T.filter((t) => t.cat === 'video').length], ['audio', 'Audio & Voice', T.filter((t) => t.cat === 'audio').length], ['files', 'Files & Import', T.filter((t) => t.cat === 'files').length]];
  root.innerHTML = `<div class="vh"><div><div class="eyebrow">Creator Toolbox</div><h1>One job, one file, no project to set up</h1><p>Everything runs in this browser unless a tool says it needs the internet.</p></div><div class="row"><button class="btn" id="lib">${icon('folder')} Media library</button><span class="badge ok"><span class="dot"></span> ${T.filter((t) => !t.net).length} of ${T.length} run here</span></div></div>
  <div class="panel" style="padding:12px;margin-bottom:16px"><div class="row"><div class="searchbar" style="margin:0;height:44px;flex:1;cursor:auto">${icon('search')}<input type="search" id="q" placeholder="Search tools — try “mp3”, “shorts”, “noise”" value="${esc(q)}" style="border:0;background:none;box-shadow:none;padding:0"></div></div>
  <div class="chips" style="margin-top:10px">${cats.map(([k, l, n]) => `<button class="chip ${filter === k ? 'on' : ''}" data-c="${k}">${l}<span class="n">${n}</span></button>`).join('')}</div></div>
  <div class="split"><div id="tg"></div>
  <div class="stack sticky"><div class="panel"><h3>${icon('chip')} This device</h3><div class="list small" style="margin-top:12px" id="dev"></div><p class="small dim" style="margin-top:12px">These tools run on this device. Your video is never uploaded anywhere.</p></div></div></div>`;
  root.querySelector('#lib').onclick = library;
  root.querySelector('#q').oninput = (e) => { q = e.target.value.toLowerCase(); paintGrid(); };
  root.querySelectorAll('[data-c]').forEach((b) => b.onclick = () => { filter = b.dataset.c; root.querySelectorAll('[data-c]').forEach((x) => x.classList.toggle('on', x === b)); paintGrid(); });
  paintGrid(); paintDev();
}
function paintGrid() {
  const words = { resize: 'shorts reels square crop', compress: 'smaller size', convert: 'mp4 webm mp3 gif format', extract: 'mp3 wav audio sound', clean: 'noise hiss hum', loud: 'lufs volume normalize', music: 'song background bgm', vo: 'record mic narration', separate: 'vocals karaoke instrumental', info: 'exif metadata gps privacy', url: 'link download', frame: 'png screenshot still thumbnail', watermark: 'logo blur delogo' };
  const list = T.filter((t) => (filter === 'all' || (filter === 'here' ? !t.net : t.cat === filter)) && (!q || (t.name + ' ' + t.desc + ' ' + (words[t.id] || '')).toLowerCase().includes(q)));
  const groups = [['video', 'Video'], ['audio', 'Audio & Voice'], ['files', 'Files & Import']];
  root.querySelector('#tg').innerHTML = groups.map(([g, l]) => { const ts = list.filter((t) => t.cat === g); return ts.length ? `<div class="sec" style="margin-top:0"><h3>${l} <span class="dim small">${ts.length} tools</span></h3></div><div class="grid g3" style="margin-bottom:22px">${ts.map((t) => `<div class="panel toolcard tilt" style="--tint:${t.tint}"><div class="t"><span class="ti">${icon(t.icon)}</span><h3>${t.name}</h3>${t.net ? '<span class="badge warn">Internet</span>' : ''}</div><p>${t.desc}</p><div class="meta"><span class="badge ok">${icon('check')} Ready</span><span class="badge">${t.speed}</span>${t.mic ? '<span class="badge">Microphone</span>' : ''}</div><div class="row between"><button class="btn pri sm" data-o="${t.id}">Open</button>${t.own ? '<span class="small dim">Ownership check</span>' : ''}</div></div>`).join('')}</div>` : ''; }).join('') || `<div class="panel empty">No tool matches “${esc(q)}”.</div>`;
  root.querySelectorAll('[data-o]').forEach((b) => b.onclick = () => go('tools', b.dataset.o));
  import('../core.js').then((m) => m.bindTilt(root.querySelector('#tg')));
}
async function paintDev() {
  const el = root.querySelector('#dev'); let est = {}; try { est = await navigator.storage.estimate(); } catch {}
  const mime = pickMime();
  const rows = [['Processor', (navigator.hardwareConcurrency || '?') + ' threads'], ['Memory', navigator.deviceMemory ? '≥ ' + navigator.deviceMemory + ' GB' : 'Not reported'], ['Free storage', est.quota ? fmtBytes(est.quota - (est.usage || 0)) : 'Unknown'], ['Video export', mime.ext.toUpperCase() + (mime.mime ? '' : ' (limited)')], ['MP3 encoder', 'Loads once on first use']];
  el.innerHTML = rows.map(([a, b]) => `<div class="row between"><span class="mute">${a}</span><b>${esc(b)}</b></div>`).join('');
}

// ---------- tool shell ----------
function shell(t, inner) {
  root.innerHTML = `<button class="back" id="bk">${icon('back')} Creator Toolbox</button><div class="vh"><div><div class="eyebrow" style="color:${t.tint}">${t.cat === 'audio' ? 'Audio & Voice' : t.cat === 'files' ? 'Files & Import' : 'Video'}</div><h1>${t.name}</h1><p>${t.desc}</p></div></div>${inner}`;
  root.querySelector('#bk').onclick = () => go('tools');
}
const pickBlock = (label = 'Choose a file', hint = '') => `<div class="panel"><div class="drop" id="dz">${icon('up')}<h3>${label}</h3><p>${hint || 'Drop a file here or pick one from your library.'}</p><button class="btn pri" id="pick">${icon('folder')} Choose</button></div></div>`;
function bindPick(accept, cb) {
  const p = root.querySelector('#pick'); if (p) p.onclick = async () => { const it = await pickMedia({ accept }); if (it) cb(it); };
  const dz = root.querySelector('#dz'); if (dz) import('../core.js').then((m) => m.dropZone(dz, async (fs) => cb(await lib.add(fs[0]))));
}
function open(t) { ({ resize, compress, convert, watermark, extract, clean, loud, music, vo, separate: sep, info, url, frame })[t.id](t); }
async function finishVideo(blob, ext, name, src) { const it = await lib.add(new File([blob], name + '.' + ext, { type: blob.type }), { source: 'tools' }); chime(); resultDlg(it, src); return it; }
function resultDlg(it, src) {
  const d = dialog({ title: 'Done', sub: `${it.name} · ${fmtBytes(it.size)}${src ? ' (was ' + fmtBytes(src.size) + ')' : ''}`, size: 'md', body: it.kind === 'video' ? `<div class="screen"><video controls playsinline src="${urlOf(it)}"></video></div>` : it.kind === 'audio' ? `<audio controls src="${urlOf(it)}" style="width:100%"></audio>` : it.kind === 'image' ? `<img src="${urlOf(it)}" style="max-width:100%;border-radius:12px">` : '', foot: `<span class="small dim sp">Saved in your library</span><button class="btn pri" data-s>${icon('down')} Save to device</button>` });
  d.foot.querySelector('[data-s]').onclick = () => saveFile(it.blob, it.name);
}
async function runVideo(p, name, src, opts = {}) {
  const j = job('Processing', ['Render', 'Save']);
  try { j.stage(0); const { blob, ext } = await exportProject(p, { job: j, ...opts, onProgress: (x) => j.set(x, 'Rendering ' + Math.round(x * 100) + '%') }); j.stage(1); j.done(); return finishVideo(blob, ext, name, src); }
  catch (e) { j.done(); if (e.code !== 'cancelled') toast(e.message || 'Failed', 'err'); }
}
async function runAudio(fn, name, src) {
  const j = job('Processing audio', ['Decode', 'Process', 'Encode']);
  try { j.stage(0); j.set(null, 'Decoding'); const buf = await decodeAudio(src.blob); j.stage(1); j.set(null, 'Processing'); const out = await fn(buf, j); if (!out) { j.done(); return; } j.stage(2); const { blob, ext } = await exportAudio(out, settings.audioFormat, (x) => j.set(x, 'Encoding ' + Math.round(x * 100) + '%')); j.done(); const it = await lib.add(new File([blob], name + '.' + ext, { type: blob.type }), { source: 'tools' }); chime(); resultDlg(it); return it; }
  catch (e) { j.done(); toast(e.message || 'Failed', 'err'); }
}

// ---------- video tools ----------
function resize(t, it) {
  if (!it) { shell(t, pickBlock('Choose a video')); return bindPick('media', (x) => resize(t, x)); }
  let o = { aspect: '9:16', fit: 'blur', res: '1080', focus: 0.5 }, eng;
  shell(t, `<div class="split"><div class="panel"><div class="screen"><canvas id="cv"></canvas></div><div class="transport"><button class="btn icon" id="pp">${icon('play')}</button></div></div>
  <div class="stack"><div class="panel">${fileBar(it)}</div><div class="panel"><div class="stack">
    <div><b class="small">Shape</b><div style="margin-top:6px">${seg('aspect', [['9:16', '9:16 Shorts'], ['1:1', '1:1'], ['4:5', '4:5'], ['16:9', '16:9']], o.aspect)}</div></div>
    <div><b class="small">Fill</b><div style="margin-top:6px">${seg('fit', [['blur', 'Blur the sides'], ['cover', 'Crop to fill'], ['contain', 'Fit with bars']], o.fit)}</div></div>
    <label class="f">Crop position<input type="range" id="fx" min="0" max="1" step="0.01" value="0.5"></label>
    <div><b class="small">Size</b><div style="margin-top:6px">${seg('res', [['720', '720p'], ['1080', '1080p'], ['1440', '1440p']], o.res)}</div></div>
    <button class="btn pri lg" id="go">${icon('down')} Resize</button></div></div></div></div>`);
  setName(root, '.fn', it.name);
  const proj = (res) => { const { W, H } = sizeFor(o.aspect, res); return { W, H, fps: settings.fps, clips: [it.kind === 'image' ? { kind: 'image', item: it, dur: 5, fit: o.fit, focusX: o.focus, kb: false } : { kind: 'video', item: it, in: 0, out: it.duration, speed: 1, fit: o.fit, focusX: o.focus }], audio: [] }; };
  const pv = async () => { eng && eng.destroy(); eng = new Engine(proj(360), root.querySelector('#cv')); await eng.prepare(); eng.onEnd = () => root.querySelector('#pp').innerHTML = icon('play'); };
  bindSeg(root, (k, v) => { o[k] = v; pv(); });
  root.querySelector('#fx').oninput = (e) => { o.focus = +e.target.value; if (eng) { eng.p.clips[0].focusX = o.focus; eng.draw(eng.t); } };
  root.querySelector('#pp').onclick = () => { eng.playing ? eng.pause() : eng.play(); root.querySelector('#pp').innerHTML = icon(eng.playing ? 'pause' : 'play'); };
  root.querySelector('#go').onclick = async () => { eng && eng.pause(); if (it.kind === 'image') { const c = document.createElement('canvas'); const e2 = new Engine(proj(o.res), c); await e2.prepare(); e2.draw(0); const b = await new Promise((r) => c.toBlob(r, 'image/png')); e2.destroy(); return finishVideo(b, 'png', baseName(it.name) + ' ' + o.aspect.replace(':', 'x'), it); } runVideo(proj(o.res), baseName(it.name) + ' ' + o.aspect.replace(':', 'x'), it); };
  pv();
}
function compress(t, it) {
  if (!it) { shell(t, pickBlock('Choose a video')); return bindPick('video', (x) => compress(t, x)); }
  let mode = 'balanced', res = String(Math.min(1080, it.h || 1080)), target = Math.max(1, Math.round(it.size / 1048576 / 3));
  shell(t, `<div class="split"><div class="panel">${fileBar(it)}<div class="stack" style="margin-top:16px">
    <div><b class="small">Quality</b><div style="margin-top:6px">${seg('mode', [['small', 'Smallest'], ['balanced', 'Balanced'], ['studio', 'High quality'], ['size', 'Exact size']], mode)}</div></div>
    <label class="f" id="tw" style="display:none">Target size (MB)<input type="number" id="tg" min="1" value="${target}"></label>
    <div><b class="small">Resolution</b><div style="margin-top:6px">${seg('res', [['480', '480p'], ['720', '720p'], ['1080', '1080p']], res)}</div></div>
    <p class="small mute" id="est"></p><button class="btn pri lg" id="go">${icon('down')} Compress</button></div></div>
    <div class="panel"><h3>How it works</h3><p class="small mute" style="margin-top:8px">The video is re-encoded on this device at a lower bitrate. "Exact size" works out the bitrate from the length so the file lands close to your target.</p></div></div>`);
  setName(root, '.fn', it.name);
  const dims = () => { const ar = (it.w || 16) / (it.h || 9); const H = Math.min(+res, it.h || +res); let W = Math.round(H * ar); W -= W % 2; return { W, H: H - (H % 2) }; };
  const br = () => { const { W, H } = dims(); return mode === 'size' ? Math.max(200e3, (target * 8 * 1048576) / (it.duration || 1) - 128e3) : bitrateFor(W, H, settings.fps, mode); };
  const upd = () => { root.querySelector('#tw').style.display = mode === 'size' ? '' : 'none'; const b = br(); root.querySelector('#est').textContent = `About ${fmtBytes((b + 128e3) / 8 * (it.duration || 0))} at ${(b / 1e6).toFixed(1)} Mbps (now ${fmtBytes(it.size)}).`; };
  bindSeg(root, (k, v) => { if (k === 'mode') mode = v; else res = v; upd(); });
  root.querySelector('#tg').oninput = (e) => { target = +e.target.value || 1; upd(); };
  root.querySelector('#go').onclick = () => { const { W, H } = dims(); runVideo({ W, H, fps: settings.fps, clips: [{ kind: 'video', item: it, in: 0, out: it.duration, speed: 1, fit: 'contain' }], audio: [] }, baseName(it.name) + ' (compressed)', it, { bitrate: br() }); };
  upd();
}
function convert(t, it) {
  if (!it) { shell(t, pickBlock('Choose a file')); return bindPick('any', (x) => convert(t, x)); }
  const mp4 = window.MediaRecorder && MediaRecorder.isTypeSupported('video/mp4');
  let to = it.kind === 'video' ? (mp4 ? 'mp4' : 'webm') : it.kind === 'audio' ? 'mp3' : 'png';
  const opts = it.kind === 'video' ? [['mp4', 'MP4' + (mp4 ? '' : ' (not in this browser)')], ['webm', 'WebM'], ['mp3', 'MP3 audio'], ['wav', 'WAV audio'], ['png', 'PNG still']] : it.kind === 'audio' ? [['mp3', 'MP3'], ['wav', 'WAV']] : [['png', 'PNG'], ['jpg', 'JPEG'], ['webp', 'WebP']];
  shell(t, `<div class="panel" style="max-width:720px">${fileBar(it)}<div style="margin-top:16px"><b class="small">Convert to</b><div style="margin-top:6px">${seg('to', opts, to)}</div></div><button class="btn pri lg" id="go" style="margin-top:16px">${icon('transform')} Convert</button></div>`);
  setName(root, '.fn', it.name);
  bindSeg(root, (k, v) => { to = v; });
  root.querySelector('#go').onclick = async () => {
    const n = baseName(it.name);
    if (to === 'mp3' || to === 'wav') return audioConvert(it, to);
    if (['png', 'jpg', 'webp'].includes(to)) { const src = it.kind === 'image' ? await loadImg(urlOf(it)) : await frameAt(it, Math.min(1, (it.duration || 2) / 2)); const c = document.createElement('canvas'); c.width = src.width || src.videoWidth; c.height = src.height || src.videoHeight; c.getContext('2d').drawImage(src, 0, 0); const b = await new Promise((r) => c.toBlob(r, to === 'jpg' ? 'image/jpeg' : 'image/' + to, 0.92)); return finishVideo(b, to, n, it); }
    const ar = (it.w || 16) / (it.h || 9), H = Math.min(it.h || 1080, 2160), W = Math.round(H * ar);
    runVideo({ W: W - W % 2, H: H - H % 2, fps: settings.fps, clips: [{ kind: 'video', item: it, in: 0, out: it.duration, speed: 1, fit: 'contain' }], audio: [] }, n, it, { format: to, bitrate: bitrateFor(W, H, settings.fps, 'studio') });
  };
}
// fix: convert to audio uses chosen format
async function audioConvert(it, fmt) { const j = job('Converting audio'); try { const buf = await decodeAudio(it.blob); const { blob, ext } = await exportAudio(buf, fmt, (x) => j.set(x, 'Encoding')); j.done(); const o = await lib.add(new File([blob], baseName(it.name) + '.' + ext, { type: blob.type }), { source: 'tools' }); chime(); resultDlg(o); } catch (e) { j.done(); toast(e.message, 'err'); } }
const loadImg = (u) => new Promise((r, j) => { const i = new Image(); i.onload = () => r(i); i.onerror = j; i.src = u; });
async function frameAt(it, t) { const v = document.createElement('video'); v.muted = true; v.src = urlOf(it); await new Promise((r) => { v.onloadeddata = r; setTimeout(r, 6000); }); v.currentTime = t; await new Promise((r) => { v.onseeked = r; setTimeout(r, 3000); }); return v; }

function watermark(t, it) {
  if (!it) { shell(t, pickBlock('Choose a video', 'Only for videos you own or have rights to edit.')); return bindPick('video', (x) => watermark(t, x)); }
  let regions = [], mode = 'blur', eng;
  shell(t, `<div class="split wide"><div class="panel"><div class="screen" id="scr" style="cursor:crosshair;position:relative"><canvas id="cv"></canvas><div id="box" style="position:absolute;border:2px dashed #fff;display:none;pointer-events:none"></div></div><div class="transport"><button class="btn icon" id="pp">${icon('play')}</button><input type="range" class="scrub" id="sc" min="0" max="1000" value="0"></div><p class="small dim" style="margin-top:6px">Drag a box over the watermark on the picture. Add as many as you need.</p></div>
  <div class="stack"><div class="panel">${fileBar(it)}</div><div class="panel"><b class="small">Cover with</b><div style="margin-top:6px">${seg('mode', [['blur', 'Blur'], ['pixelate', 'Pixelate']], mode)}</div><div class="list" id="rl" style="margin-top:12px"></div>
  <label class="row small mute" style="margin-top:12px"><input type="checkbox" id="own"> I own this video or have the rights to edit it</label><button class="btn pri lg" id="go" style="margin-top:12px;width:100%">${icon('wand')} Remove and export</button></div></div></div>`);
  setName(root, '.fn', it.name);
  const proj = (res) => { const ar = (it.w || 16) / (it.h || 9), H = Math.min(it.h || 720, res), W = Math.round(H * ar); return { W: W - W % 2, H: H - H % 2, fps: settings.fps, clips: [{ kind: 'video', item: it, in: 0, out: it.duration, speed: 1, fit: 'contain' }], regions, audio: [] }; };
  const pv = async () => { eng = new Engine(proj(540), root.querySelector('#cv')); await eng.prepare(); await eng.seek(Math.min(1, it.duration / 3)); eng.onTime = (x) => root.querySelector('#sc').value = x / eng.duration() * 1000; };
  const paint = () => { root.querySelector('#rl').innerHTML = regions.map((r, i) => `<div class="li small"><span class="sp">Box ${i + 1} · ${Math.round(r.w * 100)}% × ${Math.round(r.h * 100)}%</span><button class="btn sm icon ghost" data-d="${i}" aria-label="Remove">${icon('x')}</button></div>`).join('') || '<p class="small dim">No boxes yet.</p>'; root.querySelectorAll('[data-d]').forEach((b) => b.onclick = () => { regions.splice(+b.dataset.d, 1); paint(); eng.draw(eng.t); }); };
  bindSeg(root, (k, v) => { mode = v; regions.forEach((r) => r.mode = v); eng.draw(eng.t); });
  const cv = root.querySelector('#cv'), box = root.querySelector('#box'), scr = root.querySelector('#scr');
  cv.addEventListener('pointerdown', (e) => {
    const r = cv.getBoundingClientRect(), sr = scr.getBoundingClientRect(), x0 = e.clientX, y0 = e.clientY; box.style.display = 'block';
    const mv = (ev) => { const x = Math.min(x0, ev.clientX), y = Math.min(y0, ev.clientY); Object.assign(box.style, { left: x - sr.left + 'px', top: y - sr.top + 'px', width: Math.abs(ev.clientX - x0) + 'px', height: Math.abs(ev.clientY - y0) + 'px' }); };
    const up = (ev) => { window.removeEventListener('pointermove', mv); box.style.display = 'none'; const x = (Math.min(x0, ev.clientX) - r.left) / r.width, y = (Math.min(y0, ev.clientY) - r.top) / r.height, w = Math.abs(ev.clientX - x0) / r.width, h = Math.abs(ev.clientY - y0) / r.height; if (w > 0.01 && h > 0.01) { regions.push({ x: Math.max(0, x), y: Math.max(0, y), w, h, mode }); paint(); eng.draw(eng.t); } };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up, { once: true });
  });
  root.querySelector('#pp').onclick = () => { eng.playing ? eng.pause() : eng.play(); root.querySelector('#pp').innerHTML = icon(eng.playing ? 'pause' : 'play'); };
  root.querySelector('#sc').oninput = (e) => eng.seek(e.target.value / 1000 * eng.duration());
  root.querySelector('#go').onclick = () => { if (!regions.length) return toast('Draw a box over the watermark first', 'err'); if (!root.querySelector('#own').checked) return toast('Confirm you have the rights to edit this video', 'err'); eng.pause(); runVideo(proj(1080), baseName(it.name) + ' (clean)', it); };
  paint(); pv();
}
function frame(t, it) {
  if (!it) { shell(t, pickBlock('Choose a video')); return bindPick('video', (x) => frame(t, x)); }
  shell(t, `<div class="split"><div class="panel"><div class="screen"><video id="v" src="${urlOf(it)}" playsinline controls></video></div></div><div class="stack"><div class="panel">${fileBar(it)}</div><div class="panel"><p class="small mute">Pause on the frame you want, then save it at the video's full size (${it.w}×${it.h}).</p><div class="row" style="margin-top:12px"><button class="btn pri" data-f="png">${icon('image')} Save PNG</button><button class="btn" data-f="jpg">JPEG</button></div></div></div></div>`);
  setName(root, '.fn', it.name);
  root.querySelectorAll('[data-f]').forEach((b) => b.onclick = async () => { const v = root.querySelector('#v'); v.pause(); const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight; c.getContext('2d').drawImage(v, 0, 0); const bl = await new Promise((r) => c.toBlob(r, b.dataset.f === 'jpg' ? 'image/jpeg' : 'image/png', 0.95)); finishVideo(bl, b.dataset.f, `${baseName(it.name)} @ ${fmtTime(v.currentTime).replace(':', '.')}`); });
}

// ---------- audio tools ----------
function extract(t, it) {
  if (!it) { shell(t, pickBlock('Choose a video')); return bindPick('audio', (x) => extract(t, x)); }
  let fmt = settings.audioFormat;
  shell(t, `<div class="panel" style="max-width:720px">${fileBar(it)}<div style="margin-top:16px"><b class="small">Format</b><div style="margin-top:6px">${seg('fmt', [['mp3', 'MP3 · 192 kbps'], ['wav', 'WAV · lossless']], fmt)}</div></div><button class="btn pri lg" id="go" style="margin-top:16px">${icon('music')} Extract audio</button></div>`);
  setName(root, '.fn', it.name); bindSeg(root, (k, v) => fmt = v);
  root.querySelector('#go').onclick = () => audioConvert(it, fmt);
}
function abCompare(a, b) {
  return `<div class="grid g2" style="margin-top:14px"><div><b class="small">Before</b><div class="wave" style="height:70px;margin-top:6px"><canvas id="wa"></canvas></div></div><div><b class="small">After</b><div class="wave" style="height:70px;margin-top:6px"><canvas id="wb"></canvas></div></div></div><div class="row" style="margin-top:10px"><button class="btn sm" data-ab="a">${icon('play')} Play before</button><button class="btn sm" data-ab="b">${icon('play')} Play after</button><button class="btn sm ghost" data-ab="x">Stop</button></div>`;
}
function bindAB(bufA, bufB) {
  drawWave(root.querySelector('#wa'), bufA, { color: '#6d6c7a' }); drawWave(root.querySelector('#wb'), bufB, { color: '#06b6d4' });
  let ac, src; const stop = () => { try { src && src.stop(); } catch {} ac && ac.close(); ac = null; };
  root.querySelectorAll('[data-ab]').forEach((b) => b.onclick = () => { stop(); if (b.dataset.ab === 'x') return; ac = new AudioContext(); src = ac.createBufferSource(); src.buffer = b.dataset.ab === 'a' ? bufA : bufB; src.connect(ac.destination); src.start(0, 0); });
}
function clean(t, it) {
  if (!it) { shell(t, pickBlock('Choose a recording', 'A voice recording, or a video with speech.')); return bindPick('audio', (x) => clean(t, x)); }
  let strength = settings.noise === 'off' ? 'balanced' : settings.noise, hum = 50, out, src;
  shell(t, `<div class="panel" style="max-width:900px">${fileBar(it)}<div class="grid g2" style="margin-top:16px"><div><b class="small">Strength</b><div style="margin-top:6px">${seg('strength', [['light', 'Light'], ['balanced', 'Balanced'], ['strong', 'Strong']], strength)}</div></div><div><b class="small">Electrical hum</b><div style="margin-top:6px">${seg('hum', [['0', 'None'], ['50', '50 Hz (India, Europe)'], ['60', '60 Hz (Americas)']], hum)}</div></div></div>
  <div class="row" style="margin-top:16px"><button class="btn pri" id="go">${icon('wand')} Clean it</button><button class="btn" id="save" disabled>${icon('down')} Save cleaned audio</button></div><div id="ab"></div></div>`);
  setName(root, '.fn', it.name); bindSeg(root, (k, v) => { if (k === 'hum') hum = +v; else strength = v; });
  root.querySelector('#go').onclick = async () => { const j = job('Cleaning voice'); try { j.set(null, 'Decoding'); src = src || await decodeAudio(it.blob); j.set(null, 'Filtering and gating'); out = await cleanVoice(src, { strength, hum }); j.done(); root.querySelector('#ab').innerHTML = abCompare(); bindAB(src, out); root.querySelector('#save').disabled = false; } catch (e) { j.done(); toast(e.message, 'err'); } };
  root.querySelector('#save').onclick = async () => { const j = job('Encoding'); const { blob, ext } = await exportAudio(out, settings.audioFormat, (x) => j.set(x)); j.done(); const o = await lib.add(new File([blob], baseName(it.name) + ' (clean).' + ext, { type: blob.type }), { source: 'tools' }); resultDlg(o); };
}
function loud(t, it) {
  if (!it) { shell(t, pickBlock('Choose audio or video')); return bindPick('audio', (x) => loud(t, x)); }
  let target = settings.loudness, buf, lufs;
  shell(t, `<div class="panel" style="max-width:760px">${fileBar(it)}<div class="grid g3" style="margin-top:16px" id="m"><div class="panel flat"><span class="small mute">Now</span><h2 id="now">…</h2></div><div class="panel flat"><span class="small mute">Peak</span><h2 id="pk">…</h2></div><div class="panel flat"><span class="small mute">Change</span><h2 id="ch">…</h2></div></div>
  <div style="margin-top:16px"><b class="small">Aim for</b><div style="margin-top:6px">${seg('target', [['-14', '−14 LUFS · YouTube, Instagram, Spotify'], ['-16', '−16 · Podcasts, Apple'], ['-23', '−23 · Television']], target)}</div></div><button class="btn pri lg" id="go" style="margin-top:16px">${icon('voice')} Match loudness</button></div>`);
  setName(root, '.fn', it.name);
  const upd = () => { if (lufs == null) return; root.querySelector('#ch').textContent = (target - lufs > 0 ? '+' : '') + (target - lufs).toFixed(1) + ' dB'; };
  bindSeg(root, (k, v) => { target = +v; upd(); });
  (async () => { try { buf = await decodeAudio(it.blob); lufs = await measureLUFS(buf); root.querySelector('#now').textContent = lufs.toFixed(1) + ' LUFS'; root.querySelector('#pk').textContent = (20 * Math.log10(peakOf(buf) || 1e-6)).toFixed(1) + ' dBFS'; upd(); } catch (e) { root.querySelector('#now').textContent = 'No audio'; } })();
  root.querySelector('#go').onclick = () => { if (!buf) return toast('Still measuring…'); runAudio(async () => applyGain(buf, Math.pow(10, (target - lufs) / 20)), baseName(it.name) + ` (${target} LUFS)`, it); };
}
function music(t) {
  let mood = 'upbeat', secs = 60, src, ac, buf;
  shell(t, `<div class="split"><div class="panel"><h3>Mood</h3><div class="grid g3" style="margin-top:12px">${Object.entries(MOODS).map(([k, m]) => `<button class="opt ${k === mood ? 'on' : ''}" data-m="${k}"><b>${m.name}</b><small>${m.bpm} BPM</small></button>`).join('')}</div>
  <label class="f" style="margin-top:14px">Length <span id="lv">${secs}s</span><input type="range" id="len" min="10" max="300" step="5" value="${secs}"></label>
  <div class="row" style="margin-top:14px"><button class="btn pri" id="mk">${icon('music')} Compose</button><button class="btn" id="pl" disabled>${icon('play')} Play</button><button class="btn" id="sv" disabled>${icon('down')} Save to library</button></div><div class="wave" style="margin-top:14px;height:70px"><canvas id="w"></canvas></div></div>
  <div class="panel"><h3>Royalty-free, made here</h3><p class="small mute" style="margin-top:8px">Each track is composed on your device from chords, bass, rhythm and texture — so it is yours to use anywhere. Tracks you save appear in the Editor and AI Video music pickers.</p></div></div>`);
  root.querySelectorAll('[data-m]').forEach((b) => b.onclick = () => { mood = b.dataset.m; root.querySelectorAll('[data-m]').forEach((x) => x.classList.toggle('on', x === b)); });
  root.querySelector('#len').oninput = (e) => { secs = +e.target.value; root.querySelector('#lv').textContent = secs + 's'; };
  root.querySelector('#mk').onclick = async (e) => { const mk = e.currentTarget; mk.textContent = 'Composing…'; buf = await generateMusic(mood, secs); mk.innerHTML = `${icon('music')} Compose`; drawWave(root.querySelector('#w'), buf, { color: '#06b6d4' }); root.querySelector('#pl').disabled = root.querySelector('#sv').disabled = false; };
  root.querySelector('#pl').onclick = (e) => { if (ac) { ac.close(); ac = null; e.currentTarget.innerHTML = `${icon('play')} Play`; return; } ac = new AudioContext(); src = ac.createBufferSource(); src.buffer = buf; src.connect(ac.destination); src.start(); e.currentTarget.innerHTML = `${icon('pause')} Stop`; };
  root.querySelector('#sv').onclick = async () => { const j = job('Encoding'); const { blob, ext } = await exportAudio(buf, settings.audioFormat, (x) => j.set(x)); j.done(); const o = await lib.add(new File([blob], `${MOODS[mood].name} ${secs}s.${ext}`, { type: blob.type }), { source: 'music' }); resultDlg(o); };
}
function vo(t) {
  let rec, chunks = [], stream, ac, raf, t0;
  const can = !!navigator.mediaDevices?.getUserMedia && !inClaude();
  shell(t, `${can ? '' : `<div class="note warn" style="margin-bottom:16px">${icon('info')}<span>${inClaude() ? 'This view runs inside Claude, which does not give pages the microphone. Open the app in a normal browser tab to record, or import a take below.' : 'This browser has no microphone access.'}</span></div>`}
  <div class="split"><div class="panel"><h3>Take</h3><div class="wave" style="margin-top:12px;height:110px"><canvas id="lv"></canvas></div><div class="row" style="margin-top:14px"><button class="btn pri lg" id="r" style="--ac:#dc2626;--ac2:#ef4444" ${can ? '' : 'disabled'}>${icon('mic')} Record a take</button><span class="tc" id="el"></span></div>
  <label class="f" style="margin-top:14px">Script to read (optional)<textarea id="sc" placeholder="Paste your script here to read from while recording…"></textarea></label></div>
  <div class="panel"><div class="ph"><h3>Takes</h3><label class="btn sm">${icon('up')} Import<input type="file" accept="audio/*" hidden id="imp"></label></div><div class="list" id="tk"></div></div></div>`);
  const paint = async () => { const takes = (await lib.all()).filter((i) => i.source === 'voiceover'); const el = root.querySelector('#tk'); el.innerHTML = takes.length ? takes.map((x, i) => `<div class="li" style="flex-wrap:wrap"><span class="sp small"><b></b> · ${fmtTime(x.duration)}</span><audio controls src="${urlOf(x)}" style="height:32px;max-width:100%"></audio><button class="btn sm" data-c="${i}">${icon('wand')} Clean</button><button class="btn sm" data-s="${i}">${icon('down')}</button></div>`).join('') : '<div class="empty">No takes yet</div>'; el.querySelectorAll('b').forEach((b, i) => b.textContent = takes[i].name); el.querySelectorAll('[data-c]').forEach((b) => b.onclick = () => clean(T.find((x) => x.id === 'clean'), takes[+b.dataset.c])); el.querySelectorAll('[data-s]').forEach((b) => b.onclick = () => saveFile(takes[+b.dataset.s].blob, takes[+b.dataset.s].name)); };
  root.querySelector('#imp').onchange = async (e) => { const f = e.target.files[0]; if (f) { await lib.add(f, { source: 'voiceover' }); paint(); } };
  root.querySelector('#r').onclick = async (e) => {
    const btn = e.currentTarget;
    if (rec) { rec.stop(); return; }
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: false } }); } catch { return toast('Microphone was not allowed', 'err'); }
    ac = new AudioContext(); const an = ac.createAnalyser(); an.fftSize = 1024; ac.createMediaStreamSource(stream).connect(an);
    const cv = root.querySelector('#lv'), x = cv.getContext('2d'), d = new Uint8Array(an.fftSize); cv.width = cv.clientWidth; cv.height = cv.clientHeight;
    const draw = () => { an.getByteTimeDomainData(d); x.clearRect(0, 0, cv.width, cv.height); x.strokeStyle = '#06b6d4'; x.lineWidth = 2; x.beginPath(); for (let i = 0; i < d.length; i++) { const px = i / d.length * cv.width, py = d[i] / 255 * cv.height; i ? x.lineTo(px, py) : x.moveTo(px, py); } x.stroke(); root.querySelector('#el').textContent = fmtTime((Date.now() - t0) / 1000); raf = requestAnimationFrame(draw); };
    const mt = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm'].find((m) => MediaRecorder.isTypeSupported(m)) || '';
    rec = new MediaRecorder(stream, mt ? { mimeType: mt } : {}); chunks = []; rec.ondataavailable = (ev) => chunks.push(ev.data);
    rec.onstop = async () => { cancelAnimationFrame(raf); stream.getTracks().forEach((tr) => tr.stop()); ac.close(); const b = new Blob(chunks, { type: rec.mimeType }); rec = null; btn.innerHTML = `${icon('mic')} Record a take`; await lib.add(new File([b], 'Take ' + new Date().toLocaleTimeString().replace(/:/g, '.') + (b.type.includes('mp4') ? '.m4a' : '.webm'), { type: b.type }), { source: 'voiceover' }); paint(); };
    t0 = Date.now(); rec.start(); draw(); btn.innerHTML = `<span class="recdot"></span> Stop`;
  };
  paint();
}
function sep(t, it) {
  if (!it) { shell(t, pickBlock('Choose a song or video', 'Works best on stereo mixes where the voice sits in the centre.')); return bindPick('audio', (x) => sep(t, x)); }
  let res;
  shell(t, `<div class="panel" style="max-width:900px">${fileBar(it)}<button class="btn pri lg" id="go" style="margin-top:16px">${icon('voice')} Split into voice and music</button><div id="out"></div></div>`);
  setName(root, '.fn', it.name);
  root.querySelector('#go').onclick = async () => {
    const j = job('Separating', ['Decode', 'Split', 'Done']);
    try { j.stage(0); const buf = await decodeAudio(it.blob); j.stage(1); res = await separate(buf); j.done();
      root.querySelector('#out').innerHTML = `${res.stereo ? '' : `<div class="note warn" style="margin-top:14px">${icon('info')}<span>This file is mono, so voice and music share one channel; the split relies on frequency only and will be rough.</span></div>`}${abCompare()}<div class="row" style="margin-top:12px"><button class="btn" data-k="voice">${icon('down')} Save voice</button><button class="btn" data-k="music">${icon('down')} Save music</button></div>`;
      root.querySelectorAll('[data-ab]').forEach((b) => { if (b.dataset.ab === 'a') b.innerHTML = `${icon('play')} Play voice`; if (b.dataset.ab === 'b') b.innerHTML = `${icon('play')} Play music`; });
      bindAB(res.voice, res.music);
      root.querySelectorAll('[data-k]').forEach((b) => b.onclick = async () => { const jj = job('Encoding'); const { blob, ext } = await exportAudio(res[b.dataset.k], settings.audioFormat, (x) => jj.set(x)); jj.done(); const o = await lib.add(new File([blob], `${baseName(it.name)} (${b.dataset.k}).${ext}`, { type: blob.type }), { source: 'tools' }); resultDlg(o); });
    } catch (e) { j.done(); toast(e.message, 'err'); }
  };
}

// ---------- files ----------
async function info(t, it) {
  if (!it) { shell(t, pickBlock('Choose a file', 'Photos show camera and location details; videos show their format.')); return bindPick('any', (x) => info(t, x)); }
  const rows = [['Name', it.name], ['Type', it.type || 'Unknown'], ['Size', fmtBytes(it.size)], ['Added', new Date(it.created).toLocaleString()]];
  if (it.w) rows.push(['Picture', `${it.w} × ${it.h}`]);
  if (it.duration) rows.push(['Length', fmtTime(it.duration, true)], ['Average bitrate', ((it.size * 8) / it.duration / 1e6).toFixed(2) + ' Mbps']);
  if (it.blob.lastModified) rows.push(['File date', new Date(it.blob.lastModified).toLocaleString()]);
  const exif = it.kind === 'image' ? await readExif(it.blob) : {};
  const hidden = Object.entries(exif);
  const strings = await scanStrings(it.blob);
  shell(t, `<div class="split"><div class="panel"><h3>What the file says</h3><div class="list small" style="margin-top:12px">${rows.map(([a]) => `<div class="row between"><span class="mute">${a}</span><b></b></div>`).join('')}</div>
    <h3 style="margin-top:18px">Hidden details</h3><div class="list small" style="margin-top:10px">${hidden.length ? hidden.map(([a]) => `<div class="row between"><span class="mute">${esc(a)}</span><b></b></div>`).join('') : ''}${strings.length ? strings.map(() => `<div class="row between"><span class="mute">Software tag</span><b></b></div>`).join('') : ''}${!hidden.length && !strings.length ? '<p class="mute">Nothing personal found in the parts this tool can read.</p>' : ''}</div></div>
    <div class="panel"><h3>Save a clean copy</h3><p class="small mute" style="margin-top:6px">${it.kind === 'image' ? 'The picture is redrawn into a new file, which leaves camera, date, location and software details behind.' : 'The video is re-encoded on this device into a new file, which carries no camera, location or editing-software details.'}</p><button class="btn pri" id="cl" style="margin-top:14px">${icon('check')} Make a clean copy</button></div></div>`);
  root.querySelectorAll('.list b').forEach((b, i) => { const all = [...rows.map((r) => r[1]), ...hidden.map((h) => h[1]), ...strings]; b.textContent = String(all[i]); });
  root.querySelector('#cl').onclick = async () => {
    if (it.kind === 'image') { const im = await loadImg(urlOf(it)); const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; c.getContext('2d').drawImage(im, 0, 0); const jpg = /jpe?g/i.test(it.type); const b = await new Promise((r) => c.toBlob(r, jpg ? 'image/jpeg' : 'image/png', 0.95)); return finishVideo(b, jpg ? 'jpg' : 'png', baseName(it.name) + ' (clean)', it); }
    if (it.kind === 'audio') return audioConvert(it, settings.audioFormat);
    const ar = (it.w || 16) / (it.h || 9), H = Math.min(it.h || 1080, 2160), W = Math.round(H * ar);
    runVideo({ W: W - W % 2, H: H - H % 2, fps: settings.fps, clips: [{ kind: 'video', item: it, in: 0, out: it.duration, speed: 1, fit: 'contain' }], audio: [] }, baseName(it.name) + ' (clean)', it, { bitrate: bitrateFor(W, H, settings.fps, 'studio') });
  };
}
async function scanStrings(blob) {
  try { const head = new TextDecoder('latin1').decode(await blob.slice(0, 256 * 1024).arrayBuffer()); const found = new Set(); for (const m of head.matchAll(/(Lavf[\d.]+|Adobe [A-Za-z ]+[\d.]*|iPhone[ \d\w]*|Android[ \d.]*|GoPro[\w ]*|HandBrake[ \d.]*|CapCut|DaVinci Resolve|Premiere Pro|Final Cut Pro|com\.apple\.quicktime\.[a-z.]+)/g)) found.add(m[1].trim()); return [...found].slice(0, 8); } catch { return []; }
}
async function readExif(blob) {
  const out = {};
  try {
    const b = new DataView(await blob.slice(0, 256 * 1024).arrayBuffer()); if (b.getUint16(0) !== 0xffd8) return out;
    let o = 2; while (o < b.byteLength - 4) { const m = b.getUint16(o); const len = b.getUint16(o + 2); if (m === 0xffe1 && b.getUint32(o + 4) === 0x45786966) { parseTiff(b, o + 10, out); break; } o += 2 + len; }
  } catch {}
  return out;
}
function parseTiff(b, t0, out) {
  const le = b.getUint16(t0) === 0x4949, u16 = (p) => b.getUint16(p, le), u32 = (p) => b.getUint32(p, le);
  const str = (p, n) => { let s = ''; for (let i = 0; i < n; i++) { const c = b.getUint8(p + i); if (!c) break; s += String.fromCharCode(c); } return s.trim(); };
  const tags = { 0x010f: 'Camera maker', 0x0110: 'Camera model', 0x0131: 'Software', 0x0132: 'Modified', 0x9003: 'Taken', 0x013b: 'Artist', 0x8298: 'Copyright', 0xa434: 'Lens' };
  const rat = (p) => u32(p) / (u32(p + 4) || 1);
  const ifd = (p, gps) => { const n = u16(p); const g = {}; for (let i = 0; i < n; i++) { const e = p + 2 + i * 12, tag = u16(e), type = u16(e + 2), cnt = u32(e + 4), vo = cnt * ([0, 1, 1, 2, 4, 8][type] || 1) > 4 ? t0 + u32(e + 8) : e + 8;
      if (gps) { if (tag === 1 || tag === 3) g[tag] = str(vo, 2); if ((tag === 2 || tag === 4) && type === 5) g[tag] = rat(vo) + rat(vo + 8) / 60 + rat(vo + 16) / 3600; continue; }
      if (tags[tag] && type === 2) out[tags[tag]] = str(vo, cnt);
      if (tag === 0x8769) ifd(t0 + u32(e + 8)); if (tag === 0x8825) ifd(t0 + u32(e + 8), true); }
    if (gps && g[2] != null) out['Location (GPS)'] = `${(g[1] === 'S' ? -1 : 1) * g[2].toFixed(5)}, ${(g[3] === 'W' ? -1 : 1) * (g[4] || 0).toFixed(5)}`;
  };
  ifd(t0 + u32(t0 + 4));
}
function url(t) {
  shell(t, `<div class="panel" style="max-width:760px">${inClaude() ? `<div class="note warn" style="margin-bottom:14px">${icon('info')}<span>Inside Claude, pages cannot reach other websites, so this tool only works when the app is opened in a normal browser tab.</span></div>` : ''}
  <label class="f">Direct link to a video, audio or image file<input type="url" id="u" placeholder="https://example.com/clip.mp4"></label>
  <div class="note" style="margin-top:12px">${icon('info')}<span>Browsers can only fetch direct file links from servers that allow it. Pages on video sites (YouTube, Instagram, X) are not files and need their own download first. Only save material you own or are licensed to use.</span></div>
  <label class="row small mute" style="margin-top:12px"><input type="checkbox" id="own"> I own this material or am licensed to use it</label><button class="btn pri lg" id="go" style="margin-top:12px">${icon('down')} Fetch file</button></div>`);
  root.querySelector('#go').onclick = async () => { const u = root.querySelector('#u').value.trim(); if (!/^https?:\/\//.test(u)) return toast('Enter a full https:// link', 'err'); if (!root.querySelector('#own').checked) return toast('Confirm you have the rights to this material', 'err'); const j = job('Fetching'); try { const it = await fetchToLibrary(u); j.done(); resultDlg(it); } catch (e) { j.done(); toast(e.message, 'err'); } };
}

// ---------- library ----------
async function library() {
  let q2 = '', src = 'all';
  root.innerHTML = `<button class="back" id="bk">${icon('back')} Creator Toolbox</button><div class="vh"><div><div class="eyebrow">Media library</div><h1>Everything you added or made</h1><p>Stored in this browser only. Clearing your browser data removes it.</p></div><div class="row"><label class="btn pri">${icon('up')} Add files<input type="file" multiple accept="video/*,audio/*,image/*" hidden id="add"></label></div></div>
  <div class="panel" style="padding:12px;margin-bottom:16px"><div class="row"><input type="search" id="q" placeholder="Search by name…" style="flex:1;min-width:200px"><div class="chips">${[['all', 'All'], ['upload', 'Added'], ['made', 'Made here'], ['star', 'Starred']].map(([k, l]) => `<button class="chip ${k === src ? 'on' : ''}" data-s="${k}">${l}</button>`).join('')}</div></div></div><div class="panel" id="grid"></div>`;
  root.querySelector('#bk').onclick = () => go('tools');
  root.querySelector('#add').onchange = async (e) => { for (const f of e.target.files) await lib.add(f); paint(); };
  root.querySelector('#q').oninput = (e) => { q2 = e.target.value.toLowerCase(); paint(); };
  root.querySelectorAll('[data-s]').forEach((b) => b.onclick = () => { src = b.dataset.s; root.querySelectorAll('[data-s]').forEach((x) => x.classList.toggle('on', x === b)); paint(); });
  async function paint() {
    const items = (await lib.all()).filter((i) => (src === 'all' || (src === 'star' ? i.starred : src === 'made' ? i.source !== 'upload' : i.source === 'upload')) && (!q2 || i.name.toLowerCase().includes(q2)));
    const g = root.querySelector('#grid');
    g.innerHTML = items.length ? `<div class="thumbs">${items.map(thumbHTML).join('')}</div>` : `<div class="empty">${icon('folder')}<b>Nothing here</b><span>Add files, or make something in any tool.</span></div>`;
    g.querySelectorAll('.thumb').forEach((t) => t.onclick = async () => {
      const it = await lib.get(t.dataset.id);
      const d = dialog({ title: it.name, sub: `${it.kind} · ${fmtBytes(it.size)}${it.duration ? ' · ' + fmtTime(it.duration) : ''}${it.w ? ' · ' + it.w + '×' + it.h : ''} · ${it.source}`, size: 'md',
        body: it.kind === 'video' ? `<div class="screen"><video controls playsinline src="${urlOf(it)}"></video></div>` : it.kind === 'audio' ? `<audio controls src="${urlOf(it)}" style="width:100%"></audio>` : it.kind === 'image' ? `<img src="${urlOf(it)}" style="max-width:100%;border-radius:12px">` : '<p class="mute">No preview</p>',
        foot: `<button class="btn ghost danger" data-del>${icon('trash')} Delete</button><button class="btn ghost" data-st>${icon('star')} ${it.starred ? 'Unstar' : 'Star'}</button><span class="sp"></span>${it.kind === 'video' ? `<button class="btn" data-go="editor">Edit</button><button class="btn" data-go="captions">Caption</button><button class="btn" data-go="ai-clips">Find clips</button>` : ''}<button class="btn pri" data-dl>${icon('down')} Save</button>` });
      d.foot.querySelector('[data-dl]').onclick = () => saveFile(it.blob, it.name);
      d.foot.querySelector('[data-st]').onclick = async () => { await lib.update(it.id, { starred: !it.starred }); d.close(); paint(); };
      d.foot.querySelector('[data-del]').onclick = async () => { if (await confirmBox('Delete this file?', `“${it.name}” will be removed from this browser.`, 'Delete', true)) { await lib.del(it.id); d.close(); paint(); } };
      d.foot.querySelectorAll('[data-go]').forEach((b) => b.onclick = () => { d.close(); go(b.dataset.go, b.dataset.go === 'editor' ? { add: it.id } : { id: it.id }); });
    });
  }
  paint();
}
void envelope; void sleep; void tog;
