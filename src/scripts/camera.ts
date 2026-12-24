/* One camera over everything. `pos` is how far along the row it is, `z` how far in (0 all of it, 1 the row),
   `o` how far one piece is opened. Every place and size on the page follows from those. */
import { drawn, plain, reading } from '@/scripts/proto-read';
type Work = { title: string; says: string; where: string; people: string[]; link: string; tone: string; dark: boolean; cover?: string | null; href?: string; slug?: string };
type Spot = { x: number; y: number; k: number };
type Item = { el: HTMLElement; box: HTMLElement; mini: HTMLElement | null; cap: HTMLElement; tick: HTMLElement; video: HTMLVideoElement | null; n: number; r: number; on: boolean; w: number; h: number; c: number; wall: Spot; x: number; y: number; k: number; a: number; from: Spot & { a: number }; wait: number; shown: boolean; near: boolean; sharp: boolean; ia: number; ca: number; ta: number };
type Spring = { x: number; v: number; to: number; w: number; d: number };

const $ = <T extends HTMLElement>(s: string, from: ParentNode = document) => from.querySelector<T>(s)!;
const all = <T extends HTMLElement>(s: string, from: ParentNode = document) => [...from.querySelectorAll<T>(s)];
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const soft = (t: number) => { t = clamp(t); return t * t * (3 - 2 * t); };
/** States live in data attributes. Tailwind's typography rules look at the classes of every ancestor, so changing a class up here would restyle all the text below it. */
const flag = (e: Element, name: string, on = true) => { e.toggleAttribute(`data-${name}`, on); };
const has = (e: Element, name: string) => e.hasAttribute(`data-${name}`);
const calm = matchMedia('(prefers-reduced-motion: reduce)');

const works: Work[] = JSON.parse($('#works').textContent!);
const row = $('.row'), track = $('.track'), stage = $('.stage'), veil = $('.veil'), tone = $('.tone'), top = $('.top'), links = $('.links'), foot = $('.foot'), strip = $('.strip'), back = $('.back'), hint = $('.hint'), kinds = $('.kinds');
const view = $('.view'), read = $('.read'), sheet = $('.sheet');
const ticks = all('.tick'), whens = all('.when');
const spot = (): Spot => ({ x: 0, y: 0, k: 1 });
let only = kinds.dataset.only || '';
const items: Item[] = all('.item').map((el, n) => { const r = Number(el.dataset.r ?? 0); return { el, n, box: $('.pic, .leaf', el), mini: el.querySelector<HTMLElement>('.mini'), cap: el.querySelector<HTMLElement>(':scope > .cap')!, tick: ticks[n], video: el.querySelector('video'), r, on: !only || (only === 'work') === !!r, w: 0, h: 0, c: 0, wall: spot(), x: 0, y: 0, k: 1, a: 1, from: { ...spot(), a: 1 }, wait: 0, shown: true, near: false, sharp: false, ia: 1, ca: -1, ta: -1 }; });

/* ---- Measuring ---- */
let list = items, W = 0, H = 0, small = false, pad = 56, gap = 40, max = 0, mid = 0, pitch = 500, pos = 0, curPage = 720;
function measure() {
  W = row.clientWidth; H = row.clientHeight; small = W <= 760;
  pad = small ? 22 : 56; gap = small ? 16 : 36;
  const nextPage = small ? W : 720;
  if (nextPage !== curPage) { curPage = nextPage; document.documentElement.style.setProperty('--page', String(nextPage)); }
  strip.style.setProperty('--step', `${clamp((W - 24 - 9 * (strip.children.length - 1)) / items.length, 5, 11)}px`);
  const a = top.getBoundingClientRect().bottom, b = (small ? links : foot).getBoundingClientRect().top;
  const tall = clamp(H * (small ? 0.46 : 0.54), 180, Math.min(640, b - a - 60));
  mid = (a + b) / 2 - 8;
  for (const i of items) {
    if (i.r) { i.w = Math.min(tall * i.r, W * (small ? 0.86 : 0.64)); i.h = i.w / i.r; }
    else { i.h = tall; i.w = Math.min(tall * 0.78, W * 0.76); if (i.mini) i.mini.style.transform = `scale(${i.w / curPage})`; }
    i.el.style.width = `${i.w}px`; i.el.style.height = `${i.h}px`;
  }
  arrange(a, b);
}
let areaTop = 0, areaEnd = 0;
function arrange(a = areaTop, b = areaEnd) {
  areaTop = a; areaEnd = b;
  list = items.filter((i) => i.on);
  let at = 0; for (const i of list) { i.c = at + i.w / 2; at += i.w + gap; }
  pitch = at / list.length; max = Math.max(0, at - gap - (W - 2 * pad)); track.style.width = `${W + max}px`;
  /* All of it at once: lines of equal height, as large as will fit, a year where each one begins. */
  const between = small ? 7 : 14, over = small ? 20 : 30, wide = W - 2 * pad, ratio = (i: Item) => (i.r || 0.78);
  const lines = (h: number) => { const l: Item[][] = [[]]; let x = 0; for (const i of list) { const w = h * ratio(i); if (x && x + w > wide) { l.push([]); x = 0; } l[l.length - 1].push(i); x += w + between; } return l; };
  let lo = 20, hi = small ? 130 : 230; for (let n = 0; n < 16; n++) { const h = (lo + hi) / 2; if (lines(h).length * (h + over) <= b - a - (small ? 12 : 26)) lo = h; else hi = h; }
  const l = lines(lo), all = l.length * (lo + over); let y = a + (small ? 10 : 16) + Math.max(0, (b - a - (small ? 12 : 26) - all) / 2) + over;
  const seen = new Set<string>(); for (const w of whens) w.dataset.x = '';
  for (const line of l) {
    let x = pad; for (const i of line) {
      const w = lo * ratio(i); i.wall = { x: x + w / 2, y: y + lo / 2, k: w / i.w };
      const when = whens.reduce((p, q) => (Number(q.dataset.from) <= i.n ? q : p)); if (!seen.has(when.dataset.from!)) { seen.add(when.dataset.from!); when.dataset.x = String(x); when.style.transform = `translate(${x}px, ${y - 19}px)`; }
      x += w + between;
    }
    y += lo + over;
  }
}
/** Which point of the screen counts as "here": left at the start, the middle in between, right at the end. */
const eye = () => mix(pad + 80, W - pad - 80, max ? clamp(pos / max) : 0);
const posFor = (i: Item) => clamp(pad + i.c - W / 2, 0, max);

