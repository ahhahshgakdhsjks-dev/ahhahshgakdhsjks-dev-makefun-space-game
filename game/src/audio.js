// audio.js — tiny synthesised sound effects, no audio files. One job: make a scan
// answer and a discovery land. Everything is an oscillator blip through WebAudio,
// created lazily on the first player gesture (browsers block audio before that).
export function newAudio() {
  return { ctx: null, muted: false };
}

function context(audio) {
  if (audio.muted) return null;
  try {
    if (!audio.ctx) audio.ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (audio.ctx.state === 'suspended') audio.ctx.resume();
    return audio.ctx;
  } catch {
    return null;
  }
}

function blip(audio, freq, dur, type, gain, when = 0) {
  const ctx = context(audio);
  if (!ctx) return;
  const t = ctx.currentTime + when;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

export function playScan(audio) {
  blip(audio, 880, 0.35, 'sine', 0.12);
  blip(audio, 1320, 0.3, 'sine', 0.06, 0.08);
}

export function playDiscovery(audio) {
  blip(audio, 523, 0.25, 'triangle', 0.14);
  blip(audio, 659, 0.25, 'triangle', 0.14, 0.12);
  blip(audio, 784, 0.45, 'triangle', 0.16, 0.24);
}

export function playThud(audio) {
  blip(audio, 110, 0.2, 'square', 0.1);
}

export function playClick(audio) {
  blip(audio, 660, 0.08, 'sine', 0.07);
}

export function toggleMute(audio) {
  audio.muted = !audio.muted;
  return audio.muted;
}
