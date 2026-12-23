// Media engine: audio decode/encode/analysis, timeline renderer (preview + export), captions, music generator.
import { urlOf, settings, clamp, sleep } from './core.js';

// ---------------- audio ----------------
let _ac;
export function actx() { if (!_ac || _ac.state === 'closed') _ac = new AudioContext(); return _ac; }

export async function decodeAudio(blob) {
  const buf = await blob.arrayBuffer();
  try { return await actx().decodeAudioData(buf); }
  catch { throw new Error('No readable audio track in this file.'); }
}
export function bufferFrom(channels, sr) {
  const b = new AudioBuffer({ numberOfChannels: channels.length, length: channels[0].length, sampleRate: sr });
  channels.forEach((c, i) => b.copyToChannel(c, i));
  return b;
}
export function encodeWAV(buffer, bits = 16) {
  const ch = buffer.numberOfChannels, sr = buffer.sampleRate, n = buffer.length, bps = bits / 8;
  const ab = new ArrayBuffer(44 + n * ch * bps), v = new DataView(ab);
  const ws = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  ws(0, 'RIFF'); v.setUint32(4, 36 + n * ch * bps, true); ws(8, 'WAVE'); ws(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true);
  v.setUint16(22, ch, true); v.setUint32(24, sr, true); v.setUint32(28, sr * ch * bps, true); v.setUint16(32, ch * bps, true); v.setUint16(34, bits, true);
  ws(36, 'data'); v.setUint32(40, n * ch * bps, true);
  const data = []; for (let c = 0; c < ch; c++) data.push(buffer.getChannelData(c));
  let o = 44;
  for (let i = 0; i < n; i++) for (let c = 0; c < ch; c++) {
    const s = clamp(data[c][i], -1, 1);
    if (bits === 24) { const x = Math.round(s * 8388607); v.setUint8(o, x & 255); v.setUint8(o + 1, (x >> 8) & 255); v.setUint8(o + 2, (x >> 16) & 255); o += 3; }
    else { v.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7fff, true); o += 2; }
  }
  return new Blob([ab], { type: 'audio/wav' });
}
let lameP;
function loadLame() {
  if (window.lamejs) return Promise.resolve(window.lamejs);
  if (!lameP) lameP = new Promise((res, rej) => {
    const s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/lamejs/1.2.1/lame.min.js';
    s.onload = () => res(window.lamejs); s.onerror = () => { lameP = null; rej(new Error('MP3 encoder could not load')); }; document.head.appendChild(s);
  });
  return lameP;
}
export async function encodeMP3(buffer, kbps = 192, onP) {
  const lame = await loadLame();
  let b = buffer; if (![32000, 44100, 48000].includes(b.sampleRate)) b = await resample(b, 44100);
  const ch = Math.min(2, b.numberOfChannels), enc = new lame.Mp3Encoder(ch, b.sampleRate, kbps);
  const conv = (f) => { const o = new Int16Array(f.length); for (let i = 0; i < f.length; i++) { const s = clamp(f[i], -1, 1); o[i] = s < 0 ? s * 0x8000 : s * 0x7fff; } return o; };
  const L = conv(b.getChannelData(0)), R = ch > 1 ? conv(b.getChannelData(1)) : null;
  const out = [], step = 1152 * 40;
  for (let i = 0; i < L.length; i += step) {
    const l = L.subarray(i, i + step), r = R ? R.subarray(i, i + step) : null;
    const m = r ? enc.encodeBuffer(l, r) : enc.encodeBuffer(l); if (m.length) out.push(new Uint8Array(m));
    if (onP && (i / step) % 20 === 0) { onP(i / L.length); await sleep(0); }
  }
  const e = enc.flush(); if (e.length) out.push(new Uint8Array(e));
  return new Blob(out, { type: 'audio/mpeg' });
}
export async function resample(buffer, sr) {
  const oc = new OfflineAudioContext(buffer.numberOfChannels, Math.ceil(buffer.duration * sr), sr);
  const s = oc.createBufferSource(); s.buffer = buffer; s.connect(oc.destination); s.start(); return oc.startRendering();
}
// export audio in the user's chosen format; returns {blob, ext}
export async function exportAudio(buffer, fmt = settings.audioFormat, onP) {
  if (fmt === 'wav') return { blob: encodeWAV(buffer), ext: 'wav' };
  try { return { blob: await encodeMP3(buffer, 192, onP), ext: 'mp3' }; }
  catch { return { blob: encodeWAV(buffer), ext: 'wav' }; }
}

// RMS envelope, window in seconds
export function envelope(buffer, win = 0.05) {
  const sr = buffer.sampleRate, n = Math.floor(buffer.length / (sr * win)), size = Math.floor(sr * win), out = new Float32Array(n);
  const chs = []; for (let c = 0; c < buffer.numberOfChannels; c++) chs.push(buffer.getChannelData(c));
  for (let i = 0; i < n; i++) {
    let s = 0; const o = i * size;
    for (let j = 0; j < size; j += 2) { let v = 0; for (const c of chs) v += c[o + j]; v /= chs.length; s += v * v; }
    out[i] = Math.sqrt(s / (size / 2));
  }
  return out;
}
export function percentile(arr, p) { const a = Float32Array.from(arr).sort(); return a[Math.floor(clamp(p, 0, 1) * (a.length - 1))] || 0; }
// Speech/sound activity segments [{start,end}]
export function activity(buffer, { win = 0.05, minGap = 0.35, minLen = 0.25, sens = 1 } = {}) {
  const env = envelope(buffer, win), floor = percentile(env, 0.15), peak = percentile(env, 0.95);
  const th = floor + (peak - floor) * 0.18 / sens;
  const segs = []; let st = -1, lastOn = -1;
  for (let i = 0; i < env.length; i++) {
    if (env[i] > th) { if (st < 0) st = i; lastOn = i; }
    else if (st >= 0 && (i - lastOn) * win > minGap) { if ((lastOn - st + 1) * win >= minLen) segs.push({ start: st * win, end: (lastOn + 1) * win }); st = -1; }
  }
  if (st >= 0 && (lastOn - st + 1) * win >= minLen) segs.push({ start: st * win, end: (lastOn + 1) * win });
  return segs;
}
export function drawWave(canvas, buffer, { color = '#8b5cf6', env } = {}) {
  const dpr = devicePixelRatio || 1, W = canvas.clientWidth * dpr, H = canvas.clientHeight * dpr;
  canvas.width = W; canvas.height = H; const c = canvas.getContext('2d'); c.clearRect(0, 0, W, H);
  const e = env || envelope(buffer, Math.max(0.01, buffer.duration / 1500)); const mx = Math.max(...e, 1e-6);
  c.fillStyle = color;
  for (let x = 0; x < W; x++) { const v = e[Math.floor(x / W * e.length)] / mx; const hh = Math.max(1, v * H * 0.9); c.fillRect(x, (H - hh) / 2, 1, hh); }
}

