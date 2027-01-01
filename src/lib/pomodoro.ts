import { duration, formatClock } from './time'
import type { Session } from './types'

/** Minutes of work and of break. */
export type Lengths = { focus: number; rest: number }
export const USUAL_LENGTHS: Lengths = { focus: 25, rest: 5 }

/** A break nobody came back from stops showing after this long. */
const BREAK_LIMIT = 3 * 60 * 60_000

export const onBreak = (s: Session) => s.pomodoro === 'break' && s.ended_at !== null

/** What the stopwatch is showing: the running session, or the one a break is being taken from. */
export function currentSession(sessions: Session[], now: number): Session | null {
  return sessions.find((s) => !s.ended_at)
    ?? sessions.find((s) => onBreak(s) && now - Date.parse(s.ended_at!) < BREAK_LIMIT)
    ?? null
}

/**
 * The clock for a session. The plain stopwatch counts up. Pomodoro work and
 * breaks count down, then keep going past zero with a plus sign.
 */
export function clockFor(s: Session, lengths: Lengths, now: number): { text: string; over: boolean; part: number | null } {
  if (!s.pomodoro) return { text: formatClock(duration(s, now)), over: false, part: null }
  const planned = (onBreak(s) ? lengths.rest : lengths.focus) * 60
  const passed = Math.floor((onBreak(s) ? Math.max(0, now - Date.parse(s.ended_at!)) : duration(s, now)) / 1000)
  const left = Math.abs(planned - passed)
  const text = left >= 3600 ? formatClock(left * 1000) : `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`
  const over = passed > planned
  return { text: over ? `+${text}` : text, over, part: Math.min(1, passed / planned) }
}
