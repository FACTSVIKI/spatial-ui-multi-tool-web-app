import { esc, icon, lib, thumbHTML, fmtBytes, go, openPalette, cap, inClaude, bindTilt, lsGet } from '../core.js';

const ART = {
  'ai-video': `<svg viewBox="0 0 220 120"><rect x="38" y="22" width="110" height="74" rx="12" fill="#1c1a2b" stroke="#3a3556"/><rect x="52" y="36" width="40" height="6" rx="3" fill="#8b5cf6"/><rect x="52" y="48" width="60" height="5" rx="2.5" fill="#3a3556"/><rect x="52" y="58" width="50" height="5" rx="2.5" fill="#3a3556"/><rect x="104" y="30" width="96" height="62" rx="12" fill="#2a2145" stroke="#8b5cf6" stroke-opacity=".6"/><rect x="116" y="40" width="96" height="62" rx="12" fill="#6d28d9" opacity=".85"/><path d="M156 61v20l17-10z" fill="#fff"/><path d="M92 76c3 0 4-1 5-5 1 4 2 5 5 5-3 0-4 1-5 5-1-4-2-5-5-5z" fill="#c4b5fd"/></svg>`,
  'ai-clips': `<svg viewBox="0 0 220 120"><rect x="20" y="20" width="84" height="80" rx="12" fill="#1c1a2b" stroke="#3a3556"/><circle cx="62" cy="52" r="13" fill="#3a3556"/><rect x="40" y="72" width="44" height="14" rx="7" fill="#3a3556"/><rect x="120" y="14" width="34" height="58" rx="8" fill="#db2777"/><rect x="160" y="14" width="34" height="58" rx="8" fill="#9d174d"/><rect x="120" y="78" width="34" height="28" rx="8" fill="#9d174d"/><rect x="160" y="78" width="34" height="28" rx="8" fill="#db2777"/><path d="M132 37v14l11-7z" fill="#fff"/><g fill="#ec4899">${Array.from({ length: 18 }, (_, i) => `<rect x="${24 + i * 4.4}" y="${110 - (i % 5) * 1.6}" width="2" height="${3 + (i % 5) * 1.6}"/>`).join('')}</g></svg>`,
  'ai-voice': `<svg viewBox="0 0 220 120"><rect x="30" y="26" width="72" height="44" rx="12" fill="#1c1a2b" stroke="#3a3556"/><rect x="42" y="38" width="40" height="5" rx="2.5" fill="#06b6d4"/><rect x="42" y="50" width="30" height="5" rx="2.5" fill="#3a3556"/><g fill="#22d3ee">${Array.from({ length: 22 }, (_, i) => { const hh = 8 + Math.abs(Math.sin(i * 0.9)) * 36; return `<rect x="${110 + i * 4.5}" y="${60 - hh / 2}" width="2.6" rx="1.3" height="${hh}"/>`; }).join('')}</g><circle cx="150" cy="100" r="9" fill="#0e7490"/><path d="M147 96v8l7-4z" fill="#fff"/></svg>`,
  'ai-dub': `<svg viewBox="0 0 220 120"><rect x="24" y="22" width="88" height="56" rx="12" fill="#1c1a2b" stroke="#3a3556"/><circle cx="68" cy="46" r="11" fill="#3a3556"/><rect x="48" y="62" width="40" height="8" rx="4" fill="#3a3556"/><rect x="104" y="40" width="92" height="56" rx="12" fill="#134e4a" stroke="#14b8a6"/><text x="120" y="66" fill="#5eead4" font-family="Noto Sans Devanagari, sans-serif" font-weight="800" font-size="16">नमस्ते</text><text x="120" y="86" fill="#99f6e4" font-family="Inter" font-weight="700" font-size="11">Hola · Hello</text></svg>`,
  editor: `<svg viewBox="0 0 220 120"><rect x="40" y="10" width="140" height="62" rx="10" fill="#1c1a2b" stroke="#3a3556"/><path d="M103 30v22l18-11z" fill="#60a5fa"/><rect x="20" y="80" width="180" height="32" rx="8" fill="#14141e" stroke="#2a2a3a"/><rect x="26" y="86" width="56" height="9" rx="3" fill="#3b82f6"/><rect x="84" y="86" width="44" height="9" rx="3" fill="#6366f1"/><rect x="130" y="86" width="62" height="9" rx="3" fill="#3b82f6"/><rect x="40" y="99" width="90" height="7" rx="3" fill="#f59e0b" opacity=".8"/><rect x="110" y="78" width="2" height="36" fill="#ef4444"/></svg>`,
  record: `<svg viewBox="0 0 220 120"><rect x="34" y="14" width="152" height="86" rx="12" fill="#1c1a2b" stroke="#3a3556"/><rect x="48" y="28" width="70" height="6" rx="3" fill="#3a3556"/><rect x="48" y="40" width="50" height="6" rx="3" fill="#3a3556"/><rect x="128" y="22" width="46" height="18" rx="9" fill="#dc2626"/><circle cx="140" cy="31" r="4" fill="#fff"/><text x="148" y="35" fill="#fff" font-family="Inter" font-weight="800" font-size="10">REC</text><circle cx="150" cy="78" r="16" fill="#2a2145" stroke="#ef4444" stroke-width="2"/><path d="M110 70l12 12-5 1 4 6-3 2-4-6-4 3z" fill="#fff"/></svg>`,
  captions: `<svg viewBox="0 0 220 120"><rect x="44" y="10" width="132" height="100" rx="12" fill="#3b2a10"/><circle cx="110" cy="44" r="18" fill="#7c5320"/><rect x="62" y="70" width="96" height="14" rx="7" fill="#1f1607"/><text x="70" y="81" fill="#fff" font-family="Inter" font-weight="900" font-size="11">THIS IS THE</text><rect x="74" y="88" width="72" height="16" rx="4" fill="#facc15"/><text x="82" y="100" fill="#111" font-family="Inter" font-weight="900" font-size="11">MOMENT</text></svg>`,
  transform: `<svg viewBox="0 0 220 120"><g fill="#1c1a2b" stroke="#3a3556"><rect x="18" y="40" width="44" height="40" rx="10"/><rect x="88" y="40" width="44" height="40" rx="10"/><rect x="158" y="40" width="44" height="40" rx="10" stroke="#a855f7"/></g><path d="M64 60h22M134 60h22" stroke="#a855f7" stroke-width="2" stroke-dasharray="4 3"/><circle cx="40" cy="60" r="7" fill="#7c3aed"/><rect x="101" y="53" width="18" height="14" rx="3" fill="#7c3aed"/><path d="M172 60l6 6 10-12" stroke="#c084fc" stroke-width="3" fill="none"/></svg>`,
  tools: `<svg viewBox="0 0 220 120"><g fill="#1c1a2b" stroke="#3a3556">${[0, 1, 2, 3, 4, 5].map((i) => `<rect x="${36 + (i % 3) * 52}" y="${18 + Math.floor(i / 3) * 46}" width="44" height="38" rx="10"/>`).join('')}</g><g fill="#10b981"><circle cx="58" cy="37" r="7"/><rect x="102" y="31" width="16" height="12" rx="3"/><path d="M154 30l8 14h-16z"/><rect x="50" y="78" width="16" height="4" rx="2"/><rect x="50" y="86" width="10" height="4" rx="2"/><circle cx="110" cy="83" r="7" fill="none" stroke="#10b981" stroke-width="3"/><path d="M152 76l10 10M162 76l-10 10" stroke="#10b981" stroke-width="3"/></g></svg>`,
};

