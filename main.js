/* Scrolling, charts and counters. The 3D model itself is in scene.js. */
(function () {
'use strict';
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const lite = !!(window.Eco && Eco.lite), calm = window.Eco ? Eco.calm : matchMedia('(prefers-reduced-motion: reduce)').matches; // the weakest computers keep still
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const root = document.documentElement;
const hasGsap = !!window.gsap;
if (hasGsap) { gsap.ticker.lagSmoothing(0); if (lite) gsap.ticker.fps(30); }
// Runs a looping animation only while it is on screen, from the start each time it comes back
const loop = (el, tl, at = 0.35) => new IntersectionObserver(es => { const e = es[es.length - 1]; if (e.isIntersecting) tl.restart(); else tl.pause(); }, { threshold: at }).observe(el);

/* ---------- Your story and photos, from config.js ---------- */
if (typeof STORY === 'string' && STORY) { $('#team-story').textContent = STORY; $('#team-story').hidden = false; }
if (typeof MEDIA !== 'undefined') MEDIA.filter(m => m.src).forEach(m => {
  const i = new Image(); i.alt = m.alt; i.loading = 'lazy'; i.onerror = () => i.remove(); i.src = m.src; $('#media').append(i);
});

/* ---------- The 3D model ---------- */
const canvas = $('#scene'), stage = $('.stage'), track = $('.track');
const upright = () => (innerWidth <= 800 && innerWidth <= innerHeight) || innerWidth / innerHeight < 0.85;
let hold = null, model = null, awake = false; // awake: this whole file has run
try {
  if (hasGsap && window.LeafScene) model = LeafScene.create(canvas, { small: upright() || matchMedia('(pointer: coarse)').matches, calm });
} catch (e) { model = null; }
if (!model && !lite && window.Eco && window.LeafScene && hasGsap) { Eco.go('auto'); return; } // no WebGL: the light version shows pictures instead

if (model) {
  root.classList.add('live'); if (window.Eco) Eco.guard(canvas);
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
  let W = 0, H = 0, tall = false, ratio = Math.min(devicePixelRatio || 1, 2), lastP = -1, lastTone = '';

  const measure = () => {
    W = stage.clientWidth; H = stage.clientHeight; tall = W / H < 0.85;
    model.resize(W, H, ratio, window.Eco && Eco.seat()); lastP = -1;
    steps.forEach(s => { s.x = s.el.offsetLeft; s.w = s.el.offsetWidth; s.h = s.el.offsetHeight; s.y = s.el.offsetTop - (tall ? 0 : s.h / 2); });
    tags.forEach(t => { t.w = t.el.offsetWidth; t.h = t.el.offsetHeight; t.dir = (tall && t.el.dataset.pside) || t.el.dataset.side || 'above'; t.el.dataset.dir = t.dir; });
  };
  measure();
  requestAnimationFrame(() => requestAnimationFrame(() => { if (goal() > 0.02) root.classList.add('settled'); root.classList.add('drawn'); setTimeout(() => root.classList.add('settled'), 900); setTimeout(model.warm, 500); }));
  new ResizeObserver(() => { if (!seen) return; measure(); if (prev) model.frame(prev); }).observe(stage); // redraw at once, so a resize never flashes empty
  if (document.fonts) document.fonts.ready.then(measure);

  // The cursor aims the spotlight. On touch screens it swings slowly by itself until you drag.
  let touched = false;
  let busyTill = 0;
  const aim = e => { touched = true; busyTill = e.timeStamp + 400; view.mx = clamp((e.clientX / innerWidth) * 2 - 1, -1, 1); view.my = clamp(1 - (e.clientY / innerHeight) * 2, -0.6, 1); };
  // A finger lifts off: after a moment the light slowly starts to swing again by itself
  let freed = 0, own = 1;
  Eco.follow(window, e => { if (e.finger) freed = 0; aim(e); }, finger => { if (finger) freed = performance.now() + 2200; });
  // Left and right on a TV remote or keyboard turn the light too
  addEventListener('keydown', e => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (!d || e.defaultPrevented || scrollY > room() * 0.5) return; touched = true; freed = performance.now() + 2200; view.mx = clamp(view.mx + d * 0.3, -1, 1); view.my = Math.max(view.my, 0.3); });

  let long = track.offsetHeight; new ResizeObserver(() => { long = track.offsetHeight; }).observe(track);
  const room = () => Math.max(1, (long - H) / 8); // page length of one step
  const travel = () => room() * (tall ? 0.52 : 1); // under an upright model the next box comes in sooner
  const lerp3 = (a, b, f) => a.map((v, i) => Math.round(v + (b[i] - v) * f));
  // trip: a leap straight to a step that is not next door. pin: the step to keep showing while a link carries the page into or out of the diagram.
  let trip = null, pin = null, pinned = 0;
  const goal = () => pin === null ? clamp(scrollY / room(), 0, 8) : pin;
  let seen = true, slow = 0, frames = 0, prev = 0;
  new IntersectionObserver(es => { // off screen, the model rests and gives its memory back
    const on = es[es.length - 1].isIntersecting; if (on === seen) return; seen = on;
    if (on) { measure(); model.frame(gsap.ticker.time); } else model.sleep();
  }, { rootMargin: '35% 0px' }).observe(track);

  gsap.ticker.add(time => {
    if (!awake || !seen || document.hidden) { prev = 0; return; }
    // Fast screens get every frame while you scroll or move the cursor, and 60 a second when nothing is happening
    if (prev && time - prev < 0.0145 && performance.now() > busyTill && !trip && Math.abs(goal() - drive.p) < 0.0004) return;
    // The page position decides where we are; a little lag makes wheel clicks feel smooth. Any spot between two steps is a real view.
    if (pin !== null && !busy) {
      if (scrollY > end() + H || scrollY < end() - 2) { pin = null; drive.p = goal(); }
      else if (performance.now() - pinned > 1800) { pin = null; leap(8); } // stopped halfway: show the step that belongs here
    }
    const want = goal(), dt = prev ? Math.min(0.1, time - prev) : 1;
    drive.p += (want - drive.p) * (1 - Math.exp(-dt * 8)); if (Math.abs(want - drive.p) < 0.0004) drive.p = want;
    let s0 = drive.p;
    if (calm) s0 = Math.round(want); // reduced motion: cut between views, no flying camera
    // The camera lingers a touch at each step but never stops while you scroll
    const cell = Math.min(7, Math.floor(s0)), part = s0 - cell; let p = cell + part * 0.4 + part * part * (3 - 2 * part) * 0.6, only = -1;
    if (touched && freed && performance.now() > freed) { touched = false; freed = 0; own = 0; }
    if (!touched && !calm) { own = Math.min(1, own + dt / 3); view.mx += (Math.sin(time * 0.55) * 0.85 - view.mx) * own * own; view.my += (0.5 + Math.sin(time * 0.37) * 0.3 - view.my) * own * own; }
    view.p = p;
    if (trip) {
      trip.k = Math.min(1, trip.k + dt / trip.time); const k = trip.k, way = Math.sign(trip.b - trip.a);
      view.leap.f = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(2 - 2 * k, 3) / 2;
      // The old words leave in the first part of the trip and the new ones arrive in the last; nothing in between is shown
      if (k < 0.5) { only = Math.round(trip.a); s0 = trip.a + way * 0.9 * clamp(k / 0.32); } else { only = trip.b; s0 = trip.b - way * 0.9 * Math.pow(1 - clamp((k - 0.62) / 0.38), 3); }
      if (k === 1) { view.leap = null; view.p = p = s0 = trip.b; }
    }
    model.frame(time); if (trip) p = model.world;

    // If the device is struggling, draw fewer pixels
    if (prev) { frames++; if (time - prev > 0.034) slow++; if (frames === 50) { if (slow > 25 && ratio > 0.75) { ratio = Math.max(0.75, ratio * 0.75); model.resize(W, H, ratio); model.frame(time); } frames = slow = 0; } }
    prev = time;

    // Labels follow the model
    for (const t of tags) {
      const o = only >= 0 && t.on !== only ? 0 : clamp(1 - (Math.abs((only >= 0 ? s0 : p) - t.on) - 0.14) * 6);
      t.el.style.opacity = o; t.el.style.visibility = o > 0.01 ? 'visible' : 'hidden'; t.el.style.pointerEvents = o > 0.6 && t.el.dataset.step ? 'auto' : 'none';
      if (o <= 0.01 || !t.w) continue;
      const [x, y] = model.where(t.mark);
      let tx = x, ty = y;
      if (t.dir === 'above') ty = y - t.h - 40; else if (t.dir === 'below') ty = y + 40; else { tx = t.dir === 'left' ? x - t.w - 44 : x + 44; ty = y - t.h / 2; }
      ty = Math.max(ty, H < 560 ? 66 : 98);
      const over = Math.max(H < 560 && t.mark === 'grain' ? 34 : 0, tx + t.w + 12 - W); // on a sideways phone this label moves over for its neighbour
      t.el.style.transform = `translate(${(tx - over).toFixed(1)}px,${ty.toFixed(1)}px)`;
      t.el.style.setProperty('--shift', over + 'px');
      const box = !tall && steps.find(s => !s.side && s.at === t.on); // on a narrow screen a label can end up behind the text box: leave it out
      if (box && tx - over < box.x + box.w + 4 && ty < box.y + box.h && ty + t.h > box.y) t.el.style.visibility = 'hidden';
    }
    // Lines from the text boxes
    for (const s of steps) {
      if (!s.mark) continue;
      const o = s.w && (only < 0 || s.at === only) ? clamp(1 - (Math.abs(s0 - s.at) - 0.2) * 7) : 0;
      s.line.style.opacity = s.dot.style.opacity = o;
      if (o <= 0.01) continue;
      const [x, y] = model.where(s.mark), slide = calm ? 0 : (s.at - s0) * travel();
      let ax, ay, bend;
      if (tall) { ax = clamp(x, s.x + 24, s.x + s.w - 24); ay = s.y + slide; bend = `L${ax} ${ay - 22}`; }
      else { ax = s.side ? s.x : s.x + s.w; ay = s.y + slide + s.h / 2; bend = `L${ax + (s.side ? -30 : 30)} ${ay}`; }
      s.line.setAttribute('d', `M${ax} ${ay}${bend}L${x} ${y}`); s.dot.setAttribute('cx', x); s.dot.setAttribute('cy', y);
    }
    if (trip && trip.k === 1) { trip = null; done(); }
    if (s0 === lastP) return;
    lastP = s0;
    const i = Math.min(7, Math.floor(p)), f = p - i;
    const tone = `rgb(${lerp3(tones[i], tones[i + 1], f)})`; if (tone !== lastTone) stage.style.background = lastTone = tone;
    // Words travel with the page, one screen-step apart, so the next box is already arriving as this one leaves
    const h = calm ? +(p < 0.5) : clamp(1.7 - s0 * 2.4), up = calm ? 0 : -s0 * room();
    hero.style.opacity = h; foot.style.opacity = tall && !calm ? clamp(1 - s0 * 4.5) : h; hero.style.transform = foot.style.transform = `translateY(${up.toFixed(1)}px)`; hero.style.visibility = foot.style.visibility = h > 0.01 ? 'visible' : 'hidden';
    note.style.opacity = clamp((p - 0.7) * 4) * 0.75;
    for (const s of steps) {
      const d = s0 - s.at, o = only >= 0 && s.at !== only ? 0 : calm ? +(Math.abs(d) < 0.5) : tall ? clamp(1 - (d - 0.16) * 3.4) * +(d > -1) : clamp(1 - (Math.abs(d) - 0.55) * 4);
      s.el.style.visibility = o > 0.01 ? 'visible' : 'hidden';
      s.el.style.opacity = o; s.el.style.transform = calm ? 'none' : `translateY(${(-d * travel()).toFixed(1)}px)`;
      s.el.style.pointerEvents = o > 0.5 ? 'auto' : 'none';
    }
    dots.classList.toggle('on', p > 0.6);
    stepBtns.forEach((b, k) => { if ((trip ? trip.b : Math.round(p)) === k + 1) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); });
    mark();
  });

  window.leafDrive = drive;


  /* Inside the 3D diagram one scroll plays one full step and always finishes. The rest of the page scrolls freely. */
  const end = () => Math.round(8 * room()), spot = () => scrollY / room();
  let busy = false, began = 0, ended = 0, queued = 0, slide = null, at = 0;
  const jump = y => scrollTo({ top: y, behavior: 'instant' });
  const done = () => { slide = null; busy = false; ended = performance.now(); if (queued) { const d = queued; queued = 0; if (spot() < 7.99 || d < 0) move(d); } };
  const toStep = n => {
    at = n = clamp(n, 0, 8); busy = true; began = performance.now(); queued = 0; if (slide) slide.kill(); pin = null;
    const y = Math.round(n * room());
    if (!awake) { jump(y); drive.p = n; setTimeout(done, 250); return; } // nothing drawn yet: simply start there
    if (!calm && (trip || Math.abs(n - drive.p) > 1.05)) { jump(y); leap(n); return; }
    if (calm) { jump(y); setTimeout(done, 250); return; }
    const o = { y: scrollY }, far = Math.abs(y - o.y) / room();
    slide = gsap.to(o, { y, duration: Math.min(1.9, 0.75 + 0.25 * far), ease: 'power2.inOut', onUpdate: () => jump(o.y), onComplete: () => { jump(y); done(); } });
  };
  // The diagram stays on screen for its whole stretch of page, so the page can move at once while the camera takes the short way
  function leap(n) { model.leap(n); const a = view.leap.a; at = n; busy = true; began = performance.now(); trip = { a, b: n, k: 0, time: Math.min(a, n) < 1 || Math.max(a, n) > 7.05 ? 1.8 : 1.35 }; drive.p = n; }
  function move(dir) { const n = dir > 0 ? Math.floor(spot() + 0.02) + 1 : Math.ceil(spot() - 0.02) - 1; if (n >= 0 && n <= 8) toStep(n); }

  // Mouse wheels send separate clicks; trackpads send a burst that fades out. Each click or burst counts once.
  let last = 0, before = 0, recent = 0;
  addEventListener('wheel', e => {
    if (e.ctrlKey || e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    const now = e.timeStamp, size = Math.abs(e.deltaMode ? e.deltaY * 40 : e.deltaY), dir = Math.sign(e.deltaY), gap = now - last, y = scrollY;
    if (!size) return;
    recent = gap > 140 ? 0 : recent * 0.94;
    const fresh = gap > 140 || size > recent * 1.35 + 6 || dir !== Math.sign(before), held = size >= 60 && size === Math.abs(before) && now - ended > 250;
    recent = Math.max(recent, size); last = now; before = dir * size;
    if (busy) { e.preventDefault(); if (fresh && now - began > 750) queued = dir; return; }
    if (y > end() + 1) { if (dir < 0 && y - size < end()) { e.preventDefault(); toStep(8); } return; } // coming back up stops at the last step first
    if (y >= end() - 1 && dir > 0) { if (!fresh && !held && now - ended < 1200) e.preventDefault(); return; } // the last step is done: scroll on freely
    e.preventDefault(); if (fresh || held) move(dir);
  }, { passive: false });

  let ty = 0, tx = 0, swiped = true, finger = false;
  let held = '';
  const grip = () => { const to = scrollY >= end() - 2 ? 'pan-y' : 'pinch-zoom'; if (to !== held) stage.style.touchAction = canvas.style.touchAction = held = to; };
  stage.addEventListener('touchstart', e => { swiped = e.touches.length > 1 || scrollY > end() + 2; ty = e.touches[0].clientY; tx = e.touches[0].clientX; }, { passive: true });
  stage.addEventListener('touchmove', e => {
    if (swiped && scrollY >= end() - 2 && !busy) return;
    const dy = ty - e.touches[0].clientY;
    if (scrollY >= end() - 2 && dy > 0 && !busy) { swiped = true; return; }
    if (e.touches.length > 1) { swiped = true; return; }
    // A tap often wobbles by a few pixels. Safari drops the tap if that wobble is blocked, so only a real swipe is
    if (Math.hypot(dy, tx - e.touches[0].clientX) < 10) return;
    if (e.cancelable) e.preventDefault();
    if (swiped || Math.abs(dy) < 28 || Math.abs(dy) < Math.abs(tx - e.touches[0].clientX)) return;
    swiped = true; if (!busy) move(Math.sign(dy)); else if (performance.now() - began > 750) queued = Math.sign(dy);
  }, { passive: false });

  addEventListener('keydown', e => {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || (e.key === ' ' && e.target.closest('button,a'))) return;
    const dir = { PageDown: 1, ArrowDown: 1, PageUp: -1, ArrowUp: -1, ' ': e.shiftKey ? -1 : 1 }[e.key];
    if (!dir || scrollY > end() + 1 || (dir > 0 && scrollY >= end() - 1)) return;
    e.preventDefault(); if (!busy) move(dir); else if (!e.repeat && performance.now() - began > 750) queued = dir;
  });

  // Scrollbar drags and flings can still land between two steps: finish the trip for them
  let timer = 0, wasY = scrollY, way = 1;
  const settle = () => {
    const n = spot(), near = Math.round(n); if (busy || finger || scrollY >= end() - 1) return;
    if (Math.abs(n - near) * room() < 2) { at = near; return; }
    toStep(Math.abs(n - near) < 0.15 ? near : way > 0 ? Math.ceil(n) : Math.floor(n));
  };
  const soon = () => { clearTimeout(timer); timer = setTimeout(settle, 180); };
  addEventListener('touchstart', () => { finger = true; }, { passive: true });
  ['touchend', 'touchcancel'].forEach(n => addEventListener(n, () => { finger = false; soon(); }, { passive: true }));
  addEventListener('scroll', () => { if (scrollY !== wasY) way = scrollY - wasY; wasY = scrollY; if (scrollY >= end() - 1) at = 8; grip(); soon(); }, { passive: true });
  hold = { step: () => scrollY > end() + 2 ? -1 : busy ? at : clamp(Math.round(spot()), 0, 8), go: n => { if (slide) { slide.kill(); slide = null; busy = false; } queued = 0; long = track.offsetHeight; measure(); at = n; if (!trip) drive.p = n; jump(Math.round(n * room())); } };
  grip();

  // From further down the page: bring the diagram back already showing the right step
  var goTo = n => {
    if (scrollY <= end() + 1) return toStep(n);
    if (calm) return jump(Math.round(n * room()));
    if (slide) slide.kill(); if (trip) { trip = null; view.leap = null; }
    busy = true; began = performance.now(); queued = 0; pin = drive.p = n; lastP = -1;
    const o = { y: scrollY }, stop = () => { jump(Math.round(n * room())); pin = null; at = n; done(); };
    slide = gsap.to(o, { y: end(), duration: Math.min(1.5, 0.7 + 0.12 * (o.y - end()) / H), ease: 'power2.inOut', onUpdate: () => jump(o.y), onComplete: stop });
  };
  // On the way down and out: keep the step on screen and skip the others
  var leave = y => { if (calm || y <= end() || scrollY >= end() - 1) return; if (slide) slide.kill(); if (trip) { trip = null; view.leap = null; } slide = null; busy = false; queued = 0; pin = drive.p = Math.round(drive.p); pinned = performance.now(); jump(end()); };
} else {
  var goTo = n => { if (window.Eco && Eco.deck) return Eco.deck.go(n); const e = $(`.shot[data-n="${n}"]`); scrollTo(0, n && e ? Math.round(e.getBoundingClientRect().top + scrollY - Math.max(0, (innerHeight - e.offsetHeight) / 2)) : 0); };
}
if (window.Eco) Eco.back(goTo);

