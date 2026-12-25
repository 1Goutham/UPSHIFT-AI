export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const seg = (t, a, b) => clamp((t - a) / (b - a));
export const lerp = (a, b, p) => a + (b - a) * p;
export const E = {
  out: (x) => 1 - Math.pow(1 - x, 4),
  outExpo: (x) => (x >= 1 ? 1 : 1 - Math.pow(2, -10 * x)),
  inOut: (x) => (x < 0.5 ? 8 * x ** 4 : 1 - Math.pow(-2 * x + 2, 4) / 2),
  in: (x) => x * x * x,
  // settles with one soft overshoot, like a damped key
  spring: (x) => (x <= 0 ? 0 : x >= 1 ? 1 : 1 - Math.exp(-6.5 * x) * Math.cos(9 * x) * (1 - x)),
};
export function rng(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** Smooth path through timed keys (cubic Hermite with monotone-ish tangents): the camera never stops dead. */
export function path(keys) {
  return (t) => {
    const n = keys.length;
    if (t <= keys[0][0]) return keys[0].slice(1);
    if (t >= keys[n - 1][0]) return keys[n - 1].slice(1);
    let i = 0;
    while (t > keys[i + 1][0]) i++;
    const a = keys[i], b = keys[i + 1], dt = b[0] - a[0], u = (t - a[0]) / dt;
    const tan = (k, c) => {
      if (k === 0 || k === n - 1) return 0;
      const l = (keys[k][c] - keys[k - 1][c]) / (keys[k][0] - keys[k - 1][0]);
      const r = (keys[k + 1][c] - keys[k][c]) / (keys[k + 1][0] - keys[k][0]);
      return l * r <= 0 ? 0 : (2 * l * r) / (l + r); // harmonic mean: no overshoot past a key
    };
    const u2 = u * u, u3 = u2 * u;
    return a.slice(1).map((_, j) => {
      const c = j + 1;
      return (2 * u3 - 3 * u2 + 1) * a[c] + (u3 - 2 * u2 + u) * dt * tan(i, c) + (-2 * u3 + 3 * u2) * b[c] + (u3 - u2) * dt * tan(i + 1, c);
    });
  };
}
