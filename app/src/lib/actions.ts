// What the screens do. Each action that changes data leaves an undo line for
// five seconds. Nothing asks to confirm.

import { useSyncExternalStore } from 'react'
import { shortDate, today } from './dates.ts'
import { subsOn } from './derive.ts'
import { type Habit, type List, type Step, type Task, label, skipOf } from './model.ts'
import type { Op } from './ops.ts'
import { uniqueId } from './ops.ts'
import { current, dispatch } from './store.ts'

interface Toast {
  message: string
  undo: Op[]
  key: number
}

let toast: Toast | null = null
let key = 0
let clear: ReturnType<typeof setTimeout> | undefined
const listeners = new Set<() => void>()

function show(message: string, undo: Op[]) {
  toast = { message, undo, key: ++key }
  listeners.forEach(l => l())
  clearTimeout(clear)
  clear = setTimeout(dismiss, 5000)
}

export function dismiss() {
  toast = null
  listeners.forEach(l => l())
}

export function useToast(): Toast | null {
  return useSyncExternalStore(
    l => (listeners.add(l), () => listeners.delete(l)),
    () => toast,
  )
}

export function undoToast() {
  if (!toast) return
  dispatch(...toast.undo)
  dismiss()
}

function find(id: string): Task | undefined {
  return current().tasks.find(t => t.id === id)
}

// Capture shows its own undo on the "added" card, so it makes no toast.
export function capture(text: string): Task | null {
  const clean = text.trim()
  if (!clean) return null
  const day = today()
  const task: Task = {
    id: uniqueId(current(), day, clean),
    text: clean,
    list: 'inbox',
    project: null,
    today: false,
    added: day,
    moved: day,
    touched: day,
  }
  dispatch({ type: 'add', task })
  return task
}

export function uncapture(task: Task) {
  dispatch({ type: 'delete', id: task.id })
}

export function move(id: string, list: List, project: string | null) {
  const t = find(id)
  if (!t) return
  dispatch({ type: 'move', id, list, project, day: today() })
  show(`sent to ${list}`, [{ type: 'delete', id }, { type: 'restore', task: t }])
}

export function done(id: string, label = 'done') {
  const t = find(id)
  if (!t) return
  dispatch({ type: 'done', id })
  show(label === 'done' ? `done · ${t.text}` : label, [{ type: 'restore', task: t }])
}

export function remove(id: string, message = 'deleted') {
  const t = find(id)
  if (!t) return
  dispatch({ type: 'delete', id })
  show(message, [{ type: 'restore', task: t }])
}

export function setProject(id: string, project: string | null) {
  dispatch({ type: 'project', id, project, day: today() })
}

export function edit(id: string, text: string) {
  const t = find(id)
  if (!t || text.trim() === t.text || !text.trim()) return
  dispatch({ type: 'edit', id, text, day: today() })
}

export function makeToday(id: string) {
  const before = current().tasks.find(t => t.today)
  dispatch({ type: 'today', id, day: today() })
  show("today's one thing", [{ type: 'today', id: before?.id ?? null, day: today() }])
}

export function addProject(name: string) {
  dispatch({ type: 'addProject', name })
}

export function archiveProject(name: string) {
  dispatch({ type: 'archiveProject', name })
  show(`archived ${name}`, [{ type: 'addProject', name }])
}

export function keep(id: string) {
  dispatch({ type: 'touch', id, day: today() })
}

export function addNext(text: string, project: string) {
  const clean = text.trim()
  if (!clean) return
  const day = today()
  dispatch({
    type: 'add',
    task: {
      id: uniqueId(current(), day, clean),
      text: clean,
      list: 'next',
      project,
      today: false,
      added: day,
      moved: day,
      touched: day,
    },
  })
}

export function tick(habit: string, on: boolean, day = today()) {
  dispatch({ type: 'tick', habit, day, on })
}

// The routine's own tick: ticks every sub habit, or clears them all.
export function tickRoutine(routine: Habit, on: boolean, day = today()) {
  const data = current()
  const names = data.ticks[day] ?? []
  const mine = subsOn(data, routine, day).filter(h => names.includes(h.name) !== on).map(h => h.name)
  // What was skipped stays skipped, unless that's all there is.
  const kept = on ? mine.filter(n => !names.includes(skipOf(n))) : mine
  const habits = kept.length ? kept : mine
  if (!habits.length) return
  dispatch({ type: 'skip', habit: routine.name, day, on: false }, { type: 'ticks', habits, day, on })
  show(`${routine.name} ${on ? 'done' : 'cleared'}${when(day)}`, [
    { type: 'ticks', habits, day, on: !on },
    ...[routine.name, ...habits].filter(n => names.includes(skipOf(n))).map((habit): Op => ({ type: 'skip', habit, day, on: true })),
  ])
}

// Said of a change to another day: ", sat 26 dec".
const when = (day: string) => (day === today() ? '' : `, ${shortDate(day)}`)

