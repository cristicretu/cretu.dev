/* Straight lines between visitors: one WebRTC channel each, that would rather lose a point than wait for it.
   Two people meet by leaving a note for each other on the broker. If a line can't be made, the broker keeps carrying their ink. */
const ICE: RTCConfiguration = { iceServers: [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }] };
const MOST = 12, PATIENCE = 9000;
export const canMesh = typeof RTCPeerConnection !== 'undefined';

type Line = { pc: RTCPeerConnection; dc: RTCDataChannel; n: number; open: boolean; timer: number };
export type Note = { f: number; n: number; k: 'offer' | 'answer'; s: string };

export class Mesh {
  private lines = new Map<number, Line>(); private tries = new Map<number, { n: number; at: number }>();
  constructor(private me: () => number, private post: (to: number, note: Note) => void, private got: (from: number, b: Uint8Array) => void) {}

  has(id: number) { return !!this.lines.get(id)?.open; }
  send(id: number, b: Uint8Array) { const l = this.lines.get(id); if (l?.open && l.dc.bufferedAmount < 16384) l.dc.send(b as Uint8Array<ArrayBuffer>); }
  close(id: number) { const l = this.lines.get(id); if (!l) return; this.lines.delete(id); clearTimeout(l.timer); l.dc.onclose = l.dc.onmessage = l.dc.onopen = null; l.pc.close(); }
  clear() { for (const id of [...this.lines.keys()]) this.close(id); this.tries.clear(); }

  /** The lower number calls. Two attempts, then the broker it is. */
  async call(id: number) {
    const t = this.tries.get(id) ?? { n: 0, at: -Infinity };
    if (!canMesh || this.me() >= id || this.lines.has(id) || this.lines.size >= MOST || t.n > 1 || performance.now() - t.at < 15000) return;
    this.tries.set(id, { n: t.n + 1, at: performance.now() });
    const l = this.line(id, t.n + 1); if (!l) return;
    try { await l.pc.setLocalDescription(await l.pc.createOffer()); await gathered(l.pc); if (this.lines.get(id) === l) this.post(id, { f: this.me(), n: l.n, k: 'offer', s: l.pc.localDescription!.sdp }); } catch { this.lost(id, l); }
  }
  /** Every note comes once per broker, so the second copy finds nothing to do. */
  async note(m: Note) {
    if (!canMesh || typeof m?.s !== 'string' || !Number.isInteger(m.f) || !Number.isInteger(m.n)) return;
    let l = this.lines.get(m.f);
    if (m.k === 'answer') { if (l && l.n === m.n && l.pc.signalingState === 'have-local-offer') try { await l.pc.setRemoteDescription({ type: 'answer', sdp: m.s }); } catch { this.lost(m.f, l); } return; }
    if (m.k !== 'offer' || m.f >= this.me() || l && l.n >= m.n || !l && this.lines.size >= MOST + 4) return;
    this.close(m.f); l = this.line(m.f, m.n) ?? undefined; if (!l) return;
    try {
      await l.pc.setRemoteDescription({ type: 'offer', sdp: m.s }); await l.pc.setLocalDescription(await l.pc.createAnswer()); await gathered(l.pc);
      if (this.lines.get(m.f) === l) this.post(m.f, { f: this.me(), n: m.n, k: 'answer', s: l.pc.localDescription!.sdp });
    } catch { this.lost(m.f, l); }
  }

  private lost(id: number, l: Line) { if (this.lines.get(id) === l) this.close(id); }
  private line(id: number, n: number): Line | null {
    let pc: RTCPeerConnection; try { pc = new RTCPeerConnection(ICE); } catch { return null; }
    const dc = pc.createDataChannel('ink', { negotiated: true, id: 0, ordered: false, maxRetransmits: 0 }); dc.binaryType = 'arraybuffer';
    const l: Line = { pc, dc, n, open: false, timer: window.setTimeout(() => { if (!l.open) this.lost(id, l); }, PATIENCE) };
    dc.onopen = () => { l.open = true; }; dc.onclose = () => this.lost(id, l);
    dc.onmessage = (e) => { if (e.data instanceof ArrayBuffer) this.got(id, new Uint8Array(e.data)); };
    // 'disconnected' often heals by itself, but until it does the broker takes over.
    pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed') this.lost(id, l); else l.open = dc.readyState === 'open' && pc.connectionState === 'connected'; };
    this.lines.set(id, l); return l;
  }
}
const gathered = (pc: RTCPeerConnection) => new Promise<void>((done) => {
  if (pc.iceGatheringState === 'complete') return done();
  const t = setTimeout(done, 1200); pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); done(); } });
});
