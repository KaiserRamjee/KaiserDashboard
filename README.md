# KaiserDashboard

A private, single-user dashboard for organizing work and tracking the time spent on it. It runs in any browser, works on a phone, and keeps every open device in sync.

## What it does

Everything is organized in levels, for example **Math > Linear Algebra > Strang > Chapter 1**:

- **Sections** are the broad areas. Add and rename them under **Edit sections**.
- **Subsections** are optional groups inside a section, such as a class or a topic. Add them on the section's page, and rename one by clicking its name on its own page.
- **Items** are the things to work on in a section or subsection. To move one, along with its time, change **Section** on its page. Each has a due date, notes, links, and a list of subtasks.
- **Subtasks** are a checklist inside an item.

To change the order of any of these, drag the dots beside one up or down. Sections always show the dots under **Edit sections**. Items and subsections show them after clicking **Reorder**, and subtasks after clicking **Edit**.

**Home** shows the time logged today, today's and tomorrow's Google Calendar events, a link to every section with its time logged today and how much is left in it (its items plus their unchecked subtasks), the calendar, what's overdue or due in the next two weeks, a start button for the items used most recently, and the purple calendar. Clicking a day on it opens that day in Stats. **Rearrange** puts these in a different order by dragging, and each device remembers its own order.

On a computer, the button at the top of the sidebar shrinks it to a strip of icons. Each section's color in the sidebar is the one it has on the pie chart.

### The stopwatch

Press play on an item or a subtask to start timing it. A bar at the bottom shows the running time on every device.

- Only one stopwatch runs at a time. Starting another stops and saves the current one.
- It runs until it's stopped, even if the tab is closed or the device is off.
- Clicking the time in the bar fills the window with it, along with what's being timed and today's total for that item. The screen stays on while it's showing, where the browser allows it. The button in the corner also hides the browser's own bars, on devices that support it. **Escape** or the X goes back to the page, and the stopwatch keeps running.

#### Pomodoro

**Pomodoro**, in the bar or the big stopwatch, gives the running session a countdown instead: 25 minutes of work and 5 of break to start. Click **25 / 5 min** in the corner of the big stopwatch to change them. On a phone, the button is only in the big stopwatch.

- Nothing happens on its own. At zero the clock keeps counting, with a plus sign, until **Break** or **Stop**. A break does the same until **Start** or **Done**.
- Breaks aren't logged. Each stretch of work is its own session, with all of its time, including any past zero.
- It stays on through breaks and when switching items, until **Stop** or **Done**. Those also ask for the item's stats, and breaks don't.
- A break left for three hours stops showing.

### General time

For something useful that isn't worth its own item, such as a random video, press play next to the name of a section or subsection, or use **Log time** on its page. It counts as **General** time there.

- Stopping it asks what it was. That's saved as the session's note, and it's fine to skip.
- It counts in every total and in Stats, but it isn't an item, so it's never in the item lists or the number left to do. Its sessions are listed on the section's or subsection's page, below the items.
- If it turns into something bigger, make an item and move the session there by changing its **Item**.

### Logging and editing time

Each stretch of logged time is a **session**. Besides the stopwatch, **Log time** on Home or the page of an item, section, or subsection adds one by typing its start and stop. Click any session, on Home or on its item's page, to change its start, stop, total time, item, subtask, stats, or note, or to delete it. Changing the total keeps the start and moves the stop.

All times are Eastern, whatever time zone the device is in. A session that crosses midnight counts toward both days.

### Custom stats

An item can track its own numbers, such as pages read or weight lifted. Each stat has a name, a unit, and a way of counting:

- **Adds up** totals every entry.
- **Latest value** shows the number from the most recent session.

Stopping the stopwatch on an item with stats asks for the new numbers. The time is already saved by then, so it's fine to skip. They can also be filled in or changed later by editing the session. Moving a session to an item with a stat of the same name brings the number along.

### Calendar

**The calendar** on Home shows Google Calendar events next to the due dates and logged time from here, a week at a time, or three days at a time on a phone. Logged time is in its section's color. Click an event for its details, a due date to open that item, or logged time to edit that session. The **Google Calendar**, **Dashboard due dates**, and **Logged time** buttons above it show or hide each kind, and each device remembers the choice.

