import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  type Block,
  canEdit,
  duration,
  firstWeek,
  marks,
  minutes,
  minutesLeft,
  missedYesterday,
  run,
  runText,
  subsOn,
  timetable,
  weekKept,
  weekMark,
} from './derive.ts'
import { emptyData, parseFiles, serializeData, type Data, type Habit } from './model.ts'
import { apply } from './ops.ts'
import { addDays, parseTime, showTime, weekOf, weekSpan } from './dates.ts'

const TODAY = '2026-12-21' // a Monday
const daily: Habit = { name: 'Reading', cue: null, days: 127 }

function withTicks(habit: Habit, daysAgo: number[]): Data {
  const d = emptyData()
  d.habits = [habit]
  for (const n of daysAgo) {
    const day = addDays(TODAY, -n)
    d.ticks[day] = [...(d.ticks[day] ?? []), habit.name]
  }
  return d
}

test('a fresh habit has no run', () => {
  const d = withTicks(daily, [])
  assert.equal(run(d, daily, TODAY), 0)
  assert.equal(missedYesterday(d, daily, TODAY), false)
})

test('an unbroken run counts every due day, and today adds one', () => {
  assert.equal(run(withTicks(daily, [1, 2, 3]), daily, TODAY), 3)
  assert.equal(run(withTicks(daily, [0, 1, 2, 3]), daily, TODAY), 4)
})

test('one miss keeps the run but does not count', () => {
  // ticked 1, 2, missed 3, ticked 4, 5
  assert.equal(run(withTicks(daily, [1, 2, 4, 5]), daily, TODAY), 4)
  // missed yesterday only
  const d = withTicks(daily, [2, 3])
  assert.equal(run(d, daily, TODAY), 2)
  assert.equal(missedYesterday(d, daily, TODAY), true)
})

test('two misses in a row end the run', () => {
  assert.equal(run(withTicks(daily, [1, 4, 5, 6]), daily, TODAY), 1)
  assert.equal(run(withTicks(daily, [3, 4]), daily, TODAY), 0)
  assert.equal(run(withTicks(daily, [0, 3, 4]), daily, TODAY), 1)
})

test('days a habit is not due are skipped', () => {
  // Mon, Wed, Fri. Today is Mon 21; due days back: Fri 18, Wed 16, Mon 14, Fri 11.
  const mwf: Habit = { name: 'Run', cue: null, days: 1 | 4 | 16 }
  assert.equal(run(withTicks(mwf, [3, 5, 7, 10]), mwf, TODAY), 4)
  // Weekend gaps never count as misses.
  assert.equal(run(withTicks(mwf, [3, 5]), mwf, TODAY), 2)
  // Missed Fri and Wed: two due days in a row end it.
  assert.equal(run(withTicks(mwf, [7, 10]), mwf, TODAY), 0)
  // Sunday (yesterday) is not due, so nothing was missed yesterday.
  assert.equal(missedYesterday(withTicks(mwf, [10]), mwf, TODAY), false)
})

test('files round-trip', () => {
  const files = {
    'next.md':
      '# next\n\n- Write interview questions <!-- today 2026-12-20 2026-12-21 -->\n\n## house\n\n- Call two roofers <!-- 2026-11-01 2026-11-02 2026-11-03 -->\n',
    'inbox.md': '# inbox\n\n- Hand-typed line\n',
    'projects.md': '# projects\n\n- house\n',
    'habits.md': '# habits\n\n- Morning journal · before coffee · daily\n- Run · mon wed fri\n',
    'habit-log.md': '# habit log\n\n- 2026-12-21 · Morning journal · Run\n',
    'reviews.md': '# reviews\n\n- 2026-12-14\n',
  }
  const d = parseFiles(files, TODAY)
  assert.equal(d.tasks.length, 3)
  assert.equal(d.tasks.find(t => t.today)?.text, 'Write interview questions')
  assert.equal(d.tasks.find(t => t.list === 'inbox')?.added, TODAY)
  assert.deepEqual(d.habits[1], { name: 'Run', cue: null, days: 1 | 4 | 16 })
  const out = serializeData(d)
  assert.equal(out['next.md'], files['next.md'])
  assert.equal(out['habits.md'], files['habits.md'])
  assert.equal(out['habit-log.md'], files['habit-log.md'])
  assert.deepEqual(parseFiles(out, TODAY), d)
})

