// The whole sync against a GitHub held in memory.

import { OWNER, REPO } from '../config.ts'
import { beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import type { Data, Files } from './model.ts'

const kept = new Map<string, unknown>()
const later = (r: any) => (queueMicrotask(() => (r.onsuccess ?? r.oncomplete)?.()), r)
const objectStore = () => ({
  transaction: later({}),
  put: (v: unknown, k: string) => kept.set(k, structuredClone(v)),
  get: (k: string) => later({ result: kept.get(k) }),
})
const db = { transaction: () => ({ objectStore }), createObjectStore() {} }
const signedIn = new Map([['mcos.auth', JSON.stringify({ token: 't' })]])
Object.assign(globalThis, {
  indexedDB: { open: () => later({ result: db }) },
  localStorage: { getItem: (k: string) => signedIn.get(k) ?? null, setItem() {}, removeItem() {} },
})

let commits: Record<string, { files: Record<string, string>; message: string }>
let refs: Record<string, string>
let blobs: Record<string, string>
let trees: Record<string, Record<string, string>>
let beforePush: (() => void) | null
let n = 0

function onMain(patch: Files) {
  const sha = `c${++n}`
  commits[sha] = { files: { ...commits[refs.main]?.files, ...(patch as Record<string, string>) }, message: 'other' }
  refs.main = sha
}

globalThis.fetch = (async (url: string, init: RequestInit = {}) => {
  const path = String(url).split(`/repos/${OWNER}/${REPO}`)[1]
  const body = init.body ? JSON.parse(init.body as string) : null
  const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status })
  let m: RegExpExecArray | null
  if (path === '/git/ref/heads/main') return json({ object: { sha: refs.main } })
  if ((m = /^\/git\/commits\/(\w+)$/.exec(path))) return json({ tree: { sha: `t-${m[1]}` } })
  if ((m = /^\/git\/trees\/t-(\w+)\?/.exec(path)))
    return json({
      tree: Object.entries(commits[m[1]].files).map(([name, text]) => {
        const sha = Buffer.from(name + text).toString('hex')
        blobs[sha] = text
        return { path: `data/${name}`, sha, type: 'blob' }
      }),
    })
  if ((m = /^\/git\/blobs\/(\w+)$/.exec(path))) return json({ content: Buffer.from(blobs[m[1]]).toString('base64') })
  if (path === '/git/trees') {
    const files = { ...commits[body.base_tree.slice(2)].files }
    for (const e of body.tree) files[e.path.slice(5)] = e.content
    trees[`new${++n}`] = files
    return json({ sha: `new${n}` })
  }
  if (path === '/git/commits') {
    const sha = `c${++n}`
    commits[sha] = { files: trees[body.tree], message: body.message }
    return json({ sha })
  }
  if (path === '/git/refs') return (refs[body.ref.slice(11)] = body.sha), json({})
  if (path === '/git/refs/heads/main') {
    const race = beforePush
    beforePush = null
    if (race) return race(), json({}, 422)
    return (refs.main = body.sha), json({})
  }
  throw new Error(`unexpected ${path}`)
}) as typeof fetch

const { current, dispatch, load, sync } = await import('./store.ts')
const { parseFiles, serializeData } = await import('./model.ts')

const LOG = '# habit log\n\n- 2026-12-22 · read\n'
const START: Files = {
  'inbox.md': '# inbox\n\n- one <!-- 2026-12-21 -->\n- two <!-- 2026-12-21 -->\n',
  'habits.md': '# habits\n\n- read · daily\n- walk · daily\n',
}
const ONE_LEFT = '# inbox\n\n- two <!-- 2026-12-21 -->\n'
const main = () => commits[refs.main].files
const branches = () => Object.keys(refs).filter(r => r !== 'main')
const file = (name: keyof Files, d: Data = current()) => serializeData(d)[name]
const tick = (habit: string) => dispatch({ type: 'tick', day: '2026-12-22', habit, on: true })

beforeEach(async () => {
  commits = {}
  refs = {}
  blobs = {}
  trees = {}
  beforePush = null
  onMain(START)
  kept.set('mcos.copy', { view: parseFiles({}, '2026-12-22'), head: null, changes: 0, noted: false, cache: {} })
  await load()
  await sync()
})

test('different files changed on each side: both land on main, no branch', async () => {
  tick('read')
  onMain({ 'inbox.md': ONE_LEFT })
  await sync()
  assert.deepEqual(branches(), [])
  assert.equal(main()['habit-log.md'], LOG)
  assert.equal(main()['inbox.md'], ONE_LEFT)
  assert.equal(file('inbox.md'), ONE_LEFT)
  assert.equal(file('habit-log.md'), LOG)
})

test('the same file changed on both sides: a branch, main untouched and pulled', async () => {
  tick('read')
  const theirs = '# habit log\n\n- 2026-12-22 · walk\n'
  onMain({ 'habit-log.md': theirs })
  await sync()
  assert.equal(branches().length, 1)
  assert.equal(commits[refs[branches()[0]]].files['habit-log.md'], LOG)
  assert.equal(main()['habit-log.md'], theirs)
  assert.equal(file('habit-log.md'), theirs)
})

test('the same change on both sides is no conflict', async () => {
  tick('read')
  onMain({ 'habit-log.md': LOG })
  await sync()
  assert.deepEqual(branches(), [])
  assert.equal(main()['habit-log.md'], LOG)
})

