import '../styles/habits.css'
import { useEffect, useRef, useState } from 'react'
import { tick, tickRoutine, toggleSkip } from '../lib/actions.ts'
import { dayBit, parseDay, parseTime, shortDate, showTime, today, weekOf, weekSpan } from '../lib/dates.ts'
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
} from '../lib/derive.ts'
import { type Habit, label } from '../lib/model.ts'
import { useStore } from '../lib/store.ts'
import { Day, atHand, useClock } from '../ui/Day.tsx'
import { Hold } from '../ui/Hold.tsx'
import { Marks } from '../ui/Marks.tsx'
import { Day as Enso } from '../ui/Enso.tsx'
import { Week, WeekNav } from '../ui/Week.tsx'
import { Head } from '../ui/Head.tsx'

// A habit opened in the day: the same row and, under it, its sub habits with the time each one starts, taken back to
// back. Its marks and times stand in the day's own columns. Press and hold skips it today.
function OpenRoutine({ habit, side = false, onClose }: { habit: Habit; side?: boolean; onClose: () => void }) {
  const data = useStore(s => s.view)
  const day = today()
  const kids = subs(data, habit)
  const total = minutes(data, habit)
  const start = habit.start ? parseTime(habit.start) : null
  const on = tickedToday(data, habit, day)
  const skip = skipped(data, habit, day)
  const left = minutesLeft(data, habit, day)
  const asked = kids.filter(k => !skipped(data, k, day))
  const small = skip
    ? ['skipped today']
    : [
        start !== null && total > 0 ? `until ${showTime(start + total)}` : habit.cue,
        kids.length > asked.length && `${kids.length - asked.length} skipped`,
        kids.length > 0 && left > 0 && left < total && `${duration(left)} left`,
      ]
  let at = start ?? 0
  const card = useRef<HTMLElement>(null)
  useEffect(() => {
    if (!side) card.current?.scrollIntoView({ block: 'nearest' })
  }, [side])
  return (
    <section ref={card} className={`opened${side ? '' : ' here'}`} aria-label={habit.name}>
      <div className="slot">
        <div className="when">
          {start === null ? <span>no time</span> : showTime(start)}
          {total > 0 && <span>{duration(total)}</span>}
        </div>
        <Hold className={`line${skip ? ' skip' : ''}`} onHold={() => toggleSkip(habit)}>
          <button
            className="tick l"
            aria-pressed={partial(data, habit, day) ? 'mixed' : on}
            aria-label={kids.length ? `all of ${habit.name}` : habit.name}
            onClick={() => {
              if (kids.length) tickRoutine(habit, !on)
              else tick(habit.name, !on)
              if (!on) onClose()
            }}
          >
            <i />
          </button>
          <button className="tx st" aria-expanded onClick={onClose}>
            {habit.name}
            {small.some(Boolean) && <small>{small.filter(Boolean).join(' · ')}</small>}
          </button>
          {kids.length > 0 && (
            <span className="meta">
              {asked.filter(k => tickedToday(data, k, day)).length} of {asked.length}
            </span>
          )}
        </Hold>
      </div>
      <div className="unfold">
        {kids.map(k => {
          const kidOn = tickedToday(data, k, day)
          const kidSkip = skipped(data, k, day)
          const steps = kidSkip ? [] : todaysSteps(k, day)
          const from = showTime(at)
          at += k.minutes ?? 0
          return (
            <div key={k.name} className="slot kid">
              <div className="when">
                <span>{start !== null ? from : k.minutes ? duration(k.minutes) : ''}</span>
              </div>
              <Hold className={`line${kidSkip ? ' skip' : ''}`} onHold={() => toggleSkip(k)}>
                <button className="tick" aria-pressed={kidOn} aria-label={label(k)} onClick={() => tick(k.name, !kidOn)}>
                  <i />
                </button>
                <span className="tx">
                  {label(k)}
                  {(kidSkip || k.cue) && <small>{kidSkip ? 'skipped today' : k.cue}</small>}
                  {steps.length > 0 && (
                    <ol className="steps-today">
                      {steps.map(st => (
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
              </Hold>
            </div>
          )
        })}
        <div className="past">
          <div role="img" aria-label={streakSummary(data, habit, day)}>
            <div className="sh" aria-hidden="true">
              <span>last 3 weeks</span>
              <span>run {runText(run(data, habit, day))}</span>
            </div>
            <Marks marks={marks(data, habit, day)} />
          </div>
          <div className="links">
            <button className="tap" onClick={() => toggleSkip(habit)}>
              <span className="box">{skip ? "don't skip" : 'skip today'}</span>
            </button>
            <a className="tap" href={`#/manage?${encodeURIComponent(habit.name)}`}>
              <span className="box">edit ›</span>
            </a>
          </div>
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

export function Habits({ desk, tablet }: { desk: boolean; tablet: boolean }) {
  const [view, setView] = useState<View>(() => (localStorage.getItem(VIEW_KEY) === 'week' ? 'week' : 'day'))
  const data = useStore(s => s.view)
  const [open, setOpen] = useState<string | null>(null)
  const day = today()
  const [monday, setMonday] = useState(() => weekOf(day)[0])
  const week = weekOf(monday)
  const clock = useClock()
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
      <div className="scroll habits">
        <Head name="habits" />
        <div className="stage">
          <Enso total={0} done={0} w={100} />
          <div className="say">
            <h2>nothing to keep yet</h2>
            <p>A habit is ticked once a day. A routine holds a few of them.</p>
            <a className="pb" href="#/manage">
              add a habit
            </a>
          </div>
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

  const size = desk ? 84 : tablet ? 100 : 62
  if (view === 'week')
    return (
      <>
        <div className="scroll habits">
          <Head
            name="week"
            n={kept}
            cap={`of ${all}`}
            short={`of ${all}`}
            pic={<Enso total={all} done={kept} w={size} now={false} />}
            mini={<Enso total={all} done={kept} w={13} now={false} />}
            under={desk ? <>{toggle}{links}</> : undefined}
          />
          <div className="work">
            <div className="all">
              <div className="gh weekof">
                <h2 aria-live="polite">{weekSpan(week)}</h2>
                <WeekNav week={week} first={firstWeek(data, day)} go={setMonday} />
              </div>
              <Week key={monday} week={week} />
              {!desk && links}
            </div>
          </div>
        </div>
        {!desk && toggle}
      </>
    )

  // A tablet has room for one opened habit beside the day; elsewhere it opens in its place.
  const shown = tablet ? (due.find(h => h.name === open) ?? atHand(data, due, clock)) : null
  const body = (h: Habit) => <OpenRoutine key={h.name} habit={h} side={tablet} onClose={() => setOpen(null)} />
  return (
    <>
      <div className="scroll habits">
        <Head
          name={parseDay(day).toLocaleDateString('en-US', { weekday: 'short' }).toLowerCase()}
          sub={shortDate(day).replace(/^\w+ /, '')}
          n={done}
          cap={`of ${asked.length} today`}
          short={`of ${asked.length}`}
          pic={<Enso total={asked.length} done={done} w={size} />}
          mini={<Enso total={asked.length} done={done} w={13} />}
          under={desk ? <>{toggle}{links}</> : undefined}
        />
        <div className="work">
          <div>
            <Day due={due} missed={missed} open={tablet ? (shown?.name ?? null) : open} onOpen={setOpen} body={tablet ? undefined : body} />
            {resting.length > 0 && <p className="resting">not today: {resting.map(h => h.name).join(', ')}</p>}
            {!desk && links}
          </div>
          {shown && <div className="beside">{body(shown)}</div>}
        </div>
      </div>
      {!desk && toggle}
    </>
  )
}
