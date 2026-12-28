import { useEffect, useRef, type KeyboardEvent } from 'react'
import { calendarColor, CALENDAR_EMPTY, CALENDAR_STEPS } from '../lib/colors'
import { totalOf, weekday, type Log } from '../lib/days'
import { addDays, formatDay, formatDuration, formatShortDay } from '../lib/time'
import { useTip } from './Tip'

const WEEKS = 53
// Small enough to show the whole year on a computer, bigger for thumbs on a phone.
const CELL = 'size-[13px] rounded-[3px] md:size-[10px] md:rounded-[2px]'
const GAP = 'gap-[3px] md:gap-[2.5px]'

type Props = { log: Log; today: string; selected: string | null; onSelect: (day: string) => void }

/** The last year, one square per day and one column per week. */
export function Calendar({ log, today, selected, onSelect }: Props) {
  const scroller = useRef<HTMLDivElement>(null)
  const tip = useTip()
  // Start at the most recent week on narrow screens.
  useEffect(() => { scroller.current!.scrollLeft = scroller.current!.scrollWidth }, [])

  const first = addDays(today, -weekday(today) - (WEEKS - 1) * 7)
  const weeks = Array.from({ length: WEEKS }, (_, w) => Array.from({ length: 7 }, (_, d) => addDays(first, w * 7 + d)))
  const reachable = selected && selected >= first && selected <= today ? selected : today

  // Arrow keys move between days, so Tab doesn't have to pass through all of them.
  function onKeyDown(e: KeyboardEvent) {
    const step = { ArrowLeft: -7, ArrowRight: 7, ArrowUp: -1, ArrowDown: 1 }[e.key]
    const day = (e.target as HTMLElement).dataset.day
    if (!step || !day) return
    e.preventDefault()
    scroller.current!.querySelector<HTMLElement>(`[data-day="${addDays(day, step)}"]`)?.focus()
  }

  return (
    <div className="panel p-4">
      <div ref={scroller} className="overflow-x-auto pb-1" onScroll={tip.hide}>
        <div className={`flex w-max p-1 ${GAP}`} onKeyDown={onKeyDown}>
          {weeks.map((week, w) => {
            // Name the month on the week that has its 1st, unless the edge would cut it off.
            const starts = week.find((day) => day.endsWith('-01'))
            return (
              <div key={week[0]} className={`flex flex-col ${GAP}`}>
                <span className="h-4 w-0 text-xs whitespace-nowrap text-muted">{starts && w < WEEKS - 2 && formatShortDay(starts).split(' ')[0]}</span>
                {week.map((day) => {
                  if (day > today) return <span key={day} className={CELL} />
                  const ms = totalOf(log.get(day))
                  const label = `${formatDay(day, today)}: ${ms ? formatDuration(ms) : 'nothing logged'}`
                  return (
                    <button key={day} data-day={day} aria-label={label} aria-pressed={day === selected} tabIndex={day === reachable ? 0 : -1}
                      onClick={() => onSelect(day)}
                      onPointerEnter={(e) => {
                        if (e.pointerType !== 'mouse') return
                        const box = e.currentTarget.getBoundingClientRect()
                        tip.show(box.left + box.width / 2, box.top, label)
                      }}
                      onPointerLeave={tip.hide}
                      className={`${CELL} hover:ring-2 hover:ring-muted ${day === selected ? 'ring-2 ring-text' : ''}`}
                      style={{ background: calendarColor(ms) }} />
                  )
                })}
              </div>
            )
          })}
        </div>
      </div>
      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
        {[{ color: CALENDAR_EMPTY, label: 'None' }, ...CALENDAR_STEPS].map((s) => (
          <li key={s.label} className="flex items-center gap-1.5"><span className={CELL} style={{ background: s.color }} />{s.label}</li>
        ))}
      </ul>
      {tip.node}
    </div>
  )
}