/* ---- Springs ---- */
const spring = (x: number, w: number, d = 1): Spring => ({ x, v: 0, to: x, w, d });
const z = spring(1, 11, 0.86), o = spring(0, 12, 0.88), u = spring(0, 13, 0.55), shy = spring(0, 30, 1), pull = { x: 0, y: 0, vx: 0, vy: 0, tx: 0, ty: 0, w: 12, d: 0.88 };
let q = 1;
function step(s: Spring, dt: number) { for (let left = dt; left > 0; left -= 0.004) { const h = Math.min(left, 0.004); s.v += (-s.w * s.w * (s.x - s.to) - 2 * s.d * s.w * s.v) * h; s.x += s.v * h; } }
const still = (s: Spring, e = 0.001) => Math.abs(s.x - s.to) < e && Math.abs(s.v) < e * 12;
const send = (s: Spring, to: number, w: number, d: number, now = false) => { s.to = to; s.w = w; s.d = d; if (now || calm.matches) { s.x = to; s.v = 0; } wake(); };

/* ---- Drawing ---- */
let open = -1, blend = 0, grip: Item | null = null, away = false, lit = 0;
const box = { x: 0, y: 0, w: 0, h: 0 };
function draw(now: number) {
  const Z = z.x, O = Math.max(-0.06, o.x), middle = W / 2, flat = Math.abs(Z - 1) < 0.0005;
  const hold = grip && held ? middle + (pad + grip.c - pos - middle) * q : middle, lag = (clamp(u.x / 4200, -1, 1) * gap * 0.75) / pitch;
  // One zoom for everything: sizes go by proportion, places follow, and neighbours can never run into each other.
  const far = list[list.length >> 1].wall.k, e = Math.abs(q - far) < 0.01 ? Z : (far ** (1 - Z) * q ** Z - far) / (q - far);
  for (const i of list) {
    let x = middle + (pad + i.c - pos - middle) * q; x += lag * Math.min(W, Math.abs(x - hold));
    i.x = x; i.y = mid; i.k = q; i.a = 1;
    if (!flat) { i.x = mix(i.wall.x, x, e); i.y = mix(i.wall.y, mid, e); i.k = mix(i.wall.k, q, e); }
  }
  if (blend) { // after choosing work or writing: a ripple outwards
    let busy = false;
    for (const i of items) {
      const t = clamp((now - blend - i.wait) / 460), e = 1 - (1 - t) ** 4; if (t < 1) busy = true;
      if (!i.on) { i.x = i.from.x; i.y = i.from.y; i.k = i.from.k * (1 - 0.12 * e); i.a = i.from.a * (1 - clamp(t * 2.4)); }
      else if (i.from.a) { i.x = mix(i.from.x, i.x, e); i.y = mix(i.from.y, i.y, e); i.k = mix(i.from.k, i.k, e); }
      else { i.a = clamp(t * 2); i.k *= 0.9 + 0.1 * e; }
    }
    if (!busy) blend = 0;
  }
  if (open >= 0) {
    const f = items[open], fx = f.x, fy = f.y, S = box.w / (f.w * f.k), s = S ** O, e = Math.abs(S - 1) < 0.02 ? O : (s - 1) / (S - 1);
    const less = 1 - 0.2 * shy.x, dx = (box.x + box.w / 2 - fx) * e, dy = (box.y + box.h / 2 - fy) * e, rest = 1 - clamp(O * 2.4);
    for (const i of list) { i.x = fx + (i.x - fx) * s + dx; i.y = fy + (i.y - fy) * s + dy; i.k *= s; if (i !== f) i.a *= rest; }
    // Held, it stays with your fingers and only gets smaller. It heads home once you let go.
    f.x = W / 2 + (f.x - W / 2) * less + pull.x; f.y = H / 2 + (f.y - H / 2) * less + pull.y; f.k *= less;
    tone.style.opacity = clamp(O * 1.25 - 0.3 * shy.x).toFixed(3);
    if (essay) { // the page you read sits exactly on its tile, all the way
      const k = (f.w * f.k) / sheetW, cut = Math.max(0, (1 - clamp(O)) * (sheetH - box.h));
      sheet.style.transform = `translate(${(f.x - (f.w * f.k) / 2 - sheetX).toFixed(2)}px, ${(f.y - (f.h * f.k) / 2 - sheetY).toFixed(2)}px) scale(${k.toFixed(4)})`;
      sheet.style.clipPath = O > 0.999 && shy.x < 0.001 ? '' : `inset(0 0 ${cut.toFixed(1)}px 0 round 22px)`;
      sheet.style.opacity = scrolled ? clamp(O * 1.7).toFixed(3) : '';
    }
  }
  const cap = clamp((Z - 0.75) * 4) * clamp((q - 0.72) / 0.2) * (1 - clamp(O * 4));
  let best = 1e9; const at = eye();
  for (const i of items) {
    const half = (i.w * i.k) / 2, seen = (i.on || !!blend) && i.a > 0 && i.x + half > -40 && i.x - half < W + 40;
    if (seen !== i.shown) { i.shown = seen; if (!seen) i.el.style.transform = 'translate3d(-200vw, 0, 0)'; } // parked, not hidden: visibility is inherited, so toggling it restyles a whole essay
    if (seen !== i.near) layer(i, seen);
    if (seen) {
      i.el.style.transform = `translate3d(${(i.x - i.w / 2).toFixed(2)}px, ${(i.y - i.h / 2).toFixed(2)}px, 0) scale(${i.k.toFixed(4)})`;
      const ia = i.a >= 1 ? 1 : i.a;
      if (ia !== i.ia) { i.ia = ia; i.el.style.opacity = ia >= 1 ? '' : ia.toFixed(3); }
      if (cap !== i.ca) { i.ca = cap; i.cap.style.opacity = cap.toFixed(3); }
      const d = Math.abs(i.x - at); if (i.on && d < best) { best = d; if (o.to === 0) lit = i.n; }
    }
    // The ticks of whatever is on screen are lit, so the strip is a map of where you are.
    const ta = i.on ? (seen ? clamp((Math.min(W, i.x + half) - Math.max(0, i.x - half)) / Math.max(1, half * 2)) : 0) : -1;
    if (ta !== i.ta) { i.ta = ta; i.tick.style.opacity = ta < 0 ? '0.15' : (0.28 + 0.72 * ta).toFixed(3); i.tick.style.transform = ta < 0 ? 'scaleY(0.35)' : `scaleY(${(1 + 0.25 * ta).toFixed(3)})`; }
  }
  const w = clamp(1 - Z * 3) * (1 - clamp(O * 4)) * (blend ? 0 : 1);
  if (w !== whenA) { whenA = w; for (const e of whens) e.style.opacity = e.dataset.x ? w.toFixed(3) : '0'; }
  const gone = O > 0.12 && o.to > 0.1; if (gone !== away) { away = gone; for (const e of [top, links, foot]) flag(e, 'away', away); }
}
let whenA = -1;
/** Only what's on screen gets a layer of its own. Set directly: a class would make the browser recheck the whole essay inside. */
function layer(i: Item, on: boolean) { i.near = on; i.el.style.willChange = i.cap.style.willChange = on ? 'transform, opacity' : ''; }

