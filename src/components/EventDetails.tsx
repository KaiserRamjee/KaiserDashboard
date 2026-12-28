import { formatWhen, type CalendarEvent } from '../lib/events'
import { cleanUrl } from '../lib/links'
import { formatDay } from '../lib/time'
import { Dialog } from './ui'

/** One event in full, since titles get cut off in the week view. */
export function EventDetails({ event, day, today, onClose }: { event: CalendarEvent; day: string; today: string; onClose: () => void }) {
  const link = /^https?:\/\/\S+$/.test(event.location) ? cleanUrl(event.location) : null
  return (
    <Dialog title={event.title} onClose={onClose}>
      <p>{formatDay(day, today)}</p>
      <p className="text-muted">{formatWhen(event)}</p>
      {event.location && (
        <p className="mt-3 text-sm break-words">
          {link ? <a href={link} target="_blank" rel="noreferrer" className="text-accent-text hover:underline">{event.location}</a> : event.location}
        </p>
      )}
      <p className="mt-4 text-sm text-muted">To change it, use Google Calendar.</p>
    </Dialog>
  )
}
