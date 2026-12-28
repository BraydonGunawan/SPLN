/* The 3D model. Everything here is built from code: no model files to download.
   main.js calls LeafScene.create(canvas) and then sets view.p (0 to 6) as the page scrolls:
   0 opening, 1 whole diagram, 2 sun, 3 granule, 4 tank, 5 leaf, 6 dew. */
(function () {
'use strict';
const T = window.THREE;
if (!T) return;

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
// 1 while p is near step n, fading to 0 on both sides
const near = (p, n, r = 0.75) => 1 - smooth(r * 0.45, r, Math.abs(p - n));
const V = (x, y, z) => new T.Vector3(x, y, z);

// Same "random" numbers on every visit, so the model always looks the same
let seed = 7;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

const hash = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
function noise(x, y, z) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z);
  const f = t => t * t * (3 - 2 * t), u = f(x - i), v = f(y - j), w = f(z - k);
  const h = (a, b, c) => hash(i + a, j + b, k + c);
  return mix(mix(mix(h(0,0,0), h(1,0,0), u), mix(h(0,1,0), h(1,1,0), u), v),
             mix(mix(h(0,0,1), h(1,0,1), u), mix(h(0,1,1), h(1,1,1), u), v), w);
}
const lump = (d, amp, s) => 1 + amp * (noise(d.x * 2.1 + s, d.y * 2.1, d.z * 2.1) - 0.5) + amp * 0.4 * (noise(d.x * 6 + s, d.y * 6, d.z * 6) - 0.5);
const dirAt = (th, ph) => V(Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph));

// The opening cut into the shells
const CUT_PH = Math.PI * 0.62, CUT_TH = Math.PI * 0.56;

