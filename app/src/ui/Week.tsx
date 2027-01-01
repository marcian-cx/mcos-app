import { useEffect, useRef, useState } from 'react'
import { tick, tickRoutine, toggleSkip } from '../lib/actions.ts'
import { DAY_NAMES, addDays, parseDay, shortDate, today, weekOf } from '../lib/dates.ts'
import { type WeekMark, canEdit, run, runText, skipped, subsOn, tickedToday, topLevel, weekMark } from '../lib/derive.ts'
import { type Data, type Habit, label } from '../lib/model.ts'
import { useStore } from '../lib/store.ts'
import { Hold } from './Hold.tsx'
import { Day } from './Enso.tsx'

const SAID: Record<WeekMark, string> = {
  done: 'done',
  part: 'part done',
  skip: 'skipped',
  missed: 'missed',
  open: 'not done yet',
  off: 'not due',
  ahead: 'to come',
}

// Back and forward a week at a time. Tapping "week" returns to this one.
export function WeekNav({ week, first, go }: { week: string[]; first: string; go: (monday: string) => void }) {
  return (
    <div className="weeknav">
      <button aria-label="Week before" disabled={week[0] <= first} onClick={() => go(addDays(week[0], -7))}>
        <i>‹</i>
      </button>
      <button aria-label="Week after" disabled={week[0] >= weekOf(today())[0]} onClick={() => go(addDays(week[0], 7))}>
        <i>›</i>
      </button>
    </div>
  )
}

function DayHeads({ week }: { week: string[] }) {
  const data = useStore(s => s.view)
  const now = today()
  return (
    <div className="heads" aria-hidden="true">
      <div className="seven">
      {week.map((d, i) => (
        <span key={d} className={d === now ? 'now' : ''}>
          <Stood day={d} data={data} />
          {DAY_NAMES[i][0]}
          <b>{parseDay(d).getDate()}</b>
        </span>
      ))}
      </div>
      <span className="runs">run</span>
    </div>
  )
}

// That day's picture, as far as it got.
function Stood({ day, data }: { day: string; data: Data }) {
  const now = today()
  const m = topLevel(data).map(h => weekMark(data, h, day, now)).filter(x => x !== 'off' && x !== 'skip')
  return <Day total={m.length} done={m.filter(x => x === 'done').length} w={24} now={day === now} />
}

// The run as it stood at the end of that week.
function Named({ habit, week }: { habit: Habit; week: string[] }) {
  const data = useStore(s => s.view)
  const now = today()
  return (
    <div className="named">
      <span>{habit.name}</span>
      <span className="ran">
        <span>run </span>
        {runText(run(data, habit, week[6] < now ? week[6] : now))}
      </span>
    </div>
  )
}

// A habit ticks where it's tapped. A routine opens that day instead. Either is
// skipped by press and hold.
function Cells({ habit, week, onOpen }: { habit: Habit; week: string[]; onOpen: (day: string) => void }) {
  const data = useStore(s => s.view)
  const now = today()
  return (
    <div className="seven">
      {week.map(d => {
        const m = weekMark(data, habit, d, now)
        const ok = canEdit(habit, d, now)
        const holds = subsOn(data, habit, d).length > 0
        return (
          <Hold key={d} className="" onHold={() => ok && !(holds && m === 'done') && toggleSkip(habit, d)}>
            <button
              className={`daymark ${m}`}
              aria-label={`${habit.name}, ${shortDate(d)}, ${SAID[m]}`}
              aria-haspopup={holds ? 'dialog' : undefined}
              disabled={!ok}
              onClick={() => (holds ? onOpen(d) : tick(habit.name, m !== 'done', d))}
            >
              <i />
            </button>
          </Hold>
        )
      })}
    </div>
  )
}

// A routine on one day: all of it, some of it, or skipped.
function DayModal({ routine, day, onClose }: { routine: Habit; day: string; onClose: () => void }) {
  const data = useStore(s => s.view)
  const box = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    box.current?.showModal()
  }, [])
  const kids = subsOn(data, routine, day)
  const m = weekMark(data, routine, day, today())
  const on = m === 'done'
  const asked = kids.filter(k => !skipped(data, k, day))
  return (
    <dialog
      ref={box}
      className="modal"
      aria-label={`${routine.name}, ${shortDate(day)}`}
      onClose={onClose}
      onClick={e => e.target === e.currentTarget && box.current?.close()}
    >
      <div className="inside">
        <div className="sh">
          <span>{shortDate(day)}</span>
          <span>{m === 'skip' ? 'skipped' : `${asked.filter(k => tickedToday(data, k, day)).length} of ${asked.length}`}</span>
        </div>
        <div className={`line${m === 'skip' ? ' skip' : ''}`}>
          <button
            className="tick l"
            aria-pressed={m === 'part' ? 'mixed' : on}
            aria-label={`all of ${routine.name}`}
            onClick={() => tickRoutine(routine, !on, day)}
          >
            <i />
          </button>
          <h2 className="tx">{routine.name}</h2>
        </div>
        <div>
          {kids.map(k => {
            const kidOn = tickedToday(data, k, day)
            const skip = skipped(data, k, day)
            return (
              <Hold key={k.name} className={`line${skip ? ' skip' : ''}`} onHold={() => toggleSkip(k, day)}>
                <button className="whole" aria-pressed={kidOn} onClick={() => tick(k.name, !kidOn, day)}>
                  <span className="tick" aria-hidden="true">
                    <i />
                  </span>
                  <span className="tx">{label(k)}</span>
                  {skip && <span className="meta">skipped</span>}
                </button>
              </Hold>
            )
          })}
        </div>
        <div className="ends">
          {on ? (
            <span />
          ) : (
            <button className="tap" onClick={() => toggleSkip(routine, day)}>
              <span className="box">{m === 'skip' ? "don't skip" : 'skip the day'}</span>
            </button>
          )}
          <button className="pb" autoFocus onClick={() => box.current?.close()}>
            done
          </button>
        </div>
      </div>
    </dialog>
  )
}

export function Week({ week }: { week: string[] }) {
  const data = useStore(s => s.view)
  const [at, setAt] = useState<{ routine: Habit; day: string } | null>(null)
  return (
    <div className="weekly">
      <DayHeads week={week} />
      {topLevel(data).map(h => (
        <section key={h.name}>
          <Named habit={h} week={week} />
          <Cells habit={h} week={week} onOpen={day => setAt({ routine: h, day })} />
        </section>
      ))}
      {at && <DayModal {...at} onClose={() => setAt(null)} />}
    </div>
  )
}
