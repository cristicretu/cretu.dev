/* The row. One number, `pos`, says how far along you are; every size and place on the page follows from it. */
import { plain, reading } from '@/scripts/proto-read';
type Work = { title: string; says: string; where: string; people: string[]; link: string; still: string; r: number; tone: string; dark: boolean } | null;
type Item = { el: HTMLElement; box: HTMLElement; n: number; r: number; on: boolean; w: number; h: number; c: number; x: number; k: number; o: number; shown: boolean; near: boolean; cg: number; tg: number; video: HTMLVideoElement | null; cap: HTMLElement; tick: HTMLElement; stop: HTMLElement };

const works: Work[] = JSON.parse(document.getElementById('works')!.textContent!);
const $ = <T extends HTMLElement>(s: string, from: ParentNode = document) => from.querySelector<T>(s)!;
const page = $('.page'), row = $('.row'), track = $('.track'), stage = $('.stage'), strip = $('.strip'), hint = $('.hint');
const view = $('.view'), big = $('.big'), img = $<HTMLImageElement>('img', big), shade = $('.shade', view);
const read = $('.read'), sheet = $('.sheet');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const ticks = document.querySelectorAll<HTMLElement>('.tick'), stops = document.querySelectorAll<HTMLElement>('.stop');
const items: Item[] = [...document.querySelectorAll<HTMLElement>('.item')].map((el, n) => ({
  el, n, box: $('.pic, .leaf', el), r: Number(el.dataset.r ?? 0), on: true, w: 0, h: 0, c: 0, x: 0, k: 1, o: 1, shown: true, near: false, cg: -2, tg: -2,
  video: el.querySelector('video'), cap: $('.cap', el), tick: ticks[n], stop: stops[n],
}));

/* ---- Measuring ---- */
let list = items, W = 0, H = 0, pad = 56, gap = 40, low = 0.58, reach = 380, max = 0, pos = 0, mid = 0;
function measure() {
  W = row.clientWidth; H = row.clientHeight;
  const small = W <= 760, tall = clamp(small ? innerHeight * 0.5 : innerHeight * 0.6, 200, Math.min(680, H - 76));
  pad = small ? 22 : 56; gap = small ? 18 : 40; low = calm.matches ? 0.85 : small ? 0.78 : 0.58; reach = small ? W * 0.8 : 380;
  mid = Math.max(tall / 2 + 12, H / 2 - 14);
  for (const i of items) {
    if (i.r) { i.w = Math.min(tall * i.r, W * (small ? 0.887 : 0.62)); i.h = i.w / i.r; }
    else { i.h = tall; i.w = Math.min(tall * 0.78, W * 0.76); i.el.style.setProperty('--fit', String(i.w / (small ? 390 : 640))); }
    i.el.style.width = `${i.w}px`; i.el.style.height = `${i.h}px`;
  }
  strip.style.setProperty('--step', `${clamp((W - 24 - 9 * (strip.children.length - 2)) / items.length, 5, 11)}px`);
  arrange();
}
/** Where each piece's middle sits when all of them are small. */
function arrange() {
  list = items.filter((i) => i.on);
  let at = 0;
  list.forEach((i, k) => { const half = (i.w * low) / 2; if (k) at += half; i.c = at; at += half + gap; i.stop.style.left = `${i.c}px`; });
  for (const i of items) i.stop.hidden = !i.on;
  max = list[list.length - 1].c;
  track.style.width = `${W + max}px`;
}
/** The point on screen where things are largest. Starts at the first piece, moves to the middle, ends at the last. */
function focus(s: number) {
  const a = Math.max(0, W / 2 - pad - list[0].w / 2), b = Math.max(0, W / 2 - pad - list[list.length - 1].w / 2);
  const f = a ? clamp(1 - Math.max(0, s) / (a * 3), 0, 1) : 0, l = b ? clamp(1 - Math.max(0, max - s) / (b * 3), 0, 1) : 0;
  return W / 2 - a * f * f + b * l * l;
}
const near = (i: Item, s: number) => { const d = Math.abs(i.c - s) / reach; return d >= 1 ? 0 : Math.cos((d * Math.PI) / 2) ** 2; };
/** Screen position of every piece's middle for a given `pos`; growing pieces push the others aside. */
function lay(s: number) {
  const F = focus(s); let before = 0, under = 0;
  const grown = list.map((i) => { const g = near(i, s), extra = i.w * (1 - low) * g, b = i.w * low; under += extra * clamp((s - i.c + b / 2) / b, 0, 1); const x = F + i.c - s + before + extra / 2; before += extra; return { g, x }; });
  for (const p of grown) p.x -= under;
  return grown;
}

