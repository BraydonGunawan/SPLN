/* Page steps, charts and counters. The 3D model itself is in scene.js. */
(function () {
'use strict';
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const root = document.documentElement;
const hasGsap = !!window.gsap;
if (hasGsap) gsap.ticker.lagSmoothing(0);
// Runs a looping animation only while it is on screen, from the start each time it comes back
const loop = (el, tl, at = 0.35) => new IntersectionObserver(es => { const e = es[es.length - 1]; if (e.isIntersecting) tl.restart(); else tl.pause(); }, { threshold: at }).observe(el);

/* ---------- Your story and photos, from config.js ---------- */
if (typeof STORY === 'string' && STORY) { $('#team-story').textContent = STORY; $('#team-story').hidden = false; }
if (typeof MEDIA !== 'undefined') MEDIA.filter(m => m.src).forEach(m => {
  const i = new Image(); i.alt = m.alt; i.loading = 'lazy'; i.onerror = () => i.remove(); i.src = m.src; $('#media').append(i);
});

let gliding = false; // true while a scroll plays by itself

/* ---------- The 3D model ---------- */
const canvas = $('#scene'), stage = $('.stage'), track = $('.track');
const upright = () => innerWidth <= 800 || innerWidth / innerHeight < 0.85;
let model = null;
try {
  if (hasGsap && window.LeafScene) model = LeafScene.create(canvas, { small: upright() || matchMedia('(pointer: coarse)').matches, calm });
} catch (e) { model = null; } // no WebGL: the page shows the picture version instead

if (model) {
  root.classList.add('live');
  const { view } = model, drive = { p: 0 };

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
  new IntersectionObserver(es => { seen = es[es.length - 1].isIntersecting;   if (!seen && !gsap.isTweening(drive)) at = drive.p = 8; }).observe(track); // scrolling back up always meets the last step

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

  /* One scroll, one full step. The camera always finishes its trip by itself. */
  var at = 0; // the step we are on, or on the way to
  let busy = false, began = 0, ended = 0, queued = 0, slide = null, tween = null;
  const start = () => { busy = true; began = performance.now(); queued = 0; };
  const done = () => { busy = false; ended = performance.now(); if (queued) { const d = queued; queued = 0; move(d); } };
  const setStep = n => {
    const far = Math.abs(n - drive.p); at = n;
    if (tween) tween.kill();
    if (calm || far < 0.001) { drive.p = n; start(); setTimeout(done, 250); return; }
    start(); tween = gsap.to(drive, { p: n, duration: Math.min(2.2, 1.05 + 0.25 * far), ease: 'power2.inOut', onComplete: done });
  };
  const jump = y => scrollTo({ top: y, behavior: 'instant' });
  const swipe = y => {
    if (slide) slide.kill();
    if (calm) { jump(y); return; }
    start(); gliding = true; const o = { y: scrollY };
    slide = gsap.to(o, { y, duration: 0.85, ease: 'power3.inOut', onUpdate: () => jump(o.y), onComplete: () => { slide = null; jump(y); done(); requestAnimationFrame(() => { gliding = !!slide; }); } });
  };
  // Resting places below the model: the top of every section, and further views inside tall ones
  const rests = () => {
    const vh = innerHeight, end = root.scrollHeight - vh, out = [0];
    $$('main > section, footer').forEach(s => {
      if (s === track) return;
      const r = s.getBoundingClientRect(), top = Math.round(r.top + scrollY), over = Math.max(0, r.height - vh);
      if (over < vh * 0.24) out.push(Math.round(top + over / 2)); // nearly fits: center it
      else { out.push(top); const n = Math.ceil(over / (vh * 0.96)); for (let i = 1; i <= n; i++) out.push(Math.round(top + over * i / n)); }
    });
    return out.map(y => Math.min(y, end)).filter((y, i, a) => !i || y - a[i - 1] > 8);
  };
  function move(dir) {
    const y = scrollY, a = rests(), h = a[1];
    if (y > 4 && y < h - 4) swipe(dir > 0 ? h : 0);
    else if (y <= 4) { if (dir > 0) at < 8 ? setStep(at + 1) : swipe(h); else if (at > 0) setStep(at - 1); }
    else { const to = dir > 0 ? a.find(v => v > y + 8) : a.filter(v => v < y - 8).pop(); if (to !== undefined) swipe(to); }
  }

  // Mouse wheels send separate clicks; trackpads send a burst that fades out. Each click or burst counts once.
  let last = 0, before = 0, recent = 0;
  addEventListener('wheel', e => {
    if (e.ctrlKey || e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    if (calm && scrollY >= track.offsetHeight - 4) return;
    e.preventDefault();
    const now = e.timeStamp, size = Math.abs(e.deltaMode ? e.deltaY * 40 : e.deltaY), dir = Math.sign(e.deltaY), gap = now - last;
    if (!size) return;
    recent = gap > 140 ? 0 : recent * 0.94;
    const fresh = gap > 140 || size > recent * 1.35 + 6 || dir !== Math.sign(before), held = size >= 60 && size === Math.abs(before) && now - ended > 250;
    recent = Math.max(recent, size); last = now; before = dir * size;
    if (busy) { if (fresh && now - began > 750) queued = dir; return; }
    if (fresh || held) move(dir);
  }, { passive: false });

  let ty = 0, tx = 0, swiped = true;
  stage.addEventListener('touchstart', e => { swiped = e.touches.length > 1; ty = e.touches[0].clientY; tx = e.touches[0].clientX; }, { passive: true });
  stage.addEventListener('touchmove', e => {
    if (e.touches.length > 1) { swiped = true; return; }
    if (e.cancelable) e.preventDefault();
    const dy = ty - e.touches[0].clientY;
    if (swiped || Math.abs(dy) < 32 || Math.abs(dy) < Math.abs(tx - e.touches[0].clientX)) return;
    swiped = true; if (!busy) move(Math.sign(dy)); else if (performance.now() - began > 750) queued = Math.sign(dy);
  }, { passive: false });

  addEventListener('keydown', e => {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
    const onModel = scrollY < track.offsetHeight - 4, page = { PageDown: 1, PageUp: -1, ' ': e.shiftKey ? -1 : 1 }[e.key], arrow = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (e.key === ' ' && e.target.closest('button,a')) return;
    if (e.key === 'Home') { e.preventDefault(); goTo(0); return; }
    const dir = page || (onModel || (arrow < 0 && scrollY < rests()[1] + 8) ? arrow : 0);
    if (!dir) return;
    e.preventDefault(); if (!busy) move(dir); else if (!e.repeat && performance.now() - began > 750) queued = dir;
  });

  // Never rest half-way between the model and the next section (scrollbar drags, touch flings)
  let timer = 0, wasY = scrollY, way = 1, finger = false;
  const settle = () => { const y = scrollY, h = track.offsetHeight; if (!busy && !finger && y > 4 && y < h - 4) swipe(way > 0 ? rests()[1] : 0); };
  addEventListener('touchstart', () => { finger = true; if (slide) { slide.kill(); slide = null; gliding = false; done(); } }, { passive: true });
  ['touchend', 'touchcancel'].forEach(n => addEventListener(n, () => { finger = false; clearTimeout(timer); timer = setTimeout(settle, 180); }, { passive: true }));
  addEventListener('scroll', () => { if (scrollY !== wasY) way = scrollY - wasY; wasY = scrollY; clearTimeout(timer); timer = setTimeout(settle, 220); }, { passive: true });
  let vh = innerHeight; // keep the current section in place when the window changes size
  addEventListener('resize', () => { if (!finger && scrollY > 4 && scrollY < track.offsetHeight && Math.abs(innerHeight - vh) > 120) jump(track.offsetHeight); vh = innerHeight; });

  var goTo = n => {
    if (scrollY <= 4) { setStep(n); return; }
    if (scrollY >= track.offsetHeight - 4) { if (tween) tween.kill(); at = drive.p = n; } else setStep(n);
    swipe(0);
  };
  var glide = swipe;
} else {
  var goTo = n => scrollTo({ top: n ? $(`.step[data-at="${n}"]`).offsetTop - 90 : 0, behavior: calm ? 'auto' : 'smooth' });
  var glide = y => scrollTo({ top: y, behavior: calm ? 'auto' : 'smooth' });
}
$$('[data-step]').forEach(b => b.addEventListener('click', e => { e.preventDefault(); goTo(+b.dataset.step); }));
$$('a[href^="#"]:not([data-step]):not(.skip)').forEach(a => a.addEventListener('click', e => {
  const t = $(a.getAttribute('href')); if (!t) return; e.preventDefault();
  if (a.classList.contains('brand')) goTo(0); else glide(Math.round(t.getBoundingClientRect().top + scrollY));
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
  if (Math.abs(y - was) > 6) { const z = zones.find(e => { const r = e.getBoundingClientRect(); return r.top <= 1 && r.bottom > 36; }), deep = z && z.getBoundingClientRect().top < -innerHeight * 0.04;
    bar.classList.toggle('away', past && (y > was || (gliding && deep))); was = y; } // deep inside a tall section it would cover the words
  tone();
}, { passive: true });
bar.addEventListener('focusin', () => bar.classList.remove('away'));
tone();

const NS = 'http://www.w3.org/2000/svg';
const make = (n, a, parent) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); if (parent) parent.append(e); return e; };
let sd = 11; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;

/* ---------- 100 nitrate molecules: forty stay, sixty drift off, again and again ---------- */
{
  const cv = $('#dots'), ctx = cv.getContext('2d'), box = cv.parentElement, PAD = 90; // drawing units; the grid itself is 560 wide
  const ball = (hi, mid, lo) => { // a shaded atom
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), f = g.createRadialGradient(24, 21, 2, 32, 32, 31);
    f.addColorStop(0, hi); f.addColorStop(0.42, mid); f.addColorStop(1, lo); g.fillStyle = f; g.beginPath(); g.arc(32, 32, 31, 0, 7); g.fill(); return c;
  };
  const kept = { n: ball('#5fae78', '#1f6b3a', '#0f3f21'), o: ball('#d9f0b4', '#94c96c', '#568a3a'), bond: '#4d7a55' };
  const gone = { n: ball('#d98a62', '#9a4a24', '#5e2710'), o: ball('#f6cdb0', '#dc8f63', '#a6582f'), bond: '#9b6a50' };
  const all = Array.from({ length: 100 }, (_, i) => ({ x: 28 + (i % 10) * 56, y: 28 + (i / 10 | 0) * 56, a: rnd() * 6.3, b: rnd() * 6.3, va: 0.35 + rnd() * 0.6, vb: 0.3 + rnd() * 0.5, f: rnd() * 6.3, lost: 0 }));
  all.map((m, i) => [rnd(), i]).sort((p, q) => p[0] - q[0]).slice(0, 60).forEach(([, i], k) => {
    const m = all[i], up = k % 2; m.lost = 1; m.wait = (k / 60) * 0.5;
    m.dx = (rnd() - 0.4) * 130; m.dy = up ? -70 - rnd() * 130 - m.y * 0.25 : 40 + rnd() * 90 + (560 - m.y) * 0.3; // into the air, or down with the water
    m.dx = clamp(m.x + m.dx, -30, 590) - m.x; m.dy = clamp(m.y + m.dy, -44, 566) - m.y;
  });
  const S3 = Math.sqrt(3) / 2, flat = [[0, 0, 0], [0, -1, 0], [S3, 0.5, 0], [-S3, 0.5, 0]]; // N in the middle, three O around it
  const molecule = (x, y, a, b, s, set, alpha) => {
    if (alpha <= 0.01) return;
    const ca = Math.cos(a), sa = Math.sin(a), tilt = Math.sin(b) * 1.05, cb = Math.cos(tilt), sb = Math.sin(tilt);
    const at = flat.map(([u, v], i) => { const p = u * ca - v * sa, q = u * sa + v * ca; return { i, x: x + p * 18.5 * s, y: y + q * cb * 18.5 * s, z: q * sb }; });
    ctx.globalAlpha = alpha; ctx.strokeStyle = set.bond; ctx.lineWidth = 4.4 * s; ctx.beginPath();
    for (let i = 1; i < 4; i++) { ctx.moveTo(at[0].x, at[0].y); ctx.lineTo(at[i].x, at[i].y); } ctx.stroke();
    at.sort((p, q) => p.z - q.z).forEach(p => { const r = (p.i ? 7.4 : 9.6) * s * (1 + p.z * 0.16); ctx.drawImage(p.i ? set.o : set.n, p.x - r, p.y - r, r * 2, r * 2); });
  };
  const ease = v => v * v * (3 - 2 * v);
  let unit = 1;
  const paint = (time, go, back) => { // go: how far the lost ones are, back: a fresh hundred fading in
    ctx.setTransform(unit, 0, 0, unit, PAD * unit, PAD * unit); ctx.clearRect(-PAD, -PAD, 560 + PAD * 2, 560 + PAD * 2);
    for (const m of all) {
      const jx = Math.sin(time * 0.9 + m.f) * 3.2 + Math.sin(time * 2.3 + m.f * 3) * 1.2, jy = Math.cos(time * 0.8 + m.f * 2) * 3.2 + Math.cos(time * 2.6 + m.f) * 1.2, a = m.a + time * m.va, b = m.b + time * m.vb;
      if (!m.lost) { molecule(m.x + jx, m.y + jy, a, b, 1, kept, 1); continue; }
      const k = clamp((go - m.wait) / 0.5), e = ease(k), turn = clamp(k * 5), x = m.x + jx * (1 + e * 2) + m.dx * e + Math.sin(e * 5 + m.f) * 14 * e, y = m.y + jy * (1 + e * 2) + m.dy * e, s = 1 - e * 0.22, al = (1 - e * 0.3) * (1 - back);
      if (turn < 1) molecule(x, y, a, b, s, kept, al);
      molecule(x, y, a, b, s, gone, al * turn);
      molecule(m.x + jx, m.y + jy, a, b, 0.6 + back * 0.4, kept, back);
    }
    ctx.globalAlpha = 1;
  };
  const st = { go: 0, back: 0 };
  const fit = () => { const w = cv.clientWidth; if (!w) return; cv.width = cv.height = Math.round(w * Math.min(devicePixelRatio || 1, 2)); unit = cv.width / (560 + PAD * 2); if (!moving) paint(0, 1, 0); };
  const moving = hasGsap && !calm;
  new ResizeObserver(fit).observe(cv); fit();
  if (moving) {
    let on = false;
    loop(box, gsap.timeline({ repeat: -1, paused: true }).set(st, { go: 0, back: 0 }).to(st, { go: 1, duration: 5, ease: 'none' }, 0.9).to(st, { back: 1, duration: 0.8, ease: 'power1.inOut' }, '+=2.6'), 0.1);
    new IntersectionObserver(es => { on = es[es.length - 1].isIntersecting; }).observe(box);
    gsap.ticker.add(time => { if (on && !document.hidden) paint(time, st.go, st.back); });
  }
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
    // Zoom out, pause, zoom out again: 1, 100, 10,000, then a million hectares
    q = 0; const o = { q: 0 }, fig = [cv, '.area', '.field dl'], show = () => { q = o.q; draw(); };
    const tl = gsap.timeline({ repeat: -1, paused: true }).set(o, { q: 0, onComplete: show }).fromTo(fig, { opacity: 0 }, { opacity: 1, duration: 0.45, ease: 'power1.out' });
    for (let i = 1; i <= 3; i++) tl.to(o, { q: i / 3, duration: 1.7, ease: 'power2.inOut', onUpdate: show }, '+=1.1');
    tl.to(fig, { opacity: 0, duration: 0.4, ease: 'power1.in' }, '+=3.4');
    loop(cv, tl, 0.3);
  }
  new ResizeObserver(fit).observe(cv); fit();
}

