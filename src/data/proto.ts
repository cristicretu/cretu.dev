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
const say = (s: string) => (s[0].toUpperCase() + s.slice(1)).replace(/\bai\b/gi, 'AI').replace(/swiftui/i, 'SwiftUI').replace(/\bios\b/gi, 'iOS').replace(/\bhn\b/i, 'HN').replace(/\b(css|glsl|hr|og|ftc|ubb|cs|os|3d|ui|fps|pdf|pr)\b/gi, (m) => m.toUpperCase()).replace(/\bwebgl\b/gi, 'WebGL').replace(/\blidar\b/gi, 'LiDAR').replace(/\bmacos\b/gi, 'macOS').replace(/\bmac\b/g, 'Mac').replace(/\bgithub\b/gi, 'GitHub').replace(/\byoutube\b/gi, 'YouTube').replace(/\biphone\b/gi, 'iPhone').replace(/\bwireguard\b/gi, 'WireGuard').replace(/\bdevfest cluj-napoca\b/gi, 'DevFest Cluj-Napoca').replace(/\b(romanian|metal)\b/g, (m) => m[0].toUpperCase() + m.slice(1));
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
    href: `/writing/${p.slug}/`,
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
import media from './plates.json';
/* This year's, by the name of their picture (tools/plates.py). One that isn't listed isn't shown. */
const recent: Record<string, string> = {
  'Repo Bloom': 'repo-bloom', 'Split Morph': 'split-morph', 'YT Drive': 'yt-drive',
  POV: 'pov', 'Chair Sumo': 'chair-sumo', 'Diri Reflex': 'reflex', Kerf: 'kerf', 'Anara for iOS': 'anara-ios', 'Lector Engine': 'lector', Pathfinder: 'pathfinder',
  'Design Eng Video': 'design-eng-video', 'One Engineer, a Team of 30': 'one-engineer', 'anara.com': 'anara-com', 'UBB Archive': 'ubb',
};
const more = [...Object.keys(recent), 'Math Shorts', 'Optima', 'Kepaia', 'Flip to Refresh', 'Cosmic Breathing', 'Light Bulb', 'Design System'];
// These addresses don't resolve any more, so there is nothing to visit.
const gone = ['https://knob.cretu.dev/', 'https://meshgrad.cretu.dev/', 'https://light.cretu.dev/'];
const shots = [...best, ...more.map((t) => projects.find((p) => p.title === t)!)].map((p) => {
  const key = (recent[p.title] ?? (p.title === 'Penflow' ? 'penflow' : p.img!.split('/').pop()!.split('.')[0])) as keyof typeof media, m = media[key];
  return { ...p, link: gone.includes(p.link ?? '') ? undefined : p.link, still: `/static/images/p/plate/${key}.webp`, clip: m.clip ? `/static/images/p/plate/${key}.mp4` : null, w: m.w, h: m.h, tone: m.tone, dark: m.dark, ground: m.ground || undefined };
});
export type Shot = (typeof shots)[number];
export type Piece = { year: number; shot?: Shot; essay?: Essay };
/* Older projects have no exact date in work.ts. These come from the timeline, or from the day their repo or picture first appeared. */
const about: Record<string, string> = {
  'Family Drawer': '2025-03-03', Optima: '2025-02-18', Surf: '2024-12', 'Driving Map': '2023-08-01', 'The Eyeballing Game': '2023-04-22', Horizon: '2023-03-04', Meshgrad: '2022-08-05', 'Light Bulb': '2022-07-31',
};
/** Newest first, projects and essays together by date. The few without any date are spread through their year. */
export const row: Piece[] = [...new Set([...shots, ...essays].map((x) => x.year))].sort((a, b) => b - a).flatMap((year) => {
  const all = [
    ...shots.filter((x) => x.year === year).map((shot) => ({ day: shot.date ?? about[shot.title] ?? '', piece: { year, shot } as Piece })),
    ...essays.filter((x) => x.year === year).map((essay) => ({ day: essay.date.toISOString().slice(0, 10), piece: { year, essay } as Piece })),
  ];
  const dated = all.filter((x) => x.day).sort((a, b) => b.day.localeCompare(a.day)), rest = all.filter((x) => !x.day);
  return [...dated.map((x, k) => ({ at: k, piece: x.piece })), ...rest.map((x, k) => ({ at: ((k + 0.5) / rest.length) * dated.length - 0.5, piece: x.piece }))].sort((a, b) => a.at - b.at).map((x) => x.piece);
});
/** A project's name in an address. */
export const slug = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, '-');
