// Synthesised soundtrack for the demo: every sound is placed on a cue the film emits,
// so audio and picture stay frame-locked. Small, dry, mechanical sounds in the spirit
// of pocket synths, over a soft pulse. Returns a 48 kHz stereo 16-bit WAV buffer.

const SR = 48000;

function rng(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function soundtrack(cues, seconds) {
  const n = Math.ceil(seconds * SR);
  const L = new Float32Array(n);
  const R = new Float32Array(n);
  const noise = rng(42);

  // add(start, dur, fn(t, i) -> sample, pan -1..1, gain)
  const add = (start, dur, fn, pan = 0, gain = 1) => {
    const s0 = Math.max(0, Math.floor(start * SR));
    const len = Math.min(n - s0, Math.floor(dur * SR));
    const gl = gain * Math.cos(((pan + 1) * Math.PI) / 4);
    const gr = gain * Math.sin(((pan + 1) * Math.PI) / 4);
    for (let i = 0; i < len; i++) {
      const v = fn(i / SR, i);
      L[s0 + i] += v * gl;
      R[s0 + i] += v * gr;
    }
  };
  const env = (t, a, d) => (t < a ? t / a : Math.exp(-(t - a) / d));
  const sine = (f) => (t) => Math.sin(2 * Math.PI * f * t);

  // one-pole filtered noise burst
  const burst = (start, dur, cutoff, gain, pan = 0, decay = 0.02) => {
    let y = 0;
    const k = 1 - Math.exp((-2 * Math.PI * cutoff) / SR);
    add(start, dur, (t) => {
      y += k * (noise() * 2 - 1 - y);
      return y * env(t, 0.0008, decay);
    }, pan, gain);
  };
  const tone = (start, f, dur, gain, pan = 0, shape = sine, a = 0.003, d = 0.08) => {
    const osc = shape(f);
    add(start, dur, (t) => osc(t) * env(t, a, d), pan, gain);
  };
  const sweep = (start, dur, f0, f1, gain, pan = 0) => {
    let ph = 0;
    add(start, dur, (t) => {
      const p = t / dur;
      ph += (2 * Math.PI * (f0 + (f1 - f0) * p * p)) / SR;
      return Math.sin(ph) * Math.sin(Math.PI * p) * 0.6 + (noise() * 2 - 1) * 0.15 * Math.sin(Math.PI * p);
    }, pan, gain);
  };
  const kick = (start, gain, f0 = 140, f1 = 42) => {
    let ph = 0;
    add(start, 0.45, (t) => {
      ph += (2 * Math.PI * (f1 + (f0 - f1) * Math.exp(-t * 28))) / SR;
      return Math.sin(ph) * env(t, 0.001, 0.12);
    }, 0, gain);
  };

  // the bed: hundreds of small pins moving, so clusters of tiny dry taps rather than one sound
  const pins = (start, count, spread, pan, gain, f = 3200) => {
    for (let i = 0; i < count; i++) burst(start + noise() * spread, 0.02, f * (0.6 + noise() * 0.9), gain * (0.4 + noise() * 0.6), pan + (noise() - 0.5) * 0.5, 0.0025);
  };
  // struck wood/plastic: two short inharmonic partials over a click
  const knock = (start, f, gain, pan = 0, d = 0.03) => { tone(start, f, 0.25, gain, pan, sine, 0.0008, d); tone(start, f * 2.76, 0.12, gain * 0.35, pan, sine, 0.0006, d * 0.4); burst(start, 0.02, 5200, gain * 0.8, pan, 0.003); };
  const SCALE = [293.66, 329.63, 369.99, 440, 493.88, 587.33, 659.25, 739.99, 880, 987.77, 1174.66, 1318.5, 1479.98, 1760, 1975.53];
  for (const c of cues) {
    const t = c.t, v = c.v;
    switch (c.kind) {
      case "drone": for (const [f, p, g] of [[73.42, -0.3, 0.1], [73.9, 0.3, 0.1], [110, 0, 0.05], [146.83, 0.2, 0.03]]) add(0, seconds, (u) => Math.sin(2 * Math.PI * f * u) * Math.min(1, u / 1.5) * (0.75 + 0.25 * Math.sin(u * 0.9 + f)), p, g); break;
      case "pin": knock(t, 587.33, 0.2); tone(t + 0.02, 1174.66, 0.9, 0.13, 0, sine, 0.01, 0.3); break;
      case "pins": pins(t, 26, 0.09, -0.8 + v * 0.08, 0.34); knock(t + 0.03, 150 + (v % 4) * 14, 0.1, -0.8 + v * 0.08, 0.03); break;
      case "mark": kick(t, 0.38, 170, 58); tone(t, 440, 0.6, 0.12, -0.3, sine, 0.004, 0.18); tone(t + 0.09, 659.25, 0.7, 0.12, -0.3, sine, 0.004, 0.22); break;
      case "rise": sweep(t, 0.9, 90, 420, 0.2); pins(t, 90, 0.5, 0, 0.16, 2200); break;
      case "fallaway": sweep(t, 0.7, 420, 80, 0.2); pins(t + 0.2, 80, 0.45, 0, 0.16, 2200); break;
      case "lock": kick(t, 0.4, 150, 50); knock(t, 320, 0.2); break;
      case "key": knock(t, v ? 210 : 340, 0.4, 0.1, 0.035); kick(t, v ? 0.45 : 0.2, 160, 60); knock(t + 0.1, v ? 420 : 520, 0.12, 0.1, 0.015); break;
      case "flip": knock(t, 270, 0.24, 0.25, 0.03); break;
      case "line": tone(t, SCALE[5 + v * 2], 0.7, 0.075, -0.4 + v * 0.2, sine, 0.006, 0.24); break;
      case "ding": [880, 1318.5].forEach((f, i) => tone(t + i * 0.07, f, 1, 0.12, 0.25, sine, 0.003, 0.32)); break;
      case "block": knock(t, 230 + ((v * 53) % 160), 0.26, -0.7 + (v % 7) * 0.23, 0.03); break;
      case "wind": sweep(t, 0.4, 120, 700, 0.22, -0.4); break;
      case "impact": kick(t, 1.3, 210, 34); kick(t + 0.005, 0.7, 90, 28); knock(t, 180, 0.7, -0.2, 0.06); burst(t, 0.4, 3200, 0.75, -0.1, 0.05); burst(t + 0.02, 0.9, 420, 0.5, 0, 0.28); [1244, 1873, 2690, 3911].forEach((f, i) => tone(t, f, 1.2, 0.055 / (i * 0.4 + 1), -0.1, sine, 0.001, 0.3)); break;
      case "bar": knock(t, SCALE[v] / 2, 0.16, -0.7 + v * 0.1, 0.05); tone(t, SCALE[v], 0.5, 0.1, -0.7 + v * 0.1, sine, 0.003, 0.14); break;
      case "letter": knock(t, 180 + v * 22, 0.18, -0.4 + v * 0.1, 0.035); break;
      case "thump": kick(t, 0.95, 160, 40); burst(t, 0.2, 1200, 0.35, -0.4, 0.05); break;
      case "chord": [146.83, 220, 293.66, 369.99, 440, 554.37, 880].forEach((f, i) => add(t + i * 0.014, seconds - t, (u) => (Math.sin(2 * Math.PI * f * u) + 0.25 * Math.sin(2 * Math.PI * f * 2.002 * u) * Math.exp(-u * 2)) * Math.min(1, u / 0.03) * Math.exp(-u / 1.5), i % 2 ? 0.4 : -0.4, 0.075)); break;
    }
  }

  // room: a short diffuse tail, so the dry hits sit in one space
  for (const [B, taps] of [[L, [1499, 2473, 3907, 6113]], [R, [1723, 2791, 4297, 5689]]]) {
    const wet = new Float32Array(n);
    for (const d of taps) { let lp = 0; const y = new Float32Array(n); for (let i = d; i < n; i++) { lp += 0.32 * (y[i - d] - lp); y[i] = B[i - d] + lp * 0.74; wet[i] += y[i] * 0.25; } }
    for (let i = 0; i < n; i++) B[i] += wet[i] * 0.22;
  }

  // gentle bus: soft-clip, fade in/out, peak at -1 dBFS
  const fadeIn = 0.02 * SR, fadeOut = 0.5 * SR;
  let peak = 0;
  for (let i = 0; i < n; i++) {
    const g = Math.min(1, i / fadeIn) * Math.min(1, (n - i) / fadeOut);
    L[i] = Math.tanh(L[i] * 1.1) * g;
    R[i] = Math.tanh(R[i] * 1.1) * g;
    peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
  }
  const norm = peak > 0 ? 0.89 / peak : 1;
  const buf = Buffer.alloc(44 + n * 4);
  buf.write("RIFF", 0); buf.writeUInt32LE(36 + n * 4, 4); buf.write("WAVE", 8);
  buf.write("fmt ", 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34);
  buf.write("data", 36); buf.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) {
    buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, L[i] * norm)) * 32767), 44 + i * 4);
    buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, R[i] * norm)) * 32767), 46 + i * 4);
  }
  return buf;
}
