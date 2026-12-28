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

export type Tables = { sections: Section; items: Item; subtasks: Subtask; sessions: Session }
export type TableName = keyof Tables
