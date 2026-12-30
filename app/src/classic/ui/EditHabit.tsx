import { type ReactNode, useEffect, useRef, useState } from 'react'
import { addSub, changedStep, editHabit, editSub, moved, moveSub, removeHabit, removeStep, renameHabit } from '../../lib/actions.ts'
import { DAY_NAMES, EVERY_DAY } from '../../lib/dates.ts'
import { duration } from '../../lib/derive.ts'
import { type Habit, type Step, formatDays, label } from '../../lib/model.ts'

const digits = (s: string) => s.replace(/\D/g, '').slice(0, 3)

// What's being typed, starting over in the same render when the saved value
// changes under it: after a move or a remove, a row shows another item.
function useDraft(value: string) {
  const [draft, setDraft] = useState({ value, text: value })
  if (draft.value !== value) setDraft({ value, text: value })
  return [draft.value === value ? draft.text : value, (text: string) => setDraft({ value, text })] as const
}

// Saves when you leave it. A name it can't take goes back to what it was.
function Name({ habit, onRename, ariaLabel }: { habit: Habit; onRename?: (name: string) => void; ariaLabel?: string }) {
  const [text, setText] = useDraft(label(habit))
  return (
    <input
      aria-label={ariaLabel}
      value={text}
      onChange={e => setText(e.target.value)}
      onKeyDown={e => e.key === 'Enter' && e.currentTarget.blur()}
      onBlur={() => {
        const name = renameHabit(habit, text)
        if (name === habit.name) setText(label(habit))
        else onRename?.(name)
      }}
    />
  )
}

// Any other text: saves when you leave it.
function Text({ value, onSave, minutes = false, ...rest }: { value: string; onSave: (text: string) => void; minutes?: boolean; 'aria-label'?: string; placeholder?: string }) {
  const [text, setText] = useDraft(value)
  return (
    <input
      {...rest}
      inputMode={minutes ? 'numeric' : undefined}
      value={text}
      onChange={e => setText(minutes ? digits(e.target.value) : e.target.value)}
      onKeyDown={e => e.key === 'Enter' && e.currentTarget.blur()}
      onBlur={() => {
        if (text === value) return
        onSave(text)
        if (!text.trim()) setText(value) // an empty name is refused; an allowed blank comes back as one
      }}
    />
  )
}

function Minutes({ habit, ariaLabel }: { habit: Habit; ariaLabel?: string }) {
  return (
    <Text minutes aria-label={ariaLabel} value={String(habit.minutes ?? '')} onSave={t => editHabit(habit.name, { minutes: Number(t) })} />
  )
}

export function Days({ value, onChange }: { value: number; onChange: (days: number) => void }) {
  return (
    <div className="seg days" role="group" aria-label="Days">
      {DAY_NAMES.map((d, i) => (
        <button key={d} type="button" aria-pressed={(value & (1 << i)) !== 0} onClick={() => onChange(value ^ (1 << i))}>
          {d}
        </button>
      ))}
    </div>
  )
}

