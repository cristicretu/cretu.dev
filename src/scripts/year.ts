/* Makes the year readable by the day. An element, so it starts by itself wherever an essay is put on a page. */
import '@/styles/year.css';
import './stills';
const words = (n: number) => n.toLocaleString('en-US');
class YearLine extends HTMLElement {
  private off?: AbortController; private raf = 0; private eye?: IntersectionObserver;
  connectedCallback() {
    if (this.off) return; this.off = new AbortController();
    const on = { signal: this.off.signal }, $ = <T extends Element = HTMLElement>(s: string) => this.querySelector<T>(s)!;
    const days = this.dataset.days!.split(' ').map(Number), year = Number(this.dataset.year), all = (Date.UTC(year + 1, 0, 1) - Date.UTC(year, 0, 1)) / 864e5;
    const months: string[] = JSON.parse(this.dataset.months!), marks: [number, string][] = JSON.parse(this.dataset.marks!), at = new Map(marks);
    const plot = $('.yr-plot'), ink = $<SVGPathElement>('.yr-ink'), when = $('.yr-when'), n = $('.yr-n b'), unit = $('.yr-n span'), what = $('.yr-what');
    const ticks = [...this.querySelectorAll<HTMLElement>('.yr-marks i')], ways = [...this.querySelectorAll<HTMLElement>('.yr-ways > div')];
    const rest = { when: when.textContent!, n: n.textContent!, what: what.textContent!, now: plot.getAttribute('aria-valuetext')! };
    let day = -1;
    const date = (i: number) => new Date(Date.UTC(year, 0, 1 + i)), name = (i: number) => date(i).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' });
    const fill = (to: number) => { ink.style.clipPath = to >= all ? '' : `inset(0 ${100 - (to / days.length) * 100}% 0 0)`; };
    const lit = (i: number) => { const k = ways.findLastIndex((w) => i >= Number(w.dataset.from)); ways.forEach((w, j) => w.toggleAttribute('data-on', j === k)); };
    const show = (i: number) => {
      this.still(); if (i === day) return; day = i;
      if (i < 0) { delete this.dataset.at; fill(all); when.textContent = rest.when; n.textContent = rest.n; unit.textContent = 'contributions'; what.textContent = rest.what; plot.setAttribute('aria-valuenow', String(days.length)); plot.setAttribute('aria-valuetext', rest.now); ticks.forEach((t) => t.removeAttribute('data-on')); return; }
      const says = at.get(i) ?? months[date(i).getUTCMonth()], count = `contribution${days[i] === 1 ? '' : 's'}`;
      this.dataset.at = ''; fill(i + 1); lit(i); when.textContent = name(i); n.textContent = words(days[i]); unit.textContent = count; what.textContent = says;
      ticks.forEach((t, k) => t.toggleAttribute('data-on', marks[k][0] === i));
      plot.setAttribute('aria-valuenow', String(i + 1)); plot.setAttribute('aria-valuetext', `${name(i)}: ${days[i]} ${count}. ${says}`);
    };
    const under = (e: PointerEvent) => {
      const r = plot.getBoundingClientRect(), px = r.width / all, i = Math.floor((e.clientX - r.left) / px);
      const near = marks.map(([m]) => m).filter((m) => Math.abs(m - i) * px <= 2.5).sort((a, b) => Math.abs(a - i) - Math.abs(b - i))[0]; // a day is under two pixels wide, so marked ones pull a little
      return Math.max(0, Math.min(days.length - 1, near ?? i));
    };
    plot.addEventListener('pointerdown', (e) => { if (e.button) return; if (e.pointerType !== 'mouse') plot.setPointerCapture(e.pointerId); show(under(e)); }, on);
    plot.addEventListener('pointermove', (e) => show(under(e)), on);
    plot.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') show(-1); }, on);
    plot.addEventListener('blur', () => show(-1), on);
    plot.addEventListener('keydown', (e) => {
      const i = day < 0 ? days.length : day, m = date(Math.min(i, days.length - 1));
      const to = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? i + 1 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? days.length - 1
        : e.key === 'PageUp' || e.key === 'PageDown' ? (Date.UTC(year, m.getUTCMonth() + (e.key === 'PageUp' ? 1 : -1), 1) - Date.UTC(year, 0, 1)) / 864e5 : NaN;
      if (Number.isNaN(to) || e.metaKey || e.ctrlKey || e.altKey) return; e.preventDefault(); e.stopPropagation(); show(Math.max(0, Math.min(days.length - 1, to)));
    }, on);
    // The first time you reach it, the year adds itself up.
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const sums = days.reduce<number[]>((a, x) => (a.push((a[a.length - 1] ?? 0) + x), a), []);
    this.eye = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return; this.eye!.disconnect(); if (day >= 0) return;
      const start = performance.now(), run = (t: number) => {
        const k = Math.min(1, Math.max(0, (t - start) / 1500)), x = (k < 0.5 ? 2 * k * k : 1 - (2 - 2 * k) ** 2 / 2) * days.length, i = Math.max(0, Math.ceil(x) - 1);
        if (k === 1) { this.still(); return; }
        this.dataset.at = this.dataset.sum = ''; fill(x); lit(i); n.textContent = words(sums[i]); this.raf = requestAnimationFrame(run);
      };
      this.still = () => { cancelAnimationFrame(this.raf); this.still = () => {}; delete this.dataset.at; delete this.dataset.sum; fill(all); n.textContent = rest.n; };
      this.raf = requestAnimationFrame(run);
    }, { threshold: 0.75 });
    this.eye.observe(plot);
  }
  private still = () => {};
  disconnectedCallback() { this.still(); this.eye?.disconnect(); this.off?.abort(); this.off = undefined; }
}
if (!customElements.get('year-line')) customElements.define('year-line', YearLine);
export {};
