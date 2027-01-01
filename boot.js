/* Runs first and picks a version of the page before any 3D code loads:
   the full version with live 3D, or the light one (light.js), which shows pictures of the same models.
   Written in plain old JavaScript so that old browsers can read it. */
(function () {
'use strict';
var FRESH = 1798784400000; // automatic choices made on an iPhone before this came from a check that was too strict, so they are forgotten
var KEY = 'ecogen-version', DAY = 864e5, root = document.documentElement, q = location.search;
// iPhones and iPads (an iPad says it is a Mac, but a Mac has no touch screen). All of them can run moving pictures, so they never get the still version
var apple = /iP(hone|ad|od)/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
var save = function (v) { try { localStorage.setItem(KEY, v + ':' + Date.now()); return true; } catch (e) { return false; } };
var saved = function () { try { var s = (localStorage.getItem(KEY) || '').split(':'); if (apple && (s[0] === 'still' || (s[0] === 'auto' && s[1] < FRESH))) return ''; return (s[0] === 'auto' || s[0] === 'still') && Date.now() - s[1] > (apple ? 1 / 24 : 7) * DAY ? '' : s[0]; } catch (e) { return ''; } }; // an automatic choice is tried again after a week, or an hour on an iPhone

/* Too slow for anything that keeps moving? Then the light version also holds its charts still */
function tired() {
  var n = navigator, best = 1e9;
  if (n.hardwareConcurrency && n.hardwareConcurrency <= 2) return 'small processor';
  if (!window.IntersectionObserver || !window.ResizeObserver || !window.Promise || !window.PointerEvent) return 'old browser';
  // A short sum: a few thousandths of a second on a normal computer. Whole numbers only, so Chrome, Firefox and Safari all need about the same time for it
  for (var r = 0; r < 3; r++) { var t = performance.now(), x = r + 1; for (var i = 0; i < 3e6; i++) x = (Math.imul(x, 16807) + i) | 0; best = Math.min(best, performance.now() - t + (x === 7 ? 0.01 : 0)); }
  Eco.sum = best;
  return best > 12 ? 'slow processor' : '';
}
/* Why this computer should get the light version, or '' if it looks strong enough */
function weak() {
  var n = navigator, c, gl, name = '', info;
  if (apple) { try { return document.createElement('canvas').getContext('webgl2') ? '' : 'no graphics card'; } catch (e) { return 'no graphics card'; } } // every iPhone that can open this page has a strong enough chip
  if (n.deviceMemory && n.deviceMemory <= 2) return 'small memory';
  if (n.connection && n.connection.saveData) return 'data saver';
  try { c = document.createElement('canvas'); gl = c.getContext('webgl2', { failIfMajorPerformanceCaveat: true }); } catch (e) { gl = null; }
  if (!gl) return 'no graphics card';
  try { info = gl.getExtension('WEBGL_debug_renderer_info'); name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); } catch (e) {}
  var small = gl.getParameter(gl.MAX_TEXTURE_SIZE) < 8192, lose = gl.getExtension('WEBGL_lose_context'); if (lose) lose.loseContext();
  if (small || /swiftshader|llvmpipe|softpipe|software|basic render/i.test(name)) return 'no graphics card';
  // Graphics chips from about 2014 and before
  if (/GMA|Intel.*(4 Series|G4[1-5])|HD Graphics( Direct3D|\)|,|$| Family| P?[2-4]\d{3}\b)|Radeon HD [2-6]\d{3}|GeForce (\d{3}M?\b|[89]\d{3}|G(T|TS)? ?[1-5]\d{2}\b)|Mali-[4T]|Adreno[^\d]*[1-4]\d{2}\b|Direct3D9/i.test(name)) return 'old graphics chip';
  return '';
}

var Eco = window.Eco = { lite: false, still: false, why: '', at: '' };
var ask = (q.match(/[?&]view=(\w+)/) || [])[1] || '', place = (q.match(/[?&]at=([\w-]+)/) || [])[1] || '';
if (ask === 'light' || ask === 'full' || ask === 'auto' || ask === 'still') { if (save(ask) && saved() === ask) try { history.replaceState(null, '', location.pathname + location.hash); } catch (e) {} } else ask = saved();
if (ask !== 'full') { var low = ask === 'still' ? 'ran slowly here before' : apple ? '' : tired(); Eco.still = !!low; Eco.why = ask === 'light' ? 'chosen by hand' : ask === 'auto' ? 'ran slowly here before' : low || weak(); }
Eco.lite = !!Eco.why; Eco.at = place;
if (place && !/[?&](view|motion)=/.test(q)) try { history.replaceState(null, '', location.pathname + location.hash); } catch (e) {}
root.className += Eco.lite ? ' lite' : ' live'; // set before anything is drawn, so the first thing on screen is already the dark opening
function plain() { root.className = ''; var i = document.querySelector('.flat-only'); if (i) i.src = i.getAttribute('data-src'); } // a file did not arrive: show the page as simple text and pictures

