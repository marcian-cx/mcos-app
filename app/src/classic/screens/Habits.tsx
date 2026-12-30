import { useEffect, useRef, useState } from 'react'
import { tick, tickRoutine, toggleSkip } from '../../lib/actions.ts'
import { dayBit, parseTime, shortDate, showTime, today, weekOf, weekSpan } from '../../lib/dates.ts'
import {
  dueToday,
  duration,
  firstWeek,
  marks,
  minutes,
  minutesLeft,
  missedYesterday,
  partial,
  run,
  runText,
  skipped,
  streakSummary,
  subs,
  tickedToday,
  topLevel,
  weekKept,
} from '../../lib/derive.ts'
import { type Habit, label } from '../../lib/model.ts'
import { useStore } from '../../lib/store.ts'
import { Day } from '../ui/Day.tsx'
import { Hold } from '../ui/Hold.tsx'
import { Marks } from '../ui/Marks.tsx'
import { Week, WeekNav } from '../ui/Week.tsx'

// A routine and a standalone habit are the same row. The routine's tick takes
// all of its sub habits; the name opens either. Press and hold skips it today.
function Row({
  habit,
  open = false,
  onOpen,
  onTick,
}: {
  habit: Habit
  open?: boolean
  onOpen?: () => void
  onTick?: () => void
}) {
  const data = useStore(s => s.view)
  const day = today()
  const kids = subs(data, habit)
  const on = tickedToday(data, habit, day)
  const left = minutesLeft(data, habit, day)
  const done = kids.filter(k => tickedToday(data, k, day)).length
  const skip = skipped(data, habit, day)
  const passed = kids.filter(k => skipped(data, k, day)).length
  const small = skip
    ? ['skipped today']
    : kids.length
    ? [`${done} of ${kids.length - passed}`, passed > 0 && `${passed} skipped`, left > 0 && `${duration(left)} left`]
    : [habit.cue, minutes(data, habit) > 0 && duration(minutes(data, habit))]
  const text = (
    <>
      {habit.name}
      {small.some(Boolean) && <small>{small.filter(Boolean).join(' · ')}</small>}
    </>
  )
  return (
    <Hold className={`line tall${open ? ' st' : ''}${skip ? ' skip' : ''}`} onHold={() => toggleSkip(habit)}>
      <button
        className="tick l"
        aria-pressed={partial(data, habit, day) ? 'mixed' : on}
        aria-label={kids.length ? `all of ${habit.name}` : habit.name}
        onClick={() => {
          if (kids.length) tickRoutine(habit, !on)
          else tick(habit.name, !on)
          if (!on) onTick?.()
        }}
      >
        <i />
      </button>
      <button className="tx" aria-expanded={open} onClick={onOpen}>
        {text}
      </button>
      <span className={`n${on ? '' : ' g1'}`}>
        <span className="sr">run </span>
        {runText(run(data, habit, day))}
      </span>
    </Hold>
  )
}

// In the day view its sub habits show when each one starts, taken back to back,
// in place of how long it takes.
function OpenRoutine({ habit, clock = false, onClose }: { habit: Habit; clock?: boolean; onClose: () => void }) {
  const data = useStore(s => s.view)
  const day = today()
  const total = minutes(data, habit)
  const start = clock && habit.start ? parseTime(habit.start) : null
  let at = start ?? 0
  const card = useRef<HTMLElement>(null)
  useEffect(() => {
    card.current?.scrollIntoView({ block: 'nearest' })
  }, [])
  return (
    <section ref={card} className="card now" aria-label={habit.name}>
      <Row habit={habit} open onOpen={onClose} onTick={onClose} />
      <div className="unfold">
        {(habit.cue || total > 0) && (
          <div className="sh in">
            <span>{start !== null ? `${showTime(start)} to ${showTime(start + total)}` : habit.cue}</span>
            <span>{total > 0 && `${duration(total)}${start === null ? ' in all' : ''}`}</span>
          </div>
        )}
        <div className="kids">
          {subs(data, habit).map(k => {
            const on = tickedToday(data, k, day)
            const skip = skipped(data, k, day)
            const from = showTime(at)
            at += k.minutes ?? 0
            return (
              <Hold key={k.name} className={`line${skip ? ' skip' : ''}`} onHold={() => toggleSkip(k)}>
                <button className="tick" aria-pressed={on} aria-label={label(k)} onClick={() => tick(k.name, !on)}>
                  <i />
                </button>
                <span className="tx">
                  {label(k)}
                  {(skip || k.cue) && <small>{skip ? 'skipped today' : k.cue}</small>}
                  {!skip && todaysSteps(k, day).length > 0 && (
                    <ol className="steps-today">
                      {todaysSteps(k, day).map(st => (
                        <li key={st.name}>
                          {st.name}
                          {(st.cue || st.minutes) && (
                            <small>{[st.cue, st.minutes && duration(st.minutes)].filter(Boolean).join(' · ')}</small>
                          )}
                        </li>
                      ))}
                    </ol>
                  )}
                </span>
                {start !== null ? (
                  <span className="meta">{from}</span>
                ) : (
                  k.minutes && <span className="meta">{duration(k.minutes)}</span>
                )}
              </Hold>
            )
          })}
        </div>
        <div className="history" role="img" aria-label={streakSummary(data, habit, day)}>
          <div className="sh" aria-hidden="true">
            <span>last 3 weeks</span>
            <span>run {runText(run(data, habit, day))}</span>
          </div>
          <Marks marks={marks(data, habit, day)} />
        </div>
        <div className="links">
          <button className="tap" onClick={() => toggleSkip(habit)}>
            <span className="box">{skipped(data, habit, day) ? "don't skip" : 'skip today'}</span>
          </button>
          <a className="tap" href={`#/manage?${encodeURIComponent(habit.name)}`}>
            <span className="box">edit ›</span>
          </a>
        </div>
      </div>
    </section>
  )
}

