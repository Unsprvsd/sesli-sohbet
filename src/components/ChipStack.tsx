/** Poker chips drawn as small round discs. An amount is split into chip values
 *  (100 / 25 / 5 / 1); each value is one column of overlapping discs. */

export const CHIP_VALUES = [100, 25, 5, 1] as const
const CHIP_COLOR: Record<number, string> = { 1: '#e8e8e8', 5: '#e0584f', 25: '#3fa56b', 100: '#4a6fd8' }
const MAX_PER_COLUMN = 8

/** amount -> how many chips of each value (biggest first) */
export function chipsOf(amount: number): { value: number; count: number }[] {
  let left = Math.max(0, Math.floor(amount))
  const out: { value: number; count: number }[] = []
  for (const value of CHIP_VALUES) {
    const count = Math.floor(left / value)
    left -= count * value
    if (count > 0) out.push({ value, count })
  }
  return out
}

export function Chip({ value, size = 18 }: { value: number; size?: number }) {
  const c = CHIP_COLOR[value] ?? '#e8e8e8'
  return (
    <svg className="chip-disc" width={size} height={size} viewBox="0 0 20 20" aria-hidden>
      <circle cx="10" cy="10" r="9.2" fill="#0a0a0a" stroke={c} strokeWidth="1.6" />
      <circle cx="10" cy="10" r="7.6" fill="none" stroke={c} strokeWidth="2.6" strokeDasharray="3.2 3.2" opacity="0.9" />
      <circle cx="10" cy="10" r="4.6" fill={c} opacity="0.22" stroke={c} strokeWidth="0.8" />
    </svg>
  )
}

export default function ChipStack({ amount, size = 18, className = '' }: { amount: number; size?: number; className?: string }) {
  const cols = chipsOf(amount)
  if (!cols.length) return null
  const step = Math.max(3, Math.round(size * 0.2))
  return (
    <span className={`chip-stack ${className}`} title={String(amount)}>
      {cols.map((col) => {
        const n = Math.min(col.count, MAX_PER_COLUMN)
        return (
          <span key={col.value} className="chip-col" style={{ width: size, height: size + (n - 1) * step }}>
            {Array.from({ length: n }, (_, i) => (
              <span key={i} className="chip-pos" style={{ bottom: i * step }}>
                <Chip value={col.value} size={size} />
              </span>
            ))}
          </span>
        )
      })}
    </span>
  )
}
