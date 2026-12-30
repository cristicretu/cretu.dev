/* Small wooden notes, made on the spot. Everyone plays the same five notes on the same slow clock, so a crowd turns into a chord and not a racket. */
import type { Pluck } from './pen';

const SCALE = [0, 2, 4, 7, 9], ROOT = 146.83, NOTES = 13; // D major pentatonic, up from the D below middle C
const TICK = 0.15, AT_ONCE = 3;
const pitch = (n: number) => ROOT * 2 ** (Math.floor(n / 5) + SCALE[n % 5] / 12);

export class Sound {
  private want = false;
  private ctx: AudioContext | null = null; private out!: GainNode; private full = new Map<number, number>(); private last = new Map<number, number>(); private rest = 0;
  /** `changed` is called when it really starts or stops, which a phone can decide by itself. */
  constructor(private changed: () => void) {}
  /** Wanted, and the browser is playing it. */
  get on() { return this.want && this.ctx?.state === 'running'; }

  /** Browsers only allow this from a press. An iPhone doesn't count drawing as one, only a tap. */
  start() {
    clearTimeout(this.rest); this.want = true;
    // An iPhone mutes web sounds with its silent switch, unless they're the point of the page.
    const session = (navigator as { audioSession?: { type: string } }).audioSession; if (session) session.type = 'playback';
    if (!this.ctx) {
      const c = (this.ctx = new AudioContext()), squash = c.createDynamicsCompressor(), wood = c.createBiquadFilter(), echo = c.createDelay(1), back = c.createGain(), dull = c.createBiquadFilter(), wet = c.createGain();
      this.out = c.createGain(); this.out.gain.value = 0; wood.type = dull.type = 'lowpass'; wood.frequency.value = 2600; dull.frequency.value = 1100; echo.delayTime.value = TICK * 3; back.gain.value = 0.34; wet.gain.value = 0.3;
      this.out.connect(wood).connect(squash).connect(c.destination); wood.connect(echo).connect(dull).connect(back).connect(echo); dull.connect(wet).connect(squash);
      c.onstatechange = () => this.changed();
    }
    this.ctx.resume().catch(() => {}); this.level(0.5); this.changed();
  }
  /** Lets go of the speaker too, so music that was playing can come back. */
  stop() { this.want = false; this.level(0); this.changed(); clearTimeout(this.rest); this.rest = window.setTimeout(() => void this.ctx?.suspend(), 400); }
  /** After a trip to the background, or when the first try wasn't allowed. */
  nudge() { if (this.want && !this.on) this.ctx?.resume().catch(() => {}); }
  private level(v: number) { if (this.ctx) this.out.gain.setTargetAtTime(v, this.ctx.currentTime, 0.06); }

  /** Higher on the page is higher, and a quick hand reaches a few notes further up. Left is left. */
  pluck: Pluck = (who, x, y, speed, down) => {
    const c = this.ctx; if (!c || !this.on || document.hidden) return;
    let k = Math.ceil((c.currentTime + 0.01) / TICK); if (k - (this.last.get(who) ?? -9) < 2) return;
    while ((this.full.get(k) ?? 0) >= AT_ONCE) if (++k > c.currentTime / TICK + 4) return;
    for (const old of this.full.keys()) if (old < k - 8) this.full.delete(old);
    if (this.last.size > 80) this.last.clear();
    this.full.set(k, (this.full.get(k) ?? 0) + 1); this.last.set(who, k);
    const n = Math.min(NOTES - 1, Math.max(0, Math.round((1 - y) * 8 + Math.min(4, speed * 1.4)))), f = pitch(n), t = k * TICK, loud = (down ? 0.3 : 0.15) * (1 - n * 0.03), pan = c.createStereoPanner();
    pan.pan.value = Math.min(0.85, Math.max(-0.85, x * 2 - 1)); pan.connect(this.out);
    // A bar of wood: the note, two octaves up for the knock, and a very short click.
    const ring = 1.5 - n * 0.06;
    for (const [by, gain, long] of [[1, 1, ring], [3.98, 0.2, 0.16], [9.6, 0.05, 0.05]]) {
      const o = c.createOscillator(), g = c.createGain(); o.frequency.value = f * by; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(loud * gain, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + long);
      o.connect(g).connect(pan); o.start(t); o.stop(t + long + 0.02); if (by === 1) o.onended = () => pan.disconnect();
    }
  };
}
