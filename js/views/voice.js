import { esc, icon, toast, cap, ask, settings, saveSettings, lsGet, lsSet, copyText, fmtTime, uid } from '../core.js';

const KEY = 'jc.narrations';
let root, tts, playing = false;
const CLAUDE_VOICES = [['buttery', 'Buttery', 'Warm, rounded, easy to listen to'], ['airy', 'Airy', 'Light and bright, good for explainers'], ['glassy', 'Glassy', 'Crisp and precise, good for news'], ['rounded', 'Rounded', 'Calm and steady, good for stories']];
const LANGS = [['', 'Detect from the text'], ['en', 'English'], ['hi', 'Hindi'], ['es', 'Spanish'], ['fr', 'French'], ['de', 'German'], ['pt-BR', 'Portuguese'], ['ar', 'Arabic'], ['ja', 'Japanese'], ['ko', 'Korean'], ['it', 'Italian'], ['ta', 'Tamil'], ['te', 'Telugu'], ['bn', 'Bengali'], ['mr', 'Marathi']];

export default {
  async mount(r) { root = r; tts = await Promise.race([cap('tts'), new Promise((res) => setTimeout(() => res(undefined), 50))]); render(); if (tts === undefined) { tts = await cap('tts'); paintEngine(); } },
  unmount() { stop(); },
};
const st = () => lsGet('jc.voice.state', { text: '', voice: settings.voiceName, rate: settings.voiceRate, lang: '', engine: 'claude', bvoice: '', pitch: 1 });
function render() {
  const S = st();
  root.innerHTML = `<div class="vh"><div><div class="eyebrow">Create</div><h1>AI Voice</h1><p>Turn a script into narration in a natural voice. No microphone needed.</p></div><span class="badge ok" id="eng"><span class="dot"></span> Checking voices…</span></div>
  <div class="split">
    <div class="stack">
      <div class="panel"><div class="ph"><div><h3>Script</h3><p>Type or paste what should be said. Up to 2,000 characters per reading; longer scripts are read in parts.</p></div><span class="small dim" id="cnt"></span></div>
        <textarea id="txt" style="min-height:280px" placeholder="Type or paste your script here…">${esc(S.text)}</textarea>
        <div class="row" style="margin-top:12px"><button class="btn sm ghost" data-rw="natural">${icon('wand')} Make it sound natural</button><button class="btn sm ghost" data-rw="punchy">${icon('wand')} Punchier</button><button class="btn sm ghost" data-rw="pauses">${icon('wand')} Add breathing pauses</button><button class="btn sm ghost" data-rw="hindi">${icon('wand')} Hindi version</button></div>
        <div class="row between" style="margin-top:16px"><div class="row"><button class="btn pri lg" id="play">${icon('play')} Play narration</button><button class="btn lg" id="stop">Stop</button></div><div class="row"><button class="btn sm" id="copy">Copy text</button><button class="btn sm" id="keep">${icon('plus')} Save to narrations</button></div></div>
        <div class="prog" style="margin-top:14px"><i id="bar"></i></div><p class="small dim" id="now" style="margin-top:6px"></p>
      </div>
      <div class="panel"><div class="ph"><div><h3>Narrations you have made</h3><p>Saved in this browser. Play any of them again.</p></div></div><div class="list" id="nl"></div></div>
    </div>
    <div class="stack sticky">
      <div class="panel"><h3>Voices</h3><p class="small mute" style="margin:4px 0 12px">Claude voices sound most natural. Browser voices add more languages.</p>
        <div id="engSeg"></div><div id="vlist" class="stack" style="margin-top:12px;gap:8px"></div></div>
      <div class="panel"><h3>Delivery</h3>
        <label class="f" style="margin-top:12px">Pace <span class="dim" id="rv"></span><input type="range" id="rate" min="0.7" max="1.5" step="0.05" value="${S.rate}"></label>
        <div class="row between small dim"><span>Slower</span><span>Faster</span></div>
        <label class="f" style="margin-top:10px">Voice language<select id="lang">${LANGS.map(([v, l]) => `<option value="${v}" ${v === S.lang ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
        <label class="f" style="margin-top:10px" id="pitchW">Pitch (browser voices)<input type="range" id="pitch" min="0.6" max="1.4" step="0.05" value="${S.pitch}"></label></div>
      <div class="note">${icon('info')}<span>The voice is played live on this device. Browsers do not let a page record their speech output into a file, so to put narration in a video, play it and record it in the Toolbox's Voiceover Studio, or record yourself reading.</span></div>
    </div></div>`;
  const tx = root.querySelector('#txt');
  const upd = () => { const S = st(); S.text = tx.value; lsSet('jc.voice.state', S); const w = (tx.value.match(/\S+/g) || []).length; root.querySelector('#cnt').textContent = `${tx.value.length} characters · ${w} words · ~${fmtTime(w / 2.5 / (S.rate || 1))}`; };
  tx.oninput = upd; upd();
  root.querySelector('#rate').oninput = (e) => { const S = st(); S.rate = +e.target.value; lsSet('jc.voice.state', S); saveSettings({ voiceRate: S.rate }); root.querySelector('#rv').textContent = S.rate.toFixed(2) + '×'; if (playing && tts) try { tts.setRate(S.rate); } catch {} };
  root.querySelector('#rv').textContent = (+S.rate).toFixed(2) + '×';
  root.querySelector('#lang').onchange = (e) => { const S = st(); S.lang = e.target.value; lsSet('jc.voice.state', S); paintVoices(); };
  root.querySelector('#pitch').oninput = (e) => { const S = st(); S.pitch = +e.target.value; lsSet('jc.voice.state', S); };
  root.querySelector('#play').onclick = () => speak(tx.value);
  root.querySelector('#stop').onclick = stop;
  root.querySelector('#copy').onclick = () => copyText(tx.value);
  root.querySelector('#keep').onclick = () => { if (!tx.value.trim()) return; const S = st(); const l = lsGet(KEY, []); l.unshift({ id: uid(), text: tx.value, voice: S.engine === 'claude' ? S.voice : S.bvoice || 'Browser voice', rate: S.rate, at: Date.now() }); lsSet(KEY, l.slice(0, 50)); paintList(); toast('Saved to narrations', 'ok'); };
  root.querySelectorAll('[data-rw]').forEach((b) => b.onclick = async () => {
    if (!tx.value.trim()) return toast('Write a script first', 'err');
    const how = { natural: 'Rewrite this so it sounds natural when read aloud: short sentences, contractions, no symbols or abbreviations that read badly, numbers written as spoken.', punchy: 'Rewrite this to be punchier and more energetic for a short video voiceover. Keep all facts.', pauses: 'Add natural breathing pauses using commas, ellipses and line breaks where a narrator would pause. Do not change wording.', hindi: 'Translate into natural spoken Hindi in Devanagari, suitable for a voiceover.' }[b.dataset.rw];
    b.disabled = true;
    try { const t = await ask(`${how}\nKeep the same language unless told otherwise. Reply with the script only.\n\n${tx.value}`, { onText: ({ text }) => { tx.value = text; } }); tx.value = t.trim(); upd(); if (b.dataset.rw === 'hindi') { root.querySelector('#lang').value = 'hi'; const S = st(); S.lang = 'hi'; lsSet('jc.voice.state', S); } }
    catch (e) { toast(e.message || 'Could not rewrite', 'err'); }
    b.disabled = false;
  });
  paintEngine(); paintList();
  if (window.speechSynthesis) speechSynthesis.onvoiceschanged = () => paintVoices();
}
function paintEngine() {
  const S = st(), e = root.querySelector('#eng'); if (!e) return;
  const hasBrowser = !!window.speechSynthesis;
  if (!tts && S.engine === 'claude') { S.engine = 'browser'; lsSet('jc.voice.state', S); }
  e.className = 'badge ' + (tts || hasBrowser ? 'ok' : 'warn'); e.innerHTML = `<span class="dot"></span> ${tts ? 'Claude voices ready' : hasBrowser ? 'Browser voices ready' : 'No voice available here'}`;
  root.querySelector('#engSeg').innerHTML = `<div class="seg">${tts ? `<button data-e="claude" class="${S.engine === 'claude' ? 'on' : ''}">Claude voices</button>` : ''}${hasBrowser ? `<button data-e="browser" class="${S.engine === 'browser' ? 'on' : ''}">Browser voices</button>` : ''}</div>`;
  root.querySelectorAll('[data-e]').forEach((b) => b.onclick = () => { const S = st(); S.engine = b.dataset.e; lsSet('jc.voice.state', S); paintEngine(); });
  root.querySelector('#pitchW').style.display = S.engine === 'browser' ? '' : 'none';
  paintVoices();
}
function paintVoices() {
  const S = st(), v = root.querySelector('#vlist'); if (!v) return;
  if (S.engine === 'claude' && tts) {
    v.innerHTML = CLAUDE_VOICES.map(([id, n, d]) => `<button class="opt ${S.voice === id ? 'on' : ''}" data-v="${id}"><b>${n}<span class="btn sm ghost" data-try="${id}">${icon('play')} Try</span></b><small>${d}</small></button>`).join('');
    v.querySelectorAll('[data-v]').forEach((b) => b.onclick = (e) => { const S = st(); S.voice = b.dataset.v; lsSet('jc.voice.state', S); saveSettings({ voiceName: S.voice }); if (e.target.closest('[data-try]')) speak('Hi! This is how I sound reading your script.', true); paintVoices(); });
  } else {
    const all = window.speechSynthesis ? speechSynthesis.getVoices() : [], lang = S.lang;
    const vs = all.filter((x) => !lang || x.lang.toLowerCase().startsWith(lang.toLowerCase().slice(0, 2)));
    v.innerHTML = vs.length ? `<select id="bv">${vs.map((x) => `<option value="${esc(x.name)}" ${x.name === S.bvoice ? 'selected' : ''}>${esc(x.name)} · ${esc(x.lang)}</option>`).join('')}</select><button class="btn sm" id="tryb">${icon('play')} Try this voice</button>` : `<p class="small mute">No browser voice for this language on this device. Pick another language or use Claude voices.</p>`;
    const bv = v.querySelector('#bv'); if (bv) { bv.onchange = () => { const S = st(); S.bvoice = bv.value; lsSet('jc.voice.state', S); }; v.querySelector('#tryb').onclick = () => speak('Hi! This is how I sound reading your script.', true); }
  }
}
function chunks(text) { const out = []; let cur = ''; for (const p of text.split(/(?<=[.!?।\n])\s+/)) { if ((cur + ' ' + p).length > 1800) { if (cur) out.push(cur); cur = p; } else cur = cur ? cur + ' ' + p : p; } if (cur) out.push(cur); return out; }
async function speak(text, sample = false) {
  if (!text.trim()) return toast('Write a script first', 'err');
  stop(); const S = st(); playing = true; const bar = root.querySelector('#bar'), now = root.querySelector('#now');
  const parts = chunks(text.trim());
  if (S.engine === 'claude' && tts) {
    try {
      const lines = parts.map((t, i) => ({ text: t, voice: S.voice, rate: S.rate, id: String(i), ...(S.lang ? { language: S.lang } : {}) }));
      tts.onLine && tts.onLine(({ id }) => { const i = +id; if (bar) bar.style.width = ((i + 1) / parts.length * 100) + '%'; if (now && !sample) now.textContent = 'Reading part ' + (i + 1) + ' of ' + parts.length; });
      await tts.speak(lines);
      if (bar) bar.style.width = '100%'; if (now) now.textContent = sample ? '' : 'Finished';
    } catch (e) { if (now) now.textContent = e?.code === 'viewer_stopped' || e?.code === 'stopped' ? 'Stopped' : 'Voice unavailable: ' + (e?.code || e?.message || 'error'); }
    playing = false; return;
  }
  if (!window.speechSynthesis) return toast('No voice available in this browser', 'err');
  const voice = speechSynthesis.getVoices().find((v) => v.name === S.bvoice);
  parts.forEach((t, i) => { const u = new SpeechSynthesisUtterance(t); if (voice) u.voice = voice; if (S.lang) u.lang = S.lang; u.rate = S.rate; u.pitch = S.pitch; u.onstart = () => { if (bar) bar.style.width = ((i + 0.5) / parts.length * 100) + '%'; }; u.onend = () => { if (i === parts.length - 1) { playing = false; if (bar) bar.style.width = '100%'; } }; speechSynthesis.speak(u); });
}
function stop() { playing = false; try { tts && tts.stop(); } catch {} try { window.speechSynthesis && speechSynthesis.cancel(); } catch {} }
function paintList() {
  const l = lsGet(KEY, []), el = root.querySelector('#nl'); if (!el) return;
  el.innerHTML = l.length ? l.map((n, i) => `<div class="li"><button class="btn sm icon" data-p="${i}" aria-label="Play">${icon('play')}</button><span class="sp"><b class="small">${esc(n.text.slice(0, 90))}${n.text.length > 90 ? '…' : ''}</b><span class="small dim" style="display:block">${esc(n.voice)} · ${n.rate}× · ${new Date(n.at).toLocaleString()}</span></span><button class="btn sm ghost" data-l="${i}">Load</button><button class="btn sm icon ghost" data-d="${i}" aria-label="Delete">${icon('trash')}</button></div>`).join('') : `<div class="empty">${icon('voice')}Nothing yet. Whatever you narrate and save lands here.</div>`;
  el.querySelectorAll('[data-p]').forEach((b) => b.onclick = () => speak(l[+b.dataset.p].text));
  el.querySelectorAll('[data-l]').forEach((b) => b.onclick = () => { root.querySelector('#txt').value = l[+b.dataset.l].text; root.querySelector('#txt').dispatchEvent(new Event('input')); });
  el.querySelectorAll('[data-d]').forEach((b) => b.onclick = () => { l.splice(+b.dataset.d, 1); lsSet(KEY, l); paintList(); });
}
