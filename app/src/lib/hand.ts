// The brush line: crisp, thick where the brush lands, thinning steadily to a fine end where it lifts. A shape is never quite
// closed: it stops short of where it began, the fine end beside the thick one.
export type Brush = {
  width: number;    // the even line's width
  taper?: number;   // 0 is an even line, .5 a brush stroke, 1 an enso: it lands several times as wide and lifts to a hairline
  gap?: number;     // for a shape that comes back to its start: the share of it left open
  wiggle?: number;  // how far the line strays, 0 to 1, as slow waves; none where it meets something: at its ends, corners and pins
  waves?: number;   // how many waves to a stroke; a short one has room for fewer
  phase?: number;   // which waves: one number a stroke, so it never changes while it moves
  pins?: number[];  // points it must pass through
  unit?: number;    // one screen pixel, in the drawing's own units
};
const two = (n: number) => +n.toFixed(2), TAU = 2 * Math.PI;

/** A stroke measured along its points, with half the width at each. `corners`: which points are corners. */
export function trace(p: number[][], corners: number[], { width, taper = 0, gap = 0, wiggle = 0, waves = 1.5, phase = 0, pins = [], unit = 1 }: Brush) {
  const n = p.length, at = [0]; for (let i = 1; i < n; i++) at.push(at[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
  const whole = at[n - 1] || 1, px = whole / unit, straight = Math.hypot(p[n - 1][0] - p[0][0], p[n - 1][1] - p[0][1]) / whole;
  // a small shape needs a little more of a gap to be seen, a long contour less
  const long = whole * (1 - Math.min(.5, gap * (px < 140 ? 1.35 : px > 1400 ? .67 : 1)));
  // the longer the stroke, the more ink it lands with; a straight one, a limb or a rail, stays calmer
  const t = taper * (straight > .9 ? .6 : 1), most = Math.min(1.5 + 6 * Math.min(1, px / 650), Math.max(1.5, (18 * unit) / width));
  const land = 1 + (most - 1) * t ** 1.4, lift = Math.max(1 - .8 * t ** .7, Math.min(1, (.4 * unit) / width)), curve = 1 + .7 * t;
  const half = p.map((_, i) => (width / 2) * (lift + (land - lift) * (1 - Math.min(1, at[i] / long)) ** curve));
  if (!wiggle) return { out: p.map(([x, y], i) => [x, y, half[i]]), at, long };
  const stops = [...new Set([0, ...corners, ...pins, n - 1])].sort((a, b) => a - b), f = Math.max(.6, Math.min(waves, px / 60));
  const calm = (straight > .9 ? .5 : 1) * Math.min(1, 2 / f) ** .7; let run = 0;   // more waves are lower ones, so the line never turns sharply
  const out = p.map(([x, y], i) => {
    while (run < stops.length - 2 && i > stops[run + 1]) run++;
    const l = at[stops[run + 1]] - at[stops[run]] || 1, v = (at[i] - at[stops[run]]) / l, u = at[i] / whole;
    const far = wiggle * calm * Math.min(15 * unit, l * .05) * Math.max(0, Math.sin(Math.PI * v)) ** 1.2;
    const w = far * (Math.sin(TAU * f * u + phase) + .5 * Math.sin(TAU * f * 1.62 * u + phase * 2.3) + .3 * Math.sin(TAU * f * .55 * u + phase * .7)) / 1.3;
    const a = p[Math.max(0, i - 1)], b = p[Math.min(n - 1, i + 1)], m = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [x - ((b[1] - a[1]) / m) * w, y + ((b[0] - a[0]) / m) * w, half[i]];
  });
  return { out, at, long };
}
/** The line every drawing is made with. */
export const LINE = { taper: .4, gap: .035, wiggle: .09, waves: .6 };
export const dot = ([x, y, r]: number[]) => `M${two(x - r)},${two(y)}a${two(r)},${two(r)} 0 1,1 ${two(2 * r)},0a${two(r)},${two(r)} 0 1,1 ${two(-2 * r)},0Z`;

/** The stroke from `a` to `b`, shares of its length, as an outline to fill. */
export function stroke({ out, at, long }: ReturnType<typeof trace>, corners: number[], a = 0, b = 1) {
  a = Math.max(0, a) * long; b = Math.min(1, b) * long; if (b - a < long * .001) return '';
  let last = 1;
  const on = (s: number) => { if (at[last - 1] > s) last = 1; while (last < at.length - 1 && at[last] < s) last++; const i = last, u = (s - at[i - 1]) / (at[i] - at[i - 1] || 1); return out[i].map((v, k) => out[i - 1][k] + (v - out[i - 1][k]) * u); };
  // from corner to corner, with a dot at each, so nothing splits or bulges there
  const near = long * 1e-4, cuts = [a, ...corners.map((i) => at[i]).filter((s) => s > a + near && s < b - near), b]; let d = '';
  for (let c = 1; c < cuts.length; c++) {
    const p = [cuts[c - 1], ...at.filter((s) => s > cuts[c - 1] + near && s < cuts[c] - near), cuts[c]].map(on), l: string[] = [], r: string[] = [];
    p.forEach(([x, y, h], i) => { const f = p[Math.max(0, i - 1)], g = p[Math.min(p.length - 1, i + 1)], m = Math.hypot(g[0] - f[0], g[1] - f[1]) || 1, nx = -(g[1] - f[1]) / m * h, ny = (g[0] - f[0]) / m * h; l.push(`${two(x + nx)},${two(y + ny)}`); r.push(`${two(x - nx)},${two(y - ny)}`); });
    d += `M${r.join('L')}L${l.reverse().join('L')}Z` + dot(p[0]) + (c === cuts.length - 1 ? dot(p.at(-1)!) : '');
  }
  return d;
}