/* ---- The loop: runs only while something moves ---- */
let raf = 0, last = 0, before = 0, wrote = NaN, move: ((dt: number) => boolean) | null = null, vel = 0, lastX = 0;
function wake() { if (!raf) { last = performance.now(); before = pos; raf = requestAnimationFrame(frame); } }
function frame(now: number) {
  raf = 0;
  const dt = clamp((now - last) / 1000, 0.001, 0.034); last = now;
  if (held) { vel = mix(vel, -(px - lastX) / dt / q, 0.45); lastX = px; }
  else { if (move && !move(dt)) move = null; vel = mix(vel, (pos - before) / dt, 0.6); }
  const free = z.x > 0.98 && o.to === 0 && !calm.matches;
  // Going fast pulls the camera back so you see where you're headed; slowing down brings it in again.
  const aim = free ? 1 - 0.46 * soft((Math.abs(vel) - 1100) / 4600) : 1;
  q += (aim - q) * (1 - Math.exp(-dt / (aim < q ? 0.13 : 0.24))); if (Math.abs(q - 1) < 0.0008 && aim === 1) q = 1;
  if (held) drag();
  u.to = free ? clamp(vel, -4200, 4200) : 0; step(u, dt); if (calm.matches) u.x = 0;
  step(z, dt); step(o, dt); step(shy, dt); if (still(shy)) { shy.x = shy.to; shy.v = 0; }
  if (still(z)) { z.x = z.to; z.v = 0; } if (still(o)) { o.x = o.to; o.v = 0; }
  if (pid < 0 && !finger && (pull.x || pull.y || tug)) for (const a of ['x', 'y'] as const) { const s: Spring = { x: pull[a], v: pull[`v${a}`], to: tug ? pull[`t${a}`] : 0, w: tug ? 32 : pull.w, d: tug ? 1 : pull.d }; step(s, dt); pull[a] = !tug && still(s, 0.2) ? 0 : s.x; pull[`v${a}`] = pull[a] ? s.v : 0; }
  if (move || held) { row.scrollLeft = pos; wrote = row.scrollLeft; }
  draw(now);
  const busy = move || held || sid >= 0 || pid >= 0 || blend || q !== 1 || Math.abs(pos - before) > 0.05 || Math.abs(vel) > 4 || !still(u, 3) || z.x !== z.to || o.x !== o.to || shy.x !== shy.to || pull.x || pull.y || tug || finger || hush;
  before = pos;
  if (o.x === 0 && o.to === 0 && open >= 0 && !gesture) shut();
  if (busy) raf = requestAnimationFrame(frame); else rested();
}
function rested() {
  vel = 0; u.x = u.v = 0;
  for (const i of items) if (i.near) layer(i, false); // without a layer everything is drawn again at its exact size
  if (z.to === 1) for (const i of items) if (i.shown) sharpen(i);
  const i = items[lit]; strip.setAttribute('aria-valuenow', String(i.n + 1)); strip.setAttribute('aria-valuetext', name(i));
  play(); if (z.to === 0 && !hush) point();
}
const name = (i: Item) => i.cap.querySelector('.med')!.textContent!;
/** The small pictures are enough from far away; the real ones load once you're near. */
function sharpen(i: Item) {
  if (i.sharp) return;
  let left = 0;
  for (const m of all<HTMLImageElement>('img[data-src]', i.el)) {
    if (m.offsetWidth) { m.src = m.dataset.src!; m.removeAttribute('data-src'); }
    else left++;
  }
  if (!left) i.sharp = true;
}
function play() {
  const quiet = calm.matches || (navigator as { connection?: { saveData?: boolean } }).connection?.saveData;
  for (const i of items) {
    const v = i.video; if (!v) continue;
    if (!quiet && read.hidden && i.on && (open >= 0 ? i.n === open : z.to === 1 && i.x > -i.w * 0.2 && i.x < W + i.w * 0.2)) {
      if (!v.src) { v.src = v.dataset.clip!; v.addEventListener('playing', () => v.classList.add('on')); }
      if (v.paused) v.play().catch(() => {});
    } else if (!v.paused) v.pause();
  }
}

/* ---- Along the row ---- */
const glide = (to: number, w = 9) => { const s = spring(pos, w); s.v = clamp(vel, -5000, 5000); s.to = clamp(to, 0, max); if (calm.matches) { move = null; jump(s.to); return; } move = (dt) => { step(s, dt); pos = s.x; return !still(s, 0.3); }; wake(); };
const jump = (to: number) => { move = null; pos = clamp(to, 0, max); row.scrollLeft = pos; wrote = row.scrollLeft; before = pos; vel = 0; wake(); };
function coast(v: number) { // friction, and a soft return if you threw it past the end
  move = (dt) => {
    if (pos < 0 || pos > max) { const s: Spring = { x: pos, v, to: pos < 0 ? 0 : max, w: 13, d: 1 }; step(s, dt); pos = s.x; v = s.v; if (still(s, 0.4)) { pos = s.to; return false; } return true; }
    pos += v * dt; v *= Math.exp(-dt * 2.5); return Math.abs(v) > 12;
  }; wake();
}
/** A mouse wheel: each notch moves the goal, and the row follows it in one smooth movement. */
const roller = spring(0, 13), rolling = (dt: number) => { step(roller, dt); pos = roller.x; return !still(roller, 0.3); };
function travel(d: number) {
  if (move !== rolling) { roller.x = roller.to = pos; roller.v = clamp(vel, -5000, 5000); }
  roller.to = clamp(roller.to + Math.sign(d) * Math.max(48, Math.abs(d) * 1.5), 0, max);
  if (calm.matches) jump(roller.to); else { move = rolling; wake(); }
}
row.addEventListener('scroll', () => { if (Math.abs(row.scrollLeft - wrote) < 1.5 || held || move) return; pos = row.scrollLeft; wrote = NaN; wake(); }, { passive: true });

let held = false, id = -1, px = 0, x0 = 0, off = 0, moved = false;
function drag() { const p = pad + grip!.c + off - W / 2 - (px - W / 2) / q; pos = p < 0 ? p * 0.35 : p > max ? max + (p - max) * 0.35 : p; }
const at = (x: number, y: number) => list.reduce((a, b) => { const d = (i: Item) => Math.hypot(Math.max(0, Math.abs(i.x - x) - (i.w * i.k) / 2), Math.max(0, Math.abs(i.y - y) - (i.h * i.k) / 2)); return d(b) < d(a) ? b : a; });

