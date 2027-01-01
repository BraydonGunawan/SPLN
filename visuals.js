/* Living pictures: coins, falling granules, Plain canvas, no libraries. */
(function () {
'use strict';
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const lite = !!(window.Eco && Eco.lite), calm = window.Eco ? Eco.calm : matchMedia('(prefers-reduced-motion: reduce)').matches;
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
    if (calm) { t = still; once(1); } else once(0); // without motion: one drawing of the finished picture
  };
  const tick = now => { ask = 0; if (!seen) return; if (lite && last && now - last < 30) { ask = requestAnimationFrame(tick); return; } const dt = last ? Math.min(0.04, (now - last) / 1000) : 0; last = now; if (W && !document.hidden) { t += dt; once(dt); } ask = requestAnimationFrame(tick); };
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
      if (calm) { c.globalAlpha = i >= a && i < b ? 0.45 : 1; f = +(i < b); }
      const turn = Math.cos(f * Math.PI + extra[i]), up = Math.sin(clamp(f) * Math.PI) * d * 0.22, w = Math.max(0.06, Math.abs(turn));
      c.drawImage(turn < 0 ? gold : pale, x - (r + 1) * w, y - r - 1 - up, (r * 2 + 2) * w, r * 2 + 5);
    }
    c.globalAlpha = 1;
  });
});

/* ---------- Price rises: one granule for every percent ---------- */
{
  const cv = $('#pour'), goal = [60, 31], skin = [S.leaf, S.sprout], names = ['Urea', 'All fertilizer']; let tubes = [], d = 0, floor = 0, clock = 0;
  const start = () => { clock = calm ? 5 : 0; tubes.forEach((q, k) => { q.balls = Array.from({ length: goal[k] }, (_, i) => { const row = i / 5 | 0; return { i, tx: q.x + d * (0.62 + i % 5 + (row % 2 ? 0.26 : 0)), ty: floor - d * (0.5 + row * 0.9), x: q.x + q.w / 2 + (rnd() - 0.5) * d * 2, y: -d, vx: 0, vy: 0, down: false }; }); if (calm) q.balls.forEach(b => { b.x = b.tx; b.y = b.ty; }); }); };
  live(cv, (W, H) => {
    floor = H - 40; d = Math.min((floor - 64) / 11.4, W / 13.5); const w = d * 5.5, gap = Math.min(W - w * 2, d * 3);
    tubes = [0, 1].map(k => ({ x: k * (w + gap), w, balls: [] })); start();
  }, (c, W, H, t, dt, p) => {
    clock += dt; const T = 9.2, out = clock > T; if (clock > T + 1) start();
    tubes.forEach((q, k) => {
      const top = floor - d * 11.4; c.save(); c.beginPath(); if (c.roundRect) c.roundRect(q.x, -20, q.w, floor + 20, [0, 0, 10, 10]); else c.rect(q.x, -20, q.w, floor + 20); c.clip();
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
})();
