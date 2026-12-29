/* Scrolling, charts and counters. The 3D model itself is in scene.js. */
(function () {
'use strict';
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const root = document.documentElement;
const hasGsap = !!(window.gsap && window.ScrollTrigger);
if (hasGsap) { gsap.registerPlugin(ScrollTrigger); ScrollTrigger.config({ ignoreMobileResize: true }); gsap.ticker.lagSmoothing(0); }

/* ---------- Your story and photos, from config.js ---------- */
if (typeof STORY === 'string' && STORY) { $('#team-story').textContent = STORY; $('#team-story').hidden = false; }
if (typeof MEDIA !== 'undefined') MEDIA.filter(m => m.src).forEach(m => {
  const i = new Image(); i.alt = m.alt; i.loading = 'lazy'; i.onerror = () => i.remove(); i.src = m.src; $('#media').append(i);
});

/* ---------- The 3D model ---------- */
const canvas = $('#scene'), stage = $('.stage'), track = $('.track');
const upright = () => innerWidth <= 800 || innerWidth / innerHeight < 0.85;
let model = null, trip = null, stops = [];
try {
  if (hasGsap && window.LeafScene) model = LeafScene.create(canvas, { small: upright() || matchMedia('(pointer: coarse)').matches, calm });
} catch (e) { model = null; } // no WebGL: the page shows the picture version instead

if (model) {
  root.classList.add('live');
  const { view } = model, drive = { p: 0 };

  // Each stop gets a pause to read, then the camera travels to the next one
  const tl = gsap.timeline({ paused: true }); stops = [0]; let at = 0.12;
  for (let i = 1; i <= 8; i++) {
    tl.to(drive, { p: i, duration: 1, ease: i === 1 ? 'power1.inOut' : 'power2.inOut' }, at);
    stops.push(at + 1 + 0.25); at += 1 + 0.6;
  }
  tl.to({}, { duration: 0.05 }, at);
  const total = tl.duration();
  trip = ScrollTrigger.create({ trigger: track, start: 'top top', end: 'bottom bottom', animation: tl, scrub: calm ? true : 0.7 });

  const night = [14, 32, 24], sky = [219, 232, 234];
  const tones = [night, sky, sky, sky, sky, sky, sky, sky, [211, 228, 214]];
  const steps = $$('.step').map(el => ({ el, at: +el.dataset.at, mark: el.dataset.mark })).concat($$('.call').map(el => ({ el, at: +el.dataset.on, mark: el.dataset.mark, side: 1 })));
  const tags = $$('.tag').map(el => ({ el, on: +el.dataset.on, mark: el.dataset.mark, w: 0, h: 0 }));
  // One line per text box, drawn from the box to the part it describes
  const NSV = 'http://www.w3.org/2000/svg', svg = $('.lines');
  steps.forEach(s => {
    if (!s.mark) return;
    s.line = document.createElementNS(NSV, 'path'); s.dot = document.createElementNS(NSV, 'circle'); s.dot.setAttribute('r', 5); svg.append(s.line, s.dot);
  });
  const hero = $('.hero'), foot = $('.hero-foot'), note = $('.note'), dots = $('.steps'), stepBtns = $$('.steps button');
  let W = 0, H = 0, tall = false, ratio = Math.min(devicePixelRatio || 1, 2), lastP = -1;

  const measure = () => {
    W = stage.clientWidth; H = stage.clientHeight; tall = W / H < 0.85;
    model.resize(W, H, ratio); lastP = -1;
    steps.forEach(s => { s.x = s.el.offsetLeft; s.w = s.el.offsetWidth; s.h = s.el.offsetHeight; s.y = s.el.offsetTop - (tall ? 0 : s.h / 2); });
    tags.forEach(t => { t.w = t.el.offsetWidth; t.h = t.el.offsetHeight; t.dir = (tall && t.el.dataset.pside) || t.el.dataset.side || 'above'; t.el.dataset.dir = t.dir; });
  };
  measure();
  new ResizeObserver(measure).observe(stage);
  if (document.fonts) document.fonts.ready.then(measure);

  // The cursor aims the spotlight. On touch screens it swings slowly by itself until you drag.
  let touched = false;
  const aim = e => { touched = true; view.mx = clamp((e.clientX / innerWidth) * 2 - 1, -1, 1); view.my = clamp(1 - (e.clientY / innerHeight) * 2, -0.6, 1); };
  addEventListener('pointermove', aim, { passive: true });
  addEventListener('pointerdown', aim, { passive: true });

  const lerp3 = (a, b, f) => a.map((v, i) => Math.round(v + (b[i] - v) * f));
  let seen = true, slow = 0, frames = 0, prev = 0;
  new IntersectionObserver(es => { seen = es[0].isIntersecting; }).observe(track);

  gsap.ticker.add(time => {
    if (!seen || document.hidden) { prev = 0; return; }
    let p = drive.p;
    if (calm) p = Math.round(p); // reduced motion: cut between views, no flying camera
    if (!touched && !calm) { view.mx = Math.sin(time * 0.55) * 0.85; view.my = 0.5 + Math.sin(time * 0.37) * 0.3; }
    view.p = p;
    model.frame(time);

    // If the device is struggling, draw fewer pixels
    if (prev) { frames++; if (time - prev > 0.034) slow++; if (frames === 50) { if (slow > 25 && ratio > 0.75) { ratio = Math.max(0.75, ratio * 0.75); model.resize(W, H, ratio); } frames = slow = 0; } }
    prev = time;

    // Labels follow the model
    for (const t of tags) {
      const o = clamp(1 - (Math.abs(p - t.on) - 0.08) * 6);
      t.el.style.opacity = o; t.el.style.visibility = o > 0.01 ? 'visible' : 'hidden'; t.el.style.pointerEvents = o > 0.6 && t.el.dataset.step ? 'auto' : 'none';
      if (o <= 0.01 || !t.w) continue;
      const [x, y] = model.where(t.mark);
      let tx = x, ty = y;
      if (t.dir === 'above') ty = y - t.h - 40; else if (t.dir === 'below') ty = y + 40; else { tx = t.dir === 'left' ? x - t.w - 44 : x + 44; ty = y - t.h / 2; }
      ty = Math.max(ty, 58);
      const over = Math.max(0, tx + t.w + 12 - W);
      t.el.style.transform = `translate(${(tx - over).toFixed(1)}px,${ty.toFixed(1)}px)`;
      t.el.style.setProperty('--shift', over + 'px');
    }
    // Lines from the text boxes
    for (const s of steps) {
      if (!s.mark) continue;
      const o = s.w ? clamp(1 - (Math.abs(p - s.at) - 0.06) * 6) : 0;
      s.line.style.opacity = s.dot.style.opacity = o;
      if (o <= 0.01) continue;
      const [x, y] = model.where(s.mark), slide = calm ? 0 : (s.at - p) * 90;
      let ax, ay, bend;
      if (tall) { ax = clamp(x, s.x + 24, s.x + s.w - 24); ay = s.y + slide; bend = `L${ax} ${ay - 22}`; }
      else { ax = s.side ? s.x : s.x + s.w; ay = s.y + slide + s.h / 2; bend = `L${ax + (s.side ? -30 : 30)} ${ay}`; }
      s.line.setAttribute('d', `M${ax} ${ay}${bend}L${x} ${y}`); s.dot.setAttribute('cx', x); s.dot.setAttribute('cy', y);
    }
    if (p === lastP) return;
    lastP = p;
    const i = Math.min(7, Math.floor(p)), f = p - i;
    stage.style.setProperty('--stage', `rgb(${lerp3(tones[i], tones[i + 1], f)})`);
    const h = clamp(1 - p * 3.2);
    hero.style.opacity = h; hero.style.transform = `translateY(${-p * 90}vh)`;
    foot.style.opacity = h; foot.style.transform = tall ? `translateY(${p * 60}vh)` : `translateX(${-p * 60}vw)`; foot.style.visibility = h > 0.01 ? 'visible' : 'hidden';
    note.style.opacity = clamp((p - 0.7) * 4) * 0.75;
    for (const s of steps) {
      const d = p - s.at, o = clamp(1 - (Math.abs(d) - 0.06) * 3.6);
      s.el.style.visibility = o > 0.01 ? 'visible' : 'hidden';
      s.el.style.opacity = o; s.el.style.transform = calm ? 'none' : `translateY(${(-d * 90).toFixed(1)}px)`;
      s.el.style.pointerEvents = o > 0.5 ? 'auto' : 'none';
    }
    dots.classList.toggle('on', p > 0.6);
    stepBtns.forEach((b, k) => { if (Math.round(p) === k + 1) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); });
    tone();
  });

  window.leafDrive = drive;
  var goTo = n => {
    const y = n === 0 ? 0 : trip.start + (stops[n] / total) * (trip.end - trip.start);
    scrollTo({ top: y, behavior: calm ? 'auto' : 'smooth' });
  };
} else {
  var goTo = n => scrollTo({ top: n ? $(`.step[data-at="${n}"]`).offsetTop - 90 : 0, behavior: calm ? 'auto' : 'smooth' });
}
$$('[data-step]').forEach(b => b.addEventListener('click', e => { e.preventDefault(); goTo(+b.dataset.step); }));
$$('a[href^="#"]:not([data-step]):not(.skip)').forEach(a => a.addEventListener('click', e => {
  const t = $(a.getAttribute('href')); if (!t) return; e.preventDefault();
  scrollTo({ top: a.classList.contains('brand') ? 0 : t.getBoundingClientRect().top + scrollY, behavior: calm ? 'auto' : 'smooth' });
}));

/* ---------- Top bar: right color for what is underneath, out of the way when scrolling down ---------- */
const bar = $('.bar'), zones = $$('main > section, footer');
function tone() {
  let t = 'light';
  for (const z of zones) { const r = z.getBoundingClientRect(); if (r.top <= 36 && r.bottom > 36) { t = z === track ? ((model ? leafDrive.p < 0.45 : scrollY < innerHeight * 0.6) ? 'dark' : 'light') : z.dataset.tone || 'light'; break; } }
  bar.classList.toggle('plate', !!model && leafDrive.p > 1.5 && track.getBoundingClientRect().bottom > innerHeight * 0.9);
  if (bar.dataset.tone !== t) bar.dataset.tone = t;
}
let was = scrollY;
addEventListener('scroll', () => {
  const y = scrollY, past = y > track.offsetHeight - innerHeight;
  if (Math.abs(y - was) > 6) { bar.classList.toggle('away', past && y > was); was = y; }
  tone();
}, { passive: true });
bar.addEventListener('focusin', () => bar.classList.remove('away'));
tone();

/* ---------- 100 dots: forty stay, sixty drift off ---------- */
const NS = 'http://www.w3.org/2000/svg';
const make = (n, a, parent) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); if (parent) parent.append(e); return e; };
let sd = 11; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
{
  const svg = $('#dots'), all = [];
  for (let i = 0; i < 100; i++) all.push(make('circle', { cx: 28 + (i % 10) * 56, cy: 28 + (i / 10 | 0) * 56, r: 20, fill: '#1f6b3a' }, svg));
  const order = all.map((_, i) => i).sort(() => rnd() - 0.5), lost = order.slice(0, 60).map(i => all[i]);
  const end = lost.map((c, i) => i % 2
    ? { x: (rnd() - 0.3) * 150, y: -60 - rnd() * 190 - c.getAttribute('cy') * 0.35 }   // up into the air
    : { x: (rnd() - 0.5) * 120, y: 60 + rnd() * 120 + (560 - c.getAttribute('cy')) * 0.35 }); // down into the water
  if (hasGsap && !calm) {
    const tl = gsap.timeline({ scrollTrigger: { trigger: '.dots', start: 'top 45%', end: 'bottom 35%', scrub: 0.6 } });
    lost.forEach((c, i) => {
      const s = (i / 60) * 0.55;
      tl.to(c, { fill: '#b9683f', duration: 0.1, ease: 'none' }, s)
        .to(c, { x: end[i].x * 0.6, y: end[i].y * 0.6, attr: { r: 11 }, opacity: 0.4, duration: 0.45, ease: 'power1.inOut' }, s);
    });
  } else lost.forEach(c => { c.setAttribute('fill', '#b9683f'); c.setAttribute('r', 10); });
}

