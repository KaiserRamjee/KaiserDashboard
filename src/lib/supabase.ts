import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined

export const configured = Boolean(url && key)

// The publishable key is meant to be seen by browsers. Row Level Security in
// the database is what protects the data. Never put a secret key here.
export const supabase = createClient(url || 'http://localhost', key || 'missing')
