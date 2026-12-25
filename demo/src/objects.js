import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import opentype from "opentype.js";
import { clamp, E, lerp, rng, seg } from "./util.js";

const INK = "#141414";
export function canvas(w, h) { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; }
export function tex(c) { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
const shadowed = (m) => { m.castShadow = m.receiveShadow = true; return m; };
const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.42, metalness: 0, envMapIntensity: 0.55, ...o });

/** A keycap: rounded box with a printed top, and optionally a second legend on its underside. */
function key(w, d, h, color, face, back) {
  const g = new THREE.Group();
  g.add(shadowed(new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 5, Math.min(0.16, h * 0.42)), std({ color }))));
  const legend = (c, up) => {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, d), std({ map: tex(c), transparent: true, polygonOffset: true, polygonOffsetFactor: -2 }));
    p.receiveShadow = true; p.rotation.x = up ? -Math.PI / 2 : Math.PI / 2; p.position.y = (up ? 1 : -1) * (h / 2 + 0.004);
    p.userData.noOcc = true;
    return p;
  };
  if (face) g.add(legend(face, true));
  if (back) g.add(legend(back, false));
  return g;
}
function label(text, w, d, { size = 0.42, weight = 600, color = INK, res = 130 } = {}) {
  const c = canvas(w * res, d * res), g = c.getContext("2d");
  g.font = `${weight} ${size * res}px "Outfit"`; g.fillStyle = color; g.textAlign = "center"; g.textBaseline = "middle";
  g.fillText(text, c.width / 2, c.height / 2 + size * res * 0.04);
  return c;
}