/* Opens the other version at the same place on the page */
Eco.go = function (v, moving) {
  var at = '0', s = document.querySelectorAll('.shot, main > section:not(#model), footer'), t = document.querySelector('.track');
  if (!Eco.lite && t && t.getBoundingClientRect().bottom > innerHeight * 0.6) at = Math.round(8 * Math.min(1, Math.max(0, -t.getBoundingClientRect().top / Math.max(1, t.offsetHeight - innerHeight))));
  else if (Eco.deck && Eco.deck.step() >= 0) at = '' + Eco.deck.step();
  else for (var i = 0; i < s.length; i++) if (s[i].getBoundingClientRect().top <= innerHeight * 0.45) at = s[i].getAttribute('data-n') || 'part-' + i;
  if (/^part-/.test(at)) { var name = s[+at.slice(5)], all = document.querySelectorAll('main > section:not(#model), footer'); for (var k = 0; k < all.length; k++) if (all[k] === name) at = 'part-' + k; }
  location.replace(location.pathname + '?' + (v ? 'view=' + v + '&' : '') + 'at=' + at + (moving ? '&motion=on' : ''));
};
Eco.back = function (goTo) { // called once the page is laid out
  if (!Eco.at) return; var at = Eco.at; Eco.at = '';
  if (/^part-/.test(at)) { var e = document.querySelectorAll('main > section:not(#model), footer')[+at.slice(5)]; if (e) scrollTo(0, Math.round(e.getBoundingClientRect().top + pageYOffset)); } else if (+at) goTo(+at);
};
/* A phone or computer set to "reduce motion" gets a calm page, and a button to play the animations here anyway. The choice is kept on that device. */
var less = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches, play = false;
try { play = localStorage.getItem('ecogen-motion') === 'on'; } catch (e) {}
if (/[?&]motion=on/.test(q)) play = true;
Eco.calm = Eco.still || (less && !play); if (Eco.calm) root.className += ' calm';
Eco.motion = function (on) { var kept = false; try { if (on) localStorage.setItem('ecogen-motion', 'on'); else localStorage.removeItem('ecogen-motion'); kept = true; } catch (e) {} Eco.go(kept ? '' : ask, on && !kept); };
/* Phones can take the graphics memory away, for example while another app is open. If it does not come back, build the model again once, and after that show the pictures instead of a frozen model */
Eco.guard = function (c) { c.addEventListener('webglcontextlost', function () { var back = false; c.addEventListener('webglcontextrestored', function () { back = true; }, { once: true }); (function wait() { setTimeout(function () { if (back || left) return; if (document.hidden) return wait(); left = true; var again = false; try { again = sessionStorage.getItem('ecogen-again'); sessionStorage.setItem('ecogen-again', '1'); } catch (e) { again = true; } Eco.go(again ? 'auto' : ''); }, 3000); })(); }); };
/* Where the granule sits in the opening. On an upright screen it gets the space between the title and the words, whatever the phone.
   The picture that stands in while the model is built, the live model and the light version all use this, so they line up exactly.
   Gives pixels for one unit of the model, and the middle of the granule. */
Eco.seat = function () {
  var stage = document.querySelector('.stage'), box = document.querySelector('.opening') || stage, W = box.clientWidth, H = box.clientHeight, tall = W / H < 0.85, s = Math.min(H / 5.5, W / 6), y = H * 0.675;
  if (tall) {
    var top = function (e) { var v = 0; while (e && e !== box) { v += e.offsetTop; e = e.offsetParent; } return v; }, h = document.querySelector('.hero h1'), a = top(h) + h.offsetHeight + 8, b = top(document.querySelector('.hero-foot p')) - 12;
    if (b - a < H * 0.2) b = a + H * 0.2;
    s = Math.min((b - a) / 3.06, W / 3.75); y = (a + b) / 2;
  }
  box.style.setProperty('--gs', (s * 3.4).toFixed(2) + 'px'); box.style.setProperty('--gy', y.toFixed(2) + 'px');
  return { s: s, y: y, tall: tall };
};
Eco.sit = function () { // again whenever the title or the words change size, for example when their font arrives
  Eco.seat(); var o = new ResizeObserver(function () { if (root.className) Eco.seat(); });
  [document.querySelector('.stage'), document.querySelector('.hero h1'), document.querySelector('.hero-foot p')].forEach(function (e) { o.observe(e); });
};
/* Place the labels of the known and prove scene so that none covers a dot, another label or the words.
   Each item: e, the dot at x, y, its size w, h, lead (how far it starts left of the dot), gap, above, and the bottom it must stay over. */