/* ---------- Target: one hectare grows to a million ---------- */
{
  const cv = $('#field'), ctx = cv.getContext('2d'), out = { n: $('#n'), c: $('#c'), d: $('#d'), a: $('#area'), u: $('#unit') };
  const cell = (x, y, l) => { const s = Math.sin(x * 127.1 + y * 311.7 + l * 74.7) * 43758.5453; return s - Math.floor(s); };
  const two = v => { const k = Math.pow(10, Math.max(0, Math.floor(Math.log10(v)) - 1)); return Math.round(v / k) * k; };
  const num = v => two(v).toLocaleString('en-US');
  const mass = kg => kg < 1000 ? `${num(kg)} kg` : `${kg < 10000 ? (kg / 1000).toFixed(1).replace('.0', '') : num(kg / 1000)} t`;
  let size = 0, q = 1;
  function draw() {
    const e = q * 6, side = Math.pow(10, e / 2), S = size; // side = hectares along one edge
    ctx.clearRect(0, 0, S, S);
    // Plots shrink as the view pulls back; before they get too fine, ten-times-larger ones fade in
    const layer = (lv, alpha) => {
      const u = Math.pow(10, lv), px = (u / side) * S; if (alpha <= 0) return;
      ctx.globalAlpha = alpha;
      for (let x = 0; x * px < S - 0.01; x++) for (let y = 0; y * px < S - 0.01; y++) {
        const h = 0.55 * cell(x, y, lv) + 0.45 * cell(x / 5 | 0, y / 5 | 0, lv + 9); // plots in four natural greens
        ctx.fillStyle = h < 0.34 ? '#3f8f4c' : h < 0.52 ? '#54a457' : h < 0.7 ? '#7dba5f' : '#a7cf74';
        const g = px > 14 ? Math.min(2, px * 0.03) : 0;
        ctx.fillRect(x * px, S - (y + 1) * px, px - g + (g ? 0 : 0.5), px - g + (g ? 0 : 0.5));
        if (px > 26) { // crop rows
          ctx.fillStyle = 'rgba(12,48,26,.2)'; const rows = 9, w = px / rows;
          for (let r = 0; r < rows; r++) h < 0.5 ? ctx.fillRect(x * px, S - (y + 1) * px + r * w, px - g, w * 0.42) : ctx.fillRect(x * px + r * w, S - (y + 1) * px, w * 0.42, px - g);
        }
      }
    };
    const swap = clamp((e / 2 - 1.55) / 0.4);
    if (swap < 1) layer(0, 1);
    layer(1, swap);
    // The first hectare stays marked the whole way
    ctx.globalAlpha = 1; const one = S / side, m = Math.max(one, 5);
    ctx.fillStyle = '#f4c63d'; ctx.fillRect(0, S - m, m - (one > 14 ? 2 : 0), m);
    if (one > 26) { ctx.fillStyle = 'rgba(120,80,0,.22)'; for (let r = 0; r < 9; r++) ctx.fillRect(0, S - one + r * one / 9, one - 2, one / 9 * 0.42); }
    const ha = Math.pow(10, e);
    out.n.textContent = mass(ha * 40); out.c.textContent = mass(ha * 400);
    out.d.textContent = ha * 67 >= 1e6 ? `$${(ha * 67 / 1e6).toFixed(ha * 67 < 1e7 ? 1 : 0)} million` : '$' + num(ha * 67);
    out.a.textContent = ha > 999000 ? '1 million' : num(ha); out.u.textContent = ha < 1.5 ? 'hectare' : 'hectares';
  }
  const fit = () => { const w = cv.clientWidth, r = Math.min(devicePixelRatio || 1, 2); if (!w) return; size = w; cv.width = cv.height = Math.round(w * r); ctx.setTransform(cv.width / w, 0, 0, cv.width / w, 0, 0); draw(); };
  if (hasGsap && !calm) {
    root.classList.add('live-field'); q = 0;
    const o = { q: 0 };
    gsap.timeline({ scrollTrigger: { trigger: '.field-track', start: 'top top', end: 'bottom bottom', scrub: 0.5 } })
      .to(o, { q: 1, duration: 1, ease: 'none', onUpdate: () => { q = o.q; draw(); } }, 0.1).to({}, { duration: 0.18 });
  }
  new ResizeObserver(fit).observe(cv); fit();
}