/* ------------------------------- the panel ------------------------------- */
const GAPS = ["Very little to go on", "Undefined quality words", "No audience", "Output format not specified", "No way to tell if it worked", "No constraints", "Nothing is ruled out"];
const REFINED = ["Build a website for {{audience}}.", "Dark, high-contrast look, large type,", "subtle motion. One responsive page.", "Done when it loads in under", "2 seconds on a phone."];
export class Panel {
  constructor(hammerImg) {
    this.W = 10; this.D = 9.2; this.R = 150; // px per unit
    this.g = new THREE.Group(); this.img = hammerImg;
    this.g.add(shadowed(new THREE.Mesh(new RoundedBoxGeometry(this.W, 0.7, this.D, 6, 0.34), std({ color: 0xdcdcd7, roughness: 0.5 }))));
    this.c = canvas(this.W * this.R, this.D * this.R); this.t = tex(this.c);
    const top = new THREE.Mesh(new THREE.PlaneGeometry(this.W, this.D), std({ map: this.t, transparent: true, roughness: 0.6 }));
    top.rotation.x = -Math.PI / 2; top.position.y = 0.354; top.receiveShadow = true; top.userData.noOcc = true; this.g.add(top);
    const wt = { color: "#fff" };
    this.cap = key(2.72, 0.82, 0.3, 0xf6f6f3, null); this.g.add(this.cap);
    this.refine = key(4.15, 1.12, 0.52, 0x101011, label("Refine", 4.15, 1.12, wt), flip(label("Replace", 4.15, 1.12, wt)));
    this.compress = key(4.15, 1.12, 0.52, 0xc4c4be, label("Compress", 4.15, 1.12), flip(label("Copy", 4.15, 1.12)));
    this.g.add(this.refine, this.compress);
  }
  /** Lines of type climb out of their own baseline, each behind its own slot. */
  line(text, x, y, size, weight, color, p, out = 0, align = "left") {
    if (p <= 0 || out >= 1) return;
    const g = this.g2; g.save();
    g.font = `${weight} ${size}px "Outfit"`; g.textAlign = align; g.textBaseline = "alphabetic";
    g.beginPath(); g.rect(0, y - size * 1.02, this.c.width, size * 1.34); g.clip();
    const off = (1 - E.out(clamp(p))) * size * 1.35 - E.in(clamp(out)) * size * 1.35;
    // placeholders the user must fill stay orange, as in the product's "please confirm"
    let cx = x;
    for (const part of align === "left" ? text.split(/(\{\{.*?\}\})/) : [text]) { g.fillStyle = part.startsWith("{{") ? "#e2460b" : color; g.fillText(part, cx, y + off); cx += g.measureText(part).width; }
    g.restore();
  }
  draw(t, T) {
    const g = (this.g2 = this.c.getContext("2d")), R = this.R, W = this.c.width; g.clearRect(0, 0, W, this.c.height);
    const m = 0.78 * R, k = (d, l = 0.6) => seg(t, T.open + d, T.open + d + l), o = (d) => seg(t, T.refine + 0.12 + d, T.refine + 0.12 + d + 0.24), n = (d, l = 0.62) => seg(t, T.refine + 0.36 + d, T.refine + 0.36 + d + l);
    g.globalAlpha = E.out(k(0.1)); g.drawImage(this.img, m - 6, 0.5 * R, 0.42 * R, 0.42 * R); g.globalAlpha = 1;
    this.line("Upshift AI", m + 0.52 * R, 0.84 * R, 0.31 * R, 600, INK, k(0.12));
    this.line("ChatGPT", m + 2.18 * R, 0.84 * R, 0.31 * R, 400, "#8b8b86", k(0.16));
    this.line("7 things to clarify", m, 1.88 * R, 0.68 * R, 600, INK, k(0.2, 0.7), o(0));
    GAPS.forEach((s, i) => {
      const y = (2.68 + i * 0.555) * R, p = k(0.26 + i * 0.045);
      const a = E.out(p) * (1 - o(i * 0.02)); g.fillStyle = "#ff5b1f"; g.beginPath(); g.arc(m + 0.09 * R, y - 0.12 * R, 0.068 * R * a, 0, 7); g.fill();
      this.line(s, m + 0.36 * R, y, 0.36 * R, 400, "#4b4b48", p, o(i * 0.02));
    });
    // slider track, recessed into the body
    const tr = 1 - E.inOut(seg(t, T.refine + 0.1, T.refine + 0.5)); this.track = tr;
    if (tr > 0.01) {
      g.globalAlpha = tr; g.fillStyle = "#c3c3bd"; rr(g, m, 6.34 * R, 8.44 * R, 0.96 * R, 0.26 * R); g.fill();
      g.strokeStyle = "rgba(0,0,0,.16)"; g.lineWidth = 3; rr(g, m + 2, 6.34 * R + 2, 8.44 * R - 4, 0.96 * R, 0.26 * R); g.stroke(); g.globalAlpha = 1;
    }
    this.line("Refined", m, 1.88 * R, 0.68 * R, 600, INK, n(0, 0.7));
    const pill = E.spring(seg(t, T.refine + 1.35, T.refine + 1.9));
    if (pill > 0) { const w = 2.42 * R * clamp(pill, 0, 1.1), h = 0.56 * R, cx = W - m - 1.21 * R; g.fillStyle = "#1c7c34"; rr(g, cx - w / 2, 1.34 * R, w, h, h / 2); g.fill(); g.save(); g.clip(); g.fillStyle = "#fff"; g.font = `500 ${0.31 * R}px "Outfit"`; g.textAlign = "center"; g.fillText("Intent kept", cx, 1.73 * R); g.restore(); }
    REFINED.forEach((s, i) => this.line(s, m, (3.16 + i * 0.83) * R, 0.535 * R, 400, "#1b1b1b", n(0.12 + i * 0.1, 0.75)));
    // key wells
    g.fillStyle = "rgba(0,0,0,.2)"; for (const x of [m - 0.05 * R, m + 4.24 * R]) { rr(g, x, 7.47 * R, 4.25 * R, 1.22 * R, 0.24 * R); g.fill(); }
    this.t.needsUpdate = true;

    const z0 = -this.D / 2, x0 = -this.W / 2;
    const slide = E.spring(seg(t, T.deep, T.deep + 0.4));
    this.cap.position.set(x0 + 0.78 + 1.42 + slide * 2.8, 0.42 - (1 - tr) * 0.5, z0 + 6.82); this.cap.visible = tr > 0.02;
    const press = (a) => Math.sin(Math.PI * seg(t, a - 0.05, a + 0.2));
    // the two keys turn over to show their next legend
    [[this.refine, 0.78 + 2.075, 0], [this.compress, 0.78 + 4.29 + 2.075, 0.07]].forEach(([b, x, d], i) => {
      const f = E.inOut(seg(t, T.refine + 0.24 + d, T.refine + 0.8 + d));
      b.position.set(x0 + x, 0.5 - (i ? 0 : press(T.refine) * 0.2) + Math.sin(f * Math.PI) * 1.0, z0 + 8.08);
      b.rotation.x = f * Math.PI;
    });
    this.legends(g, t, T, slide, tr);
  }
  legends() {
    if (!this.lg) {
      this.lg = ["Quick", "Deep", "Expert"].map((s, i) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.8), std({ map: tex(label(s, 2.6, 0.8, { size: 0.35, weight: 500 })), transparent: true, polygonOffset: true, polygonOffsetFactor: -4 })); p.rotation.x = -Math.PI / 2; p.position.set(-this.W / 2 + 0.78 + 1.42 + i * 2.8, 0.578, -this.D / 2 + 6.82); p.userData.noOcc = true; this.g.add(p); return p; });
    }
    this.lg.forEach((p, i) => { const on = clamp(1 - Math.abs(this.cap.position.x - p.position.x) / 1.6); p.position.y = 0.362 + 0.215 * E.outExpo(on); p.material.opacity = this.track; p.visible = this.track > 0.02; });
  }
}
function flip(c) { const o = canvas(c.width, c.height), g = o.getContext("2d"); g.drawImage(c, 0, 0); return o; }
function rr(g, x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, Math.max(0, Math.min(r, w / 2, h / 2))); }