// Integrated loudness (approx. BS.1770 with K-weighting + gating), in LUFS
export async function measureLUFS(buffer) {
  const sr = buffer.sampleRate, oc = new OfflineAudioContext(buffer.numberOfChannels, buffer.length, sr);
  const s = oc.createBufferSource(); s.buffer = buffer;
  const hs = oc.createBiquadFilter(); hs.type = 'highshelf'; hs.frequency.value = 1681; hs.gain.value = 4;
  const hp = oc.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 38; hp.Q.value = 0.5;
  s.connect(hs).connect(hp).connect(oc.destination); s.start();
  const k = await oc.startRendering();
  const blk = Math.floor(sr * 0.4), hop = Math.floor(sr * 0.1), chs = []; for (let c = 0; c < k.numberOfChannels; c++) chs.push(k.getChannelData(c));
  const ms = [];
  for (let i = 0; i + blk <= k.length; i += hop) { let z = 0; for (const c of chs) { let a = 0; for (let j = i; j < i + blk; j += 4) a += c[j] * c[j]; z += a / (blk / 4); } ms.push(z); }
  const L = (z) => -0.691 + 10 * Math.log10(z || 1e-12);
  let g = ms.filter((z) => L(z) > -70); if (!g.length) return -70;
  const rel = L(g.reduce((a, b) => a + b, 0) / g.length) - 10;
  g = g.filter((z) => L(z) > rel); if (!g.length) return -70;
  return L(g.reduce((a, b) => a + b, 0) / g.length);
}
export function peakOf(buffer) { let p = 0; for (let c = 0; c < buffer.numberOfChannels; c++) { const d = buffer.getChannelData(c); for (let i = 0; i < d.length; i++) { const a = Math.abs(d[i]); if (a > p) p = a; } } return p; }
export function applyGain(buffer, gain, limit = 0.98) {
  const out = []; for (let c = 0; c < buffer.numberOfChannels; c++) { const d = buffer.getChannelData(c), o = new Float32Array(d.length); for (let i = 0; i < d.length; i++) { let v = d[i] * gain; if (Math.abs(v) > limit) v = Math.sign(v) * (limit + (1 - limit) * Math.tanh((Math.abs(v) - limit) / (1 - limit))); o[i] = v; } out.push(o); }
  return bufferFrom(out, buffer.sampleRate);
}

// Voice cleanup: filters in an offline graph + spectral-free downward expander
export async function cleanVoice(buffer, { strength = 'balanced', hum = 50 } = {}) {
  const st = { light: 0.5, balanced: 1, strong: 1.6 }[strength] || 1;
  const sr = buffer.sampleRate, oc = new OfflineAudioContext(buffer.numberOfChannels, buffer.length, sr);
  const s = oc.createBufferSource(); s.buffer = buffer; let node = s;
  const add = (n) => { node.connect(n); node = n; };
  const hp = oc.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 70 + 30 * st; add(hp);
  if (hum) for (const m of [1, 2, 3]) { const n = oc.createBiquadFilter(); n.type = 'notch'; n.frequency.value = hum * m; n.Q.value = 18; add(n); }
  const mud = oc.createBiquadFilter(); mud.type = 'peaking'; mud.frequency.value = 300; mud.Q.value = 1; mud.gain.value = -2 * st; add(mud);
  const pres = oc.createBiquadFilter(); pres.type = 'peaking'; pres.frequency.value = 3200; pres.Q.value = 0.9; pres.gain.value = 2.5 * st; add(pres);
  const hiss = oc.createBiquadFilter(); hiss.type = 'lowpass'; hiss.frequency.value = 14000 - 3000 * st; add(hiss);
  const comp = oc.createDynamicsCompressor(); comp.threshold.value = -24; comp.ratio.value = 3; comp.attack.value = 0.005; comp.release.value = 0.15; add(comp);
  node.connect(oc.destination); s.start();
  const f = await oc.startRendering();
  // downward expander (noise gate with soft knee)
  const env = envelope(f, 0.01), floor = percentile(env, 0.1), th = floor * (1.8 + st);
  const out = [], win = Math.floor(sr * 0.01);
  for (let c = 0; c < f.numberOfChannels; c++) {
    const d = f.getChannelData(c), o = new Float32Array(d.length); let g = 1;
    for (let i = 0; i < d.length; i++) {
      const e = env[Math.min(env.length - 1, Math.floor(i / win))] || 0;
      const target = e >= th ? 1 : Math.pow(e / th, 1.5 * st);
      g += (target - g) * (target > g ? 0.01 : 0.0008); o[i] = d[i] * g;
    }
    out.push(o);
  }
  return bufferFrom(out, sr);
}

// Center-channel separation
export async function separate(buffer) {
  const sr = buffer.sampleRate, L = buffer.getChannelData(0), R = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : L;
  const mid = new Float32Array(L.length), sideL = new Float32Array(L.length), sideR = new Float32Array(L.length);
  for (let i = 0; i < L.length; i++) { mid[i] = (L[i] + R[i]) / 2; const s = (L[i] - R[i]) / 2; sideL[i] = s; sideR[i] = -s; }
  // voice: mid band-passed 100–7000 Hz; music: side (+ low end of mid for bass)
  const bp = async (data, type, f) => { const oc = new OfflineAudioContext(1, data.length, sr); const s = oc.createBufferSource(); s.buffer = bufferFrom([data], sr); const a = oc.createBiquadFilter(); a.type = 'highpass'; a.frequency.value = type === 'voice' ? 100 : 20; const b = oc.createBiquadFilter(); b.type = 'lowpass'; b.frequency.value = f; s.connect(a).connect(b).connect(oc.destination); s.start(); return (await oc.startRendering()).getChannelData(0); };
  const voice = await bp(mid, 'voice', 7000), bass = await bp(mid, 'bass', 140);
  const mL = new Float32Array(L.length), mR = new Float32Array(L.length);
  for (let i = 0; i < L.length; i++) { mL[i] = sideL[i] * 1.4 + bass[i]; mR[i] = sideR[i] * 1.4 + bass[i]; }
  return { voice: bufferFrom([voice, voice], sr), music: bufferFrom([mL, mR], sr), stereo: buffer.numberOfChannels > 1 };
}

