/* Lets a prototype show an essay without leaving: fetches its page and hands back the text.
   Links stay real links, so new tabs, sharing and no-script all still work. */
/** Started by the page itself when the address already names an essay (CameraPage.astro). */
declare global { interface Window { arrival?: { path: string; page: Promise<Response | null> } } }
const pages = new Map<string, Promise<string | null>>();
export function load(href: string) {
  let p = pages.get(href);
  if (!p) {
    const path = new URL(href).pathname.replace(/\/?$/, '/'), early = window.arrival?.path === path ? window.arrival.page : null; // without the slash the server answers with a redirect first
    p = Promise.resolve(early).then((r) => r ?? fetch(path)).then(async (r) => {
      if (!r.ok) return null;
      const doc = new DOMParser().parseFromString(await r.text(), 'text/html');
      for (const s of doc.querySelectorAll('style[data-essay-css]')) {
        const k = s.getAttribute('data-essay-css')!;
        if (!document.head.querySelector(`style[data-essay-css="${k}"]`)) document.head.append(document.adoptNode(s));
      }
      return doc.querySelector('.pg')?.outerHTML ?? null;
    }).catch(() => null);
    void p.then((html) => { if (html?.includes('<year-')) void import('./year'); });
    pages.set(href, p);
  }
  return p;
}
export const plain = (e: MouseEvent) => !(e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey);

/** Back and Forward should move like everything else, unless the browser has already drawn its own (or can't say). */
export const drawn = (e: PopStateEvent) => (e as { hasUAVisualTransition?: boolean }).hasUAVisualTransition !== false;

/** Calls open/close as essays come and go, and keeps the address bar and back button in step. */
export function reading(open: (a: HTMLAnchorElement, html: string, how: { instant: boolean }) => void, close: (how: { instant: boolean }) => void, moving = false) {
  const find = (slug: string) => document.querySelector<HTMLAnchorElement>(`a[data-essay="${CSS.escape(slug)}"]`);
  let now = '', turn = 0;
  async function to(slug: string, instant: boolean) {
    const mine = ++turn, a = slug ? find(slug) : null;
    if (!a) { if (now) { now = ''; close({ instant }); } return; }
    const html = await load(a.href);
    if (mine !== turn) return;
    if (!html) { location.href = a.href; return; }
    now = slug; open(a, html, { instant });
  }
  for (const type of ['pointerover', 'touchstart', 'focusin'] as const) document.addEventListener(type, (e) => {
    const a = (e.target as Element).closest?.<HTMLAnchorElement>('a[data-essay]'); if (a) void load(a.href);
  }, { passive: true });
  addEventListener('popstate', (e) => void to(location.hash.slice(1), !moving || drawn(e)));
  if (location.hash) void to(location.hash.slice(1), true);
  return {
    open(a: HTMLAnchorElement, instant: boolean) { const s = a.dataset.essay!; if (s === now) return; history[now ? 'replaceState' : 'pushState']({ read: 1 }, '', '#' + s); void to(s, instant); },
    close(instant: boolean) {
      if (!now) return;
      // Step back over the entry we added; when the visit began on the essay there isn't one.
      if (history.state?.read) { now = ''; turn++; close({ instant }); history.back(); }
      else { history.replaceState(null, '', location.pathname); void to('', instant); }
    },
    get now() { return now; },
  };
}
