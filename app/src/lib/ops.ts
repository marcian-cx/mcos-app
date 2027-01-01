// Every change is an op applied to this device's copy of the data. Undo is the
// inverse op. A task is known by its added date and text.

import { type Data, type Habit, type List, type Step, type Task, label, skipOf, taskId } from './model.ts'

import { today } from './dates.ts'
import type { Sources } from './sources.ts'
import { count } from './stats.ts'

export type Op =
  | { type: 'add'; task: Task }
  | { type: 'restore'; task: Task } // undo of done or delete
  | { type: 'move'; id: string; list: List; project: string | null; day: string }
  | { type: 'edit'; id: string; text: string; day: string }
  | { type: 'project'; id: string; project: string | null; day: string }
  | { type: 'done'; id: string }
  | { type: 'delete'; id: string }
  | { type: 'touch'; id: string; day: string }
  | { type: 'today'; id: string | null; day: string }
  | { type: 'addProject'; name: string }
  | { type: 'archiveProject'; name: string }
  | { type: 'tick'; habit: string; day: string; on: boolean }
  | { type: 'skip'; habit: string; day: string; on: boolean } // on takes the habit's own tick away
  | { type: 'ticks'; habits: string[]; day: string; on: boolean }
  | { type: 'review'; day: string }
  | { type: 'notes'; text: string }
  | { type: 'count'; day: string; numbers: Record<string, number>; keep?: boolean } // the day's numbers; keep: what is there stands
  | { type: 'sources'; sources: Sources }
  | { type: 'addHabit'; habit: Habit; at?: number }
  | { type: 'removeHabit'; name: string }
  | { type: 'setHabits'; habits: Habit[] }
  | { type: 'renameHabit'; name: string; to: string } // full names; the log follows
  | { type: 'editHabit'; name: string; cue: string | null; start?: string; minutes?: number; days: number }
  | { type: 'editSub'; name: string; cue: string | null; steps: Step[] }
  | { type: 'orderSubs'; routine: string; names: string[] }

export function uniqueId(data: Data, added: string, text: string): string {
  const ids = new Set(data.tasks.map(t => t.id))
  let id = taskId(added, text)
  for (let n = 2; ids.has(id); n++) id = taskId(added, `${text} (${n})`)
  return id
}

function mapTask(data: Data, id: string, f: (t: Task) => Task): Data {
  if (!data.tasks.some(t => t.id === id)) return data
  return { ...data, tasks: data.tasks.map(t => (t.id === id ? f(t) : t)) }
}

function withProject(data: Data, project: string | null): Data {
  if (!project || data.projects.includes(project)) return data
  return { ...data, projects: [...data.projects, project] }
}