// Skipped for the day: the run neither grows nor breaks. Again takes it back.
export function toggleSkip(habit: Habit, day = today()) {
  const names = current().ticks[day] ?? []
  const by = [habit.name, habit.parent].find(n => n && names.includes(skipOf(n)))
  dispatch({ type: 'skip', habit: by ?? habit.name, day, on: !by })
  show(by ? `${by.split(' / ').pop()} not skipped` : `skipped ${label(habit)}${when(day) || ' today'}`, [
    { type: 'skip', habit: by ?? habit.name, day, on: !!by },
    ...(!by && names.includes(habit.name) ? [{ type: 'tick', habit: habit.name, day, on: true } as const] : []),
  ])
}

function clean(name: string): string {
  return name.trim().replace(/ · | \/ /g, ' ')
}

export function addHabit(name: string, cue: string, start: string, minutes: number, days: number): boolean {
  const n = clean(name)
  if (!n || !days || current().habits.some(h => h.name === n)) return false
  dispatch({ type: 'addHabit', habit: { name: n, cue: cue.trim() || null, days, ...(start && { start }), ...(minutes && { minutes }) } })
  return true
}

// Added to a routine with a past, a sub habit counts from today, so the days
// already kept stay kept.
export function addSub(routine: Habit, name: string, minutes: number): boolean {
  const n = clean(name)
  const data = current()
  const full = `${routine.name} / ${n}`
  if (!n || data.habits.some(h => h.name === full)) return false
  const day = today()
  const mine = (t: string) => t === routine.name || t.startsWith(`${routine.name} / `)
  const past = Object.entries(data.ticks).some(([d, names]) => d < day && names.some(mine))
  dispatch({
    type: 'addHabit',
    habit: {
      name: full,
      cue: null,
      days: routine.days,
      parent: routine.name,
      ...(minutes && { minutes }),
      ...(past && { since: day }),
    },
  })
  return true
}

// Returns the habit's full name after the change; a taken or empty name is refused.
export function renameHabit(habit: Habit, name: string): string {
  const n = clean(name)
  const to = habit.parent ? `${habit.parent} / ${n}` : n
  if (!n || to === habit.name || current().habits.some(h => h.name === to)) return habit.name
  dispatch({ type: 'renameHabit', name: habit.name, to })
  return to
}

export function editHabit(name: string, change: { cue?: string; start?: string; minutes?: number; days?: number }) {
  const h = current().habits.find(h => h.name === name)
  if (!h) return
  const cue = change.cue === undefined ? h.cue : change.cue.trim() || null
  const minutes = change.minutes ?? h.minutes ?? 0
  const start = change.start ?? h.start ?? ''
  const days = change.days || h.days
  if (cue === h.cue && minutes === (h.minutes ?? 0) && start === (h.start ?? '') && days === h.days) return
  dispatch({ type: 'editHabit', name, cue, start, minutes, days })
}

// A sub habit's note and steps.
export function editSub(name: string, change: { cue?: string; steps?: Step[] }) {
  const h = current().habits.find(h => h.name === name)
  if (!h) return
  const cue = change.cue === undefined ? h.cue : change.cue.trim() || null
  const steps = change.steps ?? h.steps ?? []
  if (cue === h.cue && steps === h.steps) return
  dispatch({ type: 'editSub', name, cue, steps })
}

// A step with its text cleaned up; without a name, the step as it was.
export function changedStep(step: Step, change: { name?: string; cue?: string; minutes?: number; days?: number }): Step {
  const name = change.name === undefined ? step.name : clean(change.name) || step.name
  const cue = change.cue === undefined ? step.cue : change.cue.trim() || null
  const minutes = change.minutes ?? step.minutes
  return { name, cue, days: change.days || step.days, ...(minutes && { minutes }) }
}

export function removeStep(habit: Habit, i: number) {
  const habits = current().habits
  const steps = habit.steps ?? []
  editSub(habit.name, { steps: steps.filter((_, n) => n !== i) })
  show(`removed ${steps[i].name}`, [{ type: 'setHabits', habits }])
}

export function moved<T>(list: T[], from: number, to: number): T[] {
  const out = [...list]
  out.splice(to, 0, ...out.splice(from, 1))
  return out
}

export function moveSub(routine: Habit, from: number, to: number) {
  const names = current().habits.filter(h => h.parent === routine.name).map(h => h.name)
  if (from === to || to < 0 || to >= names.length) return
  dispatch({ type: 'orderSubs', routine: routine.name, names: moved(names, from, to) })
}

// The log keeps its ticks, so undo brings the run back.
export function removeHabit(habit: Habit) {
  const habits = current().habits
  dispatch({ type: 'removeHabit', name: habit.name })
  show(`removed ${label(habit)}`, [{ type: 'setHabits', habits }])
}

export function finishReview() {
  dispatch({ type: 'review', day: today() })
}
