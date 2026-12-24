/* Shows an essay without leaving the row: fetches its text and keeps the address in step.
   Links stay real links, so new tabs, sharing and no-script all still work. */
const pages = new Map<string, Promise<string | null>>();
export function load(slug: string) {
  let p = pages.get(slug);
  if (!p) {
    p = fetch(`/writing/${slug}/text/`).then(async (r) => {
      if (!r.ok) return null;
      const doc = new DOMParser().parseFromString(await r.text(), 'text/html');
      for (const s of doc.querySelectorAll('style[data-essay-css]')) {
        const k = s.getAttribute('data-essay-css')!;
        if (!document.head.querySelector(`style[data-essay-css="${k}"]`)) document.head.append(document.adoptNode(s));
      }
      return doc.querySelector('.pg')?.outerHTML ?? null;
    }).catch(() => null);
    void p.then((html) => { if (html?.includes('<year-')) void import('./year'); });
    pages.set(slug, p);
  }
  return p;
}
export const plain = (e: MouseEvent) => !(e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey);

/** Back and Forward should move like everything else, unless the browser has already drawn its own (or can't say). */
export const drawn = (e: PopStateEvent) => (e as { hasUAVisualTransition?: boolean }).hasUAVisualTransition !== false;

/** Calls open/close as essays come and go, and keeps the address bar and back button in step. `home` is the address with nothing open. */
export function reading(open: (a: HTMLAnchorElement, html: string | null, how: { instant: boolean }) => void, close: (how: { instant: boolean }) => void, home: () => string) {
  const find = (slug: string) => document.querySelector<HTMLAnchorElement>(`a[data-essay="${CSS.escape(slug)}"]`);
  const named = () => location.pathname.match(/^\/writing\/([^/]+)\/?$/)?.[1] ?? '';
  let now = '', turn = 0;
  async function to(slug: string, instant: boolean) {
    const mine = ++turn, a = slug ? find(slug) : null;
    if (!a) { if (now) { now = ''; close({ instant }); } return; }
    const html = await load(slug);
    if (mine !== turn) return;
    if (!html) { location.href = a.href; return; }
    now = slug; open(a, html, { instant });
  }
  for (const type of ['pointerover', 'touchstart', 'focusin'] as const) document.addEventListener(type, (e) => {
    const a = (e.target as Element).closest?.<HTMLAnchorElement>('a[data-essay]'); if (a) void load(a.dataset.essay!);
  }, { passive: true });
  addEventListener('popstate', (e) => { if (named() !== now) void to(named(), drawn(e)); });
  return {
    /** The page came with this essay already in it. */
    start() { now = named(); open(find(now)!, null, { instant: true }); },
    open(a: HTMLAnchorElement, instant: boolean) {
      const s = a.dataset.essay!; if (s === now) return;
      if (now) history.replaceState(history.state, '', `/writing/${s}/`); else history.pushState({ read: 1 }, '', `/writing/${s}/`);
      void to(s, instant);
    },
    close(instant: boolean) {
      if (!now) return;
      // Step back over the entry we added; when the visit began on the essay there isn't one.
      if (history.state?.read) { now = ''; turn++; close({ instant }); history.back(); }
      else { history.replaceState(null, '', home()); void to('', instant); }
    },
    get now() { return now; },
  };
}
