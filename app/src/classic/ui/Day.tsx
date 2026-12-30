import { type CSSProperties, type ReactNode, useEffect, useState } from 'react'
import { tick, tickRoutine, toggleSkip } from '../../lib/actions.ts'
import { clockOf, showTime, today } from '../../lib/dates.ts'
import { duration, minutes, partial, skipped, subs, tickedToday, timetable } from '../../lib/derive.ts'
import type { Habit } from '../../lib/model.ts'
import { useStore } from '../../lib/store.ts'
import { Hold } from './Hold.tsx'

function useClock(): number {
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

// The day at a glance. Blocks are as tall as they are long, never shorter than
// a tap; the time between is one line each, so the whole day fits.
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
  onOpen: (name: string) => void
  body: (h: Habit) => ReactNode
}) {
  const data = useStore(s => s.view)
  const clock = useClock()
  const day = today()
  const slots = timetable(data, due, clock)
  const untimed = due.filter(h => !h.start).map(habit => ({ kind: 'block' as const, habit, start: null, minutes: minutes(data, habit), now: false }))
  if (!due.length) return null

  return (
        <div className="day">
          {[...slots, ...untimed].map((s, i) => {
            if (s.kind !== 'block') {
              const now = s.kind === 'end' || (s.kind === 'gap' && s.now)
              return (
                <div key={i} className={`slot between${now ? ' now' : ''}`}>
                  <div className="when">{now && showTime(clock)}</div>
                  <div>
                    {now && <span className="nowdot" aria-hidden="true" />}
                    {s.kind === 'end'
                      ? 'now'
                      : s.kind === 'overlap'
                        ? `overlaps by ${duration(s.minutes)}`
                        : `${duration(s.minutes)} ${now ? 'until the next' : 'free'}`}
                  </div>
                </div>
              )
            }
            const h = s.habit
            if (h.name === open) return body(h)
            const kids = subs(data, h)
            const left = kids.filter(k => !skipped(data, k, day))
            const on = tickedToday(data, h, day)
            const text = (
              <>
                {h.name}
                {missed.includes(h) && <small>missed yesterday</small>}
                {skipped(data, h, day) && <small>skipped today</small>}
              </>
            )
            return (
              <div key={h.name} className="slot">
                <div className="when">
                  {s.start === null ? <span>no time</span> : showTime(s.start)}
                  {s.minutes > 0 && <span>{duration(s.minutes)}</span>}
                </div>
                <section
                  className={`card block${s.now && !due.some(d => d.name === open) ? ' now' : ''}`}
                  style={{ '--min': s.minutes } as CSSProperties}
                  aria-current={s.now ? 'time' : undefined}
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
                    <button className="tx" aria-expanded={false} onClick={() => onOpen(h.name)}>
                      {text}
                    </button>
                    {kids.length > 0 && (
                      <span className="meta">
                        {left.filter(k => tickedToday(data, k, day)).length} of {left.length}
                      </span>
                    )}
                  </Hold>
                </section>
              </div>
            )
          })}
        </div>
  )
}
