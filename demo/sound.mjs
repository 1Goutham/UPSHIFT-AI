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
  const square = (f) => (t) => (Math.sin(2 * Math.PI * f * t) > 0 ? 1 : -1);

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

  const PENTA = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.5, 1567.98, 1760];
  for (const c of cues) {
    const t = c.t;
    switch (c.kind) {
      case "blip": tone(t, 1760, 0.25, 0.22, 0, sine, 0.002, 0.06); tone(t + 0.06, 2637, 0.2, 0.1); break;
      case "key": burst(t, 0.05, 3800, 0.35, ((c.v % 5) - 2) * 0.12, 0.008); tone(t, 1900 + (c.v % 3) * 140, 0.03, 0.04); break;
      case "sweep": sweep(t, 0.5, 300, 2400, 0.18, -0.3); break;
      case "mark": tone(t, 988, 0.12, 0.18, 0.2, square, 0.002, 0.03); tone(t + 0.07, 1319, 0.12, 0.14, 0.2, square, 0.002, 0.03); break;
      case "pop": tone(t, [659.25, 783.99, 987.77, 1174.66][c.v], 0.3, 0.2, c.v % 2 ? 0.45 : -0.45, sine, 0.002, 0.09); break;
      case "whooshLow": sweep(t, 0.8, 900, 120, 0.16); break;
      case "whoosh": sweep(t, 0.75, 180, 1500, 0.2); break;
      case "click": burst(t, 0.04, 6000, 0.5, 0.2, 0.004); tone(t, 2200, 0.03, 0.08, 0.2); break;
      case "hinge": kick(t, 0.35, 220, 70); burst(t, 0.12, 900, 0.18, 0, 0.04); break;
      case "chime": [1046.5, 1318.5, 1568].forEach((f, i) => tone(t + i * 0.05, f, 0.6, 0.11, 0.1 * i, sine, 0.004, 0.22)); break;
      case "tick": tone(t, 2400 + c.v * 30, 0.05, 0.05, (c.v % 2) - 0.5, sine, 0.001, 0.015); break;
      case "ding": tone(t, 1567.98, 0.7, 0.16, 0.3, sine, 0.003, 0.25); tone(t + 0.09, 2093, 0.7, 0.12, 0.3, sine, 0.003, 0.25); break;
      case "beeps": [0, 0.07, 0.14].forEach((d, i) => tone(t + d, 1480 - i * 120, 0.06, 0.14, -0.2, square, 0.001, 0.02)); break;
      case "windup": sweep(t, 0.22, 200, 900, 0.16, -0.4); break;
      case "impact": kick(t, 1.0, 180, 36); burst(t, 0.35, 2600, 0.7, 0, 0.06); burst(t + 0.01, 0.6, 500, 0.35, 0, 0.18); break;
      case "odo": burst(t, 0.03, 5200, 0.28, 0.35, 0.004); tone(t, 1250, 0.02, 0.05, 0.35); break;
      case "confirm": tone(t, 1318.5, 0.18, 0.15, 0.4, square, 0.002, 0.05); tone(t + 0.09, 1975.5, 0.25, 0.12, 0.4, square, 0.002, 0.07); break;
      case "arp": tone(t, PENTA[c.v], 0.22, 0.12, -0.6 + c.v * 0.13, square, 0.002, 0.07); tone(t, PENTA[c.v] / 2, 0.22, 0.08, -0.6 + c.v * 0.13, sine, 0.002, 0.09); break;
      case "collapse": sweep(t, 0.45, 1600, 140, 0.2); break;
      case "thump": kick(t, 0.6, 120, 45); break;
      case "chord": [261.63, 329.63, 392, 493.88, 587.33, 783.99].forEach((f, i) => {
        add(t + i * 0.012, seconds - t, (u) => {
          const a = Math.min(1, u / 0.08) * Math.exp(-u / 1.6);
          return (Math.sin(2 * Math.PI * f * u) + 0.3 * Math.sin(2 * Math.PI * f * 2.003 * u)) * a;
        }, i % 2 ? 0.35 : -0.35, 0.07);
      }); break;
      case "kick": kick(t, 0.32); break;
      case "hat": burst(t, 0.06, 9000, 0.12, 0.3, 0.012); break;
    }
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