// ---------------- music generator ----------------
export const MOODS = {
  calm: { name: 'Calm', bpm: 72, prog: [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]], wave: 'sine', beat: false, cut: 1800 },
  upbeat: { name: 'Upbeat', bpm: 118, prog: [[60, 64, 67], [55, 59, 62], [57, 60, 64], [53, 57, 60]], wave: 'triangle', beat: true, cut: 4200 },
  cinematic: { name: 'Cinematic', bpm: 84, prog: [[50, 57, 62], [46, 53, 58], [53, 60, 65], [48, 55, 60]], wave: 'sawtooth', beat: 'boom', cut: 1500 },
  lofi: { name: 'Lo-fi', bpm: 82, prog: [[57, 60, 64, 67], [50, 53, 57, 60], [55, 59, 62, 65], [52, 55, 59, 62]], wave: 'triangle', beat: true, cut: 2200, swing: true },
  tension: { name: 'Tension', bpm: 96, prog: [[52, 55, 58], [52, 55, 59], [51, 54, 58], [52, 55, 58]], wave: 'sawtooth', beat: 'pulse', cut: 1200 },
  dreamy: { name: 'Dreamy', bpm: 66, prog: [[60, 64, 67, 71], [57, 60, 64, 67], [53, 57, 60, 64], [55, 59, 62, 65]], wave: 'sine', beat: false, cut: 3000 },
};
const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
export async function generateMusic(mood = 'calm', seconds = 30, sr = 44100) {
  const M = MOODS[mood] || MOODS.calm, oc = new OfflineAudioContext(2, Math.ceil(seconds * sr), sr);
  const master = oc.createGain(); master.gain.value = 0.5;
  const comp = oc.createDynamicsCompressor(); master.connect(comp).connect(oc.destination);
  const lp = oc.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = M.cut; lp.Q.value = 0.7; lp.connect(master);
  // simple stereo delay for space
  const dl = oc.createDelay(1), fb = oc.createGain(), wet = oc.createGain(); dl.delayTime.value = 60 / M.bpm * 0.75; fb.gain.value = 0.32; wet.gain.value = 0.25;
  lp.connect(dl); dl.connect(fb).connect(dl); dl.connect(wet).connect(master);
  const beat = 60 / M.bpm, bar = beat * 4; let rng = 7; const rnd = () => ((rng = (rng * 9301 + 49297) % 233280) / 233280);
  for (let t = 0, i = 0; t < seconds; t += bar, i++) {
    const ch = M.prog[i % M.prog.length];
    for (const n of ch) for (const det of [-6, 6]) { // pad
      const o = oc.createOscillator(), g = oc.createGain(); o.type = M.wave; o.frequency.value = hz(n); o.detune.value = det;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.05, t + Math.min(0.8, bar * 0.3)); g.gain.setValueAtTime(0.05, t + bar - 0.3); g.gain.linearRampToValueAtTime(0, t + bar + 0.2);
      o.connect(g).connect(lp); o.start(t); o.stop(t + bar + 0.3);
    }
    // bass
    for (let b = 0; b < 4; b += M.beat ? 1 : 2) {
      const bt = t + b * beat, o = oc.createOscillator(), g = oc.createGain(); o.type = 'sine'; o.frequency.value = hz(ch[0] - 12);
      g.gain.setValueAtTime(0, bt); g.gain.linearRampToValueAtTime(0.22, bt + 0.02); g.gain.exponentialRampToValueAtTime(0.001, bt + beat * 0.95);
      o.connect(g).connect(master); o.start(bt); o.stop(bt + beat);
    }
    // arpeggio sparkle
    for (let k = 0; k < 8; k++) {
      if (rnd() < (M.beat ? 0.55 : 0.3)) {
        const at = t + k * beat / 2 + (M.swing && k % 2 ? beat * 0.12 : 0), o = oc.createOscillator(), g = oc.createGain();
        o.type = 'triangle'; o.frequency.value = hz(ch[Math.floor(rnd() * ch.length)] + 12);
        g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(0.045, at + 0.01); g.gain.exponentialRampToValueAtTime(0.001, at + 0.5);
        o.connect(g).connect(lp); o.start(at); o.stop(at + 0.55);
      }
    }
    if (M.beat) for (let b = 0; b < 4; b++) {
      const bt = t + b * beat;
      if (M.beat === true || M.beat === 'boom' ? (M.beat === 'boom' ? b === 0 : b % 2 === 0) : true) kick(oc, master, bt, M.beat === 'boom' ? 0.9 : 0.6);
      if (M.beat === true) { hat(oc, master, bt + beat / 2 + (M.swing ? beat * 0.1 : 0)); if (b % 2) snare(oc, master, bt); }
      if (M.beat === 'pulse') hat(oc, master, bt, 0.05);
    }
  }
  master.gain.setValueAtTime(0.5, Math.max(0, seconds - 2)); master.gain.linearRampToValueAtTime(0.0001, seconds);
  return oc.startRendering();
}
function kick(oc, out, t, v) { const o = oc.createOscillator(), g = oc.createGain(); o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.15); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.35); o.connect(g).connect(out); o.start(t); o.stop(t + 0.4); }
let noiseBuf;
function noise(oc) { if (!noiseBuf || noiseBuf.sampleRate !== oc.sampleRate) { noiseBuf = oc.createBuffer(1, oc.sampleRate * 0.5, oc.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } const s = oc.createBufferSource(); s.buffer = noiseBuf; return s; }
function hat(oc, out, t, v = 0.08) { const s = noise(oc), f = oc.createBiquadFilter(), g = oc.createGain(); f.type = 'highpass'; f.frequency.value = 7000; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.06); s.connect(f).connect(g).connect(out); s.start(t); s.stop(t + 0.08); }
function snare(oc, out, t) { const s = noise(oc), f = oc.createBiquadFilter(), g = oc.createGain(); f.type = 'bandpass'; f.frequency.value = 1800; g.gain.setValueAtTime(0.18, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.18); s.connect(f).connect(g).connect(out); s.start(t); s.stop(t + 0.2); }