test('an edit keeps the task findable after a reload', () => {
  let d = parseFiles({ 'inbox.md': '- Old <!-- 2026-12-01 -->\n' }, TODAY)
  d = apply(d, { type: 'edit', id: d.tasks[0].id, text: 'New', day: TODAY })
  const reloaded = parseFiles(serializeData(d), TODAY)
  assert.equal(reloaded.tasks[0].id, d.tasks[0].id)
})

test('a routine round-trips and is done only when every sub habit is', () => {
  const md =
    '# habits\n\n- morning routine · on waking · daily\n  - stretch\n  - journal\n- evening routine · daily\n  - stretch\n- work block · mon tue wed thu fri\n'
  const d = parseFiles({ 'habits.md': md }, TODAY)
  assert.deepEqual(
    d.habits.map(h => h.name),
    ['morning routine', 'morning routine / stretch', 'morning routine / journal', 'evening routine', 'evening routine / stretch', 'work block'],
  )
  assert.equal(serializeData(d)['habits.md'], md)
  const routine = d.habits[0]
  const y = addDays(TODAY, -1)
  d.ticks[y] = ['morning routine / stretch', 'morning routine / journal']
  d.ticks[TODAY] = ['morning routine / stretch']
  assert.equal(run(d, routine, TODAY), 1.5)
  d.ticks[TODAY].push('morning routine / journal')
  assert.equal(run(d, routine, TODAY), 2)
  assert.equal(run(d, d.habits[4], TODAY), 0)
})

test('removing a routine removes its sub habits', () => {
  const d = parseFiles({ 'habits.md': '# habits\n\n- morning routine\n  - journal\n- run\n' }, TODAY)
  const after = apply(d, { type: 'removeHabit', name: 'morning routine' })
  assert.deepEqual(after.habits.map(h => h.name), ['run'])
})

const MORNING = '# habits\n\n- morning routine · on waking · daily\n  - stretch · 15m\n  - journal · before breakfast · 20m\n  - lights\n- work block · 90m · mon tue wed thu fri\n'
const names = (...subs: string[]) => subs.map(s => `morning routine / ${s}`)

test('durations round-trip, and a routine takes the sum', () => {
  const d = parseFiles({ 'habits.md': MORNING }, TODAY)
  assert.equal(serializeData(d)['habits.md'], MORNING)
  assert.equal(minutes(d, d.habits[0]), 35)
  assert.equal(minutes(d, d.habits[4]), 90)
  assert.equal(d.habits[0].cue, 'on waking')
  assert.equal('minutes' in d.habits[3], false)
  d.ticks[TODAY] = names('stretch')
  assert.equal(minutesLeft(d, d.habits[0], TODAY), 20)
  assert.equal(parseFiles({ 'habits.md': '- x · daily · 0m\n- y · 5 min\n' }, TODAY).habits[1].minutes, 5)
  assert.deepEqual([90, 120, 135].map(duration), ['90 min', '2 h', '2 h 15 min'])
})

test('a partial day is half done', () => {
  const d = parseFiles({ 'habits.md': MORNING }, TODAY)
  const all = names('stretch', 'journal', 'lights')
  d.ticks[addDays(TODAY, -3)] = all
  d.ticks[addDays(TODAY, -2)] = names('stretch')
  d.ticks[TODAY] = names('journal')
  assert.deepEqual(marks(d, d.habits[0], TODAY).slice(-5), ['off', 'kept', 'partial', 'missed', 'nowPartial'])
  // Today a half, yesterday a forgiven miss, then a half and a whole day.
  assert.equal(run(d, d.habits[0], TODAY), 2)
  assert.deepEqual([2.5, 0.5, 0, 3].map(runText), ['2½', '½', '0', '3'])
  assert.equal(missedYesterday(d, d.habits[0], addDays(TODAY, -1)), false)
})

test('a sub habit added later leaves the run alone', () => {
  const md = MORNING.replace('  - lights\n', `  - lights\n  - stretching · 5m · since ${TODAY}\n`)
  const d = parseFiles({ 'habits.md': md }, TODAY)
  assert.equal(serializeData(d)['habits.md'], md)
  const all = names('stretch', 'journal', 'lights')
  for (const n of [0, 1, 2]) d.ticks[addDays(TODAY, -n)] = all
  // Today lacks the new one, so today is a half; the days before are whole.
  assert.equal(run(d, d.habits[0], TODAY), 2.5)
  d.ticks[TODAY] = [...all, ...names('stretching')]
  assert.equal(run(d, d.habits[0], TODAY), 3)
})

