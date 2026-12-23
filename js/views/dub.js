import { esc, icon, toast, pickMedia, lib, urlOf, saveFile, job, chime, settings, saveSettings, fmtTime, cap, ask, askJSON, dropZone, fileBar, setName, baseName, copyText, clamp, sleep } from '../core.js';
import { decodeAudio, activity, alignText, parseSubs, toSRT, grabFrames, exportProject, sizeFor, CAPTION_STYLES } from '../media.js';

export const LANGS = ['Hindi', 'English', 'Spanish', 'French', 'Arabic', 'Japanese', 'Portuguese', 'German', 'Italian', 'Russian', 'Korean', 'Chinese (Mandarin)', 'Turkish', 'Indonesian', 'Vietnamese', 'Thai', 'Dutch', 'Polish', 'Ukrainian', 'Swedish', 'Bengali', 'Tamil', 'Telugu', 'Marathi', 'Gujarati', 'Kannada', 'Malayalam', 'Punjabi', 'Urdu', 'Filipino'];
const CODES = { Hindi: 'hi', English: 'en', Spanish: 'es', French: 'fr', Arabic: 'ar', Japanese: 'ja', Portuguese: 'pt-BR', German: 'de', Italian: 'it', Russian: 'ru', Korean: 'ko', 'Chinese (Mandarin)': 'zh', Turkish: 'tr', Indonesian: 'id', Vietnamese: 'vi', Thai: 'th', Dutch: 'nl', Polish: 'pl', Ukrainian: 'uk', Swedish: 'sv', Bengali: 'bn', Tamil: 'ta', Telugu: 'te', Marathi: 'mr', Gujarati: 'gu', Kannada: 'kn', Malayalam: 'ml', Punjabi: 'pa', Urdu: 'ur', Filipino: 'fil' };
const MODES = {
  dub: ['Pure Dubbing', 'Multi-speaker', 'Translate the dialogue line by line and voice it in the new language, timed to the original.'],
  explain: ['Video Explain', 'Narrator', 'Claude watches frames from the video and writes a clear, timed narration in your chosen language.'],
  recap: ['Smart Recap', 'Fast story', 'A crisp story narration that summarises what happens, one line per moment.'],
  hybrid: ['Hybrid Commentary', 'Mix & react', 'Keeps the original audio and adds narrator commentary in the quiet gaps between speech.'],
};
let root, S;
const fresh = () => ({ step: 0, item: null, mode: 'dub', from: 'Auto-detect', to: settings.dubLang || 'Hindi', feel: 'natural', note: '', source: '', lines: [], orig: 0.15, voice: settings.voiceName, capStyle: 'netflix', capOn: true });

export default {
  async mount(r) { root = r; S = S || fresh(); render(); },
  unmount() { stopPreview(); },
};
function render() {
  root.innerHTML = `<div class="vh"><div><div class="eyebrow">AI Dubbing · 30 languages</div><h1>Dub or explain any video</h1><p>Translate dialogue into another language, or have Claude watch the video and narrate it — reviewed line by line before export.</p></div></div>
  <div class="panel" style="padding:8px;margin-bottom:16px"><div class="steps">${[['Setup', 'Video, language & voices'], ['Processing', 'Speech & script'], ['Review Studio', 'Script, voices & mix'], ['Export', 'Captions & files']].map(([t, d], i) => `${i ? '<span class="ln"></span>' : ''}<button class="step ${i === S.step ? 'on' : i < S.step ? 'done' : ''}" data-s="${i}"><i>${i < S.step ? '✓' : i + 1}</i><span>${t}<small class="dim" style="display:block;font-weight:500;font-size:11px">${d}</small></span></button>`).join('')}</div></div><div id="body"></div>`;
  root.querySelectorAll('[data-s]').forEach((b) => b.onclick = () => { const n = +b.dataset.s; if (n >= 2 && !S.lines.length) return toast('Run the setup first', 'err'); if (n === 1) return; S.step = n; render(); });
  [setup, () => {}, review, exportStep][S.step]();
}