/* ---- In and out ---- */
let gesture: { from: 0 | 1 | 2; n: number; d: number } | null = null, locked = false, quiet = 0;
function begin(x: number, y: number) { move = null; gesture = { from: o.to ? 2 : (z.to as 0 | 1), n: at(x, y).n, d: 0 }; if (gesture.from === 0) jump(posFor(items[gesture.n])); }
function zoom(d: number) {
  const g = gesture; if (!g) return; g.d = clamp(d, g.from === 0 ? -0.08 : -1, g.from === 2 ? 0.06 : 1);
  if (g.from === 0) { const k = g.d; z.to = k; z.w = 30; z.d = 1; }
  else if (g.from === 2) { o.to = 1 + g.d; o.w = 30; o.d = 1; flag(view, 'on', g.d > -0.05); }
  else if (g.d <= 0) { z.to = 1 + g.d; z.w = 30; z.d = 1; if (open >= 0) { o.to = 0; } }
  else { z.to = 1; if (open !== g.n) show(g.n); o.to = g.d; o.w = 30; o.d = 1; }
  wake();
}
function finish() {
  const g = gesture; gesture = null; if (!g) return;
  const go = Math.abs(g.d) > 0.1 ? Math.sign(g.d) : 0;
  if (g.from === 2) { if (go < 0) close(); else { send(o, 1, 12, 0.88); flag(view, 'on'); } }
  else if (g.from === 1 && go > 0) { if (items[g.n].r) enter(g.n); else book.open($<HTMLAnchorElement>('.over', items[g.n].el), false); }
  else { if (open >= 0) send(o, 0, 12, 0.9); level(g.from === 0 ? (go > 0 ? 1 : 0) : go < 0 ? 0 : 1); }
}
function level(to: 0 | 1, now = false) {
  send(z, to, to ? 9.5 : 10.5, 0.9, now); flag(row, 'wall', !to);
  row.style.overflowX = to ? '' : 'hidden'; hint.classList.remove('on');
}
/** Empty space zooms out, and from the wall back in to what's nearest. A press that only cut the intro short does nothing more. */
let early = false;
back.addEventListener('click', (e) => { if (early || o.to) return; if (z.to === 0) jump(e.detail ? posFor(at(e.clientX, e.clientY)) : pos); level(z.to ? 0 : 1); });

/** A wheel with notches, or a trackpad? Told once, by how a movement starts: wheels count in lines, in steps of 120,
    or (on a Mac) in fractions of a line that a trackpad never sends. */
let notched = false, rolled = -1e4;
function wheeled(e: WheelEvent) {
  const line = e.deltaY * 1638.4, w = (e as { wheelDeltaY?: number }).wheelDeltaY ?? 0, scaled = (w * devicePixelRatio) / 120; // Windows shrinks the step with the display's scaling
  return !!e.deltaMode || (!e.deltaX && ((!!w && w % 120 === 0) || (!!w && Math.abs(w + 3 * e.deltaY) > 1 && Math.abs(scaled - Math.round(scaled)) < 0.02) || ((e.deltaY * 8) % 1 !== 0 && Math.abs(line - Math.round(line)) < 0.01)));
}
addEventListener('wheel', (e) => {
  if (e.timeStamp - rolled > 250) notched = wheeled(e); rolled = e.timeStamp;
  if (essay && o.to) { readWheel(e); return; }
  const pinch = e.ctrlKey, up = pinch || Math.abs(e.deltaY) > Math.abs(e.deltaX), unit = e.deltaMode ? 32 : 1; skip();
  if (up || o.to || z.to === 0) e.preventDefault();
  if (!up) {
    if (z.to !== 1 || o.to) return;
    move = null; if (!row.contains(e.target as Node)) { e.preventDefault(); jump(pos + e.deltaX * unit); } // over the strip or the sentence
    return;
  }
  clearTimeout(quiet); quiet = window.setTimeout(calmed, notched ? 260 : 120);
  if (locked || pid >= 0 || held) return;
  if (notched && !pinch) { // a wheel can't go sideways, so it travels; from the wall it goes in, and it puts an open project back
    if (o.to) { tug = true; pull.tx = pull.vx = pull.vy = 0; pull.ty = -Math.sign(e.deltaY) * 150; flag(view, 'now', false); toss(); }
    else if (z.to === 1) travel(e.deltaY * unit);
    else if (e.deltaY > 0) { begin(e.clientX, e.clientY); gesture = null; level(1); locked = true; }
    return;
  }
  if (o.to && !pinch && !gesture) { swipe(e.deltaY * unit, 130); return; }
  if (!gesture) begin(e.clientX, e.clientY);
  zoom(gesture!.d + ((pinch ? -e.deltaY * 3.6 : e.deltaY) * unit) / 420);
  if (gesture && Math.abs(gesture.d) >= 1) { locked = true; finish(); }
}, { passive: false });