It only shows events. Adding and changing them happens in Google Calendar, and changes can take a while to show up because Google decides how often it updates the link this reads. Google Tasks aren't included.

### Stats page

**Stats** in the menu shows where the time went.

- **The calendar** has a square for each day of the last year, brighter purple for more hours. Click one to see that day and its sessions. Each section also has one at the bottom of its page for just its own time, subsections included. Clicking a day there opens the whole day in Stats.
- **The pie chart** shows time per section for a day, week, month, or all time, with subsections listed under their section. Weeks start on Sunday. Archived sections still count.
- **Unlogged time** is the time awake minus all logged time. Work outside those hours still counts as logged. It never goes below zero for a day, today only counts up to now, and days before the first logged session don't count.
- **Usual hours** sets the normal wake-up and sleep time, 6am to 10pm to start. Changing it also changes past days that don't have their own hours. **Change hours** on a single day sets different times for just that day.

Going to sleep after midnight counts those hours toward the next day, the same way sessions split.

### Archive

**Archive** on an item, subsection, or section moves it out of the way with its notes, stats, and time. The Archive page can search all of it, and **Restore** puts anything back where it was. Archiving a section or subsection archives everything in it.

To delete an item for good, such as one added by mistake, archive it and then click **Delete** on its page. It asks first, then removes the item with its subtasks, notes, stats, and time. This can't be undone. Sections and subsections can only be archived.

Section and subsection pages also have **Show archived** and **Hide archived** for what's archived there. They start hidden, and each device remembers the choice for each page.

### Export

**Export data** in the menu downloads everything, including the archive, as one JSON file.

### Status

All three planned steps are done:

- [x] **Step 1:** sign-in, sections, items, subtasks, stopwatch, session editing
- [x] **Step 2:** manual logging, custom stats, archive, data export
- [x] **Step 3:** stats page, wake and sleep times, purple calendar

## How it works

```
 Browser (React app) ──── reads and writes ────► Supabase
   any device        ◄─── live changes ────────  database + sign-in
        ▲
        └── app files come from Vercel, which rebuilds on each push to GitHub
```

The browser talks straight to Supabase, and the database decides what is allowed. The only server code is for the calendar.

**The calendar.** `api/calendar.js` runs on Vercel. It checks with Supabase that the request comes from a signed-in account, downloads the calendar from its secret Google link, and sends back only the days being shown (`server/ics.js` reads the file and works out repeating events). The link never reaches the browser, and no events are saved in the database.

**Loading and syncing.** After sign-in, the app loads all the data into memory (`src/lib/store.tsx`). Every change is saved to the database, which then announces it to the other open devices. The app also reloads when a device reconnects or the tab is reopened, so nothing missed while offline stays missing.

**The stopwatch** isn't counting anywhere. Starting it saves a session with a start time and no stop time, and the screen shows the current time minus that start. Pomodoro only changes how that's shown, and a break is counted from the last session's stop time. Stopping it fills in the stop time. Both times come from the database's clock. A database rule allows only one session without a stop time.

**General time** still belongs to an item underneath: a hidden one that each section or subsection gets the first time it's needed (`general_item` in the database). That way the stopwatch, calendar, and stats treat it like any other time.

**Eastern time.** The database stores exact moments. `src/lib/time.ts` converts them to and from Eastern time, including the days when the clocks change, and splits sessions at midnight.

### Data

| Table | What a row is | Main columns |
|---|---|---|
| `sections` | One section | name, order, archived date |
| `subsections` | One optional group in a section | section, name, order, archived date |
| `items` | One item in a section, or in one of its subsections | name, notes, links, due date, order, archived date, whether it holds general time |
| `subtasks` | One checklist line in an item | name, done, order |
| `sessions` | One stretch of time on an item | item, optional subtask, start, stop, note, Pomodoro or not |
| `stat_definitions` | One custom stat on an item | name, unit, adds up or latest value |
| `stat_entries` | One number for one stat in one session | stat, session, value |
| `settings` | The usual day and Pomodoro lengths | wake, sleep, work and break minutes |
| `day_overrides` | Different hours for one day | day, wake, sleep |

