import type { PointerEvent } from 'react'
import { formatDuration } from '../lib/time'
import { useTip } from './Tip'

export type Slice = { id: string; name: string; ms: number; color: string }

export const formatShare = (ms: number, total: number) => {
  const percent = (ms / total) * 100
  return percent > 0 && percent < 1 ? '<1%' : `${Math.round(percent)}%`
}

const R = 100
const point = (turn: number) => `${R * Math.sin(turn * 2 * Math.PI)} ${-R * Math.cos(turn * 2 * Math.PI)}`

type Props = { slices: Slice[]; active: string | null; onActive: (id: string | null) => void }

/** Slices keep a fixed order, so a section stays in about the same place from one range to the next. */
export function Pie({ slices, active, onActive }: Props) {
  const tip = useTip()
  const total = slices.reduce((sum, s) => sum + s.ms, 0)
  let turn = 0
  const label = slices.map((s) => `${s.name} ${formatShare(s.ms, total)}`).join(', ')

  return (
    <>
      <svg viewBox="-102 -102 204 204" role="img" aria-label={`Pie chart: ${label}`} className="mx-auto block w-full max-w-60">
        {slices.map((s) => {
          const from = turn
          const share = s.ms / total
          turn += share
          const shape = {
            fill: s.color,
            // The outline matches the background, which leaves a thin gap between slices.
            // It shrinks for tiny slices so it doesn't cover them.
            stroke: 'var(--color-panel)', strokeWidth: slices.length > 1 ? Math.min(2, share * 50) : 0, strokeLinejoin: 'round' as const,
            opacity: active && active !== s.id ? 0.35 : 1,
            onPointerMove: (e: PointerEvent) => {
              onActive(s.id)
              tip.show(e.clientX, e.clientY, `${s.name}: ${formatDuration(s.ms)}, ${formatShare(s.ms, total)}`)
            },
            onPointerLeave: () => { onActive(null); tip.hide() },
          }
          return slices.length === 1
            ? <circle key={s.id} r={R} {...shape} />
            : <path key={s.id} d={`M0 0L${point(from)}A${R} ${R} 0 ${turn - from > 0.5 ? 1 : 0} 1 ${point(turn)}Z`} {...shape} />
        })}
      </svg>
      {tip.node}
    </>
  )
}
