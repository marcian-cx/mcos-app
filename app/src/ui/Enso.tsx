import { useId } from 'react'
import { FROM, LEAD, enso, share } from '../lib/enso.ts'
import { LINE, stroke, trace } from '../lib/hand.ts'

function make(size: number) {
  const width = 2.2 + size / 110
  const e = enso(size, width)
  return { ...e, whole: e.upTo(1), guide: enso(size, Math.min(1.5, width * 0.55), { taper: 0, room: width * 2 }).upTo(1), mark: e.land / 2 + 1 + size / 90 }
}
const made = new Map<number, ReturnType<typeof make>>()
const shape = (size: number) => made.get(size) ?? made.set(size, make(size)).get(size)!

// The guide lies under the ink. What moves, moves as one: the ink is uncovered along its own circle, and the red mark
// rides at its end, until the last part is painted and there is no "here" left.
function Ring({ size, painted, mark }: { size: number; painted: number; mark: boolean }) {
  const e = shape(size)
  const id = useId()
  const mid = size / 2
  return (
    <svg viewBox={`0 0 ${size} ${size}`}>
      <path className="guide" d={e.guide} />
      <mask id={id} maskUnits="userSpaceOnUse" x="0" y="0" width={size} height={size}>
        <circle
          className="wipe"
          cx={mid}
          cy={mid}
          r={e.r}
          pathLength={360}
          transform={`rotate(${FROM - LEAD} ${mid} ${mid})`}
          strokeWidth={e.land * 3}
          strokeDasharray="361 361"
          style={{ strokeDashoffset: 361 - (painted === 1 ? 360 : painted && LEAD + e.turn * painted) }}
        />
      </mask>
      <path d={e.whole} mask={`url(#${id})`} />
      <g className="mark" style={{ transform: `rotate(${FROM + e.turn * painted}deg)` }}>
        <circle cx={mid + e.r} cy={mid} r={e.mark} style={{ transform: `scale(${mark && painted < 1 ? 1 : 0})` }} />
      </g>
    </svg>
  )
}

/** The day as one enso: each habit done adds its part. Another day has no mark, and stops where it got to. */
export function Day({ total, done, w, now = true }: { total: number; done: number; w: number; now?: boolean }) {
  const size = w < 40 ? 42 : Math.round(w * 2.8)
  const painted = share(done, total)
  return (
    <span className="enso" style={{ width: size }} aria-hidden="true">
      {now ? (
        <Ring size={size} painted={painted} mark={total > 0} />
      ) : (
        <svg viewBox={`0 0 ${size} ${size}`}>
          <path className="guide" d={shape(size).guide} />
          <path d={shape(size).upTo(painted)} />
        </svg>
      )}
    </span>
  )
}

// Where each caught thing lies in the ring, from the middle, in shares of its radius. The one in hand is the last.
const LIE = [[-0.3, 0.42], [0.34, 0.36], [-0.5, -0.12], [0.5, -0.16], [0.02, 0.04], [-0.2, -0.52], [0.24, -0.5]]

/** What was caught: a dot each, up to seven, the one in hand red. Once everything has a place, the ring is painted. */
export function Caught({ id, n }: { id?: string; n: number }) {
  const size = 112
  const { r } = shape(size)
  const last = Math.min(n, LIE.length) - 1
  return (
    <span className="enso caught" aria-hidden="true">
      <Ring size={size} painted={n ? 0 : 1} mark={false} />
      <svg viewBox={`0 0 ${size} ${size}`}>
        {LIE.map(([x, y], i) => (
          <circle
            key={i === last ? id : i}
            className={i === last ? 'here' : undefined}
            cx={size / 2 + x * r}
            cy={size / 2 + y * r}
            r={i === last ? 7.5 : 4.5}
            style={{ transform: `scale(${i <= last ? 1 : 0})` }}
          />
        ))}
      </svg>
    </span>
  )
}

const LOGO = 28
const logo = enso(LOGO, 1.9, { room: 2, gap: 0.05 }).upTo(1)
export const Logo = () => (
  <svg className="logo" viewBox={`0 0 ${LOGO} ${LOGO}`} aria-hidden="true">
    <path d={logo} />
  </svg>
)

export const Nothing = ({ children }: { children: string }) => (
  <div className="empty">
    <span className="enso" aria-hidden="true">
      <svg viewBox="0 0 112 112">
        <path d={shape(112).whole} />
      </svg>
    </span>
    <p>{children}</p>
  </div>
)

/** The marks the styles use, cut once: a small enso to check things off, and a stroke, lying and standing. */
export function marks() {
  const mark = (name: string, box: string, d: string) =>
    document.documentElement.style.setProperty(
      name,
      `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}" preserveAspectRatio="none"><path d="${d}"/></svg>`)}")`,
    )
  // so small, it needs a wider gap to stay open, and more of a taper to show
  mark('--enso', '0 0 22 22', enso(22, 2, { room: 2.2, gap: 0.075, taper: 0.7 }).upTo(1))
  mark('--enso-big', '0 0 112 112', shape(112).whole)
  const line = (stand: boolean) => {
    const p = Array.from({ length: 41 }, (_, i) => (stand ? [4, 3 + i * 4.85] : [3 + i * 4.85, 4]))
    return stroke(trace(p, [], { ...LINE, width: 3, gap: 0, phase: 1 }), [])
  }
  mark('--stroke', '0 0 200 8', line(false))
  mark('--stroke-down', '0 0 8 200', line(true))
}
