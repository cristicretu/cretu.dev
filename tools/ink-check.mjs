/* Opens the built site in separate browsers and draws in one while watching the others, over the real public brokers.
   After a build, with `astro preview` running: PLAYWRIGHT=/path/to/playwright-core/index.mjs node tools/ink-check.mjs [where to put pictures] */
import { mkdirSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';

const sharp = createRequire(createRequire(import.meta.url).resolve('astro'))('sharp'); // astro's own copy
const { chromium } = await import(process.env.PLAYWRIGHT ?? 'playwright-core');
const SITE = process.env.SITE ?? 'http://localhost:4321', out = process.argv[2] ?? '/tmp/ink-check'; mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--autoplay-policy=user-gesture-required'] });
const DESK = { viewport: { width: 1440, height: 900 }, colorScheme: 'light' }, PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, colorScheme: 'light' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let bad = 0; const errors = [];
const check = (name, ok, more = '') => { if (!ok) bad++; console.log(`${ok ? 'pass' : 'FAIL'}  ${name}${more !== '' ? `  (${more})` : ''}`); };

/** Counts open lines and points that came in on them, without the page having to know. */
const watch = () => { window.__lines = 0; window.__got = 0; const R = window.RTCPeerConnection; if (!R) return; const make = R.prototype.createDataChannel; R.prototype.createDataChannel = function (...a) { const d = make.apply(this, a); d.addEventListener('open', () => { window.__lines++; }); d.addEventListener('message', (e) => { if ((new Uint8Array(e.data)[0] & 15) === 2) window.__got++; }); return d; }; };
async function open(opts, path, { norelay, nomesh, ctx } = {}) {
  const c = ctx ?? await browser.newContext(opts); if (!ctx) { await c.addInitScript(watch); if (nomesh) await c.addInitScript(() => { delete window.RTCPeerConnection; }); if (norelay) await c.routeWebSocket(/.*/, () => {}); }
  const p = await c.newPage(); p.on('console', (m) => { if (['error', 'warning'].includes(m.type())) errors.push(`${path}: ${m.text()}`); }); p.on('pageerror', (e) => errors.push(`${path}: ${e.message}`));
  await p.goto(SITE + path); return p;
}
const count = (p, n, ms = 15000) => p.waitForFunction((n) => { const h = document.querySelector('.here'); return (n > 1 ? h?.textContent === `${n} here` : !h?.textContent || h.textContent === 'Ink'); }, n, { timeout: ms }).then(() => true, () => false);
/** How many pixels aren't paper. */
async function inked(p, clip) {
  const { data, info } = await sharp(await p.screenshot({ clip, scale: 'css' })).removeAlpha().raw().toBuffer({ resolveWithObject: true }); let n = 0;
  for (let k = 0; k < data.length; k += info.channels) if (Math.abs(data[k] - 243) + Math.abs(data[k + 1] - 243) + Math.abs(data[k + 2] - 241) > 40) n++; return n;
}
const MID = { x: 100, y: 250, width: 1200, height: 500 }, MIDPHONE = { x: 10, y: 250, width: 370, height: 450 };
async function wave(p, { x = 250, y = 480, w = 900, h = 130, turns = 2, ms = 900, down = true } = {}) {
  await p.mouse.move(x, y); if (down) await p.mouse.down(); const n = Math.round(ms / 12);
  for (let k = 1; k <= n; k++) { const t = k / n; await p.mouse.move(x + w * t, y - Math.sin(t * Math.PI * 2 * turns) * h * (1 - t * 0.4)); await sleep(7); }
  if (down) await p.mouse.up();
}
async function finger(p, points, ms = 700) {
  const c = await p.context().newCDPSession(p), at = ([x, y]) => [{ x, y, id: 1 }];
  await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(points[0]) });
  for (const q of points.slice(1)) { await c.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(q) }); await sleep(ms / points.length); }
  await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await c.detach();
}
const loop = (cx, cy, r, n = 60) => Array.from({ length: n }, (_, k) => { const a = (k / n) * Math.PI * 4; return [cx + Math.cos(a) * r * (0.4 + k / n), cy + Math.sin(a) * r * (0.4 + k / n)]; });
/** Moves like a hand: slow round the bends, quick between them. */
async function hand(p, at, ms) { const n = Math.round(ms / 12); await p.mouse.move(...at(0)); await p.mouse.down(); const q = (t) => t - 0.62 * Math.sin(t * Math.PI * 6) / (Math.PI * 6); for (let k = 1; k <= n; k++) { await p.mouse.move(...at(q(k / n))); await sleep(9); } await p.mouse.up(); }
const curl = (x, y, w, h) => (t) => { const a = t * Math.PI * 6; return [x + w * t + Math.sin(a) * h * 0.55, y - Math.cos(a) * h * (0.6 + 0.4 * t)]; };
const shut = (...ps) => Promise.all([...new Set(ps.map((p) => p.context()))].map((c) => c.close()));

