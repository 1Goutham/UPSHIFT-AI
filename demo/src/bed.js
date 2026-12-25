// The pin bed: 320 x 180 square pins whose heights form type, charts and waves.
// Heights and shading are computed in two tiny passes (one texel per pin), then
// a single instanced draw reads them.
import * as THREE from "three";

export const NX = 320, NZ = 180, PITCH = 0.1;
export const HMAX = 4; // world units at full red in a map
export const LIGHT = new THREE.Vector3(-0.55, 0.74, -0.42).normalize();
export const px2x = (px) => (px - NX / 2) * PITCH;
export const px2z = (py) => (py - NZ / 2) * PITCH;
const MAXR = 6;

const VS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;
const quad = new THREE.PlaneGeometry(2, 2);
const ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
export function pass(fragmentShader, uniforms) {
  const mat = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader, uniforms, depthTest: false, depthWrite: false });
  const scene = new THREE.Scene();
  const m = new THREE.Mesh(quad, mat);
  m.frustumCulled = false;
  scene.add(m);
  return { u: uniforms, run: (r, target) => { r.setRenderTarget(target); r.render(scene, ortho); } };
}
export const target = (w, h, o = {}) =>
  new THREE.WebGLRenderTarget(w, h, { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false, ...o });

/** Draw a pin map with canvas 2D: red = height, green = orange tint, blue = lime tint. */
export function pinMap(draw) {
  const c = document.createElement("canvas");
  c.width = NX; c.height = NZ;
  const g = c.getContext("2d");
  g.fillStyle = "#000"; g.fillRect(0, 0, NX, NZ);
  draw(g);
  // a pin is either in the letter or not: no half-raised edges
  const d = g.getImageData(0, 0, NX, NZ), a = d.data;
  for (let i = 0; i < a.length; i += 4) { const k = a[i]; let m = 0; for (const o of [-4, 4, -NX * 4, NX * 4]) m = Math.max(m, a[i + o] || 0); if (k === 0) continue; if (k < m * 0.5) a[i] = a[i + 1] = a[i + 2] = 0; else { const f = Math.max(k, m) / k; a[i] = Math.min(255, k * f); a[i + 1] = a[i + 1] > 100 ? 255 : 0; a[i + 2] = a[i + 2] > 100 ? 255 : 0; } }
  g.putImageData(d, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace; t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.flipY = false;
  return t;
}

export class Bed {
  constructor() {
    this.hT = target(NX, NZ); this.sT = target(NX, NZ);
    this.ripples = [];
    this.heights = pass(`
      varying vec2 vUv;
      uniform sampler2D a, b; uniform float t; uniform vec4 wave; /* x, z, start, speed */ uniform vec2 waveDir; uniform float dur;
      uniform vec4 rip[${MAXR}]; /* x, z, start, amp */ uniform vec4 well; /* cx, cz, hx, hz */ uniform float wellDepth; uniform vec3 seedPin; uniform float idle;
      float spring(float x){ return x<=0. ? 0. : x>=1. ? 1. : 1.-exp(-6.*x)*cos(9.5*x)*(1.-x); }
      float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }
      void main(){
        vec2 cell = floor(vUv*vec2(${NX}.,${NZ}.));
        vec2 p = (cell - vec2(${NX / 2}.,${NZ / 2}.) + .5)*${PITCH};
        vec4 A = texture2D(a, vUv), B = texture2D(b, vUv);
        float d = dot(waveDir, waveDir) > 0. ? dot(p - wave.xy, waveDir) : length(p - wave.xy);
        float q = (t - wave.z - d/wave.w - hash(cell)*.07)/dur;
        float s = spring(q), c = smoothstep(0., .35, q);
        float h = mix(A.r, B.r, s)*${HMAX}.;
        vec2 tint = mix(A.gb, B.gb, c);
        float lit = mix(smoothstep(0.,.05,A.r), smoothstep(0.,.05,B.r), c);
        h += idle*(sin(p.x*.8 + t*1.7)*sin(p.y*.9 - t*1.3))*.05;
        /* the travelling front itself lifts the pins a little */
        h += .22*exp(-pow((q-.12)*7., 2.))*step(0., wave.z);
        for (int i=0;i<${MAXR};i++){
          float age = t - rip[i].z; if (age < 0. || age > 2.2) continue;
          float x = length(p - rip[i].xy) - age*13.;
          h += rip[i].w*exp(-x*x*.55)*cos(x*2.1)*exp(-age*1.9);
        }
        vec2 e = abs(p - well.xy) - well.zw;
        float inside = 1. - smoothstep(-.05, .25, max(e.x, e.y));
        h = mix(h, -wellDepth, inside*step(.001, wellDepth));
        float sp = 1. - step(.06, length(p - seedPin.xy));
        h += sp*seedPin.z*.55; tint.y = max(tint.y, sp*seedPin.z*2.5); 
        gl_FragColor = vec4(h, tint, lit);
      }`, {
      a: { value: null }, b: { value: null }, t: { value: 0 }, wave: { value: new THREE.Vector4() }, waveDir: { value: new THREE.Vector2() }, dur: { value: 0.6 },
      rip: { value: Array.from({ length: MAXR }, () => new THREE.Vector4(0, 0, 99, 0)) }, well: { value: new THREE.Vector4() }, wellDepth: { value: 0 }, seedPin: { value: new THREE.Vector3() }, idle: { value: 1 },
    });
    this.shade = pass(`
      varying vec2 vUv; uniform sampler2D h, mask; uniform vec3 L; uniform mat4 lightVP;
      const vec2 px = vec2(1./${NX}., 1./${NZ}.);
      void main(){
        float H = texture2D(h, vUv).r;
        vec2 step2 = L.xz/L.y; float sh = 1.;
        for (int i=1;i<=9;i++){ float y = float(i)*.16*(1.+float(i)*.2); vec2 o = step2*y/${PITCH}*px; float hh = texture2D(h, vUv+o).r; sh = min(sh, 1.-smoothstep(0., .16, hh - H - y)); }
        float ao = 0.;
        for (int x=-2;x<=2;x++) for (int y=-2;y<=2;y++){ if ((x==0&&y==0) || abs(x)+abs(y)==3) continue; float r = length(vec2(x,y)); ao += 1.25*clamp(texture2D(h, vUv+vec2(x,y)*px).r - H, 0., 1.)/(r*r); }
        /* soft shadow of the solid objects, seen from the light */
        vec2 p = (vUv-.5)*vec2(${NX * PITCH},${NZ * PITCH});
        vec4 lp = lightVP*vec4(p.x, H, p.y, 1.); vec2 luv = lp.xy*.5+.5; float m = 0., w = 0.;
        for (int x=-1;x<=1;x++) for (int y=-1;y<=1;y++){ m += texture2D(mask, luv+vec2(x,y)*.0075).r; w += 1.; }
        gl_FragColor = vec4(sh, 1./(1.+ao*.55), 1.-.86*m/w, 1.);
      }`, { h: { value: this.hT.texture }, mask: { value: null }, L: { value: LIGHT }, lightVP: { value: new THREE.Matrix4() } });

    // one pin: a top and four sides (no bottom); height applied in the vertex shader
    const g = new THREE.BoxGeometry(1, 1, 1).toNonIndexed();
    const pos = [], nor = [];
    for (let i = 0; i < g.attributes.position.count; i++) {
      const n = [g.attributes.normal.getX(i), g.attributes.normal.getY(i), g.attributes.normal.getZ(i)];
      if (n[1] < -0.5 || n[2] < -0.5) continue; // never seen: underside, and the face turned from the camera
      pos.push(g.attributes.position.getX(i), g.attributes.position.getY(i) + 0.5, g.attributes.position.getZ(i)); nor.push(...n);
    }
    const ig = new THREE.InstancedBufferGeometry();
    ig.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    ig.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
    const cell = new Float32Array(NX * NZ * 2);
    for (let i = 0; i < NX * NZ; i++) { cell[i * 2] = i % NX; cell[i * 2 + 1] = NZ - 1 - Math.floor(i / NX); } // nearest row first, so hidden pins are never shaded
    ig.setAttribute("cell", new THREE.InstancedBufferAttribute(cell, 2));
    ig.instanceCount = NX * NZ;
    this.mat = new THREE.ShaderMaterial({
      uniforms: { h: { value: this.hT.texture }, s: { value: this.sT.texture }, L: { value: LIGHT }, glow: { value: new THREE.Vector4() }, key: { value: 1 }, sweep: { value: new THREE.Vector2(-99, 0) } },
      vertexShader: `
        attribute vec2 cell; uniform sampler2D h, s;
        varying vec3 vW, vN; varying vec4 vC; varying vec3 vS; varying float vTop, vNb; varying vec2 vF;
        void main(){
          vec2 px = vec2(1./${NX}.,1./${NZ}.), uvc = (cell+.5)*px;
          vC = texture2D(h, uvc); vS = texture2D(s, uvc).xyz; vN = normal; vTop = vC.r;
          vNb = texture2D(h, uvc + normal.xz*px).r;
          float base = -2.;
          vec3 p = vec3((cell.x-${NX / 2}.+.5)*${PITCH} + position.x*${PITCH}*.9, mix(base, vC.r, position.y), (cell.y-${NZ / 2}.+.5)*${PITCH} + position.z*${PITCH}*.9);
          vW = p; vF = position.xz; gl_Position = projectionMatrix*viewMatrix*vec4(p, 1.);
        }`,
      fragmentShader: `
        varying vec3 vW, vN; varying vec4 vC; varying vec3 vS; varying float vTop, vNb; varying vec2 vF;
        uniform vec3 L; uniform vec4 glow; uniform float key; uniform vec2 sweep;
        void main(){
          vec3 graphite = vec3(.017,.018,.020), white = vec3(.70,.70,.67), orange = vec3(1.,.13,.012), lime = vec3(.34,1.,.075);
          vec3 alb = mix(graphite, white, vC.a); alb = mix(alb, orange, clamp(vC.g,0.,1.)); alb = mix(alb, lime, clamp(vC.b,0.,1.));
          vec3 V = normalize(cameraPosition - vW), N = normalize(vN);
          float top = step(.5, N.y);
          /* bevelled rim: the top's edge normal leans outward, so each pin catches light */
          if (top > .5) { vec2 e = smoothstep(.36, .5, abs(vF))*sign(vF); N = normalize(N + vec3(e.x, 0., e.y)*.9); }
          float nl = max(dot(N, L), 0.);
          float sh = vS.x*vS.z;
          float ao = top > .5 ? vS.y*mix(1., vS.z, .35) : mix(.05, .75, smoothstep(0., .8, vW.y - vNb));
          if (top < .5) sh *= smoothstep(-.05, .35, vW.y - vNb);
          vec3 H = normalize(L + V); float sp = pow(max(dot(N,H),0.), 42.);
          vec3 F = normalize(vec3(.75,.28,-.6)); /* cool rim from behind */
          float rim = max(dot(N,F),0.)*.55 + pow(max(dot(N,normalize(F+V)),0.), 26.)*.8;
          vec3 c = alb*(nl*sh*3.0*key*vec3(1.,.97,.92) + ao*(.20+.16*N.y)*mix(.35,1.,key)*vec3(.86,.93,1.) );
          c += (sp*sh*key*.32 + rim*ao*.10)*vec3(.95,.98,1.)*mix(1., .5, vC.a);
          c += alb*rim*ao*.4*key;
          /* raking light that crosses the type */
          float sw = exp(-pow((vW.x - sweep.x)*.55, 2.))*sweep.y; c += alb*sw*ao*2.2 + sw*sp*.6;
          c += lime*clamp(vC.b-1.,0.,2.)*1.8;
          vec3 gd = glow.xyz - vW; float gl = glow.w/(1.+dot(gd,gd)*2.2); c += lime*gl*(.05+alb)*(.4+.6*max(dot(N,normalize(gd)),0.))*ao;
          float r = length(vW.xz/vec2(17.,10.5)); c *= 1. - smoothstep(.62, 1., r);
          gl_FragColor = vec4(c, 1.);
        }`,
    });
    this.mesh = new THREE.Mesh(ig, this.mat);
    this.mesh.frustumCulled = false;

    this.occTarget = new THREE.WebGLRenderTarget(512, 512, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    this.occCam = new THREE.OrthographicCamera(-15, 15, 15, -15, 1, 80);
    this.occCam.position.copy(LIGHT).multiplyScalar(40); this.occCam.up.set(0, 0, -1); this.occCam.lookAt(0, 0, 0); this.occCam.updateMatrixWorld();
    this.shade.u.lightVP.value.multiplyMatrices(this.occCam.projectionMatrix, this.occCam.matrixWorldInverse);
    this.shade.u.mask.value = this.occTarget.texture;
    this.occMat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide });
  }
  /** Same wave as the shader, so solid objects ride it. */
  rippleAt(x, z, t) {
    let h = 0;
    for (const [rx, rz, t0, a] of this.ripples) {
      const age = t - t0;
      if (age < 0 || age > 2.2) continue;
      const d = Math.hypot(x - rx, z - rz) - age * 13;
      h += a * Math.exp(-d * d * 0.55) * Math.cos(d * 2.1) * Math.exp(-age * 1.9);
    }
    return h;
  }
  /** steps: [{at, map, from:[x,z], dir?:[x,z], speed, dur}] in time order. */
  update(renderer, t, steps, objects, shade = true) {
    const u = this.heights.u;
    let i = 0;
    while (i + 1 < steps.length && t >= steps[i + 1].at) i++;
    const s = steps[i];
    u.a.value = (steps[i - 1] ?? s).map; u.b.value = s.map; u.t.value = t; u.dur.value = s.dur ?? 0.6;
    u.wave.value.set(s.from[0], s.from[1], i === 0 ? -50 : s.at, s.speed ?? 20);
    u.waveDir.value.set(...(s.dir ?? [0, 0]));
    const live = this.ripples.filter((r) => t >= r[2] && t < r[2] + 2.2).slice(-MAXR);
    u.rip.value.forEach((v, k) => (live[k] ? v.set(...live[k]) : v.set(0, 0, 99, 0)));
    this.heights.run(renderer, this.hT);
    if (!shade) return; // shading barely moves within one exposure
    // object silhouettes from the light
    // (cut-outs carry their own silhouette material, so they cast their real outline)
    const sm = renderer.shadowMap.enabled; renderer.shadowMap.enabled = false;
    const swapped = [];
    const walk = (o, m) => { m = o.userData.occ ?? m; if (o.isMesh) { swapped.push([o, o.material]); o.material = m; } o.children.forEach((c) => walk(c, m)); };
    walk(objects, this.occMat);
    renderer.setRenderTarget(this.occTarget); renderer.setClearColor(0x000000, 1); renderer.clear(); renderer.render(objects, this.occCam);
    swapped.forEach(([o, m]) => (o.material = m)); renderer.shadowMap.enabled = sm;
    this.shade.run(renderer, this.sT);
  }
}