// ---------------- captions ----------------
export const CAPTION_STYLES = [
  { id: 'clean', name: 'Clean Pop', mode: 'line', color: '#fff', hl: '#facc15', stroke: 6, weight: 800, upper: false },
  { id: 'netflix', name: 'Subtitle', mode: 'line', color: '#fff', box: 'rgba(0,0,0,.55)', weight: 600, size: 0.75 },
  { id: 'boldbox', name: 'Bold Box', mode: 'line', color: '#111', hlBox: '#facc15', hl: '#111', box: '#fff', weight: 900, upper: true },
  { id: 'green', name: 'Green Pop', mode: 'line', color: '#fff', hl: '#4ade80', stroke: 7, weight: 900, upper: true },
  { id: 'karaoke', name: 'Karaoke', mode: 'karaoke', color: 'rgba(255,255,255,.45)', hl: '#fff', stroke: 5, weight: 800 },
  { id: 'gold', name: 'Gold Karaoke', mode: 'karaoke', color: '#fff', hl: '#fbbf24', stroke: 6, weight: 900, upper: true },
  { id: 'oneword', name: 'One Word', mode: 'word', color: '#fff', stroke: 8, weight: 900, upper: true, size: 1.6 },
  { id: 'centre', name: 'Centre Pop', mode: 'word', color: '#fde047', stroke: 8, weight: 900, upper: true, size: 1.4, pop: true },
  { id: 'build', name: 'Build-up', mode: 'build', color: '#fff', hl: '#c084fc', stroke: 6, weight: 800 },
  { id: 'neon', name: 'Neon', mode: 'line', color: '#f0abfc', hl: '#22d3ee', glow: '#d946ef', weight: 800 },
  { id: 'yellowbar', name: 'Yellow Bar', mode: 'line', color: '#111', box: '#fde047', weight: 800 },
  { id: 'minimal', name: 'Minimal', mode: 'line', color: '#fff', weight: 500, size: 0.7, shadow: true },
  { id: 'kinetic', name: 'Kinetic', mode: 'build', color: '#fff', hl: '#fb7185', stroke: 7, weight: 900, upper: true, pop: true },
  { id: 'tech', name: 'Tech', mode: 'line', color: '#a7f3d0', box: 'rgba(2,44,34,.8)', weight: 700, font: 'ui-monospace, Menlo, monospace', size: 0.8 },
];
export const styleById = (id) => CAPTION_STYLES.find((s) => s.id === id) || CAPTION_STYLES[0];

function wrapWords(ctx, words, maxW) {
  const lines = [[]]; let w = 0; const sp = ctx.measureText(' ').width;
  words.forEach((wd, i) => { const ww = ctx.measureText(wd).width; if (lines[lines.length - 1].length && w + ww > maxW) { lines.push([]); w = 0; } lines[lines.length - 1].push(i); w += ww + sp; });
  return lines;
}
// cue: {start,end,text}; t: absolute time
export function drawCaption(ctx, cue, t, styleId, W, H, pos = 'bottom', font = settings.captionFont, scale = 1) {
  if (!cue || !cue.text) return;
  const st = styleById(styleId), base = Math.min(W, H) * 0.06 * (st.size || 1) * scale;
  let words = cue.text.trim().split(/\s+/); if (st.upper) words = words.map((w) => w.toUpperCase());
  const prog = clamp((t - cue.start) / Math.max(0.05, cue.end - cue.start), 0, 0.9999), act = Math.floor(prog * words.length);
  ctx.save();
  ctx.font = `${st.weight} ${base}px ${st.font || `"${font}", "Noto Sans Devanagari", sans-serif`}`; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  let idxs = words.map((_, i) => i);
  if (st.mode === 'word') idxs = [act];
  if (st.mode === 'build') idxs = idxs.slice(0, act + 1);
  const vis = idxs.map((i) => words[i]);
  const lines = wrapWords(ctx, vis, W * 0.84).map((l) => l.map((k) => idxs[k]));
  const lh = base * 1.25, y0 = (pos === 'top' ? H * 0.16 : pos === 'middle' ? H * 0.5 : H * 0.8) - (lines.length - 1) * lh / 2;
  const sp = ctx.measureText(' ').width;
  lines.forEach((ln, li) => {
    const widths = ln.map((i) => ctx.measureText(words[i]).width), tw = widths.reduce((a, b) => a + b, 0) + sp * (ln.length - 1);
    let x = (W - tw) / 2; const y = y0 + li * lh;
    if (st.box) { ctx.fillStyle = st.box; rr(ctx, x - base * 0.35, y - lh / 2, tw + base * 0.7, lh, base * 0.22); ctx.fill(); }
    ln.forEach((i, k) => {
      const wd = words[i], ww = widths[k], on = i === act;
      let sc = 1; if (st.pop && on) { const lp = (prog * words.length) % 1; sc = 1 + 0.18 * Math.max(0, 1 - lp * 3); }
      ctx.save(); ctx.translate(x + ww / 2, y); ctx.scale(sc, sc);
      if (st.hlBox && on) { ctx.fillStyle = st.hlBox; rr(ctx, -ww / 2 - base * 0.15, -lh / 2 + 2, ww + base * 0.3, lh - 4, base * 0.15); ctx.fill(); }
      let col = st.color;
      if (st.mode === 'karaoke') col = i <= act ? st.hl : st.color;
      else if (st.hl && on && st.mode !== 'word') col = st.hl;
      if (st.glow) { ctx.shadowColor = st.glow; ctx.shadowBlur = base * 0.5; }
      if (st.shadow) { ctx.shadowColor = 'rgba(0,0,0,.8)'; ctx.shadowBlur = base * 0.25; ctx.shadowOffsetY = 2; }
      if (st.stroke) { ctx.strokeStyle = '#000'; ctx.lineWidth = st.stroke * base / 40; ctx.strokeText(wd, -ww / 2, 0); }
      ctx.fillStyle = col; ctx.fillText(wd, -ww / 2, 0);
      ctx.restore(); x += ww + sp;
    });
  });
  ctx.restore();
}
export function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
export function cueAt(cues, t) { if (!cues) return null; for (const c of cues) if (t >= c.start && t < c.end) return c; return null; }