Deleting a subtask keeps the time logged on it. A session and its stats are saved in one step (`save_session` in the database), so one can't be saved without the other.

### Security

- New signups are turned off in Supabase, so only the existing account can sign in.
- Row Level Security is on for every table. Each row belongs to an account, and the database refuses to show or change it for anyone else.
- The Supabase URL and publishable key end up in the browser, which is what they're designed for. They grant nothing without signing in. The Supabase **secret** key is never used and should never be added to this project.
- The Google Calendar link lives only in Vercel's settings. Anyone who has it can read the calendar, so don't share it or put it in the repo. If it gets out, **Reset** it in Google Calendar's settings and put the new one in Vercel.
- Keys live in `.env.local` and in Vercel's settings. Git ignores `.env.local` and any file ending in `.local.sql`.

### Files

```
src/
  App.tsx            sign-in check and the list of pages
  pages/             one file per screen
  components/        shared pieces: layout, stopwatch bar, session editor, rows
  lib/store.tsx      all data, live syncing, and every save
  lib/stats.ts       works out each stat's current value
  lib/days.ts        time per day and section, and unlogged time
  lib/pomodoro.ts    the Pomodoro countdown and breaks
  lib/events.ts      loads calendar events and places them on the week
  lib/drag.ts        dragging a list into a new order
  lib/places.ts      where items are, whether they're archived, and general time
  lib/colors.ts      section and calendar colors
  lib/export.ts      builds the export file
  lib/time.ts        Eastern time, durations, midnight splitting
  lib/hooks.ts       ticking clock, save-as-you-type, full screen, keeping the screen on
  index.css          colors and shared styles
api/calendar.js      the only server code: sends calendar events to the app
server/ics.js        reads Google's calendar file
supabase/migrations/ the database setup, run in number order
tests/               database rules, time math, stats, unlogged time, and the calendar
vercel.json          hosting settings
```

Built with React, TypeScript, Vite, Tailwind CSS, and Supabase.

## Setup

### 1. Supabase

1. Create a free project at [supabase.com](https://supabase.com).
2. Under **Authentication > Sign In / Providers**, turn off **Allow new users to sign up**.
3. Under **Authentication > Users**, choose **Add user > Create new user**. Enter an email and password and leave **Auto Confirm User** on.
4. In the **SQL Editor**, run each file in `supabase/migrations/` once, in number order.

### 2. On a computer

Needs [Node.js](https://nodejs.org).

1. Copy `.env.example` to `.env.local` and fill in the project URL and publishable key from Supabase.
2. Run `npm install`, then `npm run dev`, and open the address it prints.

### 3. Vercel

1. Import the GitHub repo at [vercel.com](https://vercel.com). It detects Vite on its own.
2. Add the same two values from `.env.local` as environment variables, then deploy.

Every push to `main` deploys again.

### 4. Google Calendar (optional)

1. On a computer, open [Google Calendar](https://calendar.google.com), then **Settings**. Pick the calendar under **Settings for my calendars** and choose **Integrate calendar**.
2. Copy the **Secret address in iCal format**.
3. In Vercel, open the project's **Settings > Environment Variables**. Add one named `GOOGLE_CALENDAR_ICS_URL` with that address as the value.
4. Redeploy from the **Deployments** tab, because new values only apply to new deployments.

The calendar doesn't load under `npm run dev`, which only runs the browser side.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Runs the app locally |
| `npm test` | Tests the database rules, time math, and stats, using a temporary local database |
| `npm run build` | Checks the types and builds the site |

## Good to know

- **Forgotten password:** set a new one from the Supabase dashboard.
- **The site won't load data after a long break:** Supabase can pause a free project after about a week without use. Open the project in Supabase and restore it.
- **Backups:** the free plan doesn't include automatic backups, so use **Export data** now and then. There is no import button.
- **Database changes:** when a new file appears in `supabase/migrations/`, run it in the SQL Editor before pushing the code that uses it.
