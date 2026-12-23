import { esc, icon, toast, pickMedia, lib, urlOf, saveFile, job, chime, settings, seg, bindSeg, fmtTime, go, clamp, baseName, cap, ask, askJSON, dropZone, thumbHTML, fileBar, setName } from '../core.js';
import { decodeAudio, envelope, activity, percentile, sampleFrames, grabFrames, drawWave, exportProject, sizeFor, GRADES } from '../media.js';

const PRESETS = {
  viral: { name: 'Viral Podcast', desc: 'Punchy look · blurred fill · title bar', c: '#3b82f6', grade: 'punchy', fit: 'blur', title: true },
  cinema: { name: 'Cinema Reel', desc: 'Teal & orange · full-bleed crop', c: '#f97316', grade: 'teal', fit: 'cover', title: false },
  gaming: { name: 'Gaming Clutch', desc: 'Vivid · tight crop · big title', c: '#06b6d4', grade: 'punchy', fit: 'cover', title: true },
  master: { name: 'Masterclass', desc: 'Warm · clean frame · lower title', c: '#f59e0b', grade: 'warm', fit: 'blur', title: true },
};
let root, S;
const fresh = () => ({ item: null, preset: 'viral', count: 'auto', len: 'auto', aspect: '9:16', res: '1080', about: '', picks: [], analysis: null, sel: -1, focus: 0.5 });

export default {
  async mount(r, arg) { root = r; S = S || fresh(); if (arg?.id) { S = fresh(); S.item = await lib.get(arg.id); } render(); },
  unmount() { const v = root?.querySelector('video'); v && v.pause(); },
  onKey(e) {
    const v = root.querySelector('#vid'); if (!v) return;
    if (e.key === ' ') { e.preventDefault(); v.paused ? v.play() : v.pause(); }
    if (e.key.toLowerCase() === 'i') { S._in = v.currentTime; toast('Start set at ' + fmtTime(v.currentTime)); }
    if (e.key.toLowerCase() === 'o') { const a = S._in ?? Math.max(0, v.currentTime - 20); if (v.currentTime - a < 1) return toast('End must come after start', 'err'); addPick(a, v.currentTime, 'Your pick'); S._in = null; }
  },
};

function render() {
  root.innerHTML = `<div class="vh"><div><div class="eyebrow">AI Clips</div><h1>Turn one long video into <span class="grad">shorts worth posting</span></h1><p>Drop a talk, podcast, film or stream. The strongest moments come back framed and titled — found on this device from the sound and the picture.</p></div></div><div id="body"></div>`;
  S.item ? loaded() : start();
}
async function start() {
  const b = root.querySelector('#body');
  const vids = (await lib.all()).filter((i) => i.kind === 'video');
  b.innerHTML = `<div class="panel"><div class="drop" id="dz"><div class="row" style="gap:14px;justify-content:center"><div style="width:96px;height:56px;border-radius:10px;background:#1c1a2b;display:grid;place-items:center;box-shadow:0 0 0 1px var(--line2)">${icon('play')}</div>${icon('spark')}<div class="row" style="gap:5px">${[34, 44, 34].map((h) => `<span style="width:22px;height:${h}px;border-radius:6px;background:linear-gradient(var(--pink),#9d174d)"></span>`).join('')}</div></div>
  <h3>Drop a long video here</h3><p>MP4, MOV, MKV or WebM. Best under 60 minutes in a browser tab.</p><button class="btn pri" id="choose">${icon('folder')} Choose a video</button></div></div>
  <div class="grid g3" style="margin-top:16px">${[['voice', 'Listens to every moment', 'Loudness, speech and pauses are measured across the whole recording.'], ['spark', 'Picks the strongest moments', 'Whole thoughts that start on a breath and end on a pause, scored for energy and pace.'], ['clips', 'Frames and titles each one', 'Vertical, square or wide — with a hook title Claude writes from the frames.']].map(([i, t, d]) => `<div class="panel flat"><div class="mini" style="padding:0;background:none;box-shadow:none;cursor:default"><span class="ti">${icon(i)}</span><span><b>${t}</b><small>${d}</small></span></div></div>`).join('')}</div>
  ${vids.length ? `<div class="sec"><h2>Your videos</h2></div><div class="thumbs">${vids.slice(0, 12).map(thumbHTML).join('')}</div>` : ''}`;
  const take = async (it) => { if (it) { S = fresh(); S.item = it; render(); } };
  b.querySelector('#choose').onclick = async () => take(await pickMedia({ accept: 'video', title: 'Choose a long video to find clips in' }));
  dropZone(b.querySelector('#dz'), async (fs) => take(await lib.add(fs[0])));
  b.querySelectorAll('.thumb').forEach((t) => t.onclick = async () => take(await lib.get(t.dataset.id)));
}

