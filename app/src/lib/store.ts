// The app's state. Check out, change, check in: the data is a copy of the repo's
// data/ files, kept in IndexedDB. Changes stay on this device until sync pushes
// them; sync with nothing to push pulls the latest. If main changed meanwhile in
// other files, the two are merged. If the same file changed on both sides, this
// device's changes go to a new conflict/ branch instead and main is pulled:
// merging those is left for later.

import { get, set } from 'idb-keyval'
import { useSyncExternalStore } from 'react'
import { today } from './dates.ts'
import { AuthError, ConflictError, commit, head, incoming, readFiles, signedIn } from './github.ts'
import { merge } from './merge.ts'
import {
  type Data,
  FILES,
  type FileName,
  type Files,
  emptyData,
  parseFiles,
  parseNotes,
  serializeData,
} from './model.ts'
import { type Op, apply } from './ops.ts'
import { joinStats, parseStats, serializeStats } from './stats.ts'

export type Status = 'idle' | 'syncing' | 'offline' | 'signedout' | 'error' | 'parked'

interface Saved {
  view: Data
  head: string | null
  changes: number // since the last sync
  noted: boolean // the notes are already in that count: writing is one change, not one a letter
  cache: Record<string, string>
  knows?: number // how many of FILES it has read: fewer in a copy an older version checked out
}

interface State extends Saved {
  status: Status
  incoming: number // commits on GitHub this copy hasn't pulled
  parked: string | null // the conflict branch the last sync made
}

const IDB_KEY = 'mcos.copy'

let state: State = { view: emptyData(), head: null, changes: 0, noted: false, cache: {}, status: 'idle', incoming: 0, parked: null }
const listeners = new Set<() => void>()
let local = false // development: ?local shows ../data and never syncs

function setState(patch: Partial<State>) {
  state = { ...state, ...patch }
  listeners.forEach(l => l())
}

function persist() {
  const { view, head, changes, noted, cache, knows } = state
  return set(IDB_KEY, { view, head, changes, noted, cache, knows } satisfies Saved)
}

export async function load() {
  const saved = (await get(IDB_KEY)) as Saved | undefined
  // A copy saved before notes existed: forget its place, so sync checks everything out again.
  if (saved && saved.view.notes === undefined && !saved.changes) saved.head = null
  setState({ knows: undefined, ...(saved ?? {}), status: signedIn() ? 'idle' : 'signedout' })
}

export function showLocal(view: Data) {
  local = true
  setState({ view, head: 'local', changes: 0, status: 'idle' })
}

export function useStore<T>(pick: (s: State) => T): T {
  return useSyncExternalStore(
    l => (listeners.add(l), () => listeners.delete(l)),
    () => pick(state),
  )
}

export const getState = () => state

export function current(): Data {
  return state.view
}

export function dispatch(...ops: Op[]) {
  let { changes, noted } = state
  for (const op of ops) {
    // The day's numbers only see to it that there is something to send.
    if (op.type === 'count') changes = state.status === 'syncing' ? changes + 1 : Math.max(changes, 1)
    else if (op.type !== 'notes') changes++
    else if (!noted) {
      changes++
      noted = true
    }
  }
  setState({ view: ops.reduce(apply, state.view), changes, noted })
  persist()
}

function differing(mine: Files, theirs: Files): Files {
  const changed: Files = {}
  for (const name of Object.keys(mine) as FileName[])
    if (mine[name] !== theirs[name]) changed[name] = mine[name]
  return changed
}

export function dismissParked() {
  setState({ status: 'idle', parked: null })
}

export async function sync(retried = false): Promise<void> {
  if (local || state.status === 'syncing') return
  if (!signedIn()) return setState({ status: 'signedout' })
  if (navigator.onLine === false) return setState({ status: 'offline' })
  setState({ status: 'syncing' })
  try {
    if (state.changes > 0) {
      // Check in. If main moved since the last pull, merge file by file; a file
      // changed on both sides sends this device's changes to a new branch.
      const remote = await head()
      if (state.knows !== FILES.length) {
        // An older version checked this copy out without the stats: read them now, or a count here would replace them.
        const { files } = await readFiles(remote, state.cache)
        const { stats, sources } = parseFiles(files, today())
        const view = { ...state.view }
        if (stats) view.stats = parseStats(joinStats(serializeStats(view.stats ?? {}), serializeStats(stats)))
        if (sources) view.sources ??= sources
        setState({ view, knows: FILES.length })
      }
      if (state.head && remote !== state.head) {
        const base = await readFiles(state.head, state.cache)
        const theirs = await readFiles(remote, { ...state.cache, ...base.shas })
        const { mine, merged, conflicts } = merge(base.files, serializeData(state.view), theirs.files, today())
        if (conflicts.length) {
          const branch = `conflict/${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}`
          const parking = state.view
          await commit(state.head, mine, `sync: ${state.changes} ${state.changes === 1 ? 'change' : 'changes'} in conflict with main`, branch)
          if (state.view !== parking) {
            // Something was written meanwhile: park again, with it included.
            setState({ status: 'idle' })
            return sync(retried)
          }
          setState({
            view: parseFiles(theirs.files, today()),
            head: remote,
            cache: theirs.shas,
            changes: 0,
            noted: false,
          })
          await persist()
          setState({ status: 'parked', parked: branch, incoming: 0 })
          return
        }
        // Different files: take main's, keep this device's changes on top, and push them below.
        setState({ view: parseFiles(merged, today()), head: remote, cache: theirs.shas })
        await persist()
      }
      const { files, shas } = await readFiles(remote, state.cache)
      if (state.view.notes === undefined)
        setState({ view: { ...state.view, notes: parseNotes(files['notes.md'] ?? '') } })
      const changed = differing(serializeData(state.view), files)
      const sent = state.changes
      setState({ noted: false }) // writing from here on waits for the next sync
      try {
        const sha = Object.keys(changed).length
          ? await commit(remote, changed, `sync: ${sent} ${sent === 1 ? 'change' : 'changes'}`)
          : remote
        setState({ head: sha, cache: shas, changes: state.changes - sent })
      } catch (e) {
        if (!(e instanceof ConflictError) || retried) throw e
        // main moved while pushing: start over, conflict check included.
        setState({ status: 'idle' })
        return sync(true)
      }
    } else {
      // Check out: take the latest.
      const remote = await head()
      if (remote !== state.head || state.knows !== FILES.length) {
        const { files, shas } = await readFiles(remote, state.cache)
        if (state.changes === 0) setState({ view: parseFiles(files, today()), head: remote, cache: shas, knows: FILES.length })
      }
    }
    await persist()
    setState({ status: 'idle', incoming: 0, parked: null })
  } catch (e) {
    console.error(e)
    setState({ status: e instanceof AuthError ? 'signedout' : e instanceof TypeError ? 'offline' : 'error' })
  }
}

// Count what waits on GitHub. Quiet on failure: the button just shows no count.
async function check() {
  if (local || !state.head || state.status === 'syncing' || !signedIn()) return
  if (navigator.onLine === false) return
  try {
    const n = await incoming(state.head)
    if ((state.status as Status) !== 'syncing') setState({ incoming: n })
  } catch (e) {
    console.error(e)
  }
}

// Opening the app checks out the latest, unless this device has changes to push.
// After that it looks for incoming commits when it comes back into view and
// every five minutes while it's open.
export function pullOnOpen(): Promise<void> {
  const first = state.changes === 0 ? sync() : check()
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') check()
  })
  setInterval(() => {
    if (document.visibilityState === 'visible') check()
  }, 5 * 60_000)
  return first
}