test('main moves in another file while pushing: merged on the second try', async () => {
  tick('read')
  beforePush = () => onMain({ 'inbox.md': ONE_LEFT })
  await sync()
  assert.deepEqual(branches(), [])
  assert.equal(main()['habit-log.md'], LOG)
  assert.equal(main()['inbox.md'], ONE_LEFT)
})

test('main moves in the same file while pushing: a branch', async () => {
  tick('read')
  const theirs = '# habit log\n\n- 2026-12-22 · walk\n'
  beforePush = () => onMain({ 'habit-log.md': theirs })
  await sync()
  assert.equal(branches().length, 1)
  assert.equal(main()['habit-log.md'], theirs)
})

test('a tick made while syncing is kept for the next sync', async () => {
  tick('read')
  onMain({ 'inbox.md': ONE_LEFT })
  const going = sync()
  tick('walk')
  await going
  await sync()
  assert.deepEqual(branches(), [])
  assert.equal(main()['habit-log.md'], '# habit log\n\n- 2026-12-22 · read · walk\n')
  assert.equal(main()['inbox.md'], ONE_LEFT)
})

test('hand spacing in a file is not a change made here', async () => {
  onMain({ 'inbox.md': '# inbox\n- one <!-- 2026-12-21 -->\n\n\n- two <!-- 2026-12-21 -->\n' })
  await sync()
  tick('read')
  onMain({ 'inbox.md': ONE_LEFT })
  await sync()
  assert.deepEqual(branches(), [])
  assert.equal(main()['inbox.md'], ONE_LEFT)
})

const write = (text: string) => dispatch({ type: 'notes', text })
const changes = async () => {
  await new Promise(r => setTimeout(r)) // saving takes a moment
  return (kept.get('mcos.copy') as { changes: number }).changes
}

test('notes: writing is one change and lands on main as written', async () => {
  for (const t of ['a', 'a\n', 'a\n- b', '## a\n- b\n\n  c']) write(t)
  assert.equal(await changes(), 1)
  tick('read')
  assert.equal(await changes(), 2)
  await sync()
  assert.equal(main()['notes.md'], '# notes\n\n## a\n- b\n\n  c\n')
  assert.equal(await changes(), 0)
})

test('notes written while syncing are kept for the next sync', async () => {
  write('one')
  const going = sync()
  await new Promise(r => setTimeout(r))
  write('one two')
  await going
  assert.equal(current().notes, 'one two')
  await sync()
  assert.equal(main()['notes.md'], '# notes\n\none two\n')
})

test('notes written at any moment of a sync are never lost', async () => {
  for (let turns = 0; turns < 60; turns++) {
    write(`start ${turns}`)
    const going = sync()
    for (let i = 0; i < turns; i++) await Promise.resolve()
    write(`end ${turns}`)
    await going
    await sync()
    assert.equal(main()['notes.md'], `# notes\n\nend ${turns}\n`)
  }
})

test('a copy saved before notes existed never blanks the note on main', async () => {
  for (const changes of [0, 1]) {
    onMain({ 'notes.md': '# notes\n\nkeep me\n' })
    const { notes: _, ...old } = parseFiles(START, '2026-12-22')
    kept.set('mcos.copy', { view: old, head: refs.main, changes, cache: {} })
    await load()
    if (changes) tick('read')
    await sync()
    assert.equal(main()['notes.md'], '# notes\n\nkeep me\n')
    assert.equal(current().notes, 'keep me')
  }
})

test('notes written while a conflict is being parked reach a branch', async () => {
  onMain({ 'notes.md': '# notes\n' })
  await sync()
  for (let turns = 0; turns < 120; turns += 3) {
    write(`mine ${turns}`)
    onMain({ 'notes.md': `# notes\n\ntheirs ${turns}\n` })
    const going = sync()
    for (let i = 0; i < turns; i++) await Promise.resolve()
    write(`late ${turns}`)
    await going
    const text = `# notes\n\nlate ${turns}\n`
    const safe = () => file('notes.md') === text || branches().some(b => commits[refs[b]].files['notes.md'] === text)
    assert.ok(safe(), `lost after ${turns}`)
    await sync()
    assert.ok(safe() || main()['notes.md'] === text, `lost after ${turns}, then sync`)
  }
})

// A version from before stats existed pulls past data/stats.md without reading it, and its copy is then opened by this one.
const OLDER = '# stats\n\n- 2026-12-01 · shop / instagram: followers 10\n'
const beforeStats = async (changes: number) => {
  onMain({ 'stats.md': OLDER, 'sources.json': '{"on":true,"list":[]}\n' })
  await sync()
  await new Promise(r => setTimeout(r))
  const copy = structuredClone(kept.get('mcos.copy')) as { view: Data; changes: number; knows?: number }
  delete copy.view.stats
  delete copy.view.sources
  delete copy.knows
  kept.set('mcos.copy', { ...copy, changes })
  await load()
}
const counted = () => dispatch({ type: 'count', day: '2026-12-22', numbers: { 'shop / instagram / followers': 12 } })

test('a copy saved before stats existed gets them on opening, and a count keeps the history', async () => {
  await beforeStats(0)
  await sync()
  assert.equal(file('stats.md'), OLDER)
  assert.equal(current().sources?.on, true)
  counted()
  await sync()
  assert.match(main()['stats.md'], /2026-12-01.*followers 10\n.*2026-12-22.*followers 12/)
})

test('a copy saved before stats existed, with changes waiting, never drops the history on main', async () => {
  await beforeStats(1)
  tick('walk')
  counted()
  await sync()
  assert.match(main()['stats.md'], /2026-12-01.*followers 10\n.*2026-12-22.*followers 12/)
  assert.equal(current().sources?.on, true)
})
