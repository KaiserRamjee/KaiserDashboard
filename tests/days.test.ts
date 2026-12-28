import { describe, expect, it } from 'vitest'
import { awakeOn, logByDay, rangeDays, summarize, USUAL_HOURS, type Hours } from '../src/lib/days'
import { fromInput } from '../src/lib/time'

const H = 3_600_000
const at = (text: string) => fromInput(text)!
const LATER = at('2027-06-01T00:00')
const usual = () => USUAL_HOURS
const withDay = (day: string, hours: Hours) => (d: string) => (d === day ? hours : USUAL_HOURS)
const items = { a: { section_id: 'math' }, b: { section_id: 'books' }, c: { section_id: 'math', subsection_id: 'algebra' } } as any
const session = (item_id: string, from: string, to: string | null) =>
  ({ item_id, started_at: new Date(at(from)).toISOString(), ended_at: to && new Date(at(to)).toISOString() }) as any
const day = (log: any, d: string, hours = usual as (d: string) => Hours, now = LATER) => summarize(log, d, d, hours, now)

describe('time awake', () => {
  it('is 14 hours by default', () => expect(awakeOn('2026-12-28', usual, LATER)).toBe(14 * H))
  it('only counts today up to now', () => {
    expect(awakeOn('2026-12-28', usual, at('2026-12-28T10:00'))).toBe(2 * H)
    expect(awakeOn('2026-12-28', usual, at('2026-12-28T06:00'))).toBe(0)
    expect(awakeOn('2026-12-29', usual, at('2026-12-28T10:00'))).toBe(0)
  })
  it('gives time after midnight to the next day', () => {
    const late = withDay('2026-12-28', { wake: '08:00', sleep: '01:00' })
    expect(awakeOn('2026-12-28', late, LATER)).toBe(16 * H)
    expect(awakeOn('2026-12-29', late, LATER)).toBe(15 * H)
  })
  it('treats midnight as the end of the day', () => {
    const late = withDay('2026-12-28', { wake: '08:00', sleep: '00:00' })
    expect(awakeOn('2026-12-28', late, LATER)).toBe(16 * H)
    expect(awakeOn('2026-12-29', late, LATER)).toBe(14 * H)
  })
  it("doesn't count an all-nighter twice", () => {
    const late = withDay('2026-12-28', { wake: '08:00', sleep: '07:59' })
    const early = (d: string) => (d === '2026-12-29' ? { wake: '06:00', sleep: '22:00' } : late(d))
    expect(awakeOn('2026-12-29', early, LATER)).toBe(22 * H)
  })
  it('handles clock changes', () => {
    const night = () => ({ wake: '00:00', sleep: '12:00' })
    expect(awakeOn('2026-03-08', night, LATER)).toBe(11 * H)
    expect(awakeOn('2026-11-01', night, LATER)).toBe(13 * H)
  })
})

describe('unlogged time', () => {
  it('subtracts work outside the day hours too', () => {
    const log = logByDay([session('a', '2026-12-28T23:00', '2026-12-29T00:00')], items, LATER)
    expect(day(log, '2026-12-28')).toMatchObject({ logged: H, unlogged: 13 * H })
  })
  it('never goes below zero, and one long day cannot cancel out another', () => {
    const log = logByDay([session('a', '2026-12-28T00:00', '2026-12-28T20:00')], items, LATER)
    expect(day(log, '2026-12-28').unlogged).toBe(0)
    expect(summarize(log, '2026-12-28', '2026-12-29', usual, LATER).unlogged).toBe(14 * H)
  })
  it('splits sessions at midnight, by section', () => {
    const log = logByDay([session('a', '2026-12-28T22:00', '2026-12-29T01:00'), session('b', '2026-12-29T09:00', '2026-12-29T10:00')], items, LATER)
    expect([...day(log, '2026-12-28').groups]).toEqual([['math', 2 * H]])
    expect([...day(log, '2026-12-29').groups]).toEqual([['math', H], ['books', H]])
  })
  it('keeps a subsection separate from its section', () => {
    const log = logByDay([session('a', '2026-12-28T09:00', '2026-12-28T10:00'), session('c', '2026-12-28T10:00', '2026-12-28T12:00')], items, LATER)
    expect([...day(log, '2026-12-28').groups]).toEqual([['math', H], ['algebra', 2 * H]])
  })
  it('counts a running session, and today only up to now', () => {
    const now = at('2026-12-28T12:00')
    const log = logByDay([session('a', '2026-12-28T11:00', null)], items, now)
    expect(day(log, '2026-12-28', usual, now)).toMatchObject({ logged: H, unlogged: 3 * H })
  })
  it('starts from the first logged day', () => {
    const log = logByDay([session('a', '2026-12-28T10:00', '2026-12-28T11:00')], items, LATER)
    expect(summarize(log, '2026-12-01', '2026-12-28', usual, LATER).unlogged).toBe(13 * H)
    expect(summarize(new Map(), '2026-12-01', '2026-12-28', usual, LATER).unlogged).toBe(0)
  })
})

it('finds the days in a range', () => {
  const r = (range: any, date: string) => rangeDays(range, date, '2026-01-05', '2026-12-28')
  expect(r('week', '2026-12-28')).toEqual(['2026-12-27', '2027-01-02'])
  expect(r('week', '2026-12-27')).toEqual(['2026-12-27', '2027-01-02'])
  expect(r('month', '2026-12-31')).toEqual(['2026-12-01', '2026-12-31'])
  expect(r('month', '2028-02-10')).toEqual(['2028-02-01', '2028-02-29'])
  expect(r('all', '2026-12-28')).toEqual(['2026-01-05', '2026-12-28'])
})
