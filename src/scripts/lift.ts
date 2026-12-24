/* The ride. Pressing a button shuts the doors, the next page is swapped in behind them, and they
   open on it. The page is fetched as soon as a button looks like being pressed, so the ride hides
   the loading instead of adding to it. Anything that goes wrong falls back to a normal link. */
import { type Floor, floorOf, floors, GLYPHS } from '@/data/floors';

const root = document.documentElement;
const $ = <T extends HTMLElement>(s: string, el: ParentNode = document) => el.querySelector<T>(s);
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const narrow = matchMedia('(max-width: 899px)');

const cop = $('[data-cop]')!;
const handle = $('[data-handle]')!;
const disp = $('.disp')!;
const strip = document.querySelector<SVGElement>('.strip')!;
const announce = $('[data-announce]')!;

const SHUT = 300;
const rideTime = (levels: number) => (levels ? Math.min(420, 130 + levels * 38) : 0);

/* --- Pages --- */

type Page = { doc: Document; url: string };
const pages = new Map<string, Promise<Page | null>>();
const key = (u: URL) => u.pathname.replace(/\/+$/, '') + u.search;

function load(u: URL) {
  const k = key(u);
  let p = pages.get(k);
  if (!p) {
    p = fetch(u.href)
      .then(async (r) => {
        if (!r.ok || !r.headers.get('content-type')?.includes('text/html')) return null;
        const doc = new DOMParser().parseFromString(await r.text(), 'text/html');
        return doc.getElementById('page-body') ? { doc, url: r.url } : null;
      })
      .catch(() => null)
      .then((page) => {
        if (!page) pages.delete(k);
        return page;
      });
    pages.set(k, p);
  }
  return p;
}

/** The link's URL if the lift should take it. */
function ours(a: HTMLAnchorElement | null | undefined) {
  if (!a?.href || a.target || a.hasAttribute('download') || a.origin !== location.origin) return null;
  const u = new URL(a.href);
  return /\.(?!html)\w+$/.test(u.pathname) ? null : u;
}

const ran = new Set<string>();
const scriptKey = (s: HTMLScriptElement) => s.src || s.textContent || '';
document.querySelectorAll('script').forEach((s) => ran.add(scriptKey(s)));

/** Puts the new page in place. The doors are shut, so nobody sees this work happen. */
async function swap(doc: Document) {
  const styles: Promise<unknown>[] = [];
  for (const el of doc.head.querySelectorAll<HTMLLinkElement | HTMLStyleElement>('link[rel=stylesheet], style')) {
    const known = el instanceof HTMLLinkElement
      ? document.head.querySelector(`link[href="${el.getAttribute('href')}"]`)
      : [...document.head.querySelectorAll('style')].some((s) => s.textContent === el.textContent);
    if (known) continue;
    const copy = document.importNode(el, true);
    if (copy instanceof HTMLLinkElement) styles.push(new Promise((r) => { copy.onload = copy.onerror = r; }));
    document.head.append(copy);
  }
  await Promise.all(styles);

  $('.page-content')!.replaceWith(document.importNode(doc.querySelector('.page-content')!, true));
  document.title = doc.title;
  for (const s of ['meta[name=description]', 'link[rel=canonical]']) {
    const to = document.head.querySelector(s), from = doc.head.querySelector(s);
    if (to && from) to.replaceWith(document.importNode(from, true));
  }
  document.dispatchEvent(new Event('astro:after-swap'));
  for (const s of doc.querySelectorAll<HTMLScriptElement>('body script')) {
    if (ran.has(scriptKey(s))) continue;
    ran.add(scriptKey(s));
    const copy = document.createElement('script');
    for (const { name, value } of s.attributes) copy.setAttribute(name, value);
    copy.textContent = s.textContent;
    document.body.append(copy);
  }
  arrived();
}

/* --- The indicator and the buttons --- */

let shown = Math.max(0, floors.indexOf(floorOf(location.pathname) ?? floors[floors.length - 1]));

