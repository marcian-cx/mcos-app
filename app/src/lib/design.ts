// Which design this device shows. Kept on the device, never synced.
export type Design = 'classic' | 'paper'
const KEY = 'mcos.design'
export const design = (): Design => (localStorage.getItem(KEY) === 'paper' ? 'paper' : 'classic')
export function setDesign(d: Design) {
  if (d === design()) return
  localStorage.setItem(KEY, d)
  location.reload()
}
