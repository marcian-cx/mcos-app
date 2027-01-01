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

// A ring that holds things, a dot each: `at` says where, from the middle, in shares of its radius. Empty, it is painted whole.
type Bead = { key: string; x: number; y: number; r: number; here?: boolean }
function Held({ size, beads, kind = '' }: { size: number; beads: Bead[]; kind?: string }) {
  const { r } = shape(size)
  return (
    <span className={`enso held ${kind}`} aria-hidden="true">
      <Ring size={size} painted={beads.length ? 0 : 1} mark={false} />
      <svg viewBox={`0 0 ${size} ${size}`}>
        {beads.map(b => (
          <circle key={b.key} className={b.here ? 'here' : undefined} r={b.r} style={{ transform: `translate(${size / 2 + b.x * r}px,${size / 2 + b.y * r}px)` }} />
        ))}
      </svg>
    </span>
  )
}

/** The inbox: what was caught lies loose in the ring, up to seven, the one in hand red. `small` stands for it in a settled head. */
export function Loose({ id, n, small = false }: { id?: string; n: number; small?: boolean }) {
  const lie = LIE.slice(0, n)
  const beads = lie.map(([x, y], i) => {
    const here = id !== undefined && i === lie.length - 1
    const out = small ? 1.2 : 1 // further apart, so they stay dots
    return { key: here ? id : `${i}`, x: x * out, y: y * out, here, r: small ? (here ? 3.8 : 2.3) : here ? 14 : 8 }
  })
  return <Held size={small ? 42 : 200} beads={beads} />
}

/** A list: what was sorted has a place on the ring, laid round from where the brush lands, with a gap after each group. */
export function Kept({ groups, here, kind, small = false }: { groups: string[][]; here?: string; kind: string; small?: boolean }) {
  const slots = groups.reduce((n, g) => n + g.length, 0) + groups.length - 1
  const step = Math.min(small ? 24 : 15, 325 / Math.max(1, slots))
  const most = (small ? 18 : 90) * ((step * Math.PI) / 180) * 0.4
  let slot = -1
  const beads = groups.flatMap(g => {
    slot++
    return g.map(key => {
      const a = ((FROM + step * slot++) * Math.PI) / 180
      const first = key === here
      return { key, x: Math.cos(a), y: Math.sin(a), here: first, r: first ? (small ? 4.5 : 14) : Math.min(small ? 3 : 8, most) }
    })
  })
  return <Held size={small ? 42 : 200} beads={beads} kind={kind} />
}

const SUNRISE = 320
const great = enso(SUNRISE, 6, { room: 14, taper: 0.55 })

/** Sign-in's picture: one large enso over the sun. When signing in didn't finish, neither did the brush. */
export function Sunrise({ whole }: { whole: boolean }) {
  const id = useId()
  const mid = SUNRISE / 2
  return (
    <svg className="sunrise" viewBox={`0 0 ${SUNRISE} ${SUNRISE}`} aria-hidden="true">
      <circle className="sun" cx={SUNRISE * 0.72} cy={SUNRISE * 0.68} r={SUNRISE * 0.2} />
      <mask id={id} maskUnits="userSpaceOnUse" x="-20" y="-20" width={SUNRISE + 40} height={SUNRISE + 40}>
        <circle className="draws" cx={mid} cy={mid} r={great.r} pathLength={360} transform={`rotate(${FROM - LEAD} ${mid} ${mid})`} strokeWidth={60} strokeDasharray="361 361" />
      </mask>
      <path d={great.upTo(whole ? 1 : 0.68)} mask={`url(#${id})`} />
    </svg>
  )
}
