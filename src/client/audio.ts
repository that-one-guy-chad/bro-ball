// Sound effects. Everything is synthesized by default; any mp3 dropped in public/sounds/ named after an
// effect (see SAMPLE_NAMES) replaces its synth version, and sounds/crowd.mp3 replaces the crowd bed.

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
export let muted = false;

/** iPhones route Web Audio through the ringer channel, so the silent switch mutes it (HTML media elements are exempt).
 *  Safari 16.4+ lets us declare "playback" instead; older iOS flips to the playback channel while any <audio> element plays,
 *  so a silent looping clip keeps the whole page audible. Both must start from a tap or key, which unlockAudio() is. */
let silentEl: HTMLAudioElement | null = null;
function playThroughSilentSwitch() {
  try {
    const as = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
    if (as) as.type = "playback";
  } catch { /* unsupported */ }
  if (!silentEl) {
    // half a second of 16-bit mono silence, built in code so there is no file to ship
    const rate = 8000, n = rate / 2, buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf);
    const str = (o: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    str(0, "RIFF"); v.setUint32(4, 36 + n * 2, true); str(8, "WAVE"); str(12, "fmt "); v.setUint32(16, 16, true);
    v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true);
    v.setUint16(32, 2, true); v.setUint16(34, 16, true); str(36, "data"); v.setUint32(40, n * 2, true);
    const el = new Audio(URL.createObjectURL(new Blob([buf], { type: "audio/wav" })));
    el.loop = true;
    el.setAttribute("playsinline", "");
    silentEl = el;
  }
  if (silentEl.paused) silentEl.play().catch(() => {});
}
document.addEventListener("visibilitychange", () => { if (!document.hidden && ctx) playThroughSilentSwitch(); });

export function unlockAudio() {
  playThroughSilentSwitch();
  if (ctx) { if (ctx.state === "suspended") ctx.resume().catch(() => {}); return; }
  try {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = 0.35;
    master.connect(ctx.destination);
  } catch {
    ctx = null;
    return;
  }
  loadSamples();
  musicSync();
  if (crowdOn) crowdStart();
}

// ---------- optional mp3 samples (relative URLs so it works under any folder, e.g. /dunk-fest/) ----------

const SAMPLE_NAMES = ["bounce", "dribble", "swish", "rim", "dunk", "block", "steal", "shove", "pass", "buzzer", "fire", "green", "menu", "start", "crowd"];
const samples: Record<string, AudioBuffer> = {};
let samplesRequested = false;

function loadSamples() {
  if (samplesRequested || !ctx) return;
  samplesRequested = true;
  const c = ctx;
  for (const name of SAMPLE_NAMES) {
    fetch(`sounds/${name}.mp3`)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject()))
      .then((b) => c.decodeAudioData(b))
      .then((buf) => {
        samples[name] = buf;
        if (name === "crowd" && crowdOn) swapCrowdSample();
      })
      .catch(() => {}); // missing or undecodable file: keep the synth sound
  }
}

// Loudness trims, 1 = as authored. One entry per tunable sound; applies to the mp3 if one is loaded, else the synth.
// The CPU demo's audio panel edits these live (COPY there gives the object to paste back here).
export const GAINS: Record<string, number> = {
  bounce: 1, dribble: 1.9, swish: 0.6, rim: 0.3, dunk: 0.9, block: 0.5, steal: 0.5, shove: 0.3,
  pass: 0.25, buzzer: 1, fire: 1, green: 1, tick: 1, menu: 1, start: 1,
  crowd: 1, crowdSwell: 1, // murmur level under play, and how hard big plays swell it
  theme: 0.256, menus: 0.4, // music, 0-1
};

/** "sample" if an mp3 replaced this sound, else "synth". */
export function soundSource(name: string): "sample" | "synth" {
  return samples[name === "crowdSwell" ? "crowd" : name] ? "sample" : "synth";
}

let sfxHook: ((name: string) => void) | null = null;
/** Lets the audio panel flash a row when its sound plays. */
export function setSfxHook(fn: ((name: string) => void) | null) { sfxHook = fn; }

export function setGain(name: string, v: number) {
  const old = GAINS[name];
  GAINS[name] = v;
  if (name === "theme" || name === "menus") { if (musicEl && musicName === name && !muted) musicEl.volume = Math.min(1, v); }
  // retune the crowd bed only while it is sitting at its murmur level (not mid-swell)
  if (name === "crowd" && crowdGain && crowdOn && Math.abs(crowdGain.gain.value - MURMUR * old) < 0.01) rampCrowd(murmur(), 0.1);
}

function playSample(name: string, vol = 1): boolean {
  const buf = samples[name];
  if (!ctx || !master || !buf) return false;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const g = ctx.createGain();
  g.gain.value = vol * (GAINS[name] ?? 1);
  src.connect(g).connect(master);
  src.start();
  return true;
}

export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.35;
  if (musicEl && musicName) musicEl.volume = muted ? 0 : Math.min(1, GAINS[musicName]);
}

