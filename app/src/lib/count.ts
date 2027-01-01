// Counting: the app itself asks each source once a day, when it is open. A device asks only the sources it holds the key to; the
// others get the numbers by sync.

import { useSyncExternalStore } from 'react'
import { addDays, today } from './dates.ts'
import { call } from './github.ts'
import { keyOf, lastOf, saveKey, saveLast } from './keys.ts'
import { type Ctx, KINDS, type Source, metricName } from './sources.ts'
import type { Reading } from './stats.ts'
import { current, dispatch, getState, sync } from './store.ts'

const WEEKS = 12 // how far back a new source is asked about, where its API can say
let running = false
let turn = 0
const listeners = new Set<() => void>()
const tell = () => {
  turn++
  listeners.forEach(l => l())
}
/** Draws again whenever a count begins, ends or fails. */
export const useCounting = () => {
  useSyncExternalStore(l => (listeners.add(l), () => listeners.delete(l)), () => turn)
  return running
}

/** Some need no key: an own call or an endpoint may be open to all, or to your GitHub sign-in. */
export const hasKey = (s: Source) => !!keyOf(s.id) || (s.kind === 'own' && !`${s.with?.curl}`.includes('{{key}}')) || (s.kind === 'endpoint' && !s.with?.locked)

export async function ask(s: Source, key: string, day = today(), past = false): Promise<Reading> {
  const kind = KINDS[s.kind]
  if (!kind) throw new Error(`this version doesn't know ${s.kind}`)
  const ctx: Ctx = { key, day, past, get: call, with: { ...s.with, ...(s.place && { place: s.place }) } }
  const r = await kind.read(ctx)
  if (!Object.values(r).some(m => Object.keys(m).length)) throw new Error('it answered, but with no numbers')
  return r
}

/** The same, by day: an endpoint may bring several. */
export async function askDays(s: Source, key: string, day = today()): Promise<Record<string, Reading>> {
  const days = KINDS[s.kind]?.days
  return days ? days({ key, day, past: false, get: call, with: s.with ?? {} }) : { [day]: await ask(s, key, day) }
}
export const newest = (days: Record<string, Reading>) => Object.keys(days).sort().pop()!

/** Puts numbers in, by day. On days gone by, what is there stands; a day with nothing new is left alone. */
export function keep(byDay: Record<string, Record<string, number>>): boolean {
  let any = false
  for (const [day, numbers] of Object.entries(byDay)) {
    const there = current().stats?.[day] ?? {}
    const past = day < today()
    if (!Object.keys(numbers).some(k => (past ? there[k] === undefined : there[k] !== numbers[k]))) continue
    dispatch({ type: 'count', day, numbers, keep: past })
    any = true
  }
  return any
}

export const flat = (account: string, r: Reading): Record<string, number> =>
  Object.fromEntries(Object.entries(r).flatMap(([place, ms]) => Object.entries(ms).map(([m, n]) => [`${metricName(account)} / ${metricName(place)} / ${metricName(m)}`, n])))

const plain = (e: unknown) => (e instanceof Error ? e.message : String(e)).slice(0, 160)

/** Ask every source that hasn't been counted today. `again`: also the ones that failed, and the ones already counted. */
export async function countToday(again = false): Promise<void> {
  const { sources } = current()
  if (!sources?.on || running || navigator.onLine === false) return
  const day = today()
  const due = sources.list.filter(s => hasKey(s) && (again || lastOf(s.id)?.day !== day))
  if (!due.length) return
  running = true
  tell()
  const waiting = getState().changes
  const byDay: Record<string, Record<string, number>> = {}
  for (const s of due) {
    try {
      let k = keyOf(s.id) ?? { key: '', since: Date.now() }
      const renew = KINDS[s.kind]?.renew
      if (renew && Date.now() - k.since > 7 * 86400000) {
        // kept as it was if this fails: a token lasts 60 days
        const fresh = await renew(k.key, call).catch(() => '')
        if (fresh) saveKey(s.id, (k = { key: fresh, since: Date.now() }).key)
      }
      // a source higher in the list has the first word on a number two of them know
      const days = await askDays(s, k.key, day)
      for (const [d, r] of Object.entries(days)) for (const [key, n] of Object.entries(flat(s.account, r))) (byDay[d] ??= {})[key] ??= n
      saveLast(s.id, { day: newest(days) })
    } catch (e) {
      saveLast(s.id, { day, failed: plain(e) })
    }
    tell()
  }
  running = false
  if (keep(byDay)) {
    // nothing else waits here, so it goes out by itself and leaves no count on the sync button
    if (waiting === 0 && getState().changes === 1) sync()
  }
  tell()
}

/** A new source is asked about the weeks gone by, one day a week, where its API can say. Numbers already there stand. */
export async function lookBack(s: Source): Promise<void> {
  if (!KINDS[s.kind]?.past) return
  const key = keyOf(s.id)?.key ?? ''
  for (let w = 1; w <= WEEKS; w++) {
    const day = addDays(today(), -7 * w)
    try {
      dispatch({ type: 'count', day, numbers: flat(s.account, await ask(s, key, day, true)), keep: true })
      tell()
    } catch {
      return // as far back as it goes
    }
  }
}

/** On opening, on coming back to the app, and so on a new day. */
export function countWhenOpen() {
  countToday()
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') countToday()
  })
}
