import { expect, it } from 'vitest'
import { formatStat, statValues } from '../src/lib/stats'

const session = (id: string, started_at: string) => ({ [id]: { id, started_at } }) as any
const entry = (id: string, stat_id: string, session_id: string, value: number) => ({ [id]: { id, stat_id, session_id, value } }) as any
const sessions = { ...session('new', '2026-02-01T00:00:00Z'), ...session('old', '2026-01-01T00:00:00Z') }

it('adds up, or takes the value from the most recent session', () => {
  const definitions = { pages: { id: 'pages', mode: 'sum' }, weight: { id: 'weight', mode: 'latest' }, none: { id: 'none', mode: 'sum' } } as any
  // The older session's entry comes last, as if it was filled in afterwards.
  const entries = {
    ...entry('1', 'pages', 'new', 20), ...entry('2', 'pages', 'old', 12.5),
    ...entry('3', 'weight', 'new', 185), ...entry('4', 'weight', 'old', 175),
    ...entry('5', 'pages', 'deleted', 99),
  }
  expect(statValues(definitions, entries, sessions)).toEqual({ pages: 32.5, weight: 185 })
})

it('formats', () => {
  expect(formatStat(1234.5, 'pages')).toBe('1,234.5 pages')
  expect(formatStat(0.1 + 0.2, '')).toBe('0.3')
})
