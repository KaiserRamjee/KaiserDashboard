import { describe, expect, it } from 'vitest'
import { addDays, dayOf, dayStart, duration, durationOnDay, formatClock, formatDay, formatDuration, fromInput, toInput } from '../src/lib/time'

const at = (iso: string) => Date.parse(iso)
const H = 3_600_000

describe('Eastern time', () => {
  it('uses the Eastern day, not the UTC day', () => {
    expect(dayOf(at('2026-12-29T04:59:00Z'))).toBe('2026-12-28')
    expect(dayOf(at('2026-12-29T05:00:00Z'))).toBe('2026-12-29')
  })
  it('round-trips in winter and summer', () => {
    expect(fromInput('2026-01-15T09:30')).toBe(at('2026-01-15T14:30:00Z'))
    expect(fromInput('2026-07-15T09:30')).toBe(at('2026-07-15T13:30:00Z'))
    for (const v of ['2026-01-15T00:00', '2026-07-15T23:59', '2026-03-08T03:00', '2026-11-01T00:30'])
      expect(toInput(fromInput(v)!)).toBe(v)
  })
  it('handles clock changes', () => {
    expect(fromInput('2026-11-01T01:30')).toBe(at('2026-11-01T05:30:00Z'))
    expect(toInput(fromInput('2026-03-08T02:30')!)).toBe('2026-03-08T03:30')
    expect(dayStart('2026-03-09') - dayStart('2026-03-08')).toBe(23 * H)
    expect(dayStart('2026-11-02') - dayStart('2026-11-01')).toBe(25 * H)
  })
  it('rejects incomplete input', () => {
    expect(fromInput('')).toBeNull()
    expect(fromInput('2026-13-40T10:00')).toBeNull()
  })
  it('adds days across months and years', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
  })
})

describe('durations', () => {
  const late = { started_at: '2026-12-29T03:00:00Z', ended_at: '2026-12-29T07:00:00Z' } // 10pm to 2am
  it('splits at Eastern midnight', () => {
    expect(durationOnDay(late, '2026-12-28', 0)).toBe(2 * H)
    expect(durationOnDay(late, '2026-12-29', 0)).toBe(2 * H)
    expect(durationOnDay(late, '2026-12-30', 0)).toBe(0)
  })
  it('counts a running session up to now, never below zero', () => {
    const running = { started_at: '2026-12-29T03:00:00Z', ended_at: null }
    expect(duration(running, at('2026-12-29T04:00:00Z'))).toBe(H)
    expect(duration(running, at('2026-12-29T02:59:00Z'))).toBe(0)
  })
  it('formats', () => {
    expect(formatDuration(1.5 * H)).toBe('1h 30m')
    expect(formatDuration(2 * H)).toBe('2h')
    expect(formatDuration(59_999)).toBe('0m')
    expect(formatClock(100 * H + 61_000)).toBe('100:01:01')
    expect(formatDay('2026-12-29', '2026-12-28')).toBe('Tomorrow')
    expect(formatDay('2027-01-04', '2026-12-28')).toBe('Jan 4, 2027')
  })
})
