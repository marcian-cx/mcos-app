import { type CSSProperties, Fragment, type ReactNode, useEffect, useState } from 'react'
import { tick, tickRoutine, toggleSkip } from '../lib/actions.ts'
import { clockOf, showTime, today } from '../lib/dates.ts'
import { type Block, duration, minutes, partial, skipped, subs, tickedToday, timetable } from '../lib/derive.ts'
import type { Data, Habit } from '../lib/model.ts'
import { useStore } from '../lib/store.ts'
import { Hold } from './Hold.tsx'

export function useClock(): number {
  const [clock, setClock] = useState(() => clockOf(new Date()))
  useEffect(() => {
    const f = () => setClock(clockOf(new Date()))
    const t = setInterval(f, 15_000)
    document.addEventListener('visibilitychange', f)
    return () => {
      clearInterval(t)
      document.removeEventListener('visibilitychange', f)
    }
  }, [])
  return clock
}

// What a tablet shows beside the day when nothing was opened: what is happening now, or else the next one still to do.
export function atHand(data: Data, due: Habit[], clock: number): Habit | null {
  const blocks = timetable(data, due, clock).flatMap(s => (s.kind === 'block' ? [s, ...s.over] : []))
  const day = today()
  const left = (h: Habit) => !tickedToday(data, h, day) && !skipped(data, h, day)
  return (blocks.find(b => b.now) ?? blocks.find(b => b.start > clock && left(b.habit)))?.habit ?? due.find(left) ?? null
}

// The day at a glance. Blocks are as tall as they are long, never shorter than
// a tap; the time between is one line each, so the whole day fits.
// Without a body, what is open stands somewhere else, and its row stays and is marked.
export function Day({
  due,
  missed,
  open,
  onOpen,
  body,
}: {
  due: Habit[]
  missed: Habit[]
  open: string | null
  onOpen: (name: string | null) => void
  body?: (h: Habit) => ReactNode
}) {
  const data = useStore(s => s.view)
  const clock = useClock()
  const day = today()
  const slots = timetable(data, due, clock)
  const untimed = due.filter(h => !h.start)
  if (!due.length) return null

  const when = (start: number | null, length: number) => (
    <div className="when">
      {start === null ? <span>no time</span> : showTime(start)}
      {length > 0 && <span>{duration(length)}</span>}
    </div>
  )

  const any = due.some(d => d.name === open)
  const card = (h: Habit, length: number, now: boolean) => {
    const kids = subs(data, h)
    const left = kids.filter(k => !skipped(data, k, day))
    const on = tickedToday(data, h, day)
    return (
      <section
        className={`block${h.name === open || (now && !any) ? ' here' : ''}`}
        style={{ '--min': length } as CSSProperties}
        aria-current={now ? 'time' : undefined}
      >
        <Hold className={`line${skipped(data, h, day) ? ' skip' : ''}`} onHold={() => toggleSkip(h)}>
          <button
            className="tick l"
            aria-pressed={partial(data, h, day) ? 'mixed' : on}
            aria-label={kids.length ? `all of ${h.name}` : h.name}
            onClick={() => (kids.length ? tickRoutine(h, !on) : tick(h.name, !on))}
          >
            <i />
          </button>
          <button className="tx" aria-expanded={h.name === open} onClick={() => onOpen(h.name === open ? null : h.name)}>
            {h.name}
            {missed.includes(h) && <small>missed yesterday</small>}
            {skipped(data, h, day) && <small>skipped today</small>}
          </button>
          {kids.length > 0 && (
            <span className="meta">
              {left.filter(k => tickedToday(data, k, day)).length} of {left.length}
            </span>
          )}
        </Hold>
      </section>
    )
  }

  const plain = (h: Habit, start: number | null, length: number, now: boolean) =>
    body && h.name === open ? (
      body(h)
    ) : (
      <div key={h.name} className="slot">
        {when(start, length)}
        {card(h, length, now)}
      </div>
    )

  // Habits that start while another runs stand beside its stroke, each as far
  // down as it starts. One that outlasts it hangs below.
  const stacked = (b: Block) => {
    const end = b.start + b.minutes
    const last = Math.max(...b.over.map(o => o.start + o.minutes))
    let from = b.start
    const rows = b.over.map(o => {
      const gap = Math.max(0, o.start - from)
      from = Math.max(from, o.start + o.minutes)
      return gap
    })
    return (
      <div
        key={b.habit.name}
        className={`slot over${last > end ? ' past' : ''}`}
        style={{ '--rows': b.over.length * 2 + 1 } as CSSProperties}
      >
        {when(b.start, b.minutes)}
        {card(b.habit, b.minutes, b.now)}
        {b.over.map((o, i) => (
          <Fragment key={o.habit.name}>
            <i className={i ? 'run' : 'run first'} style={{ '--min': rows[i], gridRow: i * 2 + 1 } as CSSProperties} />
            <div className="slot" style={{ gridRow: i * 2 + 2 }}>
              {when(o.start, o.minutes)}
              {card(o.habit, o.minutes, o.now)}
            </div>
          </Fragment>
        ))}
        <i className="run" style={{ '--min': Math.max(0, end - last), gridRow: b.over.length * 2 + 1 } as CSSProperties} />
      </div>
    )
  }

  return (
    <div className="day">
      {slots.map((s, i) => {
        if (s.kind === 'block') {
          // An open one needs the width, so then they go one after another.
          if (s.over.length && !(body && [s, ...s.over].some(b => b.habit.name === open))) return stacked(s)
          return [s, ...s.over].map(b => plain(b.habit, b.start, b.minutes, b.now))
        }
        const now = s.kind === 'end' || s.now
        return (
          <div key={i} className={`slot between${now ? ' now' : ''}${now && !any ? ' here' : ''}`}>
            <div className="when">{now && showTime(clock)}</div>
            <div>
              {s.kind === 'end' ? 'now' : `${duration(s.minutes)} ${now ? 'until the next' : 'free'}`}
            </div>
          </div>
        )
      })}
      {untimed.map(h => plain(h, null, minutes(data, h), false))}
    </div>
  )
}