Eco.labels = function (items, box) {
  var W = box.clientWidth, o = box.getBoundingClientRect(), hit = function (a, b, m) { return a.X < b.X + b.w + m && a.X + a.w + m > b.X && a.Y < b.Y + b.h + m && a.Y + a.h + m > b.Y; }, fit = function (v, a, b) { return Math.min(b, Math.max(a, v)); };
  var words = [].map.call(box.querySelectorAll('.half h2, .half p'), function (e) { var q = document.createRange(); q.selectNodeContents(e); var r = q.getBoundingClientRect(); return { X: r.left - o.left, Y: r.top - o.top, w: r.width, h: r.height }; });
  items.forEach(function (a) {
    a.X = fit(a.x - a.lead, 12, W - a.w - 12); a.low = a.bottom - a.h - 10; a.Y = a.above ? a.y - a.h - a.gap : Math.min(a.y + a.gap, a.low);
    if (a.above && words.some(function (t) { return hit(a, t, 4); })) { a.Y = a.y - a.h - 14; if (words.some(function (t) { return hit(a, t, 4); })) { a.above = false; a.Y = Math.min(a.y + 22, a.low); } }
  });
  items.forEach(function (a) { items.forEach(function (b) { // make room for a neighbour on the right: beside it, or else one above the other
    if (a === b || a.x > b.x || !hit(a, b, 6)) return;
    if (b.X - a.w - 8 >= 12 && b.X - 22 > a.x) a.X = b.X - a.w - 8; else if (a.above) a.Y = b.Y - a.h - 8; else { b.Y = b.low; a.Y = Math.min(a.Y, b.Y - a.h - 8); }
  }); });
  items.forEach(function (a) { items.forEach(function (b) { if (a !== b && b.x > a.x && hit(a, { X: b.x - 5, Y: b.y - 5, w: 10, h: 10 }, 6)) a.X = Math.max(12, Math.min(a.X, b.x - a.w - 13)); }); });
  items.forEach(function (a) { // the dot always stands clear of its own label, with a short line between them
    if (!a.above && a.Y < a.y + 18) a.y = a.Y - 18;
    a.e.setAttribute('data-dir', a.above ? 'above' : 'below'); var set = function (k, v) { a.e.style.setProperty(k, v.toFixed(1) + 'px'); };
    a.e.style.transform = 'translate(' + a.X.toFixed(1) + 'px,' + a.Y.toFixed(1) + 'px)'; set('--x', a.x - a.X); set('--y', a.y - a.Y); set('--len', a.above ? a.y - a.Y - a.h : a.Y - a.y);
  });
};
/* Follow a cursor or a finger over an element. Safari on iPhone ends its "pointer" messages as soon as it thinks a touch is a scroll,
   while "touch" messages keep coming. So a finger is followed by touch, and everything else by pointer.
   move(e): x and y on the screen, time, and whether it is a finger or has just arrived. leave(finger): gone or lifted. */
Eco.follow = function (el, move, leave) {
  var calm = { passive: true }, finger = function (first) { return function (e) { var t = e.touches[0]; if (t) move({ clientX: t.clientX, clientY: t.clientY, timeStamp: e.timeStamp, finger: true, first: first }); }; };
  var mouse = function (first) { return function (e) { if (e.pointerType !== 'touch') move({ clientX: e.clientX, clientY: e.clientY, timeStamp: e.timeStamp, finger: false, first: first }); }; };
  el.addEventListener('touchstart', finger(true), calm); el.addEventListener('touchmove', finger(false), calm);
  el.addEventListener('pointerdown', mouse(true), calm); el.addEventListener('pointermove', mouse(false), calm);
  if (!leave) return;
  ['touchend', 'touchcancel'].forEach(function (n) { el.addEventListener(n, function (e) { if (!e.touches.length) leave(true); }, calm); });
  el.addEventListener('pointerleave', function (e) { if (e.pointerType !== 'touch') leave(false); }, calm);
};
var left = false;
Eco.slow = function () { if (left || ask === 'full' || Eco.still || (apple && Eco.lite)) return; left = true; Eco.go(Eco.lite ? 'still' : 'auto'); };

