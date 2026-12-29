/* Runs first and picks a version of the page before any 3D code loads:
   the full version with live 3D, or the light one (light.js), which shows pictures of the same models.
   Written in plain old JavaScript so that old browsers can read it. */
(function () {
'use strict';
var KEY = 'ecogen-version', DAY = 864e5, root = document.documentElement, q = location.search;
var save = function (v) { try { localStorage.setItem(KEY, v + ':' + Date.now()); return true; } catch (e) { return false; } };
var saved = function () { try { var s = (localStorage.getItem(KEY) || '').split(':'); return s[0] === 'auto' && Date.now() - s[1] > 7 * DAY ? '' : s[0]; } catch (e) { return ''; } }; // an automatic choice is tried again after a week

/* Why this computer should get the light version, or '' if it looks strong enough */
function weak() {
  var n = navigator, c, gl, name = '', info;
  if ((n.hardwareConcurrency && n.hardwareConcurrency <= 2) || (n.deviceMemory && n.deviceMemory <= 2)) return 'small processor or memory';
  if (n.connection && n.connection.saveData) return 'data saver';
  if (!window.IntersectionObserver || !window.ResizeObserver || !window.Promise) return 'old browser';
  try { c = document.createElement('canvas'); gl = c.getContext('webgl2', { failIfMajorPerformanceCaveat: true }); } catch (e) { gl = null; }
  if (!gl) return 'no graphics card';
  try { info = gl.getExtension('WEBGL_debug_renderer_info'); name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); } catch (e) {}
  var small = gl.getParameter(gl.MAX_TEXTURE_SIZE) < 8192, lose = gl.getExtension('WEBGL_lose_context'); if (lose) lose.loseContext();
  if (small || /swiftshader|llvmpipe|softpipe|software|basic render/i.test(name)) return 'no graphics card';
  // Graphics chips from about 2014 and before
  if (/GMA|Intel.*(4 Series|G4[1-5])|HD Graphics( Direct3D|\)|,|$| Family| P?[2-4]\d{3}\b)|Radeon HD [2-6]\d{3}|GeForce (\d{3}M?\b|[89]\d{3}|G(T|TS)? ?[1-5]\d{2}\b)|Mali-[4T]|Adreno[^\d]*[1-4]\d{2}\b|Direct3D9/i.test(name)) return 'old graphics chip';
  // A short sum: a few thousandths of a second on a normal computer
  var best = 1e9; for (var r = 0; r < 3; r++) { var t = performance.now(), x = r + 1; for (var i = 0; i < 600000; i++) x = (x * 16807 + i) % 2147483647; best = Math.min(best, performance.now() - t + (x < 0 ? 1 : 0)); }
  Eco.sum = best;
  return best > 18 ? 'slow processor' : '';
}

var Eco = window.Eco = { lite: false, why: '', at: '' };
var ask = (q.match(/[?&]view=(\w+)/) || [])[1] || '', place = (q.match(/[?&]at=([\w-]+)/) || [])[1] || '';
if (ask === 'light' || ask === 'full' || ask === 'auto') { if (save(ask) && saved() === ask) try { history.replaceState(null, '', location.pathname + location.hash); } catch (e) {} } else ask = saved();
if (ask !== 'full') Eco.why = ask === 'light' ? 'chosen by hand' : ask === 'auto' ? 'ran slowly here before' : weak();
Eco.lite = !!Eco.why; Eco.at = place;
root.className += Eco.lite ? ' lite' : ' live'; // set before anything is drawn, so the first thing on screen is already the dark opening
function plain() { root.className = ''; var i = document.querySelector('.flat-only'); if (i) i.src = i.getAttribute('data-src'); } // a file did not arrive: show the page as simple text and pictures

/* Opens the other version at the same place on the page */
Eco.go = function (v) {
  var at = '0', s = document.querySelectorAll('.shot, main > section:not(#model), footer'), t = document.querySelector('.track');
  if (!Eco.lite && t && t.getBoundingClientRect().bottom > innerHeight * 0.6) at = Math.round(8 * Math.min(1, Math.max(0, -t.getBoundingClientRect().top / Math.max(1, t.offsetHeight - innerHeight))));
  else for (var i = 0; i < s.length; i++) if (s[i].getBoundingClientRect().top <= innerHeight * 0.45) at = s[i].getAttribute('data-n') || 'part-' + i;
  if (/^part-/.test(at)) { var name = s[+at.slice(5)], all = document.querySelectorAll('main > section:not(#model), footer'); for (var k = 0; k < all.length; k++) if (all[k] === name) at = 'part-' + k; }
  location.replace(location.pathname + '?view=' + v + '&at=' + at);
};
Eco.back = function (goTo) { // called once the page is laid out
  if (!Eco.at) return; var at = Eco.at; Eco.at = '';
  if (/^part-/.test(at)) { var e = document.querySelectorAll('main > section:not(#model), footer')[+at.slice(5)]; if (e) scrollTo(0, Math.round(e.getBoundingClientRect().top + pageYOffset)); } else if (+at) goTo(+at);
};
Eco.slow = function () { if (!Eco.lite && ask !== 'full') { ask = 'full'; Eco.go('auto'); } };

/* While the full version runs: if frames keep coming late, move to the light version. A choice made by hand is left alone. */
function watch() {
  if (ask === 'full') return;
  var last = 0, gaps = [], late = 0, skip = 6;
  document.addEventListener('visibilitychange', function () { last = 0; gaps = []; late = 0; skip = 6; });
  requestAnimationFrame(function f(now) {
    if (document.hidden) last = 0;
    else {
      var gap = last ? now - last : 0; last = now;
      if (skip > 0) skip--;
      else if (gap) {
        late = gap > 180 ? late + 1 : 0; gaps.push(gap > 55 ? 1 : 0); if (gaps.length > 60) gaps.shift();
        if (late >= 5 || (gaps.length === 60 && gaps.reduce(function (a, b) { return a + b; }, 0) >= 45)) { Eco.slow(); return; }
      }
    }
    requestAnimationFrame(f);
  });
}

var files = Eco.lite ? ['config.js', 'light.js', 'main.js', 'visuals.js'] : ['config.js', 'vendor/three.min.js', 'vendor/gsap.min.js', 'scene.js', 'main.js', 'visuals.js', 'proof.js'];
if (!Eco.lite) files.forEach(function (f) { var l = document.createElement('link'); l.rel = 'preload'; l.as = 'script'; l.href = f; document.head.appendChild(l); });
document.addEventListener('DOMContentLoaded', function () {
  var b = document.querySelectorAll('.swap');
  for (var i = 0; i < b.length; i++) { b[i].hidden = false; b[i].textContent = Eco.lite ? 'Switch to the full 3D version' : 'Slow computer? Use the light version'; b[i].onclick = function () { Eco.go(Eco.lite ? 'full' : 'light'); }; }
  files.forEach(function (f, i) { var s = document.createElement('script'); s.src = f; s.async = false; if (/three|gsap|scene|light|main/.test(f)) s.onerror = plain; if (!Eco.lite && i === files.length - 1) s.onload = watch; document.body.appendChild(s); });
});
})();
