/* "What is known, and what we have to prove": one granule, half in daylight on a leaf, half under a lab lamp.
   Both halves are the same 3D scene, drawn twice with different light. */
(function () {
'use strict';
const T = window.THREE, box = document.querySelector('.halves');
if (!T || !window.LeafScene || !box) { if (box) box.classList.add('still'); return; }
const { V, mix, clamp, smooth, rnd, beam, glass, dewGlass, join, ico, grainGeometry, moleculeGeometry, NO2, NO3, buildLeaf, leafY, leafHalf, buildSun } = LeafScene.kit;
const calm = window.Eco ? Eco.calm : matchMedia('(prefers-reduced-motion: reduce)').matches, coarse = matchMedia('(pointer: coarse)').matches;
const FLOOR = -1.52, TAU = Math.PI * 2;

/* Something you can move from side to side (0 to 1). When you let go it carries on from right there, picking up speed gently. */
function glider(u, speed) {
  let dir = 1, pace = 1;
  return { get u() { return u; }, move(dt, held, to, go = 1) {
    if (calm) return;
    if (held) { const step = (clamp(to) - u) * (1 - Math.exp(-dt * 12)); u += step; if (Math.abs(step) > 0.0015) dir = Math.sign(step); pace = 0; return; }
    pace += (go - pace) * (1 - Math.exp(-dt * 2.2)); u += dir * pace * speed * Math.sqrt(Math.max(u * (1 - u), 0.004)) * dt;
    if (u >= 1) { u = 1; dir = -1; } else if (u <= 0) { u = 0; dir = 1; }
  } };
}

function* build(canvas) { // pauses between parts, see slowly() in scene.js
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.outputColorSpace = T.SRGBColorSpace; renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.debug.checkShaderErrors = false; renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap;
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(28, 1, 0.5, 80);
  yield; scene.environment = LeafScene.studio(renderer); yield;
  const day = new T.Group(), lab = new T.Group(); scene.add(day, lab);
  const std = (color, roughness, metalness) => new T.MeshStandardMaterial({ color, roughness, metalness: metalness || 0 });
  const add = (to, geo, mat, x, y, z) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; to.add(m); return m; };
  const cyl = (a, b, h, n) => new T.CylinderGeometry(a, b, h, n || 48);
  const ring = (to, r, tube, mat, x, y, z) => { const m = add(to, new T.TorusGeometry(r, tube, 12, 72), mat, x, y, z); m.rotation.x = Math.PI / 2; return m; };
  const o = new T.Object3D();
  const many = (to, n, geo, mat) => {
    const m = new T.InstancedMesh(geo, mat, n); m.instanceMatrix.setUsage(T.DynamicDrawUsage); m.frustumCulled = false; to.add(m);
    m.put = (i, x, y, z, s, spin) => { o.position.set(x, y, z); o.scale.setScalar(Math.max(s, 1e-5)); o.rotation.set(i + (spin || 0), i * 1.7 + (spin || 0) * 0.7, i * 0.6); o.updateMatrix(); m.setMatrixAt(i, o.matrix); };
    return m;
  };

  // The granule sits on the line between the two halves
  const gran = yield* LeafScene.granuleParts(true, p => p.z * 0.94 + p.y * 0.3 < -0.3 * p.length()); gran.root.rotation.set(0.1, 0.12, 0.04); scene.add(gran.root);

  /* ----- Known: daylight, a leaf, air and plant food ----- */
  yield; const leaf = buildLeaf(), tilt = new T.Group(); tilt.rotation.y = 0.2; tilt.add(leaf.mesh); day.add(tilt);
  leaf.u.uK.value.set(0, 0, 0); leaf.u.uFlow.value = 1;
  const onLeaf = (x, z, up) => { const c = Math.cos(0.2), s = Math.sin(0.2), lx = x * c - z * s, lz = x * s + z * c; return leafY(lx, lz) + (up || 0); };
  const sun = buildSun(), rays = beam('#ffd65c', 1, 1, 0.5); sun.g.scale.setScalar(0.33); day.add(sun.g, rays);
  const R = Array.from({ length: 260 }, () => [rnd(), rnd(), rnd(), rnd()]);
  const mm = () => new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.32 });
  const NG = 12, gas = many(day, NG + 1, moleculeGeometry(NO2), mm()), nit = many(day, NG + 1, moleculeGeometry(NO3), mm()); gas.castShadow = nit.castShadow = true;
  yield;
  const dg = new T.SphereGeometry(1, 48, 32);
  [[-1.75, 1.15, 0.2], [-2.35, 0.7, 0.11], [-1.35, 1.6, 0.09], [-3.1, 0.95, 0.15], [-2.75, 1.45, 0.07], [-3.7, 0.4, 0.1]].forEach(([x, z, s]) => { const m = new T.Mesh(dg, dewGlass()); m.position.set(x, onLeaf(x, z, s * 0.34), z); m.scale.set(s, s * 0.62, s); m.renderOrder = 6; day.add(m); });
  const crumbs = many(day, 70, grainGeometry(3), std('#f0d679', 0.8)); crumbs.castShadow = crumbs.receiveShadow = true;
  for (let i = 0; i < 70; i++) { const a = R[i][0] * TAU, d = 1.05 + R[i][1] * R[i][1] * 1.7, x = Math.cos(a) * d * 1.25, z = 0.2 + Math.sin(a) * d * 0.8, s = 0.018 + R[i][2] * R[i][2] * 0.045; crumbs.put(i, x, onLeaf(x, z, s * 0.4), z, s); }

  yield;
  /* ----- Still to prove: a lab bench at night ----- */
  const bench = add(lab, new T.BoxGeometry(30, 0.4, 7.4), std('#26382f', 0.42), 0, FLOOR - 0.2, 1.1); bench.castShadow = false;
  const steel = std('#c3cdca', 0.28, 0.9), dark = std('#14241c', 0.45, 0.3), green = std('#1f6b3a', 0.4), sunny = std('#eebb35', 0.42);

  // Beaker, water, grains and a glass stick
  const B = new T.Group(); B.position.set(2.4, FLOOR, 0.75); lab.add(B);
  const RB = 0.62, HB = 1.42, wall = [[0.0005, 0.02], [RB - 0.1, 0.02], [RB - 0.03, 0.05], [RB, 0.13], [RB, HB - 0.06], [RB + 0.02, HB - 0.02], [RB + 0.06, HB]].map(p => new T.Vector2(p[0], p[1]));
  const g1 = new T.LatheGeometry(wall, 80), back = new T.Mesh(g1, glass('#b9d6d2', 0.1, 0.5, T.BackSide)), front = new T.Mesh(g1, glass('#dff0ec', 0.03, 0.75));
  const level = 0.98, wat = new T.Mesh(new T.LatheGeometry([[0.0005, 0.04], [RB - 0.12, 0.04], [RB - 0.04, 0.09], [RB - 0.02, 0.16], [RB - 0.02, level]].map(p => new T.Vector2(p[0], p[1])), 80), glass('#5fb0bb', 0.26, 0.2));
  const lid = new T.Mesh(cyl(RB - 0.02, RB - 0.02, 0.004, 80), glass('#a6dce0', 0.3, 0.3, T.DoubleSide)); lid.position.y = level;
  back.renderOrder = 1; wat.renderOrder = 3; lid.renderOrder = 4; front.renderOrder = 5; B.add(back, wat, lid, front);
  const lip = new T.Mesh(new T.TorusGeometry(RB + 0.05, 0.014, 12, 90), glass('#eefaf6', 0.45, 0.6)); lip.rotation.x = Math.PI / 2; lip.position.y = HB; lip.renderOrder = 6; B.add(lip);
  for (let i = 0; i < 5; i++) { const w = i % 2 ? 0.16 : 0.28, m = new T.Mesh(new T.CylinderGeometry(RB + 0.004, RB + 0.004, 0.012, 20, 1, true, 0.62, w), new T.MeshBasicMaterial({ color: '#e8f4ef', transparent: true, opacity: 0.75, side: T.DoubleSide })); m.position.y = 0.3 + i * 0.16; m.renderOrder = 7; B.add(m); }
  yield;
  const NW = 200, mix1 = many(B, NW, grainGeometry(1), std('#f3dc88', 0.7)), mix2 = many(B, 60, ico(1), std('#5fbf7c', 0.5));
  const rod = add(B, cyl(0.034, 0.034, 2.06, 20), std('#f2faf7', 0.12, 0), 0, 0, 0);
  const stick = glider(0.3, 2.6); let stir = 1, free = 0;

  yield;
  // Lamp: the light you steer
  const base = V(3.0, FLOOR, -1.5), head = new T.Group(), neck = V(2.15, 1.5, -0.75);
  add(lab, cyl(0.42, 0.46, 0.09), green, base.x, base.y + 0.045, base.z);
  add(lab, new T.TubeGeometry(new T.CatmullRomCurve3([V(base.x, base.y + 0.05, base.z), V(3.12, 0, -1.5), V(3.02, 1.2, -1.35), V(2.6, 1.72, -1.05), neck], false, 'centripetal'), 90, 0.038, 14), steel, 0, 0, 0);
  head.position.copy(neck); lab.add(head);
  const shade = [[0.07, 0.16], [0.1, 0.16], [0.13, 0.08], [0.2, -0.02], [0.33, -0.2], [0.38, -0.34], [0.365, -0.34], [0.31, -0.19], [0.18, 0], [0.0005, 0.03]].map(p => new T.Vector2(p[0], p[1]));
  const hood = new T.Mesh(new T.LatheGeometry(shade, 72), new T.MeshStandardMaterial({ color: '#2a8a4c', roughness: 0.32, side: T.DoubleSide })); hood.rotation.x = -Math.PI / 2; head.add(hood);
  const bulb = new T.Mesh(new T.SphereGeometry(0.13, 32, 20), new T.MeshBasicMaterial({ color: '#fff3c9' })); bulb.position.z = 0.16; head.add(bulb);
  add(head, new T.SphereGeometry(0.075, 24, 16), steel, 0, 0, -0.17);
  const shine = beam('#ffe9b0', 0.32, 1.5, 0.3); lab.add(shine);

  yield;
  // Sprayer strainer: a fine metal screen
  const S = new T.Group(); S.position.set(3.7, FLOOR, -0.7); lab.add(S);
  add(S, cyl(0.27, 0.27, 0.16, 6), sunny, 0, 0.08, 0); add(S, cyl(0.2, 0.22, 0.1), dark, 0, 0.2, 0); add(S, cyl(0.19, 0.19, 0.07), sunny, 0, 0.98, 0); add(S, cyl(0.08, 0.13, 0.1), sunny, 0, 1.06, 0);
  for (let i = 0; i < 20; i++) ring(S, 0.17, 0.0055, steel, 0, 0.27 + i * 0.036, 0);
  for (let i = 0; i < 30; i++) add(S, cyl(0.0055, 0.0055, 0.72, 6), steel, Math.cos(i * TAU / 30) * 0.17, 0.6, Math.sin(i * TAU / 30) * 0.17);

  yield;
  // A small plot of crop
  const F = new T.Group(); F.position.set(3.95, FLOOR, 0.95); F.rotation.y = -0.3; lab.add(F);
  add(F, new T.BoxGeometry(1.25, 0.14, 0.95), std('#5b4130', 0.95), 0, 0.07, 0);
  const blade = new T.CylinderGeometry(0.001, 0.045, 0.3, 6, 4); { const p = blade.attributes.position; for (let i = 0; i < p.count; i++) { const h = p.getY(i) + 0.15; p.setXYZ(i, p.getX(i) + h * h * 1.6, h, p.getZ(i) * 0.3); } blade.computeVertexNormals(); }
  const crop = new T.InstancedMesh(blade, std('#4fae55', 0.55), 4 * 7 * 5); crop.castShadow = crop.receiveShadow = true; F.add(crop);
  let k = 0; for (let r = 0; r < 4; r++) for (let c = 0; c < 7; c++) for (let b = 0; b < 5; b++) { o.position.set(-0.51 + c * 0.17, 0.13, -0.33 + r * 0.22); o.rotation.set(0, b * 1.257 + c + r * 2, 0); o.scale.setScalar(0.62 + hashy(k) * 0.4); o.updateMatrix(); crop.setMatrixAt(k++, o.matrix); }
  function hashy(i) { const s = Math.sin(i * 91.7) * 43758.5; return s - Math.floor(s); }
  const ND = 70, dose = many(F, ND, grainGeometry(1), std('#ffe07a', 0.6)), amount = glider(0.4, 0.8);

  join(lab, [B, head]);

  yield;
  /* ----- Light ----- */
  const sunlight = new T.DirectionalLight('#fff3d9', 0), lamp = new T.SpotLight('#ffe9c0', 0, 0, 0.42, 0.7, 0), hemi = new T.HemisphereLight('#dfeefa', '#5d7f4d', 0), rim = new T.DirectionalLight('#9fc7d6', 0);
  for (const l of [sunlight, lamp]) { l.castShadow = true; l.shadow.mapSize.set(coarse ? 1024 : 2048, coarse ? 1024 : 2048); l.shadow.bias = -0.0006; l.shadow.normalBias = 0.02; l.shadow.radius = 4; l.shadow.autoUpdate = false; }
  Object.assign(sunlight.shadow.camera, { left: -4.5, right: 3, top: 3.5, bottom: -3.5, near: 1, far: 26 }); lamp.shadow.camera.near = 0.6; lamp.shadow.camera.far = 14;
  rim.position.set(6, 4, -7); scene.add(sunlight, sunlight.target, lamp, lamp.target, hemi, rim);

  const glide = glider(0.45, 0.5), aimX = glider(0.12, 0.45), aim = V(0.9, 0.1, 0.4), want = V(), q = V(), beamEnd = V();
  let W = 1, H = 1, halves = [], stacked = false, time = 0, sunLeft = -1.8;
  function layout(ratio) {
    const b = box.getBoundingClientRect(); W = b.width; H = b.height;
    halves = [...box.querySelectorAll('.half')].map(e => { const r = e.getBoundingClientRect(); return { x: r.left - b.left, y: r.top - b.top, w: r.width, h: r.height }; });
    stacked = halves[1].y > 10; renderer.setPixelRatio(Math.min(ratio, Math.sqrt(6.5e6 / (W * H)))); renderer.setSize(W, H, false);
    if (!stacked) { // keep the sun clear of the words
      const [, , w] = look(0), at = x => (q.set(x, 1.95, -0.9).project(cam).x * 0.5 + 0.5) * w, a = at(-2), unit = at(-1) - a, text = box.querySelector('.half p').getBoundingClientRect().right - b.left;
      sunLeft = clamp(-2 + (text + 26 - a) / unit + 0.42, -2.1, -0.85);
    }
  }
  // Which part of the scene each half shows. Side by side, both share one camera so the granule lines up across the seam.
  function look(i) {
    const h = halves[i], t = 2 * Math.tan(14 * Math.PI / 180);
    let vx = 0, vw = W, vy = 0, vh = H, wide, tall, sy;
    if (stacked) { vy = h.y; vh = h.h; wide = i ? 4.9 : 4.6; tall = 7; sy = i ? 0.2 : 0.185; want.set(i ? 2.3 : -0.7, -0.1, 0); }
    else { wide = 10.2; tall = 6.3; sy = 0.122; want.set(0, -0.1, 0); }
    const a = vw / vh, d = Math.max(tall / t, wide / (t * a));
    cam.aspect = a; cam.position.copy(want).add(q.set(0, 0.27, 1).normalize().multiplyScalar(d)); cam.lookAt(want); cam.near = d * 0.2; cam.far = d + 40;
    cam.setViewOffset(vw, vh, 0, -sy * vh, vw, vh); cam.updateMatrixWorld();
    renderer.setViewport(vx, H - vy - vh, vw, vh); renderer.setScissor(h.x, H - h.y - h.h, h.w, h.h);
    return [vx, vy, vw, vh];
  }
  const spots = {
    air: () => q.set(-2.75, 0.98, 0.6), food: () => q.set(-2.45, onLeaf(-2.45, 1.05, -0.05), 1.2),
    mix: () => B.localToWorld(q.set(0.1, 0.3, RB)), screen: () => S.localToWorld(q.set(0, 1.08, 0.05)), dose: () => F.localToWorld(q.set(0.1, 0.07, 0.48)), coat: () => q.set(0.5, 1.3, 0.1)
  };

  const p = { on: false, x: 0, y: 0 }, ray = V();
  let turn = 0, fresh = true;
  function frame(dt, show) {
    turn++; if (!dt) fresh = true;
    if (!calm) time += dt;
    const t = time, onDay = p.on && p.side === 0, onLab = p.on && p.side === 1;
    // Daylight half
    glide.move(dt, onDay, p.u); const u = glide.u;
    sun.g.position.set(mix(stacked ? -1.7 : sunLeft, stacked ? 0.5 : -0.7, u), (stacked ? 2.15 : 1.95) + Math.sin(u * Math.PI) * 0.12, -0.9); sun.ball.rotation.y = t * 0.05; sun.u.uT.value = t;
    rays.aim(sun.g.position, beamEnd.set(-0.35, -0.2, 0.1)); rays.scale.x = rays.scale.z = 0.42;
    leaf.u.uT.value = t;
    for (let i = 0; i < NG; i++) { // polluted air drifts to the lit coat, turns into nitrate, and sinks into the leaf
      const r = R[i], c = (t * 0.075 + i / NG) % 1, th = 2.25 + r[1] * 1.0, ph = (r[2] - 0.25) * 1.5, hx = Math.cos(th) * 1.5, hy = Math.sin(th) * 1.25 - 0.1, hz = 0.55 + ph * 0.6;
      const a = clamp(c / 0.5), e = a * a * (3 - 2 * a), sx = -3.9 + r[3] * 1.3, sy = 0.2 + r[0] * 1.5;
      gas.put(i, mix(sx, hx, e) + Math.sin(t * 0.7 + i) * 0.12 * (1 - e), mix(sy, hy, e) + Math.cos(t * 0.6 + i * 2) * 0.1 * (1 - e), mix(0.5 + r[2], hz, e), c < 0.5 ? 0.115 * smooth(0, 0.12, c) : 0, t * 0.6);
      const f = clamp((c - 0.5) / 0.5), lx = -1.45 - r[1] * 1.7, lz = 0.75 + r[2] * 0.9, g = Math.min(1, f / 0.6), fy = onLeaf(lx, lz, 0.07);
      nit.put(i, mix(hx, lx, g), mix(hy, fy, g * g) + Math.sin(g * Math.PI) * 0.12 - smooth(0.75, 1, f) * 0.1, mix(hz, lz, g), c >= 0.5 ? 0.12 * smooth(0, 0.06, f) * (1 - smooth(0.78, 1, f)) : 0, t * 0.5);
    }
    // One of each stays put for its label
    gas.put(NG, -2.75, 0.75 + Math.sin(t) * 0.03, 0.6, 0.15, Math.sin(t * 0.5) * 0.3); nit.put(NG, -2.45, onLeaf(-2.45, 1.05, 0.13), 1.05, 0.15, t * 0.25);
    gas.instanceMatrix.needsUpdate = nit.instanceMatrix.needsUpdate = true;
    // Lab half: the stick stirs by itself, and the lamp follows the cursor
    free += dt; const go = free % 9 < 5.2 ? 1 : 0;
    stick.move(dt, false, 0, go); if (!calm) stir += (go - stir) * (1 - Math.exp(-dt * (go > stir ? 2 : 0.6)));
    const tx = (stick.u - 0.5) * 0.84, tip = q.set(tx, 0.1, 0.1 + Math.sin(stick.u * Math.PI) * 0.16), topv = V(-0.3 + tx * 0.25, 2.0, -0.12);
    rod.position.copy(tip).add(topv).multiplyScalar(0.5); rod.quaternion.setFromUnitVectors(V(0, 1, 0), topv.clone().sub(tip).normalize());
    const swirl = (m, n, off, size) => { for (let i = 0; i < n; i++) {
      const r = R[(i + off) % 260], a = r[0] * TAU + t * (0.9 + r[1] * 0.9) * 0.9, rr = Math.sqrt(r[2]) * 0.5, k2 = clamp(stir * 1.3 - r[3] * 0.3), hr = Math.sqrt(r[1]) * 0.42, ha = r[0] * TAU;
      m.put(i, mix(Math.cos(ha) * hr, Math.cos(a) * rr, k2), mix(0.07 + (0.42 - hr) * 0.4 * r[2], 0.14 + r[3] * 0.76 + Math.sin(a * 2 + i) * 0.03, k2), mix(Math.sin(ha) * hr, Math.sin(a) * rr, k2), size * (0.6 + r[1] * 0.8), t * 0.6 * k2);
    } m.instanceMatrix.needsUpdate = true; };
    swirl(mix1, NW, 0, 0.025); swirl(mix2, 60, 90, 0.021);
    amount.move(dt, false, 0); const nd = mix(8, ND, amount.u);
    for (let i = 0; i < ND; i++) { const r = R[i + 100]; dose.put(i, (r[0] - 0.5) * 1.14, 0.16 + r[2] * 0.16, (r[1] - 0.5) * 0.84, 0.026 * clamp(nd - i)); } dose.instanceMatrix.needsUpdate = true;
    aimX.move(dt, onLab, p.u); const au = aimX.u;
    want.set(mix(0.75, 4.1, au), mix(0.1, FLOOR + 0.4, smooth(0, 0.45, au)), mix(0.35, 0.8, smooth(0, 0.5, au))); aim.lerp(want, calm ? 1 : 1 - Math.exp(-dt * 6));
    head.lookAt(aim); lamp.position.copy(neck); lamp.target.position.copy(aim); shine.aim(neck, beamEnd.copy(aim).sub(neck).multiplyScalar(1.12).add(neck));

    renderer.setScissorTest(true);
    for (const i of [0, 1]) {
      if (!show[i]) continue;
      day.visible = !i; lab.visible = !!i;
      sunlight.position.copy(sun.g.position).multiplyScalar(2.4).add(q.set(0, 4, 5)); sunlight.intensity = i ? 0 : 3.1; lamp.intensity = i ? 11 : 0; rim.intensity = i ? 1.1 : 0;
      hemi.intensity = i ? 0.25 : 0.75; scene.environmentIntensity = i ? 0.25 : 0.55;
      if (fresh || (turn + i) % 2) (i ? lamp : sunlight).shadow.needsUpdate = true; // the two halves take turns to redraw their shadows
      look(i); sun.halo.quaternion.copy(cam.quaternion); renderer.render(scene, cam);
    }
    fresh = false;
  }
  // Where a 3D point lands on the page, inside the box
  function where(i, name) { const [x, y, w, h] = look(i); q.copy(spots[name]()).project(cam); return [x + (q.x * 0.5 + 0.5) * w, y + (-q.y * 0.5 + 0.5) * h]; }
  function sleep() { renderer.setSize(1, 1, false); [sunlight, lamp].forEach(l => { if (l.shadow.map) { l.shadow.map.dispose(); l.shadow.map = null; } }); }
  // Shader programs are made in the background before the first picture is drawn
  const warm = () => { look(0); return Promise.race([renderer.compileAsync(scene, cam), new Promise(f => setTimeout(f, 4000))]).catch(() => {}); };
  return { frame, layout, warm, where, sleep, p, get halves() { return halves; }, get stacked() { return stacked; } };
}