/* ---- Drawing ---- */
let blend = 1, blendFrom: { x: number; k: number; o: number }[] = [], here = 0, idle = 0;
const smooth = (t: number) => 1 - (1 - t) ** 4;
function draw() {
  const at = lay(pos), t = smooth(blend);
  let best = -1;
  for (const i of items) { if (!i.on) { i.o = blend < 1 ? blendFrom[i.n].o * Math.max(0, 1 - blend * 3) : 0; } }
  list.forEach((i, k) => {
    i.x = at[k].x; i.k = low + (1 - low) * at[k].g; i.o = 1;
    if (blend < 1) { const f = blendFrom[i.n]; i.o = f.o + (1 - f.o) * Math.min(1, blend * 2); if (f.o) { i.x = f.x + (i.x - f.x) * t; i.k = f.k + (i.k - f.k) * t; } }
    if (at[k].g > best) { best = at[k].g; here = i.n; }
  });
  for (const i of items) {
    const g = i.on ? (i.k - low) / (1 - low) : 0, half = (i.w * i.k) / 2, seen = i.o > 0 && i.x + half > -80 && i.x - half < W + 80;
    if (seen !== i.shown) { i.shown = seen; if (!seen) i.el.style.transform = 'translate3d(-200vw, 0, 0)'; } // parked, not hidden: visibility is inherited, so toggling it restyles a whole essay
    if (seen !== i.near) { i.near = seen; i.el.classList.toggle('near', seen); } // only what's on screen gets a layer of its own
    if (seen) {
      i.el.style.transform = `translate3d(${(i.x - i.w / 2).toFixed(2)}px, ${(mid - i.h / 2).toFixed(2)}px, 0) scale(${i.k.toFixed(4)})`;
      i.el.style.opacity = i.o === 1 ? '' : i.o.toFixed(3);
      const cg = clamp((g - 0.55) / 0.4, 0, 1);
      if (cg !== i.cg) { i.cg = cg; i.cap.style.opacity = cg.toFixed(3); }
    }
    const tg = i.on ? near(i, pos) : -1; // most ticks don't change from one frame to the next
    if (tg !== i.tg) {
      i.tg = tg;
      i.tick.style.transform = i.on ? `scaleY(${(1 + 0.5 * tg).toFixed(3)})` : 'scaleY(0.35)';
      i.tick.style.opacity = i.on ? (0.3 + 0.7 * tg ** 3).toFixed(3) : '0.2';
    }
  }
  clearTimeout(idle); idle = window.setTimeout(rested, 140);
}
function rested() {
  // Without a layer, pictures and text are drawn again at their exact size.
  for (const i of items) if (i.near) { i.near = false; i.el.classList.remove('near'); }
  const i = items[here];
  strip.setAttribute('aria-valuenow', String(i.n + 1)); strip.setAttribute('aria-valuetext', i.el.getAttribute('aria-label') ?? $('.over', i.el).getAttribute('aria-label')!);
  play();
}

/* ---- Clips: only the piece in focus plays ---- */
const saving = () => calm.matches || (navigator as { connection?: { saveData?: boolean } }).connection?.saveData;
function start(v: HTMLVideoElement) {
  if (saving()) return;
  if (!v.src) { v.src = v.dataset.src!; v.addEventListener('playing', () => v.classList.add('on')); }
  v.play().catch(() => {});
}
function play() {
  if (!view.hidden) return;
  const busy = !read.hidden;
  for (const i of items) if (i.video) { if (!busy && i.n === here && i.on) start(i.video); else if (!i.video.paused) i.video.pause(); }
}

