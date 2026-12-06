/**
 * The new dashboard ("Calm"), mounted at /v2 for allow-listed accounts until
 * switch day. This module and everything under src/v2 load as one lazy chunk,
 * so classic users download none of it. Classic code never imports from here.
 */
import { matchPath, Navigate, Route, Routes, useLocation } from 'react-router'
import { useValue } from '@legendapp/state/react'
import { userStore$ } from '@/stores/user-store'
import { AutopilotPage } from './pages/blogs/AutopilotPage'
import { BlogSettingsPage } from './pages/blogs/BlogSettingsPage'
import { CommentsPage } from './pages/blogs/CommentsPage'
import { BlogPage } from './pages/blogs/BlogPage'
import { BlogsPage } from './pages/blogs/BlogsPage'
import { StartBlogFlow } from './pages/blogs/StartBlogFlow'
import { backgroundOf } from './pages/blogs/useStartBlog'
import { HomePage } from './pages/HomePage'
import { SettingsPage } from './pages/settings/SettingsPage'
import { StoriesPage } from './pages/StoriesPage'
import { VoicePage } from './pages/voice/VoicePage'
import { WritingRoom } from './pages/write/WritingRoom'
import { Rail } from './shell/Rail'
import { V2Provider } from './shell/V2Context'
import { V2_BASE, v2Path } from './paths'
import './v2.css'

export default function V2App() {
  const user = useValue(userStore$.user)
  const location = useLocation()
  // The start-a-blog flow opens over the page the writer was on, which stays
  // mounted behind it (see useStartBlog).
  const bg = backgroundOf(location)
  const page = bg ?? location
  // The writing room takes the whole screen on phones (no tab bar).
  const writing = matchPath(`${V2_BASE}/stories/:id`, page.pathname) !== null
  if (!user) return null
  return (
    <div className="v2">
      <V2Provider userId={user.id}>
        <div className={`app${writing ? ' writing' : ''}`}>
          <Rail />
          {/* Focusable, so focus has somewhere to go when a modal's opener is gone. */}
          <main tabIndex={-1}>
            {/* Paths are relative to the /v2/* mount, so switch day only changes V2_BASE. */}
            <Routes location={page}>
              <Route index element={<HomePage />} />
              <Route path="stories" element={<StoriesPage />} />
              <Route path="stories/:id" element={<WritingRoom />} />
              <Route path="blogs" element={<BlogsPage />} />
              <Route path="blogs/new" element={<StartBlogFlow />} />
              <Route path="blogs/:id" element={<BlogPage />} />
              <Route path="blogs/:id/autopilot" element={<AutopilotPage />} />
              <Route path="blogs/:id/settings" element={<BlogSettingsPage />} />
              <Route path="blogs/:id/comments" element={<CommentsPage />} />
              <Route path="voice" element={<VoicePage />} />
              <Route path="settings" element={<SettingsPage />} />
              <Route path="*" element={<Navigate to={v2Path()} replace />} />
            </Routes>
            {bg && (
              <Routes>
                <Route path="blogs/new" element={<StartBlogFlow />} />
              </Routes>
            )}
          </main>
        </div>
      </V2Provider>
    </div>
  )
}
