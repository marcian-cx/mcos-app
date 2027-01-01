// Worked out on read, never stored.

import { addDays, dayBit, daysBetween, parseTime, weekOf } from './dates.ts'
import { type Data, type Habit, type List, type Task, skipOf } from './model.ts'

export function isDue(habit: Habit, day: string): boolean {
  return (habit.days & dayBit(day)) !== 0
}

export function subs(data: Data, routine: Habit): Habit[] {
  return data.habits.filter(h => h.parent === routine.name)
}

// The sub habits it had on that day.
export function subsOn(data: Data, routine: Habit, day: string): Habit[] {
  return subs(data, routine).filter(h => !h.since || h.since <= day)
}

export function topLevel(data: Data): Habit[] {
  return data.habits.filter(h => !h.parent)
}

// How a habit stands on a day. Skipped: it neither adds to the run nor breaks
// it. A routine is done when every sub habit it had then is ticked or skipped,
// at least one of them ticked, and part done when only some are. Skipping the
// routine itself skips whatever in it isn't ticked.
type State = 'done' | 'part' | 'skip' | 'none'

function state(data: Data, habit: Habit, day: string): State {
  const names = data.ticks[day] ?? []
  const skipped = names.includes(skipOf(habit.name)) || (!!habit.parent && names.includes(skipOf(habit.parent)))
  const kids = subsOn(data, habit, day)
  if (!kids.length) return names.includes(habit.name) ? 'done' : skipped ? 'skip' : 'none'
  const on = kids.filter(k => names.includes(k.name)).length
  if (on === kids.length) return 'done'
  if (skipped) return 'skip'
  if (kids.every(k => names.includes(k.name) || names.includes(skipOf(k.name)))) return on ? 'done' : 'skip'
  return on ? 'part' : 'none'
}

const ticked = (data: Data, habit: Habit, day: string) => state(data, habit, day) === 'done'

// Some of a routine's sub habits are ticked, but not all.
export const partial = (data: Data, habit: Habit, day: string) => state(data, habit, day) === 'part'

export const skipped = (data: Data, habit: Habit, day: string) => state(data, habit, day) === 'skip'

function firstDay(data: Data, test: (day: string) => boolean): string | null {
  return Object.keys(data.ticks).filter(test).sort()[0] ?? null
}

// A routine takes the time of its sub habits. 0 means no duration is set.
export function minutes(data: Data, habit: Habit): number {
  const kids = subs(data, habit)
  return kids.length ? kids.reduce((n, k) => n + (k.minutes ?? 0), 0) : (habit.minutes ?? 0)
}

export function minutesLeft(data: Data, habit: Habit, today: string): number {
  const open = (h: Habit) => !['done', 'skip'].includes(state(data, h, today))
  if (!open(habit)) return 0
  const kids = subs(data, habit).filter(open)
  return kids.length ? kids.reduce((n, k) => n + (k.minutes ?? 0), 0) : (habit.minutes ?? 0)
}

// "90 min", then "2 h 15 min" from two hours up
export function duration(n: number): string {
  if (n < 120) return `${n} min`
  return `${Math.floor(n / 60)} h${n % 60 ? ` ${n % 60} min` : ''}`
}

// The run: walk back from yesterday over due days only. A ticked due day adds
// one; a routine done in part adds a half. One missed due day is forgiven but
// adds nothing; two in a row end it. A skipped day is passed over, as if not
// due. Today adds the same.
export function run(data: Data, habit: Habit, today: string): number {
  const worth = (day: string) => (ticked(data, habit, day) ? 1 : partial(data, habit, day) ? 0.5 : 0)
  let count = 0
  const first = firstDay(data, d => worth(d) > 0)
  if (first !== null) {
    let misses = 0
    for (let day = addDays(today, -1); day >= first; day = addDays(day, -1)) {
      if (!isDue(habit, day) || skipped(data, habit, day)) continue
      const w = worth(day)
      if (w > 0) {
        count += w
        misses = 0
      } else if (++misses >= 2) {
        break
      }
    }
  }
  return count + worth(today)
}

// "12", "12½", or "½" on its own.
export function runText(n: number): string {
  const whole = Math.floor(n)
  return n % 1 ? `${whole || ''}½` : `${whole}`
}

// The day as a timetable: habits with a start, in order, and the time between.
// `now` is on the block or the gap the clock is in. A habit that starts before
// the one ahead of it ends is `over` that one.
export type Block = { kind: 'block'; habit: Habit; start: number; minutes: number; now: boolean; over: Block[] }
export type Slot =
  | Block
  | { kind: 'gap'; minutes: number; now: boolean } // now: the minutes left of it
  | { kind: 'end' } // the clock is past the last block

export function timetable(data: Data, habits: Habit[], clock: number): Slot[] {
  const blocks = habits
    .filter(h => h.start)
    .map((habit): Block => ({ kind: 'block', habit, start: parseTime(habit.start!), minutes: minutes(data, habit), now: false, over: [] }))
    .sort((a, b) => a.start - b.start || b.minutes - a.minutes)
  const at = blocks.filter(b => b.start <= clock && clock < b.start + b.minutes).pop()
  if (at) at.now = true
  const out: Slot[] = []
  let under: Block | null = null // the last block not over another
  let end = 0
  for (const b of blocks) {
    if (under && b.start < end) under.over.push(b)
    else {
      const now = !at && clock < b.start && (!under || clock >= end)
      if (now) out.push({ kind: 'gap', minutes: b.start - clock, now })
      else if (under && b.start > end) out.push({ kind: 'gap', minutes: b.start - end, now })
      out.push(b)
      under = b
    }
    end = Math.max(end, b.start + b.minutes)
  }
  if (under && !at && clock >= end) out.push({ kind: 'end' })
  return out
}

