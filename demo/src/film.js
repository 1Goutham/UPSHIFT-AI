// Upshift AI, the film. One shot over a bed of 57,600 pins.
// render(t) draws the exact frame for time t; nothing depends on the clock.
import * as THREE from "three";
import { Bed, LIGHT, NX, NZ, pass, pinMap, px2x, px2z, target } from "./bed.js";
import { Blocks, font, Hammer, Panel, Title } from "./objects.js";
import { clamp, E, lerp, path, rng, seg } from "./util.js";
import robotUrl from "../img/robot.png";
import hammerUrl from "../img/hammer.png";
import lightUrl from "../fonts/outfit-latin-300-normal.woff";
import boldUrl from "../fonts/outfit-latin-600-normal.woff";

export const DUR = 15;
const W = 1920, H = 1080;
/* ------------------------------- timeline ------------------------------- */
const T = {
  pin: 0.3, type: 0.95, mark: 2.45,
  open: 3.75, deep: 5.05, refine: 5.6, shut: 7.65,
  drop: 7.95, markFill: 9.0, hit: 9.62, close: 10.05, sink: 11.0,
  bars: 11.15, fall: 12.35, title: 12.6, robot: 13.35,
};
const HIT = [-6.1, -3.36]; // where the hammer lands: the first row of filler
const CUES = [];
const cue = (t, kind, v = 0) => CUES.push({ t, kind, v });

const image = (u) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = u; });

