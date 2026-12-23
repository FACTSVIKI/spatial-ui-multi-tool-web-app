import { esc, icon, toast, pickMedia, lib, urlOf, saveFile, job, chime, settings, saveSettings, fmtTime, cap, ask, askJSON, dropZone, fileBar, setName, baseName, copyText, seg, bindSeg, clamp, dialog } from '../core.js';
import { Engine, decodeAudio, activity, alignText, parseSubs, toSRT, toVTT, CAPTION_STYLES, drawCaption, exportProject, sizeFor, grabFrames } from '../media.js';

let root, S, eng, frameImg = null, frameFor = null;
const fresh = () => ({ item: null, cues: [], style: settings.captionStyle, pos: settings.captionPos, font: settings.captionFont, scale: 1, script: 'dev', names: '' });
const FONTS = ['Plus Jakarta Sans', 'Inter', 'Noto Sans Devanagari', 'Georgia', 'Impact'];

export default {
  async mount(r, arg) { root = r; S = S || fresh(); if (arg?.id) { S = fresh(); S.item = await lib.get(arg.id); } render(); },
  unmount() { eng && eng.destroy(); eng = null; },
  onKey(e) { if (e.key === ' ' && eng) { e.preventDefault(); eng.playing ? eng.pause() : eng.play(); } },
};
function render() {
  eng && eng.destroy(); eng = null;
  root.innerHTML = `<div class="vh"><div><div class="eyebrow">Auto Captions</div><h1>Captions that move with the voice</h1><p>Styled, word-timed captions in Hindi, Hinglish, English and more — timed on this device, written into the video or saved as subtitles.</p></div><div class="row"><span class="badge ac">Captions & Language</span><span class="badge ok"><span class="dot"></span> Runs here</span></div></div><div id="body"></div>`;
  S.item ? loaded() : start();
}
function start() {
  const b = root.querySelector('#body');
  b.innerHTML = `<div class="grid g2"><div class="panel"><div class="drop" id="dz" style="border:0">${icon('up')}<h3>Choose a file</h3><p>Any video or audio file — MP4, MOV, MKV, WebM, MP3, WAV, M4A</p><button class="btn pri" id="pick" style="--ac:#ea580c;--ac2:#f97316">${icon('folder')} Pick from your library, your exports, or a link</button><p class="small dim">…or drop a file straight onto this panel.</p></div></div>
  <div class="panel" style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:16px;align-items:center;overflow:hidden"><canvas id="demo" width="420" height="300" style="width:100%;border-radius:12px"></canvas><div><h3>Captions that move with the voice</h3><p class="small mute" style="margin-top:8px">Pick a video or an audio file. Speech is found and timed word by word, you fix any word, choose one of ${CAPTION_STYLES.length} looks and export subtitles or a captioned video.</p></div></div></div>`;
  const take = (x) => { if (x) { S = fresh(); S.item = x; render(); } };
  b.querySelector('#pick').onclick = async () => take(await pickMedia({ accept: 'audio', title: 'Choose a video or audio file to caption' }));
  dropZone(b.querySelector('#dz'), async (fs) => take(await lib.add(fs[0])));
  const c = b.querySelector('#demo'), x = c.getContext('2d'); let t0 = performance.now();
  const anim = () => { if (!c.isConnected) return; const t = ((performance.now() - t0) / 1000) % 3; const g = x.createLinearGradient(0, 0, 420, 300); g.addColorStop(0, '#3b2a10'); g.addColorStop(1, '#1a1206'); x.fillStyle = g; x.fillRect(0, 0, 420, 300); drawCaption(x, { start: 0, end: 1.4, text: 'यही असली सच है' }, Math.min(t, 1.39), 'clean', 420, 300, 'middle', 'Noto Sans Devanagari'); x.save(); x.translate(0, 60); drawCaption(x, { start: 1.4, end: 3, text: 'This is the moment' }, Math.max(1.4, t), 'boldbox', 420, 300, 'middle'); x.restore(); requestAnimationFrame(anim); };
  anim();
}