function loaded() {
  const b = root.querySelector('#body'), it = S.item;
  b.innerHTML = `<div class="panel">${fileBar(it, `<div class="row" style="margin-top:8px"><button class="btn sm" id="another">Choose another</button><button class="btn sm ghost" id="cut">${icon('scissors')} Cut it yourself</button></div>`)}</div>
  <div class="panel" style="margin-top:16px">
    <div class="eyebrow" style="color:var(--mute)">Quick presets</div>
    <div class="grid g4">${Object.entries(PRESETS).map(([k, p]) => `<button class="opt ${S.preset === k ? 'on' : ''}" data-p="${k}" style="--tint:${p.c}"><b><span class="row" style="gap:7px"><span class="dot" style="color:${p.c}"></span>${p.name}</span></b><small>${p.desc}</small></button>`).join('')}</div>
    <input type="text" id="about" placeholder="Only find clips about… for example “money mistakes” (Claude checks the frames)" value="${esc(S.about)}" style="margin-top:14px">
    <div class="grid g4" style="margin-top:14px">
      <label class="f">Clips${sel('count', [['auto', 'Auto, about 3–5'], ['3', '3'], ['5', '5'], ['8', '8'], ['10', '10']], S.count)}</label>
      <label class="f">Length${sel('len', [['auto', 'Auto 20–45s'], ['short', 'Short 10–25s'], ['mid', 'Medium 30–60s'], ['long', 'Long 60–90s']], S.len)}</label>
      <label class="f">Shape${sel('aspect', [['9:16', 'Vertical 9:16'], ['1:1', 'Square 1:1'], ['4:5', 'Portrait 4:5'], ['16:9', 'Wide 16:9']], S.aspect)}</label>
      <label class="f">Export size${sel('res', [['720', '720p'], ['1080', '1080p'], ['1440', '1440p']], S.res)}</label>
    </div>
    <div class="row between" style="margin-top:16px"><span class="small dim">Finding clips takes about ${Math.max(5, Math.round((it.duration || 60) / 25))} seconds for this video.</span><button class="btn pri lg" id="find">${icon('spark')} Find clips</button></div>
  </div>
  <div id="res"></div>`;
  setName(b, '.fn', it.name);
  b.querySelector('#another').onclick = () => { S = fresh(); render(); };
  b.querySelector('#cut').onclick = () => { if (!S.analysis) S.analysis = { env: null }; results(true); };
  b.querySelectorAll('[data-p]').forEach((x) => x.onclick = () => { S.preset = x.dataset.p; b.querySelectorAll('[data-p]').forEach((y) => y.classList.toggle('on', y === x)); });
  b.querySelectorAll('select[data-k]').forEach((x) => x.onchange = () => { S[x.dataset.k] = x.value; });
  b.querySelector('#about').oninput = (e) => { S.about = e.target.value; };
  b.querySelector('#find').onclick = analyse;
  if (S.picks.length || S.analysis) results();
}
const sel = (k, opts, v) => `<select data-k="${k}">${opts.map(([a, l]) => `<option value="${a}" ${a === v ? 'selected' : ''}>${l}</option>`).join('')}</select>`;

