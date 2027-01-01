import type { Item, Section, Subsection } from './types'

export type Place = Pick<Item, 'section_id' | 'subsection_id'>
type Places = { sections: Record<string, Section>; subsections: Record<string, Subsection> }

/** Where an item lives, like "Math › Linear Algebra". */
export function placeName(data: Places, item?: Place): string {
  if (!item) return ''
  const section = data.sections[item.section_id]?.name ?? ''
  const subsection = item.subsection_id && data.subsections[item.subsection_id]?.name
  return subsection ? `${section} › ${subsection}` : section
}

/** An item's name, which for general time also says where it is. */
export const itemName = (data: Places, item?: Item) => (item?.general ? `General · ${placeName(data, item)}` : item?.name ?? '')

/**
 * What to start or log general time on: the place's hidden item, or a stand-in
 * like "general/section/subsection" when it doesn't have one yet.
 */
export function generalKey(items: Record<string, Item>, place: Place): string {
  return Object.values(items).find((i) => i.general && i.section_id === place.section_id && i.subsection_id === place.subsection_id)?.id
    ?? `general/${place.section_id}/${place.subsection_id ?? ''}`
}

/** The place a stand-in is for. Null for an ordinary item id. */
export function parseGeneralKey(key: string): Place | null {
  const [kind, section_id, subsection] = key.split('/')
  return kind === 'general' && section_id ? { section_id, subsection_id: subsection || null } : null
}

/** Swaps a stand-in for the hidden item, if it's been made by now. */
export function resolveKey(items: Record<string, Item>, key: string): string {
  const place = parseGeneralKey(key)
  return place ? generalKey(items, place) : key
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