// ---------- menu music: theme.mp3 (title + main menu) and menus.mp3 (settings, player select, editor) ----------
// Streamed through <audio> elements so the big files don't have to be decoded up front.

export type MusicTrack = "theme" | "menus";
let musicWant: MusicTrack | null = null;
let musicName: MusicTrack | null = null;
let musicEl: HTMLAudioElement | null = null;

function musicSync() {
  if (!ctx) return; // browsers block audio until the first click or key; unlockAudio() retries
  if (musicWant === musicName) { if (musicEl?.paused && musicWant) musicEl.play().catch(() => {}); return; }
  if (musicEl) { musicEl.pause(); musicEl = null; }
  musicName = musicWant;
  if (!musicWant) return;
  const el = new Audio(`sounds/${musicWant}.mp3`);
  el.loop = true;
  el.volume = muted ? 0 : Math.min(1, GAINS[musicWant]);
  el.play().catch(() => {});
  musicEl = el;
}

/** True while a music track is audibly playing (not muted, not blocked or still waiting on the first click). */
export function musicPlaying(): boolean { return !muted && !!musicEl && !musicEl.paused; }

/** Which track should be playing now (null = silence). Safe to call every frame. */
export function setMusic(track: MusicTrack | null) {
  if (track === musicWant) return;
  musicWant = track;
  musicSync();
}

let synthMul = 1; // set by sfx.* for the duration of one synth call
const later = (ms: number, fn: () => void) => { const m = synthMul; setTimeout(() => { synthMul = m; fn(); synthMul = 1; }, ms); };

function tone(freq: number, dur: number, type: OscillatorType = "square", vol = 0.3, slide = 0) {
  if (!ctx || !master) return;
  const t = ctx.currentTime;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t + dur);
  g.gain.setValueAtTime(vol * synthMul, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(master);
  o.start(t);
  o.stop(t + dur);
}

