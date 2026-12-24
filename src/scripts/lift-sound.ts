/* The lift's sounds, synthesised. Only downloaded once someone turns the speaker on. */

let ctx: AudioContext | null = null;
let out: GainNode;
let noise: AudioBuffer;

function on() {
  if (!ctx) {
    ctx = new AudioContext();
    out = ctx.createGain();
    out.gain.value = 0.35;
    out.connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  void ctx.resume();
  return ctx;
}

function hiss(freq: number, q: number, peak: number, attack: number, hold: number, release: number) {
  const c = on(), t = c.currentTime;
  const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  src.buffer = noise; src.loop = true;
  f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(peak, t + attack);
  g.gain.setValueAtTime(peak, t + attack + hold);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + hold + release);
  src.connect(f).connect(g).connect(out);
  src.start(t); src.stop(t + attack + hold + release);
}

export function click() {
  hiss(2600, 1.2, 0.5, 0.001, 0.004, 0.03);
  hiss(320, 2, 0.8, 0.001, 0.008, 0.05);
}

/** Doors and motor: a low rumble for as long as the ride takes. */
export function motor(seconds: number) {
  hiss(110, 1.1, 0.9, 0.09, Math.max(0, seconds - 0.1), 0.28);
}

/** One bell going up, two coming down, the way real lifts tell you. */
export function ding(up: boolean) {
  const c = on();
  (up ? [1318.5] : [1318.5, 1046.5]).forEach((f, i) => {
    const t = c.currentTime + i * 0.17;
    [1, 2.76].forEach((m, k) => {
      const o = c.createOscillator(), g = c.createGain();
      o.frequency.value = f * m;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(k ? 0.05 : 0.28, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t + (k ? 0.35 : 1.1));
      o.connect(g).connect(out);
      o.start(t); o.stop(t + 1.2);
    });
  });
}
