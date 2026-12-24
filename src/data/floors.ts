/* The building. Years are floors 21–26; writing, about and the lobby sit underneath.
   `level` is the height, so a ride takes longer the further it goes. */

export type Floor = {
  code: string;
  name: string;
  href: string;
  level: number;
  /** what the lobby's directory says is up there */
  has: string[];
};

export const YEARS = [2026, 2025, 2024, 2023, 2022, 2021] as const;

const up: Record<number, string[]> = {
  2026: ['diri', 'anara for ios', 'pathfinder', 'penflow'],
  2025: ['anara agents', 'hive', 'family drawer', 'optima'],
  2024: ['deta surf', 'math book'],
  2023: ['the eyeballing game', 'driving map', 'beacon', 'stacks'],
  2022: ['meshgrad', 'romanian wordle', 'arc boost market'],
  2021: ['covid tracker', 'apartment visualizer'],
};

/** Top to bottom, the order they're stacked in. */
export const floors: Floor[] = [
  ...YEARS.map((y) => ({ code: String(y % 100), name: String(y), href: `/${y}`, level: y - 2018, has: up[y] })),
  { code: 'W', name: 'writing', href: '/writing', level: 2, has: [] },
  { code: 'A', name: 'about', href: '/about', level: 1, has: ['who i am', 'where to find me'] },
  { code: 'L', name: 'lobby', href: '/', level: 0, has: [] },
];

/** The floor a path is on. Essays are on the writing floor; anything unknown is nowhere. */
export const floorOf = (path: string) => {
  const p = path.replace(/\/+$/, '') || '/';
  return floors.find((f) => f.href === p || (f.href === '/writing' && p.startsWith('/writing/')));
};

/* The indicator's dot-matrix letters, 5 wide and 7 tall. */
export const GLYPHS: Record<string, string> = {
  '0': '01110100011001110101110011000101110', '1': '00100011000010000100001000010001110',
  '2': '01110100010000100010001000100011111', '3': '11111000100010000010000011000101110',
  '4': '00010001100101010010111110001000010', '5': '11111100001111000001000011000101110',
  '6': '00110010001000011110100011000101110', W: '10001100011000110101101011010101010',
  C: '01110100011000010000100001000101110', O: '01110100011000110001100011000101110',
  P: '11110100011000111110100001000010000', I: '01110001000010000100001000010001110',
  E: '11111100001000011110100001000011111', D: '11110100011000110001100011000111110',
  A: '01110100011000111111100011000110001', L: '10000100001000010000100001000011111',
};

/** Every floor's sign as one tall strip of dots: [column, row] pairs, nine rows to a floor. */
export const stripDots = floors.flatMap((f, i) =>
  [...f.code].flatMap((ch, k) =>
    [...GLYPHS[ch]].flatMap((on, n) =>
      on === '1' ? [[(f.code.length === 1 ? 3 : k * 6) + (n % 5), i * 9 + 1 + Math.floor(n / 5)]] : []
    )
  )
);
