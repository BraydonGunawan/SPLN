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
  n: ball('#8fa9f2', '#3259c6', '#1a3384'), o: ball('#ff9d8e', '#d4402f', '#8a2015'), grain: ball('#fdf3bf', '#ecca5c', '#b98f25'), mo: ball('#e6dbff', '#a88ee0', '#6b519f'),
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

/* ---------- What research shows: you hold the sun ---------- */
{
  const cv = $('#sunlab'), tally = $('#made'), caps = $$('.facts li'), shown = [-9, -9, -9, -9]; let leafPic, grains = [], gas = [], helpers = [], sx = 0, made = 0, clock = 0;
  const tell = i => { if (clock - shown[i] < 2.2) return; shown[i] = clock; caps[i].classList.add('on'); setTimeout(() => caps[i].classList.remove('on'), 1100); };
  let W0 = 0, H0 = 0; const top = x => H0 * 0.56 + Math.sin(x * 0.0052 + 0.8) * H0 * 0.03;
  const enter = (m, first) => Object.assign(m, { k: 0, x: rnd() * W0, y: first ? rnd() * H0 * 0.45 : -20 - rnd() * 60, vx: (rnd() - 0.5) * 16, vy: 20 + rnd() * 16, a: rnd() * TAU, w: (rnd() - 0.5) * 2.4, age: 0 });
  live(cv, (W, H, res) => {
    W0 = W; H0 = H; sx = sx || W * 0.5; sd = 77;
    const n = Math.max(3, Math.round(W / 165)); grains = Array.from({ length: n }, (_, i) => { const r = 19 + rnd() * 11, x = W * (i + 0.5) / n + (rnd() - 0.5) * W / n * 0.35; return { x, r, y: top(x) - r * 0.72, pic: lump(r), lit: 0, pop: 0 }; });
    helpers = Array.from({ length: Math.max(3, Math.round(W / 190)) }, (_, i, l) => { const x = W * (i + 0.5) / Math.max(3, Math.round(W / 190)) + (rnd() - 0.5) * 40; return { x, y: top(x) + H * (0.2 + rnd() * 0.1), glow: 0 }; });
    gas = Array.from({ length: Math.max(9, Math.round(W / 44)) }, () => enter({}, true));
    leafPic = sheet(W, H, res, g => {
      const path = off => { g.beginPath(); g.moveTo(-5, H + 5); for (let x = -5; x <= W + 12; x += 12) g.lineTo(x, top(x) + off); g.lineTo(W + 12, H + 5); g.closePath(); };
      path(0); g.fillStyle = '#17462a'; g.fill(); g.save(); path(0); g.clip();
      const cell = (x, y, w, h, col, bits) => { g.fillStyle = col; g.beginPath(); g.roundRect(x, y, w, h, Math.min(w, h) * 0.42); g.fill(); g.fillStyle = 'rgba(255,255,255,.07)'; g.beginPath(); g.roundRect(x + 3, y + 3, w * 0.32, h - 6, w * 0.15); g.fill(); for (let i = 0; i < bits; i++) { g.fillStyle = i % 3 ? '#8ecb62' : '#5fae4d'; g.beginPath(); g.ellipse(x + w * (0.22 + rnd() * 0.56), y + h * (0.1 + rnd() * 0.8), 4.6, 3, rnd() * 3, 0, 7); g.fill(); } };
      for (let x = -20; x < W;) { const w = 40 + rnd() * 24; cell(x, top(x + w / 2) + 5, w - 3, 24, '#5aa152', 0); x += w; }
      const hh = H * 0.21; for (let x = -10; x < W;) { const w = 27 + rnd() * 9; cell(x, top(x + w / 2) + 33 + rnd() * 5, w - 4, hh * (0.86 + rnd() * 0.16), rnd() > 0.5 ? '#2c7c41' : '#338a48', 7); x += w; }
      for (let y = 0; y < 4; y++) for (let x = -10 + rnd() * 20; x < W;) { const w = 34 + rnd() * 26; cell(x, top(x) + 44 + hh + y * 42 + rnd() * 12, w, 28 + rnd() * 9, '#256c3a', 4); x += w + 8 + rnd() * 16; }
      g.restore(); path(0); g.strokeStyle = '#c4e69a'; g.lineWidth = 4; g.stroke();
    });
  }, (c, W, H, t, dt, p) => {
    clock = t; const want = p.on ? p.x : W * (0.5 + Math.sin(t * 0.42) * 0.34); sx += (want - sx) * (1 - Math.exp(-dt * 6)); const sy = H * 0.15, half = Math.max(80, W * 0.13);
    const sky = c.createRadialGradient(sx, sy, 10, sx, sy, Math.max(W * 0.55, 380)); sky.addColorStop(0, '#5d8a4d'); sky.addColorStop(0.35, '#235239'); sky.addColorStop(1, '#0e2018'); c.fillStyle = sky; c.fillRect(0, 0, W, H);
    c.drawImage(leafPic, 0, 0, W, H);
    // The beam, falling on the leaf and a little way into it
    const beam = c.createLinearGradient(0, sy, 0, H * 0.86); beam.addColorStop(0, 'rgba(255,222,112,.62)'); beam.addColorStop(0.6, 'rgba(255,222,112,.26)'); beam.addColorStop(1, 'rgba(255,222,112,0)'); c.fillStyle = beam; c.beginPath(); c.moveTo(sx - 22, sy); c.lineTo(sx - half, H * 0.86); c.lineTo(sx + half, H * 0.86); c.lineTo(sx + 22, sy); c.fill();
    const halo = c.createRadialGradient(sx, sy, 14, sx, sy, 88); halo.addColorStop(0, 'rgba(255,226,120,.85)'); halo.addColorStop(1, 'rgba(255,226,120,0)'); c.fillStyle = halo; c.fillRect(sx - 90, sy - 90, 180, 180); c.fillStyle = '#ffd95e'; c.beginPath(); c.arc(sx, sy, 27, 0, 7); c.fill(); c.fillStyle = '#fff0b0'; c.beginPath(); c.arc(sx - 5, sy - 6, 15, 0, 7); c.fill();
    for (const h of helpers) {
      h.glow = Math.max(0, h.glow - dt * 1.1); if (h.glow > 0) { const q = c.createRadialGradient(h.x, h.y, 4, h.x, h.y, 62); q.addColorStop(0, `rgba(205,240,140,${0.85 * h.glow})`); q.addColorStop(1, 'rgba(205,240,140,0)'); c.fillStyle = q; c.fillRect(h.x - 62, h.y - 62, 124, 124); }
      dot(c, S.mo, h.x, h.y + Math.sin(t * 1.4 + h.x) * 3, 15 + h.glow * 3); c.fillStyle = '#21153f'; c.font = '700 12px "Mona Sans", system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('Mo', h.x, h.y + Math.sin(t * 1.4 + h.x) * 3 + 0.5);
    }
    for (const g of grains) {
      const was = g.lit; g.lit = smooth(half * 0.86, half * 0.5, Math.abs(g.x - sx)); g.pop = Math.max(0, g.pop - dt * 2.4); if (g.lit > 0.5 && was <= 0.5) tell(1);
      if (g.lit > 0) { const q = c.createRadialGradient(g.x, g.y, g.r * 0.6, g.x, g.y, g.r * (2 + g.pop)); q.addColorStop(0, `rgba(255,236,150,${0.75 * g.lit})`); q.addColorStop(1, 'rgba(255,236,150,0)'); c.fillStyle = q; c.fillRect(g.x - g.r * 3, g.y - g.r * 3, g.r * 6, g.r * 6); }
      const s = g.r * 2.4 * (1 + g.pop * 0.08); c.drawImage(g.pic, g.x - s / 2, g.y - s / 2, s, s); if (g.lit < 1) { c.fillStyle = `rgba(12,32,22,${0.42 * (1 - g.lit)})`; c.beginPath(); c.arc(g.x, g.y, g.r * 1.02, 0, 7); c.fill(); }
    }
    for (const m of gas) {
      m.a += m.w * dt; m.age += dt;
      if (m.k === 0) { // nitrogen oxide in the air
        let near = null, best = 1e9; for (const g of grains) { const q = Math.hypot(g.x - m.x, g.y - m.y) - g.lit * 60; if (q < best) { best = q; near = g; } }
        const dx = near.x - m.x, dy = near.y - m.y, far = Math.hypot(dx, dy) || 1, pull = near.lit * 95 + 12; m.vx += (dx / far * pull + Math.sin(t * 1.3 + m.w * 9) * 20) * dt; m.vy += (dy / far * pull + 7) * dt;
        const v = Math.hypot(m.vx, m.vy), max = 48 + near.lit * 50; if (v > max) { m.vx *= max / v; m.vy *= max / v; } m.x += m.vx * dt; m.y += m.vy * dt;
        if (far < near.r + 10) { if (near.lit > 0.5) { m.k = 1; m.age = 0; m.g = near; near.pop = 1; made++; tally.textContent = made; tell(0); m.h = helpers.reduce((a, b) => Math.abs(a.x - m.x) < Math.abs(b.x - m.x) ? a : b); m.x0 = m.x; m.y0 = m.y; m.side = rnd() > 0.5 ? 1 : -1; } else { m.vx = -dx / far * 46; m.vy = -Math.abs(dy / far) * 52 - 12; } } // no light, no reaction: it bounces off
        if (m.k === 0) { if (m.y > top(m.x) - 10) { m.y = top(m.x) - 10; m.vy = -26; } if (m.x < -30 || m.x > W + 30 || m.y < -90) enter(m); }
        molecule(c, m.x, m.y, m.a, m.k ? 1.15 : 1, m.k ? 3 : 2);
      } else { // nitrate slips off the grain, through the surface, and down to a helper
        const e = clamp(m.age / 3.4), sxp = m.g.x + m.side * (m.g.r + 14), a = clamp(e / 0.28), b = clamp((e - 0.28) / 0.72), x = b ? mix(sxp, m.h.x, smooth(0, 1, b)) : mix(m.x0, sxp, a), y = b ? mix(top(sxp) - 6, m.h.y, b) + Math.sin(b * 9) * 4 : mix(m.y0, top(sxp) - 6, a * a);
        if (b > 0.04) tell(2); if (e >= 1) { m.h.glow = 1; tell(3); enter(m); } else molecule(c, x, y, m.a, 1.15 - b * 0.25, 3);
      }
    }
  }, 7);
}