function light(f: Floor | undefined) {
  for (const b of cop.querySelectorAll<HTMLElement>('[data-floor]')) {
    const on = b.dataset.floor === f?.code;
    b.classList.toggle('lit', on);
    if (on) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  }
}

/** Rolls the floor sign past every floor in between, a row of dots at a time. */
function roll(to: number, ms: number) {
  const from = shown;
  shown = to;
  const at = (i: number) => `translateY(${(-100 * i) / floors.length}%)`;
  strip.style.transform = at(to);
  if (from !== to && ms) strip.animate({ transform: [at(from), at(to)] }, { duration: ms, easing: `steps(${Math.abs(to - from) * 9})` });
}

const slit = $('.slit')!, glow = $('.slit b')!, doors = $('.doors')!;
function pass(levels: number, up: boolean, ms: number) {
  slit.animate({ opacity: [0, 1, 1, 0] }, { duration: ms });
  // Going up, the landings fall past you.
  const run = ['translateY(-110%)', 'translateY(330%)'];
  glow.animate({ transform: up ? run : run.reverse() }, { duration: ms / levels, iterations: levels });
  doors.animate({ transform: ['none', `translateY(${up ? 2 : -2}px)`, `translateY(${up ? -1 : 1}px)`, 'none'] }, { duration: ms + 120, easing: 'ease-in-out' });
}

/* --- Riding --- */

let ticket = 0;
let entry = history.state?.id ?? 0;
let path = location.pathname;
const scrolls: Record<number, number> = JSON.parse(sessionStorage.getItem('scrolls') ?? '{}');
history.scrollRestoration = 'manual';
history.replaceState({ id: entry }, '');
const remember = () => { scrolls[entry] = scrollY; };
addEventListener('pagehide', () => { remember(); try { sessionStorage.setItem('scrolls', JSON.stringify(scrolls)); } catch {} });

async function go(u: URL, back?: { id: number }) {
  const mine = ++ticket;
  const to = floorOf(u.pathname);
  const i = to ? floors.indexOf(to) : shown;
  const levels = to ? Math.abs(floors[i].level - floors[shown].level) : 0;
  const up = i < shown;
  const quick = calm.matches || (!levels && !root.classList.contains('shut'));
  const coming = load(u);

  remember();
  light(to);
  hush();
  if (narrow.matches) raise(false);

  if (quick) {
    await $('.page-content')!.animate({ opacity: [1, 0] }, { duration: calm.matches ? 1 : 90, fill: 'forwards' }).finished;
  } else {
    root.classList.remove('arriving');
    root.classList.add('shut');
    disp.dataset.dir = levels ? (up ? 'up' : 'down') : '';
    sound?.motor((SHUT + rideTime(levels)) / 1000);
    await wait(SHUT);
  }
  if (mine !== ticket) return;

  const ms = quick ? 0 : rideTime(levels);
  roll(i, ms);
  if (ms) pass(levels, up, ms);
  const [page] = await Promise.all([Promise.race([coming, wait(8000).then(() => null)]), wait(ms)]);
  if (mine !== ticket) return;
  if (!page) { location.href = u.href; return; }

  if (back) entry = back.id;
  else history.pushState({ id: (entry = Date.now()) }, '', u.href);
  path = u.pathname;
  await swap(page.doc);
  const mark = u.hash && document.getElementById(decodeURIComponent(u.hash.slice(1)));
  if (back) scrollTo(0, scrolls[back.id] ?? 0);
  else if (mark) mark.scrollIntoView();
  else scrollTo(0, 0);
  // Give pictures already on screen a moment, so the doors don't open on empty frames.
  const inView = [...document.querySelectorAll<HTMLImageElement>('.page-content img')].filter((img) => {
    const r = img.getBoundingClientRect();
    return r.top < innerHeight && r.bottom > 0;
  });
  if (inView.length) {
    inView.forEach((img) => { img.loading = 'eager'; });
    await Promise.race([Promise.allSettled(inView.map((img) => img.decode())), wait(160)]);
  }
  if (mine !== ticket) return;

  $('#page-body')!.focus({ preventScroll: true });
  announce.textContent = document.title;
  disp.dataset.dir = '';
  if (quick) {
    $('.page-content')!.animate({ opacity: [0, 1] }, { duration: calm.matches ? 1 : 180 });
    return;
  }
  sound?.ding(up);
  root.classList.add('arriving');
  void root.offsetWidth;
  root.classList.remove('shut');
  await wait(640);
  if (mine === ticket) root.classList.remove('arriving');
}

