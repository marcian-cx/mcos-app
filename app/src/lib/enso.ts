// The app's one drawing: a circle in a single brush stroke, painted as far as things have got.
import { type Brush, LINE, stroke, trace } from './hand.ts'

// Where the brush lands, in degrees, 0 to the right, and which waves it has: the enso of mcos on marcian.cx.
export const FROM = 118
const PHASE = 2.4
// It lands round, so it starts a little behind its first point.
export const LEAD = 9

/** An enso in a box `size` pixels wide, its line `width` before the brush leans on it. */
export function enso(size: number, width: number, { room = width * 2, ...brush }: Partial<Brush> & { room?: number } = {}) {
  const mid = size / 2
  const r = mid - room
  const points = Array.from({ length: 181 }, (_, i) => {
    const a = ((FROM + i * 2) * Math.PI) / 180
    return [mid + r * Math.cos(a), mid + r * Math.sin(a)]
  })
  const line = trace(points, [], { ...LINE, phase: PHASE, ...brush, width })
  return {
    r,
    land: line.out[0][2] * 2, // how thick it is where it lands
    turn: (360 * line.long) / line.at[line.at.length - 1], // how far round it goes; the rest is the gap
    upTo: (share: number) => stroke(line, [], 0, share),
  }
}

/** How much of a day is painted: 0 when nothing was asked. */
export const share = (done: number, total: number) => (total > 0 ? Math.min(1, done / total) : 0)
