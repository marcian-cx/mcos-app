import type { ReactNode } from 'react'
import type { Habit } from '../lib/model.ts'

// One group of rows. The open one takes its own place among them, splitting the
// rest around it, the way a task opens in lists.
export function Split({
  title,
  habits,
  open,
  now = false,
  row,
  body,
}: {
  title?: ReactNode
  habits: Habit[]
  open: string | null
  now?: boolean
  row: (h: Habit) => ReactNode
  body: (h: Habit) => ReactNode
}) {
  const i = habits.findIndex(h => h.name === open)
  const before = i === -1 ? habits : habits.slice(0, i)
  const after = i === -1 ? [] : habits.slice(i + 1)
  return (
    <>
      {(before.length > 0 || (title && i === 0)) && (
        <section className={now ? 'hand' : undefined}>
          {title}
          {before.map(row)}
        </section>
      )}
      {i !== -1 && body(habits[i])}
      {after.length > 0 && <section>{after.map(row)}</section>}
    </>
  )
}
