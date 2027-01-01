// Both sides changed: this device since its last pull, and main meanwhile.
// Each file is one side's or the other's. Only a file both changed, and
// changed differently, is a conflict. The daily numbers never are: both sides'
// counts are kept.

import { FILES, type FileName, type Files, parseFiles, serializeData } from './model.ts'
import { joinStats } from './stats.ts'

export interface Merge {
  mine: Files // what this device changed since base
  merged: Files // main's files with this device's changes on top
  conflicts: FileName[] // changed on both sides, differently
}

export function merge(base: Files, device: Files, main: Files, day: string): Merge {
  // A file edited by hand may be spaced differently from how the app writes it.
  // That alone is not a change made here.
  const rewritten = serializeData(parseFiles(base, day))
  const mine: Files = {}
  const merged: Files = { ...main }
  const conflicts: FileName[] = []
  for (const name of FILES) {
    if (device[name] === undefined) continue // this copy never had the file
    const here = device[name]
    const was = base[name] ?? ''
    const there = main[name] ?? ''
    if (here === was || here === rewritten[name]) continue
    mine[name] = here
    if (there !== was && there !== here && name === 'stats.md') merged[name] = joinStats(here, there)
    else if (there !== was && there !== here) conflicts.push(name)
    else merged[name] = here
  }
  return { mine, merged, conflicts }
}
