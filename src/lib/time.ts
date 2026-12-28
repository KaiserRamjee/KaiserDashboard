// All dates and times in the app are Eastern, whatever the device is set to.
export const TZ = 'America/New_York'

const MINUTE = 60_000
const HOUR = 60 * MINUTE

const partsFormat = new Intl.DateTimeFormat('en-US', {
  timeZone: TZ, hourCycle: 'h23',
  year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
})

function parts(ms: number) {
  const p: Record<string, string> = {}
  for (const { type, value } of partsFormat.formatToParts(ms)) p[type] = value
  return p
}

/** The Eastern calendar day, as YYYY-MM-DD. */
export function dayOf(ms: number): string {
  const p = parts(ms)
  return `${p.year}-${p.month}-${p.day}`
}

/** The value for a datetime-local input, in Eastern time. */
export function toInput(ms: number): string {
  const p = parts(ms)
  return `${dayOf(ms)}T${p.hour}:${p.minute}`
}

/** Eastern minus UTC, in ms, at a moment. */
function offsetAt(ms: number): number {
  const p = parts(ms)
  const wall = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second)
  return wall - Math.floor(ms / 1000) * 1000
}

/** Reads YYYY-MM-DDTHH:mm as Eastern time. Returns null if it isn't complete. */
export function fromInput(value: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value)) return null
  const wall = Date.parse(value.slice(0, 16) + ':00Z')
  if (Number.isNaN(wall)) return null
  // Offsets a day either side cover any clock change. In fall, when an hour
  // repeats, this picks the first one. In spring, a skipped time moves forward.
  const before = offsetAt(wall - 24 * HOUR)
  const after = offsetAt(wall + 24 * HOUR)
  for (const offset of [before, after]) {
    if (offsetAt(wall - offset) === offset) return wall - offset
  }
  return wall - before
}

export function addDays(day: string, n: number): string {
  const d = new Date(day + 'T00:00:00Z')
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

/** The moment an Eastern day starts. */
export const dayStart = (day: string) => fromInput(day + 'T00:00')!

export type Span = { started_at: string; ended_at: string | null }

/** Length of a session. A running one counts up to now. */
export function duration(s: Span, now: number): number {
  return Math.max(0, (s.ended_at ? Date.parse(s.ended_at) : now) - Date.parse(s.started_at))
}

/** How much of a session falls on one Eastern day. This is what splits at midnight. */
export function durationOnDay(s: Span, day: string, now: number): number {
  const start = Math.max(Date.parse(s.started_at), dayStart(day))
  const end = Math.min(s.ended_at ? Date.parse(s.ended_at) : now, dayStart(addDays(day, 1)))
  return Math.max(0, end - start)
}

/** 5400000 -> "1h 30m" */
export function formatDuration(ms: number): string {
  const total = Math.floor(ms / MINUTE)
  const h = Math.floor(total / 60)
  const m = total % 60
  if (!h) return `${m}m`
  return m ? `${h}h ${m}m` : `${h}h`
}

/** 5400000 -> "1:30:00" */
export function formatClock(ms: number): string {
  const s = Math.floor(ms / 1000)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${Math.floor(s / 3600)}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}`
}

const timeFormat = new Intl.DateTimeFormat('en-US', { timeZone: TZ, hour: 'numeric', minute: '2-digit' })
export const formatTime = (ms: number) => timeFormat.format(ms)

const dayFormat = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric' })
const dayYearFormat = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric' })
/** "20:00" -> "8:00 PM" */
export function formatTimeOfDay(time: string): string {
  const [h, m] = time.split(':')
  return `${Number(h) % 12 || 12}:${m} ${Number(h) < 12 ? 'AM' : 'PM'}`
}

const shortFormat = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' })
const monthFormat = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'long', year: 'numeric' })
/** "Dec 28" */
export const formatShortDay = (day: string) => shortFormat.format(new Date(day + 'T00:00:00Z'))
/** "December 2026" */
export const formatMonth = (day: string) => monthFormat.format(new Date(day + 'T00:00:00Z'))

/** Like formatDay, but fits after other words: "Due tomorrow". */
export function formatDayInline(day: string, today: string): string {
  const text = formatDay(day, today)
  return ['Today', 'Yesterday', 'Tomorrow'].includes(text) ? text.toLowerCase() : text
}

export function formatDay(day: string, today: string): string {
  if (day === today) return 'Today'
  if (day === addDays(today, -1)) return 'Yesterday'
  if (day === addDays(today, 1)) return 'Tomorrow'
  const sameYear = day.slice(0, 4) === today.slice(0, 4)
  return (sameYear ? dayFormat : dayYearFormat).format(new Date(day + 'T00:00:00Z'))
}