const only = process.env.ONLY?.split(','), part = async (name, run) => { if (only && !only.includes(name)) return; console.log(`\n${name}`); try { await run(); } catch (e) { check(name, false, e.message.split('\n')[0]); } };

await part('tabs', async () => { // no network at all
  const a = await open(DESK, '/ink/', { norelay: true, nomesh: true }), b = await open(DESK, '/ink/', { ctx: a.context() });
  check('two tabs see each other with every socket blocked', await count(b, 2, 4000) && await count(a, 2, 4000));
  await wave(a); const n = await inked(b, MID); check('ink drawn in one shows in the other', n > 1500, `${n} px`); await shut(a);
});
for (const [name, nomesh] of [['mesh', false], ['relay', true]]) await part(name, async () => {
  const t0 = Date.now(), a = await open(DESK, '/ink/', { nomesh }), b = await open(DESK, '/ink/', { nomesh });
  check('two browsers see each other', await count(a, 2) && await count(b, 2), `${Date.now() - t0} ms from opening the first`);
  if (!nomesh) { const ok = await b.waitForFunction(() => window.__lines > 0, null, { timeout: 12000 }).then(() => true, () => false); check('a direct line opens', ok); await sleep(300); }
  check('paper is clean before', await inked(b, MID) === 0);
  const seen = b.evaluate(() => new Promise((done) => { const t = performance.now(); const f = () => { const d = document.querySelector('.nibs i'); if (d?.style.opacity === '1') done(performance.now() - t); else if (performance.now() - t < 5000) requestAnimationFrame(f); else done(-1); }; f(); }));
  await wave(a); const ms = await seen; check('the other cursor appears', ms >= 0, `${Math.round(ms)} ms after the first move`);
  await sleep(900); const at = await b.$eval('.nibs i', (e) => { const r = e.getBoundingClientRect(); return [r.x + 4, r.y + 4]; }); check('and stops where theirs did', Math.hypot(at[0] - 1150, at[1] - 480) < 2, at.map(Math.round).join(', ')); const n = await inked(b, MID), mine = await inked(a, MID); check('the same ink is on both', n > 1500 && Math.abs(n - mine) < mine * 0.25, `${mine} px drawn, ${n} px arrived`);
  if (!nomesh) check('points came over the direct line', await b.evaluate(() => window.__got) > 20, `${await b.evaluate(() => window.__got)} packets`);
  await b.screenshot({ path: `${out}/${name}-other.png` });
  await a.click('[data-clear]'); await sleep(2200); check('Clear mine clears it for both', await inked(a, MID) === 0 && await inked(b, MID) === 0);
  await wave(a); await a.mouse.move(700, 60); await sleep(9800); check('ink is gone ten seconds later', await inked(a, MID) === 0 && await inked(b, MID) === 0);
  await a.context().close(); check('closing a page is noticed', await count(b, 1, 2000)); await shut(b);
});
await part('phone', async () => {
  const a = await open(PHONE, '/ink/'), b = await open(DESK, '/ink/'); check('phone and desktop see each other', await count(a, 2) && await count(b, 2));
  await finger(a, loop(195, 430, 110)); await sleep(500); const n = await inked(b, { x: 400, y: 150, width: 700, height: 650 }); check('a finger draws on the desktop', n > 1000, `${n} px`);
  await a.click('[data-clear]'); await sleep(2200); const m0 = await inked(a, MIDPHONE); await wave(b, { x: 150, w: 1150, h: 200 }); await sleep(400); const m = await inked(a, MIDPHONE); check('a mouse draws on the phone, and all of it fits', m0 === 0 && m > 400 && await inked(a, { x: 0, y: 200, width: 4, height: 500 }) === 0 && await inked(a, { x: 386, y: 200, width: 4, height: 500 }) === 0, `${m0} px before, ${m} px after`);
  check('the page does not scroll or zoom under a finger', await a.evaluate(() => scrollX === 0 && scrollY === 0 && visualViewport.scale === 1));
  const small = await a.$$eval('.tools button, .links a', (l) => l.filter((e) => e.getBoundingClientRect().height < 40).map((e) => e.textContent)); check('buttons are big enough to touch', !small.length, small.join());
  await a.screenshot({ path: `${out}/ink-phone.png` }); await shut(a, b);
});
await part('controls', async () => {
  const a = await open(DESK, '/ink/', { norelay: true }); const on = () => a.getAttribute('[data-sound]', 'aria-pressed');
  check('silent until pressed', await on() === 'false'); await wave(a, { down: false }); check('hovering alone stays silent', await on() === 'false');
  await wave(a); check('the first stroke turns sound on', await on() === 'true'); await a.click('[data-sound]'); await wave(a); check('and off stays off', await on() === 'false');
  const [d] = await Promise.all([a.waitForEvent('download'), a.click('[data-save]')]); await d.saveAs(`${out}/saved.png`); const m = await sharp(`${out}/saved.png`).metadata(); check('Save PNG saves the paper', m.width === 1440 && m.height === 900 && statSync(`${out}/saved.png`).size > 20000, `${m.width} by ${m.height}`);
  await a.click('text=Back to cretu.dev'); check('Back goes home', new URL(a.url()).pathname === '/'); await shut(a);
});
for (const [name, opts] of [['home', DESK], ['homephone', PHONE]]) await part(name, async () => {
  const wide = name === 'home', a = await open(opts, '/'); await a.waitForSelector('.stage.ready'); await sleep(1500);
  check('alone, nothing is added', await a.evaluate(() => document.querySelector('.ink').hidden && document.querySelector('.here').textContent === 'Ink' && !document.querySelector('.nibs i')));
  const x = () => a.$eval('.links a[href*="x.com"]', (e) => e.getBoundingClientRect().x), x0 = await x(); await a.screenshot({ path: `${out}/${name}-alone.png` }); await a.click('.here'); check('alone, Ink goes to /ink', /^\/ink\/?$/.test(new URL(a.url()).pathname)); await a.goBack(); await a.waitForSelector('.stage.ready'); await sleep(1500);
  const others = [await open(DESK, '/'), await open(DESK, '/')]; check('three people, three here', await count(a, 3)); check('the links beside it stay put', Math.abs(await x() - x0) < 0.5);
  if (wide) await a.mouse.move(700, 830);
  await Promise.all(others.map((o, k) => wave(o, { x: 260, y: k ? 170 : 800, w: 900, h: k ? 40 : 50, turns: 3 - k, ms: 1500, down: false }))); if (wide) await wave(a, { x: 1300, y: 200, w: -500, h: 40, ms: 600, down: false }); await sleep(200);
  await a.screenshot({ path: `${out}/${name}.png` }); check('their cursors are on the page', await a.$$eval('.nibs i', (l) => l.filter((e) => e.style.opacity === '1').length) === 2);
  check('nothing of ours can be hit', await a.evaluate(() => { const seen = new Set(); for (let x = 5; x < innerWidth; x += 15) for (let y = 5; y < innerHeight; y += 15) for (const e of [document.elementFromPoint(x, y)]) if (e?.closest('.ink, .nibs')) seen.add(e.className); return !seen.size && getComputedStyle(document.querySelector('.ink')).pointerEvents === 'none' && getComputedStyle(document.querySelector('.nibs')).pointerEvents === 'none'; }));
  check('every link in the header is on top', await a.$$eval('.top a, .links a:not([hidden])', (l) => l.every((e) => { const r = e.getClientRects()[0]; return e.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); })));
  const card = a.locator(wide ? '.item.work' : '.item').first(), box = await card.boundingBox(); if (wide) await a.mouse.click(box.x + box.width / 2, box.y + box.height / 2); else await a.touchscreen.tap(Math.min(300, box.x + box.width / 2), box.y + box.height / 2);
  await a.waitForURL(/projects|writing/, { timeout: 4000 }).catch(() => {}); check('a card still opens', /projects|writing/.test(a.url()), new URL(a.url()).pathname); await sleep(900); check('and hides the others', await a.evaluate(() => getComputedStyle(document.querySelector('.nibs')).opacity === '0')); 
  await a.keyboard.press('Escape'); await sleep(1200);
  if (wide) { // reading and selecting, with someone else still moving about
    await a.click('.over[data-essay="2026"]'); await sleep(1200); const r = await a.locator('.sheet .prose p').first().boundingBox(), busy = wave(others[0], { ms: 1500, down: false });
    await a.mouse.move(r.x + 2, r.y + 12); await a.mouse.down(); await a.mouse.move(r.x + 330, r.y + 14, { steps: 12 }); await a.mouse.up(); const t = await a.evaluate(() => String(getSelection())); await busy; check('text can be selected with others drawing', t.length > 10, t);
    await a.click('.read .close'); await sleep(1200);
  }
  await a.click('.here'); check('the count goes to /ink', /^\/ink\/?$/.test(new URL(a.url()).pathname)); await shut(a, ...others);
});
await part('iphone', async () => { // Safari on a phone: sound can start from a tap, never from a stroke
  const c = await browser.newContext(PHONE); await c.addInitScript(() => { let tap = false; addEventListener('click', () => { tap = true; setTimeout(() => { tap = false; }); }, true); const go = AudioContext.prototype.resume, Real = AudioContext; window.AudioContext = class extends Real { constructor() { super(); window.__sound = this; if (!tap) this.suspend(); } }; Real.prototype.resume = function () { return tap ? go.call(this) : new Promise(() => {}); }; Object.defineProperty(navigator, 'audioSession', { value: { type: 'auto' } }); });
  const a = await open(PHONE, '/ink/', { ctx: c }), says = () => a.getAttribute('[data-sound]', 'aria-pressed'), plays = () => a.evaluate(() => window.__sound?.state === 'running');
  await finger(a, loop(195, 430, 90), 300); await sleep(200); check('after a stroke, the button tells the truth', await says() === String(await plays()), `button ${await says()}, playing ${await plays()}`);
  await a.tap('[data-sound]'); await sleep(300); check('one tap on Sound plays it', await says() === 'true' && await plays()); check('even with the silent switch on', await a.evaluate(() => navigator.audioSession.type === 'playback'));
  await a.tap('[data-sound]'); await sleep(700); check('another tap stops it and lets go of the speaker', await says() === 'false' && !(await plays())); await shut(a);
});
await part('homecap', async () => { // no network: a second tab plays twelve people on the homepage
  const a = await open(DESK, '/', { norelay: true }), z = await a.context().newPage(); await z.goto(SITE + '/robots.txt'); await sleep(1500);
  await z.evaluate(() => { const ch = new BroadcastChannel('ink'), t0 = performance.now(); let n = 0; setInterval(() => { const t = performance.now() - t0; for (let k = 0; k < 12; k++) { const b = new Uint8Array(24), v = new DataView(b.buffer); b[0] = 18; v.setUint32(1, 7919 * (k + 1)); v.setUint16(6, 1440); v.setUint16(8, 900); v.setUint16(10, n & 65535); v.setUint32(12, t); b[16] = 1; v.setUint16(19, (0.5 + 0.4 * Math.sin(t / 600 + k)) * 65535); v.setUint16(21, (0.5 + 0.45 * Math.cos(t / 500 + k)) * 65535); b[23] = 128; ch.postMessage(b); } n++; }, 16); });
  check('twelve others are counted', await count(a, 13, 6000)); await sleep(800); const dots = await a.$$eval('.nibs i', (l) => l.filter((e) => e.style.opacity === '1').length); check('five are drawn', dots === 5, `${dots}`); await shut(a);
});
await part('vanish', async () => {
  const a = await open(DESK, '/ink/'), b = await open(DESK, '/ink/'); await count(b, 2); const t = Date.now(); a.goto('chrome://crash').catch(() => {}); const ok = await count(b, 1, 7000); check('someone who drops off without a word is gone in about 4 s', ok, `${Date.now() - t} ms`); await shut(a, b);
});
await part('three', async () => {
  const p = [await open(DESK, '/ink/'), await open(DESK, '/ink/'), await open(PHONE, '/ink/')]; check('three here', (await Promise.all(p.map((x) => count(x, 3)))).every(Boolean)); await sleep(1500);
  await Promise.all([hand(p[0], curl(190, 330, 620, 130), 2000), hand(p[1], (t) => [1250 - 1000 * t, 560 + Math.sin(t * 9) * 130 * (1 - t * 0.6)], 1800).then(async () => { await p[1].mouse.move(1010, 640); await p[1].mouse.down(); await sleep(1100); await p[1].mouse.up(); }), finger(p[2], loop(230, 560, 90), 1200)]);
  await sleep(250); await Promise.all(p.map((x, k) => x.screenshot({ path: `${out}/three-${k + 1}.png` })));
});
await part('crowd', async () => { // no network: a second tab plays everyone
  const a = await open(DESK, '/ink/', { norelay: true }), z = await a.context().newPage(); await z.goto(SITE + '/robots.txt');
  await z.evaluate(() => { const ch = new BroadcastChannel('ink'); window.__stop = false; const t0 = performance.now(); const id = (k) => (k * 2654435761) >>> 0 || 1, n = new Uint16Array(500);
    const send = (k, type, more, w) => { const b = new Uint8Array(10 + more), v = new DataView(b.buffer); b[0] = 16 | type; v.setUint32(1, id(k + 1)); b[5] = 1; v.setUint16(6, 1440); v.setUint16(8, 900); w?.(v); ch.postMessage(b); };
    const tick = () => { if (window.__stop) return; const t = performance.now() - t0;
      for (let k = 0; k < 500; k++) if (k < 60 || Math.random() < 0.01) send(k, 1, 2);
      for (let k = 0; k < 40; k++) send(k, 2, 14, (v) => { v.setUint16(10, n[k]++); v.setUint32(12, t); v.setUint8(16, 1); const s = t / 500 + k; v.setUint16(19, (0.5 + 0.45 * Math.sin(s * 1.3 + k)) * 65535); v.setUint16(21, (0.5 + 0.4 * Math.cos(s + k * 2)) * 65535); v.setUint8(23, 1 | 128); });
      for (let k = 0; k < 20; k++) ch.postMessage(crypto.getRandomValues(new Uint8Array(Math.floor(Math.random() * 60)))); ch.postMessage('hello'); setTimeout(tick, 16); }; tick(); });
  await sleep(7000); const f = await a.evaluate(() => new Promise((done) => { const t = []; let last = performance.now(); const g = (n) => { t.push(n - last); last = n; if (t.length < 180) requestAnimationFrame(g); else done(t.slice(2).sort((x, y) => x - y)); }; requestAnimationFrame(g); }));
  await a.screenshot({ path: `${out}/crowd.png` }); const dots = await a.$$eval('.nibs i', (l) => l.length); check('at most 40 are drawn, and junk is ignored', dots <= 41 && dots > 30, `${dots} cursors, "${await a.textContent('.here')}"`); check('it stays smooth with 40 drawing at once', f[Math.floor(f.length * 0.95)] < 20, `frame ${f[89].toFixed(1)} ms typical, ${f[Math.floor(f.length * 0.95)].toFixed(1)} ms at the 95th percentile`); await shut(a);
});
await part('full', async () => { // a pretend broker, with a full room in it
  const c = await browser.newContext(DESK), subs = new Set();
  await c.routeWebSocket(/.*/, (ws) => ws.onMessage((m) => { const b = Buffer.from(m), type = b[0] >> 4; if (type === 1) ws.send(Buffer.from([0x20, 2, 0, 0])); if (type !== 8) return;
    let o = 1; while (b[o++] & 128); o += 2; while (o < b.length) { const n = b.readUInt16BE(o), t = b.toString('utf8', o + 2, o + 2 + n); subs.add(t); o += n + 3; if (/\/0\/here$/.test(t)) for (let k = 1; k <= 41; k++) setInterval(() => { const h = Buffer.alloc(12); h[0] = 17; h.writeUInt32BE(k * 1000, 1); h[5] = 1; h.writeUInt16BE(900, 6); h.writeUInt16BE(900, 8); h.writeUInt16BE(500, 10); const tb = Buffer.from(t), body = Buffer.concat([Buffer.from([0, tb.length]), tb, h]); try { ws.send(Buffer.concat([Buffer.from([0x30, body.length]), body])); } catch {} }, 1000); }
    ws.send(Buffer.from([0x90, 3, 0, 1, 0])); }));
  const p = await open(DESK, '/ink/', { ctx: c }); await sleep(5500); check('the 42nd person starts a new sheet', [...subs].some((t) => t.endsWith('/1/here')) && !(await p.textContent('.here')), [...subs].filter((t) => t.endsWith('here')).map((t) => t.split('/').at(-2)).join(', ')); await c.close();
});
await part('dark', async () => {
  const D = { ...DESK, colorScheme: 'dark' }, p = [await open(D, '/ink/'), await open(D, '/ink/'), await open(D, '/')]; await p[2].waitForSelector('.stage.ready'); await count(p[0], 3); await sleep(400); await p[0].screenshot({ path: `${out}/dark-empty.png` }); const h = await open(D, '/', { ctx: p[1].context() });
  await count(h, 4); await Promise.all([hand(p[0], curl(190, 330, 900, 130), 1500), hand(p[1], (t) => [1250 - 1000 * t, 640 + Math.sin(t * 9) * 90], 1400), wave(p[2], { x: 260, y: 800, w: 900, h: 50, turns: 3, ms: 1300, down: false })]); await sleep(250);
  await p[0].screenshot({ path: `${out}/dark.png` }); await h.screenshot({ path: `${out}/dark-home.png` }); await shut(...p);
});
if (only?.includes('og')) await part('og', async () => { // the picture a shared link shows: ONLY=og
  const S = { viewport: { width: 1200, height: 630 }, deviceScaleFactor: 2, colorScheme: 'light' }, pig = (id) => { let h = id; h = Math.imul(h ^ (h >>> 16), 0x45d9f3b); return ((h ^ (h >>> 16)) >>> 0) % 8; }, idFor = (c) => { let k = 1; while (pig(k) !== c) k++; return k; };
  const p = []; for (const c of [1, 2, 3]) { const ctx = await browser.newContext(S); await ctx.addInitScript((id) => { const g = crypto.getRandomValues.bind(crypto); crypto.getRandomValues = (a) => (a instanceof Uint32Array && a.length === 1 ? ((a[0] = id), a) : g(a)); }, idFor(c)); p.push(await open(S, '/ink/', { ctx })); }
  await Promise.all(p.map((x) => count(x, 3))); await p[0].addStyleTag({ content: '.tools, .links, .nibs { display: none !important } .say { opacity: 1 !important; font-size: 40px !important; line-height: 50px !important; max-width: 900px !important; top: 48px !important; transition: none !important }' }); await sleep(1500);
  await Promise.all([hand(p[0], curl(170, 380, 800, 125), 1500), hand(p[1], (t) => [1120 - 1010 * t, 505 + Math.sin(t * 8) * 60 * (1 - t * 0.4)], 1300), (async () => { await p[2].mouse.move(1060, 250); await p[2].mouse.down(); await sleep(1300); await p[2].mouse.up(); })()]); await sleep(150);
  await sharp(await p[0].screenshot()).resize(1200, 630).jpeg({ quality: 88, progressive: true }).toFile('public/static/images/og/ink.jpg'); await shut(...p);
});

console.log(`\nconsole errors: ${errors.length}`); for (const e of new Set(errors)) console.log('  ', e);
await browser.close(); console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad || errors.length ? 1 : 0);
