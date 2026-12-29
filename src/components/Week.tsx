import { memo, useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { rangeDays } from '../lib/days'
import { eventsOn, formatWhen, layOut, useEvents, type CalendarEvent } from '../lib/events'
import { useNow, useRemembered, useWide } from '../lib/hooks'
import { useStore } from '../lib/store'
import { addDays, dayOf, formatShortDay, toInput } from '../lib/time'
import { EventDetails } from './EventDetails'
import { Icon } from './Icon'

const HOUR = 48 // Height of an hour, in pixels.
const HOURS = Array.from({ length: 24 }, (_, h) => h)
const hourName = (h: number) => `${h % 12 || 12} ${h < 12 ? 'AM' : 'PM'}`
const weekday = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'short' })

/**
 * Google Calendar events with due dates from here: a week at a time, or three
 * days on a phone. Memoized so it isn't redrawn every second with Home while
 * the stopwatch runs.
 */
export const Week = memo(function Week() {
  const { items, hours } = useStore()
  const now = useNow(false)
  const today = dayOf(now)
  const wide = useWide()
  const [params, setParams] = useSearchParams()
  const [open, setOpen] = useState<{ event: CalendarEvent; day: string } | null>(null)

  // The date lives in the address, so back and refresh keep your place.
  const asked = params.get('date') ?? ''
  const date = /^\d{4}-\d{2}-\d{2}$/.test(asked) && !Number.isNaN(Date.parse(asked)) ? asked : today
  const go = (day: string) => setParams(day === today ? {} : { date: day }, { replace: true })
  const count = wide ? 7 : 3
  const from = wide ? rangeDays('week', date, date, date)[0] : date
  const days = Array.from({ length: count }, (_, i) => addDays(from, i))
  const { status, events: all } = useEvents(from, days[count - 1])
  const [hideGoogle, setHideGoogle] = useRemembered('hide-google')
  const [hideDue, setHideDue] = useRemembered('hide-due')
  const events = hideGoogle ? [] : all

  const [hour, minute] = toInput(now).split('T')[1].split(':').map(Number)
  // Open an hour before now, but never before the usual wake-up time.
  const grid = useRef<HTMLDivElement>(null)
  const opensAt = useRef(0)
  opensAt.current = Math.max(Number(hours.usual.wake.slice(0, 2)), hour - 1)
  useEffect(() => { grid.current?.scrollTo(0, opensAt.current * HOUR - 12) }, [])

  const columns = { gridTemplateColumns: `3.25rem repeat(${count}, minmax(0, 1fr))` }

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="mr-1 text-sm font-medium text-muted">Calendar</h2>
          {status !== 'off' && <Show name="Google Calendar" swatch="border-accent bg-accent" on={!hideGoogle} onChange={(on) => setHideGoogle(!on)} />}
          <Show name="Dashboard due dates" swatch="border-accent-hover" on={!hideDue} onChange={(on) => setHideDue(!on)} />
        </div>
        <div className="flex items-center gap-1">
          <button className="btn btn-quiet mr-1" onClick={() => go(today)}>Today</button>
          <button className="icon-btn" aria-label={wide ? 'Previous week' : 'Previous days'} onClick={() => go(addDays(from, -count))}><Icon name="left" /></button>
          <h3 className="min-w-32 text-center text-sm font-medium">{formatShortDay(from)} to {formatShortDay(days[count - 1])}</h3>
          <button className="icon-btn" aria-label={wide ? 'Next week' : 'Next days'} onClick={() => go(addDays(from, count))}><Icon name="right" /></button>
        </div>
      </div>

      {status === 'off' && <p className="panel px-4 py-3 text-sm text-muted">Google Calendar isn't connected yet, so only due dates show here. The README explains how to connect it.</p>}
      {status === 'failed' && <p role="alert" className="panel px-4 py-3 text-sm text-danger">Your Google Calendar didn't load. It will try again in a few minutes.</p>}

      <div ref={grid} className="panel h-[28rem] overflow-y-auto" aria-busy={status === 'loading'}>
        <div className="sticky top-0 z-10 grid border-b border-line bg-panel" style={columns}>
          <span />
          {days.map((day) => {
            const due = hideDue ? [] : items.filter((i) => i.due_date === day)
            return (
              <div key={day} data-head={day} className="min-w-0 space-y-1 border-l border-line p-1 pb-1.5">
                <p className="py-1 text-center text-xs text-muted">
                  {weekday.format(new Date(day + 'T00:00:00Z'))}
                  <span className={`mx-auto mt-0.5 flex size-8 items-center justify-center rounded-full text-base font-medium ${day === today ? 'bg-accent text-white' : 'text-text'}`}>{Number(day.slice(8))}</span>
                </p>
                {due.map((i) => (
                  <Link key={i.id} to={`/item/${i.id}`} title={`Due: ${i.name}`}
                    className="block truncate rounded border border-accent-hover px-1.5 py-0.5 text-xs text-accent-text hover:bg-raised">Due: {i.name}</Link>
                ))}
                {eventsOn(events, day).allDay.map((e) => (
                  <button key={e.id} title={e.title} onClick={() => setOpen({ event: e, day })}
                    className="block w-full truncate rounded bg-accent px-1.5 py-0.5 text-left text-xs text-white hover:bg-accent-hover">{e.title}</button>
                ))}
              </div>
            )
          })}
        </div>

        <div className="relative grid" style={columns}>
          <div>{HOURS.map((h) => (
            <p key={h} style={{ height: HOUR }} className="relative pr-2 text-right text-xs text-muted"><span className="relative -top-2">{h > 0 && hourName(h)}</span></p>
          ))}</div>
          {days.map((day) => (
            <div key={day} data-column={day} className="relative min-w-0 border-l border-line">
              {HOURS.map((h) => <div key={h} style={{ height: HOUR }} className={h > 0 ? 'border-t border-line' : ''} />)}
              {layOut(eventsOn(events, day).timed, day).map((b) => (
                <button key={b.event.id} title={b.event.title} onClick={() => setOpen({ event: b.event, day })}
                  className="absolute flex flex-col justify-start overflow-hidden rounded border border-bg bg-[#43257c] px-1.5 py-0.5 text-left text-xs leading-4 hover:bg-accent"
                  style={{ top: b.top / 60 * HOUR, height: b.length / 60 * HOUR, left: `${b.column / b.columns * 100}%`, width: `${100 / b.columns}%` }}>
                  <span className={`w-full shrink-0 font-medium ${b.length >= 60 ? 'break-words' : 'truncate'}`}>{b.event.title}</span>
                  {b.length >= 45 && <span className="w-full truncate opacity-80">{formatWhen(b.event)}</span>}
                </button>
              ))}
              {day === today && <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 h-0.5 bg-danger" style={{ top: (hour + minute / 60) * HOUR }} />}
            </div>
          ))}
        </div>
      </div>

      {open && <EventDetails {...open} today={today} onClose={() => setOpen(null)} />}
    </section>
  )
})

/** Shows or hides one kind of thing on the calendar. The swatch matches how it looks there. */
function Show({ name, swatch, on, onChange }: { name: string; swatch: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <button aria-pressed={on} title={on ? `Hide ${name}` : `Show ${name}`} onClick={() => onChange(!on)}
      className={`inline-flex min-h-8 items-center gap-2 rounded-full border border-line px-3 text-xs hover:bg-raised ${on ? 'text-text' : 'text-muted line-through opacity-70'}`}>
      <span className={`size-2.5 rounded-[3px] border ${on ? swatch : 'border-muted'}`} />{name}
    </button>
  )
}
