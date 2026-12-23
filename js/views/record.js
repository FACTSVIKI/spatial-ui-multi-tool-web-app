import { esc, icon, toast, lib, urlOf, saveFile, chime, fmtTime, go, tog, seg, bindSeg, thumbHTML, inClaude, sleep } from '../core.js';
import { pickMime } from '../media.js';

let root, st = { mic: true, sys: true, cam: false, countdown: 3, fps: 30, bubble: 'br' }, live = null;
export default {
  async mount(r) { root = r; render(); },
  unmount() { stopAll(); },
};
function stopAll() { if (live) { try { live.rec && live.rec.state !== 'inactive' && live.rec.stop(); } catch {} live.streams.forEach((s) => s.getTracks().forEach((t) => t.stop())); cancelAnimationFrame(live.raf); clearInterval(live.timer); live.ac && live.ac.close(); live = null; } }
function render() {
  const can = !!navigator.mediaDevices?.getDisplayMedia;
  root.innerHTML = `<div class="vh"><div><div class="eyebrow">Record Studio</div><h1>Record your screen, then polish it</h1><p>Record a screen, window or tab with your microphone and camera bubble. Each take lands in your library ready for the Editor or Captions.</p></div><div class="steps" style="padding:0"><span class="step on"><i>1</i>Record</span><span class="step"><i>2</i>Edit</span><span class="step"><i>3</i>Export</span></div></div>
  ${!can || inClaude() ? `<div class="note warn" style="margin-bottom:16px">${icon('info')}<span>${inClaude() ? 'This view runs inside Claude, which does not give pages access to screen capture, the camera or the microphone. Open the app in a normal browser tab (Chrome, Edge or Firefox on a computer) to record. You can still import recordings you made elsewhere.' : 'This browser cannot capture the screen. Use Chrome, Edge or Firefox on a computer.'}</span></div>` : ''}
  <div class="split">
    <div class="stack"><div class="panel"><div class="screen tall" id="scr" style="min-height:320px"><canvas id="cv" style="display:none"></canvas><div class="empty" id="ph">${icon('record')}<b>Nothing is being captured</b><span>Choose what to record on the right, then press Start recording.</span></div></div>
      <div class="transport"><button class="btn pri lg" id="go" style="--ac:#dc2626;--ac2:#ef4444">${icon('record')} Start recording</button><span class="row small mute" id="stat"></span><span class="sp"></span><span class="badge">${st.countdown}s countdown</span><span class="badge">${st.mic ? 'Microphone on' : 'Microphone off'}</span><span class="badge">${st.fps} fps</span></div>
      <div class="vu" style="margin-top:10px"><i id="vu"></i></div></div>
      <div class="panel"><div class="ph"><div><h3>Your recordings</h3><p>Each take opens in the Editor with everything you change saved as you go.</p></div><label class="btn sm">${icon('up')} Import a recording<input type="file" accept="video/*" hidden id="imp"></label></div><div class="thumbs" id="recs"></div></div></div>
    <div class="stack sticky">
      <div class="panel"><h3>What to record</h3><p class="small mute" style="margin:4px 0 12px">Your browser asks which screen, window or tab when you start.</p>
        <div class="setrow"><div><b>Microphone</b><small>Your voice, recorded with the screen.</small></div>${tog('mic', st.mic)}</div>
        <div class="setrow"><div><b>System / tab audio</b><small>What your computer plays, where the browser allows it.</small></div>${tog('sys', st.sys)}</div>
        <div class="setrow"><div><b>Show my camera</b><small>Recorded as a round bubble in a corner.</small></div>${tog('cam', st.cam)}</div>
        <div class="setrow"><div><b>Bubble corner</b></div>${seg('bubble', [['tl', '↖'], ['tr', '↗'], ['bl', '↙'], ['br', '↘']], st.bubble)}</div>
        <div class="setrow"><div><b>Countdown</b></div>${seg('countdown', [['0', 'Off'], ['3', '3 s'], ['5', '5 s']], st.countdown)}</div>
        <div class="setrow"><div><b>Frame rate</b></div>${seg('fps', [['30', '30'], ['60', '60']], st.fps)}</div></div>
    </div></div>`;
  root.querySelectorAll('[data-tog]').forEach((x) => x.onchange = () => { st[x.dataset.tog] = x.checked; });
  bindSeg(root, (k, v) => { st[k] = k === 'bubble' ? v : +v; });
  root.querySelector('#go').onclick = () => live ? finish() : start();
  root.querySelector('#imp').onchange = async (e) => { const f = e.target.files[0]; if (f) { await lib.add(f, { source: 'recording' }); paintRecs(); } };
  paintRecs();
}
async function paintRecs() {
  const r = root.querySelector('#recs'); if (!r) return;
  const items = (await lib.all()).filter((i) => i.source === 'recording');
  r.innerHTML = items.length ? items.map(thumbHTML).join('') : `<div class="empty" style="grid-column:1/-1">${icon('record')}Your recordings will appear here</div>`;
  r.querySelectorAll('.thumb').forEach((t) => t.onclick = async () => {
    const it = await lib.get(t.dataset.id); const { dialog } = await import('../core.js');
    const d = dialog({ title: it.name, size: 'md', body: `<div class="screen"><video controls playsinline src="${urlOf(it)}"></video></div>`, foot: `<button class="btn" data-cc>${icon('cc')} Caption it</button><button class="btn" data-dl>${icon('down')} Save</button><button class="btn pri" data-ed>${icon('editor')} Open in Editor</button>` });
    d.foot.querySelector('[data-ed]').onclick = () => { d.close(); go('editor', { add: it.id }); };
    d.foot.querySelector('[data-cc]').onclick = () => { d.close(); go('captions', { id: it.id }); };
    d.foot.querySelector('[data-dl]').onclick = () => saveFile(it.blob, it.name);
  });
}
async function start() {
  if (!navigator.mediaDevices?.getDisplayMedia) return toast('Screen capture is not available in this view', 'err');
  let screen, mic, cam;
  try { screen = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: st.fps }, audio: st.sys }); }
  catch (e) { return toast(e.name === 'NotAllowedError' ? 'Screen capture was not allowed' : 'Screen capture is not available here', 'err'); }
  if (st.mic) try { mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); } catch { toast('Microphone not available — recording without it'); }
  if (st.cam) try { cam = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 640 } }); } catch { toast('Camera not available — recording without it'); }
  const streams = [screen, mic, cam].filter(Boolean);
  const sv = document.createElement('video'); sv.srcObject = screen; sv.muted = true; await sv.play();
  const cv2 = cam ? Object.assign(document.createElement('video'), { srcObject: cam, muted: true }) : null; if (cv2) await cv2.play();
  const s = screen.getVideoTracks()[0].getSettings(), W = (s.width || 1920) - ((s.width || 1920) % 2), H = (s.height || 1080) - ((s.height || 1080) % 2);
  const cv = root.querySelector('#cv'); cv.width = W; cv.height = H; cv.style.display = 'block'; root.querySelector('#ph').style.display = 'none';
  const ctx = cv.getContext('2d');
  const ac = new AudioContext(), dest = ac.createMediaStreamDestination(), an = ac.createAnalyser(); an.fftSize = 512;
  [screen, mic].forEach((m) => { if (m && m.getAudioTracks().length) { const src = ac.createMediaStreamSource(m); src.connect(dest); src.connect(an); } });
  live = { streams, ac, rec: null, chunks: [], t0: 0 };
  const draw = () => {
    ctx.drawImage(sv, 0, 0, W, H);
    if (cv2) { const r = Math.min(W, H) * 0.14, m = r * 0.3, x = st.bubble.includes('l') ? m + r : W - m - r, y = st.bubble.includes('t') ? m + r : H - m - r; ctx.save(); ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.closePath(); ctx.clip(); const cw = cv2.videoWidth, ch = cv2.videoHeight, sc = Math.max(2 * r / cw, 2 * r / ch); ctx.translate(x, y); ctx.scale(-1, 1); ctx.drawImage(cv2, -cw * sc / 2, -ch * sc / 2, cw * sc, ch * sc); ctx.restore(); ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.lineWidth = r * 0.06; ctx.strokeStyle = '#fff'; ctx.stroke(); }
    const d = new Uint8Array(an.frequencyBinCount); an.getByteTimeDomainData(d); let pk = 0; for (const v of d) pk = Math.max(pk, Math.abs(v - 128)); const vu = root.querySelector('#vu'); if (vu) vu.style.width = Math.min(100, pk / 128 * 160) + '%';
    if (live) live.raf = requestAnimationFrame(draw);
  };
  draw();
  screen.getVideoTracks()[0].onended = () => live && finish();
  const go = root.querySelector('#go'), stat = root.querySelector('#stat');
  for (let n = st.countdown; n > 0; n--) { go.textContent = 'Starting in ' + n + '…'; await sleep(1000); if (!live) return; }
  const { mime, ext } = pickMime();
  const rec = new MediaRecorder(new MediaStream([...cv.captureStream(st.fps).getVideoTracks(), ...dest.stream.getAudioTracks()]), { mimeType: mime || undefined, videoBitsPerSecond: 8e6 });
  live.rec = rec; live.ext = ext; rec.ondataavailable = (e) => e.data.size && live?.chunks.push(e.data); rec.start(1000); live.t0 = Date.now();
  go.innerHTML = `${icon('x')} Stop recording`; stat.innerHTML = `<span class="recdot"></span><span id="el">0:00</span>`;
  live.timer = setInterval(() => { const el = root.querySelector('#el'); if (el && live) el.textContent = fmtTime((Date.now() - live.t0) / 1000); }, 500);
}
async function finish() {
  if (!live) return; const L = live;
  if (!L.rec) { stopAll(); render(); return; }
  await new Promise((res) => { L.rec.onstop = res; L.rec.stop(); });
  const blob = new Blob(L.chunks, { type: L.rec.mimeType.split(';')[0] || 'video/webm' });
  stopAll();
  const name = 'Recording ' + new Date().toLocaleString().replace(/[/:]/g, '-') + '.' + (L.ext || 'webm');
  await lib.add(new File([blob], name, { type: blob.type }), { source: 'recording' });
  chime(); toast('Recording saved to your library', 'ok'); render();
}
void esc;