test('a standalone habit made into a routine keeps its past', () => {
  const d = parseFiles({ 'habits.md': `- work\n  - plan · since ${TODAY}\n`, 'habit-log.md': '- 2026-12-20 · work\n' }, TODAY)
  assert.equal(run(d, d.habits[0], TODAY), 1)
})

test('a rename takes the log with it', () => {
  let d = parseFiles({ 'habits.md': MORNING }, TODAY)
  d.ticks[addDays(TODAY, -1)] = names('stretch', 'journal', 'lights')
  d = apply(d, { type: 'renameHabit', name: 'morning routine', to: 'dawn' })
  d = apply(d, { type: 'renameHabit', name: 'dawn / stretch', to: 'dawn / wash' })
  assert.deepEqual(d.ticks[addDays(TODAY, -1)], ['dawn / wash', 'dawn / journal', 'dawn / lights'])
  assert.equal(run(d, d.habits[0], TODAY), 1)
  assert.equal(apply(d, { type: 'renameHabit', name: 'dawn', to: 'work block' }), d)
})

test('editing and reordering touch only their own routine', () => {
  let d = parseFiles({ 'habits.md': MORNING }, TODAY)
  d = apply(d, { type: 'editHabit', name: 'morning routine', cue: null, days: 31 })
  d = apply(d, { type: 'orderSubs', routine: 'morning routine', names: names('lights', 'stretch', 'journal') })
  assert.equal(
    serializeData(d)['habits.md'],
    '# habits\n\n- morning routine · mon tue wed thu fri\n  - lights\n  - stretch · 15m\n  - journal · before breakfast · 20m\n- work block · 90m · mon tue wed thu fri\n',
  )
})

test('ticking a whole routine and undoing it brings back what was ticked', () => {
  const d = parseFiles({ 'habits.md': MORNING }, TODAY)
  d.ticks[TODAY] = names('stretch')
  const rest = names('journal', 'lights')
  const on = apply(d, { type: 'ticks', habits: rest, day: TODAY, on: true })
  assert.equal(minutesLeft(on, d.habits[0], TODAY), 0)
  assert.deepEqual(apply(on, { type: 'ticks', habits: rest, day: TODAY, on: false }).ticks, d.ticks)
})

test('steps under a sub habit round-trip with their days', () => {
  const md = '# habits\n\n- morning · daily\n  - stretch · legs · 15m\n    - open window\n    - water plants · kitchen · 5m · mon thu\n  - journal\n'
  const d = parseFiles({ 'habits.md': md }, TODAY)
  assert.equal(serializeData(d)['habits.md'], md)
  assert.deepEqual(d.habits[1].steps, [
    { name: 'open window', cue: null, days: 127 },
    { name: 'water plants', cue: 'kitchen', days: 1 | 8, minutes: 5 },
  ])
  assert.equal(d.habits[2].name, 'morning / journal')
})

test('start times round-trip and make a timetable', () => {
  const md = '# habits\n\n- work · 09:00 · 90m · daily\n- morning · on waking · 05:30 · daily\n  - journal · 20m\n  - training · 40m\n- calls · 10:00 · 15m · daily\n- read · daily\n'
  const d = parseFiles({ 'habits.md': md }, TODAY)
  assert.equal(serializeData(d)['habits.md'], md)
  const name = (b: Block): string => b.habit.name + (b.now ? '*' : '') + (b.over.length ? `(${b.over.map(name)})` : '')
  const at = (t: string) =>
    timetable(d, d.habits.filter(h => !h.parent), parseTime(t)).map(s =>
      s.kind === 'block' ? name(s) : s.kind === 'end' ? 'end' : `${s.kind} ${s.minutes}${s.now ? '*' : ''}`,
    )
  // calls falls within work, so it is over it
  assert.deepEqual(at('05:00'), ['gap 30*', 'morning', 'gap 150', 'work(calls)'])
  assert.deepEqual(at('06:29'), ['morning*', 'gap 150', 'work(calls)'])
  assert.deepEqual(at('08:50'), ['morning', 'gap 10*', 'work(calls)'])
  assert.deepEqual(at('10:05'), ['morning', 'gap 150', 'work(calls*)'])
  assert.deepEqual(at('10:20'), ['morning', 'gap 150', 'work*(calls)'])
  assert.deepEqual(at('10:30'), ['morning', 'gap 150', 'work(calls)', 'end'])
  assert.deepEqual(['00:05', '05:30', '12:00', '21:00'].map(t => showTime(parseTime(t))), ['12:05 am', '5:30 am', '12 pm', '9 pm'])
  const cleared = apply(d, { type: 'editHabit', name: 'work', cue: null, start: '', minutes: 90, days: 127 })
  assert.equal('start' in cleared.habits[0], false)
})

