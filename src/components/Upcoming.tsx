import { useState } from 'react'
import { Link } from 'react-router'
import { eventsOn, formatWhen, useEvents, type CalendarEvent } from '../lib/events'
import { useNow } from '../lib/hooks'
import { addDays, dayOf } from '../lib/time'
import { EventDetails } from './EventDetails'
import { Empty } from './ui'

/** Today's and tomorrow's calendar events, on Home. Hidden until a calendar is connected. */
export function Upcoming() {
  const now = useNow(false)
  const today = dayOf(now)
  const tomorrow = addDays(today, 1)
  const { status, events } = useEvents(today, tomorrow)
  const [open, setOpen] = useState<{ event: CalendarEvent; day: string } | null>(null)
  if (status === 'off') return null

  const days = [{ day: today, name: 'Today' }, { day: tomorrow, name: 'Tomorrow' }].map((d) => {
    const { allDay, timed } = eventsOn(events, d.day)
    return { ...d, list: [...allDay, ...timed] }
  })
  return (
    <section>
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-sm font-medium text-muted">Today and tomorrow</h2>
        <Link to="/calendar" className="text-sm text-accent-text hover:underline">Open calendar</Link>
      </div>
      {status !== 'ready' ? <Empty>{status === 'loading' ? 'Loading your calendar…' : "Your calendar didn't load. It will try again in a few minutes."}</Empty>
        : !days.some((d) => d.list.length) ? <Empty>Nothing on your calendar.</Empty>
        : (
          <div className="panel divide-y divide-line">{days.filter((d) => d.list.length).map((d) => (
            <div key={d.day} className="p-2">
              <h3 className="px-2 py-1 text-xs text-muted">{d.name}</h3>
              <ul>{d.list.map((e) => {
                const over = !e.allDay && Date.parse(e.end) <= now
                return (
                  <li key={e.id}>
                    <button onClick={() => setOpen({ event: e, day: d.day })}
                      className={`flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-raised ${over ? 'opacity-50' : ''}`}>
                      <span className="h-9 w-1 shrink-0 rounded-full bg-accent" />
                      <span className="min-w-0">
                        <span className="block truncate font-medium">{e.title}</span>
                        <span className="block truncate text-sm text-muted">{formatWhen(e)}</span>
                      </span>
                    </button>
                  </li>
                )
              })}</ul>
            </div>
          ))}</div>
        )}
      {open && <EventDetails {...open} today={today} onClose={() => setOpen(null)} />}
    </section>
  )
}
