/* Just enough MQTT 3.1.1 over a WebSocket to use a public broker as a notice board: publish, subscribe, stay connected. */
const enc = new TextEncoder(), dec = new TextDecoder();
const str = (s: string) => { const b = enc.encode(s); return [b.length >> 8, b.length & 255, ...b]; };
function packet(type: number, ...parts: ArrayLike<number>[]) {
  const size = parts.reduce((n, p) => n + p.length, 0), len: number[] = []; let x = size;
  do { len.push((x % 128) | (x > 127 ? 128 : 0)); x = Math.floor(x / 128); } while (x);
  const out = new Uint8Array(1 + len.length + size); out[0] = type; out.set(len, 1); let o = 1 + len.length;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

export class Broker {
  up = false;
  private ws: WebSocket | null = null; private topics = new Set<string>(); private want = false; private wait = 1000; private n = 1;
  private ping = 0; private again = 0; private heard = 0;
  constructor(private url: string, private got: (topic: string, body: Uint8Array) => void, private ready: () => void) {}

  open() { if (this.want) return; this.want = true; this.wait = 1000; this.dial(); }
  close() { this.want = false; clearTimeout(this.again); if (this.up) this.send(packet(0xe0)); this.drop(); }
  listen(topics: string[]) {
    const next = new Set(topics), off = [...this.topics].filter((t) => !next.has(t)), on = topics.filter((t) => !this.topics.has(t)); this.topics = next;
    if (!this.up) return;
    if (off.length) this.send(packet(0xa2, this.tag(), off.flatMap(str)));
    if (on.length) this.subscribe(on);
  }
  publish(topic: string, body: Uint8Array) { if (this.up && this.ws!.bufferedAmount < 65536) this.send(packet(0x30, str(topic), body)); }

  private tag() { this.n = (this.n % 65535) + 1; return [this.n >> 8, this.n & 255]; }
  private subscribe(t: string[]) { this.send(packet(0x82, this.tag(), t.flatMap((s) => [...str(s), 0]))); }
  private send(b: Uint8Array) { if (this.ws?.readyState === 1) this.ws.send(b as Uint8Array<ArrayBuffer>); }
  private drop() { clearInterval(this.ping); const ws = this.ws; this.ws = null; this.up = false; if (ws) { ws.onopen = ws.onmessage = ws.onclose = null; ws.close(); } }
  private retry() { this.drop(); if (!this.want) return; clearTimeout(this.again); this.again = window.setTimeout(() => this.dial(), this.wait); this.wait = Math.min(this.wait * 2, 30000); }

  private dial() {
    this.drop(); let rest = new Uint8Array(0), ws: WebSocket;
    try { ws = new WebSocket(this.url, 'mqtt'); } catch { return this.retry(); }
    this.ws = ws; ws.binaryType = 'arraybuffer'; this.heard = Date.now();
    ws.onopen = () => this.send(packet(0x10, [0, 4, 0x4d, 0x51, 0x54, 0x54, 4, 2, 0, 30], str(`ink${Math.random().toString(36).slice(2, 14)}`)));
    ws.onclose = () => this.retry();
    // A phone that changes networks can leave a socket open that nothing comes out of.
    this.ping = window.setInterval(() => { if (Date.now() - this.heard > 32000) this.retry(); else if (this.up) this.send(packet(0xc0)); }, 12000);
    ws.onmessage = (e) => {
      this.heard = Date.now(); const got = new Uint8Array(e.data as ArrayBuffer); let b = got;
      if (rest.length) { b = new Uint8Array(rest.length + got.length); b.set(rest); b.set(got, rest.length); }
      let o = 0;
      while (o + 2 <= b.length) {
        let size = 0, by = 1, p = o + 1, whole = false;
        while (p < b.length && p <= o + 4) { const d = b[p++]; size += (d & 127) * by; by *= 128; if (d < 128) { whole = true; break; } }
        if (!whole && p > o + 4 || size > 65536) return this.retry();
        if (!whole || p + size > b.length) break;
        this.take(b[o], b.subarray(p, p + size)); if (this.ws !== ws) return; o = p + size;
      }
      rest = b.slice(o);
    };
  }
  private take(head: number, b: Uint8Array) {
    const type = head >> 4;
    if (type === 2) { if (b[1]) return this.retry(); this.up = true; this.wait = 1000; if (this.topics.size) this.subscribe([...this.topics]); }
    else if (type === 9) this.ready();
    else if (type === 3 && b.length > 2) { const n = (b[0] << 8) | b[1], at = 2 + n + ((head >> 1) & 3 ? 2 : 0); if (at <= b.length) this.got(dec.decode(b.subarray(2, 2 + n)), b.subarray(at)); }
  }
}