test('the note round-trips as written, title aside', () => {
  for (const text of ['', 'one line', '# my own title\n\n- a\n  - b', '\n  indented after a blank line', '# notes'])
    assert.equal(parseFiles({ 'notes.md': serializeData({ ...emptyData(), notes: text })['notes.md'] }, TODAY).notes, text)
  assert.equal(parseFiles({ 'notes.md': 'no title, typed by hand\n' }, TODAY).notes, 'no title, typed by hand')
})

test("a sub habit's note and steps are edited, and the file keeps them", () => {
  const md = '# habits\n\n- evening · daily\n  - stretch · 10m\n    - lay out clothes\n    - fill bottle · cold water · 5m · mon tue\n  - journal\n'
  let d = parseFiles({ 'habits.md': md }, TODAY)
  const steps = [{ name: 'fill bottle', cue: null, days: 127 }, { name: 'lay out clothes', cue: 'gently', days: 1, minutes: 2 }]
  d = apply(d, { type: 'editSub', name: 'evening / stretch', cue: 'before bed', steps })
  const out = '# habits\n\n- evening · daily\n  - stretch · before bed · 10m\n    - fill bottle\n    - lay out clothes · gently · 2m · mon\n  - journal\n'
  assert.equal(serializeData(d)['habits.md'], out)
  assert.equal(serializeData(parseFiles({ 'habits.md': out }, TODAY))['habits.md'], out)
  d = apply(d, { type: 'editSub', name: 'evening / stretch', cue: null, steps: [] })
  assert.equal(serializeData(d)['habits.md'], '# habits\n\n- evening · daily\n  - stretch · 10m\n  - journal\n')
})

test('a skipped day keeps the run and adds nothing', () => {
  const d = withTicks(daily, [1, 4, 5])
  for (const n of [0, 2, 3]) d.ticks[addDays(TODAY, -n)] = ['Reading (skipped)']
  assert.equal(run(d, daily, TODAY), 3)
  assert.equal(marks(d, daily, TODAY).slice(-6).join(' '), 'kept kept skip skip kept skip')
  // skipped yesterday is not missed yesterday
  const y = withTicks(daily, [2])
  y.ticks[addDays(TODAY, -1)] = ['Reading (skipped)']
  assert.equal(missedYesterday(y, daily, TODAY), false)
  // a skip doesn't pardon the misses around it
  const m = withTicks(daily, [4])
  m.ticks[addDays(TODAY, -2)] = ['Reading (skipped)']
  assert.equal(run(m, daily, TODAY), 0)
})

test('skips in a routine', () => {
  const start = parseFiles({ 'habits.md': '# habits\n\n- am · daily\n  - a · 5m\n  - b · 10m\n' }, TODAY)
  const [am, a, b] = start.habits
  const skip = (habit: string, on = true) => ({ type: 'skip', habit, day: TODAY, on }) as const
  const tick = (habit: string) => ({ type: 'tick', habit, day: TODAY, on: true }) as const
  const runs = (d: Data) => [am, a, b].map(h => run(d, h, TODAY))
  const one = apply(apply(start, skip(b.name)), tick(a.name))
  assert.deepEqual(runs(one), [1, 1, 0]) // the rest done: the routine's day counts
  assert.deepEqual(runs(apply(apply(start, tick(a.name)), skip('am'))), [0, 1, 0]) // skipped whole: it doesn't
  assert.equal(minutesLeft(apply(start, skip(b.name)), am, TODAY), 5)
  assert.equal(minutesLeft(apply(start, skip('am')), am, TODAY), 0)
  assert.equal(marks(apply(apply(start, skip(a.name)), skip(b.name)), am, TODAY)[20], 'skip')
  assert.deepEqual(apply(one, tick(b.name)).ticks[TODAY], [a.name, b.name]) // a tick replaces the skip
  assert.deepEqual(apply(apply(start, tick(a.name)), skip(a.name)).ticks[TODAY], ['am / a (skipped)'])
  const named = apply(one, { type: 'renameHabit', name: 'am', to: 'morning' })
  assert.deepEqual(named.ticks[TODAY], ['morning / b (skipped)', 'morning / a'])
  assert.deepEqual(parseFiles(serializeData(named), TODAY).ticks, named.ticks)
})

