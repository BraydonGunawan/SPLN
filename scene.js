/* The 3D model. Everything here is built from code: no model files to download.
   main.js calls LeafScene.create(canvas) and then sets view.p (0 to 8) as the page scrolls:
   0 opening, 1 the granule, 2 the factory inside, 3 solar panels, 4 air intake,
   5 storage tank, 6 silo, 7 mineral drums, 8 a real leaf. */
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
  // face: gives a point that this surface should look toward. Surfaces that look the wrong way would throw speckled shadows on themselves.
  const grid = (A, B, fn, face) => {
    const base = pos.length / 3, m = fn(0.5, 0.5), n = fn(0.5, 0.6).sub(m).cross(fn(0.6, 0.5).sub(m)), turn = n.dot(face(m).sub(m)) < 0;
    for (let a = 0; a <= A; a++) for (let b = 0; b <= B; b++) { const q = fn(a / A, b / B); pos.push(q.x, q.y, q.z); }
    for (let a = 0; a < A; a++) for (let b = 0; b < B; b++) {
      const i = base + a * (B + 1) + b;
      if (turn) idx.push(i, i + B + 1, i + 1, i + 1, i + B + 1, i + B + 2); else idx.push(i, i + 1, i + B + 1, i + 1, i + B + 2, i + B + 1);
    }
  };
  const at = (th, ph, r) => { const d = dirAt(th, ph); return d.multiplyScalar(R(d, r)); };
  const gap = () => at(CUT_TH * 0.5, CUT_PH * 0.5, (rIn + rOut) / 2);
  for (const r of [rOut, rIn]) {
    const way = m => m.clone().multiplyScalar(r === rOut ? 2 : 0);
    grid(Math.round(nTh * 0.56), nPh, (a, b) => at(a * CUT_TH, mix(CUT_PH, Math.PI * 2, b), r), way);
    grid(Math.round(nTh * 0.44), nPh, (a, b) => at(mix(CUT_TH, Math.PI, a), b * Math.PI * 2, r), way);
  }
  grid(30, 4, (a, b) => at(a * CUT_TH, 0, mix(rIn, rOut, b)), gap);
  grid(30, 4, (a, b) => at(a * CUT_TH, CUT_PH, mix(rIn, rOut, b)), gap);
  grid(30, 4, (a, b) => at(CUT_TH, a * CUT_PH, mix(rIn, rOut, b)), gap);
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
const inCut = (th, ph, pad) => th < CUT_TH + pad && ph > -pad && ph < CUT_PH + pad;

/* Big jobs are written as generators that pause often. finish() runs one in a single go; slowly() spreads it over many short turns,
   so the page keeps scrolling while a scene is being built. */
const finish = g => { let r; do r = g.next(); while (!r.done); return r.value; };
const slowly = g => new Promise((done, fail) => {
  const turn = () => { const t = performance.now(); try { for (;;) { const r = g.next(); if (r.done) return done(r.value); if (performance.now() - t > 7) break; } } catch (e) { return fail(e); } setTimeout(turn, 4); };
  turn();
});

/* Triangles that meet share their corner points, so the graphics card has far fewer points to work out */
function weld(g) {
  const P = g.attributes.position, N = g.attributes.normal, seen = new Map(), pos = [], nor = [], idx = [];
  for (let i = 0; i < P.count; i++) {
    const k = `${Math.round(P.getX(i) * 1e4)},${Math.round(P.getY(i) * 1e4)},${Math.round(P.getZ(i) * 1e4)}`; let j = seen.get(k);
    if (j === undefined) { j = seen.size; seen.set(k, j); pos.push(P.getX(i), P.getY(i), P.getZ(i)); nor.push(N.getX(i), N.getY(i), N.getZ(i)); }
    idx.push(j);
  }
  const w = new T.BufferGeometry(); w.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); w.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); w.setIndex(idx); return w;
}
const ico = detail => { const g = new T.IcosahedronGeometry(1, detail); return detail ? weld(g) : g; };