/* A thick shell with a bite taken out of it, so the layers underneath show. */
function shellGeometry(rOut, rIn, amp, s, nTh, nPh) {
  const pos = [], idx = [];
  const R = (d, r) => r * lump(d, amp, s);
  const grid = (A, B, fn) => {
    const base = pos.length / 3;
    for (let a = 0; a <= A; a++) for (let b = 0; b <= B; b++) { const q = fn(a / A, b / B); pos.push(q.x, q.y, q.z); }
    for (let a = 0; a < A; a++) for (let b = 0; b < B; b++) {
      const i = base + a * (B + 1) + b;
      idx.push(i, i + 1, i + B + 1, i + 1, i + B + 2, i + B + 1);
    }
  };
  const at = (th, ph, r) => { const d = dirAt(th, ph); return d.multiplyScalar(R(d, r)); };
  for (const r of [rOut, rIn]) {
    grid(Math.round(nTh * 0.56), nPh, (a, b) => at(a * CUT_TH, mix(CUT_PH, Math.PI * 2, b), r));
    grid(Math.round(nTh * 0.44), nPh, (a, b) => at(mix(CUT_TH, Math.PI, a), b * Math.PI * 2, r));
  }
  grid(30, 4, (a, b) => at(a * CUT_TH, 0, mix(rIn, rOut, b)));
  grid(30, 4, (a, b) => at(a * CUT_TH, CUT_PH, mix(rIn, rOut, b)));
  grid(30, 4, (a, b) => at(CUT_TH, a * CUT_PH, mix(rIn, rOut, b)));
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
const inCut = (th, ph, pad) => th < CUT_TH + pad && ph > -pad && ph < CUT_PH + pad;

/* Many small grains drawn in one go */
function grains(list, detail, material) {
  const m = new T.InstancedMesh(new T.IcosahedronGeometry(1, detail), material, list.length);
  const o = new T.Object3D(), c = new T.Color();
  list.forEach((g, i) => {
    o.position.copy(g.p); o.scale.set(g.r, g.r * (g.sq || 1), g.r); o.rotation.set(i, i * 2, i * 3); o.updateMatrix();
    m.setMatrixAt(i, o.matrix); m.setColorAt(i, c.set(g.c));
  });
  m.castShadow = m.receiveShadow = true;
  return m;
}

/* A crystal: a ball of space sliced flat by many planes, so every face is truly flat */
function crystalGeometry(r, planes) {
  const N = Array.from({ length: planes }, (_, i) => {
    const th = Math.acos(1 - 2 * (i + 0.5) / planes), n = dirAt(th + (rnd() - 0.5) * 0.34, i * 2.399963 + (rnd() - 0.5) * 0.4);
    return { n, h: r * (0.9 + rnd() * 0.1) };
  });
  const pos = [], nor = [], d = V();
  for (const f of N) {
    const u = V(0, 1, 0).cross(f.n).normalize(), v = f.n.clone().cross(u), c = f.n.clone().multiplyScalar(f.h);
    let poly = [[-3, -3], [3, -3], [3, 3], [-3, 3]].map(k => c.clone().addScaledVector(u, k[0]).addScaledVector(v, k[1]));
    for (const g of N) {
      if (g === f) continue;
      const out = [];
      poly.forEach((A, i) => {
        const B = poly[(i + 1) % poly.length], da = A.dot(g.n) - g.h, db = B.dot(g.n) - g.h;
        if (da <= 0) out.push(A);
        if (da * db < 0) out.push(A.clone().lerp(B, da / (da - db)));
      });
      poly = out; if (poly.length < 3) break;
    }
    for (let i = 1; i < poly.length - 1; i++) for (const q of [poly[0], poly[i], poly[i + 1]]) {
      pos.push(q.x, q.y, q.z); d.copy(f.n).lerp(q.clone().normalize(), 0.12).normalize(); nor.push(d.x, d.y, d.z);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
  return g;
}
/* A rough little mineral grain */
function grainGeometry(detail) {
  const g = new T.IcosahedronGeometry(1, detail), P = g.attributes.position, d = V();
  for (let i = 0; i < P.count; i++) {
    d.fromBufferAttribute(P, i).normalize();
    const k = 0.72 + 0.5 * noise(d.x * 1.9 + 5, d.y * 1.9 + 5, d.z * 1.9 + 5) + 0.16 * noise(d.x * 6 + 9, d.y * 6 + 9, d.z * 6 + 9);
    P.setXYZ(i, d.x * k, d.y * k * 0.86, d.z * k);
  }
  g.computeVertexNormals(); return g;
}

const GLASS_V = 'varying vec3 vN; varying vec3 vP; void main(){ vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position,1.); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }';
/* Clear plastic and water drops: see-through in the middle, bright at the rim */
function dewGlass() {
  const m = glass('#cfeec2', 0, 1);
  m.fragmentShader = `uniform vec3 uC, uL; uniform float uO; varying vec3 vN, vP;
      void main(){ vec3 n = normalize(vN), v = normalize(cameraPosition - vP);
        float nv = max(dot(n,v),0.), f = pow(1.-nv, 3.);
        float far = smoothstep(-.35,.75, -dot(normalize(n.xz + 1e-4), normalize(uL.xz)) * (1.-n.y*.6));
        vec3 c = mix(vec3(.02,.10,.04), vec3(.62,.86,.42), far); float a = mix(.30,.42,far) * smoothstep(1.,.55,nv) + .05;
        vec3 h = normalize(uL + v); float s = smoothstep(.986,.992, dot(n,h));
        vec3 r = reflect(-v,n); float w = smoothstep(.0,.9,r.y) * f;
        c = mix(c, vec3(.93,.98,1.), clamp(w*.8 + s,0.,1.)); a = max(a, max(s, f*.8));
        gl_FragColor = vec4(c, a*uO);
        #include <colorspace_fragment>
      }`;
  return m;
}
function glass(color, base, rim, side) {
  return new T.ShaderMaterial({
    transparent: true, depthWrite: false, side: side || T.FrontSide,
    uniforms: { uC: { value: new T.Color(color) }, uA: { value: base }, uR: { value: rim }, uL: { value: V(-0.5, 0.75, 0.4).normalize() }, uO: { value: 1 } },
    vertexShader: GLASS_V,
    fragmentShader: `uniform vec3 uC, uL; uniform float uA, uR, uO; varying vec3 vN, vP;
      void main(){ vec3 n = normalize(vN); vec3 v = normalize(cameraPosition - vP); if(dot(n,v)<0.) n=-n;
        float f = pow(1. - max(dot(n,v),0.), 2.6);
        vec3 h = normalize(uL + v); float s = pow(max(dot(n,h),0.), 260.);
        float w = smoothstep(.80,.86, dot(reflect(-v,n), normalize(vec3(.75,.55,.5)))) * .38;
        float shade = .72 + .28 * n.y;
        vec3 c = mix(uC * shade, vec3(1.), clamp(f*.35 + s + w, 0., 1.));
        gl_FragColor = vec4(c, clamp(uA + f*uR + s + w, 0., 1.) * uO);
        #include <colorspace_fragment>
      }`
  });
}
/* A soft beam of light, from A to B */
function beam(color, rA, rB, strength) {
  const g = new T.CylinderGeometry(rA, rB, 1, 48, 1, true); g.translate(0, -0.5, 0);
  const m = new T.Mesh(g, new T.ShaderMaterial({
    transparent: true, depthWrite: false, side: T.DoubleSide,
    uniforms: { uC: { value: new T.Color(color) }, uS: { value: strength }, uO: { value: 1 } },
    vertexShader: 'varying vec3 vN; varying vec3 vP; varying float vT; void main(){ vT = -position.y; vN = normalize(mat3(modelMatrix) * vec3(normal.x,0.,normal.z)); vec4 w = modelMatrix*vec4(position,1.); vP = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }',
    fragmentShader: `uniform vec3 uC; uniform float uS, uO; varying vec3 vN, vP; varying float vT;
      void main(){ float f = pow(abs(dot(normalize(vN), normalize(cameraPosition - vP))), 2.2);
        float a = f * uS * smoothstep(0.,.12,vT) * (1. - smoothstep(.55,1.,vT));
        float dn = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898,78.233)))*43758.5453) - .5;
        gl_FragColor = vec4(uC, max(0., a*uO + dn*.012*step(.002,a)));
        #include <colorspace_fragment>
      }`
  }));
  m.renderOrder = 5;
  const up = V(0, -1, 0), d = V();
  m.aim = (a, b) => { d.copy(b).sub(a); const l = d.length(); m.position.copy(a); m.scale.set(1, l, 1); m.quaternion.setFromUnitVectors(up, d.divideScalar(l)); };
  return m;
}

/* ---------- The leaf: one long blade that everything happens on ---------- */
const LEAF_A = -13, LEAF_B = 10.5;
const leafHalf = x => 2.5 * Math.pow(clamp((LEAF_B - x) / 9.5), 0.62) + 0.001;
function leafY(x, z) {
  const w = Math.min(1, Math.abs(z) / Math.max(leafHalf(x), 0.4));
  const arch = -1.45 - 0.011 * (x - 1.5) * (x - 1.5);
  return arch + Math.min(1, leafHalf(x) / 2) * (0.42 * Math.pow(w, 1.25) - 0.06 * Math.exp(-z * z * 60) + 0.13 * w * w * Math.sin(x * 1.5 + (z > 0 ? 0 : 2)) - 0.12 * w * w * w);
}
function buildLeaf() {
  const nx = 220, nz = 48, pos = [], uv = [], idx = [];
  for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) {
    const x = mix(LEAF_A, LEAF_B, i / nx), k = (j / nz) * 2 - 1, z = k * leafHalf(x);
    pos.push(x, leafY(x, z), z); uv.push(x / 6, j / nz);
  }
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const a = i * (nz + 1) + j, b = a + nz + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();

  const W = 512, H = 1024;
  const tex = (bump) => {
    const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
    x.fillStyle = bump ? '#777' : '#2c6a2c'; x.fillRect(0, 0, W, H);
    // fine lengthwise fibres
    for (let y = 0; y < H; y += 2) {
      const t = hash(y, 3, 1), a = 0.05 + 0.16 * t;
      x.fillStyle = bump ? (t > 0.5 ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${a})`) : (t > 0.5 ? `rgba(150,196,92,${a})` : `rgba(14,54,26,${a})`);
      x.fillRect(0, y, W, 2);
    }
    // parallel veins
    for (let y = 16; y < H; y += 32) {
      const big = (y / 32 | 0) % 4 === 0, h = big ? 5 : 2;
      x.fillStyle = bump ? (big ? 'rgba(255,255,255,.75)' : 'rgba(255,255,255,.4)') : (big ? 'rgba(140,186,92,.5)' : 'rgba(120,172,80,.24)');
      x.fillRect(0, y, W, h);
      if (bump) { x.fillStyle = 'rgba(0,0,0,.35)'; x.fillRect(0, y + h, W, 3); }
    }
    // midrib
    const m = x.createLinearGradient(0, H / 2 - 40, 0, H / 2 + 40), k = bump ? '255,255,255' : '206,222,158';
    m.addColorStop(0, `rgba(${k},0)`); m.addColorStop(0.35, `rgba(${k},.9)`); m.addColorStop(0.65, `rgba(${k},.9)`); m.addColorStop(1, `rgba(${k},0)`);
    x.fillStyle = m; x.fillRect(0, H / 2 - 40, W, 80);
    const t = new T.CanvasTexture(c); t.wrapS = T.RepeatWrapping; t.anisotropy = 8; if (!bump) t.colorSpace = T.SRGBColorSpace;
    return t;
  };
  const u = { uK: { value: V() }, uFlow: { value: 0 }, uT: { value: 0 } };
  const m = new T.MeshPhysicalMaterial({ map: tex(false), bumpMap: tex(true), bumpScale: 2.2, roughness: 0.52, clearcoat: 0.25, clearcoatRoughness: 0.45, side: T.DoubleSide });
  // When the dew is taken up, light runs along the veins
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWP = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; uniform vec3 uK; uniform float uFlow, uT;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { float d = abs(vWP.x - uK.x); float line = smoothstep(.06,.0,abs(fract(vMapUv.y*8. - .02) - .5) );
          float run = pow(.5 + .5*sin(d*5. - uT*2.4), 4.);
          totalEmissiveRadiance += vec3(.95,.86,.35) * line * run * exp(-d*.9) * uFlow * .55; }`);
  };
  const mesh = new T.Mesh(g, m); mesh.receiveShadow = true; mesh.castShadow = true;
  return { mesh, u };
}

/* ---------- The granule ---------- */
function buildGranule(small) {
  const root = new T.Group(), outer = new T.Group(), mid = new T.Group(), core = new T.Group();
  root.add(outer, mid, core);

  // Photocatalyst coating: a thick skin of fine pale-yellow mineral grains
  const RO = 1.42, RM = 1.2, RC = 1.0;
  const skin = new T.Mesh(shellGeometry(RO, RM + 0.015, 0.09, 3, 90, 110), new T.MeshStandardMaterial({ color: '#d9bd72', roughness: 0.9, side: T.DoubleSide }));
  skin.castShadow = skin.receiveShadow = true; outer.add(skin);
  const cols = ['#f4e3a8', '#efd88c', '#f9efcb', '#e7c86e', '#f6e7b4'], list = [], n = small ? 3400 : 6200;
  for (let i = 0; i < n; i++) {
    const th = Math.acos(1 - 2 * (i + 0.5) / n), ph = (i * 2.399963) % (Math.PI * 2);
    if (inCut(th, ph, 0.015)) continue;
    const d = dirAt(th + (rnd() - 0.5) * 0.02, ph), r = (small ? 0.048 : 0.036) * (0.7 + rnd() * 0.75);
    list.push({ p: d.clone().multiplyScalar(RO * lump(d, 0.09, 3) + r * 0.25), r, c: cols[rnd() * 5 | 0] });
  }
  const face = (rIn, rOut, s, count, out, size, palette) => {
    for (let i = 0; i < count; i++) {
      const f = rnd(), rr = Math.sqrt(mix(rIn * rIn, rOut * rOut, rnd()));
      let th, ph;
      if (f < 0.36) { th = Math.acos(mix(1, Math.cos(CUT_TH), rnd())); ph = 0; }
      else if (f < 0.72) { th = Math.acos(mix(1, Math.cos(CUT_TH), rnd())); ph = CUT_PH; }
      else { th = CUT_TH; ph = rnd() * CUT_PH; }
      const d = dirAt(th, ph);
      out.push({ p: d.clone().multiplyScalar(rr * lump(d, 0.09, s)), r: size * (0.6 + rnd() * 0.8), c: palette[rnd() * palette.length | 0] });
    }
  };
  face(RM + 0.04, RO - 0.02, 3, small ? 800 : 1500, list, small ? 0.04 : 0.032, cols);
  outer.add(grains(list, 1, new T.MeshStandardMaterial({ roughness: 0.72 })));

  // Micronutrients and dispersant
  const m = new T.Mesh(shellGeometry(RM, RC + 0.02, 0.05, 9, 70, 90), new T.MeshStandardMaterial({ color: '#2f7d4a', roughness: 0.62, side: T.DoubleSide }));
  m.castShadow = m.receiveShadow = true; mid.add(m);
  const specks = [], sc = ['#e7a9a0', '#dfe6ea', '#4a5d74', '#66b27a', '#8fcf9a'];
  face(RC + 0.05, RM - 0.03, 9, 420, specks, 0.02, sc);
  for (let i = 0; i < 900; i++) {
    const th = Math.acos(1 - 2 * rnd()), ph = rnd() * 6.283; if (inCut(th, ph, 0.02)) continue;
    const d = dirAt(th, ph); specks.push({ p: d.clone().multiplyScalar(RM * lump(d, 0.05, 9)), r: 0.014 + rnd() * 0.018, c: sc[rnd() * 5 | 0] });
  }
  mid.add(grains(specks, 1, new T.MeshStandardMaterial({ roughness: 0.5 })));

  // Ammonium sulfate core: pale, faceted crystal
  const cm = new T.MeshPhysicalMaterial({ color: '#f1f4f2', roughness: 0.3, clearcoat: 0.6, clearcoatRoughness: 0.2 });
  const c = new T.Mesh(crystalGeometry(RC, 72), cm); c.castShadow = c.receiveShadow = true; core.add(c);
  return { root, outer, mid, core };
}

/* ---------- The spray tank ---------- */
function buildTank() {
  const g = new T.Group();
  const prof = (r, h, k) => {
    const pts = [new T.Vector2(0.001, 0)];
    for (let i = 0; i <= 10; i++) { const a = i / 10 * Math.PI / 2; pts.push(new T.Vector2(r - k + Math.sin(a) * k, k - Math.cos(a) * k)); }
    return { pts, top: h };
  };
  const body = prof(1.12, 2.5, 0.42), pts = body.pts;
  for (let i = 1; i <= 10; i++) pts.push(new T.Vector2(1.12, mix(0.42, 2.05, i / 10)));
  for (let i = 1; i <= 10; i++) { const a = i / 10 * Math.PI / 2; pts.push(new T.Vector2(0.62 + Math.cos(a) * 0.5, 2.05 + Math.sin(a) * 0.34)); }
  pts.push(new T.Vector2(0.62, 2.62));
  const shell = new T.LatheGeometry(pts, 72);
  const back = new T.Mesh(shell, glass('#cfe0e0', 0.16, 0.45, T.BackSide)); back.renderOrder = 1;
  const front = new T.Mesh(shell, glass('#e6f1f0', 0.05, 0.6, T.FrontSide)); front.renderOrder = 4;
  const wp = prof(1.07, 1.65, 0.4).pts; wp.push(new T.Vector2(1.07, 1.65), new T.Vector2(0.001, 1.65));
  const water = new T.Mesh(new T.LatheGeometry(wp, 64), glass('#6fb3bd', 0.3, 0.25, T.FrontSide)); water.renderOrder = 3; water.position.y = 0.04;
  const dark = new T.MeshStandardMaterial({ color: '#1d3127', roughness: 0.45, metalness: 0.25 });
  const steel = new T.MeshStandardMaterial({ color: '#c3cbc9', roughness: 0.28, metalness: 0.9 });
  const add = (geo, mat, x, y, z) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; g.add(m); return m; };
  g.add(back, water, front);
  add(new T.TorusGeometry(0.62, 0.05, 14, 64), dark, 0, 2.62, 0).rotation.x = Math.PI / 2;
  for (const y of [0.55, 1.85]) add(new T.TorusGeometry(1.135, 0.028, 10, 80), dark, 0, y, 0).rotation.x = Math.PI / 2;
  for (let i = 0; i < 9; i++) add(new T.BoxGeometry(i % 4 ? 0.1 : 0.2, 0.014, 0.012), dark, 0.42, 0.72 + i * 0.12, 1.04);
  add(new T.CylinderGeometry(0.17, 0.2, 0.3, 28), dark, 0, -0.1, 0);
  const stir = new T.Group(); g.add(stir);
  const rod = new T.Mesh(new T.CylinderGeometry(0.028, 0.028, 2.5, 14), steel); rod.position.y = 1.65; stir.add(rod);
  for (let i = 0; i < 3; i++) { const b = new T.Mesh(new T.BoxGeometry(0.44, 0.13, 0.025), steel); b.rotation.set(0.5, 0, 0); const h = new T.Group(); b.position.x = 0.24; h.add(b); h.rotation.y = i * 2.094; h.position.y = 0.46; stir.add(h); }
  return { g, stir, dark, steel };
}

/* ---------- The sun ---------- */
function buildSun() {
  const g = new T.Group(), u = { uT: { value: 0 }, uO: { value: 1 } };
  const ball = new T.Mesh(new T.SphereGeometry(1.25, 96, 64), new T.ShaderMaterial({
    uniforms: u,
    vertexShader: 'varying vec3 vO, vN, vP; void main(){ vO = position; vN = normalize(mat3(modelMatrix)*normal); vec4 w = modelMatrix*vec4(position,1.); vP = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }',
    fragmentShader: `uniform float uT; varying vec3 vO, vN, vP;
      float h(vec3 p){ return fract(sin(dot(p, vec3(127.1,311.7,74.7)))*43758.5453); }
      float n(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z); }
      float fb(vec3 p){ float a=0., w=.5; for(int i=0;i<5;i++){ a+=w*n(p); p=p*2.07+3.1; w*=.5; } return a; }
      void main(){ vec3 p = vO*2.3; float q = fb(p + uT*.05); float r = fb(p*2.4 + q*2.6 - uT*.07);
        float mu = max(dot(normalize(vN), normalize(cameraPosition-vP)),0.);
        vec3 c = mix(vec3(.93,.36,.04), vec3(1.,.72,.12), smoothstep(.25,.55,r));
        c = mix(c, vec3(1.,.95,.66), smoothstep(.5,.74,r));
        c *= mix(.80, 1.06, pow(mu,.55)); c = mix(c, vec3(1.,.62,.08), pow(1.-mu,3.)*.6);
        gl_FragColor = vec4(c,1.); }`
  }));
  const halo = new T.Mesh(new T.PlaneGeometry(8, 8), new T.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: u,
    vertexShader: 'varying vec2 vU; void main(){ vU = uv*2.-1.; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'uniform float uO; varying vec2 vU; void main(){ float d = length(vU); float a = pow(max(0., 1. - (d-.3)/.7), 2.6)*.5; gl_FragColor = vec4(1.,.86,.42, min(a,.5)*uO); }'
  }));
  halo.renderOrder = -1;
  g.add(ball, halo);
  return { g, halo, u, ball };
}