function loaded() {
  const b = root.querySelector('#body'), it = S.item, isVid = it.kind === 'video';
  b.innerHTML = `<div class="split wide">
  <div class="stack">
    <div class="panel">${fileBar(it, `<div class="row" style="margin-top:8px"><button class="btn sm" id="chg">Change file</button></div>`)}</div>
    <div class="panel"><div class="screen" id="scr"><canvas id="cv"></canvas></div>
      <div class="transport"><button class="btn icon" id="pp" aria-label="Play">${icon('play')}</button><input type="range" class="scrub" id="scrub" min="0" max="1000" value="0"><span class="tc" id="tc">0:00</span></div></div>
    <div class="panel"><div class="ph"><div><h3>Lines · <span id="nc">${S.cues.length}</span></h3><p>Edit any word. Times are in seconds.</p></div><div class="row"><button class="btn sm" id="add">${icon('plus')} Line at playhead</button><button class="btn sm ghost" id="clr">Clear</button></div></div><div class="list" id="cues" style="max-height:52vh;overflow:auto;gap:2px"></div></div>
  </div>
  <div class="stack">
    <div class="panel"><h3>Get the words</h3><p class="small mute" style="margin:4px 0 12px">Choose how the captions are written. Every option is timed to the speech found in the soundtrack.</p>
      <div class="stack" style="gap:8px">
        <button class="opt" id="o-script"><b>${icon('text')} Paste the script — timed for you</b><small>Paste what is said; it is spread over the detected speech, phrase by phrase.</small></button>
        <button class="opt" id="o-dict"><b>${icon('mic')} Dictate along</b><small>Repeat the words as it plays; each phrase is stamped with the time.</small></button>
        <button class="opt" id="o-find"><b>${icon('voice')} Find speech, type the words</b><small>Empty lines are placed wherever someone speaks, for you to fill in.</small></button>
        <label class="opt" style="cursor:pointer"><b>${icon('up')} Import subtitles</b><small>An SRT or VTT file you already have.</small><input type="file" accept=".srt,.vtt" hidden id="o-imp"></label>
      </div></div>
    <div class="panel"><h3>Language tools</h3><p class="small mute" style="margin:4px 0 12px">Claude edits the text only; timing stays as it is.</p>
      <div class="setrow"><div><b>Hindi script</b><small>Devanagari, or Roman (Hinglish) the way it is typed on Instagram.</small></div>${seg('script', [['dev', 'देवनागरी'], ['rom', 'Roman']], S.script)}</div>
      <label class="f" style="margin-top:6px">Names and words to expect<input type="text" id="names" value="${esc(S.names)}" placeholder="Channel name, people, brands…"></label>
      <div class="row" style="margin-top:12px"><button class="btn sm" data-ai="fix">${icon('wand')} Fix spelling & punctuation</button><button class="btn sm" data-ai="script">${icon('wand')} Convert script</button><button class="btn sm" data-ai="en">${icon('wand')} English subtitles</button></div></div>
    <div class="panel"><h3>Look</h3><p class="small mute" style="margin:4px 0 12px">Every look can be changed after timing — size, font and position.</p>
      <div class="styles" id="styles"></div>
      <div class="setrow" style="margin-top:12px"><div><b>Position</b></div>${seg('pos', [['top', 'Top'], ['middle', 'Middle'], ['bottom', 'Bottom']], S.pos)}</div>
      <div class="grid g2"><label class="f">Font<select id="font">${FONTS.map((f) => `<option ${f === S.font ? 'selected' : ''}>${f}</option>`).join('')}</select></label><label class="f">Size<input type="range" id="scale" min="0.6" max="1.6" step="0.05" value="${S.scale}"></label></div></div>
    <div class="panel"><h3>Export</h3><div class="row" style="margin-top:12px"><button class="btn" data-x="srt">${icon('down')} SRT</button><button class="btn" data-x="vtt">${icon('down')} VTT</button><button class="btn" data-x="txt">Copy text</button>${isVid ? `<button class="btn pri" data-x="vid">${icon('down')} Captioned video</button>` : ''}</div>
      ${isVid ? '' : `<p class="small dim" style="margin-top:10px">Audio files get subtitle files. Add the audio to a video in the Editor to burn captions in.</p>`}</div>
  </div></div>`;
  setName(b, '.fn', it.name);
  b.querySelector('#chg').onclick = async () => { const x = await pickMedia({ accept: 'audio', title: 'Choose a file to caption' }); if (x) { S = fresh(); S.item = x; render(); } };
  bindSeg(b, (k, v) => { S[k] = v; if (k === 'pos') saveSettings({ captionPos: v }); redraw(); });
  b.querySelector('#names').oninput = (e) => S.names = e.target.value;
  b.querySelector('#font').onchange = (e) => { S.font = e.target.value; saveSettings({ captionFont: S.font }); redraw(); paintStyles(); };
  b.querySelector('#scale').oninput = (e) => { S.scale = +e.target.value; redraw(); };
  b.querySelector('#o-script').onclick = scriptDialog;
  b.querySelector('#o-dict').onclick = dictate;
  b.querySelector('#o-find').onclick = findSpeech;
  b.querySelector('#o-imp').onchange = async (e) => { const f = e.target.files[0]; if (!f) return; const c = parseSubs(await f.text()); if (!c.length) return toast('No captions found in that file', 'err'); S.cues = c; paintCues(); redraw(); };
  b.querySelector('#add').onclick = () => { const t = eng?.t || 0; S.cues.push({ start: t, end: t + 2, text: '' }); S.cues.sort((a, c) => a.start - c.start); paintCues(); };
  b.querySelector('#clr').onclick = () => { S.cues = []; paintCues(); redraw(); };
  b.querySelectorAll('[data-ai]').forEach((x) => x.onclick = () => aiFix(x.dataset.ai, x));
  b.querySelectorAll('[data-x]').forEach((x) => x.onclick = () => doExport(x.dataset.x));
  b.querySelector('#pp').onclick = () => { if (!eng) return; eng.playing ? eng.pause() : eng.play(); b.querySelector('#pp').innerHTML = icon(eng.playing ? 'pause' : 'play'); };
  b.querySelector('#scrub').oninput = (e) => eng && eng.seek(e.target.value / 1000 * eng.duration());
  setup(); paintCues();
}
function projFor(res) {
  const it = S.item, isVid = it.kind === 'video';
  const ar = isVid ? (it.w || 16) / (it.h || 9) : 1, aspect = ar > 1.2 ? '16:9' : ar < 0.8 ? '9:16' : '1:1';
  const { W, H } = sizeFor(aspect, res || Math.min(720, it.h || 720, it.w || 720));
  return { W, H, fps: settings.fps, bg: '#0b0b10', clips: isVid ? [{ kind: 'video', item: it, in: 0, out: it.duration, speed: 1, fit: 'contain', volume: 1 }] : [{ kind: 'gen', gen: { title: '', hue: 25 }, dur: it.duration || 10 }], captions: { cues: S.cues, style: S.style, pos: S.pos, font: S.font, scale: S.scale }, audio: [] };
}
async function setup() {
  const p = projFor(); const cv = root.querySelector('#cv'); eng = new Engine(p, cv);
  if (S.item.kind === 'audio') { try { p.audio = [{ buffer: await decodeAudio(S.item.blob), start: 0, volume: 1, fadeOut: false }]; } catch {} }
  await eng.prepare(); const D = eng.duration();
  eng.onTime = (t) => { const b = root.querySelector('#body'); if (!b) return; b.querySelector('#scrub').value = t / D * 1000; b.querySelector('#tc').textContent = fmtTime(t) + ' / ' + fmtTime(D); b.querySelectorAll('.cue').forEach((c) => c.classList.toggle('on', t >= +c.dataset.s && t < +c.dataset.e)); };
  eng.onEnd = () => { const pp = root.querySelector('#pp'); if (pp) pp.innerHTML = icon('play'); };
  eng.onTime(0);
  if (frameFor !== S.item.id) frameImg = null;
  if (S.item.kind === 'video' && !frameImg) { frameFor = S.item.id; try { const [f] = await grabFrames(urlOf(S.item), [Math.min(2, (S.item.duration || 4) / 3)], 240); frameImg = await createImageBitmap(f); } catch {} }
  paintStyles();
}
function redraw() { if (eng) { Object.assign(eng.p.captions, { cues: S.cues, style: S.style, pos: S.pos, font: S.font, scale: S.scale }); eng.draw(eng.t); } }
function paintStyles() {
  const el = root.querySelector('#styles'); if (!el) return;
  el.innerHTML = CAPTION_STYLES.map((s) => `<button class="style ${s.id === S.style ? 'on' : ''}" data-st="${s.id}"><canvas width="180" height="240"></canvas>${s.name}</button>`).join('');
  el.querySelectorAll('[data-st]').forEach((b) => {
    const c = b.querySelector('canvas'), x = c.getContext('2d');
    if (frameImg) { const s = Math.max(180 / frameImg.width, 240 / frameImg.height); x.drawImage(frameImg, (180 - frameImg.width * s) / 2, (240 - frameImg.height * s) / 2, frameImg.width * s, frameImg.height * s); x.fillStyle = 'rgba(0,0,0,.25)'; x.fillRect(0, 0, 180, 240); }
    else { const g = x.createLinearGradient(0, 0, 0, 240); g.addColorStop(0, '#2a2140'); g.addColorStop(1, '#0d0d14'); x.fillStyle = g; x.fillRect(0, 0, 180, 240); }
    drawCaption(x, { start: 0, end: 1, text: 'this is the moment' }, 0.55, b.dataset.st, 180, 240, 'bottom', S.font, 1.25);
    b.onclick = () => { S.style = b.dataset.st; saveSettings({ captionStyle: S.style }); el.querySelectorAll('.style').forEach((y) => y.classList.toggle('on', y === b)); redraw(); };
  });
}
function paintCues() {
  const el = root.querySelector('#cues'); if (!el) return; root.querySelector('#nc').textContent = S.cues.length;
  el.innerHTML = S.cues.length ? S.cues.map((c, i) => `<div class="cue" data-s="${c.start}" data-e="${c.end}" data-i="${i}"><div class="stack" style="gap:4px"><input type="number" step="0.05" data-a="${i}" value="${c.start.toFixed(2)}" aria-label="Start"><input type="number" step="0.05" data-b="${i}" value="${c.end.toFixed(2)}" aria-label="End"></div><textarea data-t="${i}" aria-label="Caption text"></textarea><div class="stack" style="gap:4px"><button class="btn sm icon ghost" data-j="${i}" aria-label="Play line">${icon('play')}</button><button class="btn sm icon ghost" data-d="${i}" aria-label="Delete line">${icon('trash')}</button></div></div>`).join('') : `<div class="empty">${icon('cc')}<b>No lines yet</b><span>Use one of the options on the right to get the words.</span></div>`;
  el.querySelectorAll('[data-t]').forEach((x) => { x.value = S.cues[+x.dataset.t].text; x.oninput = () => { S.cues[+x.dataset.t].text = x.value; redraw(); }; });
  el.querySelectorAll('[data-a]').forEach((x) => x.onchange = () => { S.cues[+x.dataset.a].start = Math.max(0, +x.value); redraw(); });
  el.querySelectorAll('[data-b]').forEach((x) => x.onchange = () => { S.cues[+x.dataset.b].end = Math.max(S.cues[+x.dataset.b].start + 0.1, +x.value); redraw(); });
  el.querySelectorAll('[data-j]').forEach((x) => x.onclick = () => { eng && eng.seek(S.cues[+x.dataset.j].start).then(() => eng.play()); });
  el.querySelectorAll('[data-d]').forEach((x) => x.onclick = () => { S.cues.splice(+x.dataset.d, 1); paintCues(); redraw(); });
  redraw();
}
let segCache = null;
async function segments() {
  if (segCache?.id === S.item.id) return segCache;
  const buf = await decodeAudio(S.item.blob); segCache = { id: S.item.id, segs: activity(buf, { minGap: 0.3 }), D: buf.duration }; return segCache;
}
function scriptDialog() {
  const d = dialog({ title: 'Paste the script', sub: 'It is spread over the speech found in the soundtrack. Fix any line afterwards.', size: 'md', body: `<textarea id="sc" style="min-height:240px" placeholder="Paste exactly what is said…"></textarea><label class="f" style="margin-top:10px">Words per line<input type="range" id="wpl" min="2" max="12" value="6"></label>`, foot: `<button class="btn ghost" data-c>Cancel</button><button class="btn pri" data-go>Time it</button>` });
  d.foot.querySelector('[data-c]').onclick = d.close;
  d.foot.querySelector('[data-go]').onclick = async () => {
    const t = d.body.querySelector('#sc').value.trim(); if (!t) return;
    const wpl = +d.body.querySelector('#wpl').value; d.close();
    const j = job('Timing your captions', ['Read soundtrack', 'Find speech', 'Place words']);
    try { j.stage(0); const { segs, D } = await segments(); j.stage(2); S.cues = alignText(t, segs, D, wpl); j.done(); paintCues(); toast(`${S.cues.length} lines timed to ${segs.length} stretches of speech`, 'ok'); }
    catch (e) { j.done(); toast(e.message || 'Could not read the soundtrack', 'err'); }
  };
}
async function findSpeech() {
  const j = job('Finding speech', ['Read soundtrack', 'Find speech']);
  try { j.stage(0); const { segs } = await segments(); j.stage(1); const out = []; for (const s of segs) { for (let t = s.start; t < s.end; t += 3) out.push({ start: t, end: Math.min(s.end, t + 3), text: '' }); } S.cues = out; j.done(); paintCues(); toast(`${out.length} empty lines placed — type the words`, 'ok'); }
  catch (e) { j.done(); toast(e.message || 'Could not read the soundtrack', 'err'); }
}
async function dictate() {
  const d = await cap('dictation'); if (!d) return toast('Dictation is not available here — paste the script instead', 'err');
  if (!eng) return;
  const lines = []; let t0 = eng.t;
  const dl = dialog({ title: 'Dictate along', sub: 'Press Start; the video plays while you repeat the words. Each phrase is stamped with the time.', size: 'sm', body: `<p class="mute" id="pt">Not listening</p><div class="list" id="dl" style="margin-top:10px;max-height:30vh;overflow:auto"></div>`, foot: `<button class="btn pri" id="st">${icon('mic')} Start</button><button class="btn" id="fin">Use these lines</button>`, onClose: () => { eng && eng.pause(); } });
  d.onPartial(({ text }) => { dl.body.querySelector('#pt').textContent = '… ' + text; });
  d.onFinal(({ text }) => { const end = eng.t; lines.push({ start: t0, end: Math.max(t0 + 0.6, end), text }); t0 = end; const r = document.createElement('div'); r.className = 'li small'; r.textContent = fmtTime(lines.at(-1).start) + '  ' + text; dl.body.querySelector('#dl').appendChild(r); });
  dl.foot.querySelector('#st').onclick = () => { t0 = eng.t; d.start().catch((e) => toast(e.code === 'not_granted' ? 'Microphone was not allowed' : 'Could not start dictation', 'err')); eng.play(); };
  dl.foot.querySelector('#fin').onclick = async () => { try { await d.stop(); } catch {} eng.pause(); S.cues = [...S.cues.filter((c) => c.end <= (lines[0]?.start ?? 1e9)), ...lines].sort((a, b) => a.start - b.start); dl.close(); paintCues(); };
}
async function aiFix(kind, btn) {
  if (!S.cues.length) return toast('Get the words first', 'err');
  const how = { fix: `Fix spelling, capitalisation and punctuation. ${S.names ? 'These names and words may appear: ' + S.names + '.' : ''} Keep the language.`, script: S.script === 'rom' ? 'Transliterate any Hindi in Devanagari into Roman Hinglish, the way people type on Instagram (e.g. "sach", "dosto"). Leave English as is.' : 'Transliterate any Roman Hinglish into Hindi Devanagari. Leave genuine English words in English.', en: 'Translate each line into natural English subtitles.' }[kind];
  btn.disabled = true;
  try {
    const out = [...S.cues];
    for (let i = 0; i < S.cues.length; i += 60) {
      const ch = S.cues.slice(i, i + 60);
      const res = await askJSON(`${how}\nReturn a JSON array of exactly ${ch.length} strings in the same order.\n\n${ch.map((c, k) => `${k + 1}. ${c.text}`).join('\n')}`);
      ch.forEach((c, k) => { if (res[k] != null) out[i + k] = { ...c, text: String(res[k]) }; });
    }
    S.cues = out; paintCues(); toast('Updated ' + out.length + ' lines', 'ok');
  } catch (e) { toast(e.message || 'Could not update', 'err'); }
  btn.disabled = false;
}
async function doExport(kind) {
  if (!S.cues.length) return toast('No captions yet', 'err');
  const n = baseName(S.item.name);
  if (kind === 'srt') return saveFile(new Blob([toSRT(S.cues)], { type: 'text/plain' }), n + '.srt');
  if (kind === 'vtt') return saveFile(new Blob([toVTT(S.cues)], { type: 'text/plain' }), n + '.vtt');
  if (kind === 'txt') return copyText(S.cues.map((c) => c.text).join('\n'));
  const p = projFor(Math.min(1080, S.item.h || 1080, S.item.w || 1080));
  const j = job('Writing captions into the video', ['Render', 'Save']);
  try { j.stage(0); const { blob, ext } = await exportProject(p, { job: j, onProgress: (x) => j.set(x, 'Rendering ' + Math.round(x * 100) + '%') }); j.stage(1); const it = await lib.add(new File([blob], n + ' (captioned).' + ext, { type: blob.type }), { source: 'captions' }); j.done(); chime(); await saveFile(it.blob, it.name); }
  catch (e) { j.done(); if (e.code !== 'cancelled') toast(e.message || 'Export failed', 'err'); }
}
void clamp; void ask;