/* ---- Moving ---- */
let raf = 0, step: ((now: number) => boolean) | null = null, last = 0, wrote = NaN;
function run(fn: (now: number) => boolean) { step = fn; row.classList.add('drive'); if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); } }
function tick(now: number) {
  raf = 0;
  const more = step?.(now) ?? false; last = now;
  put();
  if (more) raf = requestAnimationFrame(tick); else { step = null; if (!held) row.classList.remove('drive'); }
}
function put() { row.scrollLeft = pos; wrote = row.scrollLeft; draw(); }
function halt() { step = null; if (raf) cancelAnimationFrame(raf); raf = 0; }
/** Settles on `to`, carrying on at speed `v` (px/s), without overshooting much or ever feeling timed. */
function glide(to: number, v = 0, stiff = 10.5) {
  to = clamp(to, 0, max);
  if (calm.matches) { halt(); pos = to; put(); return; }
  const a = pos - to, b = v + stiff * a, t0 = performance.now();
  run((now) => { const t = Math.max(0, now - t0) / 1000, e = Math.exp(-stiff * t); pos = to + (a + b * t) * e; if (Math.abs(pos - to) < 0.5 && t > 0.1) { pos = to; return false; } return true; });
}
const closest = (s: number) => list.reduce((a, b) => (Math.abs(b.c - s) < Math.abs(a.c - s) ? b : a));
const settle = (v = 0) => glide(closest(pos + v / 9).c, v);
function go(n: number) { const i = items[n]; if (i?.on) { halt(); pos = i.c; put(); } }
const nextTo = (n: number, d: number) => { const k = list.findIndex((i) => i.n === n); return list[clamp(k + d, 0, list.length - 1)]?.n ?? n; };

row.addEventListener('scroll', () => {
  if (Math.abs(row.scrollLeft - wrote) < 1.5) return; // ours
  if (step || held) return;
  pos = row.scrollLeft; wrote = NaN; draw();
}, { passive: true });

/* Wheels and trackpads. Up and down also moves the row, since the page itself has nowhere to go. */
let goal = 0, rolling = false, quiet = 0;
row.addEventListener('wheel', (e) => {
  if (e.ctrlKey) return;
  const down = Math.abs(e.deltaY) > Math.abs(e.deltaX), d = (down ? e.deltaY : e.deltaX) * (e.deltaMode ? 32 : 1);
  if (down) e.preventDefault();
  if (down && Math.abs(d) >= 50) { // a wheel with notches: roll between them
    goal = clamp((rolling ? goal : pos) + d * 1.6, 0, max);
    if (!rolling) { rolling = true; run((now) => { pos += (goal - pos) * (1 - Math.exp(-(now - last) / 70)); if (Math.abs(goal - pos) < 0.5) { rolling = false; return false; } return true; }); }
  } else {
    if (step) { halt(); rolling = false; row.classList.remove('drive'); }
    if (down) { pos = clamp(pos + d, 0, max); put(); }
  }
  clearTimeout(quiet); quiet = window.setTimeout(() => { rolling = false; settle(); }, 170);
}, { passive: false });

/* Grab and throw, with the mouse. Fingers get the browser's own scrolling. */
let held = false, id = -1, x0 = 0, y0 = 0, grip: Item | null = null, off = 0, trail: [number, number][] = [], moved = false;
row.addEventListener('pointerdown', (e) => {
  moved = false;
  if (e.pointerType !== 'mouse' || e.button || id >= 0) return;
  id = e.pointerId; x0 = e.clientX; y0 = e.clientY; trail = [[e.timeStamp, pos]];
  if (step) { halt(); rolling = false; moved = true; }
  clearTimeout(quiet);
  grip = list.reduce((a, b) => (Math.abs(b.x - x0) < Math.abs(a.x - x0) ? b : a));
  off = (x0 - grip.x) / grip.k;
});
addEventListener('pointermove', (e) => {
  if (e.pointerId !== id || !grip) return;
  if (!held) { if (Math.abs(e.clientX - x0) < 5) return; held = moved = true; row.setPointerCapture(id); row.classList.add('held', 'drive'); }
  // Keep the same spot of the same piece under the pointer, even as it changes size.
  const k = list.indexOf(grip), spot = (s: number) => { const p = lay(s)[k]; return p.x + off * (low + (1 - low) * p.g); };
  let a = -400, b = max + 400;
  for (let n = 0; n < 18; n++) { const m = (a + b) / 2; if (spot(m) > e.clientX) a = m; else b = m; }
  const s = (a + b) / 2, over = s < 0 ? s : s > max ? s - max : 0;
  pos = s - over + over * 0.35; put();
  trail.push([e.timeStamp, pos]); while (trail.length > 2 && e.timeStamp - trail[0][0] > 90) trail.shift();
});
function letGo(e: PointerEvent) {
  if (e.pointerId !== id) return;
  id = -1;
  if (held) {
    held = false; row.classList.remove('held');
    const [t, p] = trail[0], dt = e.timeStamp - t, v = dt > 0 && dt < 160 ? clamp(((pos - p) / dt) * 1000, -6000, 6000) : 0;
    // A throw always gets at least to the next piece.
    let to = closest(pos + v / 4.5); const now = closest(p);
    if (Math.abs(v) > 250 && to === now) to = items[nextTo(now.n, Math.sign(v))];
    glide(to.c, v, 7);
  } else if (moved) settle();
}
addEventListener('pointerup', letGo); addEventListener('pointercancel', letGo);
row.addEventListener('click', (e) => { if (moved && e.detail) { e.preventDefault(); e.stopImmediatePropagation(); moved = false; } }, true);

