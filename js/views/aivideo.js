import { esc, icon, ask, askJSON, toast, pickMedia, lib, urlOf, saveFile, job, chime, settings, seg, bindSeg, tog, fmtTime, lsGet, lsSet, go, clamp, baseName, cap } from '../core.js';
import { Engine, exportProject, sizeFor, decodeAudio, generateMusic, MOODS, activity, alignText, CAPTION_STYLES, drawCaption, drawGenScene, projectDur } from '../media.js';

const KEY = 'jc.aivideo';
const blank = () => ({ step: 0, topic: '', seconds: 45, aspect: '9:16', script: '', lang: 'English', voice: 'none', voiceId: null, music: 'upbeat', musicVol: 0.18, captions: true, capStyle: settings.captionStyle, capPos: 'bottom', pace: 'balanced', scenes: [], res: settings.resolution, title: 'AI Video' });
let S, root, eng, voiceBuf, musicBuf, musicMood;

export default {
  async mount(r) { root = r; S = Object.assign(blank(), lsGet(KEY, {})); render(); },
  unmount() { eng && eng.destroy(); eng = null; save(); },
  onKey(e) { if (e.key === ' ' && eng) { e.preventDefault(); eng.playing ? eng.pause() : eng.play(); } },
};
const save = () => lsSet(KEY, S);
const STEPS = ['Script', 'Voiceover', 'Storyboard', 'Export', 'Finish'];
const wps = () => (/hindi|marathi|tamil|telugu|bengali/i.test(S.lang) ? 2.2 : 2.6);
const words = (t) => (t.trim().match(/\S+/g) || []).length;

function render() {
  eng && eng.destroy(); eng = null;
  root.innerHTML = `
  <div class="vh"><div><div class="eyebrow">Create</div><h1>${esc(S.title)}</h1><p>Turn a topic or a script into a finished, captioned video with scenes, music and your voice.</p></div>
  <div class="row"><button class="btn ghost sm" id="reset">${icon('plus')} New video</button></div></div>
  <div class="panel" style="padding:8px;margin-bottom:16px"><div class="steps">${STEPS.map((s, i) => `${i ? '<span class="ln"></span>' : ''}<button class="step ${i === S.step ? 'on' : i < S.step ? 'done' : ''}" data-step="${i}"><i>${i < S.step ? '✓' : i + 1}</i>${s}</button>`).join('')}</div></div>
  <div id="body"></div>`;
  root.querySelector('#reset').onclick = () => { S = blank(); save(); render(); };
  root.querySelectorAll('[data-step]').forEach((b) => b.onclick = () => { const n = +b.dataset.step; if (n > 0 && !S.script.trim()) return toast('Write or draft a script first', 'err'); if (n >= 3 && !S.scenes.length) return toast('Build the storyboard first', 'err'); S.step = n; save(); render(); });
  [stepScript, stepVoice, stepBoard, stepExport, stepFinish][S.step]();
}

