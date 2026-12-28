import { addDays, dayOf, durationOnDay, fromInput } from './time'
import type { Item, Session } from './types'

/** Wake and sleep as HH:mm. A sleep time earlier than the wake time means the next day. */
export type Hours = { wake: string; sleep: string }
export const USUAL_HOURS: Hours = { wake: '06:00', sleep: '22:00' }

export type Range = 'day' | 'week' | 'month' | 'all'

const cache = new Map<string, number>()
/** The moment of an Eastern day and time. Cached, since stats ask for the same ones a lot. */
function moment(day: string, time: string): number {
  const key = `${day}T${time}`
  let ms = cache.get(key)
  if (ms === undefined) cache.set(key, (ms = fromInput(key)!))
  return ms
}

/**
 * Time awake during one calendar day, up to now. Staying up past midnight
 * counts toward the next day, the same way sessions split.
 */
export function awakeOn(day: string, hoursFor: (day: string) => Hours, now: number): number {
  const from = moment(day, '00:00')
  const to = Math.min(moment(addDays(day, 1), '00:00'), now)
  const awake = [addDays(day, -1), day].map((d) => {
    const { wake, sleep } = hoursFor(d)
    const end = moment(sleep > wake ? d : addDays(d, 1), sleep)
    return { start: Math.max(from, moment(d, wake)), end: Math.min(to, end) }
  })
  const length = (s: { start: number; end: number }) => Math.max(0, s.end - s.start)
  // Don't count time twice if last night's bedtime runs past this morning's wake-up.
  const overlap = length({ start: Math.max(awake[0].start, awake[1].start), end: Math.min(awake[0].end, awake[1].end) })
  return length(awake[0]) + length(awake[1]) - overlap
}

/**
 * Time per group for each day that has any. A group is the subsection an item
 * is in, or its section when it isn't in one.
 */
export type Log = Map<string, Map<string, number>>

export function logByDay(sessions: Session[], items: Record<string, Item>, now: number): Log {
  const log: Log = new Map()
  for (const s of sessions) {
    const item = items[s.item_id]
    if (!item) continue
    const group = item.subsection_id ?? item.section_id
    const last = dayOf(s.ended_at ? Date.parse(s.ended_at) : now)
    for (let day = dayOf(Date.parse(s.started_at)); day <= last; day = addDays(day, 1)) {
      const ms = durationOnDay(s, day, now)
      if (!ms) continue
      const groups = log.get(day) ?? new Map<string, number>()
      groups.set(group, (groups.get(group) ?? 0) + ms)
      log.set(day, groups)
    }
  }
  return log
}

export const totalOf = (groups?: Map<string, number>) => {
  let sum = 0
  for (const ms of groups?.values() ?? []) sum += ms
  return sum
}

/** First and last day of a range. Weeks start on Sunday. */
export function rangeDays(range: Range, date: string, first: string, today: string): [string, string] {
  if (range === 'day') return [date, date]
  if (range === 'week') {
    const start = addDays(date, -weekday(date))
    return [start, addDays(start, 6)]
  }
  if (range === 'month') {
    const start = date.slice(0, 8) + '01'
    return [start, addDays(addDays(start, 31).slice(0, 8) + '01', -1)]
  }
  return [first < today ? first : today, today]
}

/** 0 is Sunday. */
export const weekday = (day: string) => new Date(day + 'T00:00:00Z').getUTCDay()

/** Adds up a range: time per group, and unlogged time. */
export function summarize(log: Log, from: string, to: string, hoursFor: (day: string) => Hours, now: number) {
  const groups = new Map<string, number>()
  for (const [day, times] of log) {
    if (day < from || day > to) continue
    for (const [id, ms] of times) groups.set(id, (groups.get(id) ?? 0) + ms)
  }
  // Days before the first logged session aren't unlogged time. Tracking hadn't started.
  const first = firstDay(log)
  const today = dayOf(now)
  let unlogged = 0
  if (first) {
    for (let day = from > first ? from : first; day <= to && day <= today; day = addDays(day, 1)) {
      unlogged += Math.max(0, awakeOn(day, hoursFor, now) - totalOf(log.get(day)))
    }
  }
  return { groups, logged: totalOf(groups), unlogged }
}

export function firstDay(log: Log): string | null {
  let first: string | null = null
  for (const day of log.keys()) if (!first || day < first) first = day
  return first
}
