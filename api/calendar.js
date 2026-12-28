// The only server code. It reads the private Google Calendar link, which has
// to stay secret, and answers only when the request comes from a signed-in account.
import { eventsBetween } from '../server/ics.js'

const MOST_DAYS = 45
const KEEP_MS = 60_000
let kept = null // The last download, so flipping between weeks is quick.

const reply = (body, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } })

async function signedIn(request) {
  const token = request.headers.get('authorization')
  if (!token?.startsWith('Bearer ')) return false
  const { VITE_SUPABASE_URL: url, VITE_SUPABASE_PUBLISHABLE_KEY: apikey } = process.env
  const answer = await fetch(`${url}/auth/v1/user`, { headers: { apikey, authorization: token }, signal: AbortSignal.timeout(8000) })
  return answer.ok
}

async function download(link) {
  if (kept?.link === link && Date.now() - kept.at < KEEP_MS) return kept.text
  const answer = await fetch(link, { signal: AbortSignal.timeout(8000) })
  const text = answer.ok ? await answer.text() : ''
  if (!text.startsWith('BEGIN:VCALENDAR')) throw new Error(`Google answered ${answer.status}`)
  kept = { link, at: Date.now(), text }
  return text
}

export async function GET(request) {
  try {
    if (!(await signedIn(request))) return reply({ error: 'Sign in first.' }, 401)
  } catch {
    return reply({ error: "Couldn't check the sign-in." }, 502)
  }

  const params = new URL(request.url, 'http://localhost').searchParams
  const [from, to] = [params.get('from') ?? '', params.get('to') ?? '']
  const days = (Date.parse(to) - Date.parse(from)) / 86_400_000
  if (![from, to].every((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)) || !(days >= 0 && days <= MOST_DAYS)) return reply({ error: 'Bad dates.' }, 400)

  const link = process.env.GOOGLE_CALENDAR_ICS_URL?.trim()
  if (!link) return reply({ connected: false, events: [] })
  try {
    if (!link.startsWith('https://calendar.google.com/calendar/ical/')) throw new Error('The link is not a Google Calendar iCal address')
    return reply({ connected: true, events: eventsBetween(await download(link), from, to) })
  } catch (error) {
    // Never log the link itself. Anyone who has it can read the calendar.
    console.error('Calendar failed:', error.message.replaceAll(link, '(link)'))
    return reply({ error: "Couldn't read the calendar." }, 502)
  }
}
