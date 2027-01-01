/* The light version: every step of the 3D model as a picture with its words and labels. The charts still move where the computer can manage it (main.js, visuals.js).
   The pictures in images/light/ are photographs of the same 3D scenes that the full version draws live. */
(function () {
'use strict';
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const upright = matchMedia('(max-width: 800px) and (max-aspect-ratio: 1/1), (max-aspect-ratio: 85/100)');
// Where each part sits in its picture, in percent: across, down. First the wide pictures, then the tall ones.
const SPOTS = [{
  1: { whole: [37.8, 54.3], core: [57.3, 45.6], micro: [66.3, 49.8], coat: [65.2, 75.2] },
  2: { sun: [94.5, 17.9], panels: [70.9, 60.3], intake: [67, 35.2], tank: [54.5, 41.1], silo: [55.4, 30.9], drums: [51.5, 63.5] },
  3: { panelsAt: [51.5, 50.6] }, 4: { intakeAt: [59.7, 62.3] }, 5: { tankAt: [53.8, 55.2] }, 6: { siloAt: [64.4, 45] }, 7: { drumsAt: [49.3, 51.6] },
  8: { leafAt: [44.1, 68.3], nox: [79.9, 25.6], grain: [58.2, 66], drop: [77.4, 57.7] }
}, {
  1: { whole: [27.2, 33.1], core: [56.4, 30.5], micro: [67.8, 32.8], coat: [66.1, 46.6] },
  2: { sun: [71.2, 5], panels: [58.7, 37.6], intake: [54.6, 24.7], tank: [40.5, 28], silo: [41.1, 22.3], drums: [37.6, 39.1] },
  3: { panelsAt: [27.6, 34.4] }, 4: { intakeAt: [40.1, 41.5] }, 5: { tankAt: [33, 36.9] }, 6: { siloAt: [46.4, 31.1] }, 7: { drumsAt: [25.7, 34.8] },
  8: { leafAt: [36.7, 45], nox: [63.4, 19.1], grain: [49.9, 43], drop: [65, 38.2] }
}];
// The split scene: across and down in percent, then how far the label sits from its line, in pixels
const HALVES = [
  { air: [21.1, 47.3, 22], food: [24.5, 91.9, 22], coat: [55.1, 40.6, 44], mix: [76.7, 84, 150], screen: [84.4, 64.6, 60], dose: [91.7, 90.9, 85] },
  { air: [3.2, 58.1, 1], food: [10.3, 89.3, 22], coat: [12.4, 55.7, 39], mix: [54.3, 83.4, 150], screen: [77.5, 71.6, 148], dose: [84.6, 88.7, 156] }
];
const deck = !Eco.calm, track = $('.track'); // deck: the steps are a slideshow that plays as you scroll. Without motion they stand below each other.
const NS = 'http://www.w3.org/2000/svg', stage = $('.stage'), shots = [];
const picture = n => {
  const p = document.createElement('picture'), s = document.createElement('source'), i = new Image(); p.className = 'pic';
  s.media = upright.media; const arm = () => { s.srcset = `images/light/${n ? `step-${n}` : 'granule'}-tall.webp`; i.src = `images/light/step-${n}.webp`; }; if (n && deck) p.arm = arm; else arm(); if (n) i.loading = 'lazy'; i.decoding = 'async'; i.alt = ''; i.width = 1600; i.height = 900; p.append(s, i); return p;
};

const open = document.createElement('div'); open.className = 'shot opening'; open.dataset.n = 0; const glow = document.createElement('i'); glow.className = 'glow'; open.append(picture(0), glow, $('.hero'), $('.hero-foot'));
// The spotlight: a soft shade with a hole in it, moved by cursor, finger, or the left and right keys of a remote
{
  let x = 0.5, y = 0.6, asked = 0;
  const show = () => { asked = 0; glow.style.transform = `translate(${((x - 0.5) * 50).toFixed(2)}%,${((y - 0.5) * 50).toFixed(2)}%)`; glow.style.opacity = 1; };
  const aim = (a, b) => { x = clamp(a, 0, 1); y = clamp(b, 0, 1); if (!asked) asked = requestAnimationFrame(show); };
  const at = e => { const r = open.getBoundingClientRect(); aim((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height); };
  Eco.follow(open, at);
  addEventListener('keydown', e => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d && scrollY < innerHeight * 0.5) aim(x + d * 0.12, y); });
}
const rows = [open];
for (let n = 1; n <= 8; n++) {
  const e = document.createElement('div'), pic = picture(n), lines = document.createElementNS(NS, 'svg'), step = $(`.step[data-at="${n}"]`), calls = $$(`.call[data-on="${n}"]`), tags = $$(`.tag[data-on="${n}"]`);
  e.className = 'shot'; e.dataset.n = n; lines.setAttribute('class', 'lines'); lines.setAttribute('aria-hidden', 'true');
  const names = document.createElement('div'); names.className = 'tags'; names.setAttribute('aria-hidden', 'true'); names.append(...tags);
  if (deck) { const view = document.createElement('div'); view.className = 'view'; view.append(pic, lines, names); e.append(view, step, ...calls); } else e.append(pic, lines, names, step, ...calls); rows.push(e); shots.push({ n, e, pic, lines, boxes: [step, ...calls].filter(b => b.dataset.mark), tags });
}
stage.textContent = ''; stage.append(...rows); document.documentElement.classList.add('laid'); Eco.sit();
if (deck) {
  document.documentElement.classList.add('deck');
  for (let n = 0; n < 9; n++) { const i = document.createElement('i'); i.className = 'stop'; i.style.top = n * 60 + 'vh'; i.style.top = n * 60 + 'svh'; track.append(i); }
  const room = () => (track.offsetHeight - stage.offsetHeight) / 8;
  let at = -1;
  // Pictures are fetched one step ahead
  const get = n => { const p = rows[n] && rows[n].querySelector('picture'); if (!p || !p.arm) return; p.arm(); p.arm = null; };
  const show = n => { if (n === at) return; at = n; rows.forEach((e, i) => { e.classList.toggle('on', i === n); e.classList.toggle('past', i < n); }); get(n); setTimeout(get, 300, n + 1); setTimeout(get, 300, n - 1); };
  let free = false;
  const look = () => {
    const y = scrollY - track.offsetTop, out = y >= 8 * room() - 2; show(clamp(Math.round(y / room()), 0, 8));
    if (out !== free) document.documentElement.style.scrollSnapType = (free = out) ? 'none' : ''; // the last step is done: scroll on freely
  };
  addEventListener('scroll', look, { passive: true }); look();
  // The page itself glides to the nearest step (scroll-snap in styles.css)
  Eco.deck = { step: () => scrollY <= track.offsetTop + 8 * room() + 2 ? at : -1, go: n => { scrollTo({ top: Math.round(track.offsetTop + n * room()), behavior: 'instant' }); show(n); } };
  // One click of a mouse wheel, one trackpad swipe or one key is one step, in every browser. Fingers use the page's own snapping.
  const end = () => track.offsetTop + 8 * room(); let last = 0, recent = 0, way = 0, till = 0;
  const move = d => { const n = at + d; if (n >= 0 && n <= 8) { till = performance.now() + 520; Eco.deck.go(n); } };
  addEventListener('wheel', e => {
    if (e.ctrlKey || e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY) || !e.deltaY) return;
    const now = performance.now(), size = Math.abs(e.deltaMode ? e.deltaY * 40 : e.deltaY), dir = Math.sign(e.deltaY), gap = now - last, fresh = gap > 140 || size > recent * 1.35 + 6 || dir !== way, same = size >= 60 && size === recent;
    recent = gap > 140 || dir !== way ? size : Math.max(recent * 0.94, size); last = now; way = dir;
    if (now < till) { e.preventDefault(); return; }
    if (scrollY > end() + 2) { if (dir < 0 && scrollY - size < end()) { e.preventDefault(); till = now + 520; Eco.deck.go(8); } return; }
    if (at === 8 && dir > 0) { if (!fresh && !same && now - till < 700) e.preventDefault(); return; }
    e.preventDefault(); if (fresh || same) move(dir);
  }, { passive: false });
  addEventListener('keydown', e => {
    const d = { PageDown: 1, ArrowDown: 1, PageUp: -1, ArrowUp: -1, ' ': e.shiftKey ? -1 : 1 }[e.key];
    if (!d || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || (e.key === ' ' && e.target.closest('button,a')) || scrollY > end() + 2 || (d > 0 && at === 8)) return;
    e.preventDefault(); if (performance.now() > till) move(d);
  });
}
if (Eco.still) $('.coins').closest('figure').querySelectorAll('small').forEach(s => { s.textContent = s.textContent.replace('flipping coins', 'faded coins'); });
$$('img[data-light]').forEach(i => { i.src = i.dataset.light; });

