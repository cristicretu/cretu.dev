/* Who is here. Tabs in one browser talk over a BroadcastChannel, everyone else over two public brokers at once, and people drawing on /ink also over
   straight lines to each other. The same point can arrive all three ways; it's numbered, so only the first copy counts. */
import { Broker } from './mqtt';
import { canMesh, Mesh, type Note } from './mesh';
import { ahead, BYE, CLEAR, HELLO, hello, moves, MOVE, read, word, type Me, type Sample } from './wire';

const BROKERS = ['wss://broker.hivemq.com:8884/mqtt', 'wss://broker.emqx.io:8084/mqtt'];
const BEAT = 1200, GONE_AFTER = 4000, FULL = 40, KNOWN = 64;
/** A preview or a laptop is a different place from the real site. */
const ROOT = `cretu.dev/ink/1/${location.host.replace(/^www\./, '')}`;

export type Peer = { id: number; ink: boolean; w: number; h: number; mesh: boolean; seen: number; since: number; local: boolean; last: number; heard: number[] };
type Hooks = { count(n: number): void; samples(p: Peer, s: Sample[]): void; clear(p: Peer): void; gone(p: Peer): void };

export class Room {
  readonly peers = new Map<number, Peer>();
  readonly me: Me;
  private no = 0; private since = 0; private alone = 0; private here = false;
  private tabs = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('ink');
  private brokers: Broker[]; private mesh: Mesh;
  private log: Sample[] = []; private waits = [0, 1, 2, 3].map(() => ({ t: -1e9, state: -1, timer: 0 })); private n = Math.floor(Math.random() * 65536); private quick = 0; private slow = 0; private quickT = 0; private slowT = 0; private echoT = 0; private helloT = 0; private closeT = 0;

  constructor(ink: boolean, private on: Hooks) {
    this.me = { id: crypto.getRandomValues(new Uint32Array(1))[0] || 1, ink, mesh: ink && canMesh, w: innerWidth, h: innerHeight };
    this.mesh = new Mesh(() => this.me.id, (to, note) => this.post(to, note), (from, b) => { const p = read(b); if (p?.id === from) this.take(b, -1); });
    this.brokers = BROKERS.map((url, k) => new Broker(url, (topic, b) => this.heard(k, topic, b), () => this.greet(0)));
    this.tabs?.addEventListener('message', (e) => { if (e.data instanceof Uint8Array) this.take(e.data, -2); });
    addEventListener('resize', () => { this.me.w = innerWidth; this.me.h = innerHeight; });
    // Here means looking at it. A tab in the background isn't.
    document.addEventListener('visibilitychange', () => (document.hidden ? this.leave() : this.arrive()));
    addEventListener('pagehide', () => { this.leave(); this.hangUp(); });
    addEventListener('pageshow', () => { if (!document.hidden) this.arrive(); });
    setInterval(() => this.beat(), BEAT); setInterval(() => this.sweep(), 500);
    if (!document.hidden) this.arrive();
  }

  /** A new point of my pen. About 60 a second go out; one that comes too soon waits, so where the pen stops is never lost. */
  add(s: Omit<Sample, 'n'>) {
    if (!this.here) return; const w = this.waits[s.c], soon = s.t - w.t < 14 && s.state === w.state; clearTimeout(w.timer);
    if (soon) { w.timer = window.setTimeout(() => this.put(s), 14); return; }
    this.put(s);
  }
  private put(s: Omit<Sample, 'n'>) {
    if (!this.here) return; const w = this.waits[s.c]; w.t = s.t; w.state = s.state;
    this.n = (this.n + 1) & 65535; this.log.push({ ...s, t: Math.round(s.t), n: this.n }); if (this.log.length > 160) this.log.splice(0, 64);
    this.quick ||= this.n; this.slow ||= this.n; // the first one not sent yet; 0 is close enough to never
    if (!this.quickT) this.quickT = window.setTimeout(() => this.flush(true), 14);
    if (!this.slowT) this.slowT = window.setTimeout(() => this.flush(false), this.peers.size > 14 ? 150 : 75);
  }
  clear() { this.all(word(CLEAR, this.me)); }

  private arrive() {
    clearTimeout(this.closeT); if (this.here) return; this.here = true;
    this.enter(0); for (const b of this.brokers) b.open(); this.greet(0);
  }
  private leave() {
    if (!this.here) return; this.all(word(BYE, this.me)); this.here = false;
    for (const p of [...this.peers.values()]) this.forget(p); this.mesh.clear(); this.log = [];
    this.closeT = window.setTimeout(() => this.hangUp(), 20000);
  }
  private hangUp() { clearTimeout(this.closeT); for (const b of this.brokers) b.close(); }

