// Daily numbers: data/stats.md, one line a day, "- 2027-01-01 · shop / instagram: followers 1204, views 8800 · shop / x: views 90".
// The app writes it from the sources you add in settings. Off until you turn it on.

export type Reading = Record<string, Record<string, number>> // place -> metric -> number
export type Stats = Record<string, Record<string, number>> // day -> "account / place / metric" -> number

export function parseStats(md: string): Stats {
  const out: Stats = {}
  for (const line of md.split('\n')) {
    const [day, ...parts] = line.replace(/^[-*]\s+/, '').trim().split(/\s+·\s+/)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) continue
    for (const p of parts) {
      const cut = p.indexOf(': ')
      // "shop / instagram 1204" is how followers stood before there were other numbers
      const [who, items] = cut < 0 ? [p.replace(/\s+\S+$/, ''), `followers ${p.split(/\s+/).pop()}`] : [p.slice(0, cut), p.slice(cut + 2)]
      for (const i of items.split(/,\s+/)) {
        const m = /^(.+?)\s+(-?\d+(?:\.\d+)?)$/.exec(i.trim())
        if (m) (out[day] ??= {})[`${who} / ${m[1]}`] = Number(m[2])
      }
    }
  }
  return out
}

const split = (key: string) => {
  const cut = key.lastIndexOf(' / ')
  return [key.slice(0, cut), key.slice(cut + 3)]
}

export function serializeStats(stats: Stats): string {
  const lines = Object.keys(stats)
    .sort()
    .map(day => {
      const by = new Map<string, string[]>()
      for (const [key, n] of Object.entries(stats[day])) {
        const [who, metric] = split(key)
        by.set(who, [...(by.get(who) ?? []), `${metric} ${Math.round(n * 100) / 100}`])
      }
      return `- ${[day, ...[...by].map(([who, items]) => `${who}: ${items.join(', ')}`)].join(' · ')}`
    })
  return `# stats\n\n${lines.join('\n')}${lines.length ? '\n' : ''}`
}

const ms = (day: string) => Date.parse(`${day}T00:00:00Z`)
const WEEK = 7 * 86400000

/** Numbers for a day, put beside what is there. With `keep`, what is there stands. Days older than 90 thin out to one a week. */
export function count(stats: Stats, day: string, numbers: Record<string, number>, today: string, keep = false): Stats {
  const all = { ...stats, [day]: keep ? { ...numbers, ...stats[day] } : { ...stats[day], ...numbers } }
  const old = ms(today) - 90 * 86400000
  const weeks = new Set<number>()
  const out: Stats = {}
  for (const d of Object.keys(all).sort()) {
    if (ms(d) < old) {
      const w = Math.floor((ms(d) + 3 * 86400000) / WEEK)
      if (weeks.has(w)) continue
      weeks.add(w)
    }
    out[d] = all[d]
  }
  return out
}

/** Two devices may both have counted: every number of either, this device's where both have one. */
export function joinStats(mine: string, theirs: string): string {
  const a = parseStats(mine)
  const out = parseStats(theirs)
  for (const day of Object.keys(a)) out[day] = { ...out[day], ...a[day] }
  return serializeStats(out)
}

export interface Stat {
  name: string
  now: number
  change: number | null // since a week before its latest day; null while there is nothing to compare with
  trail: number[] // the last 30 times it was counted, oldest first
}
export interface Account {
  name: string
  metrics: string[] // what its places count, the usual ones first
  by: Record<string, Stat[]> // metric -> its places, the most first
  apart: { name: string; stats: Stat[] }[] // places that count something else: a site, a newsletter
}

const USUAL = ['followers', 'views', 'likes', 'comments', 'shares', 'saves']
const rank = (m: string) => (USUAL.includes(m) ? USUAL.indexOf(m) : USUAL.length)
export const isRate = (metric: string) => /\brate$/.test(metric)

function stat(stats: Stats, days: string[], key: string, name: string): Stat {
  const on = days.filter(d => stats[d][key] !== undefined)
  const last = on[on.length - 1]
  const now = stats[last][key]
  // the newest count at least a week older, else the oldest there is
  const before = on.filter(d => ms(last) - ms(d) >= WEEK).pop() ?? (on.length > 1 ? on[0] : undefined)
  return { name, now, change: before ? Math.round((now - stats[before][key]) * 100) / 100 : null, trail: on.slice(-30).map(d => stats[d][key]) }
}

/** Each account with what its places count. A day a place wasn't counted is passed over, so one failed call leaves no hole. */
export function accounts(stats: Stats): Account[] {
  const days = Object.keys(stats).sort()
  const tree = new Map<string, Map<string, Set<string>>>()
  for (const key of new Set(days.flatMap(d => Object.keys(stats[d])))) {
    const [who, metric] = split(key)
    const cut = who.indexOf(' / ')
    const [account, place] = cut < 0 ? ['', who] : [who.slice(0, cut), who.slice(cut + 3)]
    const places = tree.get(account) ?? tree.set(account, new Map()).get(account)!
    places.set(place, (places.get(place) ?? new Set()).add(metric))
  }
  return [...tree].map(([name, places]) => {
    const full = (place: string, metric: string) => `${name ? `${name} / ` : ''}${place} / ${metric}`
    const usual = ([, ms]: [string, Set<string>]) => USUAL.some(m => ms.has(m))
    const social = [...places].filter(usual)
    const metrics = [...new Set(social.flatMap(([, ms]) => [...ms]))].sort((a, b) => rank(a) - rank(b))
    return {
      name,
      metrics,
      by: Object.fromEntries(metrics.map(m => [m, social.filter(([, ms]) => ms.has(m)).map(([p]) => stat(stats, days, full(p, m), p)).sort((a, b) => b.now - a.now)])),
      apart: [...places].filter(p => !usual(p)).map(([p, ms]) => ({ name: p, stats: [...ms].map(m => stat(stats, days, full(p, m), m)) })),
    }
  })
}

export function total(list: Stat[]): { now: number; change: number | null } {
  const known = list.filter(s => s.change !== null)
  return { now: list.reduce((n, s) => n + s.now, 0), change: known.length ? known.reduce((n, s) => n + s.change!, 0) : null }
}

/** The day the numbers were last counted. */
export const counted = (stats: Stats): string | undefined => Object.keys(stats).sort().pop()

const show = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 1 })
export const say = (n: number, metric = '') => show(n) + (isRate(metric) ? '%' : '')
export const plus = (n: number) => (n > 0 ? `+${show(n)}` : n < 0 ? `−${show(Math.abs(n))}` : 'no change')