/* ---------- The test bench: four questions, still open ---------- */
{
  const ink = 'rgba(16,35,26,.62)', cup = (c, x, y, w, h, level, t, wob = 1) => {
    c.fillStyle = 'rgba(130,193,208,.42)'; c.beginPath(); c.moveTo(x + 3, y + h * level); for (let i = 0; i <= 12; i++) c.lineTo(x + 3 + (w - 6) * i / 12, y + h * level + Math.sin(t * 2.6 + i * 0.9) * 1.8 * wob); c.lineTo(x + w - 3, y + h - 12); c.quadraticCurveTo(x + w - 3, y + h - 2, x + w - 13, y + h - 2); c.lineTo(x + 13, y + h - 2); c.quadraticCurveTo(x + 3, y + h - 2, x + 3, y + h - 12); c.fill();
    c.strokeStyle = ink; c.lineWidth = 2.5; c.lineCap = 'round'; c.beginPath(); c.moveTo(x - 6, y - 3); c.quadraticCurveTo(x, y, x, y + 8); c.lineTo(x, y + h - 12); c.quadraticCurveTo(x, y + h, x + 12, y + h); c.lineTo(x + w - 12, y + h); c.quadraticCurveTo(x + w, y + h, x + w, y + h - 12); c.lineTo(x + w, y - 3); c.stroke();
    c.lineWidth = 1.5; c.beginPath(); for (let i = 1; i < 5; i++) { c.moveTo(x + w - 5, y + h * (0.3 + i * 0.13)); c.lineTo(x + w - (i % 2 ? 13 : 19), y + h * (0.3 + i * 0.13)); } c.stroke();
    c.fillStyle = 'rgba(255,255,255,.55)'; c.beginPath(); c.roundRect(x + 9, y + 16, 5, h * 0.55, 3); c.fill();
  };
  const bits = Array.from({ length: 64 }, () => [rnd(), rnd(), rnd(), rnd()]), big = lump(26); let stir = 0, light = 1;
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
      const q = t % 9, w = W * 0.54, h = H * 0.66, x = (W - w) / 2, y = H - h - 2, on = p.on ? 1 : smooth(1.2, 1.8, q) * (1 - smooth(5.4, 5.9, q)); stir += (on - stir) * Math.min(1, dt * (on > stir ? 2.2 : 0.7));
      cup(c, x, y, w, h, 0.24, t, 1 + stir * 2.4);
      bits.forEach((b, i) => { const [hx, hy] = heap(b[0], b[1], w), a = b[2] * TAU + t * (1.4 + b[3]), sxx = Math.cos(a) * (0.15 + b[0] * 0.85) * w * 0.43, sy = h * 0.3 + b[1] * h * 0.62, k = clamp(stir * 1.25 - b[3] * 0.25); dot(c, i % 3 ? S.grain : S.sprout, W / 2 + mix(hx, sxx, k), mix(y + h - 6 - hy, y + sy + Math.sin(a * 2) * 4, k), 2.8 + b[3] * 1.8); });
      const rx = W / 2 + (p.on ? clamp(p.x - W / 2, -w * 0.34, w * 0.34) : Math.cos(t * 5) * w * 0.24 * on); c.strokeStyle = '#7e938a'; c.lineWidth = 6; c.lineCap = 'round'; c.beginPath(); c.moveTo(W / 2 + (rx - W / 2) * 0.35 + 20, y - h * 0.3); c.lineTo(rx, y + h * 0.84); c.stroke();
    },
    (c, W, H, t) => { // lamp on, lamp off
      const q = t % 6, x = W / 2, on = smooth(1, 1.15, q) * (1 - smooth(4.9, 5, q)) * (q > 1.2 && q < 1.32 ? 0.35 : 1), ly = H * 0.24, gy = H - 44; light = on;
      if (on > 0) { const g = c.createLinearGradient(0, ly, 0, H); g.addColorStop(0, `rgba(250,204,70,${0.75 * on})`); g.addColorStop(1, `rgba(250,204,70,${0.12 * on})`); c.fillStyle = g; c.beginPath(); c.moveTo(x - 30, ly); c.lineTo(x - W * 0.33, H - 4); c.lineTo(x + W * 0.33, H - 4); c.lineTo(x + 30, ly); c.fill(); }
      c.strokeStyle = ink; c.lineWidth = 3; c.beginPath(); c.moveTo(x, 0); c.lineTo(x, ly - 34); c.stroke(); c.fillStyle = '#1f6b3a'; c.beginPath(); c.moveTo(x - 13, ly - 36); c.lineTo(x + 13, ly - 36); c.lineTo(x + 40, ly); c.lineTo(x - 40, ly); c.fill(); c.fillStyle = on ? '#ffe27a' : '#cfdad4'; c.beginPath(); c.ellipse(x, ly, 29, 7, 0, 0, 7); c.fill();
      c.fillStyle = '#c9d6d0'; c.beginPath(); c.roundRect(x - 62, H - 13, 124, 11, 5); c.fill(); c.drawImage(big, x - 37, gy - 32, 74, 74);
      for (let i = 0; i < 5; i++) { const a = i * TAU / 5 + t * 0.35, r = W * 0.27 - on * W * 0.06 + Math.sin(t * 1.7 + i * 2) * 7; molecule(c, x + Math.cos(a) * r * 1.15, gy - 26 + Math.sin(a) * r * 0.62 - 10, t * 0.9 + i, 1, 2); }
      const s = 1 + Math.sin(t * 4) * 0.05; if (on > 0.5) { c.save(); c.translate(x, gy + 1); c.scale(s, s); c.fillStyle = '#10231a'; c.beginPath(); c.arc(0, 0, 17, 0, 7); c.fill(); c.fillStyle = '#ffd95e'; c.font = '700 23px "Mona Sans", system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('?', 0, 1.5); c.restore(); }
    },
    (c, W, H, t, dt, p) => { // more or less on the same plot
      const s = Math.min(W * 0.62, H * 0.7), x = (W - s) / 2, y = H - s - 46, k = p.on ? clamp((p.x - x) / s) : 0.5 + 0.5 * Math.sin(t * 0.9), n = Math.round(mix(5, 64, k));
      c.save(); c.beginPath(); c.roundRect(x, y, s, s, 10); c.clip(); c.fillStyle = '#54a457'; c.fillRect(x, y, s, s); c.fillStyle = '#3f8f4c'; for (let i = 0; i < 9; i++) c.fillRect(x, y + s * i / 9, s, s / 20); c.restore();
      for (let i = 0; i < n; i++) dot(c, S.grain, x + s * (0.06 + bits[i][0] * 0.88), y + s * (0.06 + bits[i][1] * 0.88), 5.2);
      const by = H - 20; c.lineCap = 'round'; c.strokeStyle = '#cfdcd5'; c.lineWidth = 7; c.beginPath(); c.moveTo(x, by); c.lineTo(x + s, by); c.stroke(); c.strokeStyle = '#1f6b3a'; c.beginPath(); c.moveTo(x, by); c.lineTo(x + s * k, by); c.stroke(); c.fillStyle = '#f4c63d'; c.strokeStyle = '#10231a'; c.lineWidth = 2; c.beginPath(); c.arc(x + s * k, by, 11, 0, 7); c.fill(); c.stroke();
    }
  ];
  $$('.bench canvas').forEach((cv, i) => live(cv, () => {}, act[i], [3.4, 3.4, 3, 2][i]));
}
})();