function noise(dur: number, vol = 0.3, filter = 2000, q = 1) {
  if (!ctx || !master) return;
  const t = ctx.currentTime;
  const len = Math.floor(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const f = ctx.createBiquadFilter();
  f.type = "bandpass";
  f.frequency.value = filter;
  f.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol * synthMul, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.connect(f).connect(g).connect(master);
  src.start(t);
}

// ---------- crowd bed: one looping noise source, murmuring under play and swelling on big plays ----------

const MURMUR = 0.18;
const murmur = () => MURMUR * GAINS.crowd;
const SWELLS = {
  dunk: { peak: 0.48, hold: 1.2, release: 1.6 },
  shatter: { peak: 0.56, hold: 1.8, release: 2 },
  two: { peak: 0.3, hold: 0.5, release: 0.9 },
  three: { peak: 0.36, hold: 0.7, release: 1.1 },
  block: { peak: 0.36, hold: 0.6, release: 1 },
  gameOver: { peak: 0.44, hold: 2.5, release: 2.5 },
};
export type SwellKind = keyof typeof SWELLS;

let crowdOn = false;
let crowdGain: GainNode | null = null;
let crowdTone: BiquadFilterNode | null = null;
let crowdSrc: AudioBufferSourceNode | null = null;
let crowdIsSample = false;

function buildCrowd() {
  if (!ctx || !master || crowdGain) return;
  let buf: AudioBuffer;
  if (samples.crowd) {
    buf = samples.crowd;
    crowdIsSample = true;
  } else {
  const len = ctx.sampleRate * 3;
  buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  // softened noise with a slow random swell so the loop sounds like a room rather than hiss
  let last = 0, sway = 1, peak = 0;
  for (let i = 0; i < len; i++) {
    last = last * 0.9 + (Math.random() * 2 - 1) * 0.3;
    if (i % 2400 === 0) sway = 0.6 + Math.random() * 0.4;
    d[i] = last * sway;
    peak = Math.max(peak, Math.abs(d[i]));
  }
  for (let i = 0; i < len; i++) d[i] *= 0.9 / peak;
  }
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.loop = true;
  crowdTone = ctx.createBiquadFilter();
  crowdTone.type = crowdIsSample ? "allpass" : "bandpass";
  crowdTone.frequency.value = 600;
  crowdTone.Q.value = 0.5;
  crowdGain = ctx.createGain();
  crowdGain.gain.value = 0;
  src.connect(crowdTone).connect(crowdGain).connect(master);
  src.start();
  crowdSrc = src;
}

function swapCrowdSample() {
  // the crowd mp3 finished loading after the synth bed started: rebuild the bed from the sample
  try { crowdSrc?.stop(); } catch { /* already stopped */ }
  crowdSrc?.disconnect();
  crowdGain?.disconnect();
  crowdGain = null; crowdTone = null; crowdSrc = null;
  buildCrowd();
  rampCrowd(murmur(), 1.5);
}

function rampCrowd(level: number, over: number) {
  if (!ctx || !crowdGain) return;
  const t = ctx.currentTime, g = crowdGain.gain;
  g.cancelScheduledValues(t);
  g.setValueAtTime(g.value, t);
  g.linearRampToValueAtTime(level, t + over);
}

export function crowdStart() {
  crowdOn = true;
  buildCrowd();
  rampCrowd(murmur(), 1.5);
}

export function crowdStop() {
  crowdOn = false;
  rampCrowd(0, 0.8);
}

/** Game paused: hush the crowd quickly; resume brings the murmur back. */
export function crowdPause() { if (crowdOn) rampCrowd(0, 0.15); }
export function crowdResume() { if (crowdOn) rampCrowd(murmur(), 0.4); }

export function crowdSwell(kind: SwellKind) {
  if (!ctx || !crowdGain || !crowdTone || !crowdOn) return;
  sfxHook?.("crowdSwell");
  const s = { ...SWELLS[kind], peak: SWELLS[kind].peak * GAINS.crowdSwell };
  const t = ctx.currentTime, g = crowdGain.gain, f = crowdTone.frequency;
  g.cancelScheduledValues(t);
  g.setValueAtTime(g.value, t);
  g.linearRampToValueAtTime(s.peak, t + 0.15);
  g.setValueAtTime(s.peak, t + 0.15 + s.hold);
  // the final roar dies away to silence: no murmur under the end-card stats
  g.linearRampToValueAtTime(kind === "gameOver" ? 0 : murmur(), t + 0.15 + s.hold + s.release);
  // a roar is brighter than a murmur
  if (!crowdIsSample) {
    f.cancelScheduledValues(t);
    f.setValueAtTime(f.value, t);
    f.linearRampToValueAtTime(1300, t + 0.15);
    f.setValueAtTime(1300, t + 0.15 + s.hold);
    f.linearRampToValueAtTime(600, t + 0.15 + s.hold + s.release);
  }
  if (crowdSrc && !crowdIsSample) {
    const r = crowdSrc.playbackRate;
    r.cancelScheduledValues(t);
    r.setValueAtTime(r.value, t);
    r.linearRampToValueAtTime(1.12, t + 0.15 + s.hold * 0.6);
    r.setValueAtTime(1.12, t + 0.15 + s.hold);
    r.linearRampToValueAtTime(1, t + 0.15 + s.hold + s.release);
  }
}

const synth = {
  bounce: (v: number) => tone(140, 0.08, "sine", Math.min(0.4, v / 30), -60),
  dribble: (speed: number) => {
    const v = (0.08 + Math.min(1, speed / 28) * 0.14) * 1.4;
    tone(110, 0.07, "sine", v, -40);
    noise(0.035, v * 0.6, 1800, 1.2);
  },
  swish: () => noise(0.25, 0.35, 5000, 2),
  rim: () => { tone(620, 0.12, "triangle", 0.25); tone(930, 0.1, "triangle", 0.12); },
  dunk: () => { tone(90, 0.35, "sine", 0.6, -50); noise(0.4, 0.5, 900, 0.7); },
  block: () => { tone(200, 0.12, "square", 0.3, -120); noise(0.12, 0.35, 1500); },
  steal: () => tone(880, 0.09, "square", 0.18, 400),
  shove: () => noise(0.15, 0.4, 400, 0.8),
  pass: () => tone(500, 0.05, "triangle", 0.12),
  buzzer: () => { tone(160, 0.9, "sawtooth", 0.25); tone(163, 0.9, "square", 0.15); },
  fire: () => { noise(0.8, 0.3, 600, 0.5); tone(300, 0.6, "sawtooth", 0.12, 500); },
  green: () => { tone(988, 0.08, "square", 0.15); later(70, () => tone(1319, 0.12, "square", 0.15)); },
  tick: () => tone(1000, 0.08, "square", 0.2),
  menu: () => tone(659.25, 0.06, "square", 0.15),
  move: () => tone(880, 0.06, "square", 0.15),
  start: () => { tone(523, 0.1); later(100, () => tone(659, 0.1)); later(200, () => tone(784, 0.2)); },
};

type Synth = typeof synth;
type Sfx = { [K in keyof Synth]: Synth[K] };
// samples play at full volume except the two that scale with how hard the ball hit
const sampleVol: Partial<Record<keyof Synth, (a: number) => number>> = {
  bounce: (v) => Math.min(1, v / 30),
  dribble: (speed) => (0.3 + Math.min(1, speed / 28) * 0.7) * 1.4,
};
export const sfx = Object.fromEntries(
  (Object.keys(synth) as (keyof Synth)[]).map((k) => [
    k,
    (...a: number[]) => {
      sfxHook?.(k);
      if (playSample(k, sampleVol[k]?.(a[0]) ?? 1)) return;
      synthMul = GAINS[k] ?? 1;
      (synth[k] as (...x: number[]) => void)(...a);
      synthMul = 1;
    },
  ]),
) as unknown as Sfx;
