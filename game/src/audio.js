// audio.js: every sound is synthesized with WebAudio — no audio files, no
// network. Created lazily on the first user gesture; silent until then.

export function createAudio() {
  return { ctx: null, muted: false, master: null };
}

function ensure(audio) {
  if (audio.ctx) {
    if (audio.ctx.state === 'suspended') audio.ctx.resume();
    return true;
  }
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return false;
    audio.ctx = new Ctx();
    audio.master = audio.ctx.createGain();
    audio.master.gain.value = 0.16;
    audio.master.connect(audio.ctx.destination);
    return true;
  } catch {
    return false;
  }
}

function tone(audio, freq, dur, type, slideTo) {
  if (audio.muted || !ensure(audio)) return;
  const t0 = audio.ctx.currentTime;
  const osc = audio.ctx.createOscillator();
  const gain = audio.ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
  gain.gain.setValueAtTime(0.9, t0);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  osc.connect(gain);
  gain.connect(audio.master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noise(audio, dur, lowpass) {
  if (audio.muted || !ensure(audio)) return;
  const t0 = audio.ctx.currentTime;
  const len = Math.floor(audio.ctx.sampleRate * dur);
  const buffer = audio.ctx.createBuffer(1, len, audio.ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = audio.ctx.createBufferSource();
  src.buffer = buffer;
  const filter = audio.ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = lowpass;
  const gain = audio.ctx.createGain();
  gain.gain.setValueAtTime(0.8, t0);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  src.connect(filter);
  filter.connect(gain);
  gain.connect(audio.master);
  src.start(t0);
}

/** Play the sound for one world event (or a UI click). */
export function playEvent(audio, name) {
  if (!audio.ctx && name !== 'click') return; // stay silent until a gesture unlocks audio
  switch (name) {
    case 'shoot': tone(audio, 720, 0.09, 'square', 240); break;
    case 'hit': noise(audio, 0.18, 900); tone(audio, 160, 0.18, 'sawtooth', 60); break;
    case 'survey': tone(audio, 523, 0.12, 'sine'); setTimeout(() => tone(audio, 784, 0.16, 'sine'), 110); setTimeout(() => tone(audio, 1047, 0.22, 'sine'), 230); break;
    case 'pickup': tone(audio, 880, 0.1, 'sine', 1320); break;
    case 'droneDown': noise(audio, 0.35, 1400); tone(audio, 220, 0.3, 'sawtooth', 50); break;
    case 'win': [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(audio, f, 0.3, 'triangle'), i * 140)); break;
    case 'lose': tone(audio, 220, 0.7, 'sawtooth', 55); break;
    case 'click': tone(audio, 660, 0.06, 'sine'); break;
    case 'refuel': break; // a soft loop would nag; the HUD flash says it instead
    default: break;
  }
}

export function unlockAudio(audio) {
  ensure(audio);
}
