/* The ink itself, drawn by the GPU. Every bit of a line is one shape with a birthday, and the shader works out from its age how far it has bled and how much of it has dried,
   so a line is only ever written once. Where shapes overlap the darker one wins, so a stroke made of a hundred pieces has no seams. */
const MOST = 32768, SIZE = 14, BYTES = SIZE * 4;
/** Longest a mark can last, in seconds. */
const LIFE = 9;

/** Obsidian, indigo, vermilion, ochre, pine, slate, madder, umber: on white paper, and on black. */
export const PIGMENTS = [['#1f1e1b', '#d8d5cc'], ['#2b3d68', '#8ea2cd'], ['#b2402b', '#d97a65'], ['#a5742a', '#cfa55b'], ['#2d5341', '#80aa95'], ['#586670', '#a2afb8'], ['#7c2f40', '#c0808d'], ['#694a36', '#b89a81']] as const;
export const pigment = (id: number) => { let h = id; h = Math.imul(h ^ (h >>> 16), 0x45d9f3b); return ((h ^ (h >>> 16)) >>> 0) % PIGMENTS.length; };
const rgb = (h: string) => [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16) / 255);

export type Tip = { x: number; y: number; r: number; wet: number; t: number };

const VERT = `#version 300 es
precision highp float;
layout(location=0) in vec4 a; layout(location=1) in vec4 b; layout(location=2) in vec4 t; layout(location=3) in vec2 k;
uniform vec2 size; uniform float now;
out vec2 p; flat out vec4 A; flat out vec4 B; flat out vec4 T; flat out vec2 K;
void main() {
  A = a; B = b; T = t; K = k;
  vec2 d = b.xy - a.xy; float l = length(d); vec2 u = l > .001 ? d / l : vec2(1, 0), v = vec2(-u.y, u.x);
  float r = max(a.z, b.z) * (k.y > .5 ? 1.75 : 1.35) + 3.;
  vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  p = a.xy + u * mix(-r, l + r, c.x) + v * mix(-r, r, c.y);
  gl_Position = now - max(t.x, t.y) > ${LIFE}.5 ? vec4(2, 2, 2, 1) : vec4(p / size * vec2(2, -2) + vec2(-1, 1), 0, 1);
}`;
const FRAG = `#version 300 es
precision highp float;
in vec2 p; flat in vec4 A; flat in vec4 B; flat in vec4 T; flat in vec2 K;
uniform float now, px, strength; uniform vec3 paper; uniform vec3 pigment[${PIGMENTS.length}];
out vec4 o;
float hash(vec2 v) { v = fract(v * vec2(.1031, .1030)); v += dot(v, v.yx + 33.33); return fract((v.x + v.y) * v.x); }
float noise(vec2 v) { vec2 i = floor(v), f = fract(v); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
void main() {
  vec2 ab = B.xy - A.xy; float q = dot(ab, ab), h = q > .0001 ? clamp(dot(p - A.xy, ab) / q, 0., 1.) : 0.;
  float wet = mix(A.w, B.w, h), age = max(0., now - mix(T.x, T.y, h)), bloom = K.y;
  float fibre = noise(p * .3 + 7.), cloud = noise(p * .06) * .6 + noise(p * .17 + 40.) * .4;
  // Wet ink creeps into the paper for the first moment, along the fibres.
  float r = mix(A.z, B.z, h) * (1. + .24 * wet * (1. - exp(-age * 2.6)));
  float rough = bloom > .5 ? (cloud - .5) * r * .42 + (fibre - .5) * .5 : (fibre - .5) * min(r, 4.) * .26 * wet;
  float d = length(p - A.xy - ab * h) - r + rough;
  float soft = .55 / px + wet * .3 + bloom * 2.4, cover = (1. - smoothstep(-soft, soft, d)) * min(1., r / .55);
  if (cover <= 0.) discard;
  // Pigment gathers at the edge of a puddle, and lies a little unevenly in a line.
  float rim = smoothstep(-max(r * .45, 1.5), 0., d), body = bloom > .5 ? .4 + .22 * cloud + .14 * rim * rim : 1. - .16 * wet * cloud;
  // Thin lines go first, and no line goes all at once.
  float life = mix(6., 8.4, max(wet, bloom)), left = 1. - smoothstep(life * .34, life, age + (cloud - .5) * 1.1);
  o = vec4(mix(paper, pigment[int(K.x)], clamp(cover * body * left * mix(.8, 1., wet) * (1. - .1 * (1. - exp(-age * 1.5))) * strength, 0., 1.)), 1);
}`;