test('a week runs monday to sunday, across months and years', () => {
  const week = ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03']
  for (const day of week) assert.deepEqual(weekOf(day), week)
  assert.equal(weekSpan(week), '28 dec to 3 jan')
  assert.equal(weekSpan(weekOf(TODAY)), '21 to 27 dec')
})

test('the marks of a week, and which days can be changed', () => {
  // Wednesday; not due on Sundays. First ticked on Tuesday of the week before.
  const now = '2026-12-23'
  const habit: Habit = { ...daily, days: 63 }
  const d = emptyData()
  d.habits = [habit]
  d.ticks = { '2026-12-15': ['Reading'], '2026-12-16': ['Reading (skipped)'], '2026-12-21': ['Reading'] }
  const at = (day: string) => weekOf(day).map(x => weekMark(d, habit, x, now)).join(' ')
  assert.equal(at('2026-12-15'), 'off done skip missed missed missed off')
  assert.equal(at(now), 'done missed open ahead ahead ahead off')
  assert.deepEqual(weekOf(now).map(x => canEdit(habit, x, now)), [true, true, true, false, false, false, false])
  assert.equal(canEdit(habit, '2026-12-14', now), true) // before the first tick: it can still be filled in
  assert.equal(canEdit(habit, '2026-12-20', now), false) // a Sunday
  assert.equal(firstWeek(d, now), '2026-12-14')
  assert.equal(firstWeek(emptyData(), now), '2026-12-21')
})

test("a week's count leaves out skips and the days before a habit began", () => {
  const now = '2026-12-27' // Sunday
  const d = parseFiles({ 'habits.md': '# habits\n\n- walk · daily\n- am · daily\n  - a\n  - b\n' }, now)
  d.ticks = {
    '2026-12-21': ['walk'],
    '2026-12-22': ['walk (skipped)'],
    '2026-12-25': ['am / a'], // am begins on Friday, half done
    '2026-12-26': ['am / a', 'am / b'],
  }
  // walk: 1 of 6, one day skipped. am: 1 and a half of 3.
  assert.deepEqual(weekKept(d, weekOf(now), now), { kept: 2.5, asked: 9 })
  assert.deepEqual(weekKept(d, weekOf('2026-12-14'), now), { kept: 0, asked: 0 })
})

test('a past day is judged by the sub habits the routine had then', () => {
  const md = '# habits\n\n- study · daily\n  - book\n  - sing · since 2026-12-23\n'
  const d = parseFiles({ 'habits.md': md }, '2026-12-24')
  const [study] = d.habits
  d.ticks = { '2026-12-22': ['study / book'], '2026-12-23': ['study / book'] }
  assert.deepEqual(subsOn(d, study, '2026-12-22').map(h => h.name), ['study / book'])
  assert.equal(weekMark(d, study, '2026-12-22', '2026-12-24'), 'done')
  assert.equal(weekMark(d, study, '2026-12-23', '2026-12-24'), 'part')
  assert.equal(canEdit(d.habits[2], '2026-12-22', '2026-12-24'), false)
})

test('habits over another: two within it, and one that outlasts it', () => {
  const md = '# habits\n\n- work · 09:00 · 300m · daily\n- lunch · 12:30 · 30m · daily\n- walk · 13:30 · 60m · daily\n- call · 14:10 · 10m · daily\n- admin · 15:00 · 30m · daily\n'
  const d = parseFiles({ 'habits.md': md }, TODAY)
  const slots = timetable(d, d.habits, parseTime('12:40'))
  assert.deepEqual(slots.map(s => s.kind), ['block', 'gap', 'block'])
  const [work, gap] = slots
  assert.ok(work.kind === 'block' && gap.kind === 'gap')
  assert.deepEqual(work.over.map(b => b.habit.name), ['lunch', 'walk', 'call'])
  assert.deepEqual([work.now, work.over[0].now], [false, true]) // at lunch, not at work
  assert.equal(gap.minutes, 30) // free from the end of the walk, not of work
})
