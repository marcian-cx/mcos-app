// Development only: ?local loads the repo's data/ folder without signing in.
import { today } from './dates.ts'
import { type Files, parseFiles } from './model.ts'

const raw = import.meta.glob('../../../data/*.md', { query: '?raw', import: 'default', eager: true }) as Record<string, string>

export function localData() {
  const files: Files = {}
  for (const [path, text] of Object.entries(raw)) files[path.split('/').pop() as keyof Files] = text
  return parseFiles(files, today())
}
