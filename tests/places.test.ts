import { describe, expect, it } from 'vitest'
import { generalKey, itemName, parseGeneralKey, resolveKey } from '../src/lib/places'

const item = (id: string, subsection_id: string | null, general = true) =>
  ({ id, section_id: 'math', subsection_id, general, name: general ? 'General' : 'Strang' }) as any
const section = { section_id: 'math', subsection_id: null }
const algebra = { section_id: 'math', subsection_id: 'algebra' }

describe('general time', () => {
  it('uses the hidden item where there is one, and a stand-in until then', () => {
    const items = { strang: item('strang', null, false), g: item('g', 'algebra') }
    expect(generalKey(items, algebra)).toBe('g')
    const key = generalKey(items, section)
    expect(parseGeneralKey(key)).toEqual(section)
    expect(parseGeneralKey(generalKey({}, algebra))).toEqual(algebra)
    expect(parseGeneralKey('strang')).toBeNull()
    // Made on another device in the meantime.
    expect(resolveKey({ ...items, h: item('h', null) }, key)).toBe('h')
    expect(resolveKey(items, key)).toBe(key)
    expect(resolveKey(items, 'strang')).toBe('strang')
  })
  it('is named after where it is', () => {
    const data = { sections: { math: { name: 'Math' } }, subsections: { algebra: { name: 'Linear Algebra' } } } as any
    expect(itemName(data, item('g', null))).toBe('General · Math')
    expect(itemName(data, item('g', 'algebra'))).toBe('General · Math › Linear Algebra')
    expect(itemName(data, item('s', null, false))).toBe('Strang')
  })
})
