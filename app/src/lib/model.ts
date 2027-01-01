// The data and its Markdown files. One file per GTD list, plus projects, habits,
// the habit log, the review dates and the notes. Everything lives in the repo's data/ folder.

import { DAY_NAMES, EVERY_DAY } from './dates.ts'
import { type Sources, parseSources, serializeSources } from './sources.ts'
import { type Stats, parseStats, serializeStats } from './stats.ts'

export type List = 'inbox' | 'next' | 'waiting' | 'someday'
export const LISTS: List[] = ['inbox', 'next', 'waiting', 'someday']

export interface Task {
  id: string
  text: string
  list: List
  project: string | null
  today: boolean
  added: string
  moved: string
  touched: string
}

// A habit with sub habits is a routine: it's done on a day when all of them
// are. A sub habit's name is "routine / sub", and it takes the routine's days.
export interface Habit {
  name: string
  cue: string | null
  days: number // bitmask, Mon = 1 … Sun = 64
  parent?: string
  start?: string // "05:30"
  minutes?: number
  since?: string // a sub habit added to a running routine; earlier days don't ask for it
  steps?: Step[] // what a sub habit is made of, each on its own days; shown, not ticked
}

// A step: "    - water plants · 5m · mon thu", indented under its sub habit.
export interface Step {
  name: string
  cue: string | null
  days: number
  minutes?: number
}

// How a skipped habit stands in the log.
export const skipOf = (name: string) => `${name} (skipped)`

export function label(h: Habit): string {
  return h.parent ? h.name.slice(h.parent.length + 3) : h.name
}

export interface Data {
  tasks: Task[]
  projects: string[]
  habits: Habit[]
  ticks: Record<string, string[]> // day -> habit names; a skipped one is "name (skipped)"
  reviews: string[]
  stats?: Stats // daily numbers; missing until something is counted
  sources?: Sources // where they come from; missing until stats are turned on
  notes?: string // missing in a copy saved before notes existed: not checked out yet, not empty
}

export const FILES = [
  'inbox.md',
  'next.md',
  'waiting.md',
  'someday.md',
  'projects.md',
  'habits.md',
  'habit-log.md',
  'reviews.md',
  'notes.md',
  'stats.md',
  'sources.json',
] as const
export type FileName = (typeof FILES)[number]
export type Files = Partial<Record<FileName, string>>

export function emptyData(): Data {
  return { tasks: [], projects: [], habits: [], ticks: {}, reviews: [], notes: '' }
}

export function taskId(added: string, text: string): string {
  return `${added}|${text}`
}

const DATE = /^\d{4}-\d{2}-\d{2}$/
const META = /\s*<!--\s*([^>]*?)\s*-->\s*$/

function items(md: string): { line: string; section: string | null }[] {
  const out: { line: string; section: string | null }[] = []
  let section: string | null = null
  for (const raw of md.split('\n')) {
    const line = raw.trimEnd()
    if (line.startsWith('## ')) section = line.slice(3).trim()
    else if (/^[-*] /.test(line)) out.push({ line: line.slice(2).trim(), section })
  }
  return out
}

// "- Call two roofers <!-- 2026-12-20 2026-12-21 2026-12-21 -->" under "## house".
// The comment holds an optional "today", then added, moved and touched dates.
// One date stands for all three; two give added, then moved and touched.
export function parseTasks(md: string, list: List, fallback: string): Task[] {
  const seen = new Set<string>()
  return items(md).flatMap(({ line, section }) => {
    let text = line.replace(/^\[[ xX]\]\s+/, '')
    let today = false
    let dates: string[] = []
    const m = text.match(META)
    if (m) {
      text = text.slice(0, m.index).trim()
      for (const word of m[1].split(/\s+/)) {
        if (word === 'today') today = true
        else if (DATE.test(word)) dates.push(word)
      }
    }
    if (!text) return []
    if (dates.length === 0) dates = [fallback]
    const added = dates[0]
    const moved = dates[1] ?? added
    const touched = dates[2] ?? moved
    let id = taskId(added, text)
    for (let n = 2; seen.has(id); n++) id = taskId(added, `${text} (${n})`)
    seen.add(id)
    return [{ id, text, list, project: section, today: today && list === 'next', added, moved, touched }]
  })
}