// ---------- 1 script ----------
function stepScript() {
  const b = root.querySelector('#body');
  b.innerHTML = `<div class="split wide">
  <div class="stack">
    <div class="panel"><div class="ph"><div><h3>Where is this going?</h3><p>The shape of the video. You can change it later.</p></div></div>
      <div class="aspect" id="asp">${[['9:16', 'Shorts & Reels', 18, 32], ['16:9', 'YouTube', 32, 18], ['1:1', 'Feed post', 24, 24], ['4:5', 'Instagram', 22, 27]].map(([a, l, w, h]) => `<button data-a="${a}" class="${S.aspect === a ? 'on' : ''}"><i style="width:${w}px;height:${h}px"></i>${l}<span class="dim">${a}</span></button>`).join('')}</div></div>
    <div class="panel"><div class="ph"><div><h3>Script</h3><p>Type, paste or draft it with Claude. Blank lines start a new scene.</p></div><label class="btn sm">${icon('up')} Import a file<input type="file" accept=".txt,.md,.srt" hidden id="imp"></label></div>
      <div class="grid" style="grid-template-columns:minmax(0,1fr) 110px auto;align-items:end">
        <label class="f">Draft from a topic<input type="text" id="topic" placeholder="e.g. The rivers of the Himalayas" value="${esc(S.topic)}"></label>
        <label class="f">Seconds<input type="number" id="secs" min="10" max="600" value="${S.seconds}"></label>
        <button class="btn" id="draft">${icon('spark')} Draft</button></div>
      <textarea id="script" style="min-height:260px;margin-top:12px" placeholder="Write or paste your script here, in any language…">${esc(S.script)}</textarea>
      <div class="row between small mute" style="margin-top:10px"><label class="row">Language <select id="lang" style="width:auto">${['English', 'Hindi', 'Hinglish', 'Spanish', 'French', 'German', 'Portuguese', 'Arabic', 'Japanese', 'Marathi', 'Tamil', 'Telugu', 'Bengali'].map((l) => `<option ${l === S.lang ? 'selected' : ''}>${l}</option>`).join('')}</select></label><span id="stats"></span></div>
      <div class="row" style="margin-top:10px"><button class="btn sm ghost" data-rw="tighten">${icon('wand')} Tighten</button><button class="btn sm ghost" data-rw="hook">${icon('wand')} Stronger hook</button><button class="btn sm ghost" data-rw="hindi">${icon('wand')} Translate to Hindi</button><button class="btn sm ghost" data-rw="hinglish">${icon('wand')} Make it Hinglish</button></div>
    </div>
  </div>
  <div class="stack sticky">
    <div class="panel"><h3>Visual change pace</h3><p class="small mute" style="margin:4px 0 10px">How often the picture changes inside long scenes.</p>${seg('pace', [['calm', 'Calm'], ['balanced', 'Balanced'], ['fast', 'Fast']], S.pace)}</div>
    <div class="panel"><div class="setrow" style="padding-top:0"><div><b>Captions</b><small>Word-timed, kept inside the safe area.</small></div>${tog('captions', S.captions)}</div>
      <div class="setrow"><div><b>Where on screen</b></div>${seg('capPos', [['top', 'Top'], ['middle', 'Middle'], ['bottom', 'Bottom']], S.capPos)}</div>
      <label class="f" style="margin-top:8px">Look<select id="cst">${CAPTION_STYLES.map((s) => `<option value="${s.id}" ${s.id === S.capStyle ? 'selected' : ''}>${s.name}</option>`).join('')}</select></label></div>
    <div class="panel"><button class="btn pri lg" style="width:100%" id="next">Next: voiceover ${icon('arrow')}</button></div>
  </div></div>`;
  const sc = b.querySelector('#script'), st = b.querySelector('#stats');
  const upd = () => { S.script = sc.value; const w = words(S.script); st.textContent = `${w} words · ${S.script.split(/\n\s*\n/).filter((x) => x.trim()).length} paragraphs · ~${Math.round(w / wps())}s of video`; save(); };
  sc.oninput = upd; upd();
  b.querySelector('#topic').oninput = (e) => { S.topic = e.target.value; save(); };
  b.querySelector('#secs').onchange = (e) => { S.seconds = clamp(+e.target.value || 45, 10, 600); save(); };
  b.querySelector('#lang').onchange = (e) => { S.lang = e.target.value; upd(); };
  b.querySelector('#cst').onchange = (e) => { S.capStyle = e.target.value; save(); };
  b.querySelector('[data-tog=captions]').onchange = (e) => { S.captions = e.target.checked; save(); };
  b.querySelectorAll('#asp button').forEach((x) => x.onclick = () => { S.aspect = x.dataset.a; save(); b.querySelectorAll('#asp button').forEach((y) => y.classList.toggle('on', y === x)); });
  bindSeg(b, (k, v) => { S[k] = v; save(); });
  b.querySelector('#imp').onchange = async (e) => { const f = e.target.files[0]; if (f) { sc.value = (await f.text()).replace(/^\d+\s*$|^\d\d:.*-->.*$/gm, '').replace(/\n{3,}/g, '\n\n').trim(); upd(); } };
  b.querySelector('#draft').onclick = async (e) => {
    if (!S.topic.trim()) return toast('Type a topic first', 'err');
    const btn = e.currentTarget; btn.disabled = true; btn.textContent = 'Drafting…';
    try {
      const n = Math.round(S.seconds * wps());
      const txt = await ask(`Write a voiceover script for a ${S.seconds}-second ${S.aspect === '9:16' ? 'vertical short-form' : 'video'} about: "${S.topic}". Language: ${S.lang}${S.lang === 'Hinglish' ? ' (Hindi written in Roman letters, mixed with English)' : ''}. About ${n} words. Open with a hook in the first sentence. Short spoken sentences. Separate scenes with a blank line (one idea per scene, 4–8 scenes). Plain text only: no headings, no scene labels, no stage directions, no emojis.`,
        { onText: ({ text }) => { sc.value = text; upd(); } });
      sc.value = txt.trim(); upd();
    } catch (er) { toast(er.message || 'Could not draft', 'err'); }
    btn.disabled = false; btn.innerHTML = `${icon('spark')} Draft`;
  };
  b.querySelectorAll('[data-rw]').forEach((x) => x.onclick = async () => {
    if (!S.script.trim()) return toast('Write a script first', 'err');
    const how = { tighten: 'Tighten it: cut filler, keep every fact, keep the same language and the blank lines between scenes.', hook: 'Rewrite only the opening into a stronger hook; keep the rest unchanged.', hindi: 'Translate to natural spoken Hindi in Devanagari. Keep blank lines between scenes.', hinglish: 'Rewrite as natural Hinglish (Hindi in Roman letters mixed with English). Keep blank lines between scenes.' }[x.dataset.rw];
    x.disabled = true;
    try { const t = await ask(`${how}\nReply with the script text only.\n\nSCRIPT:\n${S.script}`, { onText: ({ text }) => { sc.value = text; } }); sc.value = t.trim(); if (x.dataset.rw === 'hindi') S.lang = 'Hindi'; if (x.dataset.rw === 'hinglish') S.lang = 'Hinglish'; upd(); b.querySelector('#lang').value = S.lang; }
    catch (er) { toast(er.message || 'Could not rewrite', 'err'); }
    x.disabled = false;
  });
  b.querySelector('#next').onclick = () => { if (!S.script.trim()) return toast('Write or draft a script first', 'err'); S.step = 1; save(); render(); };
}