export function apply(data: Data, op: Op): Data {
  switch (op.type) {
    case 'add':
    case 'restore': {
      if (data.tasks.some(t => t.id === op.task.id)) return data
      let next = withProject(data, op.task.project)
      if (op.task.today) next = { ...next, tasks: next.tasks.map(t => ({ ...t, today: false })) }
      return { ...next, tasks: [...next.tasks, op.task] }
    }
    case 'move':
      return withProject(
        mapTask(data, op.id, t => ({
          ...t,
          list: op.list,
          project: op.project,
          today: op.list === 'next' ? t.today : false,
          moved: t.list === op.list ? t.moved : op.day,
          touched: op.day,
        })),
        op.project,
      )
    case 'edit': {
      const text = op.text.trim()
      if (!text) return data
      return mapTask(data, op.id, t => ({ ...t, text, id: taskId(t.added, text), touched: op.day }))
    }
    case 'project':
      return withProject(
        mapTask(data, op.id, t => ({ ...t, project: op.project, touched: op.day })),
        op.project,
      )
    case 'done':
    case 'delete':
      return { ...data, tasks: data.tasks.filter(t => t.id !== op.id) }
    case 'touch':
      return mapTask(data, op.id, t => ({ ...t, touched: op.day }))
    case 'today':
      return {
        ...data,
        tasks: data.tasks.map(t =>
          t.id === op.id && t.list === 'next'
            ? { ...t, today: true, touched: op.day }
            : t.today
              ? { ...t, today: false }
              : t,
        ),
      }
    case 'addProject':
      return withProject(data, op.name.trim() || null)
    case 'archiveProject':
      return { ...data, projects: data.projects.filter(p => p !== op.name) }
    case 'tick': {
      const names = data.ticks[op.day] ?? []
      const has = names.includes(op.habit)
      if (has === op.on) return data
      const nextNames = op.on ? [...names.filter(n => n !== skipOf(op.habit)), op.habit] : names.filter(n => n !== op.habit)
      return { ...data, ticks: { ...data.ticks, [op.day]: nextNames } }
    }
    case 'skip': {
      const others = (data.ticks[op.day] ?? []).filter(n => n !== skipOf(op.habit) && !(op.on && n === op.habit))
      return { ...data, ticks: { ...data.ticks, [op.day]: op.on ? [...others, skipOf(op.habit)] : others } }
    }
    case 'ticks': {
      const names = data.ticks[op.day] ?? []
      const others = names.filter(n => !op.habits.some(h => n === h || (op.on && n === skipOf(h))))
      return { ...data, ticks: { ...data.ticks, [op.day]: op.on ? [...others, ...op.habits] : others } }
    }
    case 'renameHabit': {
      if (op.name === op.to || data.habits.some(h => h.name === op.to)) return data
      const next = new Map<string, string>([[op.name, op.to]])
      for (const h of data.habits) if (h.parent === op.name) next.set(h.name, `${op.to} / ${label(h)}`)
      for (const [was, now] of [...next]) next.set(skipOf(was), skipOf(now))
      const to = (n: string) => next.get(n) ?? n
      return {
        ...data,
        habits: data.habits.map(h => ({ ...h, name: to(h.name), ...(h.parent && { parent: to(h.parent) }) })),
        ticks: Object.fromEntries(Object.entries(data.ticks).map(([d, ns]) => [d, [...new Set(ns.map(to))]])),
      }
    }
    case 'editHabit': // sub habits take their routine's days
      return {
        ...data,
        habits: data.habits.map(h => {
          if (h.parent === op.name) return { ...h, days: op.days }
          if (h.name !== op.name) return h
          const { minutes: _m, start: _s, ...rest } = h
          return { ...rest, cue: op.cue, days: op.days, ...(op.start && { start: op.start }), ...(op.minutes && { minutes: op.minutes }) }
        }),
      }
    case 'editSub':
      return {
        ...data,
        habits: data.habits.map(h => {
          if (h.name !== op.name) return h
          const { steps: _s, ...rest } = h
          return { ...rest, cue: op.cue, ...(op.steps.length && { steps: op.steps }) }
        }),
      }
    case 'orderSubs': {
      const mine = data.habits.filter(h => h.parent === op.routine)
      mine.sort((a, b) => op.names.indexOf(a.name) - op.names.indexOf(b.name))
      return { ...data, habits: data.habits.map(h => (h.parent === op.routine ? mine.shift()! : h)) }
    }
    case 'addHabit': {
      if (data.habits.some(h => h.name === op.habit.name)) return data
      const habits = [...data.habits]
      habits.splice(op.at ?? habits.length, 0, op.habit)
      return { ...data, habits }
    }
    case 'removeHabit': // a routine goes with its sub habits
      return { ...data, habits: data.habits.filter(h => h.name !== op.name && h.parent !== op.name) }
    case 'setHabits':
      return { ...data, habits: op.habits }
    case 'count':
      return { ...data, stats: count(data.stats ?? {}, op.day, op.numbers, today(), op.keep) }
    case 'sources':
      return { ...data, sources: op.sources }
    case 'notes':
      return { ...data, notes: op.text }
    case 'review':
      return data.reviews.includes(op.day) ? data : { ...data, reviews: [...data.reviews, op.day].sort() }
  }
}
