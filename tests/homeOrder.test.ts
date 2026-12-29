import { expect, it } from 'vitest'
import { readOrder } from '../src/lib/homeOrder'

it('starts with sections, then today\'s sessions', () => {
  expect(readOrder(null).slice(0, 2)).toEqual(['sections', 'sessions'])
})
it('keeps a saved order, even if parts were added or removed since', () => {
  expect(readOrder('year,gone,sections,year')).toEqual(['year', 'sections', 'sessions', 'upcoming', 'calendar', 'due', 'recent'])
})