document.addEventListener('click', (e) => {
  if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const a = (e.target as Element).closest?.('a');
  const u = ours(a);
  if (!u) return;
  if (key(u) === key(new URL(location.href)) && !root.classList.contains('shut')) {
    if (u.hash) return;
    e.preventDefault();
    scrollTo({ top: 0, behavior: calm.matches ? 'auto' : 'smooth' });
    return;
  }
  e.preventDefault();
  void go(u);
});
addEventListener('popstate', (e) => {
  if (location.pathname === path) return;
  void go(new URL(location.href), { id: e.state?.id ?? 0 });
});

// A pointer resting on a link, or a finger touching it, is reason enough to fetch the page.
for (const type of ['pointerover', 'touchstart', 'focusin'] as const) {
  document.addEventListener(type, (e) => {
    const u = ours((e.target as Element).closest?.('a'));
    if (u && key(u) !== key(new URL(location.href))) void load(u);
  }, { passive: true });
}

/* A floor in the directory lights its button. */
document.addEventListener('pointerover', (e) => {
  if (e.pointerType !== 'mouse') return;
  const code = (e.target as Element).closest<HTMLElement>('[data-lights]')?.dataset.lights;
  for (const b of cop.querySelectorAll('.hint')) b.classList.remove('hint');
  if (code) $(`[data-floor="${code}"]`)?.classList.add('hint');
});

/* --- Panel extras --- */

let note: Animation | null = null;
const hush = () => note?.finish();
/** Runs a word across the floor sign, a column of lamps at a time. */
function tell(word: string) {
  hush();
  const wide = word.length * 6 - 1, dots = [...word].flatMap((ch, k) => [...GLYPHS[ch]].flatMap((on, n) =>
    on === '1' ? `<circle cx="${(k * 6 + (n % 5)) * 10 + 5}" cy="${(1 + Math.floor(n / 5)) * 10 + 5}" r="3.7"/>` : []));
  disp.insertAdjacentHTML('beforeend', `<svg viewBox="0 0 ${wide * 10} 90">${dots.join('')}</svg>`);
  const svg = disp.lastElementChild!;
  disp.classList.add('telling');
  note = svg.animate({ transform: [`translateX(${1700 / wide}%)`, 'translateX(-100%)'] }, { duration: (17 + wide) * 38, easing: `steps(${17 + wide})` });
  note.onfinish = () => { svg.remove(); disp.classList.remove('telling'); };
}

const bell = $('[data-bell]')!;
bell.addEventListener('click', () => {
  sound?.ding(true);
  const address = ['hi', 'cretu.dev'].join('@'); // built here so Cloudflare can't rewrite it
  const done = () => {
    announce.textContent = 'email copied';
    tell('COPIED');
    bell.classList.add('lit');
    setTimeout(() => bell.classList.remove('lit'), 1900);
  };
  if (navigator.clipboard) navigator.clipboard.writeText(address).then(done, () => { location.href = `mailto:${address}`; });
  else location.href = `mailto:${address}`;
});