/* The strip: press or drag to travel. */
const spots = () => items.map((i) => { const r = i.tick.getBoundingClientRect(); return r.left + r.width / 2; });
let sid = -1, places: number[] = [], sx = 0, slid = false;
function along(x: number) { // between two ticks is between two pieces
  const l = list.map((i) => ({ x: places[i.n], c: i.c })); if (x <= l[0].x) return 0; if (x >= l[l.length - 1].x) return max;
  const k = l.findIndex((p) => p.x >= x), a = l[k - 1], b = l[k]; return a.c + ((x - a.x) / (b.x - a.x)) * (b.c - a.c);
}
strip.addEventListener('pointerdown', (e) => { if (sid >= 0 || e.button) return; sid = e.pointerId; strip.setPointerCapture(sid); places = spots(); sx = e.clientX; slid = false; clearTimeout(quiet); rolling = false; hint.classList.remove('on'); });
strip.addEventListener('pointermove', (e) => {
  if (e.pointerId === sid) {
    if (!slid && Math.abs(e.clientX - sx) < 4) return;
    goal = along(e.clientX);
    if (!slid || !step) { slid = true; run((now) => { pos += (goal - pos) * (1 - Math.exp(-(now - last) / 60)); return sid >= 0 || Math.abs(goal - pos) > 0.5; }); }
  } else if (e.pointerType === 'mouse' && sid < 0) {
    if (!places.length) places = spots();
    const i = list.reduce((a, b) => (Math.abs(places[b.n] - e.clientX) < Math.abs(places[a.n] - e.clientX) ? b : a)), s = strip.getBoundingClientRect();
    const name = i.el.querySelector('.cap .med')!.textContent!; if (hint.textContent !== name) hint.textContent = name;
    hint.style.transform = `translateX(${places[i.n] - s.left}px) translateX(-50%)`; hint.classList.add('on');
  }
});
const lift = (e: PointerEvent) => { if (e.pointerId !== sid) return; sid = -1; if (e.type === 'pointercancel') return settle(); glide(slid ? closest(goal).c : closest(along(e.clientX)).c); };
strip.addEventListener('pointerup', lift); strip.addEventListener('pointercancel', lift);
strip.addEventListener('pointerleave', () => hint.classList.remove('on'));