function studio(renderer) {
  const s = new T.Scene();
  s.add(new T.Mesh(new T.SphereGeometry(20, 32, 16), new T.ShaderMaterial({ side: T.BackSide,
    vertexShader: 'varying vec3 v; void main(){ v = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'varying vec3 v; void main(){ float t = normalize(v).y; vec3 c = mix(vec3(.16,.24,.14), vec3(.62,.75,.82), smoothstep(-.25,.35,t)); gl_FragColor = vec4(c,1.); }' })));
  const panel = (x, y, z, w, h, k) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(k, k, k * 0.95) })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
  panel(-9, 9, 6, 7, 7, 7); panel(11, 4, 5, 3, 9, 4); panel(0, 13, -3, 9, 4, 4);
  const p = new T.PMREMGenerator(renderer), t = p.fromScene(s, 0.03).texture; p.dispose();
  return t;
}

/* ---------- Putting it together ---------- */
function create(canvas, opts) {
  const small = !!opts.small, calm = !!opts.calm;
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance', preserveDrawingBuffer: !!opts.keep });
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap;
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(32, 1, 0.1, 120);
  scene.environment = studio(renderer);

  const spot = new T.SpotLight('#fff0cf', 0, 0, 0.36, 0.55, 0);
  spot.castShadow = true; spot.shadow.mapSize.set(small ? 1024 : 2048, small ? 1024 : 2048); spot.shadow.bias = -0.0006; spot.shadow.normalBias = 0.02; spot.shadow.radius = 4;
  spot.shadow.camera.near = 1; spot.shadow.camera.far = 24;
  const day = new T.DirectionalLight('#fff3d9', 0);
  day.castShadow = true; day.shadow.mapSize.set(small ? 1024 : 2048, small ? 1024 : 2048); day.shadow.bias = -0.0006; day.shadow.normalBias = 0.03; day.shadow.radius = 4;
  const hemi = new T.HemisphereLight('#dfeefa', '#5d7f4d', 0);
  scene.add(spot, spot.target, day, day.target, hemi);

  const leaf = buildLeaf(), gran = buildGranule(small), tank = buildTank(), sun = buildSun();
  scene.add(leaf.mesh, gran.root, tank.g, sun.g);
  const spotBeam = beam('#ffe9b0', 0.12, 1.75, 0.2), sunBeam = beam('#ffd65c', 0.55, 1.9, 0.5);
  scene.add(spotBeam, sunBeam);

  const L = {}; // where things stand; set by layout()
  let portrait = null, boom = null;
  const sprays = [];

  // Moving grains
  const o = new T.Object3D();
  const pool = (n, color, detail, rough, lumpy) => {
    const m = new T.InstancedMesh(lumpy ? grainGeometry(detail) : new T.IcosahedronGeometry(1, detail), new T.MeshStandardMaterial({ color, roughness: rough }), n);
    m.instanceMatrix.setUsage(T.DynamicDrawUsage); m.frustumCulled = false; scene.add(m);
    m.put = (i, x, y, z, s) => { o.position.set(x, y, z); o.scale.setScalar(Math.max(s, 1e-5)); o.rotation.set(i, i * 1.7, 0); o.updateMatrix(); m.setMatrixAt(i, o.matrix); };
    return m;
  };
  const fall = pool(16, '#ecd68e', 5, 0.85, true); fall.castShadow = true;
  const susp = pool(small ? 260 : 460, '#f3dc8a', 1, 0.7);
  const R1 = Array.from({ length: 600 }, () => [rnd(), rnd(), rnd(), rnd()]);

  const NB = 230, bed = pool(NB, '#f0d679', 5, 0.8, true); bed.castShadow = bed.receiveShadow = true;
  const NG = 54, gas = pool(NG, '#9c5a3a', 3, 0.35), nit = pool(NG, '#f4fbff', 3, 0.2);
  gas.castShadow = nit.castShadow = true;
  gas.material.transparent = true;
  const drops = [], ND = 15;
  const dg = new T.SphereGeometry(1, 48, 32);
  for (let i = 0; i < ND; i++) { const m = new T.Mesh(dg, dewGlass()); m.renderOrder = 6; scene.add(m); drops.push(m); }

  function layout(p) {
    portrait = p;
    Object.assign(L, p
      ? { G0: V(-0.2, 0.42, 0.2), G1: V(-1.45, 3.75, 0), S: V(1.75, 7.6, -4), T: V(1.25, 0.95, -1.1), ts: 0.92, K: V(-1.0, 0, 0.75), sun: 0.95 }
      : { G0: V(-4.6, -0.2, 0.1), G1: V(-5.0, 1.0, 0.1), S: V(-7.7, 5.75, -7), T: V(-0.7, 0.35, -0.5), ts: 1.12, K: V(5.2, 0, 0.75), sun: 1.35 });
    L.K.y = leafY(L.K.x, L.K.z);
    leaf.u.uK.value.copy(L.K);
    if (boom) scene.remove(boom);
    boom = new T.Group(); sprays.length = 0;
    const y = L.K.y + (p ? 1.85 : 2.45), z = L.K.z - 0.35, xs = p ? [-0.55, 0.55] : [-1.35, 0, 1.35];
    const a = V(L.T.x, L.T.y - 0.18 * L.ts, L.T.z), b = V(L.K.x + xs[0] - (p ? 0.3 : 0.4), y, z), c = V(L.K.x + xs[xs.length - 1] + (p ? 0.5 : 0.35), y, z);
    const path = p ? [a, V(a.x, y + 0.02, mix(a.z, z, 0.4)), V(a.x - 0.3, y, z), c, b] : [a, V(a.x + 0.1, a.y - 0.35, a.z + 0.05), V(a.x + 1.0, a.y - 0.38, a.z + 0.2), V(mix(a.x, b.x, 0.62), y - 0.15, z), b, c];
    const tube = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(path, false, 'centripetal'), 140, 0.062, 14), tank.dark); tube.castShadow = true; boom.add(tube);
    for (const dx of xs) {
      const n = new T.Mesh(new T.CylinderGeometry(0.11, 0.055, 0.28, 24), tank.steel); n.position.set(L.K.x + dx, y - 0.17, z); boom.add(n);
      const h = y - 0.3 - L.K.y, m = new T.Mesh(new T.CylinderGeometry(0.03, 0.74, h, 48, 1, true), new T.ShaderMaterial({
        transparent: true, depthWrite: false, side: T.DoubleSide, uniforms: { uT: { value: 0 }, uO: { value: 1 } },
        vertexShader: 'varying vec2 vU; varying vec3 vN,vP; void main(){ vU=uv; vN=normalize(mat3(modelMatrix)*normal); vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
        fragmentShader: `uniform float uT,uO; varying vec2 vU; varying vec3 vN,vP; float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}
          void main(){ float c=floor(vU.x*110.); float y=(1.-vU.y)*9.-uT*5.-h(vec2(c,1.))*20.; float d=step(.45,h(vec2(c,floor(y))))*smoothstep(0.,.25,fract(y))*smoothstep(1.,.5,fract(y));
            float e=pow(abs(dot(normalize(vN),normalize(cameraPosition-vP))),1.2); gl_FragColor=vec4(vec3(1.),(.10+.5*d)*e*mix(1.,.35,1.-vU.y)*uO); }` }));
      m.position.set(L.K.x + dx, y - 0.3 - h / 2, z); m.renderOrder = 5; boom.add(m); sprays.push(m);
    }
    scene.add(boom);
    // Photocatalyst grains and dew on the leaf
    seed = 91;
    const placed = [];
    L.dew = Array.from({ length: ND }, (_, i) => {
      let x, z2, s, tries = 0;
      do { s = i === 0 ? 0.27 : i < 5 ? 0.11 + rnd() * 0.06 : 0.035 + rnd() * 0.05; const r = i === 0 ? 0 : 0.28 + rnd() * 0.85; const a2 = rnd() * 6.283; x = L.K.x + Math.cos(a2) * r; z2 = L.K.z + Math.sin(a2) * r * 0.65; }
      while (placed.some(q => Math.hypot(q.x - x, q.z - z2) < q.s + s) && tries++ < 60);
      const d = { x, z: z2, y: leafY(x, z2), s }; placed.push(d); return d;
    });
    L.bed = Array.from({ length: NB }, (_, i) => {
      let x, z2, s, n = 0;
      do {
        const r = Math.sqrt(rnd()) * (i < 90 ? 0.8 : 2.1), a2 = rnd() * 6.283;
        x = L.K.x + Math.cos(a2) * r * 1.4; z2 = L.K.z + Math.sin(a2) * r * 0.62; s = 0.012 + Math.pow(rnd(), 2.2) * 0.036;
      } while (n++ < 40 && (Math.abs(z2) > leafHalf(x) * 0.85 || L.dew.some((d, j) => j < 5 && Math.hypot(d.x - x, d.z - z2) < d.s * 0.98 + s)));
      return { x, y: leafY(x, z2) + s * 0.4, z: z2, s };
    });
    L.bed.forEach((b2, i) => bed.put(i, b2.x, b2.y, b2.z, b2.s)); bed.instanceMatrix.needsUpdate = true;
    const tx = L.K.x + (p ? -0.1 : 0.2), tz = L.K.z + 0.12, far = b2 => Math.hypot(b2.x - tx, b2.z - tz) - b2.s * 4;
    L.tagGrain = L.bed.reduce((a2, b2) => far(b2) < far(a2) ? b2 : a2);
    L.dew.forEach((d, i) => drops[i].position.set(d.x, d.y + d.s * 0.34, d.z));
  }

  // Views: what to look at, from which side, how much must fit (width, height), and where it sits on screen
  const G = V(), G2 = V(), tgt = V(), views = [];
  function setViews() {
    const p = portrait, C = V;
    views.length = 0;
    const v = (at, dir, w, h, sx, sy) => views.push({ at, dir: dir.normalize(), w, h, sx, sy });
    if (p) {
      v(() => L.G0, C(0.05, 0.13, 1), 3.75, 6.4, 0, 0.05);
      v(() => C(0, 3.35, -0.5), C(0.04, 0.13, 1), 6.7, 15.6, 0, -0.10);
      v(() => L.S, C(0, 0, 1), 3.9, 6, 0, -0.17);
      v(() => G, C(0.05, 0.2, 1), 6.1, 11, 0, -0.16);
      v(() => C(L.T.x, L.T.y + 1.35, L.T.z), C(0.05, 0.22, 1), 4.0, 7.6, 0, -0.17);
      v(() => C(L.K.x, L.K.y + 0.24, L.K.z), C(-0.25, 0.62, 1), 2.1, 3.2, 0, -0.18);
      v(() => C(L.K.x, L.K.y + 0.07, L.K.z), C(0.25, 0.5, 1), 1.15, 1.9, 0, -0.18);
    } else {
      v(() => L.G0, C(0.03, 0.12, 1), 6, 5.5, 0, 0.175);
      v(() => C(-0.4, 1.7, 0), C(0.03, 0.17, 1), 20.6, 11.4, 0, 0.02);
      v(() => L.S, C(0, 0, 1), 8.4, 5.2, -0.17, 0);
      v(() => G, C(0.05, 0.16, 1), 12.4, 5.8, -0.215, 0.02);
      v(() => C(L.T.x, L.T.y + 1.65, L.T.z), C(0.12, 0.2, 1), 9.4, 5.5, -0.17, 0.02);
      v(() => C(L.K.x, L.K.y + 0.24, L.K.z), C(-0.3, 0.52, 1), 3.9, 2.2, -0.17, 0.0);
      v(() => C(L.K.x, L.K.y + 0.06, L.K.z), C(0.35, 0.44, 1), 2.0, 1.12, -0.17, 0.0);
    }
  }

  let W = 1, H = 1;
  function resize(w, h, dpr) {
    W = w; H = h;
    renderer.setPixelRatio(Math.min(dpr || 1, small ? 1.75 : 2)); renderer.setSize(w, h, false);
    const p = w / h < 0.85;
    if (p !== portrait) { layout(p); setViews(); }
  }
  const T32 = 2 * Math.tan(16 * Math.PI / 180);
  const place = (v, out) => {
    const a = W / H, d = Math.max(v.h / T32, v.w / (T32 * a));
    out.d = d; out.t.copy(v.at()); out.dir.copy(v.dir); out.sx = v.sx; out.sy = v.sy; return out;
  };
  const A = { t: V(), dir: V() }, B = { t: V(), dir: V() }, eye = V(), LP = V(), DP = V();
  const view = { p: 0, time: 0, mx: 0.35, my: 0.45, explode: 1 };
  const q = V(), w = V();
  let lx = 0.35, ly = 0.45, lastT = null;

  function frame(now) {
    const dt = lastT === null ? 0 : Math.min(0.05, now - lastT); lastT = now;
    if (!calm) view.time += dt;
    const t = view.time, p = clamp(view.p, 0, 6), P = portrait;
    const e = calm || !dt ? 1 : 1 - Math.exp(-dt * 7);
    lx += (view.mx - lx) * e; ly += (view.my - ly) * e;

    // Objects
    const dawn = smooth(0.1, 0.85, p);
    G.copy(L.G0).lerp(L.G1, smooth(0.1, 1, p)); if (!calm) G.y += Math.sin(t * 0.8) * 0.03;
    // after its own chapter the granule tips into the tank with the others
    const dive = smooth(3.3, 3.95, p);
    G2.copy(G).lerp(q.set(L.T.x, L.T.y + 3.6 * L.ts, L.T.z), dive); G2.y += Math.sin(dive * Math.PI) * 0.8;
    gran.root.position.copy(G2); gran.root.visible = dive < 1;
    gran.root.rotation.set(0.06, mix(-0.12 + lx * 0.22, 0.05, dawn) + (calm ? 0 : Math.sin(t * 0.25) * 0.05), mix(0.1, 0, dawn));
    gran.root.scale.setScalar(mix(1, P ? 0.8 : 0.82, near(p, 1, 0.9)) * mix(1, 0.05, dive));
    const ex = near(p, 3, 0.85) * view.explode, k = P ? 0.72 : 1;
    gran.outer.position.set(-2.0 * ex * k, -0.42 * ex * (P ? 2.6 : 1), -0.5 * ex);
    gran.mid.position.set(0.05 * ex, 0, 0); gran.outer.rotation.y = -0.22 * ex; gran.mid.rotation.y = -0.05 * ex;
    gran.mid.scale.setScalar(1 - 0.06 * ex);
    gran.core.position.set(1.95 * ex * k, 0.5 * ex * (P ? 2.9 : 1), 0.5 * ex); gran.core.scale.setScalar(1 - 0.12 * ex); gran.core.rotation.y = t * 0.12;

    const tk = smooth(0.35, 0.95, p) * (1 - smooth(1.35, 1.9, p) * (1 - smooth(3.25, 3.8, p)));
    tank.g.visible = boom.visible = tk > 0.001;
    tank.g.position.copy(L.T); tank.g.position.y += (1 - tk) * -5; tank.g.scale.setScalar(L.ts * mix(0.9, 1, tk)); tank.stir.rotation.y = t * 1.6;
    boom.position.y = (1 - tk) * -5 + smooth(4.35, 4.85, p) * 5;
    const spray = near(p, 1, 0.8) * tk + near(p, 4, 0.8);
    sprays.forEach(m => { m.visible = spray > 0.01; m.material.uniforms.uO.value = Math.min(1, spray); m.material.uniforms.uT.value = t; });

    const showT = tk * (1 - smooth(4.5, 5, p)), s0 = L.ts;
    fall.visible = susp.visible = showT > 0.01;
    if (showT > 0.01) {
      const ty = tank.g.position.y, wy = ty + 1.65 * s0;
      for (let i = 0; i < 16; i++) {
        const r = R1[i], q = (t * 0.2 + i / 16) % 1, top = wy + 2.2 * s0, y = q < 0.45 ? mix(top, wy, Math.pow(q / 0.45, 1.6)) : wy - (q - 0.45) / 0.55 * 1.25 * s0;
        const melt = q < 0.45 ? smooth(0, 0.06, q) : 1 - smooth(0.45, 0.95, q), a = r[0] * 6.283, rr = 0.36 * Math.sqrt(r[1]) * s0;
        fall.put(i, L.T.x + Math.cos(a) * rr, y, L.T.z + Math.sin(a) * rr, 0.085 * s0 * melt * showT * (0.75 + r[2] * 0.5));
      }
      for (let i = 0; i < susp.count; i++) {
        const r = R1[i], a = r[0] * 6.283 + t * (0.25 + r[3] * 0.4), rr = Math.sqrt(r[1]) * 0.93 * s0, yy = 0.2 + ((r[2] + Math.sin(t * 0.3 + i) * 0.03 + 1) % 1) * 1.38;
        const taper = yy < 0.42 ? 0.78 : 1;
        susp.put(i, L.T.x + Math.cos(a) * rr * taper, ty + yy * s0, L.T.z + Math.sin(a) * rr * taper, (0.011 + r[3] * 0.014) * s0 * showT);
      }
      fall.instanceMatrix.needsUpdate = susp.instanceMatrix.needsUpdate = true;
    }

    // On the leaf: brown nitrogen oxides drift down, touch a lit grain, become pale nitrate
    const on = smooth(0.5, 1, p), chem = near(p, 5, 0.95) + near(p, 1, 0.8) * 0.8, dew = smooth(5.25, 5.9, p);
    bed.visible = on > 0.01;
    gas.visible = chem > 0.01; nit.visible = chem > 0.01 || dew > 0.01;
    if (nit.visible) {
      for (let i = 0; i < NG; i++) {
        const r = R1[i + 60], b = L.bed[i % 90], q = (t * 0.09 + r[0]) % 1, hgt = P ? 1.1 : 0.95;
        const down = clamp(q / 0.62), y = mix(b.y + hgt * (0.7 + r[1] * 0.5), b.y + b.s, Math.pow(down, 1.35)), sw = (1 - down) * 0.3;
        const gx = b.x + Math.sin(t * 0.7 + i) * sw * 0.6 + (r[2] - 0.5) * sw * 2, gz = b.z + Math.cos(t * 0.6 + i * 2) * sw * 0.5;
        const vis = Math.min(1, chem);
        gas.put(i, gx, y, gz, q < 0.62 ? 0.021 * smooth(0, 0.1, q) * vis : 0);
        const born = q > 0.62 ? smooth(0.62, 0.68, q) * (1 - smooth(0.93, 1, q)) : 0, a = r[3] * 6.283;
        let nx = b.x + Math.cos(a) * (b.s + 0.03), nz = b.z + Math.sin(a) * (b.s + 0.03), ny = leafY(nx, nz) + 0.018, ns = 0.019 * born * Math.max(vis, dew);
        if (dew > 0.01) { // nitrate gathers inside the drops, then sinks into the leaf
          const d = L.dew[i % 5], c = (t * 0.16 + r[1]) % 1, rr = d.s * 0.62 * Math.sqrt(r[2]);
          const dx = d.x + Math.cos(a) * rr, dz = d.z + Math.sin(a) * rr;
          nx = mix(nx, dx, dew); nz = mix(nz, dz, dew); ny = mix(ny, d.y + d.s * 0.75 * (1 - c) * (1 - r[2] * 0.6), dew); ns = mix(ns, 0.0125 * smooth(0, 0.15, c) * (1 - smooth(0.86, 1, c)), dew);
        }
        nit.put(i, nx, ny, nz, ns);
      }
      gas.instanceMatrix.needsUpdate = nit.instanceMatrix.needsUpdate = true;
    }
    const dv = Math.max(dew, near(p, 1, 0.8) * 0.8);
    drops.forEach((m, i) => { const s = L.dew[i].s * smooth(i * 0.02, 0.6 + i * 0.02, dv); m.visible = s > 0.002; m.scale.set(s, s * 0.62, s); });
    leaf.u.uFlow.value = dew; leaf.u.uT.value = t;

    // Sun
    const up = smooth(0.3, 1, p);
    sun.g.visible = up > 0.001 && p < 3; sun.g.position.copy(L.S); sun.g.position.y -= (1 - up) * 7; sun.g.scale.setScalar(L.sun); sun.ball.rotation.y = t * 0.04; sun.u.uT.value = t; sun.u.uO.value = up;
    sunBeam.visible = up > 0.01 && p < 2.9; sunBeam.aim(sun.g.position, L.K); sunBeam.material.uniforms.uO.value = up * mix(1, 0.55, smooth(1.3, 2, p)) * (1 - smooth(2.4, 2.9, p));

    // Camera
    const i = Math.min(5, Math.floor(p)), f = p - i;
    place(views[i], A); place(views[i + 1], B);
    const d = Math.exp(mix(Math.log(A.d), Math.log(B.d), f));
    // keep the point of interest steady while the distance changes
    const ft = Math.abs(B.d - A.d) < 0.01 ? f : clamp((d - A.d) / (B.d - A.d));
    tgt.copy(A.t).lerp(B.t, ft); eye.copy(A.dir).lerp(B.dir, f).normalize();
    const sway = mix(0.05, 0.09, dawn);
    eye.applyAxisAngle(V(0, 1, 0), lx * sway * dawn); eye.y += ly * sway * 0.5 * dawn;
    camera.position.copy(tgt).addScaledVector(eye, d); camera.lookAt(tgt);
    camera.aspect = W / H; camera.near = d * 0.08; camera.far = d + 60;
    camera.setViewOffset(W, H, -mix(A.sx, B.sx, f) * W, -mix(A.sy, B.sy, f) * H, W, H);
    camera.updateMatrixWorld();
    sun.halo.quaternion.copy(camera.quaternion);

    // Light. In the opening the spotlight comes from wherever the cursor is.
    const len = Math.hypot(lx, ly), out = 5.6;
    LP.set(lx * out, ly * out * 0.9 + 0.5, 0); LP.z = 1.6 + 5.2 * (1 - Math.min(1, len)); LP.setLength(6.6);
    spot.target.position.copy(G); spot.position.copy(G).add(LP);
    const night = 1 - smooth(0.25, 0.8, p);
    spot.intensity = 8.5 * night; spot.shadow.autoUpdate = night > 0.01;
    spotBeam.visible = night > 0.01; spotBeam.aim(spot.position, G); spotBeam.material.uniforms.uO.value = night * (0.35 + 0.65 * Math.min(1, len * 1.3));
    const c = p < 1.6 ? V(-0.4, 0.5, 0) : p < 3.5 ? G : p < 4.5 ? V(L.T.x, L.T.y + 1, L.T.z) : L.K, span = p < 1.6 ? 11 : p < 4.5 ? 4.5 : 1.7;
    DP.set(-0.62 + lx * 0.25, 1.05, 0.72).normalize();
    day.target.position.copy(c); day.position.copy(c).addScaledVector(DP, 20);
    const sc = day.shadow.camera; if (sc.right !== span) { sc.left = -span; sc.right = span; sc.top = span; sc.bottom = -span; sc.near = 1; sc.far = 45; sc.updateProjectionMatrix(); }
    day.intensity = 3.1 * dawn; day.shadow.autoUpdate = dawn > 0.01;
    hemi.intensity = mix(0.06, 0.75, dawn); scene.environmentIntensity = mix(0.045, 0.55, dawn);
    renderer.render(scene, camera);
  }

  // Points the page's text labels attach to
  const marks = {
    sun: () => q.copy(L.S).add(portrait ? w.set(0, -1.25 * L.sun, 0) : w.set(-1.3 * L.sun, 0, 0)),
    granule: () => q.copy(G).add(w.set(0, 1.25, 0)),
    tank: () => q.copy(L.T).add(portrait ? w.set(-1.13 * L.ts, 0.72 * L.ts, 0) : w.set(1.13 * L.ts, 1.3 * L.ts, 0)),
    leaf: () => q.set(L.K.x + (portrait ? 2.5 : -5), 0, L.K.z + (portrait ? -1.6 : 1.2)).setY(leafY(q.x, q.z)),
    dew: () => q.set(L.K.x - 0.6, 0, L.K.z + 0.3).setY(leafY(q.x, q.z)),
    coat: () => gran.outer.localToWorld(q.set(portrait ? -0.55 : -0.6, portrait ? -1.3 : 1.36, 0.3)),
    micro: () => gran.mid.localToWorld(q.set(portrait ? 0.35 : -0.2, portrait ? -1.13 : 1.2, 0.2)),
    core: () => gran.core.localToWorld(gran.core.worldToLocal(gran.core.getWorldPosition(q)).set(0, 0, 0)).add(w.set(0.1, 0.85, 0.2)),
    nox: () => q.set(L.K.x - (portrait ? 0.35 : 0.75), L.K.y + 0.72, L.K.z),
    grain: () => q.set(L.tagGrain.x, L.tagGrain.y, L.tagGrain.z),
    drop: () => q.set(L.dew[0].x + 0.05, L.dew[0].y + L.dew[0].s * 0.9, L.dew[0].z),
    vein: () => q.set(L.K.x + (portrait ? 0.2 : 0.2), 0, L.K.z + (portrait ? 0.42 : 0.3)).setY(leafY(q.x, q.z))
  };
  const where = name => { const v = marks[name]().project(camera); return [(v.x * 0.5 + 0.5) * W, (-v.y * 0.5 + 0.5) * H]; };
  return { view, frame, resize, where, renderer, scene, camera, parts: { gran, leaf, tank, sun } };
}

window.LeafScene = { create, buildGranule, studio };
})();
