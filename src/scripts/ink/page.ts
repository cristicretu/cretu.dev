/* /ink: the whole window is paper. */
import { Others } from './others';
import { Paper, PIGMENTS, pigment } from './paper';
import { Pen } from './pen';
import { Room } from './room';
import { Sound } from './sound';
import { DOWN, GONE, HOVER } from './wire';

const $ = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)!;
const canvas = $<HTMLCanvasElement>('.ink'), here = $('.here'), say = $('.say'), hush = $('[data-sound]');
let raf = 0, others: Others | null = null;
const pens = new Map<number, Pen>(), fingers = new Map<number, number>();
const show = () => hush.setAttribute('aria-pressed', String(sound.on));
const sound = new Sound(show);

const frame = () => {
  raf = 0; const now = performance.now(); let busy = others!.frame(now); for (const p of pens.values()) busy = p.frame(now) || busy;
  if (paper!.draw() || busy) wake();
};
const wake = () => { if (!raf && others) raf = requestAnimationFrame(frame); };
const paper = Paper.on(canvas, { strength: 1, sharp: 2 }, () => wake());

if (!paper) say.textContent = 'This browser can’t draw here.';
else {
  others = new Others(paper, $('.nibs'), wake, sound.pluck);
  const room = new Room(true, {
    count(n) { here.textContent = n > 1 ? `${n} here` : ''; },
    samples(p, s) { others!.take(p, s); }, clear(p) { others!.clear(p); }, gone(p) { others!.gone(p); },
  });
  const me = room.me.id, color = pigment(me);

  const pen = (c: number) => { let p = pens.get(c); if (!p) pens.set(c, (p = new Pen(paper, color, me, sound.pluck))); return p; };
  const put = (e: PointerEvent, c: number, state: number) => {
    const p = pen(c), press = e.pointerType === 'pen' ? e.pressure : 0.5;
    p.add(e.clientX, e.clientY, e.timeStamp, state, press); wake();
    room.add({ t: e.timeStamp, x: e.clientX / paper.w, y: e.clientY / paper.h, state, c, press });
  };
  /** A mouse is always pen 0. Fingers take the first one that's free, up to four. */
  const which = (e: PointerEvent, fresh = false) => {
    if (e.pointerType !== 'touch') return 0; const had = fingers.get(e.pointerId); if (had !== undefined || !fresh) return had ?? -1;
    const used = new Set(fingers.values()), c = [0, 1, 2, 3].find((k) => !used.has(k)) ?? -1; if (c >= 0) fingers.set(e.pointerId, c); return c;
  };
  const all = (e: PointerEvent) => { const l = e.getCoalescedEvents?.() ?? []; return l.length ? l : [e]; };

  let picked = localStorage.getItem('ink-sound');
  hush.addEventListener('click', () => { const off = sound.on; if (off) sound.stop(); else sound.start(); picked = off ? 'off' : 'on'; localStorage.setItem('ink-sound', picked); });

  canvas.addEventListener('pointerdown', (e) => {
    if (e.button) return; const c = which(e, true); if (c < 0) return; canvas.setPointerCapture(e.pointerId);
    if (picked !== 'off' && !sound.on && !(e.pointerType === 'touch' && 'audioSession' in navigator)) sound.start(); // on an iPhone, only the button
    put(e, c, DOWN); document.body.toggleAttribute('data-drawn', true);
  });
  canvas.addEventListener('pointermove', (e) => { const c = which(e); if (c >= 0) for (const k of all(e)) put(k, c, e.buttons & 1 ? DOWN : HOVER); });
  const up = (e: PointerEvent) => { const c = which(e); if (c < 0) return; sound.nudge(); if (e.pointerType === 'touch') { fingers.delete(e.pointerId); put(e, c, GONE); } else if (e.type === 'pointerup') put(e, c, HOVER); };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('pointerleave', (e) => { if (e.pointerType !== 'touch' && pens.get(0)?.on) put(e, 0, GONE); });
  canvas.addEventListener('contextmenu', (e) => { if ((e as PointerEvent).pointerType === 'touch') e.preventDefault(); });

  $('[data-clear]').addEventListener('click', () => { paper.wipe(me); room.clear(); });
  $('[data-save]').addEventListener('click', async () => {
    const png = await paper.png(); if (!png) return;
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(png), download: 'ink.png' }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  });

  /* The mouse is the nib, in your own ink. Drawn by the system, so it never lags behind the hand. */
  const dark = matchMedia('(prefers-color-scheme: dark)');
  const nib = () => {
    const at = (s: number) => {
      const c = document.createElement('canvas'), g = c.getContext('2d')!; c.width = c.height = 16 * s; g.scale(s, s);
      g.fillStyle = getComputedStyle(document.body).backgroundColor; g.beginPath(); g.arc(8, 8, 5.5, 0, 7); g.fill();
      g.fillStyle = PIGMENTS[color][dark.matches ? 1 : 0]; g.beginPath(); g.arc(8, 8, 4, 0, 7); g.fill(); return c.toDataURL();
    };
    canvas.style.cursor = `url(${at(1)}) 8 8, crosshair`; canvas.style.cursor = `image-set(url(${at(1)}) 1x, url(${at(2)}) 2x) 8 8, crosshair`;
  };
  nib(); dark.addEventListener('change', nib);
}
