import type { Item, Section, Subsection } from './types'

type Places = { sections: Record<string, Section>; subsections: Record<string, Subsection> }

/** Where an item lives, like "Math › Linear Algebra". */
export function placeName(data: Places, item?: Pick<Item, 'section_id' | 'subsection_id'>): string {
  if (!item) return ''
  const section = data.sections[item.section_id]?.name ?? ''
  const subsection = item.subsection_id && data.subsections[item.subsection_id]?.name
  return subsection ? `${section} › ${subsection}` : section
}

/** When an item was archived, by itself or along with what it's in. Null if it's active. */
export function archivedAt(data: Places, item: Item): string | null {
  return item.archived_at
    ?? (item.subsection_id ? data.subsections[item.subsection_id]?.archived_at : null)
    ?? data.sections[item.section_id]?.archived_at
    ?? null
}

type Ordered = { sort_order: number; created_at: string }
export const byOrder = (a: Ordered, b: Ordered) =>
  a.sort_order - b.sort_order || Date.parse(a.created_at) - Date.parse(b.created_at)

/** The position for something added to the end of a list. */
export const endOf = (list: Ordered[]) => Math.max(0, ...list.map((x) => x.sort_order)) + 1