/* Mouse: grab and throw. Fingers: sideways is the browser's own scrolling, up and down or a pinch zooms. */
const fingers = new Map<number, { x: number; y: number }>(); let span = 0, start = { x: 0, y: 0 }, up = false;
const apart = () => { const [a, b] = [...fingers.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
let down = false, downX = 0, downY = 0;
row.addEventListener('pointerdown', (e) => {
  early = !!hush; skip(); moved = false;
  if (e.pointerType !== 'mouse') {
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); move = null;
    if (fingers.size === 1) { start = { x: e.clientX, y: e.clientY }; up = false; }
    if (fingers.size === 2) { span = apart(); const [a, b] = [...fingers.values()]; if (!gesture) begin((a.x + b.x) / 2, (a.y + b.y) / 2); up = false; }
    return;
  }
  if (e.button || e.ctrlKey) return; down = true; downX = e.clientX; downY = e.clientY;
  if (id >= 0 || z.to !== 1 || o.to) return;
  id = e.pointerId; px = lastX = x0 = e.clientX; if (move) { move = null; moved = Math.abs(vel) > 60; }
  grip = at(e.clientX, mid); off = (x0 - grip.x) / q;
});
addEventListener('pointermove', (e) => {
  const f = fingers.get(e.pointerId);
  if (f) {
    f.x = e.clientX; f.y = e.clientY; if (pid >= 0) return; // pulling an open picture
    if (fingers.size === 2 && gesture) { moved = true; zoom(Math.log2(apart() / span)); }
    else if (fingers.size === 1) {
      const dx = f.x - start.x, dy = f.y - start.y;
      if (!up && Math.abs(dy) > 9 && Math.abs(dy) > Math.abs(dx) * 1.2) { up = moved = true; begin(start.x, start.y); }
      if (up) zoom(-dy / 280);
    }
    return;
  }
  if (down && !(e.buttons & 1)) { release(e); return; } // the button came up somewhere we couldn't see
  if (down && Math.hypot(e.clientX - downX, e.clientY - downY) > 5) moved = true; // a drag is never a click, whichever way it goes
  if (e.pointerId !== id || !grip) return;
  if (!held) { if (Math.abs(e.clientX - x0) < 4) return; held = moved = true; row.setPointerCapture(id); flag(row, 'held'); lastX = px; }
  px = e.clientX; wake();
});
function release(e: PointerEvent) {
  if (fingers.delete(e.pointerId)) { if (!fingers.size || !up) { if (gesture) finish(); up = false; } return; }
  if (e.pointerType !== 'touch') down = false;
  if (e.pointerId !== id) return;
  id = -1; if (!held) return;
  held = false; flag(row, 'held', false);
  coast(clamp(Math.abs(vel) < 60 ? 0 : vel * 1.15, -9000, 9000));
}
addEventListener('pointerup', release); addEventListener('pointercancel', release);
row.addEventListener('click', (e) => { if (moved && e.detail) { e.preventDefault(); e.stopImmediatePropagation(); } moved = false; }, true);

/* The strip: press or drag to travel. */
let sid = -1, places: number[] = [], sx = 0, slid = false, goal = 0;
const spots = () => { places = ticks.map((t) => { const r = t.getBoundingClientRect(); return r.left + r.width / 2; }); };
const under = (x: number) => list.reduce((a, b) => (Math.abs(places[b.n] - x) < Math.abs(places[a.n] - x) ? b : a));
function along(x: number) {
  if (x <= places[list[0].n]) return 0; if (x >= places[list[list.length - 1].n]) return max;
  const k = list.findIndex((i) => places[i.n] >= x), a = list[k - 1], b = list[k]; return clamp(pad + mix(a.c, b.c, (x - places[a.n]) / (places[b.n] - places[a.n])) - W / 2, 0, max);
}
strip.addEventListener('pointerdown', (e) => { skip(); if (sid >= 0 || e.button || e.ctrlKey) return; sid = e.pointerId; strip.setPointerCapture(sid); spots(); sx = e.clientX; slid = false; hint.classList.remove('on'); if (z.to === 0) { jump(along(e.clientX)); level(1); } });
strip.addEventListener('pointermove', (e) => {
  if (e.pointerId === sid) {
    if (e.pointerType === 'mouse' && !(e.buttons & 1)) { lift(e); return; }
    if (!slid && Math.abs(e.clientX - sx) < 4) return;
    goal = along(e.clientX);
    if (!slid) { slid = true; move = (dt) => { pos += (goal - pos) * (1 - Math.exp(-dt / 0.07)); return sid >= 0 || Math.abs(goal - pos) > 0.4; }; }
    wake();
  } else if (e.pointerType === 'mouse' && sid < 0) { if (!places.length) spots(); const i = under(e.clientX); tell(i, places[i.n], strip.getBoundingClientRect().top - 14); }
});
const lift = (e: PointerEvent) => { if (e.pointerId !== sid) return; sid = -1; if (!slid && e.type === 'pointerup') glide(posFor(under(e.clientX)), 7.5); };
strip.addEventListener('pointerup', lift); strip.addEventListener('pointercancel', lift);
strip.addEventListener('pointerleave', () => hint.classList.remove('on'));
function tell(i: Item, x: number, y: number) { const t = name(i); if (hint.textContent !== t) hint.textContent = t; const half = hint.offsetWidth / 2; hint.style.transform = `translate(${clamp(x, half + 8, W - half - 8)}px, ${y}px) translateX(-50%)`; hint.classList.add('on'); }
/* On the wall the pointer names what it's on, also when the wall arrives under a mouse that isn't moving. */
let mouse: { x: number; y: number } | null = null;
addEventListener('pointermove', (e) => { mouse = e.pointerType === 'mouse' ? { x: e.clientX, y: e.clientY } : null; }, { passive: true });
document.documentElement.addEventListener('pointerleave', () => { mouse = null; });
function point() {
  if (!mouse || z.to || z.x > 0.05 || o.to) return;
  const el = document.elementFromPoint(mouse.x, mouse.y)?.closest<HTMLElement>('.item');
  if (el) { const i = items[Number(el.dataset.n)]; tell(i, i.x, i.y + (i.h * i.k) / 2 + 10); } else hint.classList.remove('on');
}
stage.addEventListener('pointerover', (e) => { if (e.pointerType === 'mouse') { mouse = { x: e.clientX, y: e.clientY }; point(); } });
stage.addEventListener('dragstart', (e) => e.preventDefault());
stage.addEventListener('pointerleave', () => hint.classList.remove('on'));

/* ---- The sentence: press a kind to see only those, press it again for everything ---- */
for (const b of all('.kind')) {
  b.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse' && !only) stage.dataset.show = b.dataset.kind; });
  b.addEventListener('pointerleave', () => { delete stage.dataset.show; });
  b.addEventListener('click', (e) => {
    skip(); delete stage.dataset.show; only = only === b.dataset.kind ? '' : b.dataset.kind!; kinds.dataset.only = only;
    if (named() < 0) { history.replaceState(history.state, '', home()); titled(); }
    for (const k of all('.kind')) k.setAttribute('aria-pressed', String(k.dataset.kind === only));
    const was = lit, wasX = items[was].x, start = pos < 1;
    for (const i of items) { i.from = { x: i.x, y: i.y, k: i.k, a: i.on && i.shown ? 1 : 0 }; i.on = !only || (only === 'work') === !!i.r; i.el.inert = !i.on; }
    arrange();
    const stay = list.reduce((a, c) => (Math.abs(c.n - was) < Math.abs(a.n - was) ? c : a)); // stay where you were looking
    const l = stay.c - stay.w / 2, r = stay.c + stay.w / 2 + 2 * pad - W; // the furthest it can travel with all of it still in view
    jump(start ? 0 : Math.min(l, Math.max(r, pad + stay.c - wasX))); whenA = -1;
    items.forEach((i) => { i.wait = Math.min(200, Math.abs(i.n - stay.n) * 22); });
    if (!calm.matches && e.detail) blend = performance.now();
    wake();
  });
}

/* ---- Opening a project: the camera goes in ---- */
function place(i: Item) {
  if (!i.r) { sheetW = small ? W : 720; sheetX = (W - sheetW) / 2; sheetY = small ? 0 : W <= 960 ? 60 : 36; const h = (i.h * sheetW) / i.w; sheetH = Math.max(innerHeight - sheetY, h); sheet.style.height = `${sheetH}px`; Object.assign(box, { x: sheetX, y: sheetY, w: sheetW, h }); return; }
  const r = i.r;
  const a = small ? 22 : 304, b = innerWidth - (small ? 22 : 56), c = small ? 68 : 72, d = innerHeight - (small ? 250 : 64), w = Math.min(b - a, (d - c) * r), h = w / r;
  Object.assign(box, { w, h, x: a + (b - a - w) / 2, y: c + (d - c - h) / (small ? 3 : 2) }); view.style.setProperty('--under', `${box.y + h + 20}px`);
}
function show(n: number) { // everything about it but the move
  const w = works[n]!;
  if (open >= 0) { flag(items[open].el, 'front', false); flag(items[open].el, 'out', false); }
  open = n; flag(items[n].el, 'front'); hint.classList.remove('on'); place(items[n]); scrolled = false;
  tone.style.background = w.tone || 'light-dark(#d9d9d5, #2b2b28)'; view.style.colorScheme = $('.close', read).style.colorScheme = w.tone ? (w.dark ? 'dark' : 'light') : '';
  if (!items[n].r) return;
  sharpen(items[n]);
  $('[data-title]').textContent = w.title; $('[data-says]').textContent = w.says; $('[data-where]').textContent = w.where;
  $('[data-people]').replaceChildren(...w.people.map((p) => Object.assign(document.createElement('span'), { textContent: p })));
  const a = $<HTMLAnchorElement>('[data-link]'); a.href = w.link; a.parentElement!.hidden = !w.link;
}
/* Whatever is open has its own address, so it can be shared and Back closes it. */
const home = () => (only === 'work' ? '/projects/' : only === 'essay' ? '/writing/' : '/');
const named = () => { const [, kind, slug] = location.pathname.match(/^\/(projects|writing)\/([^/]+)\/?$/) ?? []; return slug ? items.findIndex((i) => !!i.r === (kind === 'projects') && works[i.n].slug === slug) : -1; };
const titled = (n = -1) => { const t = n >= 0 ? works[n].title : only === 'work' ? 'Projects' : only ? 'Writing' : ''; document.title = `${t && `${t} | `}Cristian Crețu`; };
let leaving = false;
function address(n: number) {
  titled(n); const s = `/projects/${works[n].slug}/`; if (location.pathname === s || leaving) return;
  if (named() >= 0) history.replaceState(history.state, '', s); else history.pushState({ card: 1 }, '', s);
}
function unaddress() {
  if (leaving) return;
  if (history.state?.card) { leaving = true; history.back(); } else if (named() >= 0) history.replaceState(null, '', home());
}
const project = () => { const n = named(); return n >= 0 && items[n].r ? n : -1; };
addEventListener('popstate', (e) => {
  if (leaving) { leaving = false; if (open >= 0 && !essay && o.to) address(open); return; } // our own step back
  const n = project(), now = drawn(e); if (essay) return;
  if (n < 0) { if (open >= 0 && o.to) close(now, true); }
  else if (open !== n || !o.to) { if (!items[n].on) $(`.kind[data-kind="${only}"]`).click(); if (z.to === 1 && hidden(items[n])) jump(posFor(items[n])); enter(n, now); }
});
const hidden = (i: Item) => i.x + i.w / 2 < 0 || i.x - i.w / 2 > W;
/* While something is open the rest is out of reach. `inert` on the stage would restyle every essay in it, so the stage is hidden
   from screen readers and hands back any focus that strays into it; the open card already covers it for the pointer. */
const aside = (on: boolean) => { for (const e of [top, links, foot]) e.inert = on; if (on) stage.setAttribute('aria-hidden', 'true'); else stage.removeAttribute('aria-hidden'); };
document.addEventListener('focusin', (e) => { if (o.to && stage.ariaHidden === 'true' && stage.contains(e.target as Node)) $('.close', essay ? read : view).focus({ preventScroll: true }); });
/** Focus follows what opened or closed, without a ring: nobody moved it by hand. The next Tab or arrow shows it. */
function hand(el: HTMLElement) { el.style.outline = 'none'; el.addEventListener('blur', () => { el.style.outline = ''; }, { once: true }); el.focus({ preventScroll: true }); }
function enter(n: number, now = false) {
  if (open >= 0 && open !== n) { if (o.x > 0.2 && !now) return; o.x = o.v = 0; }
  move = null; tug = false; if (open !== n) show(n);
  flag(view, 'now', now); view.hidden = false; void view.offsetWidth; flag(view, 'on'); view.style.pointerEvents = '';
  aside(true); send(o, 1, 12, 0.88, now); address(n); play(); hand($('.close', view));
}
function close(now = false, back = false) {
  if (open < 0 || view.hidden) return;
  if (!back) unaddress(); titled();
  flag(view, 'now', now); flag(view, 'on', false); flag(view, 'held', false); view.style.pointerEvents = 'none'; aside(false); tug = false;
  if (z.to === 1 && (items[open].x < -1e5)) jump(posFor(items[open]));
  hand(items[open].el); send(o, 0, 11.5, 0.9, now); if (now) pull.x = pull.y = 0;
}
let landed = -1e4;
function shut() {
  landed = performance.now();
  shy.x = shy.to = shy.v = 0;
  if (essay) { essay = false; read.hidden = true; sheet.style.transform = sheet.style.clipPath = sheet.style.opacity = ''; }
  flag(items[open].el, 'front', false); flag(items[open].el, 'out', false); open = -1; view.hidden = true; tone.style.opacity = '0'; }
/* A double click counts as one: the second half mustn't undo the first. */
let tap = { x: 0, y: 0, t: -1e4 };
const again = (e: MouseEvent) => e.timeStamp - tap.t < 400 && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 6;
stage.addEventListener('click', (e) => { if (e.detail > 1) { e.preventDefault(); e.stopImmediatePropagation(); } else if (e.detail) tap = { x: e.clientX, y: e.clientY, t: e.timeStamp }; }, true);
read.addEventListener('mousedown', (e) => { if (again(e)) e.preventDefault(); }); // or it would select a word
stage.addEventListener('click', (e) => { const b = (e.target as Element).closest<HTMLElement>('.work'); if (b && plain(e)) { e.preventDefault(); enter(Number(b.dataset.n)); } });
$('.close', view).addEventListener('click', (e) => { e.stopPropagation(); close(); });

/* Pull the open picture anywhere to put it back; a quick flick is enough, and so is a click. */
let pid = -1, dx0 = 0, dy0 = 0, t0 = 0, lx = 0, ly = 0, lt = 0;
view.addEventListener('pointerdown', (e) => {
  if ((e.target as Element).closest('.about, .close') || e.button || e.ctrlKey || again(e)) return;
  fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (fingers.size === 2) { span = apart(); pid = -1; pull.vx = pull.vy = 0; flag(view, 'held', false); begin(W / 2, H / 2); return; }
  pid = e.pointerId; view.setPointerCapture(pid); dx0 = lx = e.clientX; dy0 = ly = e.clientY; t0 = lt = e.timeStamp; pull.vx = pull.vy = 0;
});
view.addEventListener('pointermove', (e) => {
  if (e.pointerId !== pid) return; if (e.pointerType === 'mouse' && !(e.buttons & 1)) { drop(e); return; }
  const dx = e.clientX - dx0, dy = e.clientY - dy0, far = Math.hypot(dx, dy); if (far < 4 && !has(view, 'held')) return;
  flag(view, 'now', false); flag(view, 'held'); flag(view, 'on', far < 60);
  const dt = Math.max(1, e.timeStamp - lt); pull.vx = mix(pull.vx, ((e.clientX - lx) / dt) * 1000, 0.5); pull.vy = mix(pull.vy, ((e.clientY - ly) / dt) * 1000, 0.5); lx = e.clientX; ly = e.clientY; lt = e.timeStamp;
  pull.x = dx; pull.y = dy; lean(dy, dx);
});
const drop = (e: PointerEvent) => {
  if (e.pointerId !== pid) return; pid = -1; fingers.delete(e.pointerId);
  const far = Math.hypot(pull.x, pull.y), was = has(view, 'held'); flag(view, 'held', false);
  if (e.type === 'pointerup' && !was) return close();
  if (e.type === 'pointerup' && (far > 110 || far / Math.max(1, e.timeStamp - t0) > 0.3)) return toss();
  unlean();
};
view.addEventListener('pointerup', drop); view.addEventListener('pointercancel', drop);
/* A menu or another window takes the mouse without telling: let go of whatever it held. */
function loose() { const e = (pointerId: number) => ({ pointerId, type: 'pointercancel', pointerType: 'mouse' }) as PointerEvent; if (id >= 0) release(e(id)); if (pid >= 0) drop(e(pid)); if (sid >= 0) lift(e(sid)); down = false; }
addEventListener('blur', loose); addEventListener('contextmenu', (e) => { if ((e as PointerEvent).pointerType !== 'touch' && !fingers.size) loose(); });

/* ---- Swiping an open card away: it follows your fingers, leaves in the direction you swiped, and lands back in its place ---- */
let tug = false, finger = false;
function lean(y: number, x = 0) { send(shy, Math.min(1, Math.hypot(x, y) / 360), 30, 1); flag(essay ? read : view, 'on', Math.hypot(x, y) < 60); wake(); }
function swipe(d: number, enough: number) { // two fingers on a trackpad, or a wheel
  if (!tug) { tug = true; pull.tx = pull.ty = 0; } flag(essay ? read : view, 'now', false);
  pull.ty -= d; lean(pull.ty); if (Math.abs(pull.ty) > enough) toss();
}
/** Lets go of the card with at least a good push, in the direction it was going. */
function toss() {
  locked = true; clearTimeout(quiet); quiet = window.setTimeout(calmed, 120); // whatever is left of this swipe belongs to the card
  let x = pull.vx, y = pull.vy; if (Math.hypot(x, y) < 200) { x = tug ? pull.tx : pull.x; y = tug ? pull.ty : pull.y; }
  const v = Math.hypot(x, y) || 1, go = clamp(Math.hypot(pull.vx, pull.vy), 2300, 4600) / v;
  pull.vx = x * go; pull.vy = y * go; pull.w = 8.6; pull.d = 0.92; tug = finger = false; send(shy, 0, 10, 1);
  if (essay) book.close(false); else close();
}
function unlean() { send(shy, 0, 12, 0.9); tug = finger = false; pull.w = 12; pull.d = 0.88; send(o, 1, 12, 0.88); flag(essay ? read : view, 'on'); }
function calmed() {
  if (locked && (Math.abs(o.x - o.to) > 0.03 || performance.now() - landed < 300)) { quiet = window.setTimeout(calmed, 80); return; } // still opening or on its way home: the tail of a swipe mustn't undo it
  locked = false; if (tug) { if (Math.abs(pull.ty) > 60) toss(); else unlean(); } else if (gesture) { finish(); locked = true; quiet = window.setTimeout(calmed, 80); } }

/* ---- Essays: the same camera, with the real page glued to its tile ---- */
let essay = false, scrolled = false, sheetW = 720, sheetH = 0, sheetX = 0, sheetY = 0;
const text = $('[data-text]', read);
function following(n: number) { // the next one, waiting at the end
  const i = items.slice(n + 1).find((x) => !x.r); if (!i) return;
  const w = works[i.n], a = Object.assign(document.createElement('a'), { className: 'more', href: w.href! }); a.dataset.essay = w.slug!; a.draggable = false;
  if (w.cover) a.append(Object.assign(new Image(), { src: w.cover, alt: '' }));
  const words = document.createElement('span'); for (const [c, t] of [['soft', 'Next'], ['med', w.title]]) words.append(Object.assign(document.createElement('span'), { className: c, textContent: t })); a.append(words); text.append(a);
}
const book = reading((a, html, { instant }) => {
  const n = Number(a.closest<HTMLElement>('.item')!.dataset.n), turning = essay && o.to === 1;
  skip(); move = null; gesture = null; tug = finger = false;
  if (!items[n].on && only) $(`.kind[data-kind="${only}"]`).click();
  if (open >= 0 && open !== n && !turning) { o.x = o.v = 0; }
  if (instant && !turning) level(1, true);
  if (instant || turning || (z.to === 1 && hidden(items[n]))) jump(posFor(items[n]));
  if (html !== null) text.innerHTML = html; following(n); titled(n); essay = true; if (open !== n) show(n); else place(items[n]);
  flag(read, 'now', instant); read.hidden = false; if (html !== null) sheet.scrollTop = 0; scrolled = false; read.style.pointerEvents = ''; void read.offsetWidth; flag(read, 'on');
  flag(items[n].el, 'out'); send(o, 1, 12, 0.9, instant); play(); sheet.focus({ preventScroll: true }); aside(true);
  if (turning && !instant && !calm.matches) text.animate([{ opacity: 0, transform: 'translateY(28px)' }, { opacity: 1, transform: 'none' }], { duration: 420, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' });
}, ({ instant }) => {
  titled(); if (open < 0) return;
  flag(read, 'now', instant); flag(read, 'on', false); read.style.pointerEvents = 'none'; aside(false); tug = finger = false;
  scrolled = sheet.scrollTop > 2; if (scrolled) flag(items[open].el, 'out', false); // read a while: it dissolves into its first page as it lands
  hand($('.over', items[open].el)); send(o, 0, 11.5, 0.9, instant); if (instant) pull.x = pull.y = pull.vx = pull.vy = 0;
}, home);
stage.addEventListener('click', (e) => { const a = (e.target as Element).closest<HTMLAnchorElement>('a[data-essay]'); if (a && plain(e)) { e.preventDefault(); book.open(a, false); } });
text.addEventListener('click', (e) => { // a link to a heading or a footnote stays on this page
  const a = (e.target as Element).closest<HTMLAnchorElement>('a[href^="#"]'), to = a && text.querySelector<HTMLElement>(`[id="${CSS.escape(decodeURIComponent(a.hash.slice(1)))}"]`);
  if (a && plain(e)) { e.preventDefault(); if (to) sheet.scrollTo({ top: sheet.scrollTop + to.getBoundingClientRect().top - sheet.getBoundingClientRect().top - 40, behavior: calm.matches ? 'auto' : 'smooth' }); }
});
text.addEventListener('click', (e) => { const m = (e.target as Element).closest<HTMLAnchorElement>('.more'); if (m && plain(e)) { e.preventDefault(); book.open($<HTMLAnchorElement>(`.over[data-essay="${m.dataset.essay}"]`), false); } });
$('.close', read).addEventListener('click', () => book.close(false));
$('.shade', read).addEventListener('click', (e) => { if (!again(e)) book.close(false); });

/* Inside an essay, swiping scrolls. Only a swipe that starts after the page has been still at its very top or end takes it away,
   so flicking up fast, again and again, just stops at the top. */
let stirred = -1e4;
const stir = () => { stirred = performance.now(); };
sheet.addEventListener('scroll', stir, { passive: true });
const ends = () => performance.now() - stirred < 450 ? { top: false, end: false } : ({ top: sheet.scrollTop <= 1, end: sheet.scrollTop + sheet.clientHeight >= sheet.scrollHeight - 2 });
let edge = { top: false, end: false }, stream = 0;
function readWheel(e: WheelEvent) {
  if (!stream) edge = ends(); clearTimeout(stream); stream = window.setTimeout(() => { stream = 0; }, notched ? 320 : 140); stir();
  const y = e.deltaY * (e.deltaMode ? 32 : 1);
  if (e.ctrlKey) { e.preventDefault(); if (y > 0) { edge.top = true; } else return; }
  if (tug || locked || (y < 0 && edge.top && !e.ctrlKey) || (y > 0 && edge.end) || e.ctrlKey) {
    e.preventDefault(); clearTimeout(quiet); quiet = window.setTimeout(calmed, notched ? 320 : 120);
    if (locked) return; if (notched && !e.ctrlKey) swipe(Math.sign(y) * 50, 90); else swipe(e.ctrlKey ? -y * 3 : y, 150); // one notch only leans, two let go
  } else if (!sheet.contains(e.target as Node)) { e.preventDefault(); if (notched && !calm.matches) turn(y); else sheet.scrollTop += y; } // beside the page scrolls it too
}
let turnTo = 0, turnAt = 0, turnRaf = 0;
function turn(d: number) {
  if (!turnRaf) turnAt = turnTo = sheet.scrollTop;
  turnTo = clamp(turnTo + d, 0, sheet.scrollHeight - sheet.clientHeight); if (turnRaf) return;
  let t = performance.now(); const go = (now: number) => {
    turnRaf = 0; if (Math.abs(sheet.scrollTop - turnAt) > 2 || !o.to) return; // something else is scrolling it now
    turnAt += (turnTo - turnAt) * (1 - Math.exp(-Math.max(1, now - t) / 60)); t = now; if (Math.abs(turnTo - turnAt) < 0.5) turnAt = turnTo;
    sheet.scrollTop = turnAt; if (turnAt !== turnTo) turnRaf = requestAnimationFrame(go);
  }; turnRaf = requestAnimationFrame(go);
}
let ty = 0, tx = 0, tt = 0, sure = false;
sheet.addEventListener('touchstart', (e) => { if (e.touches.length > 1) return; const t = e.touches[0]; tx = lx = t.clientX; ty = ly = t.clientY; tt = lt = e.timeStamp; edge = ends(); sure = false; pull.vx = pull.vy = 0; }, { passive: true });
sheet.addEventListener('touchmove', (e) => {
  if (!o.to || e.touches.length > 1) return; const t = e.touches[0], dx = t.clientX - tx, dy = t.clientY - ty;
  if (!sure && (dx || dy)) { sure = true; finger = Math.abs(dy) > Math.abs(dx) && ((dy > 0 && edge.top) || (dy < 0 && edge.end)); }
  if (!finger) return; if (e.cancelable) e.preventDefault(); flag(read, 'now', false);
  const dt = Math.max(1, e.timeStamp - lt); pull.vx = mix(pull.vx, ((t.clientX - lx) / dt) * 1000, 0.5); pull.vy = mix(pull.vy, ((t.clientY - ly) / dt) * 1000, 0.5); lx = t.clientX; ly = t.clientY; lt = e.timeStamp;
  pull.x = dx * 0.6; pull.y = dy; lean(dy, dx * 0.6);
}, { passive: false });
const letgo = (e: TouchEvent) => { if (!finger) { stir(); return; } const far = Math.abs(pull.y); if (e.type === 'touchend' && (far > 110 || far / Math.max(1, e.timeStamp - tt) > 0.3)) toss(); else unlean(); };
sheet.addEventListener('touchend', letgo); sheet.addEventListener('touchcancel', letgo);

/* ---- Keyboard: arrows go straight there; opening, closing and zooming move like they do by hand ---- */
const nextTo = (n: number, d: number) => { const k = list.findIndex((i) => i.n === n); return list[clamp(k + d, 0, list.length - 1)].n; };
function visit(n: number) { const i = items[n]; if (z.to === 1) jump(posFor(i)); const e = i.r ? i.el : $('.over', i.el); e.style.outline = ''; e.focus({ preventScroll: true }); }
let cur = -1;
addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return; skip();
  if (e.key === 'Escape') { if (essay && o.to) book.close(false); else if (open >= 0) { if (o.to) close(); } else if (z.to === 0) level(1); return; }
  if (essay && o.to) return;
  const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
  if (o.to === 1 && open >= 0) {
    let n = open; if (!d) return; do { const m = nextTo(n, d); if (m === n) return; n = m; } while (!items[n].r);
    e.preventDefault(); if (z.to === 1) jump(posFor(items[n])); flag(view, 'now'); show(n); address(n); wake(); return;
  }
  const f = (document.activeElement as HTMLElement | null)?.closest<HTMLElement>('.item'); cur = f ? Number(f.dataset.n) : -1;
  const n = d ? (cur < 0 ? (d > 0 && pos < 1 ? list[0].n : nextTo(lit, d)) : nextTo(cur, d)) : e.key === 'Home' ? list[0].n : e.key === 'End' ? list[list.length - 1].n : -1;
  if (n >= 0) { e.preventDefault(); visit(n); } else if (e.key === '-' || e.key === '=' || e.key === '+') level(e.key === '-' ? 0 : 1);
});
stage.addEventListener('focusin', (e) => { const el = e.target as HTMLElement; if (!el.matches(':focus-visible') || z.to === 0 || !read.hidden || open >= 0) return; const i = items[Number(el.closest<HTMLElement>('.item')!.dataset.n)]; if (i.x - i.w / 2 < 0 || i.x + i.w / 2 > W) jump(posFor(i)); });

/* ---- Arriving: all of it for a moment, then in ---- */
let hush = 0;
function skip() { if (hush) { clearTimeout(hush); hush = 0; if (z.to === 0) level(1); } }
addEventListener('resize', () => { const i = items[open >= 0 ? open : lit], start = pos < 1; measure(); spots(); whenA = -1; jump(start ? 0 : posFor(i)); if (open >= 0) place(items[open]); });
measure(); lit = list[0]?.n ?? 0; pos = Math.min(row.scrollLeft, max); wrote = row.scrollLeft;
if (named() < 0 && pos < 2 && !calm.matches && !sessionStorage.getItem('been')) { level(0, true); hush = window.setTimeout(() => { hush = 0; level(1); z.w = 6.2; z.d = 1; }, 750); }
try { sessionStorage.setItem('been', '1'); } catch { /* private mode */ }
{ // on a piece's own address the page came with it open: put the real one exactly there
  const p = named(); if (p >= 0) {
    jump(posFor(items[p])); if (!items[p].r) book.start(); else {
      const real = $<HTMLImageElement>('img', items[p].el), first = view.querySelector('.first'); real.decoding = 'sync'; enter(p, true);
      void real.decode().catch(() => {}).then(() => requestAnimationFrame(() => first?.remove()));
    }
  }
}
stage.classList.add('ready'); veil.hidden = false; wake();
