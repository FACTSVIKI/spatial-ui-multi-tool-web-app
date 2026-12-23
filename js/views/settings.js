import { esc, icon, settings, saveSettings, DEFAULTS, ACCENTS, seg, bindSeg, tog, lib, fmtBytes, confirmBox, toast, cap, inClaude, lsSet } from '../core.js';
import { CAPTION_STYLES, pickMime } from '../media.js';

let root;
const SECTIONS = [['export', 'Export', 'up'], ['captions', 'Captions', 'cc'], ['audio', 'Audio', 'voice'], ['ai', 'AI (Claude)', 'spark'], ['appearance', 'Appearance', 'image'], ['notify', 'Notifications', 'info'], ['storage', 'Storage', 'folder'], ['privacy', 'Privacy', 'check']];
export default { async mount(r) { root = r; render(); } };
function row(title, sub, ctl) { return `<div class="setrow"><div><b>${title}</b>${sub ? `<small>${sub}</small>` : ''}</div><div style="flex:none;max-width:60%">${ctl}</div></div>`; }
function render() {
  const s = settings, mime = pickMime();
  root.innerHTML = `<div class="vh"><div><div class="eyebrow">Preferences</div><h1>Settings</h1><p>Defaults for every tool. Nothing you have already made is affected. Changes save as you go.</p></div><button class="btn" id="reset">Restore defaults</button></div>
  <div class="split" style="grid-template-columns:220px minmax(0,1fr)"><nav class="setnav sticky panel" style="padding:8px">${SECTIONS.map(([k, l, i]) => `<a href="#preferences" data-go="${k}">${icon(i)} ${l}</a>`).join('')}</nav>
  <div class="stack">
    <section class="panel" id="s-export"><h2>Export defaults</h2><p class="small mute" style="margin:4px 0 8px">What every new export starts with. Any tool can still override these.</p>
      ${row('File format', `MP4 plays everywhere; WebM is the web's open format. This browser writes <b>${mime.ext.toUpperCase()}</b> when set to Best.`, seg('exportFormat', [['auto', 'Best'], ['mp4', 'MP4 · H.264'], ['webm', 'WebM · VP9']], s.exportFormat))}
      ${row('Resolution', '1080p is right for YouTube, Reels and Shorts. 4K takes far longer and is never upscaled from a smaller source.', seg('resolution', [['720', '720p'], ['1080', '1080p'], ['1440', '1440p'], ['2160', '4K']], s.resolution))}
      ${row('Frame rate', '24 or 30 suits talking heads and social video; 60 is for gameplay and fast motion and makes a bigger file.', seg('fps', [['24', '24'], ['30', '30'], ['60', '60']], s.fps))}
      ${row('Quality', 'How many bits each second of video gets.', seg('quality', [['small', 'Smaller file'], ['balanced', 'Balanced'], ['studio', 'Studio']], s.quality))}</section>
    <section class="panel" id="s-captions"><h2>Captions</h2>
      ${row('Default look', '', `<select data-sel="captionStyle">${CAPTION_STYLES.map((c) => `<option value="${c.id}" ${c.id === s.captionStyle ? 'selected' : ''}>${c.name}</option>`).join('')}</select>`)}
      ${row('Where on screen', '', seg('captionPos', [['top', 'Top'], ['middle', 'Middle'], ['bottom', 'Bottom']], s.captionPos))}
      ${row('Font', 'Every font here writes Hindi as well as English.', `<select data-sel="captionFont">${['Plus Jakarta Sans', 'Inter', 'Noto Sans Devanagari'].map((f) => `<option ${f === s.captionFont ? 'selected' : ''}>${f}</option>`).join('')}</select>`)}</section>
    <section class="panel" id="s-audio"><h2>Audio</h2>
      ${row('Audio file format', 'MP3 is small and plays anywhere; WAV loses nothing but is about ten times larger.', seg('audioFormat', [['mp3', 'MP3'], ['wav', 'WAV']], s.audioFormat))}
      ${row('Loudness to aim for', '−14 LUFS matches YouTube, Instagram and Spotify; −16 suits podcasts; −23 is the television standard.', seg('loudness', [['-14', '−14'], ['-16', '−16'], ['-23', '−23']], s.loudness))}
      ${row('Background noise removal', 'How hard Clean Voice works by default. Strong can thin a voice — listen before you keep it.', seg('noise', [['light', 'Light'], ['balanced', 'Balanced'], ['strong', 'Strong']], s.noise))}</section>
    <section class="panel" id="s-ai"><h2>AI (Claude)</h2><p class="small mute" style="margin:4px 0 8px">Scripts, storyboards, translations, clip titles and edit plans. <span id="aiState"></span></p>
      ${row('Use AI features', 'Off hides nothing but every AI button will tell you it is off.', tog('aiEnabled', s.aiEnabled))}
      ${row('Thinking depth', 'Quick is fastest; Complex is best for long scripts and translations.', seg('aiTier', [['quick', 'Quick'], ['default', 'Standard'], ['complex', 'Complex']], s.aiTier))}
      ${row('Narration voice', 'Default voice in AI Voice and previews.', `<select data-sel="voiceName">${['buttery', 'airy', 'glassy', 'rounded'].map((v) => `<option ${v === s.voiceName ? 'selected' : ''}>${v}</option>`).join('')}</select>`)}</section>
    <section class="panel" id="s-appearance"><h2>Appearance</h2><p class="small mute" style="margin:4px 0 8px">Every change applies straight away.</p>
      ${row('Accent colour', 'Used for buttons, selections and progress.', `<div class="swatches">${Object.entries(ACCENTS).map(([k, [c]]) => `<button data-acc="${k}" class="${k === s.accent ? 'on' : ''}"><i style="background:${c}"></i>${k[0].toUpperCase() + k.slice(1)}</button>`).join('')}</div>`)}
      ${row('Spacing', 'Tight fits more on screen; Roomy makes controls easier to hit.', seg('space', [['tight', 'Tight'], ['comfortable', 'Comfortable'], ['roomy', 'Roomy']], s.space))}
      ${row('Text size', '', seg('text', [['small', 'Small'], ['normal', 'Normal'], ['large', 'Large']], s.text))}
      ${row('Depth & motion', 'Floating panels tilt and the background moves with the pointer.', seg('motion', [['on', 'On'], ['off', 'Still']], s.motion))}
      ${row('Explain controls on hover', 'Short notes when you point at a control.', tog('hoverTips', s.hoverTips))}</section>
    <section class="panel" id="s-notify"><h2>Notifications</h2>${row('Play a sound when a job finishes', 'Useful for long exports you walked away from.', tog('notifySound', s.notifySound))}</section>
    <section class="panel" id="s-storage"><h2>Storage</h2><p class="small mute" style="margin:4px 0 8px">Your library lives in this browser.</p><div class="grid g3" id="stg" style="margin:10px 0"></div>
      <div class="row"><button class="btn" id="clrMade">Remove exports and recordings</button><button class="btn danger" id="clrAll">${icon('trash')} Empty the whole library</button><button class="btn ghost" id="clrHist">Clear Transform history</button></div></section>
    <section class="panel" id="s-privacy"><h2>Privacy and your data</h2>
      <div class="list small" style="margin-top:10px"><div class="li">${icon('check')}<span>Video and audio are decoded, edited and encoded on this device. Nothing is uploaded by the app.</span></div><div class="li">${icon('check')}<span>When you press an AI button, the text you see (and, for clip titles and video narration, a few still frames) is sent to Claude to answer. Nothing else.</span></div><div class="li">${icon('check')}<span>Settings, projects and narrations are kept in this browser's storage. Clearing site data removes them.</span></div></div>
      <p class="small dim" style="margin-top:12px">JinnCreator Studio web · ${inClaude() ? 'running inside Claude' : 'running in a browser tab'}</p></section>
  </div></div>`;
  bindSeg(root, (k, v) => saveSettings({ [k]: ['fps', 'loudness'].includes(k) ? +v : v }));
  root.querySelectorAll('[data-tog]').forEach((x) => x.onchange = () => saveSettings({ [x.dataset.tog]: x.checked }));
  root.querySelectorAll('[data-sel]').forEach((x) => x.onchange = () => saveSettings({ [x.dataset.sel]: x.value }));
  root.querySelectorAll('[data-acc]').forEach((b) => b.onclick = () => { saveSettings({ accent: b.dataset.acc }); root.querySelectorAll('[data-acc]').forEach((x) => x.classList.toggle('on', x === b)); });
  root.querySelectorAll('[data-go]').forEach((a) => a.onclick = (e) => { e.preventDefault(); root.querySelector('#s-' + a.dataset.go).scrollIntoView({ behavior: 'smooth', block: 'start' }); root.querySelectorAll('[data-go]').forEach((x) => x.classList.toggle('on', x === a)); });
  root.querySelector('#reset').onclick = async () => { if (await confirmBox('Restore defaults?', 'Every setting goes back to how it started. Your files are not touched.', 'Restore')) { saveSettings({ ...DEFAULTS }); render(); toast('Defaults restored', 'ok'); } };
  root.querySelector('#clrMade').onclick = async () => { if (await confirmBox('Remove everything you made?', 'Exports, recordings and generated music are removed from this browser. Files you added stay.', 'Remove', true)) { for (const it of await lib.all()) if (it.source !== 'upload') await lib.del(it.id); stats(); } };
  root.querySelector('#clrAll').onclick = async () => { if (await confirmBox('Empty the whole library?', 'Every file in this browser\'s library is removed. This cannot be undone.', 'Empty library', true)) { await lib.clear(); stats(); } };
  root.querySelector('#clrHist').onclick = () => { lsSet('jc.transform.history', []); toast('Transform history cleared', 'ok'); };
  stats();
  cap('sample').then((x) => { const e = root.querySelector('#aiState'); if (e) e.textContent = x ? 'Claude is connected.' : 'Claude is not available in this view — open the app inside Claude to use them.'; });
}
async function stats() {
  const all = await lib.all(), sum = (f) => all.filter(f).reduce((a, i) => a + (i.size || 0), 0);
  let est = {}; try { est = await navigator.storage.estimate(); } catch {}
  const el = root.querySelector('#stg'); if (!el) return;
  el.innerHTML = [['Added by you', sum((i) => i.source === 'upload'), all.filter((i) => i.source === 'upload').length], ['Made here', sum((i) => i.source !== 'upload'), all.filter((i) => i.source !== 'upload').length], ['Browser allows', est.quota || 0, null]].map(([l, b, n]) => `<div class="panel flat"><span class="small mute">${l}</span><h2 style="margin-top:4px">${fmtBytes(b)}</h2>${n != null ? `<span class="small dim">${n} file${n === 1 ? '' : 's'}</span>` : ''}</div>`).join('');
}
void esc;