// Rows you can drag into order, or move with the arrow keys. One opens at a time
// to show the rest of what it holds; while one is open the order stays put.
function Rows<T>({
  items,
  name,
  onMove,
  row,
  details,
}: {
  items: T[]
  name: (item: T) => string
  onMove: (from: number, to: number) => void
  row: (item: T, i: number) => ReactNode
  details: (item: T, i: number, close: () => void) => ReactNode
}) {
  const [open, setOpen] = useState<number | null>(null)
  const [drag, setDrag] = useState<{ from: number; to: number; y: number; dy: number; row: number } | null>(null)
  const list = useRef<HTMLDivElement>(null)
  const focus = useRef<number | null>(null)
  useEffect(() => {
    if (focus.current === null) return
    list.current?.querySelectorAll<HTMLButtonElement>(':scope > div > .subedit > .grip')[focus.current]?.focus()
    focus.current = null
  })

  const shift = (i: number) => {
    if (!drag) return undefined
    if (i === drag.from) return { transform: `translateY(${drag.dy}px)`, zIndex: 1, position: 'relative' as const }
    const by = i > drag.from && i <= drag.to ? -1 : i < drag.from && i >= drag.to ? 1 : 0
    return { transform: `translateY(${by * drag.row}px)`, transition: 'transform .16s ease-out' }
  }

  return (
    <div ref={list}>
      {items.map((item, i) => (
        <div key={i} style={shift(i)}>
          <div className={`subedit${drag?.from === i ? ' held' : ''}`}>
            <button
              type="button"
              className="grip"
              disabled={open !== null}
              aria-label={`Move ${name(item)}, ${i + 1} of ${items.length}. Use the up and down arrows.`}
              onKeyDown={e => {
                const to = e.key === 'ArrowUp' ? i - 1 : e.key === 'ArrowDown' ? i + 1 : -1
                if (to < 0 || to >= items.length) return
                e.preventDefault()
                focus.current = to
                onMove(i, to)
              }}
              onPointerDown={e => {
                e.currentTarget.setPointerCapture(e.pointerId)
                setDrag({ from: i, to: i, y: e.clientY, dy: 0, row: e.currentTarget.parentElement!.offsetHeight })
              }}
              onPointerMove={e => {
                if (!drag) return
                const max = (items.length - 1 - drag.from) * drag.row
                const dy = Math.max(-drag.from * drag.row, Math.min(max, e.clientY - drag.y))
                setDrag({ ...drag, dy, to: drag.from + Math.round(dy / drag.row) })
              }}
              onPointerUp={() => {
                if (drag && drag.from !== drag.to) onMove(drag.from, drag.to)
                setDrag(null)
              }}
              onPointerCancel={() => setDrag(null)}
            >
              <i />
            </button>
            {row(item, i)}
            <button
              type="button"
              className="x more"
              aria-expanded={open === i}
              aria-label={`More for ${name(item)}`}
              onClick={() => setOpen(open === i ? null : i)}
            >
              ›
            </button>
          </div>
          {open === i && <div className="details">{details(item, i, () => setOpen(null))}</div>}
        </div>
      ))}
    </div>
  )
}

function Subs({ routine, kids }: { routine: Habit; kids: Habit[] }) {
  return (
    <Rows
      items={kids}
      name={label}
      onMove={(from, to) => moveSub(routine, from, to)}
      row={k => (
        <>
          <Name habit={k} ariaLabel="Sub habit" />
          <span className="mins">
            <Minutes habit={k} ariaLabel={`Minutes for ${label(k)}`} />
            min
          </span>
        </>
      )}
      details={(k, _, close) => (
        <>
          <label className="field">
            <span>note</span>
            <Text value={k.cue ?? ''} onSave={cue => editSub(k.name, { cue })} />
          </label>
          <Steps habit={k} />
          <button
            type="button"
            className="ul tap"
            onClick={() => {
              removeHabit(k)
              close()
            }}
          >
            remove {label(k)}
          </button>
        </>
      )}
    />
  )
}

// What a sub habit is made of. Each step can have a note, minutes and its own days.
function Steps({ habit }: { habit: Habit }) {
  const steps = habit.steps ?? []
  const change = (i: number, to: Parameters<typeof changedStep>[1]) =>
    editSub(habit.name, { steps: steps.map((s, n) => (n === i ? changedStep(s, to) : s)) })
  return (
    <div>
      <div className="sh">
        <h4>steps</h4>
        {steps.length > 0 && <span>{steps.length}</span>}
      </div>
      <Rows<Step>
        items={steps}
        name={s => s.name}
        onMove={(from, to) => editSub(habit.name, { steps: moved(steps, from, to) })}
        row={(s, i) => (
          <>
            <Text aria-label="Step" value={s.name} onSave={name => change(i, { name })} />
            {s.days !== EVERY_DAY && <span className="mins">{formatDays(s.days)}</span>}
          </>
        )}
        details={(s, i, close) => (
          <>
            <div className="fields">
              <label className="field wide">
                <span>note</span>
                <Text value={s.cue ?? ''} onSave={cue => change(i, { cue })} />
              </label>
              <label className="field">
                <span>minutes</span>
                <Text minutes value={String(s.minutes ?? '')} onSave={t => change(i, { minutes: Number(t) })} />
              </label>
            </div>
            <Days value={s.days} onChange={days => change(i, { days })} />
            <button
              type="button"
              className="ul tap"
              onClick={() => {
                removeStep(habit, i)
                close()
              }}
            >
              remove {s.name}
            </button>
          </>
        )}
      />
      <NewStep onAdd={name => editSub(habit.name, { steps: [...steps, changedStep({ name: '', cue: null, days: EVERY_DAY }, { name })] })} />
    </div>
  )
}