// Routines and standalone habits; sub habits count through their routine.
export function dueToday(data: Data, today: string): Habit[] {
  return topLevel(data).filter(h => isDue(h, today))
}

export function tickedToday(data: Data, habit: Habit, today: string): boolean {
  return ticked(data, habit, today)
}

// Due yesterday, not ticked yesterday or today. A habit never ticked has no
// run to lose, so it is never shown as missed.
export function missedYesterday(data: Data, habit: Habit, today: string): boolean {
  const y = addDays(today, -1)
  return (
    isDue(habit, y) &&
    state(data, habit, y) === 'none' &&
    !ticked(data, habit, today) &&
    !skipped(data, habit, today) &&
    firstDay(data, d => ticked(data, habit, d)) !== null
  )
}

export type Mark = 'kept' | 'partial' | 'missed' | 'skip' | 'off' | 'now' | 'nowPartial' | 'nowDone'

// The last 21 days, oldest first. Days before the first tick count as not due.
// A partial day is half done: half a day for the run, half filled here.
export function marks(data: Data, habit: Habit, today: string): Mark[] {
  const out: Mark[] = []
  const first = firstDay(data, d => ticked(data, habit, d) || partial(data, habit, d))
  for (let i = 20; i >= 0; i--) {
    const day = addDays(today, -i)
    const done = ticked(data, habit, day)
    const some = partial(data, habit, day)
    if (skipped(data, habit, day)) out.push('skip')
    else if (i === 0) out.push(done ? 'nowDone' : some ? 'nowPartial' : 'now')
    else if (some) out.push('partial')
    else if (!isDue(habit, day) || first === null || day < first) out.push(done ? 'kept' : 'off')
    else out.push(done ? 'kept' : 'missed')
  }
  return out
}

// A day in the week view. Open: today, not done yet. Off: not due, or before
// the habit began.
export type WeekMark = 'done' | 'part' | 'skip' | 'missed' | 'open' | 'off' | 'ahead'

export function weekMark(data: Data, habit: Habit, day: string, today: string): WeekMark {
  const s = state(data, habit, day)
  if (s !== 'none') return s
  if (!isDue(habit, day) || (habit.since && day < habit.since)) return 'off'
  if (day > today) return 'ahead'
  if (day === today) return 'open'
  const first = firstDay(data, d => ['done', 'part'].includes(state(data, habit, d)))
  return first === null || day < first ? 'off' : 'missed'
}

// Days already here can be changed; a day it wasn't due can't.
export function canEdit(habit: Habit, day: string, today: string): boolean {
  return day <= today && isDue(habit, day) && (!habit.since || habit.since <= day)
}

// What a week holds: habit days kept, a part-done one as half, of those asked.
// Skipped days and days marked off, such as those before a habit began, aren't asked.
export function weekKept(data: Data, week: string[], today: string): { kept: number; asked: number } {
  let kept = 0
  let asked = 0
  for (const h of topLevel(data))
    for (const day of week) {
      const m = weekMark(data, h, day, today)
      if (!isDue(h, day) || m === 'skip' || m === 'off') continue
      asked++
      kept += m === 'done' ? 1 : m === 'part' ? 0.5 : 0
    }
  return { kept, asked }
}

// The first week with anything in it; there is nothing to see before it.
export function firstWeek(data: Data, today: string): string {
  return weekOf(firstDay(data, d => data.ticks[d].length > 0) ?? today)[0]
}

export function streakSummary(data: Data, habit: Habit, today: string): string {
  const m = marks(data, habit, today)
  const some = m.filter(x => x === 'partial').length
  const kept = m.filter(x => x === 'kept' || x === 'nowDone').length + some / 2
  const due = m.filter(x => x === 'kept' || x === 'partial' || x === 'missed' || x === 'nowDone').length
  const r = run(data, habit, today)
  return `${habit.name.replace(' / ', ', ')}: ${runText(r)} ${r === 1 ? 'day' : 'days'} in a row. Kept ${runText(kept)} of ${due} due days in the last 3 weeks, counting a part-done day as half.`
}

export function count(data: Data, list: List): number {
  return data.tasks.filter(t => t.list === list).length
}

export function inList(data: Data, list: List): Task[] {
  return data.tasks.filter(t => t.list === list).sort((a, b) => a.moved.localeCompare(b.moved))
}

export function age(from: string, today: string): number {
  return Math.max(0, daysBetween(from, today))
}

// "2 days", "9 days"
export function waitingAge(t: Task, today: string): string {
  const n = age(t.moved, today)
  return n === 0 ? 'today' : `${n} ${n === 1 ? 'day' : 'days'}`
}

export function waitingLong(t: Task, today: string): boolean {
  return age(t.moved, today) > 7
}

export function isStale(t: Task, today: string): boolean {
  return (t.list === 'next' || t.list === 'someday') && age(t.touched, today) > 30
}

// "6w"
export function staleAge(t: Task, today: string): string {
  return `${Math.floor(age(t.touched, today) / 7)}w`
}

// Stale first, then oldest first.
export function forReview(tasks: Task[], today: string): Task[] {
  return [...tasks].sort((a, b) => {
    const s = Number(isStale(b, today)) - Number(isStale(a, today))
    return s || a.touched.localeCompare(b.touched)
  })
}

// "untouched 6 weeks"
export function untouched(t: Task, today: string): string {
  const n = age(t.touched, today)
  if (n === 0) return 'touched today'
  if (n < 14) return `untouched ${n} ${n === 1 ? 'day' : 'days'}`
  return `untouched ${Math.floor(n / 7)} weeks`
}

export function projectsWithoutNext(data: Data): string[] {
  return data.projects.filter(p => !data.tasks.some(t => t.list === 'next' && t.project === p))
}