// ---------- 2 voice ----------
function stepVoice() {
  const b = root.querySelector('#body');
  b.innerHTML = `<div class="split">
  <div class="stack">
    <div class="panel"><div class="ph"><div><h3>Narration</h3><p>The exported video carries your recorded voice. Scenes are timed to the speech found in it.</p></div></div>
      <div class="grid g3">
        <button class="opt ${S.voice === 'mine' ? 'on' : ''}" data-v="mine"><b>${icon('mic')} Use my own voiceover</b><small>Pick a recording of you reading the script. Scenes and captions follow your timing.</small></button>
        <button class="opt ${S.voice === 'none' ? 'on' : ''}" data-v="none"><b>${icon('text')} Text only</b><small>No narration — on-screen text and captions carry it, over music.</small></button>
        <button class="opt ${S.voice === 'ai' ? 'on' : ''}" data-v="ai"><b>${icon('voice')} Listen with AI voice</b><small>Hear the script read aloud to check pace. The AI voice plays here and is not written into the file.</small></button>
      </div>
      <div id="vpane" style="margin-top:14px"></div>
    </div>
  </div>
  <div class="stack sticky">
    <div class="panel"><div class="ph"><div><h3>${icon('music')} Background music</h3><p>Composed on your device for this video, royalty-free.</p></div></div>
      <div class="chips" id="moods"><button class="chip ${S.music === 'off' ? 'on' : ''}" data-m="off">Off</button>${Object.entries(MOODS).map(([k, m]) => `<button class="chip ${S.music === k ? 'on' : ''}" data-m="${k}">${m.name}</button>`).join('')}</div>
      <label class="f" style="margin-top:12px">Music level <input type="range" id="mv" min="0" max="0.6" step="0.02" value="${S.musicVol}"></label>
      <button class="btn sm" id="hear" style="margin-top:6px">${icon('play')} Hear 10 seconds</button></div>
    <div class="panel"><button class="btn pri lg" style="width:100%" id="next">Next: storyboard ${icon('arrow')}</button></div>
  </div></div>`;
  const pane = b.querySelector('#vpane');
  const paintPane = async () => {
    if (S.voice === 'mine') {
      const it = S.voiceId && await lib.get(S.voiceId);
      pane.innerHTML = it ? `<div class="li">${icon('mic')}<span class="sp"><b></b><span class="small mute"> · ${fmtTime(it.duration)}</span></span><audio controls src="${urlOf(it)}" style="height:34px"></audio><button class="btn sm" id="pickv">Change</button></div>` : `<div class="drop"><h3>Choose a recording</h3><p>Any audio or video file. Record one in the Toolbox's Voiceover Studio or on your phone.</p><button class="btn pri" id="pickv">${icon('folder')} Choose a recording</button></div>`;
      if (it) pane.querySelector('b').textContent = it.name;
      pane.querySelector('#pickv').onclick = async () => { const x = await pickMedia({ accept: 'audio', title: 'Choose your voiceover' }); if (x) { S.voiceId = x.id; voiceBuf = null; save(); paintPane(); } };
    } else if (S.voice === 'ai') {
      pane.innerHTML = `<div class="row"><select id="vn" style="width:auto">${['buttery', 'airy', 'glassy', 'rounded'].map((v) => `<option ${v === settings.voiceName ? 'selected' : ''}>${v}</option>`).join('')}</select><button class="btn" id="say">${icon('play')} Read the script</button><button class="btn ghost" id="stop">Stop</button><span class="small mute" id="vs"></span></div>`;
      const t = await cap('tts');
      pane.querySelector('#say').onclick = async () => {
        if (t) { try { pane.querySelector('#vs').textContent = 'Speaking…'; await t.speak(S.script.slice(0, 2000), { voice: pane.querySelector('#vn').value }); pane.querySelector('#vs').textContent = ''; } catch (e) { pane.querySelector('#vs').textContent = e.code === 'viewer_stopped' ? '' : 'Voice unavailable (' + (e.code || 'error') + ')'; } }
        else if (window.speechSynthesis) { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(S.script); u.lang = /hindi|hinglish/i.test(S.lang) ? 'hi-IN' : ''; speechSynthesis.speak(u); }
        else toast('No voice is available in this browser', 'err');
      };
      pane.querySelector('#stop').onclick = () => { t ? t.stop() : window.speechSynthesis && speechSynthesis.cancel(); };
    } else pane.innerHTML = `<div class="note">${icon('info')}<span>Scenes are timed at about ${wps()} words a second so captions can be read comfortably.</span></div>`;
  };
  paintPane();
  b.querySelectorAll('[data-v]').forEach((x) => x.onclick = () => { S.voice = x.dataset.v; save(); b.querySelectorAll('[data-v]').forEach((y) => y.classList.toggle('on', y === x)); paintPane(); });
  b.querySelectorAll('[data-m]').forEach((x) => x.onclick = () => { S.music = x.dataset.m; save(); b.querySelectorAll('[data-m]').forEach((y) => y.classList.toggle('on', y === x)); });
  b.querySelector('#mv').oninput = (e) => { S.musicVol = +e.target.value; save(); };
  let hearSrc;
  b.querySelector('#hear').onclick = async (e) => {
    if (S.music === 'off') return; if (hearSrc) { hearSrc.stop(); hearSrc = null; e.currentTarget.innerHTML = `${icon('play')} Hear 10 seconds`; return; }
    const btn = e.currentTarget; btn.textContent = 'Composing…';
    const buf = await generateMusic(S.music, 10); const ac = new AudioContext(); const s = ac.createBufferSource(), g = ac.createGain(); g.gain.value = Math.max(0.3, S.musicVol * 3); s.buffer = buf; s.connect(g).connect(ac.destination); s.start(); hearSrc = s; btn.innerHTML = `${icon('pause')} Stop`; s.onended = () => { hearSrc = null; btn.innerHTML = `${icon('play')} Hear 10 seconds`; ac.close(); };
  };
  b.querySelector('#next').onclick = async () => { if (S.voice === 'mine' && !S.voiceId) return toast('Choose a recording, or pick Text only', 'err'); S.step = 2; if (!S.scenes.length) await planScenes(false); save(); render(); };
}