/* ---------- Turning a phone or tablet: stay on the same step, or the same spot of the page ---------- */
{
  const keep = hold || (window.Eco && Eco.deck), parts = $$('.lite:not(.deck) .shot, main > section:not(#model), footer');
  let wide = innerWidth, high = stage.offsetHeight, spot = null, turning = 0;
  const note = () => {
    if (innerWidth !== wide || performance.now() < turning) return;
    const step = keep ? keep.step() : -1; if (step >= 0) { spot = { step }; return; }
    const y = innerHeight * 0.3; spot = null;
    for (const e of parts) { const b = e.getBoundingClientRect(); if (b.top <= y && b.bottom > y) spot = { e, f: (y - b.top) / b.height }; }
  };
  const back = () => {
    if (!spot) return; if (spot.step >= 0) return keep.go(spot.step);
    const b = spot.e.getBoundingClientRect(); scrollTo({ top: Math.round(scrollY + b.top + spot.f * b.height - innerHeight * 0.3), behavior: 'instant' });
  };
  addEventListener('scroll', note, { passive: true }); note();
  addEventListener('resize', () => {
    const size = stage.offsetHeight, turned = innerWidth !== wide || size !== high; wide = innerWidth; high = size; if (!turned) return; // a phone's address bar sliding away is not a turn: it leaves the stage as it is
    turning = performance.now() + 700; back(); setTimeout(back, 120); setTimeout(back, 400); // phones report their new size in stages
  });
}
const glide = y => { if (leave) leave(y); scrollTo({ top: y, behavior: calm ? 'auto' : 'smooth' }); };
$$('[data-step]').forEach(b => b.addEventListener('click', e => { e.preventDefault(); goTo(+b.dataset.step); }));
$$('a[href^="#"]:not([data-step]):not(.skip)').forEach(a => a.addEventListener('click', e => {
  const t = $(a.getAttribute('href')); if (!t) return; e.preventDefault();
  if (a.dataset.home !== undefined) goTo(0); else glide(Math.round(t.getBoundingClientRect().top + scrollY));
}));

