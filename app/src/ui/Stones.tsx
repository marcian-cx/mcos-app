// What was caught and not yet placed: a column's foot, and on it the drum of the one in hand, red and a touch crooked.
// It is a picture; the number beside it says how many.
const W = 62
const H = 56
const FOOT = 109

export function Stones({ id }: { id: string }) {
  return (
    <div className="stones" aria-hidden="true">
      <img src="/art/foot.webp" alt="" style={{ width: FOOT }} />
      <span
        key={id}
        style={{
          width: W,
          height: H,
          transform: `translate(${FOOT / 2 + 5 - W / 2}px,${H / 2 - 74}px) rotate(3deg)`,
          clipPath: `polygon(4px 1px,${W}px 0,${W}px ${H - 1}px,0 ${H - 1}px)`,
        }}
      />
    </div>
  )
}