async function analyse() {
  const it = S.item, D = it.duration || 0;
  const j = job('Finding the strongest moments', ['Reading the soundtrack', 'Listening for speech', 'Reading the picture', 'Scoring moments', 'Titling clips']);
  try {
    j.stage(0); j.set(null, 'Decoding audio…');
    let buf = null; try { buf = await decodeAudio(it.blob); } catch { toast('No readable audio — using the picture only'); }
    if (j.cancelled) return;
    j.stage(1); j.set(0.25, 'Measuring speech and pauses');
    const win = 0.1, env = buf ? envelope(buf, win) : null, segs = buf ? activity(buf, { minGap: 0.5 }) : [];
    const p95 = env ? percentile(env, 0.95) || 1 : 1;
    j.stage(2);
    const step = Math.max(0.5, D / 300), times = []; for (let t = 0.2; t < D; t += step) times.push(t);
    const frames = await sampleFrames(urlOf(it), times, 48, (p) => j.set(0.25 + p * 0.45, 'Reading the picture ' + Math.round(p * 100) + '%'));
    if (j.cancelled) return;
    const diffs = [0]; for (let i = 1; i < frames.length; i++) { const a = frames[i - 1], c = frames[i]; let s = 0; for (let k = 0; k < a.length; k += 4) s += Math.abs(a[k] - c[k]) + Math.abs(a[k + 1] - c[k + 1]) + Math.abs(a[k + 2] - c[k + 2]); diffs.push(s / (a.length / 4) / 3 / 255); }
    const mean = diffs.reduce((a, x) => a + x, 0) / diffs.length, sd = Math.sqrt(diffs.reduce((a, x) => a + (x - mean) ** 2, 0) / diffs.length);
    const cuts = times.filter((_, i) => diffs[i] > mean + 2 * sd && diffs[i] > 0.08);
    j.stage(3); j.set(0.75, 'Scoring moments');
    const [mn, mx, tgt] = { auto: [20, 45, 32], short: [10, 25, 18], mid: [30, 60, 45], long: [60, 90, 75] }[S.len];
    const minL = Math.min(mn, D * 0.9), maxL = Math.min(mx, D), target = Math.min(tgt, D * 0.8);
    const envAt = (a, b) => { if (!env) return [0.5, 0.2]; const i0 = Math.floor(a / win), i1 = Math.max(i0 + 1, Math.floor(b / win)); let s = 0, s2 = 0, n = 0; for (let i = i0; i < i1 && i < env.length; i++) { const v = Math.min(1.5, env[i] / p95); s += v; s2 += v * v; n++; } const m = s / (n || 1); return [m, Math.sqrt(Math.max(0, s2 / (n || 1) - m * m))]; };
    const speech = (a, b) => { if (!segs.length) return 0.5; let s = 0; for (const g of segs) s += Math.max(0, Math.min(b, g.end) - Math.max(a, g.start)); return s / (b - a); };
    const starts = new Set([0, ...segs.map((g) => Math.max(0, g.start - 0.15)), ...cuts.map((c) => c)]);
    if (starts.size < 20) for (let t = 0; t < D - minL; t += Math.max(2, D / 60)) starts.add(t);
    const ends = segs.length ? segs.map((g) => g.end + 0.25) : [...cuts, D];
    const cands = [];
    for (const s of starts) {
      if (s > D - minL) continue;
      let best = null; for (const e of ends) { const L = e - s; if (L >= minL && L <= maxL && (!best || Math.abs(L - target) < Math.abs(best - s - target))) best = e; }
      const e = Math.min(D, best ?? s + target); const L = e - s; if (L < Math.min(minL, D * 0.5)) continue;
      const [en, dyn] = envAt(s, e), [hook] = envAt(s, Math.min(e, s + 3)), sp = speech(s, e), cd = cuts.filter((c) => c > s && c < e).length / L;
      const score = 0.34 * Math.min(1, en) + 0.2 * Math.min(1, dyn * 2) + 0.2 * sp + 0.12 * Math.min(1, cd * 6) + 0.14 * Math.min(1, hook);
      cands.push({ start: +s.toFixed(2), end: +e.toFixed(2), score });
    }
    cands.sort((a, b) => b.score - a.score);
    const N = S.count === 'auto' ? clamp(Math.round(D / 120), 3, 5) : +S.count, picks = [];
    for (const c of cands) { if (picks.length >= N * 3) break; if (picks.every((p) => c.end <= p.start + 1 || c.start >= p.end - 1)) picks.push(c); }
    const top = picks[0]?.score || 1;
    let list = picks.map((p) => ({ ...p, pct: Math.round(60 + 39 * p.score / top), title: '', on: true }));
    j.stage(4); j.set(0.85, 'Titling clips');
    list = await aiTitles(list.slice(0, Math.max(N * 2, N)), N).catch(() => list.slice(0, N));
    S.picks = list.slice(0, N).sort((a, b) => a.start - b.start); S.analysis = { env, cuts, segs, D };
    S.picks.forEach((p, i) => { if (!p.title) p.title = 'Clip ' + (i + 1); });
    j.done(); chime(); results();
  } catch (e) { j.done(); toast(e.message || 'Could not analyse this video', 'err'); console.error(e); }
}
async function aiTitles(list, N) {
  const s = await cap('sample'); if (!s || !settings.aiEnabled) return list.slice(0, N);
  const lim = await s.limits?.().catch(() => null);
  if (!lim?.images) return list.slice(0, N);
  const frames = await grabFrames(urlOf(S.item), list.map((p) => p.start + Math.min(3, (p.end - p.start) / 3)), 384);
  const res = await askJSON(`These are ${list.length} frames, one from each candidate short clip of a longer video (in order). ${S.about ? `The creator only wants clips about: "${S.about}". Score how well each frame fits that topic 0-10.` : 'Score how visually engaging each would be as a short 0-10.'} Also write a punchy hook title (max 7 words, no emojis, no hashtags) for each. Return a JSON array of {"i": index, "score": number, "title": string}.`, { images: frames });
  if (!Array.isArray(res)) return list.slice(0, N);
  res.forEach((r) => { const p = list[r.i]; if (p) { p.title = String(r.title || '').slice(0, 80); p.ai = +r.score || 0; } });
  if (S.about) list.sort((a, b) => (b.ai - a.ai) || (b.score - a.score));
  return list.slice(0, N);
}
function addPick(a, b, title) { S.picks.push({ start: +a.toFixed(2), end: +b.toFixed(2), pct: null, title, on: true, manual: true }); S.picks.sort((x, y) => x.start - y.start); results(true); }

