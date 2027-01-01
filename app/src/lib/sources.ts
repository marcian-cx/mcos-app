// Where the daily numbers come from. A source is one account somewhere, read through its API. The ready-made kinds know their own
// calls; `own` is any call at all, pasted as curl; `endpoint` is an address that answers with numbers already in our shape. What a source is lives in data/sources.json and syncs. Its key never does: it
// stays on the device it was typed into (keys.ts).

import type { Reading } from './stats.ts'

export interface Source {
  id: string
  kind: string
  account: string // whose numbers these are: the heading they stand under
  place?: string // `own` only: the line they stand on
  with?: Record<string, string> // what else the kind asks for, none of it secret
}
export interface Sources {
  on: boolean
  list: Source[]
}

export interface Call {
  url: string
  method?: 'GET' | 'POST'
  headers?: Record<string, string>
  body?: string
}
export interface Ctx {
  key: string
  day: string // the day the numbers are for; 30 days end with it
  past: boolean // a day gone by: only what the API can still tell about then
  get: (call: Call) => Promise<unknown>
  with: Record<string, string>
}
export interface Ask {
  name: string
  label: string
  hint?: string
  optional?: boolean
  long?: boolean
}
export interface Kind {
  name: string
  key: string // what its key is called, and where to get it
  asks: Ask[]
  open?: boolean // it may need no key
  past?: boolean // it can be asked about days gone by, so a new source starts with a history
  read: (c: Ctx) => Promise<Reading> // place -> metric -> number
  days?: (c: Ctx) => Promise<Record<string, Reading>> // it answers with several days at once
  renew?: (key: string, get: Ctx['get']) => Promise<string> // for keys that run out unless they are renewed
}

const DAY = 86400000
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10)
const end = (day: string) => Math.min(Date.parse(`${day}T00:00:00Z`) + DAY, Date.now())
const start = (day: string) => end(day) - 30 * DAY
const secs = (ms: number) => Math.floor(ms / 1000)
const clean = (o: Record<string, unknown>) =>
  Object.fromEntries(Object.entries(o).filter((e): e is [string, number] => typeof e[1] === 'number' && Number.isFinite(e[1])))
/* eslint-disable-next-line @typescript-eslint/no-explicit-any */
type Any = any

/** Meta's insights come as a total or as a value a day. */
const metaTotals = (j: Any): Record<string, number> =>
  Object.fromEntries(
    (j.data ?? []).map((d: Any) => [d.name, d.total_value?.value ?? d.values?.reduce((n: number, v: Any) => n + (Number(v.value) || 0), 0)]),
  )

const SERVICE: Record<string, string> = { twitter: 'x', googlebusiness: 'google business', startPage: 'start page' }
const spaced = (s: string) => s.replace(/_/g, ' ').replace(/([A-Z])/g, ' $1').toLowerCase()

/** What an endpoint answers: {"instagram": {"followers": 1204}}, or a reading like that for each of many days. */
export function daysOf(j: unknown, today: string): Record<string, Reading> {
  const of = (o: unknown): Record<string, unknown> => (o && typeof o === 'object' && !Array.isArray(o) ? (o as Record<string, unknown>) : {})
  const reading = (o: unknown): Reading => Object.fromEntries(Object.entries(of(o)).map(([place, ms]) => [place, clean(of(ms))] as const).filter(([, ms]) => Object.keys(ms).length))
  const isDay = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d)
  const dated = Object.keys(of(j)).some(isDay) ? of(j) : { [today]: j }
  const oldest = iso(Date.parse(today) - 90 * DAY) // older days thin out in stats.md, and shouldn't come back
  return Object.fromEntries(Object.entries(dated).filter(([d]) => isDay(d) && d <= today && d > oldest).map(([d, r]) => [d, reading(r)] as const).filter(([, r]) => Object.keys(r).length))
}

