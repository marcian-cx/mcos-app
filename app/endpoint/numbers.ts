// Makes an endpoint: asks each service you have a key for, and writes the answers to a file MCOS can read. It runs wherever the keys
// already are, such as a GitHub workflow (numbers.yml beside this). Usage: node numbers.ts numbers.json

import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { type Call, KINDS, daysOf } from '../src/lib/sources.ts'

const DAY = 86400000
const WEEKS = 12
const env = process.env
const out = process.argv[2] ?? 'numbers.json'
const today = new Date().toISOString().slice(0, 10)
const before = (n: number) => new Date(Date.parse(today) - n * DAY).toISOString().slice(0, 10)
/* eslint-disable-next-line @typescript-eslint/no-explicit-any */
type Any = any

async function get(c: Call): Promise<Any> {
  const res = await fetch(c.url, { method: c.method ?? 'GET', headers: c.headers, body: c.body, signal: AbortSignal.timeout(30_000) })
  const j = (await res.json().catch(() => null)) as Any
  if (!res.ok || !j) throw new Error(`${res.status} ${[j?.error?.message, j?.errors?.[0]?.message, j?.errors?.[0], j?.detail, j?.message, j?.error_description].find(m => typeof m === 'string') ?? ''}`.trim())
  return j
}

// YouTube also takes a login instead of a key: the workflows that post videos have one.
let login = ''
async function youtube(c: Call) {
  if (!login) {
    const body = new URLSearchParams({ client_id: env.YT_CLIENT_ID!, client_secret: env.YT_CLIENT_SECRET!, refresh_token: env.YT_REFRESH_TOKEN!, grant_type: 'refresh_token' })
    login = (await get({ url: 'https://oauth2.googleapis.com/token', method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: `${body}` })).access_token
    if (env.GITHUB_ACTIONS) console.log(`::add-mask::${login}`)
  }
  const url = new URL(c.url)
  url.searchParams.delete('key')
  return get({ ...c, url: `${url}`, headers: { ...c.headers, Authorization: `Bearer ${login}` } })
}

// The first to know a number has the word on it, so each service's own API stands before Buffer.
const sources: { kind: string; key?: string; with?: Record<string, string>; get?: typeof get }[] = [
  { kind: 'instagram', key: env.IG_TOKEN },
  { kind: 'threads', key: env.THREADS_TOKEN },
  { kind: 'youtube', key: env.YT_KEY || env.YT_REFRESH_TOKEN, with: { channel: env.YT_CHANNEL ?? '' }, get: env.YT_KEY ? get : youtube },
  { kind: 'buffer', key: env.BUFFER_TOKEN },
  { kind: 'kit', key: env.KIT_API_KEY },
  { kind: 'posthog', key: env.POSTHOG_KEY, with: { project: env.POSTHOG_PROJECT ?? '', host: env.POSTHOG_HOST ?? '', events: env.POSTHOG_EVENTS ?? '' } },
]

const days = existsSync(out) ? daysOf(JSON.parse(readFileSync(out, 'utf8')), today) : {}
const earlier = new Set(Object.entries(days).flatMap(([d, r]) => (d < today ? Object.keys(r) : [])))
const fresh: typeof days = {}
for (const s of sources.filter(s => s.key)) {
  const read = async (day: string, past: boolean) => {
    const r = await KINDS[s.kind].read({ key: s.key!, day, past, get: s.get ?? get, with: s.with ?? {} })
    for (const [place, ms] of Object.entries(r)) (fresh[day] ??= {})[place] = { ...ms, ...fresh[day][place] }
    return Object.keys(r)
  }
  try {
    const places = await read(today, false)
    console.log(`${s.kind}: ${places.join(', ') || 'no numbers'}`)
    // new here: its weeks gone by too, as far back as its API can say
    if (KINDS[s.kind].past && !places.some(p => earlier.has(p)))
      for (let w = 1; w <= WEEKS; w++)
        try {
          await read(before(7 * w), true)
        } catch {
          break
        }
  } catch (e) {
    console.error(`${s.kind}: ${e instanceof Error ? e.message : e}`)
    process.exitCode = 1 // the others are still written
  }
}
for (const [day, r] of Object.entries(fresh)) for (const [place, ms] of Object.entries(r)) (days[day] ??= {})[place] = { ...days[day][place], ...ms }
writeFileSync(out, `${JSON.stringify(Object.fromEntries(Object.entries(days).filter(([d]) => d > before(90)).sort()), null, 1)}\n`)
