import { useMemo, useState } from 'react'
import { itemName } from '../lib/places'
import { useStore } from '../lib/store'
import { formatStat } from '../lib/stats'
import { dayOf, duration, durationOnDay, formatDay, formatDuration, formatTime } from '../lib/time'
import type { Session } from '../lib/types'
import { SessionEditor } from './SessionEditor'

type Props = {
  sessions: Session[]
  now: number
  /** Show the item's name, for lists that mix items. */
  showItem?: boolean
  /** Only count the part of each session on this day. */
  onDay?: string
}

/** A list of sessions. Clicking one opens it for editing. */
export function Sessions({ sessions, now, showItem, onDay }: Props) {
  const { data, stats } = useStore()
  const [editing, setEditing] = useState<string | null>(null)
  const today = dayOf(now)
  const entries = useMemo(() => {
    const map: Record<string, string[]> = {}
    const values = new Map(Object.values(data.stat_entries).map((e) => [e.stat_id + e.session_id, e]))
    for (const s of sessions) {
      map[s.id] = stats.flatMap((d) => {
        const entry = d.item_id === s.item_id && values.get(d.id + s.id)
        return entry ? [`${d.name}: ${formatStat(entry.value, d.unit)}`] : []
      })
    }
    return map
  }, [sessions, stats, data.stat_entries])
  const open = editing ? data.sessions[editing] : null

  return (
    <>
      <ul className="panel">
        {sessions.map((s) => {
          const start = Date.parse(s.started_at)
          const range = `${formatTime(start)} to ${s.ended_at ? formatTime(Date.parse(s.ended_at)) : 'now'}`
          const subtask = s.subtask_id && data.subtasks[s.subtask_id]?.name
          const day = formatDay(dayOf(start), today)
          return (
            <li key={s.id} className="border-b border-line last:border-0">
              <button onClick={() => setEditing(s.id)} className="flex w-full items-center gap-4 px-4 py-3 text-left hover:bg-raised">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{showItem ? itemName(data, data.items[s.item_id]) : `${day}, ${range}`}</span>
                  <span className="block truncate text-sm text-muted">
                    {[showItem && (day === 'Today' ? range : `${day}, ${range}`), subtask, ...entries[s.id], s.note].filter(Boolean).join(' · ')}
                  </span>
                </span>
                <span className="text-sm tabular-nums">{formatDuration(onDay ? durationOnDay(s, onDay, now) : duration(s, now))}</span>
              </button>
            </li>
          )
        })}
      </ul>
      {open && <SessionEditor key={open.id} session={open} onClose={() => setEditing(null)} />}
    </>
  )
}
