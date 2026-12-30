/* Everyone else's pens. Points arrive in clumps, so each person is played back a moment late, just late enough that their line never stops and starts.
   How late depends on how they reach us, and is measured all the time. */
import { Pen, type Pluck } from './pen';
import { PIGMENTS, pigment, type Paper } from './paper';
import type { Peer } from './room';
import { DOWN, GONE, type Sample } from './wire';

type Hand = { pen: Pen; x: number; y: number; vx: number; vy: number; t: number; dot: HTMLElement; dx: number; dy: number; shown: boolean; idle: boolean };
type Group = { x: number; y: number; sx: number; sy: number; last: number };
type Other = { peer: Peer; q: Sample[]; base: number; late: number; hands: Map<number, Hand>; group: Group | null; loose: boolean; active: number };

export class Others {
  private all = new Map<number, Other>();
  constructor(private paper: Paper, private dots: HTMLElement, private wake: () => void, private pluck?: Pluck, private most = 40) {}

  take(peer: Peer, list: Sample[]) {
    const now = performance.now(); let o = this.all.get(peer.id);
    if (!o) {
      if (this.all.size >= this.most) { const idlest = [...this.all.values()].reduce((a, b) => (a.active < b.active ? a : b)); if (now - idlest.active < 3000) return; this.gone(idlest.peer); }
      this.all.set(peer.id, (o = { peer, q: [], base: Infinity, late: 30, hands: new Map(), group: null, loose: true, active: now }));
    }
    o.active = now;
    // The quickest any point ever got here sets the clock; the slowest lately sets how far behind it to play.
    const fast = now - list[list.length - 1].t, slow = now - list[0].t; o.base = fast < o.base || fast - o.base > 5000 ? fast : o.base + (fast - o.base) * 0.002;
    const need = Math.min(450, slow - o.base + 6); o.late = need > o.late ? need : o.late + (need - o.late) * 0.02;
    o.q.push(...list); if (o.q.length > 600) o.q.splice(0, o.q.length - 600); this.wake();
  }
  clear(peer: Peer) { this.paper.wipe(peer.id); }
  gone(peer: Peer) { const o = this.all.get(peer.id); if (!o) return; for (const h of o.hands.values()) { h.pen.add(0, 0, 0, GONE); const d = h.dot; d.style.opacity = '0'; setTimeout(() => d.remove(), 400); } this.all.delete(peer.id); this.wake(); }

  /* A place on their screen is the same place on ours, stretched to fit. But stretched handwriting can't be read, so while someone has the pen down
     only the first touch is placed that way, and the rest keeps its shape around it. */
  private place(o: Other, s: Sample, now: number) {
    const { w: W, h: H } = this.paper, { w, h } = o.peer, off = (w / h) / (W / H);
    if (off > 0.8 && off < 1.25) return { x: s.x * W, y: s.y * H, scale: 1, loose: true };
    if (o.group && now - o.group.last > 1500) o.group = null;
    if (s.state === DOWN) { o.group ??= { x: s.x * W, y: s.y * H, sx: s.x, sy: s.y, last: now }; o.group.last = now; }
    const g = o.group; if (!g) return { x: s.x * W, y: s.y * H, scale: 1, loose: true };
    const k = Math.min(W / w, H / h); // so nothing that fits on theirs can run off ours
    return { x: g.x + (s.x - g.sx) * w * k, y: g.y + (s.y - g.sy) * h * k, scale: Math.min(1.2, Math.max(0.45, Math.sqrt(k))), loose: false };
  }
  private hand(o: Other, c: number) {
    let h = o.hands.get(c); if (h) return h; const color = pigment(o.peer.id), dot = document.createElement('i'), [light, dark] = PIGMENTS[color];
    dot.style.background = `light-dark(${light}, ${dark})`; this.dots.append(dot);
    h = { pen: new Pen(this.paper, color, o.peer.id, this.pluck), x: 0, y: 0, vx: 0, vy: 0, t: 0, dot, dx: 0, dy: 0, shown: false, idle: false }; o.hands.set(c, h); return h;
  }

  private then = 0;
  frame(now: number) {
    const dt = Math.min(50, now - this.then); this.then = now; let busy = false;
    for (const o of this.all.values()) {
      const lag = o.base + o.late;
      while (o.q.length && o.q[0].t + lag <= now) {
        const s = o.q.shift()!, h = this.hand(o, s.c), t = s.t + lag; if (s.state === GONE) { h.pen.add(0, 0, t, GONE); h.vx = h.vy = 0; continue; }
        const p = this.place(o, s, now); if (p.loose !== o.loose) { o.loose = p.loose; for (const k of o.hands.values()) k.pen.lift(); h.t = 0; }
        const gap = t - h.t; h.vx = gap > 0 && gap < 100 ? (p.x - h.x) / gap : 0; h.vy = gap > 0 && gap < 100 ? (p.y - h.y) / gap : 0;
        h.x = p.x; h.y = p.y; h.t = t; h.pen.add(p.x, p.y, t, s.state, s.press, p.scale);
      }
      for (const [c, h] of o.hands) {
        // Between two points, go straight for the next one. With no next one yet, coast a little, then settle back where they really stopped.
        let x = h.x, y = h.y; const next = o.q.find((s) => s.c === c);
        if (next && next.state !== GONE && h.pen.on && next.t + lag - h.t < 200) { const p = this.place(o, next, now), k = Math.min(1, Math.max(0, (now - h.t) / Math.max(1, next.t + lag - h.t))); if (p.loose === o.loose) { x += (p.x - x) * k; y += (p.y - y) * k; } }
        else if (!next) { const since = now - h.t, coast = 45 * (1 - Math.exp(-since / 45)) * Math.exp(-since / 120); if (since < 700) busy = true; x += h.vx * coast; y += h.vy * coast; }
        if (h.pen.frame(now, x, y)) busy = true;
        if (h.pen.on !== h.shown) { h.shown = h.pen.on; h.dot.style.opacity = h.shown ? '1' : '0'; if (h.shown) { h.dx = x; h.dy = y; } }
        const ease = 1 - Math.exp(-dt / 28); h.dx += (x - h.dx) * ease; h.dy += (y - h.dy) * ease;
        if (h.shown) { h.dot.style.transform = `translate(${h.dx.toFixed(1)}px, ${h.dy.toFixed(1)}px)`; if (Math.abs(x - h.dx) + Math.abs(y - h.dy) > 0.1) busy = true; }
      }
      if (o.q.length) busy = true;
    }
    return busy;
  }
}