let root;
export default {
  async mount(r) { root = r; render(); },
  refresh() { if (root && root.isConnected) renderWork(); },
};

function greeting() { const hr = new Date().getHours(); return hr < 5 ? 'Working late' : hr < 12 ? 'Good morning' : hr < 17 ? 'Good afternoon' : 'Good evening'; }
async function render() {
  const NAV = window.__NAV || [];
  const date = new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
  const cards = NAV.filter((n) => !n.hidden && n.id !== 'home');
  const blurbs = {
    'ai-video': ['Write or paste a script. JinnCreator plans the scenes, builds motion visuals or uses your footage, adds music and captions.', 'Script → scenes → export'],
    'ai-clips': ['Drop a podcast or a long talk. The strongest moments are found from the sound and the picture and reframed vertical.', 'Finds 3–10 clips'],
    'ai-voice': ['Type a script and hear it read in a natural voice. Claude can rewrite it for pace and punch first.', 'Voices in 30+ languages'],
    'ai-dub': ['Translate dialogue into 30 languages, or have Claude watch the video and write a timed narration.', 'Dub, explain or recap'],
    editor: ['Trim, split, reorder, grade and title clips on a timeline, or tell the AI director what to change.', 'Exports up to 4K'],
    record: ['Record your screen or one window, add your camera as a bubble and your microphone.', 'Runs in your browser'],
    captions: ['Speech to styled captions: word-timed, 14 looks, Hindi in Devanagari or Roman, SRT out.', 'Burn in or export subtitles'],
    transform: ['Run one video or a whole batch through a stack of stages — silence cut, reframe, grade, loudness.', 'Ready-made recipes'],
    tools: ['Resize, compress, convert, extract audio, clean a voice, match loudness, remove a watermark and more.', '13 tools'],
  };
  root.innerHTML = `
  <section class="panel hero">
    <div style="position:relative">
      <div class="date">${esc(date)} <span class="badge ac">${icon('chip')} Runs in your browser</span></div>
      <h1><span class="l1">${greeting()}.</span>What will you make today?</h1>
      <p class="mute" style="margin-top:12px;max-width:58ch">Nine ways from an idea to a finished video: write a script, cut shorts from a long recording, give it a voice, dub it, edit on a timeline, record your screen or caption it.</p>
      <button class="searchbar" id="hs">${icon('search')}<span class="sp">Search for a tool, a page or an action…</span><span class="kbd">Ctrl K</span></button>
      <div class="row" style="margin-top:16px" id="last"></div>
    </div>
    <div class="statcard" style="position:relative">
      <div class="row between"><h3>Your studio</h3><span class="badge ok"><span class="dot"></span> Private</span></div>
      <p class="small mute" style="margin-top:6px">Your files stay in this browser. Video and audio are processed on this device; only text and still frames you send to Claude leave it.</p>
      <div style="margin-top:16px" class="row between small"><span class="mute">Library storage</span><b id="stUse">—</b></div>
      <div class="meter" style="margin-top:8px"><i id="stBar" style="width:0"></i></div>
      <div class="cap-list" id="caps"></div>
    </div>
  </section>

  <div class="sec"><div><h2>Start creating</h2><p>Pick where to begin. Each one opens ready to use.</p></div></div>
  <div class="grid g3">${cards.map((n) => `<a class="panel tcard tilt" href="#${n.id}" style="--tint:${n.tint}"><div class="art">${ART[n.id] || ''}</div><div class="bd"><div class="t"><span class="ti">${icon(n.icon)}</span><h3>${esc(n.label)}</h3></div><p>${esc(blurbs[n.id][0])}</p><div class="ft"><span>${esc(blurbs[n.id][1])}</span><span class="btn sm">Open ${icon('arrow')}</span></div></div></a>`).join('')}</div>

  <div class="sec"><div><h2>Your work</h2><p>Recent files you added, recorded or exported.</p></div><button class="btn sm" id="openLib">${icon('folder')} Open library</button></div>
  <div class="panel" id="work"></div>

  <div class="sec"><div><h2>Why it works this way</h2><p>Built for speed and privacy.</p></div></div>
  <div class="grid g4">
    ${[['chip', 'Processed on your device', 'Cutting, grading, captions, audio cleanup and exports run in your browser — no upload queue.'], ['spark', 'Claude where it helps', 'Scripts, storyboards, translations, clip titles and edit plans come from Claude, on request.'], ['cc', 'Hindi and English first', 'Captions in Devanagari or Roman Hinglish, dubbing into 30 languages.'], ['tools', 'One app, every step', 'Write, find footage, cut shorts, edit, caption and export without switching apps.']].map(([i, t, d]) => `<div class="panel flat"><span class="mini" style="padding:0;background:none;box-shadow:none;cursor:default"><span class="ti">${icon(i)}</span><span><b>${t}</b><small>${d}</small></span></span></div>`).join('')}
  </div>`;
  root.querySelector('#hs').onclick = openPalette;
  root.querySelector('#openLib').onclick = () => go('tools', 'library');
  bindTilt(root);
  renderWork(); renderCaps();
}
async function renderWork() {
  const w = root.querySelector('#work'); if (!w) return;
  const items = (await lib.all()).slice(0, 12);
  const proj = lsGet('jc.editor.project', null);
  const last = root.querySelector('#last');
  if (last) last.innerHTML = proj && proj.clips?.length ? `<button class="btn" id="resume">${icon('editor')} Resume editor project · ${proj.clips.length} clip${proj.clips.length > 1 ? 's' : ''}</button>` : `<span class="small dim">Press <span class="kbd">0</span> anywhere to come back here.</span>`;
  const rb = root.querySelector('#resume'); if (rb) rb.onclick = () => go('editor');
  w.innerHTML = items.length ? `<div class="thumbs">${items.map(thumbHTML).join('')}</div>` : `<div class="empty">${icon('folder')}<b>Nothing yet</b><span>Files you add, record or export land here and stay in this browser.</span></div>`;
  w.querySelectorAll('.thumb').forEach((t) => t.onclick = () => go('tools', 'library'));
  try {
    const e = await navigator.storage.estimate(); const used = items.length ? (await lib.all()).reduce((a, i) => a + (i.size || 0), 0) : 0;
    root.querySelector('#stUse').textContent = fmtBytes(used) + (e.quota ? ' of ' + fmtBytes(e.quota) : '');
    root.querySelector('#stBar').style.width = Math.max(1, Math.min(100, used / (e.quota || 1) * 100)) + '%';
  } catch { root.querySelector('#stUse').textContent = 'Unknown'; }
}
async function renderCaps() {
  const el = root.querySelector('#caps'); if (!el) return;
  const rows = [
    ['Video export', !!window.MediaRecorder], ['Audio engine', !!window.OfflineAudioContext],
    ['Screen capture', !!navigator.mediaDevices?.getDisplayMedia && !inClaude()], ['Microphone', !!navigator.mediaDevices?.getUserMedia && !inClaude()],
  ];
  const paint = (extra = []) => { el.innerHTML = [...rows, ...extra].map(([l, ok]) => `<div><span class="${ok ? 'ok' : 'no'}">${icon(ok ? 'check' : 'x')}</span>${esc(l)}</div>`).join(''); };
  paint([['Claude AI', '…'], ['Saving files', '…']].map(([l]) => [l, false]));
  const [s, d] = await Promise.all([cap('sample'), cap('downloads')]);
  paint([['Claude AI', !!s], ['Saving files', !!d || !inClaude()]]);
}
