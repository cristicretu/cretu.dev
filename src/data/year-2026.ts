/* The 2026 review in numbers. Days come from tools/year.py; the words come from the essay. */
import days from './year-2026.json';
export { days };
export const before = 2754; // 2025's total
/** How the work was done, by the month it started. This is what bends the curve. */
export const ways = [
  { month: 1, name: 'One agent' }, { month: 5, name: 'Worktrees' }, { month: 8, name: 'Loops' }, { month: 10, name: 'Orchestrators' },
];
export const months = [
  'Winter exams at UBB', 'Started the thesis', 'Moving Anara’s editor to PlateJS', 'Training a code reviewer', 'Parallel worktrees, twice the output', 'Finished the thesis, and university',
  'Started Diri in private', 'One model builds, another checks', 'Diri passes 400 merged PRs in a month', 'Agents running other agents', 'New York', 'Rewriting Diri in Odin',
];
export const moments: Record<string, string> = {
  '02-19': 'Penflow', '06-01': 'The new anara.com', '07-01': 'Pathfinder', '07-30': 'Wrote “Problems you can only outgrow”', '08-04': 'Diri goes open source', '08-10': 'Chair Sumo', '09-01': 'Anara for iOS',
  '09-12': 'Madrid, at the Bernabéu',
  '10-09': 'The UBB archive', '10-10': 'Kerf', '10-25': 'Lector’s 120fps engine', '11-20': 'Home from New York', '12-05': 'On stage at DevFest Cluj', '12-14': 'Diri 2.0', '12-15': 'Diri Reflex', '12-20': 'Design Eng Video', '12-23': 'POV',
};
export const facts = [
  { n: '3,877', what: 'merged PRs' },
  { n: '3k', what: 'people using Diri' },
  { n: '4', what: 'countries: Turkey, Greece, Spain, US' },
];
/** Hours of the year's 8,760, beside 2025's. Some of them overlap: there is music on while the computer is. */
export const hours = [
  { name: 'Computer', h: 3516, was: 3151, says: '3,500 hours, 9:40 a day' },
  { name: 'Sleep', h: 2829, was: 2950, says: '2,830 hours, 7:45 a night' },
  { name: 'Music', h: 1219, was: 845, says: '73,119 minutes, mostly Snow Strippers' },
  { name: 'Gaming', h: 400, was: 200, says: '400 hours' },
  { name: 'Driving', h: 174, was: 240, says: 'about 9,000 km' }, // hours at last year's pace: 12,431 km in 240
  { name: 'Gym', h: 163, was: 163, says: '160 hours' },
  { name: 'University', h: 140, was: 280, says: '140 hours, then a degree' },
];
/** Where and when, by the name of the picture (tools/stills.py). */
export const stillCaptions: Record<string, [string, string]> = {
  hills: ['Transylvania', 'July 11'], road: ['', 'July 23'], 'satu-mare': ['Satu Mare', 'August 16'], madrid: ['Madrid', 'September 10'], bernabeu: ['Santiago Bernabéu, Madrid', 'September 12'], cluj: ['Cluj', 'October 13'],
  'love-letter': ['New York', 'November 3'], rainbow: ['New York', 'November 6'], 'one-world': ['New York', 'November 7'], cafe: ['New York', 'November 17'], chandelier: ['Cluj', 'December 9'], snow: ['Transylvania', 'December 17'], mesa: ['Transylvania', 'December 23'],
};