/* If frames keep coming late, step down: from 3D to pictures, then from moving charts to still ones. The full version is left alone when it was chosen by hand. */
function watch() {
  if (ask === 'full' || Eco.still || (apple && Eco.lite)) return;
  var last = 0, gaps = [], late = 0, skip = apple ? 90 : 6, most = apple ? 12 : 5; // an iPhone gets time to settle, and a few hiccups are fine
  document.addEventListener('visibilitychange', function () { last = 0; gaps = []; late = 0; skip = apple ? 90 : 6; });
  requestAnimationFrame(function f(now) {
    if (document.hidden) last = 0;
    else {
      var gap = last ? now - last : 0; last = now;
      if (skip > 0) skip--;
      else if (gap) {
        late = gap > 180 ? late + 1 : 0; gaps.push(gap > 55 ? 1 : 0); if (gaps.length > 60) gaps.shift();
        if (late >= most || (!apple && gaps.length === 60 && gaps.reduce(function (a, b) { return a + b; }, 0) >= 45)) { Eco.slow(); return; }
      }
    }
    requestAnimationFrame(f);
  });
}

var load = function (f, then) { var s = document.createElement('script'); s.src = f; s.async = false; if (/three|gsap|scene|light|main/.test(f)) s.onerror = plain; if (then) s.onload = then; document.body.appendChild(s); };
var first = Eco.lite ? (Eco.still ? ['config.js', 'light.js', 'main.js', 'visuals.js'] : ['config.js', 'light.js', 'vendor/gsap.min.js', 'main.js', 'visuals.js']) : ['config.js', 'vendor/gsap.min.js', 'vendor/three.min.js', 'scene.js'];
if (!Eco.lite) first.forEach(function (f) { var l = document.createElement('link'); l.rel = 'preload'; l.as = 'script'; l.href = f; document.head.appendChild(l); });
if (/TV|Tizen|Web0S|BRAVIA|AFT[A-Z]|CrKey|Roku/i.test(navigator.userAgent)) root.className += ' tv'; // read from across a room
/* The model is built in short turns while the opening already shows; then the rest of the page comes to life */
function full() {
  var c = document.querySelector('#scene'), go = function () { load('main.js'); load('visuals.js', watch); lab(); };
  var opts = { small: innerWidth <= 800 || innerWidth / innerHeight < 0.85 || matchMedia('(pointer: coarse)').matches, calm: Eco.calm };
  if (window.LeafScene && window.gsap) LeafScene.prepare(c, opts).then(go, function () { Eco.go('auto'); });
  else if (window.gsap && ask !== 'auto') Eco.go('auto'); // a browser that cannot read the 3D code still gets the moving pictures
  else plain();
}
/* The lab scene further down is fetched and built only when the visitor comes within a few screens of it */
function lab() {
  var box = document.querySelector('.halves');
  new IntersectionObserver(function (es, io) { if (es.some(function (e) { return e.isIntersecting; })) { io.disconnect(); load('proof.js'); } }, { rootMargin: '300% 0px' }).observe(box);
}
document.addEventListener('DOMContentLoaded', function () {
  if (!Eco.lite) Eco.sit();
  var b = document.querySelectorAll('.swap');
  for (var i = 0; i < b.length; i++) { b[i].hidden = false; b[i].textContent = Eco.lite ? 'Switch to the full 3D version' : 'Slow computer? Use the light version'; b[i].onclick = function () { Eco.go(Eco.lite ? 'full' : 'light'); }; }
  var m = document.querySelectorAll('.play');
  for (i = 0; i < m.length; i++) if (less && !Eco.still && (Eco.calm || m[i].parentNode.nodeName === 'FOOTER')) { m[i].hidden = false; m[i].textContent = Eco.calm ? 'Play animations' : 'Turn animations off'; m[i].onclick = function () { Eco.motion(Eco.calm); }; }
  first.forEach(function (f, i) { load(f, i < first.length - 1 ? null : Eco.lite ? watch : full); });
});
})();