function NewStep({ onAdd }: { onAdd: (name: string) => void }) {
  const [name, setName] = useState('')
  return (
    <form
      className="subedit new"
      onSubmit={e => {
        e.preventDefault()
        if (!name.trim()) return
        onAdd(name)
        setName('')
      }}
    >
      <input aria-label="New step" placeholder="new step" value={name} onChange={e => setName(e.target.value)} />
      <button className="x" aria-label="Add step" disabled={!name.trim()}>
        +
      </button>
    </form>
  )
}

function NewSub({ routine }: { routine: Habit }) {
  const [name, setName] = useState('')
  const [min, setMin] = useState('')
  const first = useRef<HTMLInputElement>(null)
  return (
    <form
      className="subedit new"
      onSubmit={e => {
        e.preventDefault()
        if (!addSub(routine, name, Number(min))) return
        setName('')
        setMin('')
        first.current?.focus()
      }}
    >
      <input ref={first} aria-label="New sub habit" placeholder="new sub habit" value={name} onChange={e => setName(e.target.value)} />
      <span className="mins">
        <input aria-label="Minutes" inputMode="numeric" value={min} onChange={e => setMin(digits(e.target.value))} />
        min
      </span>
      <button className="x" aria-label="Add sub habit" disabled={!name.trim()}>
        +
      </button>
    </form>
  )
}

// A habit opened in place in manage. Every change is saved as it's made.
export function EditHabit({
  habit,
  kids,
  onRename,
  onClose,
}: {
  habit: Habit
  kids: Habit[]
  onRename: (name: string) => void
  onClose: () => void
}) {
  const [cue, setCue] = useState(habit.cue ?? '')
  const [start, setStart] = useState(habit.start ?? '')
  const total = kids.reduce((n, k) => n + (k.minutes ?? 0), 0)
  return (
    <section className="card now newhabit" aria-label={`Edit ${habit.name}`}>
      <label className="field">
        <span>name</span>
        <Name habit={habit} onRename={onRename} />
      </label>
      <label className="field">
        <span>cue</span>
        <input
          value={cue}
          onChange={e => setCue(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && e.currentTarget.blur()}
          onBlur={() => editHabit(habit.name, { cue })}
        />
      </label>
      <div className="fields">
        <label className="field">
          <span>starts</span>
          <input
            type="time"
            value={start}
            onChange={e => setStart(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && e.currentTarget.blur()}
            onBlur={() => editHabit(habit.name, { start })}
          />
        </label>
        {kids.length === 0 ? (
          <label className="field">
            <span>minutes</span>
            <Minutes habit={habit} />
          </label>
        ) : (
          <div className="field">
            <span>takes</span>
            <b className="total">{total > 0 ? duration(total) : ''}</b>
          </div>
        )}
      </div>
      <Days value={habit.days} onChange={days => editHabit(habit.name, { days })} />
      <div>
        <div className="sh">
          <h3>sub habits</h3>
          {kids.length > 0 && <span>{kids.length}</span>}
        </div>
        <Subs routine={habit} kids={kids} />
        <NewSub routine={habit} />
      </div>
      <div className="ends">
        <button
          type="button"
          className="ul tap"
          onClick={() => {
            removeHabit(habit)
            onClose()
          }}
        >
          remove
        </button>
        <button type="button" className="pb" onClick={onClose}>
          done
        </button>
      </div>
    </section>
  )
}