/* ---------- Bars ---------- */
if (hasGsap && !calm) {
  gsap.fromTo('.range i', { '--k': 0 }, { '--k': 1, ease: 'none', stagger: 0.15, scrollTrigger: { trigger: '.ranges', start: 'top 88%', end: 'bottom 55%', scrub: 0.5 } });
  gsap.fromTo('.rise', { '--k': 0 }, { '--k': 1, ease: 'none', stagger: 0.15, scrollTrigger: { trigger: '.rises', start: 'top 85%', end: 'bottom 65%', scrub: 0.5 } });
  gsap.fromTo('.dry img', { yPercent: -5 }, { yPercent: 5, ease: 'none', scrollTrigger: { trigger: '.dry', start: 'top bottom', end: 'bottom top', scrub: true } });
}

/* ---------- Market line ---------- */
{
  const box = $('#market'), data = Array.from({ length: 9 }, (_, i) => ({ y: 2025 + i, v: i === 8 ? 114 : 67 * Math.pow(1.068, i) }));
  const tip = document.createElement('div'); tip.className = 'tip';
  let k = hasGsap && !calm ? 0 : 1, parts = null;
  function build() {
    const W = box.clientWidth, H = box.clientHeight, L = 6, R = 10, T = 64, B = 34, max = 120;
    box.textContent = '';
    const svg = make('svg', { viewBox: `0 0 ${W} ${H}`, 'aria-hidden': 'true' }), X = i => L + (W - L - R) * i / 8, Y = v => T + (H - T - B) * (1 - v / max);
    for (const g of [0, 40, 80, 120]) { make('line', { x1: 0, x2: W, y1: Y(g), y2: Y(g), stroke: g ? '#dbe5e1' : '#a9bbb2', 'stroke-width': 1 }, svg); if (g) make('text', { x: 0, y: Y(g) - 7 }, svg).textContent = '$' + g + 'B'; }
    const line = data.map((d, i) => `${i ? 'L' : 'M'}${X(i)} ${Y(d.v)}`).join('');
    const clip = make('rect', { x: 0, y: 0, width: W, height: H }, make('clipPath', { id: 'grow' }, make('defs', {}, svg)));
    const g = make('g', { 'clip-path': 'url(#grow)' }, svg);
    make('path', { d: `${line}L${X(8)} ${Y(0)}L${X(0)} ${Y(0)}Z`, fill: '#1f6b3a', opacity: 0.1 }, g);
    make('path', { d: line, fill: 'none', stroke: '#1f6b3a', 'stroke-width': 3, 'stroke-linejoin': 'round' }, g);
    data.forEach((d, i) => { if (W > 620 || i % 4 === 0) make('text', { x: X(i), y: H - 6, 'text-anchor': i ? (i === 8 ? 'end' : 'middle') : 'start' }, svg).textContent = d.y; });
    const start = make('text', { class: 'big', x: X(0) + (W > 620 ? 64 : 12), y: W > 620 ? Y(67) - 26 : Y(67) + 46 }, svg); start.textContent = '$67B';
    const end = make('text', { class: 'big', x: X(8), y: Y(114) - 20, 'text-anchor': 'end' }, svg);
    const dot = make('circle', { r: 7, fill: '#1f6b3a', stroke: '#f3f7f6', 'stroke-width': 3 }, svg);
    const hair = make('line', { y1: T - 20, y2: H - B, stroke: '#10231a', 'stroke-width': 1, opacity: 0 }, svg), pick = make('circle', { r: 6, fill: '#f4c63d', stroke: '#10231a', 'stroke-width': 2, opacity: 0 }, svg);
    box.append(svg, tip); parts = { X, Y, W, clip, end, dot, hair, pick }; grow();
  }
  function grow() {
    const { X, Y, clip, end, dot } = parts, t = k * 8, i = Math.min(7, Math.floor(t)), v = data[i].v + (data[i + 1].v - data[i].v) * (t - i), x = X(t);
    clip.setAttribute('width', x + 2); dot.setAttribute('cx', x); dot.setAttribute('cy', Y(v));
    end.textContent = `$${Math.round(v)}B`; end.setAttribute('opacity', clamp((k - 0.45) * 4)); end.setAttribute('x', Math.max(x, 0)); end.setAttribute('y', Y(v) - 20);
  }
  let cur = 8;
  const show = i => {
    cur = clamp(i, 0, 8); const d = data[cur], { X, Y, hair, pick, W } = parts, x = X(cur);
    hair.setAttribute('x1', x); hair.setAttribute('x2', x); hair.setAttribute('opacity', 0.5); pick.setAttribute('cx', x); pick.setAttribute('cy', Y(d.v)); pick.setAttribute('opacity', 1);
    tip.textContent = `${d.y}: $${Math.round(d.v)} billion`; tip.style.opacity = 1;
    tip.style.transform = `translate(${clamp(x - tip.offsetWidth / 2, 0, W - tip.offsetWidth)}px,${Y(d.v) + 20}px)`;
  };
  const hide = () => { parts.hair.setAttribute('opacity', 0); parts.pick.setAttribute('opacity', 0); tip.style.opacity = 0; };
  box.addEventListener('pointermove', e => { if (k > 0.98) { const r = box.getBoundingClientRect(); show(Math.round((e.clientX - r.left - 6) / (r.width - 16) * 8)); } });
  box.addEventListener('pointerleave', hide); box.addEventListener('blur', hide);
  box.addEventListener('focus', () => { if (box.matches(':focus-visible')) show(cur); });
  box.addEventListener('keydown', e => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); show(cur + (e.key === 'ArrowRight' ? 1 : -1)); } });
  new ResizeObserver(build).observe(box); build();
  if (k === 0) { const o = { k: 0 }; gsap.to(o, { k: 1, ease: 'none', onUpdate: () => { k = o.k; grow(); }, scrollTrigger: { trigger: box, start: 'top 80%', end: 'bottom 78%', scrub: 0.5 } }); }
}

if (hasGsap) { addEventListener('load', () => ScrollTrigger.refresh()); if (document.fonts) document.fonts.ready.then(() => ScrollTrigger.refresh()); }
})();
