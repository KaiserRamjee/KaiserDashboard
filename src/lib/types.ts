type Row = { id: string; created_at: string; updated_at: string }

export type Link = { label: string; url: string }

export type Section = Row & { name: string; sort_order: number; archived_at: string | null }

export type Subsection = Row & { section_id: string; name: string; sort_order: number; archived_at: string | null }

export type Item = Row & {
  section_id: string
  /** Null means directly in the section. */
  subsection_id: string | null
  name: string
  notes: string
  links: Link[]
  due_date: string | null
  sort_order: number
  archived_at: string | null
  /** The hidden item that holds time logged on its section or subsection itself. */
  general: boolean
}

export type Subtask = Row & { item_id: string; name: string; done: boolean; sort_order: number }

/** A session with no ended_at is the running stopwatch. */
export type Session = Row & {
  item_id: string
  subtask_id: string | null
  started_at: string
  ended_at: string | null
  note: string
  /** Null is the plain stopwatch. 'break' means it ended in a break that's still going. */
  pomodoro: 'focus' | 'break' | null
}

/** 'sum' adds every entry up. 'latest' shows the newest one. */
export type StatMode = 'sum' | 'latest'

export type StatDefinition = Row & { item_id: string; name: string; unit: string; mode: StatMode }

/** One value for one stat in one session. */
export type StatEntry = Row & { item_id: string; stat_id: string; session_id: string; value: number }

/** Wake and sleep are Eastern times like 08:00:00. */
export type Settings = Row & { wake: string; sleep: string; focus_minutes: number; break_minutes: number }
export type DayOverride = Row & { day: string; wake: string; sleep: string }

export type Tables = {
  sections: Section
  subsections: Subsection
  items: Item
  subtasks: Subtask
  sessions: Session
  stat_definitions: StatDefinition
  stat_entries: StatEntry
  settings: Settings
  day_overrides: DayOverride
}
export type TableName = keyof Tables