/* ------------------------------ word blocks ------------------------------ */
// Real output of the product's compressor: 25 to 16 tokens, nothing lost.
export const WORDS = ["Hi!", "Could", "you", "please", "write", "a", "polite", "email", "to", "my", "landlord", "about", "the", "broken", "heating", "in", "flat", "4B?", "Thanks", "in", "advance!"];
const FILL = new Set([0, 1, 2, 3, 18, 19, 20]);
const BH = 0.62, BD = 1.3;
export class Blocks {
  constructor(hit) {
    this.g = new THREE.Group(); this.hit = hit;
    const m = canvas(8, 8).getContext("2d"); m.font = '600 100px "Outfit"';
    const w = WORDS.map((s) => (m.measureText(s).width / 100) * 0.7 + 0.72);
    const lay = (ids, max, zc) => {
      const rows = [[]]; let rw = 0;
      for (const i of ids) { if (rw + w[i] > max) { rows.push([]); rw = 0; } rows.at(-1).push(i); rw += w[i] + 0.14; }
      const out = {};
      rows.forEach((r, k) => { let x = -(r.reduce((s, i) => s + w[i] + 0.14, -0.14)) / 2; r.forEach((i) => { out[i] = [x + w[i] / 2, zc + (k - (rows.length - 1) / 2) * 1.46]; x += w[i] + 0.14; }); });
      return out;
    };
    const all = WORDS.map((_, i) => i), A = lay(all, 17.5, -1.9), B = lay(all.filter((i) => !FILL.has(i)), 17, -1.9);
    const r = rng(11);
    this.items = all.map((i) => {
      const fill = FILL.has(i), b = key(w[i], BD, BH, 0xe4e4df, label(WORDS[i], w[i], BD, { size: 0.7 }));
      const orange = new THREE.Color(0xff4a0d), base = new THREE.Color(0xe4e4df), mat = b.children[0].material;
      this.g.add(b);
      const dx = A[i][0] - hit[0], dz = A[i][1] - hit[1], d = Math.hypot(dx, dz) || 1;
      return { i, b, fill, w: w[i], a: A[i], z: B[i], mat, base, orange, d, vx: (dx / d) * (7 + r() * 5) + (r() - 0.5) * 5, vz: (dz / d) * 5 + (r() - 0.35) * 9, vy: 9 + r() * 5, r: [(r() - 0.5) * 16, (r() - 0.5) * 9, (r() - 0.5) * 16] };
    });
  }
  draw(t, T, bed) {
    this.g.visible = t > T.drop - 0.1 && t < T.sink + 0.8;
    if (!this.g.visible) return;
    for (const o of this.items) {
      const at = T.drop + o.i * 0.036, f = seg(t, at, at + 0.3);
      let [x, z] = o.a, y = BH / 2 + (1 - E.in(f)) * 9, rx = (1 - f) * -0.9, ry = 0, rz = (1 - f) * 0.5;
      if (f >= 1) { const b = seg(t, at + 0.3, at + 0.55); y += Math.abs(Math.sin(b * Math.PI)) * 0.16 * (1 - b); }
      if (o.fill) o.mat.color.lerpColors(o.base, o.orange, E.out(seg(t, T.mark + o.i * 0.012, T.mark + o.i * 0.012 + 0.16)));
      const go = T.hit + o.d / 26;
      if (o.fill && t > go) {
        const u = t - go; x += o.vx * u; z += o.vz * u; y += o.vy * u - 0.5 * 25 * u * u;
        rx = o.r[0] * u; ry = o.r[1] * u; rz = o.r[2] * u; o.b.visible = y > -3;
      } else {
        o.b.visible = f > 0;
        if (!o.fill) { const c = E.inOut(seg(t, T.close + o.i * 0.008, T.close + 0.55 + o.i * 0.008)); x = lerp(x, o.z[0], c); z = lerp(z, o.z[1], c); y += Math.sin(c * Math.PI) * 0.55; }
        const k = Math.max(...[-0.5, 0, 0.5].flatMap((e) => [-0.6, 0, 0.6].map((f) => bed.rippleAt(x + e * o.w, z + f, t)))); y += Math.max(0, k) * 1.08; rx += t > T.hit ? k * 0.1 : 0;
      }
      y -= E.in(seg(t, T.sink + Math.abs(x) * 0.012, T.sink + 0.45 + Math.abs(x) * 0.012)) * 2.6;
      o.b.position.set(x, y, z); o.b.rotation.set(rx, ry, rz);
    }
  }
}

