/* A still comes up from its place on the page to fill the screen, and goes back to it. Arrows or a sideways swipe move on;
   a click, Esc, a scroll or a swipe up or down puts it back. */
const ease = 'cubic-bezier(0.32, 0.72, 0, 1)', calm = matchMedia('(prefers-reduced-motion: reduce)');
class YearStills extends HTMLElement {
  private off?: AbortController; private box?: HTMLDialogElement;
  connectedCallback() {
    if (this.off) return; this.off = new AbortController();
    this.addEventListener('click', (e) => { const b = (e.target as Element).closest<HTMLElement>('.st-i'); if (b) this.open([...this.querySelectorAll<HTMLElement>('.st-i')], b); }, { signal: this.off.signal });
  }
  disconnectedCallback() { this.off?.abort(); this.off = undefined; this.box?.remove(); this.box = undefined; }
  private open(all: HTMLElement[], from: HTMLElement) {
    if (this.box) return;
    const box = this.box = document.createElement('dialog'); box.className = 'st-box'; box.setAttribute('aria-label', 'Still');
    box.innerHTML = '<div class="st-back"></div><img class="st-big" alt="" draggable="false"><p class="st-says" aria-live="polite"><span></span><span></span></p>'; document.body.append(box);
    const back = box.querySelector<HTMLElement>('.st-back')!, big = box.querySelector<HTMLImageElement>('.st-big')!, says = box.querySelector<HTMLElement>('.st-says')!, [place, day] = says.children;
    let now = all.indexOf(from), shut = false, turn = 0, last = -1e4;
    const show = (n: number) => {
      now = n; const b = all[n], mine = ++turn, w = Number(b.dataset.w), h = Number(b.dataset.h), small = innerWidth <= 760;
      const k = Math.min((innerWidth - (small ? 0 : 112)) / w, (innerHeight - (small ? 150 : 132)) / h, 1), bw = w * k, bh = h * k;
      Object.assign(big.style, { width: `${bw}px`, height: `${bh}px`, left: `${(innerWidth - bw) / 2}px`, top: `${(innerHeight - bh) / 2 - 12}px` });
      const t = b.querySelector('img')!; big.src = t.currentSrc || t.src; big.style.background = b.style.background;
      const full = new Image(); full.src = b.dataset.full!; full.decode().then(() => { if (mine === turn) big.src = full.src; }).catch(() => {});
      const [p, d] = b.dataset.says!.split('|'); place.textContent = p; day.textContent = d; big.alt = [p, d].filter(Boolean).join(', ');
      says.style.top = `${(innerHeight + bh) / 2 + 2}px`;
      for (const m of [n - 1, n + 1]) if (all[m]) new Image().src = all[m].dataset.full!; // the neighbours, so moving on is instant
    };
    const go = (d: number) => { const n = now + d; if (shut || !all[n]) return false; all[now].style.visibility = ''; show(n); all[n].style.visibility = 'hidden'; return true; };
    const map = (a: DOMRect, b: DOMRect) => `translate(${a.left - b.left}px, ${a.top - b.top}px) scale(${a.width / b.width})`;
    const bare = () => { big.style.transform = ''; return big.getBoundingClientRect(); };
    const close = () => {
      if (shut) return; shut = true; const b = all[now], seen = big.getBoundingClientRect(), dim = getComputedStyle(back).opacity;
      let r = b.getBoundingClientRect(); if (r.bottom < 40 || r.top > innerHeight - 40) { b.scrollIntoView({ block: 'center', behavior: 'instant' }); r = b.getBoundingClientRect(); }
      for (const a of [...big.getAnimations(), ...back.getAnimations()]) a.cancel();
      const home = bare(), time = calm.matches ? 0 : 340; says.style.opacity = '0';
      back.animate([{ opacity: dim }, { opacity: 0 }], { duration: calm.matches ? 120 : time, easing: 'ease-out', fill: 'forwards' });
      const a = big.animate([{ transform: map(seen, home) }, { transform: map(r, home) }], { duration: time, easing: ease, fill: 'forwards' });
      const end = () => { b.style.visibility = ''; box.close(); box.remove(); if (this.box === box) this.box = undefined; b.style.outline = 'none'; b.addEventListener('blur', () => { b.style.outline = ''; }, { once: true }); b.focus({ preventScroll: true }); };
      // The rest of the scroll that closed it is caught here, or it would move the page.
      const wait = () => { if (performance.now() - last < 120 && box.isConnected) setTimeout(wait, 40); else end(); };
      a.finished.then(() => { b.style.visibility = ''; big.style.visibility = 'hidden'; wait(); }, end);
    };
    // What happens in here is not for the page underneath.
    for (const t of ['wheel', 'pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'touchstart', 'touchmove', 'touchend', 'touchcancel', 'keydown', 'click', 'mousedown']) box.addEventListener(t, (e) => e.stopPropagation(), { passive: true });
    box.addEventListener('cancel', (e) => { e.preventDefault(); close(); });
    box.addEventListener('keydown', (e) => { if (e.metaKey || e.ctrlKey || e.altKey) return; if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); go(e.key === 'ArrowRight' ? 1 : -1); } else if (['Escape', 'Enter', ' '].includes(e.key)) { e.preventDefault(); close(); } });
    let rolled = 0; box.addEventListener('wheel', (e) => { e.preventDefault(); last = performance.now(); rolled += Math.abs(e.deltaY); if (rolled > 40) close(); }, { passive: false });
    let hold: { x: number; y: number; t: number; way: '' | 'x' | 'y' } | null = null, dragged = false;
    box.addEventListener('pointerdown', (e) => { dragged = false; if (!e.isPrimary || e.button || shut) return; hold = { x: e.clientX, y: e.clientY, t: e.timeStamp, way: '' }; box.setPointerCapture(e.pointerId); });
    box.addEventListener('pointermove', (e) => {
      if (!hold || !e.isPrimary || shut) return; const dx = e.clientX - hold.x, dy = e.clientY - hold.y;
      if (!hold.way) { if (Math.hypot(dx, dy) < 8) return; hold.way = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y'; dragged = true; for (const a of big.getAnimations()) a.finish(); }
      const wall = hold.way === 'x' && !all[now - Math.sign(dx)];
      big.style.transform = hold.way === 'x' ? `translateX(${wall ? dx * 0.3 : dx}px)` : `translate(${dx}px, ${dy}px) scale(${1 - Math.min(0.2, Math.abs(dy) / 1600)})`;
      if (hold.way === 'y') back.style.opacity = String(1 - Math.min(0.6, Math.abs(dy) / 500));
    });
    const drop = (e: PointerEvent) => {
      if (!hold || !e.isPrimary) return; const { x, y, t, way } = hold, dx = e.clientX - x, dy = e.clientY - y, dt = Math.max(1, e.timeStamp - t); hold = null; if (!way || shut) return;
      if (e.type === 'pointerup' && way === 'y' && (Math.abs(dy) > 90 || Math.abs(dy) / dt > 0.4)) { close(); return; }
      const was = big.style.transform, d = -Math.sign(dx), next = e.type === 'pointerup' && way === 'x' && (Math.abs(dx) > 70 || Math.abs(dx) / dt > 0.4) && go(d);
      big.style.transform = ''; back.style.opacity = '';
      if (!calm.matches) big.animate([next ? { transform: `translateX(${d * innerWidth * 0.6 + dx * 0.4}px)`, opacity: 0.4 } : { transform: was }, { transform: 'none', opacity: 1 }], { duration: 300, easing: ease });
    };
    box.addEventListener('pointerup', drop); box.addEventListener('pointercancel', drop);
    box.addEventListener('click', () => { if (!dragged) close(); });
    addEventListener('resize', () => { if (!shut) show(now); }, { signal: this.off!.signal });
    // Back leaves the essay, so the still goes with it.
    addEventListener('popstate', () => { shut = true; all[now].style.visibility = ''; box.close(); box.remove(); if (this.box === box) this.box = undefined; }, { signal: this.off!.signal, once: true });
    show(now); box.showModal(); from.style.visibility = 'hidden';
    const a = from.getBoundingClientRect(), b = bare();
    back.animate([{ opacity: 0 }, { opacity: 1 }], { duration: calm.matches ? 120 : 300, easing: 'ease-out' });
    if (!calm.matches) { big.animate([{ transform: map(a, b) }, { transform: 'none' }], { duration: 440, easing: ease }); says.animate([{ opacity: 0 }, { opacity: 0, offset: 0.5 }, { opacity: 1 }], { duration: 440 }); }
  }
}
if (!customElements.get('year-stills')) customElements.define('year-stills', YearStills);
export {};
