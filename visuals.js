/* Living pictures: coins, falling granules, the leaf you light with the sun, and the test bench. Plain canvas, no libraries. */
(function () {
'use strict';
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, f) => a + (b - a) * f;
const smooth = (a, b, v) => { const f = clamp((v - a) / (b - a)); return f * f * (3 - 2 * f); };
const TAU = Math.PI * 2;
let sd = 29; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;

/* A canvas that draws only while it is on screen, and knows where the pointer is */
function live(cv, setup, draw, still = 5) {
  const ctx = cv.getContext('2d'), p = { x: 0, y: 0, vx: 0, vy: 0, on: false };
  let W = 0, H = 0, seen = false, last = 0, t = 0, ask = 0;
  const once = dt => { ctx.clearRect(0, 0, W, H); draw(ctx, W, H, t, dt, p); p.vx *= 0.8; p.vy *= 0.8; };
  const fit = () => {
    W = cv.clientWidth; H = cv.clientHeight; if (!W || !H) return;
    const r = Math.min(devicePixelRatio || 1, 2); cv.width = Math.round(W * r); cv.height = Math.round(H * r); ctx.setTransform(cv.width / W, 0, 0, cv.height / H, 0, 0);
    setup(W, H, r);
    if (calm) for (let i = 0; i < still * 30; i++) { t += 1 / 30; if (i > still * 30 - 2) once(1 / 30); else draw(ctx, W, H, t, 1 / 30, p); } else once(0);
  };
  const tick = now => { ask = 0; if (!seen) return; const dt = last ? Math.min(0.04, (now - last) / 1000) : 0; last = now; if (W && !document.hidden) { t += dt; once(dt); } ask = requestAnimationFrame(tick); };
  if (!calm) {
    new IntersectionObserver(es => { seen = es[es.length - 1].isIntersecting; last = 0; if (seen && !ask) ask = requestAnimationFrame(tick); }, { rootMargin: '60px' }).observe(cv);
    cv.addEventListener('pointermove', e => { const b = cv.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top; if (p.on) { p.vx = x - p.x; p.vy = y - p.y; } p.x = x; p.y = y; p.on = true; });
    cv.addEventListener('pointerdown', e => { const b = cv.getBoundingClientRect(); p.x = e.clientX - b.left; p.y = e.clientY - b.top; p.on = true; });
    ['pointerleave', 'pointercancel'].forEach(n => cv.addEventListener(n, () => { p.on = false; p.vx = p.vy = 0; }));
  }
  new ResizeObserver(fit).observe(cv);
}
const sheet = (w, h, r, paint) => { const c = document.createElement('canvas'); c.width = Math.ceil(w * r); c.height = Math.ceil(h * r); const g = c.getContext('2d'); g.scale(r, r); paint(g); return c; };
const ball = (hi, mid, lo) => sheet(64, 64, 1, g => { const f = g.createRadialGradient(24, 21, 2, 32, 32, 31); f.addColorStop(0, hi); f.addColorStop(0.42, mid); f.addColorStop(1, lo); g.fillStyle = f; g.beginPath(); g.arc(32, 32, 31, 0, 7); g.fill(); });
const S = {
  n: ball('#8fa9f2', '#3259c6', '#1a3384'), o: ball('#ff9d8e', '#d4402f', '#8a2015'), grain: ball('#fdf3bf', '#ecca5c', '#b98f25'),
  leaf: ball('#58ab74', '#1f6b3a', '#0f4223'), sprout: ball('#cbeab4', '#86bf72', '#538a45')
};
const dot = (c, s, x, y, r) => c.drawImage(s, x - r, y - r, r * 2, r * 2);
// Nitrogen in the middle; two oxygens make a nitrogen oxide, three make nitrate
function molecule(c, x, y, a, s, arms) {
  const L = 11 * s; c.strokeStyle = '#e6ecea'; c.lineWidth = 2.6 * s; c.beginPath(); const at = [];
  for (let i = 0; i < arms; i++) { const q = a + (arms === 3 ? i * TAU / 3 : i ? 2.34 : 0); at.push([x + Math.cos(q) * L, y + Math.sin(q) * L]); c.moveTo(x, y); c.lineTo(at[i][0], at[i][1]); }
  c.stroke(); dot(c, S.n, x, y, 5.8 * s); at.forEach(q => dot(c, S.o, q[0], q[1], 4.7 * s));
}
const lump = r => { // one yellow granule, seen from the side
  const bits = []; for (let i = 0; i < 70; i++) { const a = rnd() * TAU, d = Math.sqrt(rnd()) * r * 0.82; bits.push([Math.cos(a) * d, Math.sin(a) * d, r * (0.17 + rnd() * 0.12)]); }
  bits.sort((p, q) => Math.hypot(q[0], q[1]) - Math.hypot(p[0], p[1]));
  return sheet(r * 2.4, r * 2.4, 2, g => { g.translate(r * 1.2, r * 1.2); g.fillStyle = '#c49b32'; g.beginPath(); g.arc(0, 0, r * 0.86, 0, 7); g.fill(); bits.forEach(b => dot(g, S.grain, b[0], b[1], b[2])); });
};

/* Something you can drag from side to side (0 to 1). When you let go it carries on from right there, picking up speed gently. */
function glider(u, speed) {
  let dir = 1, pace = 1;
  return { get u() { return u; }, move(dt, held, to, go = 1) {
    if (calm) return;
    if (held) { const step = (clamp(to) - u) * (1 - Math.exp(-dt * 14)); u += step; if (Math.abs(step) > 0.0015) dir = Math.sign(step); pace = 0; return; }
    pace += (go - pace) * (1 - Math.exp(-dt * 2.2)); u += dir * pace * speed * Math.sqrt(Math.max(u * (1 - u), 0.004)) * dt;
    if (u >= 1) { u = 1; dir = -1; } else if (u <= 0) { u = 0; dir = 1; }
  } };
}

/* ---------- Out of every $100: coins flip to gold ---------- */
$$('.coins canvas').forEach((cv, which) => {
  const a = +cv.dataset.a, b = +cv.dataset.b, extra = new Float32Array(100), spin = new Float32Array(100); let gold, pale, d, r;
  const face = (k, res) => sheet(r * 2 + 2, r * 2 + 5, res, g => {
    const x = r + 1, y = r + 1; g.fillStyle = k ? '#9a6d06' : '#c3d0ca'; g.beginPath(); g.arc(x, y + 2.5, r, 0, 7); g.fill();
    g.fillStyle = k ? '#f4c63d' : '#e3ebe7'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    g.strokeStyle = k ? '#ffe48c' : '#f7faf8'; g.lineWidth = Math.max(1, r * 0.12); g.beginPath(); g.arc(x, y, r * 0.78, 0, 7); g.stroke();
    if (k) { g.fillStyle = '#7c5704'; g.font = `700 ${r * 1.1}px "Mona Sans", system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('$', x, y + r * 0.06); }
  });
  live(cv, (W, H, res) => { d = W / 10; r = d * 0.42; gold = face(1, res); pale = face(0, res); }, (c, W, H, t, dt, p) => {
    const T = 10, q = (t + which * -0.35 + T) % T;
    for (let i = 0; i < 100; i++) {
      const col = i % 10, row = i / 10 | 0, x = (col + 0.5) * d, y = H - 6 - (row + 0.5) * d, go = 0.4 + i * 0.045;
      let f = i < b ? smooth(go, go + 0.45, q) * (1 - smooth(T - 1 + col * 0.03, T - 0.55 + col * 0.03, q)) : 0; // turned over or not
      if (i >= a && i < b) f *= 0.5 + 0.5 * Math.cos(smooth(3.4, 9, q) * TAU * 3 + (i - a) * 0.24) ; // the part that changes from year to year keeps flipping
      if (p.on && Math.hypot(p.x - x, p.y - y) < d * 1.1 && spin[i] < 1) spin[i] = 9;
      extra[i] += spin[i] * dt; spin[i] *= Math.exp(-dt * 1.6); if (spin[i] < 1.2) { spin[i] = 0; extra[i] += (Math.round(extra[i] / TAU) * TAU - extra[i]) * Math.min(1, dt * 9); }
      const turn = Math.cos(f * Math.PI + extra[i]), up = Math.sin(clamp(f) * Math.PI) * d * 0.22, w = Math.max(0.06, Math.abs(turn));
      c.drawImage(turn < 0 ? gold : pale, x - (r + 1) * w, y - r - 1 - up, (r * 2 + 2) * w, r * 2 + 5);
    }
  });
});

/* ---------- Price rises: one granule for every percent ---------- */
{
  const cv = $('#pour'), goal = [60, 31], skin = [S.leaf, S.sprout], names = ['Urea', 'All fertilizer']; let tubes = [], d = 0, floor = 0, clock = 0;
  const start = () => { clock = 0; tubes.forEach((q, k) => { q.balls = Array.from({ length: goal[k] }, (_, i) => { const row = i / 5 | 0; return { i, tx: q.x + d * (0.62 + i % 5 + (row % 2 ? 0.26 : 0)), ty: floor - d * (0.5 + row * 0.9), x: q.x + q.w / 2 + (rnd() - 0.5) * d * 2, y: -d, vx: 0, vy: 0, down: false }; }); }); };
  live(cv, (W, H) => {
    floor = H - 40; d = Math.min((floor - 64) / 11.4, W / 13.5); const w = d * 5.5, gap = Math.min(W - w * 2, d * 3);
    tubes = [0, 1].map(k => ({ x: k * (w + gap), w, balls: [] })); start();
  }, (c, W, H, t, dt, p) => {
    clock += dt; const T = 9.2, out = clock > T; if (clock > T + 1) start();
    tubes.forEach((q, k) => {
      const top = floor - d * 11.4; c.save(); c.beginPath(); c.roundRect(q.x, -20, q.w, floor + 20, [0, 0, 10, 10]); c.clip();
      const g = c.createLinearGradient(0, top - 20, 0, floor); g.addColorStop(0, 'rgba(207,224,217,0)'); g.addColorStop(0.35, 'rgba(207,224,217,.55)'); g.addColorStop(1, 'rgba(207,224,217,.9)'); c.fillStyle = g; c.fillRect(q.x, top - 20, q.w, floor);
      let n = 0, high = floor;
      for (const b of q.balls) {
        if (clock < 0.3 + b.i * 0.05) continue;
        if (p.on && !out && b.down) { const dx = b.x - p.x, dy = b.y - p.y, far = Math.hypot(dx, dy), hit = Math.min(1, Math.hypot(p.vx, p.vy) / 14); if (far < d * 2 && hit > 0.05) { b.vx += dx / (far + 1) * 420 * hit * (1 - far / (d * 2)); b.vy -= 330 * hit * (1 - far / (d * 2)); } }
        b.vy += 1500 * dt; b.y += b.vy * dt; b.vx = (b.vx + (b.tx - b.x) * 70 * dt) * Math.exp(-dt * 8); b.x = clamp(b.x + b.vx * dt, q.x + d * 0.5, q.x + q.w - d * 0.5);
        if (!out && b.y > b.ty) { b.y = b.ty; b.vy = Math.abs(b.vy) > 90 ? -b.vy * 0.3 : 0; b.down = true; }
        if (b.down && !out) { n++; high = Math.min(high, b.ty); }
        if (b.y < H + d) dot(c, skin[k], b.x, b.y, d * 0.49);
      }
      c.restore();
      q.top = mix(q.top === undefined ? floor : q.top, out ? floor : high, Math.min(1, dt * 9)); q.n = out ? Math.max(0, (q.n || 0) - dt * 90) : n;
      c.strokeStyle = 'rgba(31,107,58,.4)'; c.lineWidth = 2; c.beginPath(); c.moveTo(q.x + 1, top - 6); c.lineTo(q.x + 1, floor - 9); c.quadraticCurveTo(q.x + 1, floor, q.x + 10, floor); c.lineTo(q.x + q.w - 10, floor); c.quadraticCurveTo(q.x + q.w - 1, floor, q.x + q.w - 1, floor - 9); c.lineTo(q.x + q.w - 1, top - 6); c.stroke();
      c.fillStyle = '#10231a'; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.font = `650 ${clamp(d * 1.55, 24, 40)}px "Mona Sans", system-ui, sans-serif`; c.strokeStyle = '#f3f7f6'; c.lineWidth = 7; c.lineJoin = 'round'; c.strokeText(`+${Math.round(q.n)}%`, q.x + q.w / 2, q.top - d * 0.95); c.fillText(`+${Math.round(q.n)}%`, q.x + q.w / 2, q.top - d * 0.95);
      c.font = '500 16px "Mona Sans", system-ui, sans-serif'; c.fillText(names[k], q.x + q.w / 2, H - 10);
    });
  });
}

/* ---------- What research shows: put the sun over the grain ---------- */
{
  const cv = $('#sunlab'), hexes = (a, b, f) => { const n = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), p = n(a), q = n(b); return `rgb(${p.map((v, i) => Math.round(mix(v, q[i], f))).join()})`; };
  const sun = glider(calm ? 0.5 : 0.2, 0.62), veins = [-0.62, -0.36, -0.12, 0.14, 0.38, 0.6].flatMap(x => [[x, -1], [x, 1]]);
  let grain, r = 0, L = 0, B = 0, cx = 0, cy = 0, drops = [], due = 0, fed = 0, nextVein = 0;
  const edge = (x, s) => s * B * 1.1 * Math.pow(Math.max(0, 1 - x * x), 0.8); // how far the leaf reaches at x
  const end = ([x, s]) => { const ex = x + 0.2; return [ex * L, edge(ex, s) * 0.84]; };
  const bend = ([x, s]) => [(x + 0.06) * L, edge(x + 0.1, s) * 0.5];
  live(cv, (W, H) => { L = Math.min(W * 0.44, H * 1.25); B = Math.min(H * 0.23, L * 0.44); cx = W / 2; cy = H * 0.71; r = Math.min(H * 0.125, L * 0.2); sd = 77; grain = lump(r); drops = []; }, (c, W, H, t, dt, p) => {
    sun.move(dt, p.on, (p.x / W - 0.08) / 0.84, 1 - 0.55 * fed); const sx = W * (0.08 + 0.84 * sun.u), sy = H * (0.2 - Math.sin(sun.u * Math.PI) * 0.03), half = Math.max(84, W * 0.13), gy = cy - r * 0.62;
    const lit = smooth(half * 1.25, half * 0.45, Math.abs(cx - sx)); fed += (lit - fed) * (1 - Math.exp(-dt * (lit > fed ? 1.1 : 0.45)));
    const sky = c.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, hexes('#a9c3c8', '#bfe0ea', lit)); sky.addColorStop(1, hexes('#c4d5d3', '#fbf3d2', lit)); c.fillStyle = sky; c.fillRect(0, 0, W, H);
    const halo = c.createRadialGradient(sx, sy, 20, sx, sy, H * 0.42); halo.addColorStop(0, 'rgba(255,226,120,.95)'); halo.addColorStop(1, 'rgba(255,226,120,0)'); c.fillStyle = halo; c.fillRect(0, 0, W, H);
    c.save(); c.translate(cx, cy); c.rotate(-0.045);
    // One big leaf
    const shape = (dy, k = 1) => { c.beginPath(); for (let i = 0; i <= 80; i++) { const x = -1 + i / 40; c.lineTo(x * L, edge(x, -1) * k + dy); } for (let i = 80; i >= 0; i--) { const x = -1 + i / 40; c.lineTo(x * L, edge(x, 1) * k + dy); } c.closePath(); };
    c.fillStyle = 'rgba(16,35,26,.13)'; shape(H * 0.045); c.fill();
    c.lineCap = 'round'; c.strokeStyle = hexes('#4f7c57', '#2f8a43', fed); c.lineWidth = Math.max(7, L * 0.024); c.beginPath(); c.moveTo(-L * 0.96, 0); c.quadraticCurveTo(-L * 1.1, 4, -L * 1.22, L * 0.07); c.stroke();
    c.fillStyle = hexes('#5f8d68', '#4db255', fed); shape(0); c.fill();
    c.save(); shape(0); c.clip(); c.fillStyle = hexes('#527f5c', '#3b9c4a', fed); c.fillRect(-L, 0, L * 2, B * 2); c.restore();
    c.strokeStyle = hexes('#86ad8b', '#d6f09a', fed); c.lineWidth = Math.max(2, L * 0.007); veins.forEach(v => { const e = end(v), b = bend(v); c.beginPath(); c.moveTo(v[0] * L, 0); c.quadraticCurveTo(b[0], b[1], e[0], e[1]); c.stroke(); });
    c.lineWidth = Math.max(4, L * 0.014); c.beginPath(); c.moveTo(-L * 0.97, 0); c.lineTo(L * 0.94, 0); c.stroke();
    // Nitrate leaves the grain and spreads through the leaf
    due -= dt * lit; if (due <= 0 && lit > 0.3) { due = 0.17; drops.push({ v: veins[nextVein = (nextVein + 5) % veins.length], a: 0 }); }
    const size = clamp(L * 0.021, 5, 11); drops = drops.filter(d => (d.a += dt / 2.6) < 1);
    for (const d of drops) {
      const k = clamp(d.a / 0.45), f = clamp((d.a - 0.45) / 0.55), e = end(d.v), b = bend(d.v), g = 1 - f, x = f ? g * g * d.v[0] * L + 2 * g * f * b[0] + f * f * e[0] : d.v[0] * L * k, y = f ? 2 * g * f * b[1] + f * f * e[1] : 0, s = size * (1 - f * 0.55);
      c.globalAlpha = 0.35 * (1 - f * f); c.fillStyle = '#fff3ae'; c.beginPath(); c.arc(x, y, s * 2, 0, 7); c.fill(); c.globalAlpha = 1 - f * f * f; dot(c, S.grain, x, y, s);
    }
    c.globalAlpha = 1; c.restore();
    // The beam and the sun
    const low = cy + B * 0.75, beam = c.createLinearGradient(0, sy, 0, low); beam.addColorStop(0, 'rgba(255,221,96,.85)'); beam.addColorStop(0.65, 'rgba(255,226,120,.38)'); beam.addColorStop(1, 'rgba(255,226,120,0)'); c.fillStyle = beam; c.beginPath(); c.moveTo(sx - 30, sy); c.lineTo(sx - half, low); c.lineTo(sx + half, low); c.lineTo(sx + 30, sy); c.fill();
    const R = clamp(H * 0.085, 30, 46); c.fillStyle = '#f9c93a'; c.beginPath(); c.arc(sx, sy, R, 0, 7); c.fill(); c.fillStyle = '#ffe07a'; c.beginPath(); c.arc(sx, sy, R * 0.76, 0, 7); c.fill();
    // One big grain
    if (lit > 0) { const q = c.createRadialGradient(cx, gy, r * 0.6, cx, gy, r * 2.3); q.addColorStop(0, `rgba(255,240,150,${0.95 * lit})`); q.addColorStop(1, 'rgba(255,240,150,0)'); c.fillStyle = q; c.fillRect(cx - r * 3, gy - r * 3, r * 6, r * 6); }
    c.fillStyle = 'rgba(16,35,26,.22)'; c.beginPath(); c.ellipse(cx, cy + r * 0.16, r * 0.9, r * 0.24, 0, 0, 7); c.fill();
    const s = r * 2.4 * (1 + lit * 0.05 * (1 + Math.sin(t * 5) * 0.4)); c.drawImage(grain, cx - s / 2, gy - s / 2, s, s);
    if (lit < 1) { c.fillStyle = `rgba(40,58,46,${0.3 * (1 - lit)})`; c.beginPath(); c.arc(cx, gy, r * 0.97, 0, 7); c.fill(); }
  }, 5);
}

/* ---------- The test bench: four questions, still open ---------- */
{
  const ink = 'rgba(16,35,26,.62)', cup = (c, x, y, w, h, level, t, wob = 1) => {
    c.fillStyle = 'rgba(130,193,208,.42)'; c.beginPath(); c.moveTo(x + 3, y + h * level); for (let i = 0; i <= 12; i++) c.lineTo(x + 3 + (w - 6) * i / 12, y + h * level + Math.sin(t * 2.6 + i * 0.9) * 1.8 * wob); c.lineTo(x + w - 3, y + h - 12); c.quadraticCurveTo(x + w - 3, y + h - 2, x + w - 13, y + h - 2); c.lineTo(x + 13, y + h - 2); c.quadraticCurveTo(x + 3, y + h - 2, x + 3, y + h - 12); c.fill();
    c.strokeStyle = ink; c.lineWidth = 2.5; c.lineCap = 'round'; c.beginPath(); c.moveTo(x - 6, y - 3); c.quadraticCurveTo(x, y, x, y + 8); c.lineTo(x, y + h - 12); c.quadraticCurveTo(x, y + h, x + 12, y + h); c.lineTo(x + w - 12, y + h); c.quadraticCurveTo(x + w, y + h, x + w, y + h - 12); c.lineTo(x + w, y - 3); c.stroke();
    c.lineWidth = 1.5; c.beginPath(); for (let i = 1; i < 5; i++) { c.moveTo(x + w - 5, y + h * (0.3 + i * 0.13)); c.lineTo(x + w - (i % 2 ? 13 : 19), y + h * (0.3 + i * 0.13)); } c.stroke();
    c.fillStyle = 'rgba(255,255,255,.55)'; c.beginPath(); c.roundRect(x + 9, y + 16, 5, h * 0.55, 3); c.fill();
  };
  const bits = Array.from({ length: 64 }, () => [rnd(), rnd(), rnd(), rnd()]), big = lump(26); const stick = glider(0.35, 4.6), dose = glider(0.6, 0.9); let stir = 0, free = 0;
  const heap = (u, v, w) => [(u - 0.5) * w * 0.8, (1 - Math.abs(u - 0.5) * 1.7) * v * 24];
  const act = [
    (c, W, H, t) => { // drop, dissolve, pass the screen
      const q = t % 8, w = W * 0.54, h = H * 0.66, x = (W - w) / 2, y = H - h - 2, surf = y + h * 0.24, net = y + h * 0.68, melt = smooth(1.3, 4.4, q), fade = 1 - smooth(7.3, 7.9, q);
      const gy = q < 0.75 ? mix(-34, surf + 24, (q / 0.75) ** 2) : surf + 24 + Math.sin((q - 0.75) * 5) * 7 * Math.exp(-(q - 0.75)) + smooth(0.8, 3, q) * h * 0.13, s = 62 * (1 - melt * 0.86);
      cup(c, x, y, w, h, 0.24, t, 1 + 4 * Math.exp(-Math.abs(q - 0.8) * 3));
      c.globalAlpha = fade; bits.forEach((b, i) => { const go = 1.4 + b[0] * 3, k = q - go; if (k < 0) return; const end = y + h - 7 - b[1] * 13, yy = Math.min(end, surf + 34 + h * 0.13 + k * (30 + b[2] * 34)), xx = W / 2 + (b[3] - 0.5) * w * 0.82 * smooth(0, 1.6, k) + Math.sin(k * 3 + i) * 3; dot(c, i % 3 ? S.grain : S.sprout, xx, yy, 2.6 + b[1] * 1.7); });
      if (melt < 1) c.drawImage(big, W / 2 - s / 2, gy - s / 2, s, s); c.globalAlpha = 1;
      c.strokeStyle = '#1f6b3a'; c.lineWidth = 2; c.setLineDash([5, 6]); c.beginPath(); c.moveTo(x + 4, net); c.lineTo(x + w - 4, net); c.stroke(); c.setLineDash([]);
    },
    (c, W, H, t, dt, p) => { // stir and watch them spread, or sweep the cursor through
      free = p.on ? 0 : free + dt; const q = free % 8, w = W * 0.54, h = H * 0.66, x = (W - w) / 2, y = H - h - 2, on = p.on || q < 4.2 ? 1 : 0; stick.move(dt, p.on, (p.x - W / 2) / (w * 0.68) + 0.5, on); stir += (on - stir) * Math.min(1, dt * (on > stir ? 2.2 : 0.7));
      cup(c, x, y, w, h, 0.24, t, 1 + stir * 2.4);
      bits.forEach((b, i) => { const [hx, hy] = heap(b[0], b[1], w), a = b[2] * TAU + t * (1.4 + b[3]), sxx = Math.cos(a) * (0.15 + b[0] * 0.85) * w * 0.43, sy = h * 0.3 + b[1] * h * 0.62, k = clamp(stir * 1.25 - b[3] * 0.25); dot(c, i % 3 ? S.grain : S.sprout, W / 2 + mix(hx, sxx, k), mix(y + h - 6 - hy, y + sy + Math.sin(a * 2) * 4, k), 2.8 + b[3] * 1.8); });
      const rx = W / 2 + ((stick.u - 0.5) * w * 0.68); c.strokeStyle = '#7e938a'; c.lineWidth = 6; c.lineCap = 'round'; c.beginPath(); c.moveTo(W / 2 + (rx - W / 2) * 0.35 + 20, y - h * 0.3); c.lineTo(rx, y + h * 0.84); c.stroke();
    },
    (c, W, H, t) => { // lamp on, lamp off
      const q = t % 6, x = W / 2, on = smooth(1, 1.15, q) * (1 - smooth(4.9, 5, q)) * (q > 1.2 && q < 1.32 ? 0.35 : 1), ly = H * 0.24, gy = H - 44; 
      if (on > 0) { const g = c.createLinearGradient(0, ly, 0, H); g.addColorStop(0, `rgba(250,204,70,${0.75 * on})`); g.addColorStop(1, `rgba(250,204,70,${0.12 * on})`); c.fillStyle = g; c.beginPath(); c.moveTo(x - 30, ly); c.lineTo(x - W * 0.33, H - 4); c.lineTo(x + W * 0.33, H - 4); c.lineTo(x + 30, ly); c.fill(); }
      c.strokeStyle = ink; c.lineWidth = 3; c.beginPath(); c.moveTo(x, 0); c.lineTo(x, ly - 34); c.stroke(); c.fillStyle = '#1f6b3a'; c.beginPath(); c.moveTo(x - 13, ly - 36); c.lineTo(x + 13, ly - 36); c.lineTo(x + 40, ly); c.lineTo(x - 40, ly); c.fill(); c.fillStyle = on ? '#ffe27a' : '#cfdad4'; c.beginPath(); c.ellipse(x, ly, 29, 7, 0, 0, 7); c.fill();
      c.fillStyle = '#c9d6d0'; c.beginPath(); c.roundRect(x - 62, H - 13, 124, 11, 5); c.fill(); c.drawImage(big, x - 37, gy - 32, 74, 74);
      for (let i = 0; i < 5; i++) { const a = i * TAU / 5 + t * 0.35, r = W * 0.27 - on * W * 0.06 + Math.sin(t * 1.7 + i * 2) * 7; molecule(c, x + Math.cos(a) * r * 1.15, gy - 26 + Math.sin(a) * r * 0.62 - 10, t * 0.9 + i, 1, 2); }
      const s = 1 + Math.sin(t * 4) * 0.05; if (on > 0.5) { c.save(); c.translate(x, gy + 1); c.scale(s, s); c.fillStyle = '#10231a'; c.beginPath(); c.arc(0, 0, 17, 0, 7); c.fill(); c.fillStyle = '#ffd95e'; c.font = '700 23px "Mona Sans", system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('?', 0, 1.5); c.restore(); }
    },
    (c, W, H, t, dt, p) => { // more or less on the same plot
      const s = Math.min(W * 0.62, H * 0.7), x = (W - s) / 2, y = H - s - 46, n = mix(5, 64, dose.u), k = dose.u; dose.move(dt, p.on, (p.x - x) / s);
      c.save(); c.beginPath(); c.roundRect(x, y, s, s, 10); c.clip(); c.fillStyle = '#54a457'; c.fillRect(x, y, s, s); c.fillStyle = '#3f8f4c'; for (let i = 0; i < 9; i++) c.fillRect(x, y + s * i / 9, s, s / 20); c.restore();
      for (let i = 0; i < n; i++) dot(c, S.grain, x + s * (0.06 + bits[i][0] * 0.88), y + s * (0.06 + bits[i][1] * 0.88), 5.2 * Math.min(1, n - i));
      const by = H - 20; c.lineCap = 'round'; c.strokeStyle = '#cfdcd5'; c.lineWidth = 7; c.beginPath(); c.moveTo(x, by); c.lineTo(x + s, by); c.stroke(); c.strokeStyle = '#1f6b3a'; c.beginPath(); c.moveTo(x, by); c.lineTo(x + s * k, by); c.stroke(); c.fillStyle = '#f4c63d'; c.strokeStyle = '#10231a'; c.lineWidth = 2; c.beginPath(); c.arc(x + s * k, by, 11, 0, 7); c.fill(); c.stroke();
    }
  ];
  $$('.bench canvas').forEach((cv, i) => live(cv, () => {}, act[i], [3.4, 3.4, 3, 2][i]));
}
})();
