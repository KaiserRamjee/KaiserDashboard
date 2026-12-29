import { memo, useState } from 'react'
import { eventsOn, formatWhen, useEvents, type CalendarEvent } from '../lib/events'
import { useNow } from '../lib/hooks'
import { addDays, dayOf, formatShortDay } from '../lib/time'
import { EventDetails } from './EventDetails'
import { Empty } from './ui'

/** Today's and tomorrow's Google Calendar events, side by side when there's room. Hidden until a calendar is connected. */
export const Upcoming = memo(function Upcoming() {
  const now = useNow(false)
  const today = dayOf(now)
  const tomorrow = addDays(today, 1)
  const { status, events } = useEvents(today, tomorrow)
  const [open, setOpen] = useState<{ event: CalendarEvent; day: string } | null>(null)
  if (status === 'off') return null
  if (status !== 'ready') {
    return <Empty>{status === 'loading' ? 'Loading your calendar…' : "Today's events didn't load. It will try again in a few minutes."}</Empty>
  }

  return (
    <div className="grid gap-4 md:grid-cols-2">
      {[{ day: today, name: 'Today' }, { day: tomorrow, name: 'Tomorrow' }].map(({ day, name }) => {
        const { allDay, timed } = eventsOn(events, day)
        const list = [...allDay, ...timed]
        return (
          <section key={day} aria-label={name} className="panel min-w-0 p-2">
            <h2 className="flex items-baseline gap-2 px-2 pt-2 pb-1 text-lg font-semibold">{name}
              <span className="text-sm font-normal text-muted">{formatShortDay(day)}</span></h2>
            {!list.length && <p className="px-2 pb-2 text-sm text-muted">Nothing planned.</p>}
            <ul>{list.map((e) => {
              const over = !e.allDay && Date.parse(e.end) <= now
              return (
                <li key={e.id}>
                  <button onClick={() => setOpen({ event: e, day })}
                    className={`flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-raised ${over ? 'opacity-50' : ''}`}>
                    <span className="h-10 w-1 shrink-0 rounded-full bg-accent" />
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{e.title}</span>
                      <span className="block truncate text-sm text-muted">{formatWhen(e)}</span>
                    </span>
                  </button>
                </li>
              )
            })}</ul>
          </section>
        )
      })}
      {open && <EventDetails {...open} today={today} onClose={() => setOpen(null)} />}
    </div>
  )
})
