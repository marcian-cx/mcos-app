// Days are local calendar dates written YYYY-MM-DD.

export function dayOf(d: Date): string {
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${m}-${day}`
}

export function today(): string {
  return dayOf(new Date())
}

export function parseDay(s: string): Date {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function addDays(s: string, n: number): string {
  const d = parseDay(s)
  d.setDate(d.getDate() + n)
  return dayOf(d)
}

export function daysBetween(from: string, to: string): number {
  return Math.round((parseDay(to).getTime() - parseDay(from).getTime()) / 86400000)
}

// Monday = 1, Tuesday = 2, … Sunday = 64.
export function dayBit(s: string): number {
  const js = parseDay(s).getDay() // 0 = Sunday
  return 1 << ((js + 6) % 7)
}

const WEEKDAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']

// "mon 21 dec"
export function shortDate(s: string): string {
  const d = parseDay(s)
  return `${WEEKDAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`
}

// The seven days of the week a day falls in, Monday first.
export function weekOf(s: string): string[] {
  const monday = addDays(s, -((parseDay(s).getDay() + 6) % 7))
  return DAY_NAMES.map((_, i) => addDays(monday, i))
}

// "21 to 27 dec", "28 dec to 3 jan"
export function weekSpan(days: string[]): string {
  const [a, b] = [days[0], days[6]].map(d => shortDate(d).split(' ').slice(1))
  return `${a[0]}${a[1] === b[1] ? '' : ` ${a[1]}`} to ${b.join(' ')}`
}

// Times are "05:30"; the day's clock is minutes since midnight.
export function clockOf(d: Date): number {
  return d.getHours() * 60 + d.getMinutes()
}

export function parseTime(s: string): number {
  const [h, m] = s.split(':').map(Number)
  return h * 60 + m
}

// "5:30 am", "9 am"
export function showTime(n: number): string {
  const h = Math.floor(n / 60) % 24
  const m = n % 60
  return `${h % 12 || 12}${m ? `:${String(m).padStart(2, '0')}` : ''} ${h < 12 ? 'am' : 'pm'}`
}

export const DAY_NAMES = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']
export const EVERY_DAY = 127