export async function create(host, { samples = 8 } = {}) {
  await Promise.all(["300 40px Outfit", "400 40px Outfit", "500 40px Outfit", "600 40px Outfit", '400 20px "Anon"'].map((f) => document.fonts.load(f)));
  const [robot, hammerImg, fl, fb] = await Promise.all([image(robotUrl), image(hammerUrl), font(lightUrl), font(boldUrl)]);

  const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(1); renderer.setSize(W, H); renderer.autoClear = false;
  renderer.shadowMap.enabled = true; renderer.shadowMap.autoUpdate = false; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.toneMapping = THREE.NoToneMapping;
  host.prepend(renderer.domElement);

  /* ------------------------------- maps -------------------------------- */
  const text = (g, s, x, y, size, h, { tint = "00", lime = "00", align = "center", weight = 600 } = {}) => {
    g.font = `${weight} ${size}px "Outfit"`; g.textAlign = align; g.textBaseline = "alphabetic";
    g.fillStyle = `#${Math.round((h / 4) * 255).toString(16).padStart(2, "0")}${tint}${lime}`; g.fillText(s, x, y);
  };
  const blank = pinMap(() => {});
  const L1 = 83, L2 = 122, SZ = 40;
  let coolX = 0;
  const prompt = (marked) => pinMap((g) => {
    text(g, "build me a", 160, L1, SZ, 0.62);
    g.font = `600 ${SZ}px "Outfit"`; const w = g.measureText("cool website").width, x = 160 - w / 2, cw = g.measureText("cool").width;
    text(g, "cool", x, L2, SZ, marked ? 0.95 : 0.62, { align: "left", tint: marked ? "ff" : "00" });
    text(g, "website", x + w, L2, SZ, 0.62, { align: "right" }); coolX = px2x(x + cw / 2);
  });
  const mPrompt = prompt(false), mMark = prompt(true);
  const digits = (s) => pinMap((g) => text(g, s, 178, 158, 54, 0.75, { weight: 600, lime: s === "16" ? "ff" : "00" }));
  const m25 = digits("25"), m16 = digits("16");
  const rb = rng(3);
  const mBars = pinMap((g) => { for (let i = 0; i < 30; i++) { const h = 0.5 + i * 0.07 + rb() * 0.95 + (i === 29 ? 0.5 : 0), v = Math.round((Math.min(3.9, h) / 4) * 255).toString(16).padStart(2, "0"); g.fillStyle = `#${v}00${i > 21 ? "ff" : "00"}`; g.fillRect(12 + i * 10, 78, 7, 16); } });
  const steps = [
    { at: -9, map: blank, from: [0, 0] },
    { at: T.type, map: mPrompt, from: [-11.6, 0], dir: [1, 0], speed: 17, dur: 0.62 },
    { at: T.mark, map: mMark, from: [coolX, 2.4], speed: 30, dur: 0.5 },
    { at: T.open - 0.35, map: blank, from: [0, 0.5], speed: 34, dur: 0.45 },
    { at: T.drop + 0.55, map: m25, from: [0, 5], speed: 14, dur: 0.6 },
    { at: T.hit, map: m16, from: HIT, speed: 26, dur: 0.7 },
    { at: T.sink, map: blank, from: [0, 0], speed: 60, dur: 0.18 },
    { at: T.bars, map: mBars, from: [-15, 0], dir: [1, 0], speed: 30, dur: 0.7 },
    { at: T.fall, map: blank, from: [15, 0], dir: [-1, 0], speed: 60, dur: 0.4 },
  ];

  /* ------------------------------- scenes ------------------------------ */
  const bed = new Bed(), bedScene = new THREE.Scene(), objects = new THREE.Scene();
  bedScene.add(bed.mesh);
  const sun = new THREE.DirectionalLight(0xfff6ea, 2.9); sun.position.copy(LIGHT).multiplyScalar(30); sun.castShadow = true; sun.shadow.mapSize.set(1536, 1536);
  Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12, near: 5, far: 60 }); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03; sun.shadow.radius = 5;
  objects.add(sun, sun.target);
  objects.environment = studio(renderer);
  const panel = new Panel(hammerImg), blocks = new Blocks(HIT), hammer = new Hammer(HIT), title = new Title(fl, fb, robot);
  const puck = new THREE.Mesh(new THREE.SphereGeometry(0.34, 40, 24), new THREE.MeshStandardMaterial({ color: 0xff5b1f, roughness: 0.18, envMapIntensity: 1.1 })); puck.castShadow = true;
  objects.add(panel.g, blocks.g, hammer.g, title.g, puck);

  bed.ripples = [[-11.4, -1.4, T.pin + 0.05, 0.16], [coolX, 2.4, T.mark, 0.3], [0, 0.4, T.open - 0.2, 0.35], [0, 0.4, T.refine, 0.3], [0, 0.4, T.shut + 0.25, 0.4], [HIT[0], HIT[1], T.hit, 0.95], [-6.1, 0.5, T.robot, 0.75]];

  /* ------------------------------- camera ------------------------------ */
  //            t     position             target            aperture
  const cam = path([
    [0.0, -13.4, 0.95, 2.1, -11.4, 0.3, -1.4, 0.055],
    [0.95, -12.2, 2.2, 4.4, -10.2, 0.2, -1.2, 0.06],
    [2.2, -0.8, 22.0, 18.0, 0, 0.2, 1.1, 0.1],
    [3.4, 1.4, 23.2, 16.0, 0.1, 0.2, 1.1, 0.1],
    [4.7, -6.4, 12.8, 18.4, -2.9, 1.5, 0.7, 0.13],
    [6.1, -4.4, 13.8, 17.2, -3.1, 1.6, 0.6, 0.12],
    [7.5, -0.6, 13.6, 17.6, -3.0, 1.4, 0.6, 0.12],
    [8.7, 0.4, 19.5, 18.5, 0, 0, 0.9, 0.12],
    [9.55, -4.6, 11.2, 17.0, -1.3, 0.7, -0.5, 0.15],
    [10.4, -0.4, 22.0, 18.0, 0, 0, 1.6, 0.1],
    [11.3, -13.5, 5.6, 15.0, -2.6, 0.9, -0.2, 0.13],
    [12.35, 6.5, 6.4, 17.5, 1.2, 0.7, 0, 0.12],
    [13.35, 0.4, 20.4, 11.6, -0.2, 0, 0.95, 0.08],
    [15.0, -0.2, 21.0, 8.4, -0.2, 0, 0.95, 0.03],
  ]);
  const camera = new THREE.PerspectiveCamera(30, W / H, 0.1, 120);

  /* -------------------------------- post ------------------------------- */
  const beauty = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, depthBuffer: true });
  const sum = target(W, H, { type: THREE.FloatType });
  const add = pass(`varying vec2 vUv; uniform sampler2D m; uniform float k; void main(){ gl_FragColor = vec4(min(texture2D(m, vUv).rgb, vec3(12.))*k, k); }`, { m: { value: beauty.texture }, k: { value: 1 } });
  let addMat; add.run(renderer, sum);
  const b1 = target(480, 270, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }), b2 = b1.clone();
  const bright = pass(`varying vec2 vUv; uniform sampler2D m; void main(){ vec3 c=vec3(0.); for(int x=0;x<4;x++) for(int y=0;y<4;y++) c+=texture2D(m, vUv+(vec2(x,y)-1.5)/vec2(${W}.,${H}.)).rgb; c/=16.; float l=max(c.r,max(c.g,c.b)); gl_FragColor=vec4(c*smoothstep(1.3,2.6,l),1.); }`, { m: { value: sum.texture } });
  const blur = pass(`varying vec2 vUv; uniform sampler2D m; uniform vec2 d; void main(){ vec3 c=vec3(0.); float w=0.; for(int i=-14;i<=14;i++){ float g=exp(-float(i*i)/70.); c+=texture2D(m, vUv+d*float(i)).rgb*g; w+=g; } gl_FragColor=vec4(c/w,1.); }`, { m: { value: null }, d: { value: new THREE.Vector2() } });
  const grade = pass(`varying vec2 vUv; uniform sampler2D m, b; uniform float f, exposure;
    float hash(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
    vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
    void main(){
      vec2 q = vUv-.5; vec3 c = texture2D(m, vUv).rgb + texture2D(b, vUv).rgb*.42;
      c *= exposure*(1.-dot(q,q)*.75); c = aces(c*.82);
      c = mix(c*12.92, 1.055*pow(c, vec3(1./2.4))-.055, step(.0031308, c));
      c += (hash(vec3(gl_FragCoord.xy, f))-.5)*.022; gl_FragColor = vec4(c,1.);
    }`, { m: { value: sum.texture }, b: { value: b1.texture }, f: { value: 0 }, exposure: { value: 1 } });
  // additive accumulation
  const accScene = new THREE.Scene(), accCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  addMat = new THREE.ShaderMaterial({ uniforms: add.u, vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`, fragmentShader: `varying vec2 vUv; uniform sampler2D m; uniform float k; void main(){ gl_FragColor = vec4(min(texture2D(m, vUv).rgb, vec3(12.))*k, 1.); }`, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation, depthTest: false, depthWrite: false, transparent: true });
  const accQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), addMat); accQuad.frustumCulled = false; accScene.add(accQuad);

  const captions = buildCaptions(host);
  cues();

  /* ------------------------------- update ------------------------------ */
  function pose(t) {
    // the panel: surfaces through a well in the bed, then goes back down the same way
    const up = E.inOut(seg(t, T.open - 0.3, T.open + 0.6)), dn = E.inOut(seg(t, T.shut - 0.1, T.shut + 0.55)), rise = up * (1 - dn);
    panel.g.visible = rise > 0.001;
    const tilt = E.inOut(seg(t, T.open + 0.05, T.open + 0.85)) * (1 - E.inOut(seg(t, T.shut - 0.35, T.shut + 0.2)));
    panel.g.position.set(0, lerp(-2.6, 1.9, rise) + Math.sin(t * 1.4) * 0.05 * rise, 0.5); panel.g.rotation.set(tilt * 0.42, 0, 0);
    bed.heights.u.well.value.set(0, 0.5, 4.95, 4.6);
    bed.heights.u.wellDepth.value = 2.6 * E.inOut(seg(t, T.open - 0.45, T.open)) * (1 - E.inOut(seg(t, T.shut + 0.3, T.shut + 0.75)));
    // touch: a small orange ball does the pressing
    panel.g.updateMatrixWorld();
    const P = [[4.4, 9.5, 9, 4.55], [0, 1.75, 2.25, 4.93], [0, 0.98, 2.25, 5.05], [-0.4, 1.7, 2.6, 5.22], [-2.1, 1.7, 3.45, 5.48], [-2.1, 0.96, 3.45, 5.6], [-2.1, 1.7, 3.5, 5.76], [-6, 10, 10, 6.3]];
    puck.visible = t > P[0][3] && t < P.at(-1)[3];
    if (puck.visible) { const v = path(P.map(([x, y, z, k]) => [k, x, y, z]))(t); puck.position.set(...v).applyMatrix4(panel.g.matrixWorld); }
    blocks.draw(t, { drop: T.drop, mark: T.markFill, hit: T.hit, close: T.close, sink: T.sink }, bed);
    hammer.draw(t, T); title.draw(t, T);
    const pin = E.spring(seg(t, T.pin, T.pin + 0.4)) * (1 - E.inOut(seg(t, T.type + 0.1, T.type + 0.6)));
    bed.heights.u.seedPin.value.set(-11.35, -1.35, pin);
    bed.mat.uniforms.glow.value.set(-11.35, 0.75, -1.35, pin * 5);
    bed.mat.uniforms.key.value = lerp(0.1, 1, E.inOut(seg(t, 0.7, 2.0)));
    // raking light follows the scan for vague words
    const sw = seg(t, 1.95, 2.75); bed.mat.uniforms.sweep.value.set(lerp(-15, 15, sw), Math.sin(sw * Math.PI) * 1.5);
    bed.heights.u.idle.value = 1 - 0.8 * seg(t, T.title, T.title + 1);
  }
  const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
  const eye = new THREE.Vector3(), aim = new THREE.Vector3(), right = new THREE.Vector3(), upv = new THREE.Vector3();

  function render(t, N = samples) {
    t = clamp(t, 0, DUR);
    renderer.setRenderTarget(sum); renderer.setClearColor(0x000000, 0); renderer.clear();
    panel.g.visible = t > T.open - 0.4 && t < T.shut + 0.7;
    if (panel.g.visible) panel.draw(t, T);
    for (let i = 0; i < N; i++) {
      const ti = clamp(t + (N > 1 ? (((i + 0.5) / N - 0.5) * 0.55) / 60 : 0), 0, DUR);
      pose(ti);
      const v = cam(ti), shake = ti > T.hit ? Math.exp(-(ti - T.hit) * 7) * 0.32 : 0;
      eye.set(v[0] + shake * Math.sin(ti * 95), v[1] + shake * Math.cos(ti * 118), v[2]); aim.set(v[3], v[4] + shake * 0.4 * Math.sin(ti * 140), v[5]);
      camera.position.copy(eye); camera.up.set(0, 1, 0); camera.lookAt(aim); camera.updateMatrixWorld();
      // lens: jitter the eye over a disc, keep the focal plane still
      const r = Math.sqrt((i + 0.5) / N) * v[6], a = i * 2.39996; right.setFromMatrixColumn(camera.matrixWorld, 0); upv.setFromMatrixColumn(camera.matrixWorld, 1);
      if (N > 1) { camera.position.addScaledVector(right, r * Math.cos(a)).addScaledVector(upv, r * Math.sin(a)); camera.lookAt(aim); }
      camera.setViewOffset(W, H, N > 1 ? halton(i + 1, 2) - 0.5 : 0, N > 1 ? halton(i + 1, 3) - 0.5 : 0, W, H);
      camera.updateMatrixWorld();
      bed.update(renderer, ti, steps, objects, i === 0); renderer.shadowMap.needsUpdate = i === 0;
      renderer.setRenderTarget(beauty); renderer.setClearColor(0x000000, 1); renderer.clear();
      renderer.render(bedScene, camera); renderer.render(objects, camera);
      add.u.k.value = 1 / N; renderer.setRenderTarget(sum); renderer.render(accScene, accCam);
    }
    bright.run(renderer, b1);
    for (const s of [1, 2.2]) { blur.u.m.value = b1.texture; blur.u.d.value.set(s / 480, 0); blur.run(renderer, b2); blur.u.m.value = b2.texture; blur.u.d.value.set(0, s / 270); blur.run(renderer, b1); }
    grade.u.f.value = Math.round(t * 60) % 997; grade.u.exposure.value = E.out(seg(t, 0, 0.35));
    grade.run(renderer, null);
    captions(t);
  }
  const px = new Float32Array(4);
  const time = (f) => { const a = performance.now(); f(); renderer.readRenderTargetPixels(sum, 0, 0, 1, 1, px); return Math.round(performance.now() - a); };
  const profile = (t) => { render(t, 1); return { bed: time(() => bed.update(renderer, t, steps, objects)), pins: time(() => { renderer.setRenderTarget(beauty); renderer.clear(); renderer.render(bedScene, camera); }), objects: time(() => renderer.render(objects, camera)), acc: time(() => { renderer.setRenderTarget(sum); renderer.render(accScene, accCam); }), one: time(() => render(t, 1)) }; };
  return { render, profile, cues: CUES, dur: DUR };
}

/** Studio: big soft boxes, for reflections on steel, card and keys. */
function studio(renderer) {
  const s = new THREE.Scene(), box = (w, h, x, y, z, k) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(k, k, k * 1.02), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
  s.background = new THREE.Color(0.045, 0.047, 0.052);
  box(9, 5, -5, 8, -4, 7); box(3, 9, 9, 3, 1, 3.2); box(12, 1.2, 0, 4, 10, 2.2); box(2, 6, -9, 2, 4, 1.4);
  const g = new THREE.PMREMGenerator(renderer), t = g.fromScene(s, 0.03).texture; return t;
}

/* ------------------------------- captions ------------------------------- */
// Set in Outfit's variable weight. Each word climbs out of its own baseline while its
// weight swells from hairline to final, then leaves the same way. No fades.
const CAPS = [
  [2.55, 3.7, "It finds what's", "vague."],
  [5.75, 7.6, "Then makes it", "precise."],
  [9.95, 11.15, "Same ask.", "Fewer tokens."],
  [11.4, 12.5, "Every saving,", "counted."],
];
function buildCaptions(host) {
  const root = document.createElement("div"); root.className = "caps"; host.append(root);
  const all = CAPS.map(([a, b, l1, l2]) => {
    const el = document.createElement("div"); el.className = "cap";
    const words = [];
    [l1, l2].forEach((l, li) => { const line = document.createElement("div"); l.split(" ").forEach((w) => { const m = document.createElement("span"); m.className = "slot"; const s = document.createElement("span"); s.textContent = w; m.append(s); line.append(m, " "); words.push([s, li]); }); el.append(line); });
    root.append(el); return { a, b, el, words };
  });
  const end = document.createElement("div"); end.className = "end";
  end.innerHTML = `<div class="tools">${["ChatGPT", "Claude", "Gemini", "Grok"].map((s) => `<span class="slot"><span>${s}</span></span>`).join("")}</div><div class="mark"><span class="slot"><span>[ Upshift AI ]</span></span></div>`;
  root.append(end);
  const tools = [...end.querySelectorAll(".tools .slot > span")], mark = end.querySelector(".mark .slot > span");
  const put = (s, p, q, w0, w1) => { const e = E.out(p); s.style.transform = `translateY(${(1 - e) * 112 - E.in(q) * 112}%)`; s.style.fontWeight = String(Math.round(lerp(w0, w1, E.inOut(clamp(p))))); };
  return (t) => {
    for (const c of all) {
      const on = t > c.a && t < c.b + 0.5; c.el.style.display = on ? "block" : "none"; if (!on) continue;
      c.words.forEach(([s, li], i) => put(s, seg(t, c.a + i * 0.07, c.a + i * 0.07 + 0.7), seg(t, c.b + i * 0.025, c.b + i * 0.025 + 0.3), 100, li ? 600 : 300));
    }
    end.style.display = t > T.robot ? "block" : "none";
    tools.forEach((s, i) => put(s, seg(t, 13.65 + i * 0.06, 14.3 + i * 0.06), 0, 100, 400)); put(mark, seg(t, 13.5, 14.15), 0, 400, 400);
  };
}

/* --------------------------------- sound --------------------------------- */
function cues() {
  cue(T.pin, "pin"); cue(0.0, "drone"); for (let i = 0; i < 20; i++) cue(T.type + 0.12 + i * 0.062, "pins", i);
  cue(T.mark, "mark"); cue(T.open - 0.35, "rise"); cue(T.open + 0.45, "lock"); cue(T.deep, "key", 0); cue(T.refine, "key", 1); cue(T.refine + 0.5, "flip"); cue(T.refine + 0.62, "flip");
  for (let i = 0; i < 5; i++) cue(T.refine + 0.5 + i * 0.1, "line", i); cue(T.refine + 1.35, "ding"); cue(T.shut, "fallaway");
  for (let i = 0; i < 21; i++) cue(T.drop + 0.3 + i * 0.036, "block", i);
  cue(T.markFill, "mark"); cue(T.hit - 0.4, "wind"); cue(T.hit, "impact"); for (let i = 0; i < 6; i++) cue(T.hit + 0.2 + i * 0.07, "pins", 12 - i * 2);
  cue(T.close + 0.5, "lock"); cue(T.close + 0.62, "ding"); for (let i = 0; i < 15; i++) cue(T.bars + 0.05 + i * 0.066, "bar", i);
  cue(T.fall, "fallaway"); for (let i = 0; i < 10; i++) cue(T.title + 0.1 + i * 0.055, "letter", i); cue(T.robot, "thump"); cue(T.robot + 0.02, "chord");
}

window.createFilm = create;
