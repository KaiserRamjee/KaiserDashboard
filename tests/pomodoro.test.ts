import { describe, expect, it } from 'vitest'
import { clockFor, currentSession } from '../src/lib/pomodoro'
import type { Session } from '../src/lib/types'

const T = Date.parse('2027-01-01T15:00:00Z')
const at = (seconds: number) => T + seconds * 1000
const session = (over: Partial<Session> = {}): Session => ({
  id: 'a', item_id: 'i', subtask_id: null, note: '', created_at: '', updated_at: '',
  started_at: new Date(T).toISOString(), ended_at: null, pomodoro: 'focus', ...over,
})
const resting = session({ started_at: new Date(at(-1800)).toISOString(), ended_at: new Date(T).toISOString(), pomodoro: 'break' })
const lengths = { focus: 25, rest: 5 }
const text = (s: Session, seconds: number, l = lengths) => clockFor(s, l, at(seconds)).text

describe('pomodoro clock', () => {
  it('counts down, then keeps going past zero', () => {
    expect(text(session(), 0)).toBe('25:00')
    expect(text(session(), 1)).toBe('24:59')
    expect(text(session(), 1500)).toBe('0:00')
    expect(text(session(), 1501)).toBe('+0:01')
    expect(clockFor(session(), lengths, at(1500)).over).toBe(false)
    expect(clockFor(session(), lengths, at(1501))).toMatchObject({ over: true, part: 1 })
  })
  it('counts a break from when work stopped', () => {
    expect(text(resting, 60)).toBe('4:00')
    expect(text(resting, 360)).toBe('+1:00')
  })
  it('shows hours when there are any', () => {
    expect(text(session(), 0, { focus: 90, rest: 5 })).toBe('1:30:00')
    expect(text(session(), 1500 + 3661)).toBe('+1:01:01')
  })
  it('leaves the plain stopwatch counting up', () => {
    expect(clockFor(session({ pomodoro: null }), lengths, at(61))).toEqual({ text: '0:01:01', over: false, part: null })
  })
})

describe('what the stopwatch shows', () => {
  it('prefers running work to a break', () => {
    expect(currentSession([resting, session({ id: 'b' })], at(1))!.id).toBe('b')
    expect(currentSession([resting], at(1))).toBe(resting)
  })
  it('shows nothing once stopped, or after a break left for hours', () => {
    expect(currentSession([session({ ended_at: new Date(T).toISOString() })], at(1))).toBeNull()
    expect(currentSession([resting], at(3 * 3600))).toBeNull()
  })
})
