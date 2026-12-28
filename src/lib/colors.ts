import type { Section } from './types'

// Checked for contrast on the panel color and for color blindness between
// neighbors in this order. Keep the order if these ever change.
const COLORS = [
  '#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#9887ef', '#eb6263',
  '#1f6fd0', '#b8501a', '#00806a', '#a06a00',
]

export const UNLOGGED_COLOR = '#4a4459'

/** Sections in the order they were made, each with a color that never changes. */
export function sectionColors(sections: Record<string, Section>): Map<string, string> {
  const oldestFirst = Object.values(sections).sort((a, b) =>
    Date.parse(a.created_at) - Date.parse(b.created_at) || a.id.localeCompare(b.id))
  return new Map(oldestFirst.map((s, i) => [s.id, COLORS[i % COLORS.length]]))
}

/** Calendar steps, dark to bright. Each applies from this many hours up. */
export const CALENDAR_STEPS = [
  { from: 0, color: '#3d2a66', label: 'Under 1h' },
  { from: 1, color: '#5a34a8', label: '1 to 2h' },
  { from: 2, color: '#7c3aed', label: '2 to 4h' },
  { from: 4, color: '#a27dfb', label: '4 to 6h' },
  { from: 6, color: '#d6c6ff', label: '6h or more' },
]
export const CALENDAR_EMPTY = '#25202f'

export function calendarColor(ms: number): string {
  if (ms <= 0) return CALENDAR_EMPTY
  return CALENDAR_STEPS.findLast((step) => ms / 3_600_000 >= step.from)!.color
}
