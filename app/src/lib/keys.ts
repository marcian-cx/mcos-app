// The sources' keys, and how each last went. On this device only: never in data/, never in a sync.

const KEY = 'mcos.keys'
const LAST = 'mcos.counted'
type Keys = Record<string, { key: string; since: number }>
export type Last = Record<string, { day: string; failed?: string }>

const read = <T>(k: string): T => {
  try {
    return JSON.parse(localStorage.getItem(k) ?? '{}')
  } catch {
    return {} as T
  }
}
const put = <T extends object>(k: string, id: string, v: T[keyof T] | null) => {
  const all = read<Record<string, unknown>>(k)
  if (v === null) delete all[id]
  else all[id] = v
  localStorage.setItem(k, JSON.stringify(all))
}

export const keyOf = (id: string) => read<Keys>(KEY)[id]
export const saveKey = (id: string, key: string) => put<Keys>(KEY, id, { key, since: Date.now() })
export const lastOf = (id: string) => read<Last>(LAST)[id]
export const saveLast = (id: string, v: Last[string]) => put<Last>(LAST, id, v)
export const forget = (id: string) => {
  put(KEY, id, null)
  put(LAST, id, null)
}