// ---------- 3 storyboard ----------
async function planScenes(useAI) {
  let paras = S.script.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  if (paras.length === 1) { const sents = paras[0].match(/[^.!?।]+[.!?।]+|\S[^.!?।]*$/g) || [paras[0]]; paras = []; for (let i = 0; i < sents.length; i += 2) paras.push(sents.slice(i, i + 2).join(' ').trim()); }
  let plan = paras.map((p) => ({ text: p, title: headline(p), sub: '' }));
  if (useAI) {
    const res = await askJSON(`You are storyboarding a ${S.aspect} video. For each narration paragraph below, return an object {"title": on-screen headline of 2–7 words in the same language as the narration, "sub": optional supporting line under 12 words or "", "emphasis": index of the single most important word in title (0-based)}. Return a JSON array with exactly ${paras.length} objects, in order.\n\n${paras.map((p, i) => `${i + 1}. ${p}`).join('\n')}`);
    if (Array.isArray(res)) plan = paras.map((p, i) => ({ text: p, title: res[i]?.title || headline(p), sub: res[i]?.sub || '', em: res[i]?.emphasis }));
  }
  const old = S.scenes;
  S.scenes = plan.map((s, i) => ({ ...s, dur: Math.max(2.5, words(s.text) / wps() + 0.4), media: old[i]?.media || null, hue: (i * 47 + 250) % 360 }));
  save();
}
function headline(p) {
  const clause = p.replace(/[“”"]/g, '').split(/[,.;:!?।—–]/)[0].trim();
  let w = clause.split(/\s+/).slice(0, 7);
  const stop = /^(on|and|is|the|a|an|of|to|in|for|with|at|by|or|but|that|this|its|from|as)$/i;
  while (w.length > 2 && stop.test(w[w.length - 1])) w.pop();
  return w.join(' ');
}

async function timeline() {
  // scene timing from voice, if any
  if (S.voice === 'mine' && S.voiceId) {
    if (!voiceBuf) { const it = await lib.get(S.voiceId); voiceBuf = await decodeAudio(it.blob); }
    const segs = activity(voiceBuf), allWords = S.scenes.map((s) => words(s.text)), tot = allWords.reduce((a, b) => a + b, 0);
    const cues = alignText(S.scenes.map((s) => s.text).join(' '), segs, voiceBuf.duration, 1);
    let wi = 0; const starts = [];
    S.scenes.forEach((s, i) => { starts.push(i === 0 ? 0 : cues[wi]?.start ?? 0); wi += allWords[i]; });
    S.scenes.forEach((s, i) => { s.dur = Math.max(1.5, (i < S.scenes.length - 1 ? starts[i + 1] : voiceBuf.duration + 0.6) - starts[i]); });
    S._cues = cues; void tot;
  } else S._cues = null;
}
async function buildProject() {
  await timeline();
  const { W, H } = sizeFor(S.aspect, S.res);
  const clips = [];
  for (const [i, s] of S.scenes.entries()) {
    const it = s.media && await lib.get(s.media);
    if (it && it.kind === 'video') { const md = it.duration || s.dur; const c = { kind: 'video', item: it, in: 0, fit: 'cover', volume: 0, transition: 'fade', grade: {} }; if (md >= s.dur) { c.out = s.dur; c.speed = 1; } else { c.out = md; c.speed = Math.max(0.25, md / s.dur); } clips.push(c); }
    else if (it && it.kind === 'image') clips.push({ kind: 'image', item: it, dur: s.dur, fit: 'cover', transition: 'fade' });
    else clips.push({ kind: 'gen', gen: { title: s.title, sub: s.sub, hue: s.hue, em: s.em, dur: s.dur }, dur: s.dur });
    void i;
  }
  let cues;
  if (S._cues) { cues = []; const all = S._cues; for (let i = 0; i < all.length; i += 4) { const ch = all.slice(i, i + 4); cues.push({ start: ch[0].start, end: ch[ch.length - 1].end, text: ch.map((c) => c.text).join(' ') }); } }
  else { cues = []; let t = 0; for (const s of S.scenes) { cues.push(...alignText(s.text, [{ start: t + 0.2, end: t + s.dur - 0.2 }], s.dur, 5)); t += s.dur; } }
  const total = S.scenes.reduce((a, s) => a + s.dur, 0);
  const audio = [];
  if (voiceBuf && S.voice === 'mine') audio.push({ buffer: voiceBuf, start: 0, volume: 1, fadeOut: false });
  if (S.music !== 'off') { if (!musicBuf || musicMood !== S.music || musicBuf.duration < Math.min(total, 180)) { musicBuf = await generateMusic(S.music, Math.min(total + 1, 180)); musicMood = S.music; } audio.push({ buffer: musicBuf, start: 0, volume: S.musicVol, loop: total > musicBuf.duration }); }
  return { W, H, fps: settings.fps, clips, captions: S.captions ? { cues, style: S.capStyle, pos: S.capPos } : null, audio, master: { volume: 1 } };
}

function stepBoard() {
  const b = root.querySelector('#body');
  b.innerHTML = `<div class="split wide">
    <div class="stack">
      <div class="panel"><div class="ph"><div><h3>Storyboard</h3><p>${S.scenes.length} scenes. Give each one your own clip or photo, or keep the generated motion card.</p></div><button class="btn sm" id="ai">${icon('spark')} Plan with Claude</button></div>
      <div class="list" id="sc"></div>
      <div class="row" style="margin-top:12px"><button class="btn sm" id="addAll">${icon('folder')} Fill scenes from my library</button><button class="btn sm ghost" id="replan">Re-split the script</button></div></div>
    </div>
    <div class="stack sticky">
      <div class="panel"><div class="screen" id="scr"><canvas></canvas></div>
        <div class="transport"><button class="btn icon" id="pp" aria-label="Play">${icon('play')}</button><input type="range" class="scrub" id="scrub" min="0" max="1000" value="0"><span class="tc" id="tc">0:00</span></div>
        <p class="small dim" style="margin-top:8px" id="pinfo">Building preview…</p></div>
      <div class="panel"><button class="btn pri lg" style="width:100%" id="next">Next: export ${icon('arrow')}</button></div>
    </div></div>`;
  const list = b.querySelector('#sc');
  const paint = async () => {
    const rows = await Promise.all(S.scenes.map(async (s, i) => ({ s, i, it: s.media && await lib.get(s.media) })));
    list.innerHTML = rows.map(({ s, i, it }) => `<div class="li" style="align-items:flex-start" data-i="${i}">
      <canvas width="160" height="${Math.round(160 * sizeFor(S.aspect, 360).H / sizeFor(S.aspect, 360).W)}" style="width:72px;border-radius:8px;flex:none;background:#111${it?.thumb ? `;background:url('${it.thumb}') center/cover` : ''}" data-th="${i}"></canvas>
      <div class="sp stack" style="gap:6px"><div class="row"><span class="badge">Scene ${i + 1}</span><span class="small mute">${s.dur.toFixed(1)}s</span><span class="sp"></span><button class="btn sm ghost" data-pick="${i}">${icon('image')} ${it ? 'Change' : 'Use my media'}</button>${it ? `<button class="btn sm ghost" data-clear="${i}">Motion card</button>` : ''}</div>
      <input type="text" data-title="${i}" value="${esc(s.title)}" aria-label="On-screen headline">
      <textarea data-text="${i}" style="min-height:54px" aria-label="Narration">${esc(s.text)}</textarea></div></div>`).join('');
    rows.forEach(({ s, i, it }) => { if (!it) { const c = list.querySelector(`[data-th="${i}"]`); drawGenScene(c.getContext('2d'), { ...s, dur: 1 }, 1.4, c.width, c.height, i); } });
    list.querySelectorAll('[data-title]').forEach((x) => x.oninput = () => { S.scenes[+x.dataset.title].title = x.value; save(); refreshSoon(); });
    list.querySelectorAll('[data-text]').forEach((x) => x.oninput = () => { const s = S.scenes[+x.dataset.text]; s.text = x.value; if (S.voice !== 'mine') s.dur = Math.max(2.5, words(s.text) / wps() + 0.4); save(); refreshSoon(); });
    list.querySelectorAll('[data-pick]').forEach((x) => x.onclick = async () => { const it = await pickMedia({ accept: 'media', title: 'Footage for scene ' + (+x.dataset.pick + 1) }); if (it) { S.scenes[+x.dataset.pick].media = it.id; save(); paint(); refresh(); } });
    list.querySelectorAll('[data-clear]').forEach((x) => x.onclick = () => { S.scenes[+x.dataset.clear].media = null; save(); paint(); refresh(); });
  };
  let tmr; const refreshSoon = () => { clearTimeout(tmr); tmr = setTimeout(refresh, 700); };
  const refresh = async () => {
    try {
      eng && eng.destroy();
      const p = await buildProject(); const cv = b.querySelector('#scr canvas'); eng = new Engine(p, cv); await eng.prepare();
      const D = eng.duration(); b.querySelector('#pinfo').textContent = `${p.W}×${p.H} · ${fmtTime(D)} · ${S.scenes.length} scenes${S.music !== 'off' ? ' · ' + MOODS[S.music].name + ' music' : ''}`;
      eng.onTime = (t) => { b.querySelector('#scrub').value = t / D * 1000; b.querySelector('#tc').textContent = fmtTime(t) + ' / ' + fmtTime(D); };
      eng.onEnd = () => b.querySelector('#pp').innerHTML = icon('play'); eng.onTime(0);
    } catch (e) { b.querySelector('#pinfo').textContent = e.message || String(e); }
  };
  b.querySelector('#pp').onclick = () => { if (!eng) return; if (eng.playing) { eng.pause(); b.querySelector('#pp').innerHTML = icon('play'); } else { eng.play(); b.querySelector('#pp').innerHTML = icon('pause'); } };
  b.querySelector('#scrub').oninput = (e) => eng && eng.seek(e.target.value / 1000 * eng.duration());
  b.querySelector('#ai').onclick = async (e) => { const x = e.currentTarget; x.disabled = true; x.textContent = 'Planning…'; try { await planScenes(true); await paint(); refresh(); } catch (er) { toast(er.message || 'Could not plan', 'err'); } x.disabled = false; x.innerHTML = `${icon('spark')} Plan with Claude`; };
  b.querySelector('#replan').onclick = async () => { await planScenes(false); paint(); refresh(); };
  b.querySelector('#addAll').onclick = async () => { const its = await pickMedia({ accept: 'media', multiple: true, title: 'Pick footage for your scenes', sub: 'They are used in order, one per scene' }); its.forEach((it, i) => { if (S.scenes[i]) S.scenes[i].media = it.id; }); save(); paint(); refresh(); };
  b.querySelector('#next').onclick = () => { S.step = 3; save(); render(); };
  paint(); refresh();
}

// ---------- 4 export ----------
function stepExport() {
  const b = root.querySelector('#body');
  const total = S.scenes.reduce((a, s) => a + s.dur, 0);
  b.innerHTML = `<div class="split"><div class="panel"><h3>Export</h3><p class="small mute" style="margin:4px 0 14px">The video is rendered in real time on this device: a ${fmtTime(total)} video takes about ${fmtTime(total)} to export.</p>
    <label class="f">Title<input type="text" id="ttl" value="${esc(S.title)}"></label>
    <div class="setrow"><div><b>Resolution</b></div>${seg('res', [['720', '720p'], ['1080', '1080p'], ['1440', '1440p'], ['2160', '4K']], S.res)}</div>
    <div class="setrow"><div><b>Format</b><small>MP4 where this browser can write it, otherwise WebM.</small></div>${seg('fmt', [['auto', 'Best'], ['mp4', 'MP4'], ['webm', 'WebM']], settings.exportFormat)}</div>
    <div class="row end" style="margin-top:14px"><button class="btn pri lg" id="go">${icon('down')} Export video</button></div></div>
    <div class="panel"><h3>What happens</h3><div class="stagelist" style="margin-top:12px">${['Time the scenes', 'Compose music', 'Render frames', 'Mix audio', 'Write the file'].map((s, i) => `<div><i>${i + 1}</i>${s}</div>`).join('')}</div></div></div>`;
  let fmt = settings.exportFormat;
  bindSeg(b, (k, v) => { if (k === 'res') S.res = v; else fmt = v; save(); });
  b.querySelector('#ttl').oninput = (e) => { S.title = e.target.value || 'AI Video'; save(); };
  b.querySelector('#go').onclick = async () => {
    const j = job('Exporting your video', ['Prepare', 'Render', 'Save']);
    try {
      j.stage(0); j.set(null, 'Timing scenes and composing music…');
      const p = await buildProject(); j.stage(1);
      const { blob, ext } = await exportProject(p, { job: j, format: fmt, onProgress: (x) => j.set(x, 'Rendering ' + Math.round(x * 100) + '%') });
      j.stage(2); j.set(1, 'Saving to your library');
      const it = await lib.add(new File([blob], baseName(S.title) + '.' + ext, { type: blob.type }), { source: 'ai-video' });
      S.lastExport = it.id; S.step = 4; save(); j.done(); chime(); render();
    } catch (e) { j.done(); if (e.code !== 'cancelled') toast(e.message || 'Export failed', 'err'); }
  };
}
async function stepFinish() {
  const b = root.querySelector('#body'); const it = S.lastExport && await lib.get(S.lastExport);
  if (!it) { b.innerHTML = `<div class="panel empty">Nothing exported yet.<button class="btn" onclick="">Back</button></div>`; return; }
  b.innerHTML = `<div class="split"><div class="panel"><div class="screen"><video controls playsinline src="${urlOf(it)}"></video></div></div>
  <div class="stack"><div class="panel"><span class="badge ok">${icon('check')} Ready</span><h2 style="margin-top:10px"></h2><p class="small mute" style="margin-top:6px">${it.w}×${it.h} · ${fmtTime(it.duration)} · saved in your library</p>
  <div class="stack" style="margin-top:16px"><button class="btn pri" id="dl">${icon('down')} Save to device</button><button class="btn" id="ed">${icon('editor')} Open in the Editor</button><button class="btn" id="cc">${icon('cc')} Re-caption it</button><button class="btn ghost" id="again">Back to storyboard</button></div></div></div></div>`;
  b.querySelector('h2').textContent = it.name;
  b.querySelector('#dl').onclick = () => saveFile(it.blob, it.name);
  b.querySelector('#ed').onclick = () => go('editor', { add: it.id });
  b.querySelector('#cc').onclick = () => go('captions', { id: it.id });
  b.querySelector('#again').onclick = () => { S.step = 2; save(); render(); };
}
