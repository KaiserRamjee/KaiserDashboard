import type { Session as AuthSession } from '@supabase/supabase-js'
import { useEffect, useState } from 'react'
import { Route, Routes } from 'react-router'
import { Layout } from './components/Layout'
import { StoreProvider } from './lib/store'
import { configured, supabase } from './lib/supabase'
import { Archive } from './pages/Archive'
import { CalendarPage } from './pages/CalendarPage'
import { EditSections } from './pages/EditSections'
import { Home } from './pages/Home'
import { ItemPage } from './pages/ItemPage'
import { NotFound } from './pages/NotFound'
import { SectionPage } from './pages/SectionPage'
import { SignIn } from './pages/SignIn'
import { StatsPage } from './pages/StatsPage'
import { SubsectionPage } from './pages/SubsectionPage'

export function App() {
  const [auth, setAuth] = useState<AuthSession | null | undefined>(undefined)

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_event, session) => setAuth(session))
    return () => data.subscription.unsubscribe()
  }, [])

  if (!configured) {
    return (
      <p className="mx-auto max-w-md p-8 text-muted">
        KaiserDashboard isn't connected to Supabase yet. Add the two values from .env.example, then restart or redeploy.
      </p>
    )
  }
  if (auth === undefined) return null
  if (!auth) return <SignIn />

  return (
    <StoreProvider key={auth.user.id}>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Home />} />
          <Route path="sections" element={<EditSections />} />
          <Route path="section/:id" element={<SectionPage />} />
          <Route path="subsection/:id" element={<SubsectionPage />} />
          <Route path="item/:id" element={<ItemPage />} />
          <Route path="calendar" element={<CalendarPage />} />
          <Route path="stats" element={<StatsPage />} />
          <Route path="archive" element={<Archive />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </StoreProvider>
  )
}