export class Paper {
  private gl!: WebGL2RenderingContext; private at: Record<string, WebGLUniformLocation | null> = {}; private buf!: WebGLBuffer; private tipBuf!: WebGLBuffer;
  private data = new Float32Array(MOST * SIZE); private owner = new Uint32Array(MOST); private tips = new Float32Array(64 * SIZE); private tipN = 0;
  private head = 0; private tail = 0; private from = Infinity; private lost = false; private zero = performance.now(); private px = 1;
  private dark = matchMedia('(prefers-color-scheme: dark)');
  w = 0; h = 0;

  /** Null when the browser can't. */
  static on(canvas: HTMLCanvasElement, opts: { strength: number; sharp: number }, wake: () => void) { const p = new Paper(canvas, opts, wake); return p.gl ? p : null; }
  private constructor(readonly canvas: HTMLCanvasElement, private opts: { strength: number; sharp: number }, private wake: () => void) {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'low-power' }); if (!gl) return;
    this.gl = gl; if (!this.setup()) { this.gl = undefined!; return; }
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; });
    canvas.addEventListener('webglcontextrestored', () => { this.lost = false; this.setup(); this.from = this.tail; this.fit(); wake(); });
    this.dark.addEventListener('change', () => { this.tint(); this.draw(); wake(); });
    new ResizeObserver(() => this.fit()).observe(canvas); this.fit();
  }

  private setup() {
    const gl = this.gl, prog = gl.createProgram()!;
    for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]] as const) { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(prog, s); }
    gl.linkProgram(prog); if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false;
    gl.useProgram(prog); for (const u of ['size', 'now', 'px', 'strength', 'paper', 'pigment']) this.at[u] = gl.getUniformLocation(prog, u);
    this.buf = gl.createBuffer()!; gl.bindBuffer(gl.ARRAY_BUFFER, this.buf); gl.bufferData(gl.ARRAY_BUFFER, this.data.byteLength, gl.DYNAMIC_DRAW);
    this.tipBuf = gl.createBuffer()!; gl.bindBuffer(gl.ARRAY_BUFFER, this.tipBuf); gl.bufferData(gl.ARRAY_BUFFER, this.tips.byteLength, gl.DYNAMIC_DRAW);
    for (let k = 0; k < 4; k++) { gl.enableVertexAttribArray(k); gl.vertexAttribDivisor(k, 1); }
    gl.enable(gl.BLEND); gl.uniform1f(this.at.strength, this.opts.strength); this.tint(); return true;
  }
  private tint() {
    const gl = this.gl, dark = this.dark.matches, bg = getComputedStyle(document.body).backgroundColor.match(/[\d.]+/g)!.slice(0, 3).map((v) => +v / 255);
    gl.clearColor(bg[0], bg[1], bg[2], 1); gl.uniform3fv(this.at.paper, bg); gl.uniform3fv(this.at.pigment, PIGMENTS.flatMap((p) => rgb(p[dark ? 1 : 0])));
    gl.blendEquation(dark ? gl.MAX : gl.MIN); // the most ink wins, whichever way that is from the paper
  }
  private fit() {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight; if (!w || !h || this.lost) return;
    this.px = Math.min(devicePixelRatio || 1, this.opts.sharp); this.w = w; this.h = h;
    this.canvas.width = Math.round(w * this.px); this.canvas.height = Math.round(h * this.px);
    this.gl.viewport(0, 0, this.canvas.width, this.canvas.height); this.draw(); this.wake();
  }

  private write(to: Float32Array, o: number, a: Tip, b: Tip, color: number, bloom: number) {
    to[o] = a.x; to[o + 1] = a.y; to[o + 2] = a.r; to[o + 3] = a.wet; to[o + 4] = b.x; to[o + 5] = b.y; to[o + 6] = b.r; to[o + 7] = b.wet;
    to[o + 8] = (a.t - this.zero) / 1000; to[o + 9] = (b.t - this.zero) / 1000; to[o + 12] = color; to[o + 13] = bloom;
  }
  /** Lays down one piece. The number it returns can be used to change it, while it's still wet. */
  lay(a: Tip, b: Tip, color: number, owner: number, bloom = 0) {
    const n = this.head++; if (this.head - this.tail > MOST) this.tail = this.head - MOST;
    this.write(this.data, (n % MOST) * SIZE, a, b, color, bloom); this.owner[n % MOST] = owner; this.from = Math.min(this.from, n); return n;
  }
  swell(n: number, r: number) { if (n < this.tail) return; const o = (n % MOST) * SIZE; this.data[o + 2] = this.data[o + 6] = r; this.from = Math.min(this.from, n); }
  /** Makes a piece thinner at either end, once it turns out to be the last bit of a line. */
  thin(n: number, a: number, b: number) { if (n < this.tail) return; const o = (n % MOST) * SIZE; this.data[o + 2] *= a; this.data[o + 6] *= b; this.from = Math.min(this.from, n); }
  /** The end of a line that is still being drawn. Only for this frame. */
  tip(a: Tip, b: Tip, color: number) { if (this.tipN < 64) this.write(this.tips, this.tipN++ * SIZE, a, b, color, 0); }
  /** Everything someone drew dries at once. */
  wipe(owner: number) {
    const now = (performance.now() - this.zero) / 1000;
    for (let n = this.tail; n < this.head; n++) if (this.owner[n % MOST] === owner) { const o = (n % MOST) * SIZE, wet = Math.max(this.data[o + 3], this.data[o + 13]), t = now - (6 + 2.4 * wet) * 0.8; if (this.data[o + 8] > t) this.data[o + 8] = this.data[o + 9] = t; }
    this.from = this.tail; this.wake();
  }

  /** True while there is anything left to dry. */
  draw() {
    const gl = this.gl; if (this.lost) return false; const now = (performance.now() - this.zero) / 1000;
    while (this.tail < this.head && now - this.data[(this.tail % MOST) * SIZE + 9] > LIFE + 0.5) this.tail++;
    gl.clear(gl.COLOR_BUFFER_BIT); gl.uniform2f(this.at.size, this.w, this.h); gl.uniform1f(this.at.now, now); gl.uniform1f(this.at.px, this.px);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    this.spans(Math.max(this.from, this.tail), (at, n) => gl.bufferSubData(gl.ARRAY_BUFFER, at * BYTES, this.data, at * SIZE, n * SIZE)); this.from = Infinity;
    this.spans(this.tail, (at, n) => this.shapes(at, n));
    if (this.tipN) { gl.bindBuffer(gl.ARRAY_BUFFER, this.tipBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.tips, 0, this.tipN * SIZE); this.shapes(0, this.tipN); }
    const busy = this.tail < this.head || this.tipN > 0; this.tipN = 0; return busy;
  }
  /** The buffer goes round, so a stretch of it can be in two pieces. */
  private spans(from: number, run: (at: number, n: number) => void) {
    const n = this.head - from; if (!(n > 0)) return; const at = from % MOST, first = Math.min(n, MOST - at); run(at, first); if (n > first) run(0, n - first);
  }
  private shapes(at: number, n: number) { const gl = this.gl; for (let k = 0; k < 4; k++) gl.vertexAttribPointer(k, k === 3 ? 2 : 4, gl.FLOAT, false, BYTES, at * BYTES + k * 16); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); }

  png() { this.draw(); return new Promise<Blob | null>((done) => this.canvas.toBlob(done, 'image/png')); }
}