function taskLine(t: Task): string {
  const dates =
    t.added === t.moved && t.moved === t.touched
      ? [t.added]
      : t.moved === t.touched
        ? [t.added, t.moved]
        : [t.added, t.moved, t.touched]
  const meta = (t.today ? ['today', ...dates] : dates).join(' ')
  return `- ${t.text.replace(/\s*\n\s*/g, ' ')} <!-- ${meta} -->`
}

export function serializeTasks(tasks: Task[], list: List, projects: string[]): string {
  const mine = tasks.filter(t => t.list === list)
  const loose = mine.filter(t => !t.project)
  const names = [...new Set(mine.flatMap(t => (t.project ? [t.project] : [])))]
  names.sort((a, b) => order(projects, a) - order(projects, b))
  let out = `# ${list}\n`
  if (loose.length) out += '\n' + loose.map(taskLine).join('\n') + '\n'
  for (const name of names) {
    out += `\n## ${name}\n\n` + mine.filter(t => t.project === name).map(taskLine).join('\n') + '\n'
  }
  return out
}

// "# title", a blank line, then one "- " line each. Nothing under an empty title.
function block(title: string, lines: string[]): string {
  return lines.length ? `# ${title}\n\n${lines.map(l => `- ${l}`).join('\n')}\n` : `# ${title}\n`
}

function order(projects: string[], name: string): number {
  const i = projects.indexOf(name)
  return i === -1 ? projects.length : i
}

export function parseProjects(md: string): string[] {
  return [...new Set(items(md).map(i => i.line).filter(Boolean))]
}

export function serializeProjects(projects: string[]): string {
  return block('projects', projects)
}

// "- Morning prayer · before coffee · 05:30 · 20m · daily", or "· mon wed fri"
// for some days. The cue, the start and the minutes are optional.
export function parseDays(s: string): number | null {
  const words = s.toLowerCase().split(/[\s,]+/).filter(Boolean)
  if (words.length === 1 && (words[0] === 'daily' || words[0] === 'every')) return EVERY_DAY
  if (words.length === 0) return null
  let mask = 0
  for (const w of words) {
    const i = DAY_NAMES.indexOf(w.slice(0, 3))
    if (i === -1) return null
    mask |= 1 << i
  }
  return mask
}

export function formatDays(mask: number): string {
  if (mask === EVERY_DAY) return 'daily'
  return DAY_NAMES.filter((_, i) => mask & (1 << i)).join(' ')
}

function habitLine(line: string): Habit | null {
  const [name, ...rest] = line.split(' · ').map(p => p.trim())
  if (!name) return null
  const extra: { start?: string; minutes?: number; since?: string } = {}
  const parts = [name]
  for (const p of rest) {
    const min = /^(\d+) ?m(?:in)?$/.exec(p)
    const at = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(p)
    if (at) extra.start = `${at[1].padStart(2, '0')}:${at[2]}`
    else if (min) {
      if (Number(min[1])) extra.minutes = Number(min[1])
    } else if (p.startsWith('since ') && DATE.test(p.slice(6))) extra.since = p.slice(6)
    else parts.push(p)
  }
  let days = EVERY_DAY
  let cue: string | null = null
  if (parts.length > 1) {
    const last = parseDays(parts[parts.length - 1])
    if (last !== null) {
      days = last
      cue = parts.slice(1, -1).join(' · ') || null
    } else {
      cue = parts.slice(1).join(' · ')
    }
  }
  return { name, cue, days, ...extra }
}

// Sub habits are indented under their routine:
// - morning routine · on waking · daily
//   - prayer · 20m
export function parseHabits(md: string): Habit[] {
  const out: Habit[] = []
  let routine: Habit | null = null
  for (const raw of md.split('\n')) {
    const m = /^(\s*)[-*] (.*)$/.exec(raw.trimEnd())
    if (!m) continue
    const h = habitLine(m[2])
    if (!h) continue
    const last = out[out.length - 1]
    if (m[1].length >= 4 && routine && last?.parent === routine.name) {
      const { name, days, minutes } = h
      const cue = [h.cue, h.start].filter(Boolean).join(' · ') || null // a time in a step is only a note
      last.steps = [...(last.steps ?? []), { name, cue, days, ...(minutes && { minutes }) }]
    } else if (m[1].length > 0 && routine) {
      const name = `${routine.name} / ${h.name}`
      if (!out.some(x => x.name === name)) out.push({ ...h, name, days: routine.days, parent: routine.name })
    } else if (!out.some(x => x.name === h.name)) {
      out.push(h)
      routine = h
    }
  }
  return out
}