/* -------------------------------- hammer --------------------------------- */
export class Hammer {
  constructor(hit) {
    this.hit = hit; this.len = 7;
    this.g = new THREE.Group(); // origin at the end of the handle; head points to -x
    const steel = std({ color: 0xc9cbd0, metalness: 1, roughness: 0.24, envMapIntensity: 2.6 }), dark = std({ color: 0x75777d, metalness: 0.85, roughness: 0.36, envMapIntensity: 2.2 });
    const wc = canvas(1024, 128), w = wc.getContext("2d"), r = rng(5); w.fillStyle = "#a45a2a"; w.fillRect(0, 0, 1024, 128);
    for (let i = 0; i < 90; i++) { w.strokeStyle = `rgba(${r() > 0.5 ? "60,25,8" : "214,140,84"},${0.08 + r() * 0.2})`; w.lineWidth = 1 + r() * 3; const y = r() * 128; w.beginPath(); w.moveTo(0, y); w.bezierCurveTo(340, y + r() * 16 - 8, 680, y + r() * 16 - 8, 1024, y); w.stroke(); }
    // handle: a lathe with a waist and a swelled grip
    const prof = [[0, 0], [0.26, 0.02], [0.33, 0.25], [0.34, 1.6], [0.25, 3.2], [0.21, 5], [0.24, 6.9], [0.24, 7.5], [0, 7.5]].map(([a, b]) => new THREE.Vector2(a, b));
    const hg = new THREE.LatheGeometry(new THREE.SplineCurve(prof).getPoints(60).map((p) => new THREE.Vector2(Math.max(0, p.x), p.y)), 28);
    const wt = tex(wc); wt.wrapS = wt.wrapT = THREE.RepeatWrapping; wt.rotation = Math.PI / 2;
    const handle = shadowed(new THREE.Mesh(hg, std({ map: wt, roughness: 0.38 }))); handle.rotation.z = Math.PI / 2; handle.scale.z = 1.25; this.g.add(handle);
    const head = new THREE.Group(); head.position.x = -this.len;
    const cyl = (a, b, h, y, m) => { const c = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(a, b, h, 40), m)); c.position.y = y; head.add(c); };
    cyl(0.62, 0.62, 0.34, -1.33, steel); cyl(0.56, 0.62, 0.05, -1.135, steel); cyl(0.4, 0.46, 0.62, -0.82, dark); cyl(0.52, 0.42, 0.22, -0.46, dark);
    const cheek = shadowed(new THREE.Mesh(new RoundedBoxGeometry(1.0, 0.92, 0.94, 5, 0.18), dark)); head.add(cheek);
    // claw: two tapered curved prongs
    const s = new THREE.Shape(); s.moveTo(-0.42, 0); s.bezierCurveTo(-0.4, 0.9, -0.1, 1.55, 0.95, 1.95); s.bezierCurveTo(0.35, 1.35, 0.36, 0.7, 0.42, 0); s.closePath();
    for (const z of [-1, 1]) { const c = shadowed(new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.26, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 3, curveSegments: 20 }), steel)); c.position.set(0, 0.4, z * 0.22 - 0.13); c.rotation.x = z * 0.09; head.add(c); }
    this.g.add(head);
  }
  draw(t, T) {
    this.g.visible = t > T.hit - 0.95 && t < T.hit + 0.85;
    const enter = E.out(seg(t, T.hit - 0.95, T.hit - 0.45)), wind = E.inOut(seg(t, T.hit - 0.55, T.hit - 0.14)), hitp = E.in(seg(t, T.hit - 0.14, T.hit)), rec = E.out(seg(t, T.hit, T.hit + 0.22)), leave = E.in(seg(t, T.hit + 0.22, T.hit + 0.8));
    const a = lerp(-0.55, -1.32, wind) * (1 - hitp) - rec * 0.3 - leave * 0.6;
    this.g.position.set(this.hit[0] + this.len + (1 - enter) * 9 + leave * 9, 2.13 + (1 - enter) * 5 + leave * 7 + wind * (1 - hitp) * 0.7, this.hit[1] + (1 - enter) * 4);
    this.g.rotation.set(0, (1 - enter) * -0.5 - 0.0, a);
  }
}