  /* Rooms hold 40. When too many come at once, whoever came last moves on to the next one. */
  private get at() { return `${ROOT}/${this.no}`; }
  private enter(no: number) {
    if (no !== this.no) this.wire(word(BYE, this.me));
    this.no = no; this.since = this.alone = performance.now();
    for (const p of [...this.peers.values()]) if (!p.local) { this.mesh.close(p.id); this.forget(p); }
    const topics = [`${this.at}/here`, `${this.at}/home`, ...(this.me.ink ? [`${this.at}/ink`, `${this.at}/to/${this.me.id}`] : [])];
    for (const b of this.brokers) b.listen(topics);
    this.greet(50);
  }
  private sweep() {
    if (!this.here) return; const now = performance.now(); let before = 0, others = 0;
    for (const p of [...this.peers.values()]) {
      if (now - p.seen > GONE_AFTER) { this.mesh.close(p.id); this.forget(p); continue; }
      if (p.local) continue; others++;
      const older = this.since - p.since; if (Math.abs(older) < 2500 ? p.id < this.me.id : older > 0) before++;
      if (this.me.mesh && p.mesh) void this.mesh.call(p.id);
    }
    if (others) this.alone = now;
    if (before >= FULL && now - this.since > 2500) this.enter(this.no + 1);
    else if (this.no && now - this.alone > 20000) this.enter(0);
  }

  private greet(within: number) { if (!this.helloT) this.helloT = window.setTimeout(() => { this.helloT = 0; this.beat(); }, Math.random() * within); }
  private beat() { if (this.here) this.all(hello(this.me, (performance.now() - this.since) / 1000)); }
  /** To everyone, every way there is. */
  private all(b: Uint8Array) { this.tabs?.postMessage(b); for (const id of this.peers.keys()) this.mesh.send(id, b); this.wire(b); }
  private wire(b: Uint8Array) { for (const k of this.brokers) k.publish(`${this.at}/here`, b); }
  private post(to: number, note: Note) { const b = new TextEncoder().encode(JSON.stringify(note)); for (const k of this.brokers) k.publish(`${this.at}/to/${to}`, b); }

  /** Lines get every point as it comes, with the last few again in case one got lost. The broker gets a handful at a time, and only if someone needs it. */
  private flush(quick: boolean, echo = 0) {
    const from = quick ? this.quick : this.slow, fresh = from ? this.log.findIndex((s) => s.n === from) : this.log.length;
    const list = this.log.slice(Math.max(0, (fresh < 0 ? 0 : fresh) - 4)).slice(-90);
    if (quick) { this.quick = this.quickT = 0; } else { this.slow = this.slowT = 0; }
    if (!list.length || !this.here) return;
    const b = moves(this.me, list), far: Peer[] = [];
    if (quick) this.tabs?.postMessage(b);
    for (const p of this.peers.values()) { if (p.local || this.me.ink && !p.ink) continue; if (this.mesh.has(p.id)) { if (quick) this.mesh.send(p.id, b); } else far.push(p); }
    if (!quick && far.length) {
      const now = performance.now(), one = this.brokers.find((k, i) => k.up && far.every((p) => now - (p.heard[i] ?? -1e9) < 3000));
      for (const k of one ? [one] : this.brokers) k.publish(`${this.at}/${this.me.ink ? 'ink' : 'home'}`, b);
    }
    // The last point of a stroke has nothing after it to repeat it.
    if (quick) { clearTimeout(this.echoT); if (echo < 2) this.echoT = window.setTimeout(() => { if (!this.quick) this.flush(true, echo + 1); }, 90); }
  }

  private heard(broker: number, topic: string, b: Uint8Array) {
    if (!topic.startsWith(`${this.at}/`)) return;
    if (topic === `${this.at}/to/${this.me.id}`) { if (this.me.mesh && b.length < 16384) try { const m = JSON.parse(new TextDecoder().decode(b)) as Note; if (this.peers.has(m?.f)) void this.mesh.note(m); } catch {} return; }
    this.take(b, broker);
  }
  private take(b: Uint8Array, via: number) {
    const m = read(b); if (!m || m.id === this.me.id || !this.here) return;
    let p = this.peers.get(m.id); const now = performance.now();
    if (m.type === BYE) { if (p) { this.mesh.close(p.id); this.forget(p); } return; }
    if (!p) {
      if (this.peers.size >= KNOWN) return;
      p = { id: m.id, ink: m.ink, w: m.w, h: m.h, mesh: m.mesh, seen: now, since: now, local: via === -2, last: -1, heard: [] };
      this.peers.set(p.id, p); this.on.count(this.peers.size + 1); this.greet(250);
    }
    p.seen = now; p.w = m.w; p.h = m.h; p.ink = m.ink; p.mesh = m.mesh; if (via === -2) p.local = true; if (via >= 0) p.heard[via] = now;
    if (m.type === HELLO) p.since = now - m.age * 1000;
    if (m.type === CLEAR) this.on.clear(p);
    if (m.type === MOVE) {
      const last = p.last, fresh = last < 0 ? m.samples : m.samples.filter((s) => ahead(s.n, last) > 0); if (!fresh.length) return;
      p.last = fresh[fresh.length - 1].n; this.on.samples(p, fresh);
    }
  }
  private forget(p: Peer) { this.peers.delete(p.id); this.on.gone(p); this.on.count(this.peers.size + 1); }
}