/* ---------- On the page ---------- */
const canvas = box.querySelector('canvas'), tags = [...box.querySelectorAll('.chip')];
let model = null, last = 0, asked = 0, ratio = Math.min(devicePixelRatio || 1, coarse ? 1.5 : 2), slow = 0, frames = 0, show = [true, true], awake = true;
// Draws one half per turn while the scene is still out of sight, and both at once when it is on screen
function paint() {
  const b = box.getBoundingClientRect(); if (calm || (b.top < innerHeight && b.bottom > 0)) { model.frame(0, [true, true]); return; }
  requestAnimationFrame(() => { if (!awake) return; model.frame(0, [true, false]); requestAnimationFrame(() => { if (awake) model.frame(0, [false, true]); }); });
}
function fit() {
  if (!awake) return;
  model.layout(ratio); paint();
  const spots = tags.map(e => {
    const [x, y] = model.where(+e.dataset.half, e.dataset.at), up = model.stacked, L = +(up && e.dataset.pgap || e.dataset.gap), lead = +(up && e.dataset.plead || e.dataset.lead || 22), w = e.offsetWidth, h = e.offsetHeight;
    return { e, x, y, w, h, X: clamp(x - lead, 12, box.clientWidth - w - 12), Y: e.dataset.dir === 'above' ? y - h - L : Math.min(y + L, model.halves[+e.dataset.half].y + model.halves[+e.dataset.half].h - h - 10) };
  });
  for (const a of spots) for (const b of spots) if (a !== b && a.X < b.X && a.X + a.w + 8 > b.X && Math.abs(a.Y - b.Y) < a.h + 6) { if (b.X - a.w - 8 >= 12) a.X = b.X - a.w - 8; else a.Y = b.Y - a.h - 8; } // make room for a neighbour
  spots.forEach(({ e, x, y, h, X, Y }) => { e.style.transform = `translate(${X.toFixed(1)}px,${Y.toFixed(1)}px)`; e.style.setProperty('--x', (x - X).toFixed(1) + 'px'); e.style.setProperty('--y', (y - Y).toFixed(1) + 'px'); e.style.setProperty('--len', Math.abs(e.dataset.dir === 'above' ? y - Y - h : Y - y).toFixed(1) + 'px'); });
}
function tick(now) {
  asked = 0; if (!awake || (!show[0] && !show[1])) { last = 0; return; }
  if (last && now - last < 14.5) { asked = requestAnimationFrame(tick); return; } // 60 a second is plenty here
  const dt = last ? (now - last) / 1000 : 0; last = now;
  if (!document.hidden) model.frame(Math.min(dt, 0.05), show);
  if (dt) { frames++; if (dt > 0.034) slow++; if (frames === 50) { if (slow > 25 && ratio > 0.75) { ratio = Math.max(0.75, ratio * 0.75); fit(); } frames = slow = 0; } }
  asked = requestAnimationFrame(tick);
}
async function start() {
  try { model = await LeafScene.slowly(build(canvas)); model.layout(ratio); await model.warm(); } catch (e) { box.classList.add('still'); if (window.Eco) Eco.slow(); return; } // no WebGL: the still picture stays
  box.classList.add('live3d'); fit();
  new ResizeObserver(fit).observe(box); if (document.fonts) document.fonts.ready.then(fit);
  // Off screen, give the picture and shadow memory back
  new IntersectionObserver(es => { const on = es[es.length - 1].isIntersecting; if (on === awake) return; awake = on; if (on) fit(); else model.sleep(); }, { rootMargin: '35% 0px' }).observe(box);
  if (calm) return;
  const sides = [...box.querySelectorAll('.half')]; show = [false, false];
  const io = new IntersectionObserver(es => { es.forEach(e => { show[sides.indexOf(e.target)] = e.isIntersecting; }); if ((show[0] || show[1]) && !asked) { last = 0; asked = requestAnimationFrame(tick); } }); sides.forEach(s => io.observe(s));
  const at = e => {
    const b = box.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top, i = model.halves.findIndex(h => x >= h.x && x < h.x + h.w && y >= h.y && y < h.y + h.h), h = model.halves[i];
    if (!h) { model.p.on = false; return; }
    Object.assign(model.p, { on: true, side: i, u: (x - h.x) / h.w });
  };
  box.addEventListener('pointermove', at); box.addEventListener('pointerdown', at);
  ['pointerleave', 'pointercancel'].forEach(n => box.addEventListener(n, () => { model.p.on = false; }));
}
start(); // this file is only loaded when the visitor is a few screens away (boot.js)
})();