const halves = $('.halves'); halves.classList.add('photo'); halves.querySelector('canvas').remove();
// The lamp on the lab bench and the sunlight on the leaf: a pool of light over the picture that swings by itself until a cursor or finger takes it
if (deck) halves.querySelectorAll('.half').forEach(half => {
  const pool = document.createElement('i'); pool.className = 'pool'; half.prepend(pool); let asked = 0, x = 0, y = 0, rest = 0;
  const show = () => { asked = 0; pool.style.transform = `translate(${x.toFixed(1)}%,${y.toFixed(1)}%)`; };
  Eco.follow(half, e => { clearTimeout(rest); pool.classList.add('led'); const r = half.getBoundingClientRect(); x = (clamp((e.clientX - r.left) / r.width, 0, 1) - 0.5) * 50; y = (clamp((e.clientY - r.top) / r.height, 0.64, 0.9) - 0.5) * 50; if (!asked) asked = requestAnimationFrame(show); },
    () => { clearTimeout(rest); rest = setTimeout(() => { pool.classList.remove('led'); pool.style.transform = ''; }, 6000); });
});
function place() {
  const tall = +upright.matches;
  // Read every size first and write afterwards, so the browser lays the page out once
  const seen = shots.map(s => ({ s, w: s.pic.offsetWidth, h: s.pic.offsetHeight, W: s.e.offsetWidth, ox: deck ? s.pic.parentNode.offsetLeft : 0, oy: deck ? s.pic.parentNode.offsetTop : 0, B: !tall && (b => ({ x: b.offsetLeft, y: b.offsetTop - b.offsetHeight / 2, w: b.offsetWidth, h: b.offsetHeight }))(s.e.querySelector('.step')), boxes: s.boxes.map(b => ({ b, x: b.offsetLeft, y: b.offsetTop - (tall ? 0 : b.offsetHeight / 2), w: b.offsetWidth, h: b.offsetHeight })), tags: s.tags.map(t => ({ t, w: t.offsetWidth, h: t.offsetHeight })) }));
  const chips = $$('.chip').map(e => { const half = halves.querySelectorAll('.half')[e.dataset.half]; const CW = halves.offsetWidth, H = tall ? CW * 800 / 412 : halves.offsetHeight; return { e, w: e.offsetWidth, h: e.offsetHeight, H, y0: tall ? half.offsetTop + half.offsetHeight - H : 0 }; }), CW = halves.offsetWidth; // tall pictures stand on the bottom edge
  for (const { s, w, h, W, ox, oy, B, boxes, tags } of seen) { // ox, oy: how far the picture sticks out of the screen in the slideshow
    const at = m => { const [x, y] = SPOTS[tall][s.n][m]; return [x / 100 * w, y / 100 * h]; };
    s.lines.textContent = '';
    for (const { b, x: sx, y: sy, w: bw, h: bh } of boxes) {
      const bx = sx - ox, by = sy - oy + (deck && tall ? 6 : 0);
      if (!bw || (tall && b.classList.contains('call'))) continue;
      const [x, y] = at(b.dataset.mark), right = b.classList.contains('call'), mid = by + bh / 2, ax = clamp(x, bx + 24, bx + bw - 24);
      const p = document.createElementNS(NS, 'path'), c = document.createElementNS(NS, 'circle');
      const bend = Math.min(30, Math.abs(right ? bx - x : x - bx - bw) / 2);
      p.setAttribute('d', tall ? `M${ax} ${by}V${by - 22}L${x} ${y}` : right ? `M${bx} ${mid}H${bx - bend}L${x} ${y}` : `M${bx + bw} ${mid}H${bx + bw + bend}L${x} ${y}`);
      c.setAttribute('cx', x); c.setAttribute('cy', y); c.setAttribute('r', 5); s.lines.append(p, c);
    }
    for (const { t, w: tw, h: th } of tags) {
      const dir = (tall && t.dataset.pside) || t.dataset.side || 'above', [x, y] = at(t.dataset.mark), tx = dir === 'left' ? x - tw - 44 : x, over = Math.max(innerHeight < 560 && t.dataset.mark === 'grain' ? 34 : 0, tx + tw + 12 - (W - ox)) + Math.min(0, tx - (12 - ox));
      t.dataset.dir = dir; t.style.setProperty('--shift', over + 'px');
      const ty = Math.max(dir === 'above' ? y - th - 40 : dir === 'below' ? y + 40 : y - th / 2, deck ? (innerHeight < 560 ? 66 : 74) - oy : -1e4);
      t.style.transform = `translate(${(tx - over).toFixed(1)}px,${ty.toFixed(1)}px)`;
      t.style.visibility = B && tx - over + ox < B.x + B.w + 4 && ty + oy < B.y + B.h && ty + oy + th > B.y ? 'hidden' : ''; // never half behind the text box
    }
  }
  Eco.labels(chips.map(({ e, w, h, y0, H }) => {
    const [px, py, lead] = HALVES[tall][e.dataset.at], d = e.dataset;
    return { e, w, h, x: px / 100 * CW, y: y0 + py / 100 * H, lead, gap: +(tall && d.pgap || d.gap), above: (d.side || (d.side = d.dir)) === 'above', bottom: y0 + H };
  }), halves);
}
place();
let wide = innerWidth, was = upright.matches; addEventListener('resize', () => { if (innerWidth !== wide || !upright.matches || !was) { wide = innerWidth; was = upright.matches; place(); } }); // a turning phone can report its width and height one after the other
if (document.fonts) document.fonts.ready.then(place);
})();
