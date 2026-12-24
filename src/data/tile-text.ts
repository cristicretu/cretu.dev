/* A tile in the row shows only the opening that fits inside the clipped leaf. Sending only those keeps the page small and
   quick to restyle. Links become plain text (the whole tile is one link already) and ids go, so the open essay keeps the only copy. */
const tag = /<(\/?)([a-zA-Z][\w-]*)((?:"[^"]*"|'[^']*'|[^'">])*?)(\/?)>/g;
const empty = /^(area|base|br|col|embed|hr|img|input|link|meta|source|track|wbr)$/i;
const skipBlock = /<(?:div\b[^>]*(?:flip-card|stat-preview|grid-cols-|flex-col gap-4)|style\b|year-)/i;

export function opening(html: string, hasCover = false) {
  const clean = html.replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '');
  const blocks = hasCover ? 6 : 10;
  const letters = hasCover ? 1100 : 2000;
  const lines = hasCover ? 22 : 32;
  const inside: string[] = [];
  let seen = 0, text = 0, rows = 0, from = 0, end = clean.length;
  for (const m of clean.matchAll(tag)) {
    const name = m[2].toLowerCase();
    text += m.index - from; from = m.index + m[0].length;
    if (!inside.length && !m[1] && skipBlock.test(m[0])) { end = m.index; break; }
    if (m[4] || empty.test(name)) { if (inside.length) continue; }
    else if (!m[1]) { inside.push(name); continue; }
    else { inside.pop(); if (/^(li|tr|p|h[1-6])$/.test(name)) rows++; }
    if ((!inside.length && (++seen >= blocks || text > letters)) || (rows >= lines && /^(li|tr)$/.test(name))) { end = from; break; }
  }
  return (clean.slice(0, end) + inside.reverse().map((t) => `</${t}>`).join(''))
    .replace(/<a\b[^>]*class="anchor"[^>]*>[\s\S]*?<\/a>/g, '')
    .replace(/<a\b[^>]*>/g, '<span class="lk">').replace(/<\/a>/g, '</span>')
    .replace(/(<[a-zA-Z][^>]*?)\sid="[^"]*"/g, '$1')
    .replace(/<img([^>]*?)\ssrc=/g, '<img$1 data-src=');
}