/* ------------------------------- end title ------------------------------- */
export class Title {
  constructor(light, bold, robot) {
    this.g = new THREE.Group(); this.l = [];
    const mat = std({ color: 0xf4f4f0, roughness: 0.75, envMapIntensity: 0.75 }), S = 1.56;
    const lines = [[["Get ", light], ["more", bold], [" out of", light]], [["every ", light], ["AI", bold], [" :)", light]]];
    lines.forEach((parts, li) => {
      let x = -2.7; const z = 0.3 + li * 1.86;
      for (const [str, font] of parts) for (const ch of str) {
        const gl = font.charToGlyph(ch), adv = (gl.advanceWidth / font.unitsPerEm) * S;
        const sp = new THREE.ShapePath(); let any = false;
        for (const c of gl.getPath(0, 0, S).commands) { any = true; if (c.type === "M") sp.moveTo(c.x, -c.y); else if (c.type === "L") sp.lineTo(c.x, -c.y); else if (c.type === "Q") sp.quadraticCurveTo(c.x1, -c.y1, c.x, -c.y); else if (c.type === "C") sp.bezierCurveTo(c.x1, -c.y1, c.x2, -c.y2, c.x, -c.y); }
        if (any && ch !== " ") {
          const area = sp.subPaths.reduce((s, p) => { const a = THREE.ShapeUtils.area(p.getPoints(8)); return Math.abs(a) > Math.abs(s) ? a : s; }, 0);
          const geo = new THREE.ExtrudeGeometry(sp.toShapes(area > 0), { depth: 0.34, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.03, bevelSegments: 3, curveSegments: 14 });
          geo.computeBoundingBox(); const cx = (geo.boundingBox.min.x + geo.boundingBox.max.x) / 2; geo.translate(-cx, 0, 0);
          const m = shadowed(new THREE.Mesh(geo, mat)); const h = new THREE.Group(); m.rotation.x = -Math.PI / 2; h.add(m); h.position.set(x + cx, 0, z); this.g.add(h);
          this.l.push({ h, x: x + cx, li });
        }
        x += adv;
      }
    });
    // the robot is a paper cut-out: keep it a sheet, with a little card thickness
    const map = new THREE.Texture(robot); map.colorSpace = THREE.SRGBColorSpace; map.needsUpdate = true; map.anisotropy = 8;
    this.r = new THREE.Group(); const w = 5.5, h = (w * robot.height) / robot.width;
    for (let i = 0; i < 6; i++) { const p = shadowed(new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.8, envMapIntensity: 0.5, color: i === 5 ? 0xffffff : 0xb9b4aa }))); p.position.y = i * 0.016; p.rotation.x = -Math.PI / 2; this.r.add(p); }
    const sc = canvas(robot.width, robot.height), sg = sc.getContext("2d"); sg.drawImage(robot, 0, 0); sg.globalCompositeOperation = "source-in"; sg.fillStyle = "#fff"; sg.fillRect(0, 0, sc.width, sc.height);
    this.r.userData.occ = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sc), alphaTest: 0.5, side: THREE.DoubleSide });
    this.g.add(this.r);
  }
  draw(t, T) {
    this.g.visible = t > T.title - 0.3;
    // letters surface through the bed, tipping flat as they clear it
    for (const o of this.l) {
      const d = T.title + (o.x + 2.7) * 0.052 + o.li * 0.16, q = seg(t, d, d + 0.75);
      o.h.position.y = lerp(-2.3, 0.05, E.spring(q)); o.h.rotation.x = (1 - E.out(q)) * 1.15; o.h.visible = q > 0;
    }
    const f = seg(t, T.robot - 0.42, T.robot), b = seg(t, T.robot, T.robot + 0.45);
    this.r.visible = f > 0;
    this.r.position.set(-6.15, 0.14 + (1 - E.in(f)) * 11 + Math.abs(Math.sin(b * Math.PI)) * 0.25 * (1 - b), 0.55 + (1 - f) * 2);
    this.r.rotation.set((1 - f) * 1.1, (1 - f) * -0.9, (1 - f) * 0.5 + Math.sin(b * 12) * 0.03 * (1 - b));
  }
}
export async function font(url) { return opentype.parse(await (await fetch(url)).arrayBuffer()); }
