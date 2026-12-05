/**
 * The new dashboard ("Calm"), mounted at /v2 for allow-listed accounts until
 * switch day. This module and everything under src/v2 load as one lazy chunk,
 * so classic users download none of it. Classic code never imports from here.
 */
import { Navigate, Route, Routes, useMatch } from 'react-router'
import { useValue } from '@legendapp/state/react'
import { userStore$ } from '@/stores/user-store'
import { HomePage } from './pages/HomePage'
import { SoonPage } from './pages/SoonPage'
import { StoriesPage } from './pages/StoriesPage'
import { WritingRoom } from './pages/write/WritingRoom'
import { Rail } from './shell/Rail'
import { V2Provider } from './shell/V2Context'
import { V2_BASE, v2Path } from './paths'
import './v2.css'

export default function V2App() {
  const user = useValue(userStore$.user)
  // The writing room takes the whole screen on phones (no tab bar).
  const writing = useMatch(`${V2_BASE}/stories/:id`) !== null
  if (!user) return null
  return (
    <div className="v2">
      <V2Provider userId={user.id}>
        <div className={`app${writing ? ' writing' : ''}`}>
          <Rail />
          <main>
            {/* Paths are relative to the /v2/* mount, so switch day only changes V2_BASE. */}
            <Routes>
              <Route index element={<HomePage />} />
              <Route path="stories" element={<StoriesPage />} />
              <Route path="stories/:id" element={<WritingRoom />} />
              <Route
                path="blogs/*"
                element={<SoonPage title="Your blogs" classicTo="/publications" classicLabel="Open Publications in classic" />}
              />
              <Route
                path="voice"
                element={<SoonPage title="Your voice" classicTo="/styles" classicLabel="Open Styles in classic" />}
              />
              <Route
                path="settings"
                element={<SoonPage title="Settings" classicTo="/settings" classicLabel="Open Settings in classic" />}
              />
              <Route path="*" element={<Navigate to={v2Path()} replace />} />
            </Routes>
          </main>
        </div>
      </V2Provider>
    </div>
  )
}
