/* A pen turns points into ink. Slow is wide and wet, fast is a hairline, and a line gets thin at both ends. */
import type { Paper, Tip } from './paper';
import { DOWN, GONE } from './wire';

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** Every so often along a line, for the sound. */
export type Pluck = (owner: number, x: number, y: number, speed: number, down: boolean) => void;

export class Pen {
  x = 0; y = 0; on = false; down = false;
  private a: Tip | null = null; private p: Tip | null = null; // where the ink has got to, and the last point
  private v = 0; private still = 0; private rest = true; private trail: { n: number; long: number }[] = []; private far = 0;
  private hold: { x: number; y: number; t: number; n: number; k: number } | null = null;
  constructor(private paper: Paper, private color: number, private owner: number, private pluck?: Pluck) {}

  add(x: number, y: number, t: number, state: number, press = 0.5, scale = 1) {
    if (state === GONE) { this.dot(); this.lift(); this.on = this.down = false; this.hold = null; return; }
    this.x = x; this.y = y; this.on = true;
    const down = state === DOWN;
    if (down && !this.down) { this.lift(); this.hold = { x, y, t, n: -1, k: scale }; this.far = 0; this.pluck?.(this.owner, x / this.paper.w, y / this.paper.h, 0, true); }
    if (!down && this.down) { this.dot(); this.lift(); this.hold = null; }
    this.down = down;
    const p = this.p;
    if (!p) { this.a = this.p = { x, y, r: (down ? 1.2 : 0.2) * scale, wet: 0.6, t }; this.v = 0; this.still = t; this.rest = false; return; }
    const d = Math.hypot(x - p.x, y - p.y), dt = Math.max(1, t - p.t); if (d < 0.4) return;
    if (this.hold && Math.hypot(x - this.hold.x, y - this.hold.y) > 7) this.hold = null;
    if (this.rest) { p.t = Math.max(p.t, t - 16); this.a = { ...p }; this.rest = false; }
    this.still = t; this.v = mix(this.v, d / dt, 1 - Math.exp(-dt / 35));
    const slow = 1 / (1 + (this.v * 1.9) ** 1.6), want = (down ? mix(0.5, 6.4, slow) * mix(0.75, 1.3, press) : mix(0.35, 2.4, slow)) * scale;
    const q: Tip = { x, y, t, r: mix(p.r, want, 1 - Math.exp(-(dt + d * 0.4) / 70)), wet: mix(p.wet, mix(0.08, down ? 1 : 0.7, slow), 0.35) };
    this.curve(p, { x: (p.x + x) / 2, y: (p.y + y) / 2, t: (p.t + t) / 2, r: (p.r + q.r) / 2, wet: (p.wet + q.wet) / 2 }); this.p = q;
    this.far += d; if (this.far > 120) { this.far = 0; this.pluck?.(this.owner, x / this.paper.w, y / this.paper.h, this.v, down); }
  }
  /** A tap that went nowhere. */
  private dot() { const h = this.hold; if (!h || h.n >= 0) return; const t: Tip = { x: h.x, y: h.y, r: 2.8 * h.k, wet: 1, t: h.t }; this.paper.lay(t, t, this.color, this.owner); }
  /** From where the ink is to `b`, bending towards `c`. */
  private curve(c: Tip, b: Tip) {
    const a = this.a!, long = Math.hypot(c.x - a.x, c.y - a.y) + Math.hypot(b.x - c.x, b.y - c.y), n = Math.min(24, Math.max(1, Math.ceil(long / 5))); let last = a;
    for (let k = 1; k <= n; k++) {
      const t = k / n, u = 1 - t, to: Tip = { x: u * u * a.x + 2 * u * t * c.x + t * t * b.x, y: u * u * a.y + 2 * u * t * c.y + t * t * b.y, r: mix(a.r, b.r, t), wet: mix(a.wet, b.wet, t), t: mix(a.t, b.t, t) };
      this.trail.push({ n: this.paper.lay(last, to, this.color, this.owner), long: Math.hypot(to.x - last.x, to.y - last.y) }); last = to;
    }
    this.a = last; if (this.trail.length > 60) this.trail.splice(0, 30);
  }
  /** Finishes the line. The faster it was going, the longer it takes to come to a point. */
  lift() {
    const a = this.a, p = this.p; this.a = this.p = null; if (!a || !p || this.rest) { this.trail = []; return; }
    const last = Math.hypot(p.x - a.x, p.y - a.y); if (last > 0.3) this.trail.push({ n: this.paper.lay(a, p, this.color, this.owner), long: last });
    const over = Math.min(90, 6 + this.v * 60), at = (s: number) => Math.max(0.12, Math.min(1, s / over) ** 0.7); let s = 0;
    for (let k = this.trail.length - 1; k >= 0 && s < over; k--) { const t = this.trail[k]; this.paper.thin(t.n, at(s + t.long), at(s)); s += t.long; }
    this.trail = [];
  }
  /** Once a frame. `x`, `y` is where the pen is right now, which can be a little past its last point. Says whether it needs another one. */
  frame(now: number, x = this.x, y = this.y) {
    if (this.p && !this.rest && now - this.still > 180) { const p = this.p; this.lift(); this.a = this.p = { ...p, r: 0.2 }; this.v = 0; this.rest = true; } // stopped, but still here: the next line starts where this one ended
    if (this.a && this.p && !this.rest && Math.hypot(x - this.a.x, y - this.a.y) > 0.5) this.paper.tip(this.a, { ...this.p, x, y, r: this.p.r * 0.35 }, this.color);
    const h = this.hold; // a pen that rests on the paper leaves a puddle
    if (h) {
      const age = now - h.t, r = (3 + 27 * (1 - Math.exp(-Math.max(0, age - 280) / 900))) * h.k;
      if (age < 280) return true;
      if (h.n < 0) { const t: Tip = { x: h.x, y: h.y, r, wet: 0.9, t: h.t }; h.n = this.paper.lay(t, t, this.color, this.owner, 1); } else this.paper.swell(h.n, r);
      if (age > 3200) this.hold = null;
    }
    return !!this.p && !this.rest || !!this.hold;
  }
}
