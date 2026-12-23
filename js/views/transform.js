import { esc, icon, toast, pickMedia, lib, saveFile, job, chime, settings, fmtTime, lsGet, lsSet, uid, baseName, seg, bindSeg, dialog } from '../core.js';
import { Engine, exportProject, sizeFor, decodeAudio, activity, measureLUFS, GRADES, projectDur } from '../media.js';

const STAGES = {
  trimEnds: { name: 'Trim the ends', desc: 'Cut a fixed amount from the start and end.', def: { start: 0, end: 0 } },
  silence: { name: 'Cut the silences', desc: 'Remove pauses longer than a set length, keeping a little air.', def: { gap: 0.7, pad: 0.15 }, audio: true },
  speed: { name: 'Change speed', desc: 'Play the whole video faster or slower.', def: { value: 1.15 } },
  reframe: { name: 'Reframe', desc: 'Change the shape for Shorts, Reels or a square post.', def: { aspect: '9:16', fit: 'blur' } },
  grade: { name: 'Colour grade', desc: 'Apply one look across every shot.', def: { preset: 'warm' } },
  mirror: { name: 'Mirror', desc: 'Flip the picture left to right.', def: {} },
  loudness: { name: 'Match loudness', desc: 'Bring the voice to a platform loudness target.', def: { target: -14 }, audio: true },
  fade: { name: 'Fade in & out', desc: 'Soft start and end.', def: { in: 0.5, out: 0.6 } },
  watermark: { name: 'Watermark', desc: 'A small handle or name in a corner.', def: { text: '@yourname', pos: 'br' } },
  size: { name: 'Output size', desc: 'Resolution of the finished file.', def: { res: '1080' } },
};
const RECIPES = {
  essential: { name: 'Essential', desc: 'Silence cut, loudness, fades', stages: ['silence', 'loudness', 'fade', 'size'] },
  professional: { name: 'Professional', desc: 'Vertical, graded, watermarked', stages: ['silence', 'reframe', 'grade', 'loudness', 'fade', 'watermark', 'size'] },
  ultimate: { name: 'Ultimate', desc: 'Everything, sped up a touch', stages: ['trimEnds', 'silence', 'speed', 'reframe', 'grade', 'loudness', 'fade', 'watermark', 'size'] },
};
let root, S, eng;
const fresh = () => { const st = lsGet('jc.transform', null); return st || { recipe: 'essential', stages: RECIPES.essential.stages.map((k) => ({ k, on: true, o: { ...STAGES[k].def } })), queue: [], sel: 0, walk: true }; };
const persist = () => lsSet('jc.transform', { ...S, queue: S.queue });