/* Joins the parts of a group that never move and share a material, so they are drawn in one go */
function join(root, still) {
  root.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert(), sets = new Map();
  (function walk(n) {
    if (still && still.includes(n)) return;
    if (n.isMesh && !n.isInstancedMesh && n.material.isMeshStandardMaterial && n.geometry.index && !n.children.length) { const k = n.material.uuid + n.castShadow + n.receiveShadow; if (!sets.has(k)) sets.set(k, []); sets.get(k).push(n); }
    n.children.forEach(walk);
  })(root);
  for (const list of sets.values()) {
    if (list.length < 2) continue;
    const a = { position: [], normal: [], uv: [] }, idx = []; let base = 0;
    for (const m of list) {
      const g = m.geometry.clone().applyMatrix4(inv.clone().multiply(m.matrixWorld));
      for (const k in a) for (const v of g.attributes[k].array) a[k].push(v);
      for (const v of g.index.array) idx.push(v + base);
      base += g.attributes.position.count; m.parent.remove(m);
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(a.position, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(a.normal, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(a.uv, 2)); g.setIndex(idx);
    const one = new T.Mesh(g, list[0].material); one.castShadow = list[0].castShadow; one.receiveShadow = list[0].receiveShadow; root.add(one);
  }
}

/* Many small grains drawn in one go. Big crowds cast their shadows with simpler shapes, and leave out grains on the side nobody sees. */
function grains(all, detail, material, hidden) {
  const list = hidden ? all.filter(g => !hidden(g.p)) : all, crowd = all.length > 300;
  const m = new T.InstancedMesh(ico(detail), material, list.length);
  const o = new T.Object3D(), c = new T.Color();
  list.forEach((g, i) => {
    o.position.copy(g.p); o.scale.set(g.r, g.r * (g.sq || 1), g.r); o.rotation.set(i, i * 2, i * 3); o.updateMatrix();
    m.setMatrixAt(i, o.matrix); m.setColorAt(i, c.set(g.c));
  });
  m.castShadow = m.receiveShadow = true;
  if (crowd) {
    const n = all.length, s = new T.InstancedMesh(ico(0), new T.MeshBasicMaterial(), n);
    all.forEach((g, i) => { o.position.copy(g.p); o.scale.setScalar(g.r * 1.1); o.rotation.set(i, i * 2, i * 3); o.updateMatrix(); s.setMatrixAt(i, o.matrix); });
    m.castShadow = false; s.castShadow = true; s.frustumCulled = false; s.count = 0; s.onBeforeShadow = () => { s.count = n; }; s.onAfterShadow = () => { s.count = 0; }; // only there while shadows are drawn
    m.add(s);
  }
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
  g.userData.planes = N;
  return g;
}
/* A rough little mineral grain */
function grainGeometry(detail) {
  const g = ico(detail), P = g.attributes.position, d = V();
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

// Ball-and-stick molecules: blue nitrogen in the middle, red oxygens around it
const moleculeGeometry = arms => {
  const pos = [], nor = [], col = [], idx = [], add = (geo, color, m) => {
    const g = geo.applyMatrix4(m), c = new T.Color(color), n = g.attributes.position.count, base = pos.length / 3;
    for (const v of g.index.array) idx.push(v + base);
    for (let i = 0; i < n * 3; i++) { pos.push(g.attributes.position.array[i]); nor.push(g.attributes.normal.array[i]); }
    for (let i = 0; i < n; i++) col.push(c.r, c.g, c.b);
  };
  const h = new T.Object3D(), put = (x, y, rz) => { h.position.set(x, y, 0); h.rotation.set(0, 0, rz); h.updateMatrix(); return h.matrix; };
  add(ico(2).scale(0.44, 0.44, 0.44), '#2f56c4', put(0, 0, 0));
  for (const a of arms) {
    const x = Math.cos(a), y = Math.sin(a);
    add(new T.CylinderGeometry(0.13, 0.13, 0.9, 10), '#e9ecec', put(x * 0.45, y * 0.45, a - Math.PI / 2));
    add(ico(2).scale(0.36, 0.36, 0.36), '#d23a2c', put(x * 0.88, y * 0.88, 0));
  }
  const g = new T.BufferGeometry(); [['position', pos], ['normal', nor], ['color', col]].forEach(([k, v]) => g.setAttribute(k, new T.BufferAttribute(new Float32Array(v), 3))); g.setIndex(idx);
  return g;
};

const NO2 = [0.41, Math.PI - 0.41], NO3 = [Math.PI / 2, Math.PI * 7 / 6, Math.PI * 11 / 6];

/* ---------- The granule ---------- */
const buildGranule = (small, hidden) => finish(granuleParts(small, hidden));
function* granuleParts(small, hidden) {
  const root = new T.Group(), outer = new T.Group(), mid = new T.Group(), core = new T.Group();
  root.add(outer, mid, core);

  // Photocatalyst coating: a thick skin of fine pale-yellow mineral grains
  const RO = 1.42, RM = 1.2, RC = 1.0;
  const skin = new T.Mesh(shellGeometry(RO, RM + 0.015, 0.09, 3, 90, 110), new T.MeshStandardMaterial({ color: '#d9bd72', roughness: 0.9, side: T.DoubleSide }));
  skin.castShadow = skin.receiveShadow = true; outer.add(skin); yield;
  const cols = ['#f4e3a8', '#efd88c', '#f9efcb', '#e7c86e', '#f6e7b4'], list = [], n = small ? 3400 : 6200;
  for (let i = 0; i < n; i++) {
    if (i % 300 === 299) yield;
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
  face(RM + 0.04, RO - 0.02, 3, small ? 800 : 1500, list, small ? 0.04 : 0.032, cols); yield;
  outer.add(grains(list, 1, new T.MeshStandardMaterial({ roughness: 0.72 }), hidden && (p => p.length() > RO * 0.9 && hidden(p)))); yield;

  // Micronutrients and dispersant
  const m = new T.Mesh(shellGeometry(RM, RC + 0.02, 0.05, 9, 70, 90), new T.MeshStandardMaterial({ color: '#2f7d4a', roughness: 0.62, side: T.DoubleSide }));
  m.castShadow = m.receiveShadow = true; mid.add(m); yield;
  const specks = [], sc = ['#e7a9a0', '#dfe6ea', '#4a5d74', '#66b27a', '#8fcf9a'];
  face(RC + 0.05, RM - 0.03, 9, 420, specks, 0.02, sc);
  for (let i = 0; i < 900; i++) { const th = Math.acos(1 - 2 * rnd()), ph = rnd() * 6.283; if (!inCut(th, ph, 0.02)) { rnd(); rnd(); } } // keeps the crystal's shape, which comes from the numbers that follow
  mid.add(grains(specks, 2, new T.MeshStandardMaterial({ roughness: 0.5 }))); yield;

  // Ammonium sulfate core: pale, faceted crystal
  const cm = new T.MeshPhysicalMaterial({ color: '#f1f4f2', roughness: 0.3, clearcoat: 0.6, clearcoatRoughness: 0.2 });
  const c = new T.Mesh(crystalGeometry(RC, 72), cm); c.castShadow = c.receiveShadow = true; core.add(c);
  return { root, outer, mid, core, crystal: c, planes: c.geometry.userData.planes };
}

/* ---------- The tiny factory inside the granule. Each machine stands for a real part. ---------- */
const FLOOR = -0.16; // height of the factory floor inside the granule
const SPOT = { panels: V(0.43, 0.1, 0.24), intake: V(0.12, 0.3, -0.42), tank: V(-0.27, 0.22, 0.06), silo: V(-0.44, 0.28, -0.42), drums: V(-0.2, 0.08, 0.52) };
function flow(color, hot, speed) { // a pipe with pulses of light running along it
  return new T.ShaderMaterial({
    uniforms: { uT: { value: 0 }, uA: { value: new T.Color(color) }, uB: { value: new T.Color(hot) }, uS: { value: speed } },
    vertexShader: 'varying float vU; varying vec3 vN; void main(){ vU = uv.x; vN = normalize(mat3(modelMatrix)*normal); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `uniform float uT, uS; uniform vec3 uA, uB; varying float vU; varying vec3 vN;
      void main(){ float k = pow(.5 + .5*cos((vU*uS - uT*.55)*6.2832), 9.); vec3 c = mix(uA*(.62+.38*vN.y), uB*1.1, k); gl_FragColor = vec4(c,1.);
      #include <colorspace_fragment>
      }`
  });
}
function buildFactory() {
  const g = new T.Group(); g.position.y = FLOOR;
  const std = (color, roughness, metalness) => new T.MeshStandardMaterial({ color, roughness, metalness: metalness || 0 });
  const dark = std('#1d3127', 0.5, 0.2), steel = std('#cdd5d3', 0.3, 0.85), white = std('#f2f5f3', 0.45), sunny = std('#eebb35', 0.5), pad = std('#c9d4cf', 0.85);
  const add = (geo, mat, x, y, z, to) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; (to || g).add(m); return m; };
  const cyl = (a, b, h, n) => new T.CylinderGeometry(a, b, h, n || 40);
  const tube = (pts, r, mat, n) => add(new T.TubeGeometry(new T.CatmullRomCurve3(pts, false, 'centripetal'), n || 90, r, 12), mat, 0, 0, 0);

  // Solar panels
  const c = document.createElement('canvas'); c.width = 384; c.height = 256; const x = c.getContext('2d');
  x.fillStyle = '#e9efec'; x.fillRect(0, 0, 384, 256);
  for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) {
    const X = 10 + i * 61, Y = 10 + j * 59.5, s = x.createLinearGradient(X, Y, X + 56, Y + 56);
    s.addColorStop(0, '#24508c'); s.addColorStop(1, '#12305f'); x.fillStyle = s; x.fillRect(X, Y, 57, 55);
    x.fillStyle = 'rgba(214,228,240,.55)'; x.fillRect(X + 18, Y, 1.5, 55); x.fillRect(X + 38, Y, 1.5, 55);
  }
  const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 8;
  const cells = new T.MeshPhysicalMaterial({ map: tex, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.08 });
  [[-0.15, -0.17], [0.16, -0.17], [-0.15, 0.12], [0.16, 0.12]].forEach(([dx, dz]) => {
    const p = new T.Group(); p.position.set(SPOT.panels.x + dx, 0, SPOT.panels.z + dz); p.rotation.y = 0.42; g.add(p);
    add(cyl(0.011, 0.011, 0.12, 14), steel, -0.08, 0.06, -0.02, p); add(cyl(0.011, 0.011, 0.12, 14), steel, 0.08, 0.06, -0.02, p);
    add(new T.BoxGeometry(0.24, 0.012, 0.05), pad, 0, 0.006, -0.02, p);
    const t = new T.Group(); t.position.set(0, 0.125, 0); t.rotation.x = 0.62; p.add(t);
    add(new T.BoxGeometry(0.285, 0.014, 0.2), white, 0, 0, 0, t);
    add(new T.PlaneGeometry(0.272, 0.187), cells, 0, 0.0078, 0, t).rotation.x = -Math.PI / 2;
  });

  // Air intake: a tower with a turning fan
  const I = SPOT.intake;
  add(cyl(0.15, 0.16, 0.03), pad, I.x, 0.015, I.z); add(cyl(0.1, 0.13, 0.36), white, I.x, 0.2, I.z); add(cyl(0.17, 0.1, 0.12), white, I.x, 0.44, I.z);
  add(new T.TorusGeometry(0.17, 0.013, 12, 56), dark, I.x, 0.5, I.z).rotation.x = Math.PI / 2;
  add(cyl(0.155, 0.155, 0.004), dark, I.x, 0.503, I.z);
  for (const y of [0.1, 0.3]) add(new T.TorusGeometry(0.128 - y * 0.075, 0.009, 10, 48), sunny, I.x, y, I.z).rotation.x = Math.PI / 2;
  const fan = new T.Group(); fan.position.set(I.x, 0.518, I.z); g.add(fan);
  add(cyl(0.028, 0.028, 0.03), sunny, 0, 0.005, 0, fan);
  for (let i = 0; i < 5; i++) { const h = new T.Group(); h.rotation.y = i * 1.2566; fan.add(h); add(new T.BoxGeometry(0.115, 0.005, 0.05), steel, 0.082, 0, 0, h).rotation.x = 0.5; }

  // Storage tank
  const K = SPOT.tank, prof = (r, h, k) => {
    const p = [new T.Vector2(0.0005, 0)];
    for (let i = 0; i <= 10; i++) { const a = i / 10 * Math.PI / 2; p.push(new T.Vector2(r - k + Math.sin(a) * k, k - Math.cos(a) * k)); }
    for (let i = 0; i <= 10; i++) { const a = i / 10 * Math.PI / 2; p.push(new T.Vector2(r - k + Math.cos(a) * k, h - k + Math.sin(a) * k)); }
    p.push(new T.Vector2(0.0005, h)); return p;
  };
  const tk = new T.Group(); tk.position.set(K.x, 0.06, K.z); g.add(tk);
  const shell = new T.LatheGeometry(prof(0.2, 0.42, 0.075), 64), wp = prof(0.19, 0.3, 0.07).slice(0, 11); wp.push(new T.Vector2(0.19, 0.29), new T.Vector2(0.0005, 0.29));
  const back = new T.Mesh(shell, glass('#cfe0e0', 0.2, 0.45, T.BackSide)), front = new T.Mesh(shell, glass('#e6f1f0', 0.05, 0.65)), water = new T.Mesh(new T.LatheGeometry(wp, 64), glass('#4fa3b3', 0.42, 0.25));
  back.renderOrder = 1; water.renderOrder = 3; front.renderOrder = 4; tk.add(back, water, front);
  for (const y of [0.09, 0.34]) add(new T.TorusGeometry(0.203, 0.009, 10, 64), dark, 0, y, 0, tk).rotation.x = Math.PI / 2;
  add(cyl(0.05, 0.05, 0.035), dark, 0, 0.43, 0, tk);
  add(cyl(0.22, 0.23, 0.03), pad, K.x, 0.015, K.z);
  for (let i = 0; i < 6; i++) { const a = i * 1.047; add(cyl(0.012, 0.012, 0.07, 12), dark, K.x + Math.cos(a) * 0.17, 0.05, K.z + Math.sin(a) * 0.17); }

  // Silo of ammonium sulfate, with a window onto the crystals
  const S = SPOT.silo;
  add(cyl(0.15, 0.155, 0.03), pad, S.x, 0.015, S.z); add(cyl(0.13, 0.13, 0.44), steel, S.x, 0.25, S.z); add(cyl(0.018, 0.142, 0.1), white, S.x, 0.52, S.z);
  for (let i = 0; i < 6; i++) add(new T.TorusGeometry(0.1305, 0.0045, 8, 56), dark, S.x, 0.06 + i * 0.076, S.z).rotation.x = Math.PI / 2;
  const win = new T.Group(); win.position.set(S.x, 0.25, S.z); win.rotation.y = 0.88; g.add(win);
  add(new T.BoxGeometry(0.1, 0.34, 0.03), dark, 0, 0, 0.123, win);
  const salt = []; for (let i = 0; i < 120; i++) salt.push({ p: V((rnd() - 0.5) * 0.075, -0.155 + rnd() * 0.25, 0.138 + rnd() * 0.004), r: 0.007 + rnd() * 0.007, c: rnd() > 0.5 ? '#ffffff' : '#dfe8e8' });
  win.add(grains(salt, 0, std('#ffffff', 0.35)));
  // A little heap spilled at its foot
  const heap = []; for (let i = 0; i < 90; i++) { const a = rnd() * 6.283, r = rnd() * 0.09; heap.push({ p: V(S.x + 0.2 + Math.cos(a) * r, 0.006 + (0.09 - r) * 0.45 * rnd(), S.z + 0.1 + Math.sin(a) * r), r: 0.008 + rnd() * 0.008, c: '#ffffff' }); }
  g.add(grains(heap, 0, std('#ffffff', 0.35)));

  // Three mineral drums
  const D = SPOT.drums;
  [['#d98f84', -0.14, 0.02], ['#4a5d74', 0, 0.06], ['#8fcf9a', 0.14, 0.0]].forEach(([col, dx, dz]) => {
    const m = std(col, 0.42, 0.15); add(cyl(0.056, 0.056, 0.15), m, D.x + dx, 0.075, D.z + dz);
    for (const y of [0.003, 0.05, 0.1, 0.147]) add(new T.TorusGeometry(0.0565, 0.0045, 8, 40), m, D.x + dx, y, D.z + dz).rotation.x = Math.PI / 2;
    add(cyl(0.05, 0.05, 0.004), white, D.x + dx, 0.15, D.z + dz); add(cyl(0.013, 0.013, 0.012, 16), dark, D.x + dx + 0.02, 0.156, D.z + dz);
  });

  // Pipes
  const power = flow('#c98d14', '#fff3b8', 3), feed = flow('#8fb7bd', '#ffffff', 3), out = flow('#8fb7bd', '#ffffff', 3);
  tube([V(0.56, 0.02, 0.0), V(0.4, 0.02, -0.08), V(0.27, 0.02, -0.18), V(0.17, 0.03, -0.3), V(0.14, 0.09, -0.33)], 0.013, power);
  tube([V(0.27, 0.021, -0.18), V(0.1, 0.02, -0.06), V(-0.02, 0.02, 0.02), V(-0.07, 0.06, 0.05)], 0.013, power);
  tube([V(0.03, 0.34, -0.38), V(-0.1, 0.37, -0.3), V(-0.24, 0.53, -0.12), V(K.x, 0.56, 0.02), V(K.x, 0.49, K.z)], 0.017, feed);
  tube([V(S.x + 0.03, 0.06, S.z + 0.12), V(-0.42, 0.05, -0.2), V(-0.4, 0.07, -0.08)], 0.015, steel);
  tube([V(D.x - 0.14, 0.17, D.z + 0.02), V(-0.36, 0.22, 0.42), V(-0.34, 0.2, 0.3), V(-0.31, 0.16, 0.25)], 0.01, dark);
  tube([V(-0.13, 0.1, 0.2), V(0.02, 0.05, 0.36), V(0.12, 0.06, 0.62), V(0.2, 0.1, 0.9), V(0.27, 0.1, 1.18), V(0.29, 0.02, 1.38), V(0.3, -0.1, 1.46)], 0.02, out).name = 'outlet';
  join(g, [fan]);
  return { g, fan, outlet: g.getObjectByName('outlet'), flows: [power, feed, out] };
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
let ready = null; // a model built ahead of time by prepare()
const create = (canvas, opts) => { const r = ready; ready = null; return r || finish(assemble(canvas, opts)); };
const prepare = (canvas, opts) => slowly(assemble(canvas, opts)).then(m => Promise.race([m.renderer.compileAsync(m.scene, m.camera), new Promise(f => setTimeout(f, 5000))]).catch(() => {}).then(() => { ready = m; })); // shader programs are made in the background too
function* assemble(canvas, opts) {
  const small = !!opts.small, calm = !!opts.calm;
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance', preserveDrawingBuffer: !!opts.keep });
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap;
  renderer.localClippingEnabled = true; renderer.debug.checkShaderErrors = false; // that check makes the page wait
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(32, 1, 0.1, 120);
  yield; scene.environment = studio(renderer); yield;

  const res = small ? 1024 : 2048;
  const spot = new T.SpotLight('#fff0cf', 0, 0, 0.36, 0.55, 0);
  spot.castShadow = true; spot.shadow.mapSize.set(res, res); spot.shadow.bias = -0.0012; spot.shadow.normalBias = 0.05; spot.shadow.radius = 2.5; // enough that no surface throws a speckled shadow on itself
  spot.shadow.camera.near = 3; spot.shadow.camera.far = 16;
  const day = new T.DirectionalLight('#fff3d9', 0);
  day.castShadow = true; day.shadow.mapSize.set(res, res); day.shadow.bias = -0.0006; day.shadow.radius = 4;
  const hemi = new T.HemisphereLight('#dfeefa', '#5d7f4d', 0);
  scene.add(spot, spot.target, day, day.target, hemi);

  // The camera only ever looks from the front and the right, so grains far round the back and left are never seen
  const from = [[0.03, 0.12, 1], [0.2, 0.2, 1], [0.5, 0.46, 1], [0.95, 0.5, 0.78]].map(k => V(...k).normalize()), unseen = p => from.every(d => p.dot(d) < -0.5 * p.length());
  const leaf = buildLeaf(); yield; const gran = yield* granuleParts(small, unseen); yield; const fac = buildFactory(); yield; const sun = buildSun(); yield;
  gran.root.add(fac.g);
  scene.add(leaf.mesh, gran.root, sun.g);
  const spotBeam = beam('#ffe9b0', 0.12, 1.75, 0.2), sunBeam = beam('#ffd65c', 1, 1, 0.42);
  scene.add(spotBeam, sunBeam);

  // The white core melts down to a floor and uncovers the factory
  const cut = new T.Plane(V(0, -1, 0), 2), cutLocal = new T.Plane(V(0, -1, 0), 2);
  gran.crystal.material.clippingPlanes = [cut]; gran.crystal.material.clipShadows = true;
  const CAP = 96, capGeo = new T.BufferGeometry(), capPos = new Float32Array((CAP + 2) * 3), capIdx = [];
  for (let i = 0; i < CAP; i++) capIdx.push(0, i + 2, i + 1);
  capGeo.setAttribute('position', new T.BufferAttribute(capPos, 3)); capGeo.setIndex(capIdx);
  capGeo.setAttribute('normal', new T.Float32BufferAttribute(Array.from({ length: (CAP + 2) * 3 }, (_, i) => i % 3 === 1 ? 1 : 0), 3));
  const capMat = gran.crystal.material.clone(); capMat.clippingPlanes = null; capMat.color.set('#bfcac4'); capMat.roughness = 0.6;
  const cap = new T.Mesh(capGeo, capMat); cap.receiveShadow = true; cap.frustumCulled = false; gran.root.add(cap);
  let capAt = 9;
  const setCap = y => {
    if (Math.abs(y - capAt) < 1e-4) return; capAt = y;
    capPos[1] = y;
    for (let i = 0; i <= CAP; i++) {
      const a = i / CAP * Math.PI * 2, cx = Math.cos(a), cz = Math.sin(a); let r = 9;
      for (const f of gran.planes) { const k = f.n.x * cx + f.n.z * cz; if (k > 0.05) r = Math.min(r, (f.h - f.n.y * y) / k); }
      r = Math.max(0, r); capPos[i * 3 + 3] = cx * r; capPos[i * 3 + 4] = y; capPos[i * 3 + 5] = cz * r;
    }
    capGeo.attributes.position.needsUpdate = true;
  };

  const L = {}; // where things stand; set by layout()
  let portrait = null;
  const o = new T.Object3D();
  const molecules = (n, arms, parent) => {
    const m = new T.InstancedMesh(moleculeGeometry(arms), new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.35 }), n);
    m.instanceMatrix.setUsage(T.DynamicDrawUsage); m.frustumCulled = false; (parent || scene).add(m);
    m.put = (i, x, y, z, s) => { const t = view.time; o.position.set(x, y, z); o.scale.setScalar(Math.max(s, 1e-5)); o.rotation.set(i + t * (0.5 + (i % 5) * 0.16), i * 1.7 + t * (0.4 + (i % 7) * 0.12), i * 0.6 + t * 0.3); o.updateMatrix(); m.setMatrixAt(i, o.matrix); };
    return m;
  };
  const pool = (n, color, detail, rough, lumpy, parent) => {
    const m = new T.InstancedMesh(lumpy ? grainGeometry(detail) : ico(detail), new T.MeshStandardMaterial({ color, roughness: rough }), n);
    m.instanceMatrix.setUsage(T.DynamicDrawUsage); m.frustumCulled = false; (parent || scene).add(m);
    m.put = (i, x, y, z, s) => { o.position.set(x, y, z); o.scale.setScalar(Math.max(s, 1e-5)); o.rotation.set(i, i * 1.7, 0); o.updateMatrix(); m.setMatrixAt(i, o.matrix); };
    return m;
  };
  const R1 = Array.from({ length: 600 }, () => [rnd(), rnd(), rnd(), rnd()]);
  const NI = 34, NS = 46, smoke = molecules(NI, NO2, fac.g), stored = molecules(NS, NO3, fac.g); yield;
  const NB = 230, bed = pool(NB, '#f0d679', 4, 0.8, true); bed.castShadow = bed.receiveShadow = true;
  const NG = 54, gas = molecules(NG, NO2), nit = molecules(NG, NO3); yield;
  gas.castShadow = nit.castShadow = true;
  const drops = [], ND = 15;
  const dg = new T.SphereGeometry(1, 32, 20);
  for (let i = 0; i < ND; i++) { const m = new T.Mesh(dg, dewGlass()); m.renderOrder = 6; scene.add(m); drops.push(m); }

  function layout(p) {
    portrait = p;
    Object.assign(L, p
      ? { G0: V(-0.2, 0.42, 0.2), K: V(-1.0, 0, 0.75) }
      : { G0: V(-4.6, -0.2, 0.1), K: V(5.2, 0, 0.75) });
    L.G1 = L.G0.clone().add(V(0, 0.6, 0));
    L.K.y = leafY(L.K.x, L.K.z);
    leaf.u.uK.value.copy(L.K);
    // Photocatalyst grains and dew on the leaf
    seed = 91;
    const placed = [];
    L.dew = Array.from({ length: ND }, (_, i) => {
      let x, z2, s, tries = 0;
      do { s = i < 4 ? 0.13 + rnd() * 0.06 : 0.035 + rnd() * 0.05; const r = i === 0 ? 0.42 : 0.3 + rnd() * 1.1, a2 = i === 0 ? 0.5 : rnd() * 6.283; x = L.K.x + Math.cos(a2) * r; z2 = L.K.z + Math.sin(a2) * r * 0.65; }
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
    const tx = L.K.x + (p ? -0.1 : -0.35), tz = L.K.z + 0.2, far = b2 => Math.hypot(b2.x - tx, b2.z - tz) - b2.s * 4;
    L.tagGrain = L.bed.reduce((a2, b2) => far(b2) < far(a2) ? b2 : a2);
    L.dew.forEach((d, i) => drops[i].position.set(d.x, d.y + d.s * 0.34, d.z));
  }

  // Views: what to look at, from which side, how much must fit (width, height), and where it sits on screen
  const G = V(), tgt = V(), views = [];
  const inside = (s, up) => () => gran.root.localToWorld(V(SPOT[s].x, FLOOR + SPOT[s].y + (up || 0), SPOT[s].z));
  function setViews() {
    const C = V, v = (at, dir, w, h, sx, sy) => views.push({ at, dir: dir.normalize(), w, h, sx, sy });
    views.length = 0;
    const mid = () => G.clone().add(V(0.12, 0.1, 0.1));
    if (portrait) {
      const y = -0.16;
      v(() => L.G0, C(0.05, 0.13, 1), 3.75, 6.4, 0, 0.05);
      v(() => G, C(0.2, 0.2, 1), 4.9, 7.6, 0, y);
      v(mid, C(0.5, 0.46, 1), 2.75, 4.6, 0, y);
      v(inside('panels'), C(0.42, 0.62, 1), 0.98, 1.5, 0, y);
      v(inside('intake', 0.06), C(0.42, 0.46, 1), 0.95, 1.6, 0, y);
      v(inside('tank', 0.06), C(0.32, 0.3, 1), 0.86, 1.5, 0, y);
      v(inside('silo'), C(0.95, 0.5, 0.78), 0.86, 1.4, 0, y);
      v(inside('drums'), C(0.25, 0.5, 1), 0.7, 1.05, 0, y);
      v(() => C(L.K.x, L.K.y + 0.24, L.K.z), C(-0.25, 0.62, 1), 2.1, 3.2, 0, y);
    } else {
      const x = 0.17;
      v(() => L.G0, C(0.03, 0.12, 1), 6, 5.5, 0, 0.175);
      v(() => G, C(0.2, 0.2, 1), 7.4, 4.3, 0.02, 0.02);
      v(mid, C(0.5, 0.46, 1), 4.05, 2.3, 0.13, 0.03);
      v(inside('panels'), C(0.42, 0.62, 1), 1.75, 0.95, x, 0);
      v(inside('intake', 0.06), C(0.42, 0.46, 1), 1.7, 0.96, x, 0);
      v(inside('tank', 0.06), C(0.32, 0.3, 1), 1.55, 0.88, x, 0);
      v(inside('silo'), C(0.95, 0.5, 0.78), 1.55, 0.86, x, 0);
      v(inside('drums'), C(0.25, 0.5, 1), 1.15, 0.64, x, 0);
      v(() => C(L.K.x, L.K.y + 0.24, L.K.z), C(-0.3, 0.52, 1), 3.7, 2.1, x, 0.0);
    }
  }

  let W = 1, H = 1, seat = null;
  function resize(w, h, dpr, at) { // at: where the granule sits in the opening of an upright screen
    W = w; H = h; seat = at || seat;
    renderer.setPixelRatio(Math.min(dpr || 1, small ? 1.75 : 2, Math.sqrt(6.5e6 / (w * h)))); renderer.setSize(w, h, false);
    const p = w / h < 0.85;
    if (p !== portrait) { layout(p); setViews(); }
    if (portrait && seat && seat.tall) { const v = views[0]; v.w = 0.1; v.h = h / seat.s; v.sy = seat.y / h - 0.5; }
  }
  const T32 = 2 * Math.tan(16 * Math.PI / 180);
  const place = (v, out) => {
    const a = W / H, d = Math.max(v.h / T32, v.w / (T32 * a));
    out.d = d; out.t.copy(v.at()); out.dir.copy(v.dir); out.sx = v.sx; out.sy = v.sy; return out;
  };
  const LAST = 8;
  const A = { t: V(), dir: V() }, B = { t: V(), dir: V() }, eye = V(), LP = V(), DP = V(), q = V(), w = V(), hit = V();
  const view = { p: 0, time: 0, mx: 0.35, my: 0.45, leap: null };

  // Where the camera is for any p, also between two steps
  const pose = (p, out) => {
    const i = Math.min(LAST - 1, Math.floor(p)), f = p - i; place(views[i], A); place(views[i + 1], B);
    let d = Math.exp(mix(Math.log(A.d), Math.log(B.d), f)), ft = Math.abs(B.d - A.d) < 0.01 ? f : clamp((d - A.d) / (B.d - A.d));
    if (i >= 2) { ft = f; d += Math.sin(f * Math.PI) * (i === LAST - 1 ? 5 : 0.55 * Math.min(A.d, B.d)); } // pull back a little between parts
    out.t.copy(A.t).lerp(B.t, ft); out.dir.copy(A.dir).lerp(B.dir, f).normalize(); out.d = d; out.sx = mix(A.sx, B.sx, f); out.sy = mix(A.sy, B.sy, f); return out;
  };
  /* A leap goes from wherever the camera is now straight to step b, without the steps in between.
     The surroundings (daylight, leaf, melting core) still change in their usual order, and the slow changes get most of the time. */
  const cam = { t: V(), dir: V() }, goal = { t: V(), dir: V() }, KP = [0, 1, 2, 6.9, 8], KW = [0, 3, 4.5, 5.1, 7.6];
  const along = (x, from, to) => { let i = 0; while (i < 3 && x > from[i + 1]) i++; return mix(to[i], to[i + 1], (x - from[i]) / (from[i + 1] - from[i])); };
  let world = 0;
  const leap = b => { view.leap = { a: world, b, f: 0, from: { t: cam.t.clone(), dir: cam.dir.clone(), d: cam.d, sx: cam.sx, sy: cam.sy } }; };
  let lx = 0.35, ly = 0.45, lastT = null, beat = 0;

  function frame(now) {
    const dt = lastT === null ? 0 : Math.min(0.05, now - lastT); lastT = now;
    if (!calm) view.time += dt;
    const t = view.time, P = portrait, J = view.leap;
    const p = world = J ? along(mix(along(J.a, KP, KW), along(J.b, KP, KW), J.f), KW, KP) : clamp(view.p, 0, LAST);
    const low = J ? Math.min(J.a, J.b) : 9, pg = J && Math.max(J.a, J.b) > 7.9 && low < 1.2 && p < 7.95 ? Math.min(p, low) : p; // the granule stays closed on a trip between its outside and the leaf
    const e = calm || !dt ? 1 : 1 - Math.exp(-dt * 7);
    lx += (view.mx - lx) * e; ly += (view.my - ly) * e;
    const dawn = smooth(0.1, 0.85, p), inn = smooth(1.2, 1.9, pg), onLeaf = smooth(7.35, 7.9, p);

    // The granule, and the factory inside it
    G.copy(L.G0).lerp(L.G1, smooth(0.1, 1, p)); if (!calm) G.y += Math.sin(t * 0.8) * 0.03 * (1 - inn);
    gran.root.position.copy(G); gran.root.visible = p < 7.95;
    gran.root.rotation.set(0.06, mix(-0.12 + lx * 0.22, 0.05, dawn) + (calm ? 0 : Math.sin(t * 0.25) * 0.05 * (1 - inn)), mix(0.1, 0, dawn));
    gran.root.updateMatrixWorld();
    const top = mix(1.02, FLOOR, smooth(1.15, 1.85, pg));
    cutLocal.constant = top; cut.copy(cutLocal).applyMatrix4(gran.root.matrixWorld);
    cap.visible = pg > 1.15; if (cap.visible) setCap(top);
    fac.g.visible = pg > 1.1 && gran.root.visible;
    if (fac.g.visible) {
      fac.outlet.visible = pg > 1.8; fac.fan.rotation.y = -t * 3.2; fac.flows.forEach(m => { m.uniforms.uT.value = t; });
      for (let i = 0; i < NI; i++) { // polluted air drifts in and is drawn down into the fan
        const r = R1[i], k = (t * 0.16 + r[0]) % 1, a = r[1] * 6.283 + k * 2.4, pull = 1 - k, sp = 0.11 + 0.32 * pull * pull * (0.5 + r[2]);
        smoke.put(i, SPOT.intake.x + Math.cos(a) * sp + 0.24 * pull * pull, 0.5 + 0.52 * pull * (0.6 + r[3] * 0.7), SPOT.intake.z + Math.sin(a) * sp + 0.22 * pull * pull, 0.021 * smooth(0, 0.15, k) * (1 - smooth(0.93, 1, k)));
      }
      for (let i = 0; i < NS; i++) { // nitrate in the tank
        const r = R1[i + 60], a = r[0] * 6.283 + t * (0.15 + r[1] * 0.25), rr = Math.sqrt(r[2]) * 0.155;
        stored.put(i, SPOT.tank.x + Math.cos(a) * rr, 0.1 + ((r[3] + Math.sin(t * 0.4 + i) * 0.04 + 1) % 1) * 0.22, SPOT.tank.z + Math.sin(a) * rr, 0.014 + r[1] * 0.005);
      }
      smoke.instanceMatrix.needsUpdate = stored.instanceMatrix.needsUpdate = true;
    }

    // The leaf drops out of view for the model, and comes back for the last step
    const gone = smooth(0.08, 0.75, p) * (1 - smooth(6.9, 7.1, p));
    leaf.mesh.position.y = -9 * gone; leaf.mesh.visible = gone < 0.99;
    bed.visible = gas.visible = nit.visible = p > 7.02;
    if (bed.visible) {
      for (let i = 0; i < NG; i++) { // nitrogen oxides touch a lit grain and pick up oxygen to become nitrate
        const r = R1[i + 60], b = L.bed[i % 90], k = (t * 0.09 + r[0]) % 1, hgt = P ? 1.1 : 0.95;
        const down = clamp(k / 0.62), y = mix(b.y + hgt * (0.7 + r[1] * 0.5), b.y + b.s, Math.pow(down, 1.35)), sw = (1 - down) * 0.3;
        gas.put(i, b.x + Math.sin(t * 0.7 + i) * sw * 0.6 + (r[2] - 0.5) * sw * 2, y, b.z + Math.cos(t * 0.6 + i * 2) * sw * 0.5, k < 0.62 ? 0.036 * smooth(0, 0.1, k) : 0);
        const born = k > 0.62 ? smooth(0.62, 0.68, k) * (1 - smooth(0.93, 1, k)) : 0, a = r[3] * 6.283;
        const d = L.dew[i % 4], wet = i % 3 === 0, rr = d.s * 0.6 * Math.sqrt(r[2]), c = (t * 0.16 + r[1]) % 1;
        if (wet) nit.put(i, d.x + Math.cos(a) * rr, d.y + d.s * 0.7 * (1 - c) * (1 - r[2] * 0.6), d.z + Math.sin(a) * rr, 0.024 * smooth(0, 0.15, c) * (1 - smooth(0.86, 1, c)));
        else { const nx = b.x + Math.cos(a) * (b.s + 0.03), nz = b.z + Math.sin(a) * (b.s + 0.03); nit.put(i, nx, leafY(nx, nz) + 0.018, nz, 0.031 * born); }
      }
      gas.instanceMatrix.needsUpdate = nit.instanceMatrix.needsUpdate = true;
    }
    drops.forEach((m, i) => { const s = L.dew[i].s * smooth(7.3 + i * 0.01, 7.8 + i * 0.01, p); m.visible = s > 0.002; m.scale.set(s, s * 0.62, s); });
    leaf.u.uFlow.value = onLeaf * 0.8; leaf.u.uT.value = t;

    // The sun: up in the corner, close enough to stay in frame as the camera moves in
    const rise = smooth(0.35, 1, p), nearer = smooth(1.05, 2, p);
    w.set(mix(P ? 1.55 : 2.75, P ? 0.85 : 1.25, nearer), mix(P ? 2.05 : 1.5, P ? 1.5 : 0.98, nearer), mix(-0.5, 0, nearer));
    sun.g.visible = rise > 0.001 && p < 7.6;
    sun.g.position.copy(G).add(w); sun.g.position.x += (1 - rise) * 2; sun.g.position.y += (1 - rise) * 2;
    const ss = mix(P ? 0.3 : 0.36, 0.17, nearer); sun.g.scale.setScalar(ss); sun.ball.rotation.y = t * 0.04; sun.u.uT.value = t; sun.u.uO.value = rise;
    hit.copy(G).lerp(q.copy(SPOT.panels).setY(FLOOR + 0.1).applyMatrix4(gran.root.matrixWorld), inn);
    sunBeam.visible = rise > 0.01 && p < 7.5; sunBeam.aim(sun.g.position, hit);
    const br = mix(1.5, 0.42, inn); sunBeam.scale.x = sunBeam.scale.z = br; // same width at both ends of the beam
    sunBeam.material.uniforms.uO.value = rise * mix(0.8, 0.95, inn) * (1 - smooth(2.9, 3.6, p) * 0.75);

    // Camera
    if (J) {
      const S = J.from, f = J.f, g = pose(J.b, goal), far = Math.max(J.a, J.b) > 7.05, zoom = !far && Math.min(J.a, J.b) < 2 && Math.abs(g.d - S.d) > 0.01;
      cam.d = Math.exp(mix(Math.log(S.d), Math.log(g.d), f));
      cam.t.copy(S.t).lerp(g.t, zoom ? clamp((cam.d - S.d) / (g.d - S.d)) : f); cam.dir.copy(S.dir).lerp(g.dir, f).normalize(); cam.sx = mix(S.sx, g.sx, f); cam.sy = mix(S.sy, g.sy, f);
      if (!zoom) cam.d += Math.sin(f * Math.PI) * (far ? 5 : 0.55 * Math.min(S.d, g.d));
    } else pose(p, cam);
    const d = cam.d; tgt.copy(cam.t); eye.copy(cam.dir);
    const sway = mix(0.05, 0.17, dawn);
    eye.applyAxisAngle(V(0, 1, 0), lx * sway * dawn); eye.y += ly * sway * 0.4 * dawn;
    camera.position.copy(tgt).addScaledVector(eye, d); camera.lookAt(tgt);
    camera.aspect = W / H; camera.near = d * 0.06; camera.far = d + 60;
    camera.setViewOffset(W, H, -cam.sx * W, -cam.sy * H, W, H);
    camera.updateMatrixWorld();
    sun.halo.quaternion.copy(camera.quaternion);

    // Light. In the opening the spotlight comes from wherever the cursor is.
    const len = Math.hypot(lx, ly), out = 5.6;
    LP.set(lx * out, ly * out * 0.9 + 0.5, 0); LP.z = 1.6 + 5.2 * (1 - Math.min(1, len)); LP.setLength(6.6);
    spot.target.position.copy(G); spot.position.copy(G).add(LP);
    const night = 1 - smooth(0.25, 0.8, p);
    spot.intensity = 8.5 * night; spot.shadow.autoUpdate = night > 0.01;
    spotBeam.visible = night > 0.01; spotBeam.aim(spot.position, G); spotBeam.material.uniforms.uO.value = night * (0.35 + 0.65 * Math.min(1, len * 1.3));
    const tight = inn * (1 - smooth(7, 7.3, p)), span = p < 7.15 ? mix(2.4, 1.5, tight) : 1.9;
    DP.set(mix(0.72 + lx * 0.2, -0.5, onLeaf), 1.05, 0.72).normalize();
    day.target.position.copy(p < 7.15 ? G : L.K); day.position.copy(day.target.position).addScaledVector(DP, 12);
    day.shadow.normalBias = mix(0.03, 0.004, tight);
    const sc = day.shadow.camera; if (Math.abs(sc.right - span) > 0.001) { sc.left = -span; sc.right = span; sc.top = span; sc.bottom = -span; sc.near = 1; sc.far = 26; sc.updateProjectionMatrix(); }
    day.intensity = 3.1 * dawn; day.shadow.autoUpdate = dawn > 0.01 && (p < 2 || p > 7 || ++beat % 2 === 0); // inside the factory only small parts move, so every other frame is enough
    hemi.intensity = mix(0.06, mix(0.75, 0.62, tight), dawn); scene.environmentIntensity = mix(0.045, mix(0.55, 0.5, tight), dawn);
    renderer.render(scene, camera);
  }

  // Points the page's lines and labels attach to
  const local = (x, y, z) => () => gran.root.localToWorld(q.set(x, y, z));
  const part = (s, dx, dy, dz) => local(SPOT[s].x + dx, FLOOR + SPOT[s].y + dy, SPOT[s].z + dz);
  const marks = {
    whole: () => local(portrait ? -1.3 : -0.85, 0.2, portrait ? 0.55 : 1.12)(), coat: local(0.98, -0.72, 0.8), micro: local(1.08, 0.12, 0.05), core: local(0.42, 0.45, 0.72),
    sun: () => q.copy(sun.g.position),
    panels: part('panels', 0.05, 0.08, -0.05), intake: part('intake', 0, 0.22, 0), tank: part('tank', 0, 0.28, 0), silo: part('silo', 0, 0.3, 0), drums: part('drums', 0, 0.09, 0.02),
    panelsAt: part('panels', -0.24, 0.03, 0.12), intakeAt: part('intake', -0.13, -0.08, 0.03), tankAt: part('tank', -0.2, 0.02, 0.05), siloAt: part('silo', 0.06, 0.1, 0.11), drumsAt: part('drums', -0.2, 0, 0.04),
    nox: () => q.set(L.K.x + (portrait ? 0.35 : 0.5), L.K.y + 0.72, L.K.z),
    grain: () => q.set(L.tagGrain.x, L.tagGrain.y, L.tagGrain.z),
    drop: () => q.set(L.dew[0].x, L.dew[0].y + L.dew[0].s * 0.4, L.dew[0].z),
    leafAt: () => q.set(L.K.x - (portrait ? 0.4 : 0.9), 0, L.K.z + 0.15).setY(leafY(q.x, q.z))
  };
  const where = name => { const v = marks[name]().project(camera); return [(v.x * 0.5 + 0.5) * W, (-v.y * 0.5 + 0.5) * H]; };
  // Off screen, give the picture and shadow memory back
  function sleep() { renderer.setSize(1, 1, false); [spot, day].forEach(l => { if (l.shadow.map) { l.shadow.map.dispose(); l.shadow.map = null; } }); }
  /* After the opening is on screen: get the other steps ready in the background, so the first visit to each one doesn't stall */
  function warm() {
    const go = window.requestIdleCallback || (f => setTimeout(f, 60)), maps = [];
    scene.traverse(n => { const m = n.material; if (m) for (const k of ['map', 'bumpMap']) if (m[k] && !maps.includes(m[k])) maps.push(m[k]); });
    (function next() { const t = maps.pop(); if (t) { renderer.initTexture(t); go(next); } })();
  }
  return { view, frame, leap, warm, get world() { return world; }, resize, sleep, where, renderer, scene, camera };
}

window.LeafScene = { create, prepare, buildGranule, granuleParts, slowly, studio, kit: { V, mix, clamp, smooth, rnd, beam, glass, dewGlass, grains, join, ico, grainGeometry, moleculeGeometry, NO2, NO3, buildLeaf, leafY, leafHalf, buildSun } };
})();