// SRT / VTT
const ts = (s, sep) => { const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = Math.floor(s % 60), ms = Math.round((s % 1) * 1000); return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(x).padStart(2, '0')}${sep}${String(ms === 1000 ? 999 : ms).padStart(3, '0')}`; };
export function toSRT(cues) { return cues.map((c, i) => `${i + 1}\n${ts(c.start, ',')} --> ${ts(c.end, ',')}\n${c.text}\n`).join('\n'); }
export function toVTT(cues) { return 'WEBVTT\n\n' + cues.map((c) => `${ts(c.start, '.')} --> ${ts(c.end, '.')}\n${c.text}\n`).join('\n'); }
export function parseSubs(txt) {
  const out = [], re = /(\d{1,2}:)?(\d{1,2}):(\d{2})[,.](\d{1,3})\s*-->\s*(\d{1,2}:)?(\d{1,2}):(\d{2})[,.](\d{1,3})[^\n]*\n([\s\S]*?)(?=\n\s*\n|$)/g;
  const sec = (h, m, s, ms) => (h ? parseInt(h) * 3600 : 0) + parseInt(m) * 60 + parseInt(s) + parseInt(ms.padEnd(3, '0')) / 1000;
  let m; while ((m = re.exec(txt.replace(/\r/g, '')))) out.push({ start: sec(m[1], m[2], m[3], m[4]), end: sec(m[5], m[6], m[7], m[8]), text: m[9].replace(/<[^>]+>/g, '').trim() });
  return out;
}
// distribute a plain script over detected speech segments
export function alignText(text, segs, duration, maxWords = 7) {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  if (!segs.length) segs = [{ start: 0, end: duration || words.length / 2.5 }];
  const total = segs.reduce((a, s) => a + (s.end - s.start), 0), cues = [];
  let wi = 0;
  segs.forEach((s, k) => {
    const share = k === segs.length - 1 ? words.length - wi : Math.round(words.length * (s.end - s.start) / total);
    const ws = words.slice(wi, wi + share); wi += share; if (!ws.length) return;
    const n = Math.ceil(ws.length / maxWords), per = (s.end - s.start) / ws.length;
    for (let j = 0; j < n; j++) { const chunk = ws.slice(j * maxWords, (j + 1) * maxWords), st = s.start + j * maxWords * per; cues.push({ start: st, end: st + chunk.length * per, text: chunk.join(' ') }); }
  });
  return cues;
}

// ---------------- generated scenes (AI Video) ----------------
export function drawGenScene(ctx, scene, lt, W, H, idx = 0) {
  const hue = scene.hue ?? (idx * 47 + 260) % 360, d = scene.dur || 4;
  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, `hsl(${hue},55%,9%)`); g.addColorStop(1, `hsl(${(hue + 40) % 360},60%,16%)`);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 4; i++) { // drifting light orbs
    const a = lt * 0.25 + i * 1.7, x = W * (0.5 + 0.35 * Math.cos(a + i)), y = H * (0.5 + 0.3 * Math.sin(a * 1.3 + i * 2)), r = Math.max(W, H) * (0.25 + 0.08 * i);
    const rg = ctx.createRadialGradient(x, y, 0, x, y, r); rg.addColorStop(0, `hsla(${(hue + i * 30) % 360},80%,60%,.22)`); rg.addColorStop(1, 'transparent');
    ctx.fillStyle = rg; ctx.fillRect(0, 0, W, H);
  }
  ctx.save(); ctx.globalAlpha = 0.07; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1; const gs = Math.min(W, H) / 10, off = (lt * 12) % gs;
  for (let x = -gs + off; x < W; x += gs) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
  for (let y = -gs + off; y < H; y += gs) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
  ctx.restore();
  // headline with word reveal
  const title = scene.title || '', m = Math.min(W, H), ease = (x) => 1 - Math.pow(1 - clamp(x, 0, 1), 3);
  const words = title.split(/\s+/).filter(Boolean), fs = m * (title.length > 40 ? 0.065 : 0.085);
  ctx.font = `800 ${fs}px "Plus Jakarta Sans", "Noto Sans Devanagari", sans-serif`; ctx.textBaseline = 'alphabetic';
  const lines = wrapWords(ctx, words, W * 0.8); const lh = fs * 1.12, top = H * 0.42 - (lines.length * lh) / 2;
  let k = 0;
  lines.forEach((ln, li) => {
    const tw = ln.reduce((a, i) => a + ctx.measureText(words[i] + ' ').width, 0); let x = (W - tw) / 2;
    ln.forEach((i) => { const p = ease((lt - 0.15 - k * 0.09) / 0.5); k++; ctx.globalAlpha = p; ctx.fillStyle = i === (scene.em ?? -1) ? `hsl(${(hue + 60) % 360},90%,72%)` : '#fff'; ctx.fillText(words[i], x, top + li * lh + (1 - p) * fs * 0.6); x += ctx.measureText(words[i] + ' ').width; });
  });
  ctx.globalAlpha = 1;
  if (scene.sub) { ctx.font = `500 ${m * 0.034}px Inter, sans-serif`; ctx.fillStyle = 'rgba(255,255,255,.75)'; const p = ease((lt - 0.6) / 0.6); ctx.globalAlpha = p; const sl = wrapWords(ctx, scene.sub.split(/\s+/), W * 0.72); const sw = scene.sub.split(/\s+/); sl.forEach((l, i) => { const s = l.map((j) => sw[j]).join(' '); ctx.fillText(s, (W - ctx.measureText(s).width) / 2, top + lines.length * lh + m * 0.05 + i * m * 0.045); }); ctx.globalAlpha = 1; }
  // progress bar
  ctx.fillStyle = 'rgba(255,255,255,.15)'; ctx.fillRect(W * 0.1, H * 0.92, W * 0.8, 3); ctx.fillStyle = `hsl(${(hue + 60) % 360},90%,70%)`; ctx.fillRect(W * 0.1, H * 0.92, W * 0.8 * clamp(lt / d, 0, 1), 3);
}

// ---------------- timeline engine ----------------
// project: {W,H,fps,clips:[...], overlays:[], captions:{cues,style,pos}, audio:[{buffer,start,volume,loop}], master:{volume}, regions:[], watermark}
export function clipDur(c) { if (c.kind === 'video') return Math.max(0.05, (c.out - c.in) / (c.speed || 1)); return c.dur || 4; }
export function projectDur(p) { return p.clips.reduce((a, c) => a + clipDur(c), 0); }
export function gradeFilter(g = {}) {
  const f = [];
  if (g.bright != null && g.bright !== 1) f.push(`brightness(${g.bright})`);
  if (g.contrast != null && g.contrast !== 1) f.push(`contrast(${g.contrast})`);
  if (g.sat != null && g.sat !== 1) f.push(`saturate(${g.sat})`);
  if (g.hue) f.push(`hue-rotate(${g.hue}deg)`);
  if (g.blur) f.push(`blur(${g.blur}px)`);
  if (g.gray) f.push(`grayscale(${g.gray})`);
  if (g.sepia) f.push(`sepia(${g.sepia})`);
  return f.join(' ') || 'none';
}
export const GRADES = {
  none: { name: 'Original' }, warm: { name: 'Warm', bright: 1.03, contrast: 1.06, sat: 1.12, temp: 0.25 }, cool: { name: 'Cool', contrast: 1.05, sat: 1.05, temp: -0.25 },
  teal: { name: 'Teal & Orange', contrast: 1.15, sat: 1.2, temp: 0.12, tint: 'teal' }, punchy: { name: 'Punchy', contrast: 1.22, sat: 1.3, bright: 1.02 },
  film: { name: 'Film', contrast: 1.1, sat: 0.85, sepia: 0.15, vignette: 0.45 }, mono: { name: 'Mono', gray: 1, contrast: 1.18 }, dream: { name: 'Dreamy', bright: 1.08, contrast: 0.92, sat: 1.1, vignette: 0.25 },
};

export class Engine {
  constructor(project, canvas) {
    this.p = project; this.canvas = canvas; this.ctx = canvas.getContext('2d', { alpha: false });
    this.t = 0; this.playing = false; this.els = []; this.imgs = []; this.ready = false; this.onTime = null; this.onEnd = null; this.srcNodes = []; this.bufNodes = [];
    this.off = document.createElement('canvas');
  }
  setSize() { this.canvas.width = this.p.W; this.canvas.height = this.p.H; }
  async prepare(audioOut) {
    this.setSize();
    this.ac = audioOut ? audioOut.context : actx();
    this.out = audioOut || this.ac.destination;
    this.masterGain = this.ac.createGain(); this.masterGain.gain.value = this.p.master?.volume ?? 1;
    this.masterGain.connect(this.out);
    this.els = await Promise.all(this.p.clips.map(async (c) => {
      if (c.kind === 'video') {
        const v = document.createElement('video'); v.playsInline = true; v.preload = 'auto'; v.src = c.url || urlOf(c.item); v.crossOrigin = 'anonymous';
        await new Promise((r) => { v.onloadeddata = r; v.onerror = r; setTimeout(r, 8000); });
        try { const s = this.ac.createMediaElementSource(v), g = this.ac.createGain(); g.gain.value = c.mute ? 0 : (c.volume ?? 1); s.connect(g).connect(this.masterGain); v._g = g; } catch { v.muted = true; }
        v.currentTime = c.in || 0; return v;
      }
      if (c.kind === 'image') { const im = new Image(); im.src = c.url || urlOf(c.item); try { await im.decode(); } catch {} return im; }
      return null;
    }));
    const v0 = this.els.find((e) => e instanceof HTMLVideoElement);
    if (v0) await new Promise((r) => { if (v0.readyState >= 2 && !v0.seeking) return r(); v0.addEventListener('seeked', r, { once: true }); setTimeout(r, 1500); });
    this.ready = true; this.draw(0);
  }
  locate(t) { let acc = 0; for (let i = 0; i < this.p.clips.length; i++) { const d = clipDur(this.p.clips[i]); if (t < acc + d || i === this.p.clips.length - 1) return { i, lt: t - acc, acc }; acc += d; } return { i: -1, lt: 0, acc: 0 }; }
  duration() { return projectDur(this.p); }
  async seek(t) {
    this.t = clamp(t, 0, this.duration()); const { i, lt } = this.locate(this.t); const c = this.p.clips[i], el = this.els[i];
    if (c && c.kind === 'video' && el) { el.currentTime = c.in + lt * (c.speed || 1); await new Promise((r) => { el.onseeked = r; setTimeout(r, 1500); }); }
    if (this.playing) { this.stopBuffers(); this.startBuffers(); }
    this.draw(this.t);
  }
  startBuffers() {
    const now = this.ac.currentTime;
    for (const a of this.p.audio || []) {
      if (!a.buffer) continue;
      const off = this.t - (a.start || 0), len = a.loop ? Infinity : a.buffer.duration; if (off >= len) continue;
      const s = this.ac.createBufferSource(), g = this.ac.createGain(); s.buffer = a.buffer; s.loop = !!a.loop; g.gain.value = a.volume ?? 0.5;
      // fade out at project end
      const endAt = this.duration() - this.t; if (a.fadeOut !== false && endAt > 1.5) { g.gain.setValueAtTime(a.volume ?? 0.5, now + endAt - 1.5); g.gain.linearRampToValueAtTime(0.0001, now + endAt); }
      s.connect(g).connect(this.masterGain);
      if (off < 0) s.start(now - off, 0); else s.start(now, a.loop ? off % a.buffer.duration : off);
      this.bufNodes.push(s);
    }
  }
  stopBuffers() { this.bufNodes.forEach((s) => { try { s.stop(); } catch {} }); this.bufNodes = []; }
  async play() {
    if (this.playing) return; if (this.t >= this.duration() - 0.02) await this.seek(0);
    if (this.ac.state === 'suspended') await this.ac.resume();
    this.playing = true; this.cur = -1; this.clock0 = this.ac.currentTime - this.t; this.startBuffers(); this.loop();
  }
  pause() { this.playing = false; this.stopBuffers(); this.els.forEach((e) => e && e.pause && e.pause()); }
  loop() {
    if (!this.playing) return;
    const t = this.ac.currentTime - this.clock0, D = this.duration();
    if (t >= D) { this.t = D; this.draw(D); this.pause(); this.onTime && this.onTime(D); this.onEnd && this.onEnd(); return; }
    this.t = t; const { i, lt } = this.locate(t), c = this.p.clips[i], el = this.els[i];
    if (i !== this.cur) {
      if (this.cur >= 0 && this.els[this.cur]?.pause) this.els[this.cur].pause();
      this.cur = i;
      if (c?.kind === 'video' && el) { el.playbackRate = c.speed || 1; el.currentTime = c.in + lt * (c.speed || 1); el.play().catch(() => {}); }
      const nc = this.p.clips[i + 1], ne = this.els[i + 1]; if (nc?.kind === 'video' && ne) ne.currentTime = nc.in;
    } else if (c?.kind === 'video' && el) {
      const want = c.in + lt * (c.speed || 1); if (Math.abs(el.currentTime - want) > 0.35) el.currentTime = want;
      if (el.paused && !el.ended) el.play().catch(() => {});
    }
    this.draw(t); this.onTime && this.onTime(t);
    if (this.exporting) this._raf = setTimeout(() => this.loop(), 1000 / (this.p.fps || 30) / 2);
    else this._raf = requestAnimationFrame(() => this.loop());
  }
  drawSource(ctx, src, c, W, H, lt) {
    const sw = src.videoWidth || src.naturalWidth || W, sh = src.videoHeight || src.naturalHeight || H; if (!sw) return;
    const fit = c.fit || 'cover', g = c.grade || {};
    let s = fit === 'contain' || fit === 'blur' ? Math.min(W / sw, H / sh) : Math.max(W / sw, H / sh);
    let zoom = c.zoom || 1; if (c.kind === 'image' && c.kb !== false) zoom *= 1 + 0.08 * clamp(lt / (c.dur || 4), 0, 1);
    s *= zoom;
    const dw = sw * s, dh = sh * s, fx = c.focusX ?? 0.5, fy = c.focusY ?? 0.5;
    const dx = fit === 'cover' ? clamp((W - dw) * fx, W - dw, 0) : (W - dw) / 2, dy = fit === 'cover' ? clamp((H - dh) * fy, H - dh, 0) : (H - dh) / 2;
    if (fit === 'blur') { ctx.save(); ctx.filter = 'blur(28px) brightness(.55) saturate(1.2)'; const bs = Math.max(W / sw, H / sh) * 1.1; ctx.drawImage(src, (W - sw * bs) / 2, (H - sh * bs) / 2, sw * bs, sh * bs); ctx.restore(); }
    ctx.save(); ctx.filter = gradeFilter(g);
    if (c.mirror) { ctx.translate(W, 0); ctx.scale(-1, 1); }
    ctx.drawImage(src, c.mirror ? W - dx - dw : dx, dy, dw, dh); ctx.restore();
    if (g.temp) { ctx.save(); ctx.globalCompositeOperation = 'soft-light'; ctx.globalAlpha = Math.abs(g.temp); ctx.fillStyle = g.temp > 0 ? '#ff9a3c' : '#3c8cff'; ctx.fillRect(0, 0, W, H); ctx.restore(); }
    if (g.tint === 'teal') { ctx.save(); ctx.globalCompositeOperation = 'soft-light'; ctx.globalAlpha = 0.18; ctx.fillStyle = '#0fb5a5'; ctx.fillRect(0, 0, W, H); ctx.restore(); }
    if (g.vignette) { const r = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.75); r.addColorStop(0, 'transparent'); r.addColorStop(1, `rgba(0,0,0,${g.vignette})`); ctx.fillStyle = r; ctx.fillRect(0, 0, W, H); }
  }
  draw(t) {
    const ctx = this.ctx, { W, H } = this.p; ctx.fillStyle = this.p.bg || '#000'; ctx.fillRect(0, 0, W, H);
    if (!this.p.clips.length) return;
    const { i, lt } = this.locate(t), c = this.p.clips[i], el = this.els[i];
    if (c) {
      if (c.kind === 'gen') drawGenScene(ctx, c.gen || {}, lt, W, H, i);
      else if (el && (c.kind === 'image' || el.readyState >= 2)) this.drawSource(ctx, el, c, W, H, lt);
      else if (el && this._last) ctx.drawImage(this._last, 0, 0);
      if (c.kind === 'gen' && c.bgItem && this.els[i]) {} // reserved
      // transitions: fade in/out
      const d = clipDur(c), fi = c.fadeIn ?? (c.transition === 'fade' ? 0.4 : 0), fo = c.fadeOut ?? 0;
      let a = 0; if (fi && lt < fi) a = 1 - lt / fi; if (fo && lt > d - fo) a = Math.max(a, (lt - (d - fo)) / fo);
      if (a > 0) { ctx.fillStyle = `rgba(0,0,0,${clamp(a, 0, 1)})`; ctx.fillRect(0, 0, W, H); }
    }
    for (const r of this.p.regions || []) this.applyRegion(ctx, r, W, H);
    for (const o of this.p.overlays || []) if (t >= o.start && t < o.end) this.drawOverlay(ctx, o, t, W, H);
    if (this.p.captions?.cues?.length) drawCaption(ctx, cueAt(this.p.captions.cues, t), t, this.p.captions.style, W, H, this.p.captions.pos, this.p.captions.font, this.p.captions.scale || 1);
    if (this.p.watermark?.text) { ctx.save(); ctx.globalAlpha = this.p.watermark.opacity ?? 0.6; ctx.font = `700 ${Math.min(W, H) * 0.03}px Inter`; ctx.fillStyle = '#fff'; ctx.textBaseline = 'bottom'; const tw = ctx.measureText(this.p.watermark.text).width, m = Math.min(W, H) * 0.035; const pos = this.p.watermark.pos || 'br'; ctx.fillText(this.p.watermark.text, pos.includes('l') ? m : W - tw - m, pos.includes('t') ? m * 2 : H - m); ctx.restore(); }
  }
  applyRegion(ctx, r, W, H) {
    const x = r.x * W, y = r.y * H, w = r.w * W, h = r.h * H; if (w < 2 || h < 2) return;
    const o = this.off;
    if (r.mode === 'pixelate') {
      const px = Math.max(4, Math.round(Math.min(W, H) / 60)); o.width = Math.max(1, Math.round(w / px)); o.height = Math.max(1, Math.round(h / px));
      const oc = o.getContext('2d'); oc.imageSmoothingEnabled = true; oc.drawImage(this.canvas, x, y, w, h, 0, 0, o.width, o.height);
      ctx.save(); ctx.imageSmoothingEnabled = false; ctx.drawImage(o, 0, 0, o.width, o.height, x, y, w, h); ctx.restore();
    } else {
      // inpaint-ish: blur a slightly larger patch, clip to region
      const pad = 24; o.width = Math.ceil(w + pad * 2); o.height = Math.ceil(h + pad * 2);
      const oc = o.getContext('2d'); oc.filter = `blur(${Math.max(8, Math.min(w, h) / 5)}px)`; oc.drawImage(this.canvas, x - pad, y - pad, o.width, o.height, 0, 0, o.width, o.height);
      ctx.save(); ctx.beginPath(); rr(ctx, x, y, w, h, Math.min(w, h) * 0.2); ctx.clip(); ctx.drawImage(o, pad, pad, w, h, x, y, w, h); ctx.restore();
    }
  }
  drawOverlay(ctx, o, t, W, H) {
    const m = Math.min(W, H), fs = m * (o.size || 0.07), lt = t - o.start, p = clamp(lt / 0.35, 0, 1), q = clamp((o.end - t) / 0.3, 0, 1);
    ctx.save(); ctx.globalAlpha = Math.min(p, q); ctx.font = `800 ${fs}px "Plus Jakarta Sans","Noto Sans Devanagari",sans-serif`; ctx.textBaseline = 'middle';
    const lines = String(o.text).split('\n'), y0 = (o.pos === 'top' ? H * 0.14 : o.pos === 'bottom' ? H * 0.82 : H * 0.5) - (lines.length - 1) * fs * 0.6;
    lines.forEach((ln, i) => {
      const tw = ctx.measureText(ln).width, x = (W - tw) / 2, y = y0 + i * fs * 1.2 + (1 - p) * fs * 0.4;
      if (o.bg) { ctx.fillStyle = o.bg; rr(ctx, x - fs * 0.4, y - fs * 0.65, tw + fs * 0.8, fs * 1.3, fs * 0.25); ctx.fill(); }
      else { ctx.strokeStyle = 'rgba(0,0,0,.85)'; ctx.lineWidth = fs * 0.14; ctx.lineJoin = 'round'; ctx.strokeText(ln, x, y); }
      ctx.fillStyle = o.color || '#fff'; ctx.fillText(ln, x, y);
    });
    ctx.restore();
  }
  destroy() { this.pause(); clearTimeout(this._raf); cancelAnimationFrame(this._raf); this.els.forEach((e) => { if (e && e.tagName === 'VIDEO') { e.removeAttribute('src'); e.load(); } }); try { this.masterGain.disconnect(); } catch {} }
}

export function pickMime(pref = settings.exportFormat) {
  const mp4 = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4;codecs=avc1,mp4a', 'video/mp4'];
  const webm = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
  const order = pref === 'webm' ? [...webm, ...mp4] : [...mp4, ...webm];
  for (const m of order) if (window.MediaRecorder && MediaRecorder.isTypeSupported(m)) return { mime: m, ext: m.startsWith('video/mp4') ? 'mp4' : 'webm' };
  return { mime: '', ext: 'webm' };
}
export const RES = { 480: 480, 720: 720, 1080: 1080, 1440: 1440, 2160: 2160 };
export function sizeFor(aspect, res) {
  const short = +res || 1080; const [a, b] = aspect.split(':').map(Number); const r = a / b;
  let W, H; if (r >= 1) { H = short; W = Math.round(short * r); } else { W = short; H = Math.round(short / r); }
  return { W: W - (W % 2), H: H - (H % 2) };
}
export function bitrateFor(W, H, fps, q = settings.quality) { const base = W * H * fps * ({ small: 0.05, balanced: 0.1, studio: 0.18 }[q] || 0.1); return Math.round(clamp(base, 600e3, 40e6)); }

// Export a project to a video Blob in real time.
export async function exportProject(project, { onProgress, job, format, bitrate } = {}) {
  if (!window.MediaRecorder) throw new Error('This browser cannot record video.');
  const canvas = document.createElement('canvas'), ac = new AudioContext(), dest = ac.createMediaStreamDestination();
  const eng = new Engine(project, canvas); eng.exporting = true;
  await eng.prepare(dest);
  const { mime, ext } = pickMime(format);
  const stream = new MediaStream([...canvas.captureStream(project.fps || 30).getVideoTracks(), ...dest.stream.getAudioTracks()]);
  const rec = new MediaRecorder(stream, { mimeType: mime || undefined, videoBitsPerSecond: bitrate || bitrateFor(project.W, project.H, project.fps || 30), audioBitsPerSecond: 192000 });
  const chunks = []; rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const D = eng.duration();
  const done = new Promise((res) => { rec.onstop = res; });
  let aborted = false;
  job && job.onCancel(() => { aborted = true; eng.pause(); try { rec.stop(); } catch {} });
  eng.onTime = (t) => onProgress && onProgress(t / D);
  eng.onEnd = () => setTimeout(() => { try { rec.stop(); } catch {} }, 150);
  await eng.seek(0); eng.draw(0);
  rec.start(500); await sleep(60); await eng.play();
  await done; eng.destroy(); stream.getTracks().forEach((t) => t.stop()); ac.close();
  if (aborted) throw { code: 'cancelled', message: 'Export cancelled' };
  return { blob: new Blob(chunks, { type: (mime || 'video/webm').split(';')[0] }), ext };
}

// Video frame sampler for analysis (scene changes, thumbnails)
export async function sampleFrames(url, times, w = 64, onP) {
  const v = document.createElement('video'); v.muted = true; v.preload = 'auto'; v.src = url;
  await new Promise((r) => { v.onloadeddata = r; v.onerror = r; setTimeout(r, 8000); });
  const ar = (v.videoHeight || 9) / (v.videoWidth || 16), c = document.createElement('canvas'); c.width = w; c.height = Math.max(1, Math.round(w * ar)); const x = c.getContext('2d', { willReadFrequently: true });
  const out = [];
  for (let k = 0; k < times.length; k++) {
    v.currentTime = times[k]; await new Promise((r) => { v.onseeked = r; setTimeout(r, 2000); });
    x.drawImage(v, 0, 0, c.width, c.height); out.push(x.getImageData(0, 0, c.width, c.height).data);
    onP && onP((k + 1) / times.length);
  }
  v.removeAttribute('src'); v.load();
  return out;
}
export async function grabFrames(url, times, w = 512) {
  const v = document.createElement('video'); v.muted = true; v.preload = 'auto'; v.src = url;
  await new Promise((r) => { v.onloadeddata = r; v.onerror = r; setTimeout(r, 8000); });
  const ar = (v.videoHeight || 9) / (v.videoWidth || 16), c = document.createElement('canvas'); c.width = w; c.height = Math.round(w * ar); const x = c.getContext('2d');
  const out = [];
  for (const t of times) { v.currentTime = t; await new Promise((r) => { v.onseeked = r; setTimeout(r, 2000); }); x.drawImage(v, 0, 0, c.width, c.height); out.push(await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.7))); }
  v.removeAttribute('src'); v.load(); return out;
}
