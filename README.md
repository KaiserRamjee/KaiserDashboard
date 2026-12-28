# KaiserDashboard

A private, single-user dashboard for organizing work and tracking the time spent on it. It runs in any browser, works on a phone, and keeps every open device in sync.

## What it does

Everything is organized in three levels, for example **Books > Strang > Chapter 1**:

- **Sections** are the broad areas. Add, rename, and reorder them under **Edit sections**.
- **Items** are the things to work on in a section. Each has a due date, notes, links, and a list of subtasks.
- **Subtasks** are a checklist inside an item.

**Home** shows the time logged today, what's overdue or due in the next two weeks, and a start button for the items used most recently.

### The stopwatch

Press play on an item or a subtask to start timing it. A bar at the bottom shows the running time on every device.

- Only one stopwatch runs at a time. Starting another stops and saves the current one.
- It runs until it's stopped, even if the tab is closed or the device is off.

### Editing a session

Each stretch of logged time is a **session**. Click one, on Home or on its item's page, to change its start, stop, total time, item, subtask, or note, or to delete it. Changing the total keeps the start and moves the stop.

All times are Eastern, whatever time zone the device is in. A session that crosses midnight counts toward both days.

### Status

- [x] **Step 1:** sign-in, sections, items, subtasks, stopwatch, session editing
- [ ] **Step 2:** manual logging, custom stats, archive, data export
- [ ] **Step 3:** stats page, wake and sleep times, purple calendar

## How it works

```
 Browser (React app) ──── reads and writes ────► Supabase
   any device        ◄─── live changes ────────  database + sign-in
        ▲
        └── app files come from Vercel, which rebuilds on each push to GitHub
```

There is no server code. The browser talks straight to Supabase, and the database decides what is allowed.

**Loading and syncing.** After sign-in, the app loads all the data into memory (`src/lib/store.tsx`). Every change is saved to the database, which then announces it to the other open devices. The app also reloads when a device reconnects or the tab is reopened, so nothing missed while offline stays missing.

**The stopwatch** isn't counting anywhere. Starting it saves a session with a start time and no stop time, and the screen shows the current time minus that start. Stopping it fills in the stop time. Both times come from the database's clock. A database rule allows only one session without a stop time.

**Eastern time.** The database stores exact moments. `src/lib/time.ts` converts them to and from Eastern time, including the days when the clocks change, and splits sessions at midnight.

### Data

| Table | What a row is | Main columns |
|---|---|---|
| `sections` | One section | name, order |
| `items` | One item in a section | name, notes, links, due date, order |
| `subtasks` | One checklist line in an item | name, done, order |
| `sessions` | One stretch of time on an item | item, optional subtask, start, stop, note |

Deleting a subtask keeps the time logged on it.

### Security

- New signups are turned off in Supabase, so only the existing account can sign in.
- Row Level Security is on for every table. Each row belongs to an account, and the database refuses to show or change it for anyone else.
- The Supabase URL and publishable key end up in the browser, which is what they're designed for. They grant nothing without signing in. The Supabase **secret** key is never used and should never be added to this project.
- Keys live in `.env.local` and in Vercel's settings. Git ignores `.env.local` and any file ending in `.local.sql`.

### Files

```
src/
  App.tsx            sign-in check and the list of pages
  pages/             one file per screen
  components/        shared pieces: layout, stopwatch bar, session editor, rows
  lib/store.tsx      all data, live syncing, and every save
  lib/time.ts        Eastern time, durations, midnight splitting
  lib/hooks.ts       ticking clock and save-as-you-type
  index.css          colors and shared styles
supabase/migrations/ the database setup, run in number order
tests/               database rules and time math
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

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Runs the app locally |
| `npm test` | Tests the database rules and time math, using a temporary local database |
| `npm run build` | Checks the types and builds the site |

## Good to know

- **Forgotten password:** set a new one from the Supabase dashboard.
- **The site won't load data after a long break:** Supabase can pause a free project after about a week without use. Open the project in Supabase and restore it.
- **Backups:** the free plan doesn't include automatic backups.
