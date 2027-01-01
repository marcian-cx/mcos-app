import '../styles/habits.css'
import { useEffect, useRef, useState } from 'react'
import { addHabit } from '../lib/actions.ts'
import { EVERY_DAY, parseTime, showTime } from '../lib/dates.ts'
import { duration, minutes, subs, topLevel } from '../lib/derive.ts'
import { type Habit, formatDays } from '../lib/model.ts'
import { useStore } from '../lib/store.ts'
import { Days, EditHabit } from '../ui/EditHabit.tsx'
import { Head } from '../ui/Head.tsx'
import { Split } from '../ui/Split.tsx'

function NewHabit() {
  const [name, setName] = useState('')
  const [cue, setCue] = useState('')
  const [start, setStart] = useState('')
  const [min, setMin] = useState('')
  const [days, setDays] = useState(EVERY_DAY)
  return (
    <form
      className="group newhabit"
      onSubmit={e => {
        e.preventDefault()
        if (!addHabit(name, cue, start, Number(min), days)) return
        setName('')
        setCue('')
        setStart('')
        setMin('')
        setDays(EVERY_DAY)
      }}
    >
      <div className="gh">
        <h2>new habit</h2>
      </div>
      <label className="field">
        <span>name</span>
        <input value={name} onChange={e => setName(e.target.value)} />
      </label>
      <label className="field">
        <span>cue</span>
        <input value={cue} onChange={e => setCue(e.target.value)} />
      </label>
      <div className="fields">
        <label className="field">
          <span>starts</span>
          <input type="time" value={start} onChange={e => setStart(e.target.value)} />
        </label>
        <label className="field">
          <span>minutes</span>
          <input inputMode="numeric" value={min} onChange={e => setMin(e.target.value.replace(/\D/g, '').slice(0, 3))} />
        </label>
      </div>
      <Days value={days} onChange={setDays} />
      <div className="right">
        <button type="submit" className="pb" disabled={!name.trim() || !days}>
          add
        </button>
      </div>
    </form>
  )
}

// Add, edit and remove habits. Reached from a habit's own edit button
// (#/manage?its name), it opens on that habit, and done goes back. Removing keeps the log, so its ticks stay in git.
export function Manage({ tablet }: { tablet: boolean }) {
  const data = useStore(s => s.view)
  // The key stays put while the name is edited, so typing keeps its place.
  const [from] = useState(() => decodeURIComponent(location.hash.split('?')[1] ?? ''))
  const [open, setOpen] = useState<{ key: string; name: string } | null>(from ? { key: from, name: from } : null)
  const page = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (from) page.current?.querySelector('.newhabit')?.scrollIntoView({ block: 'start' })
  }, [from])
  const tops = topLevel(data)
  const editing = tops.find(h => h.name === open?.name)

  const about = (h: Habit) => {
    const kids = subs(data, h).length
    const min = minutes(data, h)
    return [formatDays(h.days), h.start && showTime(parseTime(h.start)), kids > 0 && `${kids} sub ${kids === 1 ? 'habit' : 'habits'}`, min > 0 && duration(min)]
      .filter(Boolean)
      .join(' · ')
  }

  const row = (h: Habit) => (
    <div key={h.name} className={`line${h.name === open?.name ? ' here' : ''}`}>
      <button className="tx" aria-expanded={h.name === open?.name} onClick={() => setOpen({ key: h.name, name: h.name })}>
        {h.name}
        <small>{about(h)}</small>
      </button>
      <span className="meta" aria-hidden="true">
        edit ›
      </span>
    </div>
  )
  const body = (h: Habit) => (
    <EditHabit
      key={open!.key}
      habit={h}
      kids={subs(data, h)}
      onRename={name => setOpen({ key: open!.key, name })}
      onClose={() => (from ? (location.hash = '#/habits') : setOpen(null))}
    />
  )

  // A tablet keeps the whole list on the left and the form on the right; elsewhere a habit opens in its place.
  return (
    <div className="scroll manage" ref={page}>
      <Head back={['habits', '#/habits']} name="edit habits" />
      <div className="work">
        {tablet ? tops.length > 0 && <section>{tops.map(row)}</section> : <Split habits={tops} open={open?.name ?? null} row={row} body={body} />}
        {tablet && editing && body(editing)}
        {!editing && <NewHabit />}
      </div>
    </div>
  )
}