async function results(manual) {
  const r = root.querySelector('#res'); const it = S.item, D = it.duration;
  r.innerHTML = `<div class="split wide" style="margin-top:16px">
    <div class="stack">
      <div class="panel"><div class="screen"><video id="vid" playsinline src="${urlOf(it)}"></video></div>
        <div class="transport"><button class="btn icon" id="pp">${icon('play')}</button><span class="tc" id="tc">0:00 / ${fmtTime(D)}</span><span class="sp"></span><button class="btn sm" id="mi">Set start <span class="kbd">I</span></button><button class="btn sm" id="mo">Set end + add <span class="kbd">O</span></button></div>
        <div class="wave" id="wave" style="margin-top:12px"><canvas></canvas><div class="ph" id="ph"></div></div>
        <p class="small dim" style="margin-top:8px">Click the waveform to jump. Press <span class="kbd">I</span> where a moment starts and <span class="kbd">O</span> where it ends to add your own clip.</p></div>
    </div>
    <div class="stack">
      <div class="panel"><div class="ph"><div><h3>${S.picks.length} clip${S.picks.length === 1 ? '' : 's'}</h3><p>${manual && !S.picks.length ? 'Mark moments with I and O.' : 'Tick the ones to export. Edit titles freely.'}</p></div><div class="row"><button class="btn sm" id="toEd">${icon('editor')} To Editor</button></div></div>
        <div class="list" id="pl"></div>
        <div class="row end" style="margin-top:14px"><button class="btn pri" id="exp" ${S.picks.length ? '' : 'disabled'}>${icon('down')} Export ticked clips</button></div></div>
      <div class="panel"><h3>Framing</h3><p class="small mute" style="margin:4px 0 10px">Where the crop sits when the picture is cut to ${S.aspect}.</p><input type="range" id="focus" min="0" max="1" step="0.01" value="${S.focus}"><div class="row between small dim"><span>Left</span><span>Centre</span><span>Right</span></div></div>
    </div></div>`;
  const v = r.querySelector('#vid'), ph = r.querySelector('#ph'), wv = r.querySelector('#wave');
  if (S.analysis?.env) { const fake = { duration: D }; drawWave(wv.querySelector('canvas'), fake, { env: S.analysis.env, color: '#ec489988' }); }
  else { try { const buf = await decodeAudio(it.blob); S.analysis = { ...(S.analysis || {}), env: envelope(buf, 0.1) }; drawWave(wv.querySelector('canvas'), buf, { env: S.analysis.env, color: '#ec489988' }); } catch {} }
  S.picks.forEach((p, i) => { const d = document.createElement('div'); d.className = 'pick'; d.dataset.pk = i; d.style.left = (p.start / D * 100) + '%'; d.style.width = ((p.end - p.start) / D * 100) + '%'; wv.appendChild(d); });
  wv.onclick = (e) => { const rc = wv.getBoundingClientRect(); v.currentTime = (e.clientX - rc.left) / rc.width * D; };
  let stopAt = null;
  v.ontimeupdate = () => { ph.style.left = (v.currentTime / D * 100) + '%'; r.querySelector('#tc').textContent = fmtTime(v.currentTime) + ' / ' + fmtTime(D); if (stopAt && v.currentTime >= stopAt) { v.pause(); stopAt = null; } };
  v.onplay = () => r.querySelector('#pp').innerHTML = icon('pause'); v.onpause = () => r.querySelector('#pp').innerHTML = icon('play');
  r.querySelector('#pp').onclick = () => v.paused ? v.play() : v.pause();
  r.querySelector('#mi').onclick = () => { S._in = v.currentTime; toast('Start set at ' + fmtTime(v.currentTime)); };
  r.querySelector('#mo').onclick = () => { const a = S._in ?? Math.max(0, v.currentTime - 20); if (v.currentTime - a < 1) return toast('Play to where the moment ends first', 'err'); addPick(a, v.currentTime, 'Your pick'); S._in = null; };
  r.querySelector('#focus').oninput = (e) => { S.focus = +e.target.value; };
  const pl = r.querySelector('#pl');
  pl.innerHTML = S.picks.map((p, i) => `<div class="li" style="align-items:flex-start;flex-wrap:wrap"><label class="tog" style="margin-top:4px"><input type="checkbox" data-on="${i}" ${p.on ? 'checked' : ''}><span></span></label>
    <div class="sp stack" style="gap:6px"><input type="text" data-t="${i}" value="${esc(p.title)}" aria-label="Clip title"><div class="row small"><span class="tm">${fmtTime(p.start)} – ${fmtTime(p.end)}</span><span class="dim">${Math.round(p.end - p.start)}s</span>${p.pct ? `<span class="badge ${p.pct > 85 ? 'ok' : 'ac'}">${p.pct} score</span>` : '<span class="badge">manual</span>'}</div></div>
    <div class="row" style="gap:4px"><button class="btn sm icon" data-play="${i}" aria-label="Play clip">${icon('play')}</button><button class="btn sm icon ghost" data-del="${i}" aria-label="Remove">${icon('trash')}</button></div></div>`).join('') || `<div class="empty">${icon('scissors')}No clips yet</div>`;
  pl.querySelectorAll('[data-on]').forEach((x) => x.onchange = () => { S.picks[+x.dataset.on].on = x.checked; });
  pl.querySelectorAll('[data-t]').forEach((x) => x.oninput = () => { S.picks[+x.dataset.t].title = x.value; });
  pl.querySelectorAll('[data-play]').forEach((x) => x.onclick = () => { const p = S.picks[+x.dataset.play]; v.currentTime = p.start; stopAt = p.end; v.play(); wv.querySelectorAll('.pick').forEach((d) => d.classList.toggle('on', d.dataset.pk === x.dataset.play)); });
  pl.querySelectorAll('[data-del]').forEach((x) => x.onclick = () => { S.picks.splice(+x.dataset.del, 1); results(manual); });
  r.querySelector('#exp').onclick = exportPicks;
  r.querySelector('#toEd').onclick = () => { const on = S.picks.filter((p) => p.on); if (!on.length) return toast('Tick at least one clip', 'err'); go('editor', { clips: on.map((p) => ({ id: S.item.id, in: p.start, out: p.end })), aspect: S.aspect }); };
}