// The steps of a sub habit that fall on this day, in their order.
function todaysSteps(h: Habit, day: string) {
  return (h.steps ?? []).filter(st => (st.days & dayBit(day)) !== 0)
}

type View = 'day' | 'week'
const VIEW_KEY = 'mcos.habits.view' // this device's choice, not data

export function Habits({ desk }: { desk: boolean }) {
  const [view, setView] = useState<View>(() => (localStorage.getItem(VIEW_KEY) === 'week' ? 'week' : 'day'))
  const data = useStore(s => s.view)
  const [open, setOpen] = useState<string | null>(null)
  const day = today()
  const [monday, setMonday] = useState(() => weekOf(day)[0])
  const week = weekOf(monday)
  const due = dueToday(data, day)
  const asked = due.filter(h => !skipped(data, h, day)) // a skipped one isn't counted
  const done = due.filter(h => tickedToday(data, h, day)).length
  const missed = due.filter(h => missedYesterday(data, h, day))
  const resting = topLevel(data).filter(h => !due.includes(h))
  const { kept, asked: all } = weekKept(data, week, day)
  const toggle = (
    <div className="seg l switch" role="group" aria-label="View">
      {(['day', 'week'] as const).map(v => (
        <button
          key={v}
          aria-pressed={v === view}
          onClick={() => {
            localStorage.setItem(VIEW_KEY, v)
            setView(v)
            setMonday(weekOf(day)[0])
          }}
        >
          {v}
        </button>
      ))}
    </div>
  )

  if (!data.habits.length)
    return (
      <div className="scroll habits narrow">
        <div className="head">
          <h1 className="m">habits</h1>
        </div>
        <div className="stack">
          <section className="card now">
            <p className="entry first">Nothing to keep yet.</p>
            <p className="m first">A habit is ticked once a day. A routine holds a few of them.</p>
            <div className="right">
              <a className="pb" href="#/manage">
                add a habit
              </a>
            </div>
          </section>
        </div>
      </div>
    )

  const links = (
    <div className="links">
      <a className="tap" href="#/manage">
        <span className="box">edit habits ›</span>
      </a>
    </div>
  )

  if (view === 'week')
    return (
      <>
        <div className="scroll habits narrow">
          <div className="head">
            <div className="top">
              <h1 className="m" aria-live="polite">
                habits, {weekSpan(week)}
              </h1>
            </div>
            <div className="num">
              <span className="big">{kept}</span>
              <span className="m">of {all}</span>
              <WeekNav week={week} first={firstWeek(data, day)} go={setMonday} />
            </div>
          </div>
          {desk && toggle}
          <Week key={monday} week={week} />
          {links}
        </div>
        {!desk && toggle}
      </>
    )

  return (
    <>
      <div className="scroll habits narrow">
        <div className="head">
          <div className="top">
            <h1 className="m">habits</h1>
            <span className="m">{shortDate(day)}</span>
          </div>
          <div className="num">
            <span className="big">{done}</span>
            <span className="m">of {asked.length} today</span>
          </div>
          <div className="bar grow" role="img" aria-label={`${done} of ${asked.length} habits done today`}>
            {asked.map((h, i) => (
              <i key={h.name} className={i < done ? 'on' : ''} />
            ))}
          </div>
        </div>
        {desk && toggle}
        <div className="stack">
          <Day
            due={due}
            missed={missed}
            open={open}
            onOpen={setOpen}
            body={h => <OpenRoutine key={h.name} habit={h} clock onClose={() => setOpen(null)} />}
          />
          {resting.length > 0 && <p className="note m">not today: {resting.map(h => h.name).join(', ')}</p>}
          {links}
        </div>
      </div>
      {!desk && toggle}
    </>
  )
}