/* ---------- Bars ---------- */
if (hasGsap && !calm) {
  for (const [box, bars] of [['.ranges', '.range i'], ['.rises', '.rise']]) loop($(box), gsap.timeline({ repeat: -1, paused: true })
    .fromTo(bars, { '--k': 0 }, { '--k': 1, duration: 1.4, ease: 'power3.out', stagger: 0.2 }).to(bars, { '--k': 0, duration: 0.6, ease: 'power2.inOut' }, '+=3.6'));
}

/* ---------- Market line ---------- */
{
  const box = $('#market'), data = Array.from({ length: 9 }, (_, i) => ({ y: 2025 + i, v: i === 8 ? 114 : 67 * Math.pow(1.068, i) }));
  const tip = document.createElement('div'); tip.className = 'tip';
  let k = hasGsap && !calm ? 0 : 1, fadeTo = 1, parts = null;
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
    box.append(svg, tip); parts = { X, Y, W, g, clip, end, dot, hair, pick }; grow();
  }
  function grow() {
    const { X, Y, g, clip, end, dot } = parts, t = k * 8, i = Math.min(7, Math.floor(t)), v = data[i].v + (data[i + 1].v - data[i].v) * (t - i), x = X(t);
    clip.setAttribute('width', x + 2); dot.setAttribute('cx', x); dot.setAttribute('cy', Y(v));
    end.textContent = `$${Math.round(v)}B`; end.setAttribute('opacity', clamp((k - 0.45) * 4) * fadeTo); g.setAttribute('opacity', fadeTo); dot.setAttribute('opacity', fadeTo); end.setAttribute('x', Math.max(x, 0)); end.setAttribute('y', Y(v) - 20);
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
  if (k === 0) {
    const o = { k: 0, a: 1 }, step = () => { k = o.k; grow(); }, fade = () => { fadeTo = o.a; grow(); };
    let over = false;
    const tl = gsap.timeline({ repeat: -1, paused: true }).set(o, { k: 0, a: 1, onComplete: () => { k = 0; fadeTo = 1; hide(); grow(); } })
      .to(o, { k: 1, duration: 2.6, ease: 'power1.inOut', onUpdate: step }, 0.3).call(() => { if (over) tl.pause(); }) // stays put while someone reads it
      .to(o, { a: 0, duration: 0.45, ease: 'none', onUpdate: fade }, '+=3.6');
    let idle = 0;
    const leave = () => { clearTimeout(idle); if (over) { over = false; if (seen) tl.play(); } }, stay = () => { over = true; clearTimeout(idle); if (k > 0.999 && fadeTo === 1) tl.pause(); };
    let seen = false; new IntersectionObserver(es => { seen = es[es.length - 1].isIntersecting; }, { threshold: 0.3 }).observe(box);
    // A moving pointer or keyboard focus holds the finished chart; a pointer that just rests there does not
    let px = -1, py = -1;
    box.addEventListener('pointermove', e => { if (e.clientX === px && e.clientY === py) return; px = e.clientX; py = e.clientY; stay(); idle = setTimeout(leave, 2500); });
    box.addEventListener('focus', () => { if (box.matches(':focus-visible')) stay(); });
    box.addEventListener('pointerleave', leave); box.addEventListener('blur', leave);
    loop(box, tl, 0.3);
  }
}
})();