const endpointDays = async ({ key, day, get, with: w }: Ctx): Promise<Record<string, Reading>> => {
  const file = /^https:\/\/github\.com\/([^/]+\/[^/]+)\/blob\/([^/]+)\/([^?#]+)/.exec(w.url)
  let j: unknown
  if (file && !key) {
    // a file in a repo, private ones too: read with the sign-in (github.ts)
    try {
      j = await get({ url: `https://api.github.com/repos/${file[1]}/contents/${file[3]}?ref=${file[2]}`, headers: { Accept: 'application/vnd.github.raw+json' } })
    } catch (e) {
      if (/^40[34]/.test((e as Error).message)) throw new Error(`no access to ${file[1]}. Add it at github.com/settings/installations, or check the address`)
      throw e
    }
  } else j = await get({ url: w.url, ...(key && { headers: { Authorization: `Bearer ${key}` } }) })
  const days = daysOf(j, day)
  if (!Object.keys(days).length) throw new Error('no numbers in the shape {"instagram": {"followers": 1204}}')
  return days
}

export const KINDS: Record<string, Kind> = {
  endpoint: {
    name: 'endpoint',
    key: 'its key, if it needs one. Sent as a bearer token',
    open: true,
    asks: [{ name: 'url', label: 'its address', hint: 'https://…, or a file in your GitHub repo' }],
    days: endpointDays,
    async read(c) {
      const days = await endpointDays(c)
      return days[Object.keys(days).sort().pop()!]
    },
  },
  buffer: {
    name: 'buffer',
    key: 'API key, from publish.buffer.com/settings/api, allowed to read insights',
    asks: [],
    past: true,
    async read({ key, day, get }) {
      const gql = async (query: string, variables = {}) => {
        const j = (await get({ url: 'https://api.buffer.com', method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` }, body: JSON.stringify({ query, variables }) })) as Any
        if (j.errors?.length) throw new Error(j.errors[0].message)
        return j.data
      }
      const out: Reading = {}
      const { account } = await gql('{ account { organizations { id } } }')
      for (const org of account.organizations) {
        const { channels } = await gql('query($id: OrganizationId!) { channels(input: { organizationId: $id }) { id name service } }', { id: org.id })
        for (const c of channels) {
          const { aggregatedPostMetrics: m } = await gql(
            'query($input: AggregatedPostMetricsInput!) { aggregatedPostMetrics(input: $input) { metrics { type value } } }',
            { input: { organizationId: org.id, channelIds: [c.id], startDateTime: new Date(start(day)).toISOString(), endDateTime: new Date(end(day)).toISOString() } },
          )
          const all = clean(Object.fromEntries(m.metrics.map((x: Any) => [x.type, x.value == null ? undefined : Number(x.value)])))
          const { views, impressions, reactions, postCount, likes: _sub, ...rest } = all
          const service = SERVICE[c.service] ?? c.service
          const place = out[service] ? `${service} ${c.name}` : service
          // X counts impressions where the others count views
          out[place] = clean({ views: views ?? impressions, likes: reactions, posts: postCount, ...Object.fromEntries(Object.entries(rest).map(([k, v]) => [spaced(k), v])) })
        }
      }
      return out
    },
  },
  instagram: {
    name: 'instagram',
    key: 'long-lived access token, for a professional account',
    asks: [],
    past: true,
    async read({ key, day, past, get }) {
      const api = (path: string) => get({ url: `https://graph.instagram.com/v22.0/${path}${path.includes('?') ? '&' : '?'}access_token=${encodeURIComponent(key)}` }) as Promise<Any>
      const me = await api('me?fields=user_id,followers_count')
      const t = metaTotals(await api(`${me.user_id ?? me.id}/insights?metric=views,likes,comments,shares,saves,reach&period=day&metric_type=total_value&since=${secs(start(day))}&until=${secs(end(day))}`))
      return { instagram: clean({ followers: past ? undefined : me.followers_count, ...t }) }
    },
    renew: async (key, get) => ((await get({ url: `https://graph.instagram.com/refresh_access_token?grant_type=ig_refresh_token&access_token=${encodeURIComponent(key)}` })) as Any).access_token,
  },
  threads: {
    name: 'threads',
    key: 'long-lived access token, with threads_basic and threads_manage_insights',
    asks: [],
    past: true,
    async read({ key, day, past, get }) {
      const api = (q: string) => get({ url: `https://graph.threads.net/v1.0/me/threads_insights?${q}&access_token=${encodeURIComponent(key)}` }) as Promise<Any>
      const t = metaTotals(await api(`metric=views,likes,replies,reposts,quotes&since=${secs(start(day))}&until=${secs(end(day))}`))
      const f = past ? {} : metaTotals(await api('metric=followers_count'))
      return { threads: clean({ followers: f.followers_count, views: t.views, likes: t.likes, comments: t.replies, reposts: t.reposts, quotes: t.quotes }) }
    },
    renew: async (key, get) => ((await get({ url: `https://graph.threads.net/refresh_access_token?grant_type=th_refresh_token&access_token=${encodeURIComponent(key)}` })) as Any).access_token,
  },
  youtube: {
    name: 'youtube',
    key: 'API key from Google Cloud, for the YouTube Data API',
    asks: [{ name: 'channel', label: 'channel', hint: '@name, or the id that starts with UC' }],
    async read({ key, day, get, with: w }) {
      const api = (path: string, q: Record<string, string>) => get({ url: `https://www.googleapis.com/youtube/v3/${path}?${new URLSearchParams({ ...q, key })}` }) as Promise<Any>
      const who: Record<string, string> = /^UC[\w-]{22}$/.test(w.channel) ? { id: w.channel } : { forHandle: w.channel }
      const ch = (await api('channels', { part: 'statistics,contentDetails', ...who })).items?.[0]
      if (!ch) throw new Error('no such channel')
      // the videos of the last 30 days, newest first
      const ids: string[] = []
      for (let page = ''; ; ) {
        const list = await api('playlistItems', { part: 'contentDetails', playlistId: ch.contentDetails.relatedPlaylists.uploads, maxResults: '50', ...(page && { pageToken: page }) })
        const fresh = list.items.filter((i: Any) => Date.parse(i.contentDetails.videoPublishedAt) >= start(day))
        ids.push(...fresh.map((i: Any) => i.contentDetails.videoId))
        if (!fresh.length || !list.nextPageToken || ids.length >= 500) break
        page = list.nextPageToken
      }
      const sum = { views: 0, likes: 0, comments: 0 }
      for (let i = 0; i < ids.length; i += 50)
        for (const v of (await api('videos', { part: 'statistics', id: ids.slice(i, i + 50).join(',') })).items) {
          sum.views += Number(v.statistics.viewCount ?? 0)
          sum.likes += Number(v.statistics.likeCount ?? 0)
          sum.comments += Number(v.statistics.commentCount ?? 0)
        }
      const s = ch.statistics
      return { youtube: clean({ followers: s.hiddenSubscriberCount ? undefined : Number(s.subscriberCount), ...sum, posts: ids.length }) }
    },
  },
  kit: {
    name: 'kit',
    key: 'API key (v4), from Kit, Settings, Developer',
    asks: [],
    past: true,
    async read({ key, day, past, get }) {
      const api = (path: string) => get({ url: `https://api.kit.com/v4/account/${path}`, headers: { 'X-Kit-Api-Key': key } }) as Promise<Any>
      const g = (await api(`growth_stats?starting=${iso(Date.parse(day) - 30 * DAY)}&ending=${day}`)).stats
      // Kit gives open and click rates for its last 90 days, whatever day is asked
      const e = past ? {} : (await api('email_stats')).stats
      return { email: clean({ subscribers: g.subscribers, 'new subscribers': g.new_subscribers, unsubscribes: Math.abs(g.cancellations ?? 0), // Kit counts them down from zero
        'open rate': e.open_rate, 'click rate': e.click_rate }) }
    },
  },
  posthog: {
    name: 'posthog',
    key: 'personal API key, allowed to read queries only',
    asks: [
      { name: 'project', label: 'project id', hint: 'the number in the address of your project' },
      { name: 'host', label: 'host', hint: 'us.posthog.com unless you changed it', optional: true },
      { name: 'events', label: 'events to count too', hint: 'their names, split by commas', optional: true },
    ],
    past: true,
    async read({ key, day, get, with: w }) {
      const events = (w.events ?? '').split(',').map(e => e.trim()).filter(Boolean)
      const bad = events.find(e => !/^[\w$ .:/-]+$/.test(e))
      if (bad) throw new Error(`can't count “${bad}”`)
      const at = (ms: number) => `fromUnixTimestamp(${secs(ms)})`
      const cols = ["uniqIf(person_id, event = '$pageview')", "countIf(event = '$pageview')", ...events.map(e => `countIf(event = '${e}')`)]
      const query = `select ${cols.join(', ')} from events where timestamp >= ${at(start(day))} and timestamp < ${at(end(day))} and {filters}`
      const host = (w.host || 'us.posthog.com').replace(/^https?:\/\/|\/.*$/g, '')
      const j = (await get({
        url: `https://${host}/api/projects/${encodeURIComponent(w.project)}/query/`,
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
        body: JSON.stringify({ query: { kind: 'HogQLQuery', query, filters: { filterTestAccounts: true } } }),
      })) as Any
      const row: number[] = j.results?.[0]
      if (!row) throw new Error(j.error ?? j.detail ?? 'no result')
      return { site: clean(Object.fromEntries(['visitors', 'pageviews', ...events.map(e => spaced(e.replace(/^\$/, '')))].map((n, i) => [n, Number(row[i])]))) }
    },
  },
  own: {
    name: 'your own',
    key: 'its key, if it needs one. Write {{key}} where it goes',
    open: true,
    asks: [
      { name: 'curl', label: 'the call, as curl', hint: '{{key}}, {{today}} and {{start}} (30 days before) are filled in', long: true },
      { name: 'numbers', label: 'the numbers in its answer, one a line', hint: 'followers = data.count\nlikes = items[].stats.likes', long: true },
    ],
    async read({ key, day, get, with: w }) {
      const fill = (s: string, url = false) => s.replaceAll('{{key}}', url ? encodeURIComponent(key) : key).replaceAll('{{today}}', day).replaceAll('{{start}}', iso(start(day)))
      const c = curl(w.curl)
      const j = await get({ ...c, url: fill(c.url, true), headers: Object.fromEntries(Object.entries(c.headers ?? {}).map(([k, v]) => [k, fill(v)])), ...(c.body && { body: fill(c.body) }) })
      const out: Record<string, number> = {}
      for (const line of w.numbers.split('\n').filter(l => l.trim())) {
        const cut = line.indexOf('=')
        const name = metricName(line.slice(0, cut))
        if (cut < 1 || !name) throw new Error(`“${line.trim()}” should read name = path`)
        const n = pick(j, line.slice(cut + 1).trim())
        if (n === null) throw new Error(`no number at ${line.slice(cut + 1).trim()}`)
        out[name] = n
      }
      return { [w.place || 'numbers']: out }
    },
  },
}

/** A name that can stand in stats.md, where commas, colons, dots and slashes part things. */
export const metricName = (s: string) => s.trim().toLowerCase().replace(/[,:·/]/g, ' ').replace(/\s+/g, ' ').trim()

/** data.count, data[0].n, data[name=views].value. items[].likes adds up every one. */
export function pick(j: unknown, path: string): number | null {
  let at: unknown[] = [j]
  for (const [, word, inside] of path.matchAll(/([^.[\]]+)|\[([^\]]*)\]/g)) {
    at = at.flatMap((v: Any) => {
      if (v == null) return []
      if (word !== undefined) return [v[word]]
      if (inside === '') return Array.isArray(v) ? v : Object.values(v)
      const eq = inside.indexOf('=')
      if (eq < 0) return [v[inside]]
      return Array.isArray(v) ? v.filter(x => String(x?.[inside.slice(0, eq)]) === inside.slice(eq + 1)) : []
    })
  }
  const ns = at.filter(v => v !== null && v !== undefined && v !== '').map(Number)
  return ns.length && ns.every(Number.isFinite) ? ns.reduce((a, b) => a + b, 0) : null
}

/** A curl command, as API docs give it: the address, -X, -H and -d. */
export function curl(text: string): Call {
  const words: string[] = []
  const t = text.replace(/\\\r?\n/g, ' ')
  for (const m of t.matchAll(/(?:'[^']*'|"(?:\\.|[^"\\])*"|\\.|[^\s'"\\])+/g))
    words.push(m[0].replace(/'([^']*)'|"((?:\\.|[^"\\])*)"|\\(.)/g, (_, a, b, c) => a ?? (b !== undefined ? b.replace(/\\(["\\$`])/g, '$1') : c)))
  const call: Call = { url: '', headers: {} }
  let method = ''
  const body: string[] = []
  for (let i = words[0] === 'curl' ? 1 : 0; i < words.length; i++) {
    let w = words[i]
    let v: string | undefined
    const joined = /^(--[\w-]+)=([\s\S]*)$/.exec(w) ?? /^(-[XHd])([\s\S]+)$/.exec(w)
    if (joined) [, w, v] = joined
    const next = () => v ?? words[++i] ?? ''
    if (w === '-X' || w === '--request') method = next().toUpperCase()
    else if (w === '-H' || w === '--header') {
      const h = next()
      const cut = h.indexOf(':')
      if (cut > 0) call.headers![h.slice(0, cut).trim()] = h.slice(cut + 1).trim()
    } else if (/^(-d|--data|--data-raw|--data-binary|--json)$/.test(w)) {
      body.push(next())
      if (w === '--json') call.headers!['Content-Type'] = 'application/json'
    } else if (w === '--url') call.url = next()
    else if (w.startsWith('-')) {
      if (!/^(-[sSLkGfi]+|--silent|--location|--compressed|--fail|--show-error)$/.test(w)) throw new Error(`can't read ${w} in that call`)
    } else if (!call.url) call.url = w
  }
  if (!call.url) throw new Error('no address in that call')
  if (!/^https?:/.test(call.url)) call.url = `https://${call.url}`
  if (body.length) call.body = body.join('&')
  const m = method || (call.body ? 'POST' : 'GET')
  if (m !== 'GET' && m !== 'POST') throw new Error('only GET and POST calls')
  if (call.body && !Object.keys(call.headers!).some(h => h.toLowerCase() === 'content-type')) call.headers!['Content-Type'] = 'application/x-www-form-urlencoded'
  return { ...call, method: m }
}

/** A key left in the call would sync to the repo with it. */
export function leaks(text: string): boolean {
  return /(bearer|basic|token|auth(?:orization)?|password|session(?:id)?|\bsig(?:nature)?|(?:api|access|secret)[-_]?\w*|[-_]key|\bkey)["']?\s*[:= ]\s*["']?(?!\{\{|bearer|basic|token)[\w.~+/-]{12,}/i.test(text)
}

export function parseSources(json: string): Sources {
  try {
    const j = JSON.parse(json)
    const list = (Array.isArray(j.list) ? j.list : []).filter((s: Any) => s && typeof s.id === 'string' && typeof s.kind === 'string' && typeof s.account === 'string')
    return { on: j.on === true, list }
  } catch {
    return { on: false, list: [] }
  }
}
export const serializeSources = (s: Sources) => `${JSON.stringify(s, null, 2)}\n`
