/* Content shared by the /p prototypes. */
import { getCollection } from 'astro:content';
import { works, type WorkCardType } from './work';
import sizes from './proto-sizes.json';
import covers from './proto-covers.json';

const size = sizes as unknown as Record<string, [number, number]>;
const picture = (w: WorkCardType) => {
  const key = w.title === 'Penflow' ? 'penflow' : w.img?.split('/').pop()?.split('.')[0];
  return key && size[key] ? { src: `/static/images/p/${key}.webp`, width: size[key][0], height: size[key][1] } : null;
};
const cover = (slug: string) => { const c = (covers as unknown as Record<string, [number, number]>)[slug]; return c ? { src: `/static/images/p/cover-${slug}.webp`, width: c[0], height: c[1] } : null; };
const say = (s: string) => (s[0].toUpperCase() + s.slice(1)).replace(/\bai\b/gi, 'AI').replace(/swiftui/i, 'SwiftUI').replace(/\bios\b/gi, 'iOS').replace(/\bhn\b/i, 'HN').replace(/\b(css|glsl|hr|og|ftc|ubb|cs|os|3d|ui)\b/gi, (m) => m.toUpperCase());
const me = 'Cristian Crețu';
export const projects = works.map((w) => ({
  ...w,
  says: say(w.description),
  pic: picture(w),
  clip: w.img?.endsWith('.mp4') ? w.img : null,
  others: (w.authors ?? []).filter((a) => a !== me),
}));
export type Project = (typeof projects)[number];

/** The ones worth leading with, in the order they're shown. */
export const best = ['Diri', 'Penflow', 'Anara Agents', 'Family Drawer', 'Surf', 'The Eyeballing Game', 'Driving Map', 'Radial Lock', 'Horizon', 'Meshgrad']
  .map((t) => projects.find((p) => p.title === t)!);

const tidy = (s: string) => { const t = s.replace(/\.$/, '').trim(); return t === 'LUCK' ? 'Luck' : t[0].toUpperCase() + t.slice(1); };
export const essays = (await getCollection('writing'))
  .map((p) => ({
    slug: p.slug,
    href: `/p/writing/${p.slug}`,
    title: tidy(p.data.title),
    summary: tidy(p.data.summary ?? ''),
    date: new Date(p.data.publishedAt),
    year: new Date(p.data.publishedAt).getUTCFullYear(),
    day: new Date(p.data.publishedAt).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' }),
    month: new Date(p.data.publishedAt).toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' }),
    cover: cover(p.slug),
    opening: (p.body ?? '').replace(/^import .*$/gm, '').replace(/```[\s\S]*?```/g, '').replace(/<[^>]+>/g, '').replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/^#+ .*$/gm, '').replace(/^\s*[-*>] +/gm, '').replace(/[*_`]/g, '')
      .split(/\n\s*\n/).map((s) => s.replace(/\s+/g, ' ').trim()).filter((s) => s.length > 30).slice(0, 6),
  }))
  .sort((a, b) => +b.date - +a.date);
export type Essay = (typeof essays)[number];

/* The row: the ten above plus a few more, each with its clip and the colour around its edge. */
import media from './row-media.json';
const more = ['Math Shorts', 'Optima', 'Kepaia', 'Flip to Refresh', 'Cosmic Breathing', 'Light Bulb', 'Design System'];
// These addresses don't resolve any more, so there is nothing to visit.
const gone = ['https://knob.cretu.dev/', 'https://meshgrad.cretu.dev/', 'https://light.cretu.dev/'];
const shots = [...best, ...more.map((t) => projects.find((p) => p.title === t)!)].map((p) => {
  const key = (p.title === 'Penflow' ? 'penflow' : p.img!.split('/').pop()!.split('.')[0]) as keyof typeof media, m = media[key];
  return { ...p, link: gone.includes(p.link ?? '') ? undefined : p.link, still: `/static/images/p/${key}.webp`, clip: m.clip ? `/static/images/p/${key}.mp4` : null, w: m.w, h: m.h, tone: m.tone, dark: m.dark };
});
export type Shot = (typeof shots)[number];
export type Piece = { year: number; shot?: Shot; essay?: Essay };
/** Newest first; inside a year the projects are spread evenly among that year's essays. */
export const row: Piece[] = [...new Set([...shots, ...essays].map((x) => x.year))].sort((a, b) => b - a).flatMap((year) => {
  const s = shots.filter((x) => x.year === year), e = essays.filter((x) => x.year === year);
  return [...s.map((shot, k) => ({ at: k / s.length, year, shot })), ...e.map((essay, k) => ({ at: (k + 0.45) / e.length, year, essay }))]
    .sort((a, b) => a.at - b.at).map(({ at, ...piece }) => piece);
});
