/* Where everything in the baked pictures of the lift is. The bake (tools/lift/render.py) reads the
   same panel.json, so a button and its picture can't drift apart. Units are the picture's pixels. */
import panel from './panel.json';

type View = keyof typeof panel;

/** A spot on the panel as the camera sees it: what stands proud of the wall lands further out. */
function seen(view: View, [x, y]: number[]) {
  const v = panel[view];
  const proud = view === 'phone' ? 14.5 : 2.5;
  const k = v.camera / (v.camera - proud);
  const cx = (v.opening[0] + v.opening[2]) / 2, cy = v.view[1] / 2;
  const [px, py] = v.panel;
  return [cx + (px + x - cx) * k - px, cy + (py + y - cy) * k - py].map((n) => +n.toFixed(2));
}

const both = (get: (v: (typeof panel)[View]) => number[]) => {
  const [dx, dy] = seen('desktop', get(panel.desktop)), [px, py] = seen('phone', get(panel.phone));
  return `--dx:${dx};--dy:${dy};--px:${px};--py:${py}`;
};
export const at = {
  button: (code: string) => both((v) => v.buttons[code as keyof typeof v.buttons]),
  bell: both((v) => v.bell),
  key: both((v) => v.key),
  speaker: both((v) => v.speaker),
  display: both((v) => v.display),
};

/** Pieces of a picture: x, y, width, height in it, and the grid area they fill. The corners and the
    panel keep their size; the plain steel between them stretches along its grain. */
export const pieces = {
  desktop: [
    [0, 0, 320, 62, '1/1/2/3'], [320, 0, 720, 62, '1/3/2/4'], [1040, 0, 81, 62, '1/4/2/5'],
    [0, 62, 43, 765, '2/1/5/2'],
    [1121, 0, 319, 62, '1/5'], [1121, 62, 319, 98, '2/5'], [1121, 160, 319, 520, '3/5'], [1121, 680, 319, 147, '4/5'], [1121, 827, 319, 73, '5/5'],
    [0, 827, 320, 73, '5/1/6/3'], [320, 827, 720, 73, '5/3/6/4'], [1040, 827, 81, 73, '5/4/6/5'],
  ],
  phone: [
    [0, 0, 200, 54, '1/1/2/3'], [200, 0, 100, 54, '1/3'], [300, 0, 90, 54, '1/4/2/6'],
    [0, 54, 14, 538, '2/1'], [376, 54, 14, 538, '2/5'],
  ],
  console: [
    [0, 592, 4, 252, '1/1'], [4, 592, 382, 252, '1/2'], [386, 592, 4, 252, '1/3'], [0, 838, 390, 6, '2/1/3/4'],
  ],
} as const;
export const crop = ([x, y, w, h, area]: readonly (number | string)[]) => `--x:${x};--y:${y};--w:${w};--h:${h};grid-area:${area}`;