function clipProject(p) {
  const pr = PRESETS[S.preset], { W, H } = sizeFor(S.aspect, S.res);
  const overlays = pr.title && p.title ? [{ text: wrapTitle(p.title), start: 0, end: Math.min(4, p.end - p.start), pos: S.preset === 'master' ? 'bottom' : 'top', size: 0.065, bg: S.preset === 'viral' ? 'rgba(0,0,0,.72)' : null, color: S.preset === 'gaming' ? '#fde047' : '#fff' }] : [];
  return { W, H, fps: settings.fps, clips: [{ kind: 'video', item: S.item, in: p.start, out: p.end, speed: 1, fit: pr.fit, focusX: S.focus, grade: { ...GRADES[pr.grade] }, transition: 'fade', fadeOut: 0.3 }], overlays, audio: [], master: { volume: 1 } };
}
function wrapTitle(t) { const w = t.split(/\s+/); if (w.length <= 4) return t; const h = Math.ceil(w.length / 2); return w.slice(0, h).join(' ') + '\n' + w.slice(h).join(' '); }
async function exportPicks() {
  const on = S.picks.filter((p) => p.on); if (!on.length) return toast('Tick at least one clip', 'err');
  const j = job(`Exporting ${on.length} clip${on.length > 1 ? 's' : ''}`, on.map((p, i) => `Clip ${i + 1}`));
  const made = [];
  try {
    for (const [i, p] of on.entries()) {
      if (j.cancelled) break; j.stage(i);
      const { blob, ext } = await exportProject(clipProject(p), { job: j, onProgress: (x) => j.set((i + x) / on.length, `Clip ${i + 1} of ${on.length} · ${Math.round(x * 100)}%`) });
      made.push(await lib.add(new File([blob], `${baseName(S.item.name)} - ${p.title || 'clip ' + (i + 1)}.${ext}`.replace(/[\\/:*?"<>|]/g, ''), { type: blob.type }), { source: 'ai-clips' }));
    }
    j.done(); chime(); doneDialog(made);
  } catch (e) { j.done(); if (e.code !== 'cancelled') toast(e.message || 'Export failed', 'err'); if (made.length) doneDialog(made); }
}
async function doneDialog(made) {
  const { dialog } = await import('../core.js');
  const d = dialog({ title: `${made.length} clip${made.length > 1 ? 's' : ''} ready`, sub: 'Saved in your library', size: 'md', body: `<div class="list">${made.map((m, i) => `<div class="li"><span class="sp"><b></b><span class="small mute"> · ${fmtTime(m.duration)}</span></span><button class="btn sm" data-dl="${i}">${icon('down')} Save</button></div>`).join('')}</div>` });
  d.body.querySelectorAll('b').forEach((b, i) => b.textContent = made[i].name);
  d.body.querySelectorAll('[data-dl]').forEach((x) => x.onclick = () => saveFile(made[+x.dataset.dl].blob, made[+x.dataset.dl].name));
}
