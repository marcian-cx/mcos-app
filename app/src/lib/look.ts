// Development only: ?look opens the app on made-up tasks and habits, so it can be seen without anyone's data.
import { addDays, today } from './dates.ts'
import { type Files, parseFiles } from './model.ts'

export function lookData() {
  const t = today()
  const d = (n: number) => addDays(t, -n)
  const line = (text: string, n: number) => `- ${text} <!-- ${d(n)} -->\n`
  const morning = ['make the bed', 'water the plants', 'sweep the porch'].map(s => `morning routine / ${s}`)
  const log = Array.from({ length: 40 }, (_, i) => {
    const n = i + 1
    const kept = [...morning, 'pottery', 'piano scales', ...(n % 4 ? ['walk the dog'] : []), ...(n % 3 ? ['evening routine / wash the dishes', 'evening routine / feed the cat'] : [])]
    return `- ${[d(n), ...kept].join(' · ')}\n`
  }).join('')
  const social = (from: number, step: number, k: number, i: number) => `followers ${Math.round(from + step * (i + 2 * Math.sin(i * 0.7 + k)))}, views ${Math.round(from * 6 + step * 40 * Math.sin(i * 0.3 + k))}, likes ${Math.round(from * 0.4 + step * 3 * Math.sin(i * 0.4 + k))}, comments ${Math.round(from * 0.03 + i / 3)}, shares ${Math.round(from * 0.05 + (i * k) / 9)}, saves ${Math.round(from * 0.06 + i / 2)}`
  const places: [string, number, number][] = [['instagram', 1180, 6.2], ['tiktok', 640, 11], ['youtube', 212, 1.4], ['threads', 388, 3.1], ['x', 96, 0.4]]
  const stats = Array.from({ length: 30 }, (_, i) => `- ${[d(29 - i), ...places.map(([p, from, step], k) => `studio / ${p}: ${social(from, step, k, i)}`), `choir / site: visitors ${Math.round(310 + i * 2 + 9 * Math.sin(i))}, pageviews ${Math.round(880 + i * 5 + 30 * Math.sin(i * 0.8))}`, `choir / email: subscribers ${140 + i}, open rate ${Math.round(520 + 20 * Math.sin(i)) / 10}`].join(' · ')}\n`).join('')
  const files: Files = {
    'inbox.md': '# inbox\n\n' + line('Ask about the spare key', 0) + line('Look up train times for the weekend', 0) + line('A shelf for the hallway, about 80 cm wide, that can hold the heavy books', 1),
    'next.md': `# next\n\n- Write the interview questions <!-- today ${d(3)} -->\n` + line('Book the dentist', 5) + '\n## house\n\n' + line('Call two roofers', 9) + line('Measure the back door', 2) + '\n## garden\n\n' + line('Order seed potatoes', 4) + line('Mend the cold frame', 7) + '\n## pottery class\n\n' + line('Glaze the four bowls', 1) + line('Bring clay back from the store', 3) + '\n## choir\n\n' + line('Print the parts for Sunday', 2),
    'waiting.md': '# waiting\n\n' + line('Quote from the printer', 6),
    'someday.md': '# someday\n\n' + line('Learn to bind a book', 20) + line('Walk the coast path', 31),
    'projects.md': '# projects\n\n- house\n- garden\n- pottery class\n- choir\n',
    'habits.md': '# habits\n\n- morning routine · after coffee · 06:30 · daily\n  - make the bed · 5m\n  - water the plants · 15m\n  - sweep the porch · 20m\n- pottery · 09:00 · 180m · daily\n- piano scales · 13:00 · 30m · daily\n- walk the dog · 17:30 · 45m · daily\n- evening routine · 21:00 · daily\n  - wash the dishes · 10m\n  - feed the cat\n',
    'habit-log.md': `# habit log\n\n- ${[t, ...morning, 'pottery'].join(' · ')}\n` + log,
    'reviews.md': `# reviews\n\n- ${d(6)}\n`,
    'stats.md': `# stats\n\n${stats}`,
    'sources.json': JSON.stringify({ on: true, list: [{ id: 'a', kind: 'buffer', account: 'studio' }, { id: 'b', kind: 'instagram', account: 'studio' }, { id: 'c', kind: 'posthog', account: 'choir', with: { project: '1' } }, { id: 'd', kind: 'kit', account: 'choir' }] }),
    'notes.md': '# notes\n\nPaint for the hallway: two coats, let it dry overnight.\n\nBooks to give back: the bread one, the one on knots.\n',
  }
  return parseFiles(files, t)
}