/* ---------- Top bar: marks the section you are in ---------- */
const zones = $$('main > section, footer'), links = $$('.bar [data-zone]');
var tops = [], marked; // where each section starts; measured only when the page changes size
function survey() { tops = zones.map(z => [z, z.getBoundingClientRect().top + scrollY]); mark(); }
function mark() {
  let now = '';
  for (const [z, top] of tops) if (top <= scrollY + innerHeight * 0.45) now = z === track ? ((model ? leafDrive.p < 0.5 : scrollY < innerHeight * 0.6) ? 'home' : 'model') : z.dataset.group || z.id || now;
  if (now === marked) return; marked = now;
  links.forEach(a => { if (a.dataset.zone === now) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
}
addEventListener('scroll', mark, { passive: true });
new ResizeObserver(survey).observe(document.body);

const NS = 'http://www.w3.org/2000/svg';
const make = (n, a, parent) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); if (parent) parent.append(e); return e; };
let sd = 11; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;

/* ---------- 100 nitrate molecules: forty stay, sixty drift off, again and again ---------- */
{
  const cv = $('#dots'), ctx = cv.getContext('2d'), box = cv.parentElement, PAD = 150; // drawing units; the grid itself is 560 wide
  const ball = (hi, mid, lo) => { // a shaded atom
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), f = g.createRadialGradient(24, 21, 2, 32, 32, 31);
    f.addColorStop(0, hi); f.addColorStop(0.42, mid); f.addColorStop(1, lo); g.fillStyle = f; g.beginPath(); g.arc(32, 32, 31, 0, 7); g.fill(); return c;
  };
  const kept = { n: ball('#5fae78', '#1f6b3a', '#0f3f21'), o: ball('#d9f0b4', '#94c96c', '#568a3a'), bond: '#4d7a55' };
  const gone = { n: ball('#d98a62', '#9a4a24', '#5e2710'), o: ball('#f6cdb0', '#dc8f63', '#a6582f'), bond: '#9b6a50' };
  const all = Array.from({ length: 100 }, (_, i) => ({ x: 28 + (i % 10) * 56, y: 28 + (i / 10 | 0) * 56, a: rnd() * 6.3, b: rnd() * 6.3, va: 0.35 + rnd() * 0.6, vb: 0.3 + rnd() * 0.5, f: rnd() * 6.3, lost: 0, ox: 0, oy: 0, vx: 0, vy: 0, spin: 0, turn: 0, px: 0, py: 0 }));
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
    ctx.lineCap = 'round'; ctx.strokeStyle = '#9fd07a';
    for (const q of trail) { ctx.globalAlpha = q.life * q.w * 0.55; ctx.lineWidth = 1 + 9 * q.life * q.w; ctx.beginPath(); ctx.moveTo(q.x0, q.y0); ctx.lineTo(q.x, q.y); ctx.stroke(); }
    for (const m of all) {
      const jx = Math.sin(time * 0.9 + m.f) * 3.2 + Math.sin(time * 2.3 + m.f * 3) * 1.2, jy = Math.cos(time * 0.8 + m.f * 2) * 3.2 + Math.cos(time * 2.6 + m.f) * 1.2, a = m.a + time * m.va + m.turn, b = m.b + time * m.vb + m.turn * 0.6, hx = m.x + m.ox, hy = m.y + m.oy;
      if (!m.lost) { m.px = clamp(hx + jx, -PAD + 22, 538 + PAD); m.py = clamp(hy + jy, -PAD + 22, 538 + PAD); molecule(m.px, m.py, a, b, 1, kept, 1); continue; }
      const k = clamp((go - m.wait) / 0.5), e = ease(k), turn = clamp(k * 5), x = hx + jx * (1 + e * 2) + m.dx * e + Math.sin(e * 5 + m.f) * 14 * e, y = hy + jy * (1 + e * 2) + m.dy * e, s = 1 - e * 0.22, al = (1 - e * 0.3) * (1 - back);
      m.px = x; m.py = y;
      if (turn < 1) molecule(x, y, a, b, s, kept, al);
      molecule(x, y, a, b, s, gone, al * turn);
      molecule(hx + jx, hy + jy, a, b, 0.6 + back * 0.4, kept, back);
    }
    ctx.globalAlpha = 1;
  };
  // Slashing the cursor (or a finger) through them knocks molecules aside; they tumble, then drift home
  const trail = [];
  let last = null;
  const slash = (cx, cy, stamp) => {
    const b = cv.getBoundingClientRect(), k = (560 + PAD * 2) / b.width, x = (cx - b.left) * k - PAD, y = (cy - b.top) * k - PAD, was = last;
    last = { x, y, t: stamp }; if (!was || stamp - was.t > 120 || y < -PAD || y > 560 + PAD) return;
    const dx = x - was.x, dy = y - was.y, len = Math.hypot(dx, dy); if (len < 0.5) return;
    const speed = Math.min(2600, len / Math.max(0.004, (stamp - was.t) / 1000)), ux = dx / len, uy = dy / len, reach = 34 + speed * 0.022;
    trail.push({ x0: was.x, y0: was.y, x, y, w: Math.min(1, speed / 1500), life: 1 }); if (trail.length > 40) trail.shift();
    for (const m of all) {
      const rx = m.px - was.x, ry = m.py - was.y, on = clamp(rx * ux + ry * uy, 0, len), sx = rx - ux * on, sy = ry - uy * on, far = Math.hypot(sx, sy);
      if (far > reach) continue;
      const side = ux * ry - uy * rx >= 0 ? 1 : -1, hit = (1 - far / reach) * (90 + speed * 0.34) * Math.min(1, len / 22), nx = -uy * side, ny = ux * side;
      m.vx += (nx * 0.85 + ux * 0.5) * hit; m.vy += (ny * 0.85 + uy * 0.5) * hit; m.spin += side * hit * 0.03;
      const v = Math.hypot(m.vx, m.vy); if (v > 950) { m.vx *= 950 / v; m.vy *= 950 / v; } m.spin = clamp(m.spin, -16, 16);
    }
  };
  const drift = dt => {
    for (const m of all) {
      const drag = Math.exp(-dt * 2.3); // slow spring home, so a cut through the cloud stays open for a moment
      m.vx = (m.vx - m.ox * 4.2 * dt) * drag; m.vy = (m.vy - m.oy * 4.2 * dt) * drag; m.ox += m.vx * dt; m.oy += m.vy * dt; m.spin *= Math.exp(-dt * 1.3); m.turn += m.spin * dt;
      const wall = PAD - 24;
      if ((m.px < -wall && m.vx < 0) || (m.px > 560 + wall && m.vx > 0)) m.vx *= -0.5;
      if ((m.py < -wall && m.vy < 0) || (m.py > 560 + wall && m.vy > 0)) m.vy *= -0.5;
    }
    for (let i = trail.length; i--;) if ((trail[i].life -= dt * 4) <= 0) trail.splice(i, 1);
  };
  const st = { go: 0, back: 0 };
  const fit = () => { const w = cv.clientWidth; if (!w) return; cv.width = cv.height = Math.round(w * Math.min(devicePixelRatio || 1, 2)); unit = cv.width / (560 + PAD * 2); if (!moving) paint(0, 1, 0); };
  const moving = hasGsap && !calm;
  new ResizeObserver(fit).observe(cv); fit();
  if (moving) {
    let on = false;
    loop(box, gsap.timeline({ repeat: -1, paused: true }).set(st, { go: 0, back: 0 }).to(st, { go: 1, duration: 5, ease: 'none' }, 0.9).to(st, { back: 1, duration: 0.8, ease: 'power1.inOut' }, '+=2.6'), 0.1);
    new IntersectionObserver(es => { on = es[es.length - 1].isIntersecting; }).observe(box);
    let prev = 0;
    gsap.ticker.add(time => { if (!on || document.hidden) { prev = 0; return; } drift(prev ? Math.min(0.04, time - prev) : 0); prev = time; paint(time, st.go, st.back); });
    Eco.follow(window, e => { if (e.first) last = null; if (on) slash(e.clientX, e.clientY, e.timeStamp); });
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
    const start = make('text', { class: 'big', x: X(0) + (W > 620 ? 64 : 42), y: W > 620 ? Y(67) - 26 : Y(67) + 44 }, svg); start.textContent = '$67B';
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
  let cur = 8, full = null; // full: finish drawing the chart at once
  const show = i => {
    cur = clamp(i, 0, 8); const d = data[cur], { X, Y, hair, pick, W } = parts, x = X(cur);
    hair.setAttribute('x1', x); hair.setAttribute('x2', x); hair.setAttribute('opacity', 0.5); pick.setAttribute('cx', x); pick.setAttribute('cy', Y(d.v)); pick.setAttribute('opacity', 1);
    tip.textContent = `${d.y}: $${Math.round(d.v)} billion`; tip.style.opacity = 1;
    tip.style.transform = `translate(${clamp(x - tip.offsetWidth / 2, 0, W - tip.offsetWidth)}px,${Y(d.v) + 20}px)`;
  };
  const hide = () => { parts.hair.setAttribute('opacity', 0); parts.pick.setAttribute('opacity', 0); tip.style.opacity = 0; };
  let gone = 0;
  Eco.follow(box, e => { clearTimeout(gone); if (e.finger && k <= 0.98 && full) full(); if (k > 0.98) { const r = box.getBoundingClientRect(); show(Math.round((e.clientX - r.left - 6) / (r.width - 16) * 8)); } }, finger => { clearTimeout(gone); if (finger) gone = setTimeout(hide, 2400); else hide(); }); // after a touch the number stays a moment, so the finger isn't in the way
  box.addEventListener('blur', hide);
  const keyed = () => { try { return box.matches(':focus-visible'); } catch (e) { return false; } }; // older Safari does not know this selector
  box.addEventListener('focus', () => { if (keyed()) show(cur); });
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
    full = () => { tl.time(2.92); k = 1; fadeTo = 1; grow(); };
    Eco.follow(box, e => { if (e.clientX === px && e.clientY === py) return; px = e.clientX; py = e.clientY; stay(); idle = setTimeout(leave, 2500); }, finger => { if (!finger) leave(); });
    box.addEventListener('focus', () => { if (keyed()) stay(); });
    box.addEventListener('blur', leave);
    loop(box, tl, 0.3);
  }
}
awake = true;
})();
