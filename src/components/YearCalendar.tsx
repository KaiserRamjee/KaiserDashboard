import { useMemo } from 'react'
import { useNavigate } from 'react-router'
import { logByDay } from '../lib/days'
import { useNow } from '../lib/hooks'
import { useStore } from '../lib/store'
import { dayOf } from '../lib/time'
import { Calendar } from './Calendar'

/**
 * The purple calendar, for everything or just one section. Clicking a day opens it in Stats.
 * It keeps its own time, so it isn't redrawn every second while the stopwatch runs.
 */
export function YearCalendar({ sectionId }: { sectionId?: string }) {
  const { sessions, data } = useStore()
  const navigate = useNavigate()
  const now = useNow(false)
  const log = useMemo(() => {
    const mine = sectionId ? sessions.filter((s) => data.items[s.item_id]?.section_id === sectionId) : sessions
    return logByDay(mine, data.items, now)
  }, [sectionId, sessions, data.items, now])
  return (
    <section>
      <h2 className="heading">Last 12 months</h2>
      <Calendar log={log} today={dayOf(now)} selected={null} onSelect={(day) => navigate(`/stats?range=day&date=${day}`)} />
    </section>
  )
}
