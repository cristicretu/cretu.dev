/* The homepage, when someone else is on it. Their ink is on the paper behind the cards, and yours is too, so you can tell they see it.
   On your own, nothing here draws or listens to anything. */
import { Others } from './others';
import { Paper, pigment } from './paper';
import { Pen } from './pen';
import { Room } from './room';
import { GONE, HOVER } from './wire';

export function start() {
  const canvas = document.querySelector<HTMLCanvasElement>('.ink')!, dots = document.querySelector<HTMLElement>('.nibs')!, link = document.querySelector<HTMLAnchorElement>('.here')!, top = document.querySelector('.top')!;
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  let paper: Paper | null = null, others: Others | null = null, pen: Pen | null = null, raf = 0, tried = false, out = true;

  const frame = () => { raf = 0; const now = performance.now(), a = others!.frame(now), b = pen!.frame(now); if (paper!.draw() || a || b) wake(); else canvas.hidden = true; };
  const wake = () => { if (raf || !others) return; canvas.hidden = false; raf = requestAnimationFrame(frame); };
  const setup = () => {
    if (tried || calm.matches) return; tried = true; canvas.hidden = false;
    paper = Paper.on(canvas, { strength: 0.62, sharp: 1.5 }, () => wake()); if (!paper) { canvas.hidden = true; return; }
    others = new Others(paper, dots, wake, undefined, 5); pen = new Pen(paper, pigment(room.me.id), room.me.id); wake();
  };
  const room = new Room(false, {
    count(n) { link.textContent = n > 1 ? `${n} here` : 'Ink'; if (n > 1) { link.setAttribute('aria-label', `Ink, ${n} here`); setup(); } else link.removeAttribute('aria-label'); },
    samples(p, s) { if (!p.ink) others?.take(p, s); },
    clear(p) { others?.clear(p); }, gone(p) { others?.gone(p); },
  });

  /** An open project or essay is for reading. */
  const busy = () => top.hasAttribute('data-away');
  const gone = (t: number) => { if (out) return; out = true; pen?.add(0, 0, t, GONE); room.add({ t, x: 0, y: 0, state: GONE, c: 0, press: 0 }); wake(); };
  const move = (x: number, y: number, t: number) => {
    if (!pen || !room.peers.size) return; if (busy()) return gone(t);
    out = false; pen.add(x, y, t, HOVER); wake();
    room.add({ t, x: x / innerWidth, y: y / innerHeight, state: HOVER, c: 0, press: 0.5 });
  };
  addEventListener('pointermove', (e) => { if (e.pointerType !== 'touch') move(e.clientX, e.clientY, e.timeStamp); }, { passive: true });
  addEventListener('touchmove', (e) => { const f = e.touches[0]; move(f.clientX, f.clientY, e.timeStamp); }, { passive: true });
  for (const k of ['touchend', 'touchcancel'] as const) addEventListener(k, (e) => { if (!e.touches.length) gone(e.timeStamp); }, { passive: true });
  document.documentElement.addEventListener('pointerleave', (e) => { if (e.pointerType !== 'touch') gone(e.timeStamp); });
}
