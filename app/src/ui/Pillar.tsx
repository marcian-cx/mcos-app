// The day as a column, off to one side: a drum a habit. Done is engraved and stands, the next one is red and sits
// a little crooked, the rest wait in pale paper on top. It is a picture; the list under it is what you tap.
const CUT = [5, -7, 4, -4, 7, -5, 6]
const DX = [-1, 2.5, -2, 1, -1.5, 2]
const TURN = [-0.6, 1.1, -0.9, 0.6, -1.2, 0.8]

export function Pillar({ total, done, w, h, now = true }: { total: number; done: number; w: number; h: number; now?: boolean }) {
  const n = Math.max(1, total)
  const k = w / 78
  const W = w * 1.76
  const foot = W * 0.37
  const each = h / n
  const crack = Math.max(0.7, 1.2 * k)
  const cut = (i: number) => (i === 0 || i === n ? 0 : CUT[i % 7] * k)
  const whole = done >= n
  return (
    <span className="pil" style={{ width: W, height: h + foot + (w < 40 ? 0 : 14) }} aria-hidden="true">
      <img src="/art/foot.webp" alt="" style={{ width: W, height: foot }} />
      {Array.from({ length: n }, (_, i) => {
        const st = i < done ? 'done' : i === done && now ? 'now' : 'ahead'
        const a = cut(i)
        const b = cut(i + 1)
        const move = st === 'done' ? `translate(${DX[i % 6] * k}px,0) rotate(${TURN[i % 6]}deg)` : st === 'now' ? `translate(${6 * k}px,${-3 * k}px) rotate(3deg)` : 'none'
        return (
          <i
            key={i}
            className={st}
            style={{
              left: (W - w) / 2,
              bottom: foot - 2 + i * each - 8,
              width: w,
              height: each + 16,
              clipPath: `polygon(0 ${8 + b + crack}px,100% ${8 - b + crack}px,100% calc(100% - ${8 + a + crack}px),0 calc(100% - ${8 - a + crack}px))`,
              transform: move,
              ...(st === 'done' && { backgroundImage: 'url(/art/shaft.webp)', backgroundSize: `${w}px ${w * 5.5}px`, backgroundPosition: `0 ${-(0.13 + ((i * 0.77) % 2)) * w}px` }),
            }}
          />
        )
      })}
      {whole && <img className="top" src="/art/cap.webp" alt="" style={{ width: w * 1.55, left: (W - w * 1.55) / 2, bottom: foot + h - 4 }} />}
    </span>
  )
}
