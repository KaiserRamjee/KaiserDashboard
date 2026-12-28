import { describe, expect, it } from 'vitest'
import { eventsOn, formatWhen, layOut, type CalendarEvent } from '../src/lib/events'
import { fromInput } from '../src/lib/time'

const iso = (text: string) => new Date(fromInput(text)!).toISOString()
const timed = (title: string, start: string, end: string): CalendarEvent => ({ id: title, title, location: '', allDay: false, start: iso(start), end: iso(end) })
const allDay = (title: string, start: string, end: string): CalendarEvent => ({ id: title, title, location: '', allDay: true, start, end })
const titles = (list: CalendarEvent[]) => list.map((e) => e.title)

describe('which day an event is on', () => {
  const trip = allDay('Trip', '2026-12-27', '2026-12-29')
  const late = timed('Late', '2026-12-28T22:00', '2026-12-29T01:00')
  const midnight = timed('Midnight', '2026-12-28T22:00', '2026-12-29T00:00')
  const long = timed('Long', '2026-12-28T09:00', '2026-12-29T10:00')
  const all = [trip, late, midnight, long]
  it('covers each day, and not the one it ends on', () => {
    expect(titles(eventsOn(all, '2026-12-28').allDay)).toEqual(['Trip', 'Long'])
    expect(titles(eventsOn(all, '2026-12-28').timed)).toEqual(['Late', 'Midnight'])
    expect(titles(eventsOn(all, '2026-12-29').allDay)).toEqual(['Long'])
    expect(titles(eventsOn(all, '2026-12-29').timed)).toEqual(['Late'])
  })
  it('describes when it is', () => {
    expect(formatWhen(trip)).toBe('Dec 27 to Dec 28')
    expect(formatWhen(allDay('Day', '2026-12-28', '2026-12-29'))).toBe('All day')
    expect(formatWhen(midnight)).toBe('10:00 PM to 12:00 AM')
    expect(formatWhen(late)).toBe('Dec 28, 10:00 PM to Dec 29, 1:00 AM')
    expect(formatWhen(timed('Alarm', '2026-12-28T09:00', '2026-12-28T09:00'))).toBe('9:00 AM')
  })
})

describe('placing events', () => {
  const place = (day: string, ...events: CalendarEvent[]) =>
    Object.fromEntries(layOut(events, day).map((b) => [b.event.title, [b.top, b.length, b.column, b.columns]]))
  it('splits at midnight', () => {
    const late = timed('Late', '2026-12-28T22:00', '2026-12-29T01:00')
    expect(place('2026-12-28', late)).toEqual({ Late: [1320, 120, 0, 1] })
    expect(place('2026-12-29', late)).toEqual({ Late: [0, 60, 0, 1] })
  })
  it('shares the width only between events that overlap', () => {
    expect(place('2026-12-28',
      timed('A', '2026-12-28T09:00', '2026-12-28T11:00'), timed('B', '2026-12-28T10:00', '2026-12-28T12:00'),
      timed('C', '2026-12-28T11:00', '2026-12-28T12:00'), timed('D', '2026-12-28T12:00', '2026-12-28T13:00'),
    )).toEqual({ A: [540, 120, 0, 2], B: [600, 120, 1, 2], C: [660, 60, 0, 2], D: [720, 60, 0, 1] })
  })
  it('keeps very short events tall enough to read, even just before midnight', () => {
    expect(place('2026-12-28', timed('Short', '2026-12-28T09:00', '2026-12-28T09:05'), timed('Last', '2026-12-28T23:55', '2026-12-29T00:00')))
      .toEqual({ Short: [540, 30, 0, 1], Last: [1410, 30, 0, 1] })
  })
  it('uses the clock time on the day the clocks change', () => {
    expect(place('2026-03-08', timed('Spring', '2026-03-08T09:00', '2026-03-08T10:00'))).toEqual({ Spring: [540, 60, 0, 1] })
  })
})
