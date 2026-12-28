type Row = { id: string; created_at: string; updated_at: string }

export type Link = { label: string; url: string }

export type Section = Row & { name: string; sort_order: number; archived_at: string | null }

export type Item = Row & {
  section_id: string
  name: string
  notes: string
  links: Link[]
  due_date: string | null
  sort_order: number
  archived_at: string | null
}

export type Subtask = Row & { item_id: string; name: string; done: boolean; sort_order: number }

/** A session with no ended_at is the running stopwatch. */
export type Session = Row & {
  item_id: string
  subtask_id: string | null
  started_at: string
  ended_at: string | null
  note: string
}

/** 'sum' adds every entry up. 'latest' shows the newest one. */
export type StatMode = 'sum' | 'latest'

export type StatDefinition = Row & { item_id: string; name: string; unit: string; mode: StatMode }

/** One value for one stat in one session. */
export type StatEntry = Row & { item_id: string; stat_id: string; session_id: string; value: number }

export type Tables = {
  sections: Section
  items: Item
  subtasks: Subtask
  sessions: Session
  stat_definitions: StatDefinition
  stat_entries: StatEntry
}
export type TableName = keyof Tables