/* ---- Show all, work or writing: what stays moves over, what goes fades ---- */
for (const b of document.querySelectorAll<HTMLElement>('[data-pick]')) b.addEventListener('click', (e) => {
  const only = b.dataset.pick!, was = here;
  halt(); rolling = false; clearTimeout(quiet);
  blendFrom = items.map((i) => ({ x: i.x, k: i.k, o: i.on ? 1 : 0 }));
  for (const i of items) { i.on = only === 'all' || (only === 'work') === !!i.r; i.el.inert = !i.on; }
  arrange();
  pos = list.reduce((a, c) => (Math.abs(c.n - was) < Math.abs(a.n - was) ? c : a)).c;
  document.querySelectorAll('[data-pick]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
  if (calm.matches || !(e as MouseEvent).detail) { blend = 1; put(); return; }
  blend = 0; const t0 = performance.now();
  run((now) => { blend = clamp((now - t0) / 520, 0, 1); return blend < 1; });
});

/* ---- Opening a project ---- */
let at = -1, timer = 0;
const box = { x: 0, y: 0, w: 0, h: 0 };
/** Where the picture rests when open: as large as fits beside (or above) its caption. */
function place(r: number) {
  const small = innerWidth <= 760, a = small ? 22 : 304, b = innerWidth - (small ? 22 : 56), c = small ? 68 : 80, d = innerHeight - (small ? 250 : 72);
  const w = Math.min(b - a, (d - c) * r), h = w / r;
  Object.assign(box, { w, h, x: a + (b - a - w) / 2, y: c + (d - c - h) / (small ? 3 : 2) });
  view.style.setProperty('--under', `${box.y + h + 20}px`);
  big.style.left = `${box.x}px`; big.style.top = `${box.y}px`; big.style.width = `${w}px`; big.style.height = `${h}px`;
}
/** The transform that puts the open picture exactly over its place in the row. */
function home(n: number) { const r = items[n].box.getBoundingClientRect(); return `translate(${r.left - box.x}px, ${r.top - box.y}px) scale(${r.width / box.w}, ${r.height / box.h})`; }
/** The clip itself moves into the open picture and back, so it never restarts. */
function carry(to: HTMLElement, v: HTMLVideoElement | null, on: boolean) { if (!v) return; to.append(v); if (on) start(v); }
function fill(n: number) {
  const w = works[n]!;
  if (at >= 0) { items[at].el.classList.remove('out'); carry(items[at].box, items[at].video, false); }
  at = n; items[n].el.classList.add('out');
  img.src = w.still; carry(big, items[n].video, true);
  view.style.setProperty('--bg', w.tone); view.style.colorScheme = w.dark ? 'dark' : 'light';
  $('[data-title]').textContent = w.title; $('[data-says]').textContent = w.says; $('[data-where]').textContent = w.where;
  $('[data-people]').replaceChildren(...w.people.map((p) => Object.assign(document.createElement('span'), { textContent: p })));
  const a = $<HTMLAnchorElement>('[data-link]'); a.href = w.link; a.parentElement!.hidden = !w.link;
  place(w.r);
}
function open(n: number, instant: boolean) {
  clearTimeout(timer); clearTimeout(quiet);
  view.classList.toggle('now', instant); view.hidden = false; page.inert = true;
  for (const i of items) if (i.n !== n) i.video?.pause();
  fill(n);
  if (!instant) { view.classList.add('held'); big.style.transform = home(n); void big.offsetWidth; view.classList.remove('held'); }
  big.style.transform = ''; view.classList.add('on');
  $('.close', view).focus({ preventScroll: true });
}
function close(instant = false) {
  if (at < 0 || !view.classList.contains('on')) return;
  const n = at;
  view.classList.toggle('now', instant); view.classList.remove('on', 'held');
  shade.style.opacity = ''; big.style.transform = home(n); page.inert = false;
  items[n].el.focus({ preventScroll: true });
  clearTimeout(timer);
  timer = window.setTimeout(() => { carry(items[n].box, items[n].video, false); view.hidden = true; items[n].el.classList.remove('out'); at = -1; if (here !== n) glide(items[n].c); else play(); }, instant || calm.matches ? 0 : 460);
}
stage.addEventListener('click', (e) => {
  const b = (e.target as Element).closest<HTMLElement>('.work');
  if (b) { halt(); row.classList.remove('drive'); open(Number(b.dataset.n), e.detail === 0); } // from the keyboard it just opens
});
$('.close', view).addEventListener('click', (e) => close(e.detail === 0));
shade.addEventListener('click', () => close());

/* Pull the open picture anywhere to put it back; a quick flick is enough. */
let px = 0, py = 0, dx = 0, dy = 0, t0 = 0, pid = -1;
big.addEventListener('pointerdown', (e) => { if (pid >= 0 || e.button) return; pid = e.pointerId; big.setPointerCapture(pid); px = e.clientX; py = e.clientY; dx = dy = 0; t0 = e.timeStamp; });
big.addEventListener('pointermove', (e) => {
  if (e.pointerId !== pid) return;
  dx = e.clientX - px; dy = e.clientY - py;
  const far = Math.hypot(dx, dy); if (far < 4) return;
  view.classList.remove('now'); view.classList.add('held');
  const s = 1 - Math.min(0.25, far / 1600);
  big.style.transform = `translate(${dx + (box.w * (1 - s)) / 2}px, ${dy + (box.h * (1 - s)) / 2}px) scale(${s})`;
  shade.style.opacity = String(1 - Math.min(0.5, far / 700));
});
const drop = (e: PointerEvent) => {
  if (e.pointerId !== pid) return;
  pid = -1;
  const far = Math.hypot(dx, dy);
  if (!view.classList.contains('held')) return;
  view.classList.remove('held');
  if (e.type === 'pointerup' && (far > 110 || far / Math.max(1, e.timeStamp - t0) > 0.35)) return close();
  shade.style.opacity = ''; big.style.transform = '';
};
big.addEventListener('pointerup', drop); big.addEventListener('pointercancel', drop);

/* ---- Opening an essay: the page in the row grows into the page you read ---- */
let from: HTMLElement | null = null, later = 0;
const leaf = (a: HTMLElement) => a.closest<HTMLElement>('.item')!;
function rest(a: HTMLElement) {
  const l = $('.leaf', leaf(a)), t = l.getBoundingClientRect(), s = t.width / sheet.offsetWidth;
  sheet.style.transform = `translate(${t.left - sheet.offsetLeft}px, ${t.top}px) scale(${s})`;
  sheet.style.clipPath = `inset(0 0 ${Math.max(0, sheet.offsetHeight - t.height / s)}px 0 round ${(12 * t.width) / l.offsetWidth / s}px)`;
}
const full = () => { sheet.style.transform = ''; sheet.style.clipPath = ''; };
const book = reading((a, html, { instant }) => {
  clearTimeout(later); clearTimeout(quiet); halt(); row.classList.remove('drive');
  if (from) leaf(from).classList.remove('out'); from = a;
  $('[data-text]', read).innerHTML = html;
  read.classList.toggle('now', instant);
  if (instant) go(Number(leaf(a).dataset.n));
  read.hidden = false; page.inert = true; sheet.scrollTop = 0;
  for (const i of items) i.video?.pause();
  if (!instant) { read.classList.add('held'); rest(a); void sheet.offsetWidth; read.classList.remove('held'); }
  leaf(a).classList.add('out'); full(); read.classList.add('on');
  sheet.focus({ preventScroll: true });
}, ({ instant }) => {
  const a = from!;
  read.classList.toggle('now', instant); sheet.scrollTop = 0; rest(a); read.classList.remove('on');
  page.inert = false; a.focus({ preventScroll: true });
  clearTimeout(later);
  later = window.setTimeout(() => { read.hidden = true; full(); leaf(a).classList.remove('out'); from = null; const n = Number(leaf(a).dataset.n); if (here !== n) glide(items[n].c); else play(); }, instant || calm.matches ? 0 : 460);
});
stage.addEventListener('click', (e) => {
  const a = (e.target as Element).closest<HTMLAnchorElement>('a[data-essay]');
  if (a && plain(e)) { e.preventDefault(); book.open(a, e.detail === 0); }
});
$('.close', read).addEventListener('click', (e) => book.close(e.detail === 0));
$('.shade', read).addEventListener('click', () => book.close(false));

/* ---- Keyboard: always straight there ---- */
addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === 'Escape') { book.close(true); close(true); return; }
  const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
  if (view.classList.contains('on')) {
    let n = at; if (!d) return;
    do { const m = nextTo(n, d); if (m === n) return; n = m; } while (!works[n]);
    e.preventDefault(); view.classList.add('now'); go(n); fill(n); big.style.transform = '';
  } else if (read.hidden) {
    const n = d ? nextTo(here, d) : e.key === 'Home' ? list[0].n : e.key === 'End' ? list[list.length - 1].n : -1;
    if (n >= 0) { e.preventDefault(); go(n); if (document.activeElement?.closest('.item')) (items[n].r ? items[n].el : $('.over', items[n].el)).focus({ preventScroll: true }); }
  }
});
stage.addEventListener('focusin', (e) => { const el = e.target as HTMLElement; if (el.matches(':focus-visible') && read.hidden && view.hidden) { const n = Number(el.closest<HTMLElement>('.item')!.dataset.n); if (n !== here) go(n); } });

addEventListener('resize', () => { const n = here; halt(); measure(); places = []; pos = (items[n].on ? items[n] : list[0]).c; put(); if (at >= 0) place(works[at]!.r); });
measure(); pos = Math.min(row.scrollLeft, max); put();
if (!location.hash && pos < 2) stage.classList.add('arrive');
stage.classList.add('ready');