export function serializeHabits(habits: Habit[]): string {
  const lines: string[] = []
  const min = (h: Habit) => (h.minutes ? `${h.minutes}m` : null)
  for (const h of habits.filter(h => !h.parent)) {
    lines.push([h.name, h.cue, h.start, min(h), formatDays(h.days)].filter(Boolean).join(' · '))
    for (const sub of habits.filter(s => s.parent === h.name)) {
      lines.push('  - ' + [label(sub), sub.cue, sub.start, min(sub), sub.since && `since ${sub.since}`].filter(Boolean).join(' · '))
      for (const st of sub.steps ?? [])
        lines.push('    - ' + [st.name, st.cue, st.minutes && `${st.minutes}m`, st.days !== EVERY_DAY && formatDays(st.days)].filter(Boolean).join(' · '))
    }
  }
  return lines.length
    ? `# habits\n\n${lines.map(l => (l.startsWith(' ') ? l : `- ${l}`)).join('\n')}\n`
    : '# habits\n'
}

// "- 2026-12-21 · Morning prayer · A poem", newest first.
export function parseLog(md: string): Record<string, string[]> {
  const ticks: Record<string, string[]> = {}
  for (const { line } of items(md)) {
    const [day, ...names] = line.split(' · ').map(p => p.trim())
    if (!DATE.test(day)) continue
    ticks[day] = [...new Set([...(ticks[day] ?? []), ...names.filter(Boolean)])]
  }
  return ticks
}

export function serializeLog(ticks: Record<string, string[]>): string {
  const days = Object.keys(ticks)
    .filter(d => ticks[d].length)
    .sort()
    .reverse()
  return block('habit log', days.map(d => [d, ...ticks[d]].join(' · ')))
}

export function parseReviews(md: string): string[] {
  return items(md)
    .map(i => i.line)
    .filter(l => DATE.test(l))
    .sort()
}

export function serializeReviews(reviews: string[]): string {
  return block('reviews', reviews)
}

// One note, free form: whatever follows the title, as written.
export function parseNotes(md: string): string {
  return md.replace(/^# notes[ \t]*(\r?\n|$)(\r?\n)?/, '').trimEnd()
}

export function serializeNotes(notes: string): string {
  const text = notes.trimEnd()
  return text ? `# notes\n\n${text}\n` : '# notes\n'
}

export function parseFiles(files: Files, fallback: string): Data {
  const tasks = LISTS.flatMap(l => parseTasks(files[`${l}.md`] ?? '', l, fallback))
  // At most one task is today's one thing.
  let seenToday = false
  for (const t of tasks) {
    if (t.today && seenToday) t.today = false
    if (t.today) seenToday = true
  }
  return {
    tasks,
    projects: parseProjects(files['projects.md'] ?? ''),
    habits: parseHabits(files['habits.md'] ?? ''),
    ticks: parseLog(files['habit-log.md'] ?? ''),
    reviews: parseReviews(files['reviews.md'] ?? ''),
    notes: parseNotes(files['notes.md'] ?? ''),
    ...(files['stats.md'] !== undefined && { stats: parseStats(files['stats.md']) }),
    ...(files['sources.json'] !== undefined && { sources: parseSources(files['sources.json']) }),
  }
}

export function serializeData(d: Data): Files {
  return {
    'inbox.md': serializeTasks(d.tasks, 'inbox', d.projects),
    'next.md': serializeTasks(d.tasks, 'next', d.projects),
    'waiting.md': serializeTasks(d.tasks, 'waiting', d.projects),
    'someday.md': serializeTasks(d.tasks, 'someday', d.projects),
    'projects.md': serializeProjects(d.projects),
    'habits.md': serializeHabits(d.habits),
    'habit-log.md': serializeLog(d.ticks),
    'reviews.md': serializeReviews(d.reviews),
    ...(d.notes !== undefined && { 'notes.md': serializeNotes(d.notes) }),
    ...(d.stats && { 'stats.md': serializeStats(d.stats) }),
    ...(d.sources && { 'sources.json': serializeSources(d.sources) }),
  }
}