const lights = $('[data-key]')!;
const syncLights = () => {
  const on = root.dataset.theme !== 'dark';
  lights.setAttribute('aria-pressed', String(on));
  document.head.querySelector('meta[name=theme-color]')?.setAttribute('content', on ? '#a9a7a3' : '#1d1c1b');
};
/** Fetches the pictures of the car with its lamps the other way, so the switch never flashes. */
let other: Promise<unknown> | null = null;
const readyOther = () => (other ??= Promise.allSettled((root.dataset.car === 'dark' ? ['shut', 'open'] : ['dark']).map((s) => {
  const img = new Image();
  img.src = `/static/lift/${narrow.matches ? 'phone' : 'desktop'}-${s}.avif`;
  return img.decode();
})).then(() => { root.dataset.car = 'light dark'; }));
for (const type of ['pointerenter', 'touchstart', 'focus']) lights.addEventListener(type, () => void readyOther(), { passive: true });
let wanted = root.dataset.theme;
lights.addEventListener('click', async () => {
  sound?.click();
  wanted = wanted === 'dark' ? 'light' : 'dark';
  try { localStorage.setItem('theme', wanted); } catch {}
  await Promise.race([readyOther(), wait(1500)]);
  root.dataset.car = 'light dark';
  root.dataset.theme = wanted;
  syncLights();
});
syncLights();

type Sound = typeof import('./lift-sound');
let sound: Sound | null = null;
const speaker = $('[data-sound]')!;
async function setSound(on: boolean, ring = false) {
  sound = on ? await import('./lift-sound') : null;
  speaker.setAttribute('aria-pressed', String(on));
  if (ring) sound?.ding(true);
  try { localStorage.setItem('sound', on ? '1' : ''); } catch {}
}
speaker.addEventListener('click', () => void setSound(!sound, true));
try { if (localStorage.getItem('sound')) void setSound(true); } catch {}
cop.addEventListener('pointerdown', (e) => { if ((e.target as Element).closest('a.btn')) sound?.click(); });

/* --- The panel on a phone: tap or pull it up --- */

function raise(up: boolean) {
  cop.classList.toggle('up', up);
  handle.setAttribute('aria-expanded', String(up));
}
{
  let y0 = 0, base = 0, span = 0, last = 0, lastT = 0, speed = 0, moved = false;
  handle.addEventListener('pointerdown', (e) => {
    handle.setPointerCapture(e.pointerId);
    span = cop.offsetHeight - parseFloat(getComputedStyle(handle).height);
    base = cop.classList.contains('up') ? 0 : span;
    y0 = last = e.clientY; lastT = e.timeStamp; speed = 0; moved = false;
  });
  handle.addEventListener('pointermove', (e) => {
    if (!handle.hasPointerCapture(e.pointerId)) return;
    if (!moved && Math.abs(e.clientY - y0) < 6) return;
    moved = true;
    cop.classList.add('dragging');
    speed = (e.clientY - last) / Math.max(1, e.timeStamp - lastT);
    last = e.clientY; lastT = e.timeStamp;
    cop.style.transform = `translate3d(0, ${Math.max(0, Math.min(span, base + e.clientY - y0))}px, 0)`;
  });
  const drop = (e: PointerEvent) => {
    if (!moved) return;
    const y = base + e.clientY - y0;
    cop.classList.remove('dragging');
    cop.style.transform = '';
    raise(Math.abs(speed) > 0.35 ? speed < 0 : y < span / 2);
  };
  handle.addEventListener('pointerup', drop);
  handle.addEventListener('pointercancel', drop);
  handle.addEventListener('click', () => { if (!moved) raise(!cop.classList.contains('up')); moved = false; });
  addEventListener('scroll', () => { if (scrollY > 24 && cop.classList.contains('up') && narrow.matches && !moved) raise(false); }, { passive: true });
}

/* --- Things a page may have on it --- */

let film: IntersectionObserver | null = null;
function arrived() {
  film?.disconnect();
  const clips = document.querySelectorAll<HTMLVideoElement>('video[data-loop]');
  if (clips.length && !calm.matches) {
    film = new IntersectionObserver((es) => es.forEach(({ target, isIntersecting }) => {
      const v = target as HTMLVideoElement;
      if (isIntersecting) v.play().catch(() => {}); else v.pause();
    }), { rootMargin: '100px' });
    clips.forEach((v) => film!.observe(v));
  }
}
arrived();
if (scrolls[entry] && !location.hash) scrollTo(0, scrolls[entry]);
