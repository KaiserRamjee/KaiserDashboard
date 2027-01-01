import { useEffect, useState } from 'react'
import { itemName } from './places'
import { supabase } from './supabase'
import { addDays, dayOf, formatShortDay, formatTime, toInput } from './time'
import type { Item, Section, Session, Subsection } from './types'

/** One Google Calendar event. All-day ones have days for times, and end the day after their last. */
export type CalendarEvent = { id: string; title: string; location: string; allDay: boolean; start: string; end: string }
/** A logged session, drawn on the calendar like an event. */
export type LoggedEvent = CalendarEvent & { sectionId: string }

type Answer = { connected: boolean; events: CalendarEvent[] }
type State = { status: 'loading' | 'ready' | 'off' | 'failed'; events: CalendarEvent[] }

const REFRESH = 5 * 60_000
// What was loaded before, so going back to a week shows it right away.
const seen = new Map<string, Answer>()

async function load(from: string, to: string): Promise<Answer> {
  const { data } = await supabase.auth.getSession()
  const answer = await fetch(`/api/calendar?from=${from}&to=${to}`, { headers: { authorization: `Bearer ${data.session?.access_token}` } })
  if (!answer.ok) throw new Error(`Calendar answered ${answer.status}`)
  return answer.json()
}

/** Google Calendar events from one day to another. Refreshes every few minutes and when the tab is reopened. */
export function useEvents(from: string, to: string): State {
  const key = `${from} ${to}`
  const [failed, setFailed] = useState('')
  const [, redraw] = useState(0)

  useEffect(() => {
    let left = false
    const refresh = () => load(from, to).then(
      (answer) => { seen.set(key, answer); if (!left) { setFailed(''); redraw((n) => n + 1) } },
      () => { if (!left) setFailed(key) },
    )
    const onVisible = () => { if (document.visibilityState === 'visible') refresh() }
    refresh()
    const timer = setInterval(onVisible, REFRESH)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      left = true
      clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [from, to, key])

  const answer = seen.get(key)
  // After a failed refresh, what was already loaded is still worth showing.
  if (answer) return { status: answer.connected ? 'ready' : 'off', events: answer.events }
  return { status: failed === key ? 'failed' : 'loading', events: [] }
}

const DAY = 24 * 60
const ms = (e: CalendarEvent) => ({ start: Date.parse(e.start), end: Date.parse(e.end) })
/** Like Google, a timed event of a day or longer goes with the all-day ones. */
const isLong = (e: CalendarEvent) => e.allDay || ms(e).end - ms(e).start >= DAY * 60_000

/** The first and last day an event is on. Ending at midnight doesn't count as the next day. */
function daysOf(e: CalendarEvent): [string, string] {
  if (e.allDay) return [e.start, e.end > e.start ? addDays(e.end, -1) : e.start]
  const { start, end } = ms(e)
  return [dayOf(start), dayOf(Math.max(start, end - 1))]
}

export function eventsOn(events: CalendarEvent[], day: string) {
  const here = events.filter((e) => { const [first, last] = daysOf(e); return first <= day && day <= last })
  return { allDay: here.filter(isLong), timed: here.filter((e) => !isLong(e)) }
}

type Names = { items: Record<string, Item>; sections: Record<string, Section>; subsections: Record<string, Subsection> }

/** Logged sessions that touch a stretch of time. A running one ends now. */
export function loggedEvents(sessions: Session[], data: Names, from: number, to: number, now: number): LoggedEvent[] {
  return sessions.flatMap((s) => {
    const item = data.items[s.item_id]
    const start = Date.parse(s.started_at)
    const end = Math.max(start, s.ended_at ? Date.parse(s.ended_at) : now)
    if (!item || start >= to || end < from) return []
    return [{ id: s.id, title: itemName(data, item), location: '', allDay: false, start: s.started_at, end: new Date(end).toISOString(), sectionId: item.section_id }]
  })
}

export type Block<E extends CalendarEvent = CalendarEvent> = { event: E; top: number; length: number; column: number; columns: number }

/** Places a day's timed events, in minutes from midnight. Ones that overlap share the width. */
export function layOut<E extends CalendarEvent>(events: E[], day: string): Block<E>[] {
  const minutes = (at: number) => {
    const [d, time] = toInput(at).split('T')
    return d < day ? 0 : d > day ? DAY : Number(time.slice(0, 2)) * 60 + Number(time.slice(3))
  }
  const blocks = events.map((event) => {
    const { start, end } = ms(event)
    // Tall enough to read. Logged time can be shorter, since there may be a lot of it.
    const shortest = 'sectionId' in event ? 20 : 30
    const top = Math.min(minutes(start), DAY - shortest)
    return { event, top, length: Math.max(shortest, minutes(end) - top), column: 0, columns: 1 }
  }).sort((a, b) => a.top - b.top || b.length - a.length)

  // A group is a run of events that touch, one after another.
  let group: Block<E>[] = []
  let groupEnd = 0
  const finish = () => { const columns = Math.max(0, ...group.map((b) => b.column)) + 1; for (const b of group) b.columns = columns }
  for (const b of blocks) {
    if (b.top >= groupEnd) { finish(); group = []; groupEnd = 0 }
    const busy = new Set(group.filter((o) => o.top + o.length > b.top).map((o) => o.column))
    while (busy.has(b.column)) b.column++
    group.push(b)
    groupEnd = Math.max(groupEnd, b.top + b.length)
  }
  finish()
  return blocks
}

/** "3:00 PM to 4:30 PM", "All day", or with days when it covers more than one. */
export function formatWhen(e: CalendarEvent): string {
  const [first, last] = daysOf(e)
  if (e.allDay) return first === last ? 'All day' : `${formatShortDay(first)} to ${formatShortDay(last)}`
  const { start, end } = ms(e)
  if (end <= start) return formatTime(start)
  if (first === last) return `${formatTime(start)} to ${formatTime(end)}`
  return `${formatShortDay(first)}, ${formatTime(start)} to ${formatShortDay(last)}, ${formatTime(end)}`
}