function setup() {
  const b = root.querySelector('#body'), it = S.item;
  b.innerHTML = `<div class="split">
  <div class="stack">
    <div class="panel"><div class="ph"><div><h3>Source video</h3><p>Drop a video file here or pick one from your library.</p></div></div>
      ${it ? `${fileBar(it, `<div class="row" style="margin-top:8px"><button class="btn sm" id="chg">Change</button></div>`)}` : `<div class="drop" id="dz"><div class="row">${icon('video')}<b>Drag & drop your video here</b></div><p>MP4, MOV, MKV or WebM</p><button class="btn pri" id="pick" style="--ac:var(--teal);--ac2:#2dd4bf">${icon('folder')} Browse / Media library</button></div>`}</div>
    <div class="panel"><div class="ph"><div><h3>What do you want to make?</h3><p>Smart defaults adjust the script and timing for you.</p></div></div>
      <div class="grid g2">${Object.entries(MODES).map(([k, [n, tag, d]]) => `<button class="opt ${S.mode === k ? 'on' : ''}" data-m="${k}" style="--tint:var(--teal)"><b>${n}<span class="badge">${tag}</span></b><small>${d}</small></button>`).join('')}</div></div>
    <div class="panel"><h3>Languages & tone</h3>
      <div class="grid g2" style="margin-top:12px"><label class="f">Video language<select id="from">${['Auto-detect', ...LANGS].map((l) => `<option ${l === S.from ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <label class="f">${S.mode === 'dub' ? 'Dub into' : 'Narrate in'} (30 languages)<select id="to">${LANGS.map((l) => `<option ${l === S.to ? 'selected' : ''}>${l}</option>`).join('')}</select></label></div>
      <div class="chips" style="margin-top:10px">${['Hindi', 'English', 'Spanish', 'French', 'Arabic', 'Japanese', 'Portuguese'].map((l) => `<button class="chip ${l === S.to ? 'on' : ''}" data-q="${l}">${l}</button>`).join('')}</div>
      <div class="grid g2" style="margin-top:14px"><div><div class="small mute" style="font-weight:600;margin-bottom:6px">Translation feel</div><div class="seg">${[['natural', 'Natural & localized'], ['faithful', 'Faithful'], ['casual', 'Casual / Hinglish']].map(([v, l]) => `<button data-f="${v}" class="${S.feel === v ? 'on' : ''}">${l}</button>`).join('')}</div></div>
      <label class="f">Director note (optional)<input type="text" id="note" value="${esc(S.note)}" placeholder="e.g. Keep comedic energy high, simplify technical terms"></label></div></div>
    <div class="panel" id="srcP" ${S.mode === 'dub' || S.mode === 'hybrid' ? '' : 'hidden'}><div class="ph"><div><h3>What is said in the video</h3><p>${S.mode === 'dub' ? 'Dubbing needs the original words. Paste a transcript or subtitles, import an SRT, or dictate along while it plays.' : 'Optional: paste the dialogue so commentary does not repeat it.'}</p></div><div class="row"><label class="btn sm">${icon('up')} Import SRT / VTT / TXT<input type="file" accept=".srt,.vtt,.txt" hidden id="srt"></label><button class="btn sm" id="dict">${icon('mic')} Dictate along</button></div></div>
      <textarea id="src" placeholder="Paste the transcript (plain text is timed automatically to the speech found in the video) or SRT subtitles…">${esc(S.source)}</textarea></div>
  </div>
  <div class="stack sticky">
    <div class="panel"><div class="ph"><h3>What will happen</h3><span class="badge ok"><span class="dot"></span> Ready</span></div>
      <div class="list small">${[['Mode', MODES[S.mode][0]], ['Languages', `${S.from} → ${S.to}`], ['Voice', 'Claude voice, live preview'], ['Background', S.mode === 'hybrid' ? 'Original kept' : 'Original ducked'], ['Est. time', it ? '~' + Math.max(1, Math.round((it.duration || 60) / 60)) + ' min to review' : 'Load a video to estimate']].map(([a, v]) => `<div class="row between"><span class="mute">${a}</span><b></b></div>`).join('')}</div></div>
    <div class="panel"><button class="btn pri lg" style="width:100%;--ac:#0d9488;--ac2:#14b8a6" id="go">Analyze & review first ${icon('arrow')}</button><p class="small dim" style="margin-top:10px">Recommended: check the script, voices and timing before export.</p></div>
  </div></div>`;
  const vals = [MODES[S.mode][0], `${S.from} → ${S.to}`, 'Claude voice, live preview', S.mode === 'hybrid' ? 'Original kept' : 'Original ducked', it ? '~' + Math.max(1, Math.round((it.duration || 60) / 60)) + ' min to review' : 'Load a video to estimate'];
  b.querySelectorAll('.list b').forEach((x, i) => x.textContent = vals[i]);
  if (it) setName(b, '.fn', it.name);
  const take = (x) => { if (x) { S.item = x; render(); } };
  b.querySelector('#pick') && (b.querySelector('#pick').onclick = async () => take(await pickMedia({ accept: 'video', title: 'Choose a video to dub or explain' })));
  b.querySelector('#chg') && (b.querySelector('#chg').onclick = async () => take(await pickMedia({ accept: 'video', title: 'Choose a video to dub or explain' })));
  b.querySelector('#dz') && dropZone(b.querySelector('#dz'), async (fs) => take(await lib.add(fs[0])));
  b.querySelectorAll('[data-m]').forEach((x) => x.onclick = () => { S.mode = x.dataset.m; render(); });
  b.querySelector('#from').onchange = (e) => S.from = e.target.value;
  b.querySelector('#to').onchange = (e) => { S.to = e.target.value; saveSettings({ dubLang: S.to }); render(); };
  b.querySelectorAll('[data-q]').forEach((x) => x.onclick = () => { S.to = x.dataset.q; saveSettings({ dubLang: S.to }); render(); });
  b.querySelectorAll('[data-f]').forEach((x) => x.onclick = () => { S.feel = x.dataset.f; b.querySelectorAll('[data-f]').forEach((y) => y.classList.toggle('on', y === x)); });
  b.querySelector('#note').oninput = (e) => S.note = e.target.value;
  const src = b.querySelector('#src'); src.oninput = () => S.source = src.value;
  b.querySelector('#srt').onchange = async (e) => { const f = e.target.files[0]; if (f) { src.value = S.source = await f.text(); } };
  b.querySelector('#dict').onclick = () => dictateAlong(src);
  b.querySelector('#go').onclick = processRun;
}

async function dictateAlong(src) {
  if (!S.item) return toast('Choose a video first', 'err');
  const d = await cap('dictation');
  if (!d) return toast('Dictation is not available here. Paste the transcript instead.', 'err');
  const { dialog } = await import('../core.js');
  const lines = [];
  const dl = dialog({ title: 'Dictate along', sub: 'Press Start, then repeat what is said as the video plays. Each phrase is stamped with the video time.', size: 'md', body: `<div class="screen"><video playsinline src="${urlOf(S.item)}" style="max-height:40vh"></video></div><p class="small mute" style="margin-top:10px" id="pt">Not listening</p><div class="list" id="dl" style="margin-top:10px;max-height:24vh;overflow:auto"></div>`, foot: `<button class="btn pri" id="st">${icon('mic')} Start</button><button class="btn" id="fin">Use these lines</button>` });
  const v = dl.body.querySelector('video'); let t0 = 0;
  d.onPartial(({ text }) => { dl.body.querySelector('#pt').textContent = '… ' + text; });
  d.onFinal(({ text }) => { const end = v.currentTime; lines.push({ start: Math.max(0, t0), end: Math.max(t0 + 0.6, end), text }); t0 = end; const el = document.createElement('div'); el.className = 'li small'; el.textContent = fmtTime(lines.at(-1).start) + '  ' + text; dl.body.querySelector('#dl').appendChild(el); });
  d.onState(({ state }) => { dl.body.querySelector('#pt').textContent = state === 'listening' ? 'Listening…' : 'Not listening'; });
  dl.foot.querySelector('#st').onclick = () => { t0 = v.currentTime; d.start().catch((e) => toast(e.code === 'not_granted' ? 'Microphone was not allowed' : 'Could not start dictation', 'err')); v.play(); };
  dl.foot.querySelector('#fin').onclick = async () => { try { await d.stop(); } catch {} v.pause(); src.value = S.source = toSRT(lines); dl.close(); };
}

async function processRun() {
  if (!S.item) return toast('Choose a video first', 'err');
  if (S.mode === 'dub' && !S.source.trim()) return toast('Add what is said in the video (paste, import or dictate)', 'err');
  S.step = 1; render();
  const b = root.querySelector('#body');
  b.innerHTML = `<div class="panel" style="max-width:640px;margin:0 auto"><div class="row between"><span class="badge ac" id="sn">Step 1 of 4</span><span class="tc" id="pc">0%</span></div><h2 style="margin-top:12px" id="hd">Finding speech in the soundtrack</h2><p class="small mute" id="sb" style="margin-top:6px"></p><div class="prog" style="margin-top:16px"><i id="pb"></i></div>
    <div class="stagelist" style="margin-top:16px">${['Find speech', 'Read the picture', 'Write the script', 'Ready to review'].map((s, i) => `<div data-k="${i}"><i>${i + 1}</i>${s}</div>`).join('')}</div>
    <div class="row end" style="margin-top:16px"><button class="btn danger" id="cx">Cancel</button></div></div>`;
  let cancelled = false; b.querySelector('#cx').onclick = () => { cancelled = true; S.step = 0; render(); };
  const stage = (i, h, sub, p) => { b.querySelector('#sn').textContent = `Step ${i + 1} of 4`; b.querySelector('#hd').textContent = h; b.querySelector('#sb').textContent = sub || ''; b.querySelector('#pb').style.width = p * 100 + '%'; b.querySelector('#pc').textContent = Math.round(p * 100) + '%'; b.querySelectorAll('[data-k]').forEach((x) => { const k = +x.dataset.k; x.className = k < i ? 'ok' : k === i ? 'run' : ''; }); };
  try {
    stage(0, 'Finding speech in the soundtrack', 'Measuring where people talk and where it is quiet.', 0.05);
    let segs = [], D = S.item.duration || 0;
    try { const buf = await decodeAudio(S.item.blob); segs = activity(buf, { minGap: 0.45 }); D = buf.duration; } catch {}
    if (cancelled) return;
    let base = [];
    if (S.source.trim()) { const subs = parseSubs(S.source); base = subs.length ? subs : alignText(S.source.replace(/\s+/g, ' '), segs, D, 12); }
    const tgt = `${S.to}${S.feel === 'casual' && S.to === 'Hindi' ? ' (casual Hinglish in Roman letters)' : ''}`;
    const tone = { natural: 'natural and localized, idiomatic', faithful: 'faithful to the original meaning and structure', casual: 'casual and conversational' }[S.feel];
    let lines = [];
    if (S.mode === 'dub') {
      stage(2, 'Translating the dialogue', `${base.length} lines into ${S.to}.`, 0.4);
      const out = [];
      for (let i = 0; i < base.length; i += 40) {
        const chunk = base.slice(i, i + 40);
        const res = await askJSON(`Translate these subtitle lines from ${S.from === 'Auto-detect' ? 'their language' : S.from} into ${tgt}. Tone: ${tone}. ${S.note ? 'Director note: ' + S.note + '.' : ''} Each translation must be speakable in about the same time as the original (keep it about as long). Return a JSON array of strings, exactly ${chunk.length} items, same order.\n\n${chunk.map((c, k) => `${k + 1}. ${c.text}`).join('\n')}`);
        chunk.forEach((c, k) => out.push({ ...c, orig: c.text, text: String(res[k] ?? c.text) }));
        stage(2, 'Translating the dialogue', `${Math.min(base.length, i + 40)} of ${base.length} lines`, 0.4 + 0.5 * Math.min(1, (i + 40) / base.length));
        if (cancelled) return;
      }
      lines = out;
    } else {
      stage(1, 'Reading the picture', 'Taking frames across the video for Claude to watch.', 0.3);
      const n = clamp(Math.round(D / 6), 6, 20), times = Array.from({ length: n }, (_, i) => (i + 0.5) * D / n);
      const s = await cap('sample'); const lim = s && await s.limits?.().catch(() => null);
      const frames = lim?.images ? await grabFrames(urlOf(S.item), times, 448) : null;
      if (cancelled) return;
      stage(2, 'Writing the narration', `${MODES[S.mode][0]} in ${S.to}.`, 0.55);
      const gaps = []; let prev = 0; for (const g of segs) { if (g.start - prev > 2.2) gaps.push([prev + 0.2, g.start - 0.2]); prev = g.end; } if (D - prev > 2.2) gaps.push([prev + 0.2, D - 0.2]);
      const ask1 = {
        explain: `Write a clear explainer narration for this video in ${tgt}. Lines should describe and explain what is shown, timed to the moments.`,
        recap: `Write a crisp, engaging story recap narration in ${tgt} that summarises what happens, like a movie recap channel.`,
        hybrid: `Write short, witty narrator commentary in ${tgt} that reacts to the video. Only place lines inside these quiet gaps (seconds): ${JSON.stringify(gaps.slice(0, 30).map((g) => g.map((x) => +x.toFixed(1))))}.`,
      }[S.mode];
      const prompt = `${ask1} ${S.note ? 'Director note: ' + S.note + '.' : ''} The video is ${D.toFixed(1)} seconds long. ${frames ? `You are given ${frames.length} frames taken at these seconds: ${times.map((t) => t.toFixed(1)).join(', ')}.` : 'No frames are available; base it on the dialogue below.'} ${base.length ? 'Dialogue in the video:\n' + base.slice(0, 120).map((c) => `[${c.start.toFixed(1)}] ${c.text}`).join('\n') : ''}\nEach line must fit its time slot when spoken at about 2.5 words per second. Lines must not overlap. Return a JSON array of {"start": seconds, "end": seconds, "text": string}.`;
      const res = await askJSON(prompt, frames ? { images: frames } : {});
      lines = (Array.isArray(res) ? res : []).map((l) => ({ start: clamp(+l.start || 0, 0, D), end: clamp(+l.end || 0, 0, D), text: String(l.text || ''), orig: '' })).filter((l) => l.text && l.end > l.start).sort((a, b) => a.start - b.start);
    }
    if (!lines.length) throw new Error('No lines came back. Try again or add a transcript.');
    stage(3, 'Ready to review', '', 1);
    S.lines = lines; await sleep(400); S.step = 2; chime(); render();
  } catch (e) { toast(e.message || 'Processing failed', 'err'); S.step = 0; render(); }
}

let pv = null;
function stopPreview() { if (pv) { pv.stop = true; pv.v && pv.v.pause(); try { pv.tts && pv.tts.stop(); } catch {} try { speechSynthesis.cancel(); } catch {} pv = null; } }
async function review() {
  const b = root.querySelector('#body');
  b.innerHTML = `<div class="split wide">
    <div class="panel"><div class="screen"><video id="v" playsinline src="${urlOf(S.item)}"></video><div id="sub" style="position:absolute;left:8%;right:8%;bottom:8%;text-align:center;font:700 clamp(14px,2vw,22px)/1.3 'Plus Jakarta Sans','Noto Sans Devanagari';color:#fff;text-shadow:0 2px 8px #000;pointer-events:none"></div></div>
      <div class="transport"><button class="btn pri" id="pd">${icon('play')} Play dubbed</button><button class="btn" id="po">Original</button><span class="tc" id="tc">0:00</span><span class="sp"></span><label class="row small mute">Original audio <input type="range" id="ol" min="0" max="1" step="0.05" value="${S.orig}" style="width:120px"></label></div>
      <div class="note" style="margin-top:12px">${icon('info')}<span>The dubbed voice plays live in this preview. Browsers cannot record their own speech output, so the export carries translated captions and your chosen original-audio level; record the preview in Record or Voiceover Studio to keep the voice.</span></div></div>
    <div class="panel"><div class="ph"><div><h3>Script · ${S.lines.length} lines</h3><p>${esc(MODES[S.mode][0])} · ${esc(S.to)}. Edit any line; click a time to jump.</p></div><button class="btn sm" id="cp">Copy</button></div>
      <div class="list" id="ls" style="max-height:62vh;overflow:auto"></div>
      <div class="row end" style="margin-top:14px"><button class="btn pri" id="nx">Next: export ${icon('arrow')}</button></div></div></div>`;
  const ls = b.querySelector('#ls'), v = b.querySelector('#v');
  ls.innerHTML = S.lines.map((l, i) => `<div class="cue" data-i="${i}" style="grid-template-columns:70px minmax(0,1fr)"><button class="btn sm ghost tm" data-j="${i}">${fmtTime(l.start)}</button><div class="stack" style="gap:4px">${l.orig ? `<span class="small dim"></span>` : ''}<textarea data-t="${i}">${esc(l.text)}</textarea></div></div>`).join('');
  ls.querySelectorAll('.cue').forEach((c, i) => { const o = c.querySelector('.small.dim'); if (o) o.textContent = S.lines[i].orig; });
  ls.querySelectorAll('[data-t]').forEach((x) => x.oninput = () => S.lines[+x.dataset.t].text = x.value);
  ls.querySelectorAll('[data-j]').forEach((x) => x.onclick = () => { v.currentTime = S.lines[+x.dataset.j].start; });
  b.querySelector('#ol').oninput = (e) => { S.orig = +e.target.value; if (pv) v.volume = S.orig; };
  b.querySelector('#cp').onclick = () => copyText(S.lines.map((l) => l.text).join('\n'));
  b.querySelector('#nx').onclick = () => { stopPreview(); S.step = 3; render(); };
  b.querySelector('#po').onclick = () => { stopPreview(); v.volume = 1; v.paused ? v.play() : v.pause(); };
  const sub = b.querySelector('#sub');
  v.ontimeupdate = () => { b.querySelector('#tc').textContent = fmtTime(v.currentTime) + ' / ' + fmtTime(v.duration); const cur = S.lines.findIndex((l) => v.currentTime >= l.start && v.currentTime < l.end); sub.textContent = pv && cur >= 0 ? S.lines[cur].text : ''; ls.querySelectorAll('.cue').forEach((c, i) => c.classList.toggle('on', i === cur)); };
  b.querySelector('#pd').onclick = async () => {
    if (pv) { stopPreview(); return; }
    const t = await cap('tts'); pv = { v, tts: t, stop: false }; const me = pv;
    v.volume = S.mode === 'hybrid' ? Math.max(S.orig, 0.6) : S.orig; v.play();
    let next = S.lines.findIndex((l) => l.start >= v.currentTime - 0.1);
    const code = CODES[S.to];
    (async function tick() {
      while (!me.stop && !v.paused && next >= 0 && next < S.lines.length) {
        const l = S.lines[next];
        if (v.currentTime >= l.start) {
          const words = l.text.split(/\s+/).length, rate = clamp(words / 2.6 / Math.max(0.6, l.end - l.start), 0.85, 1.5);
          next++;
          if (t) t.speak(l.text, { voice: S.voice, rate, language: code }).catch(() => {});
          else if (window.speechSynthesis) { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(l.text); u.lang = code; u.rate = rate; speechSynthesis.speak(u); }
        }
        await sleep(60);
      }
    })();
    v.onended = v.onpause = () => { if (pv === me) stopPreview(); };
  };
}

function exportStep() {
  const b = root.querySelector('#body');
  b.innerHTML = `<div class="split"><div class="panel"><h3>Export</h3><p class="small mute" style="margin:4px 0 14px">A video with your ${esc(S.to)} lines burned in as captions, plus subtitle and script files.</p>
    <div class="setrow"><div><b>Burn in captions</b><small>Translated lines drawn on the picture.</small></div><label class="tog"><input type="checkbox" id="con" ${S.capOn ? 'checked' : ''}><span></span></label></div>
    <label class="f" style="margin:8px 0">Caption look<select id="cs">${CAPTION_STYLES.map((s) => `<option value="${s.id}" ${s.id === S.capStyle ? 'selected' : ''}>${s.name}</option>`).join('')}</select></label>
    <label class="f">Original audio level in the file <input type="range" id="ol" min="0" max="1" step="0.05" value="${S.mode === 'hybrid' ? 1 : Math.max(S.orig, 0.3)}"></label>
    <div class="row end" style="margin-top:14px"><button class="btn" id="srt">${icon('down')} Subtitles (.srt)</button><button class="btn" id="txt">${icon('down')} Script (.txt)</button><button class="btn pri" id="vid">${icon('down')} Export video</button></div></div>
    <div class="panel"><h3>Lines</h3><div class="list small" style="margin-top:10px;max-height:50vh;overflow:auto">${S.lines.map((l) => `<div class="li"><span class="tm">${fmtTime(l.start)}</span><span class="sp"></span></div>`).join('')}</div></div></div>`;
  b.querySelectorAll('.list .sp').forEach((x, i) => x.textContent = S.lines[i].text);
  b.querySelector('#con').onchange = (e) => S.capOn = e.target.checked;
  b.querySelector('#cs').onchange = (e) => S.capStyle = e.target.value;
  const name = baseName(S.item.name) + ' - ' + S.to;
  b.querySelector('#srt').onclick = () => saveFile(new Blob([toSRT(S.lines)], { type: 'text/plain' }), name + '.srt');
  b.querySelector('#txt').onclick = () => saveFile(new Blob([S.lines.map((l) => `[${fmtTime(l.start)}] ${l.text}`).join('\n')], { type: 'text/plain' }), name + '.txt');
  b.querySelector('#vid').onclick = async () => {
    const it = S.item, ar = (it.w || 16) / (it.h || 9), aspect = ar > 1.2 ? '16:9' : ar < 0.8 ? '9:16' : '1:1';
    const { W, H } = sizeFor(aspect, Math.min(1080, Math.min(it.w || 1080, it.h || 1080)));
    const p = { W, H, fps: settings.fps, clips: [{ kind: 'video', item: it, in: 0, out: it.duration, speed: 1, fit: 'contain', volume: +b.querySelector('#ol').value }], captions: S.capOn ? { cues: S.lines, style: S.capStyle, pos: 'bottom' } : null, audio: [] };
    const j = job('Exporting dubbed video', ['Render', 'Save']);
    try { j.stage(0); const { blob, ext } = await exportProject(p, { job: j, onProgress: (x) => j.set(x, 'Rendering ' + Math.round(x * 100) + '%') }); j.stage(1); const out = await lib.add(new File([blob], name + '.' + ext, { type: blob.type }), { source: 'ai-dub' }); j.done(); chime(); await saveFile(out.blob, out.name); }
    catch (e) { j.done(); if (e.code !== 'cancelled') toast(e.message || 'Export failed', 'err'); }
  };
}
