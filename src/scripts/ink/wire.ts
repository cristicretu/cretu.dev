/* What visitors say to each other, as small as it can be: a 10 byte head, then 7 bytes for every point of the pen.
   Anyone can write to a public broker, so nothing here is trusted: a packet that doesn't add up is dropped, and there is no text in it at all. */
export const HELLO = 1, MOVE = 2, BYE = 3, CLEAR = 4;
export const HOVER = 0, DOWN = 1, GONE = 2;

/** One point of a pen. `n` counts up, `t` is the sender's own clock, `c` tells fingers apart. */
export type Sample = { n: number; t: number; x: number; y: number; state: number; c: number; press: number };
export type Me = { id: number; ink: boolean; mesh: boolean; w: number; h: number };
export type Packet = Me & { type: number; age: number; samples: Sample[] };

const VERSION = 1, HEAD = 10, POINT = 7, MOST = 96;
const u16 = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 65535);
/** How far `a` is ahead of `b`, when both wrap around at 65536. */
export const ahead = (a: number, b: number) => ((a - b) << 16) >> 16;

function head(size: number, type: number, me: Me) {
  const v = new DataView(new ArrayBuffer(size));
  v.setUint8(0, (VERSION << 4) | type); v.setUint32(1, me.id); v.setUint8(5, (me.ink ? 1 : 0) | (me.mesh ? 2 : 0));
  v.setUint16(6, Math.min(65535, me.w)); v.setUint16(8, Math.min(65535, me.h));
  return v;
}
export const word = (type: number, me: Me) => new Uint8Array(head(HEAD, type, me).buffer);
export function hello(me: Me, age: number) { const v = head(HEAD + 2, HELLO, me); v.setUint16(HEAD, Math.min(65535, age)); return new Uint8Array(v.buffer); }
export function moves(me: Me, list: Sample[]) {
  const s = list.slice(-MOST), v = head(HEAD + 7 + s.length * POINT, MOVE, me); let o = HEAD, t = s[0].t;
  v.setUint16(o, s[0].n); v.setUint32(o + 2, t); v.setUint8(o + 6, s.length); o += 7;
  for (const p of s) {
    const dt = Math.min(65535, Math.max(0, Math.round(p.t - t))); t += dt;
    v.setUint16(o, dt); v.setUint16(o + 2, u16(p.x)); v.setUint16(o + 4, u16(p.y));
    v.setUint8(o + 6, p.state | (p.c << 2) | (Math.round(p.press * 15) << 4)); o += POINT;
  }
  return new Uint8Array(v.buffer);
}

export function read(b: Uint8Array): Packet | null {
  if (b.length < HEAD || b[0] >> 4 !== VERSION) return null;
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength), type = b[0] & 15;
  const p: Packet = { type, id: v.getUint32(1), ink: !!(b[5] & 1), mesh: !!(b[5] & 2), w: v.getUint16(6), h: v.getUint16(8), age: 0, samples: [] };
  if (!p.id || p.w < 50 || p.h < 50) return null;
  if (type === HELLO) { if (b.length !== HEAD + 2) return null; p.age = v.getUint16(HEAD); return p; }
  if (type !== MOVE) return (type === BYE || type === CLEAR) && b.length === HEAD ? p : null;
  if (b.length < HEAD + 7) return null;
  const first = v.getUint16(HEAD), count = b[HEAD + 6]; let t = v.getUint32(HEAD + 2);
  if (!count || count > MOST || b.length !== HEAD + 7 + count * POINT) return null;
  for (let k = 0, o = HEAD + 7; k < count; k++, o += POINT) {
    const f = b[o + 6], state = f & 3; if (state > GONE) return null;
    t += v.getUint16(o);
    p.samples.push({ n: (first + k) & 65535, t, x: v.getUint16(o + 2) / 65535, y: v.getUint16(o + 4) / 65535, state, c: (f >> 2) & 3, press: (f >> 4) / 15 });
  }
  return p;
}