export default {
  async mount(r) { root = r; S = fresh(); render(); },
  unmount() { eng && eng.destroy(); eng = null; },
};
function render() {
  const pipes = lsGet('jc.pipelines', []);
  root.innerHTML = `<div class="vh"><div><div class="eyebrow">Transform</div><h1>Run a video through a stack of stages</h1><p>Ready-made recipes or your own pipeline — each stage makes one change, and every run lands in Transform history.</p></div><div class="row"><button class="btn sm" id="how">${icon('help')} How it works</button></div></div>
  <div class="panel" style="padding:8px;margin-bottom:16px"><div class="steps">${[['Choose a recipe', (RECIPES[S.recipe]?.name || 'Your pipeline') + ' · ' + S.stages.filter((s) => s.on).length + ' stages'], ['Add your video', 'Import queue, right'], ['Check each stage', 'Preview & stage settings'], ['Collect the file', 'Transform history, below']].map(([t, d], i) => `${i ? '<span class="ln"></span>' : ''}<span class="step ${i === (S.queue.length ? 2 : 1) ? 'on' : i < (S.queue.length ? 2 : 1) ? 'done' : ''}"><i>${i + 1}</i><span>${t}<small class="dim" style="display:block;font-weight:500;font-size:11px">${d}</small></span></span>`).join('')}</div></div>
  ${S.walk ? `<div class="panel" style="margin-bottom:16px"><div class="ph"><div><div class="eyebrow">Walkthrough</div><h3>Two ways to transform a video</h3><p>Each stage makes one small change and writes a new file; your original is never touched.</p></div><button class="btn sm icon ghost" id="hide" aria-label="Hide">${icon('x')}</button></div>
    <div class="grid g3"><div class="panel flat"><span class="badge">Simplest</span><h3 style="margin-top:8px">Use a ready-made recipe</h3><div class="list small" style="margin-top:10px">${Object.entries(RECIPES).map(([k, r]) => `<div class="row between"><b>${r.name}</b><span class="dim">${r.stages.length} stages</span></div>`).join('')}</div></div>
    <div class="panel flat" style="box-shadow:inset 0 0 0 1px var(--ac)"><span class="badge ac">Your rules</span><h3 style="margin-top:8px">Build your own pipeline</h3><p class="small mute" style="margin-top:6px">Tick only the stages you need, set their values, save it and run it on any video.</p></div>
    <div class="panel flat"><span class="badge">Where things are</span><h3 style="margin-top:8px">The workspace, panel by panel</h3><p class="small mute" style="margin-top:6px">Preview on the left, stage settings in the middle, the import queue on the right, history below.</p></div></div></div>` : ''}
  <div class="grid g3" style="align-items:start">
    <div class="panel"><div class="ph"><h3>Preview</h3><span class="small dim" id="pinf"></span></div><div class="screen" style="min-height:200px"><canvas id="cv"></canvas></div><div class="transport"><button class="btn icon" id="pp">${icon('play')}</button><span class="tc" id="tc"></span></div><p class="small dim" style="margin-top:6px">Shows the first video in the queue with every ticked stage applied.</p></div>
    <div class="panel"><div class="ph"><h3>Stage settings</h3><select id="rec" style="width:auto">${Object.entries(RECIPES).map(([k, r]) => `<option value="${k}" ${S.recipe === k ? 'selected' : ''}>${r.name}</option>`).join('')}${pipes.map((p) => `<option value="p:${esc(p.id)}" ${S.recipe === 'p:' + p.id ? 'selected' : ''}></option>`).join('')}<option value="custom" ${S.recipe === 'custom' ? 'selected' : ''}>Custom</option></select></div><div class="list" id="stg"></div>
      <div class="row" style="margin-top:12px"><button class="btn sm" id="savep">${icon('plus')} Save as my pipeline</button></div></div>
    <div class="panel"><div class="ph"><h3>Import queue</h3><span class="badge">${S.queue.length}</span></div><button class="btn" style="width:100%" id="addv">${icon('plus')} Add video files</button><div class="list" id="q" style="margin-top:10px"></div>
      <button class="btn pri lg" style="width:100%;margin-top:14px" id="run" ${S.queue.length ? '' : 'disabled'}>${icon('transform')} Run ${S.queue.length > 1 ? 'all ' + S.queue.length : ''}</button></div>
  </div>
  <div class="panel" style="margin-top:16px"><div class="ph"><div><h3>Transform history</h3><p>Every finished file, ready to open.</p></div><button class="btn sm ghost" id="clrh">Clear history</button></div><div class="list" id="hist"></div></div>`;
  const recSel = root.querySelector('#rec'); pipes.forEach((p) => { const o = recSel.querySelector(`option[value="p:${CSS.escape(p.id)}"]`); if (o) o.textContent = p.name; });
  root.querySelector('#hide') && (root.querySelector('#hide').onclick = () => { S.walk = false; persist(); render(); });
  root.querySelector('#how').onclick = () => { S.walk = true; persist(); render(); };
  recSel.onchange = () => { const v = recSel.value; S.recipe = v; if (RECIPES[v]) S.stages = RECIPES[v].stages.map((k) => ({ k, on: true, o: { ...STAGES[k].def } })); else if (v.startsWith('p:')) { const p = pipes.find((x) => 'p:' + x.id === v); if (p) S.stages = JSON.parse(JSON.stringify(p.stages)); } else S.stages = Object.keys(STAGES).map((k) => ({ k, on: S.stages.some((s) => s.k === k && s.on), o: S.stages.find((s) => s.k === k)?.o || { ...STAGES[k].def } })); persist(); render(); };
  root.querySelector('#savep').onclick = () => { const d = dialog({ title: 'Save pipeline', size: 'sm', body: `<label class="f">Name<input type="text" id="pn" value="My pipeline"></label>`, foot: `<button class="btn pri" data-s>Save</button>` }); d.foot.querySelector('[data-s]').onclick = () => { const name = d.body.querySelector('#pn').value.trim() || 'My pipeline'; const l = lsGet('jc.pipelines', []); const id = uid(); l.push({ id, name, stages: S.stages }); lsSet('jc.pipelines', l); S.recipe = 'p:' + id; persist(); d.close(); render(); toast('Pipeline saved', 'ok'); }; };
  root.querySelector('#addv').onclick = async () => { const its = await pickMedia({ accept: 'video', multiple: true, title: 'Add videos to the queue' }); its.forEach((i) => S.queue.push(i.id)); persist(); render(); };
  root.querySelector('#run').onclick = runAll;
  root.querySelector('#clrh').onclick = () => { lsSet('jc.transform.history', []); paintHist(); };
  root.querySelector('#pp').onclick = () => { if (!eng) return; eng.playing ? eng.pause() : eng.play(); root.querySelector('#pp').innerHTML = icon(eng.playing ? 'pause' : 'play'); };
  paintStages(); paintQueue(); paintHist(); preview();
}
function paintStages() {
  const el = root.querySelector('#stg'); const all = S.recipe === 'custom' ? S.stages : S.stages;
  el.innerHTML = all.map((s, i) => { const d = STAGES[s.k]; return `<div class="li" style="flex-direction:column;align-items:stretch;gap:8px"><div class="row"><label class="tog"><input type="checkbox" data-on="${i}" ${s.on ? 'checked' : ''}><span></span></label><span class="sp"><b class="small">${d.name}</b><span class="small dim" style="display:block">${d.desc}</span></span></div>${s.on ? `<div data-opts="${i}">${opts(s, i)}</div>` : ''}</div>`; }).join('') + (S.recipe === 'custom' ? '' : `<button class="btn sm ghost" id="more">${icon('plus')} Add a stage</button>`);
  el.querySelectorAll('[data-on]').forEach((x) => x.onchange = () => { S.stages[+x.dataset.on].on = x.checked; persist(); paintStages(); preview(); });
  el.querySelectorAll('[data-o]').forEach((x) => x.oninput = x.onchange = () => { const [i, k] = x.dataset.o.split('.'); S.stages[+i].o[k] = x.type === 'number' || x.type === 'range' ? +x.value : x.value; persist(); previewSoon(); });
  bindSeg(el, (k, v) => { const [i, kk] = k.split('.'); S.stages[+i].o[kk] = v; persist(); preview(); });
  const m = el.querySelector('#more'); if (m) m.onclick = () => { const missing = Object.keys(STAGES).filter((k) => !S.stages.some((s) => s.k === k)); if (!missing.length) return; const d = dialog({ title: 'Add a stage', size: 'sm', body: `<div class="list">${missing.map((k) => `<button class="opt" data-k="${k}"><b>${STAGES[k].name}</b><small>${STAGES[k].desc}</small></button>`).join('')}</div>` }); d.body.querySelectorAll('[data-k]').forEach((b) => b.onclick = () => { S.stages.push({ k: b.dataset.k, on: true, o: { ...STAGES[b.dataset.k].def } }); S.recipe = 'custom'; persist(); d.close(); render(); }); };
}
function opts(s, i) {
  const n = (k, l, a, b, st) => `<label class="f">${l}<input type="number" data-o="${i}.${k}" min="${a}" max="${b}" step="${st}" value="${s.o[k]}"></label>`;
  switch (s.k) {
    case 'trimEnds': return `<div class="grid g2">${n('start', 'From start (s)', 0, 600, 0.5)}${n('end', 'From end (s)', 0, 600, 0.5)}</div>`;
    case 'silence': return `<div class="grid g2">${n('gap', 'Pauses longer than (s)', 0.3, 5, 0.1)}${n('pad', 'Keep air (s)', 0, 1, 0.05)}</div>`;
    case 'speed': return `<label class="f">Speed ${s.o.value}×<input type="range" data-o="${i}.value" min="0.5" max="2" step="0.05" value="${s.o.value}"></label>`;
    case 'reframe': return `${seg(i + '.aspect', [['9:16', '9:16'], ['1:1', '1:1'], ['4:5', '4:5'], ['16:9', '16:9']], s.o.aspect)}<div style="margin-top:6px">${seg(i + '.fit', [['blur', 'Blur fill'], ['cover', 'Crop'], ['contain', 'Fit']], s.o.fit)}</div>`;
    case 'grade': return `<select data-o="${i}.preset">${Object.entries(GRADES).map(([k, g]) => `<option value="${k}" ${k === s.o.preset ? 'selected' : ''}>${g.name}</option>`).join('')}</select>`;
    case 'loudness': return seg(i + '.target', [['-14', '−14 LUFS · YouTube, Reels'], ['-16', '−16 · Podcasts'], ['-23', '−23 · Broadcast']], s.o.target);
    case 'fade': return `<div class="grid g2">${n('in', 'Fade in (s)', 0, 5, 0.1)}${n('out', 'Fade out (s)', 0, 5, 0.1)}</div>`;
    case 'watermark': return `<input type="text" data-o="${i}.text" value="${esc(s.o.text)}"><div style="margin-top:6px">${seg(i + '.pos', [['tl', '↖'], ['tr', '↗'], ['bl', '↙'], ['br', '↘']], s.o.pos)}</div>`;
    case 'size': return seg(i + '.res', [['720', '720p'], ['1080', '1080p'], ['1440', '1440p'], ['2160', '4K']], s.o.res);
    default: return '';
  }
}
async function paintQueue() {
  const el = root.querySelector('#q'); const items = (await Promise.all(S.queue.map((id) => lib.get(id)))).filter(Boolean);
  S.queue = items.map((i) => i.id);
  el.innerHTML = items.length ? items.map((it, i) => `<div class="li"><span class="pv" style="width:56px;height:34px;border-radius:6px;background:#111 url('${it.thumb || ''}') center/cover;flex:none"></span><span class="sp small"><b></b><span class="dim" style="display:block">${fmtTime(it.duration)}</span></span><button class="btn sm icon ghost" data-r="${i}" aria-label="Remove">${icon('x')}</button></div>`).join('') : `<div class="empty">No videos queued<span class="small">Add files; whatever you add runs ${esc(RECIPES[S.recipe]?.name || 'your pipeline')}.</span></div>`;
  el.querySelectorAll('.li b').forEach((b, i) => b.textContent = items[i].name);
  el.querySelectorAll('[data-r]').forEach((x) => x.onclick = () => { S.queue.splice(+x.dataset.r, 1); persist(); render(); });
}
const segCache = new Map();
async function build(it, previewMode) {
  const on = (k) => S.stages.find((s) => s.k === k && s.on)?.o;
  let ranges = [[0, it.duration || 0]];
  const te = on('trimEnds'); if (te) ranges = [[Math.min(te.start, it.duration - 0.5), Math.max(te.start + 0.5, it.duration - te.end)]];
  let gain = 1, buf = null;
  if (on('silence') || on('loudness')) { try { if (!segCache.has(it.id)) { buf = await decodeAudio(it.blob); segCache.set(it.id, { segs: null, buf, lufs: null }); } buf = segCache.get(it.id).buf; } catch {} }
  const sl = on('silence');
  if (sl && buf) { const segs = activity(buf, { minGap: sl.gap, minLen: 0.15 }); const [a, b] = ranges[0]; const out = []; for (const g of segs) { const s = Math.max(a, g.start - sl.pad), e = Math.min(b, g.end + sl.pad); if (e - s > 0.15) { if (out.length && s <= out.at(-1)[1] + 0.05) out.at(-1)[1] = e; else out.push([s, e]); } } if (out.length) ranges = out; }
  const ld = on('loudness'); if (ld && buf) { const c = segCache.get(it.id); if (c.lufs == null) c.lufs = await measureLUFS(buf); gain = Math.min(8, Math.pow(10, (+ld.target - c.lufs) / 20)); }
  const sp = on('speed')?.value || 1, rf = on('reframe'), gr = on('grade'), fd = on('fade'), wm = on('watermark'), sz = on('size');
  const ar = (it.w || 16) / (it.h || 9), aspect = rf ? rf.aspect : ar > 1.2 ? '16:9' : ar < 0.8 ? '9:16' : '1:1';
  const { W, H } = sizeFor(aspect, previewMode ? 360 : (sz?.res || '1080'));
  const g = gr ? { ...GRADES[gr.preset] } : {}; delete g.name;
  const clips = ranges.map(([a, b], i) => ({ kind: 'video', item: it, in: a, out: b, speed: sp, fit: rf ? rf.fit : 'contain', grade: g, mirror: !!on('mirror'), volume: gain, fadeIn: i === 0 && fd ? fd.in : 0, fadeOut: i === ranges.length - 1 && fd ? fd.out : 0 }));
  return { W, H, fps: settings.fps, clips, watermark: wm ? { text: wm.text, pos: wm.pos, opacity: 0.7 } : null, audio: [], _info: { cuts: ranges.length - 1, gain, aspect } };
}
let pvT; const previewSoon = () => { clearTimeout(pvT); pvT = setTimeout(preview, 500); };
async function preview() {
  eng && eng.destroy(); eng = null;
  const id = S.queue[0], cv = root.querySelector('#cv'); if (!cv) return;
  if (!id) { cv.width = 320; cv.height = 180; const x = cv.getContext('2d'); x.fillStyle = '#0b0b10'; x.fillRect(0, 0, 320, 180); x.fillStyle = '#6d6c7a'; x.font = '600 13px Inter'; x.textAlign = 'center'; x.fillText('Nothing to preview yet', 160, 94); root.querySelector('#pinf').textContent = ''; return; }
  const it = await lib.get(id); const p = await build(it, true);
  eng = new Engine(p, cv); await eng.prepare(); const D = eng.duration(); await eng.seek(Math.min(1, D / 3));
  root.querySelector('#pinf').textContent = `${p._info.aspect} · ${fmtTime(D)} (was ${fmtTime(it.duration)})${p._info.cuts ? ' · ' + p._info.cuts + ' cuts' : ''}${p._info.gain !== 1 ? ' · ' + (20 * Math.log10(p._info.gain)).toFixed(1) + ' dB' : ''}`;
  eng.onTime = (t) => { const tc = root.querySelector('#tc'); if (tc) tc.textContent = fmtTime(t) + ' / ' + fmtTime(D); }; eng.onTime(0);
  eng.onEnd = () => { const b = root.querySelector('#pp'); if (b) b.innerHTML = icon('play'); };
}
async function runAll() {
  eng && eng.pause();
  const items = (await Promise.all(S.queue.map((id) => lib.get(id)))).filter(Boolean); if (!items.length) return;
  const j = job(`Transforming ${items.length} video${items.length > 1 ? 's' : ''}`, items.map((i, k) => `Video ${k + 1}`));
  const hist = lsGet('jc.transform.history', []);
  try {
    for (const [k, it] of items.entries()) {
      if (j.cancelled) break; j.stage(k); j.set(k / items.length, 'Preparing ' + it.name);
      const p = await build(it, false);
      const { blob, ext } = await exportProject(p, { job: j, onProgress: (x) => j.set((k + x) / items.length, `Video ${k + 1} of ${items.length} · ${Math.round(x * 100)}%`) });
      const out = await lib.add(new File([blob], `${baseName(it.name)} (${RECIPES[S.recipe]?.name || 'pipeline'}).${ext}`, { type: blob.type }), { source: 'transform' });
      hist.unshift({ id: out.id, name: out.name, src: it.name, at: Date.now(), recipe: RECIPES[S.recipe]?.name || 'Custom', dur: projectDur(p) });
    }
    lsSet('jc.transform.history', hist.slice(0, 100)); j.done(); chime(); S.queue = []; persist(); render(); toast('Finished — see Transform history', 'ok');
  } catch (e) { lsSet('jc.transform.history', hist.slice(0, 100)); j.done(); if (e.code !== 'cancelled') toast(e.message || 'Transform failed', 'err'); render(); }
}
function paintHist() {
  const h = lsGet('jc.transform.history', []), el = root.querySelector('#hist'); if (!el) return;
  el.innerHTML = h.length ? h.map((x, i) => `<div class="li"><span class="sp small"><b></b><span class="dim" style="display:block">${esc(x.recipe)} · ${fmtTime(x.dur)} · ${new Date(x.at).toLocaleString()}</span></span><button class="btn sm" data-s="${i}">${icon('down')} Save</button></div>`).join('') : `<div class="empty">No transforms yet<span class="small">Every video you transform lands here, ready to open.</span></div>`;
  el.querySelectorAll('.li b').forEach((b, i) => b.textContent = h[i].name);
  el.querySelectorAll('[data-s]').forEach((x) => x.onclick = async () => { const it = await lib.get(h[+x.dataset.s].id); if (!it) return toast('That file was removed from the library', 'err'); saveFile(it.blob, it.name); });
}
