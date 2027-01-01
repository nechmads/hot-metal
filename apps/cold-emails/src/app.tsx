import { useRef } from 'react'
import { useMe, usePath } from './lib/api'
import { useHeadline } from './lib/browser'
import { Desk, Owner } from './pages/desk'
import { Landing } from './pages/landing'
import { Missing, SessionPage } from './pages/session'

function NotHere() {
  return <Missing me={useMe().me} message="The address may be cut short." />
}

export function App() {
  const path = usePath()
  // Not for the page they arrive at: there the browser says its title.
  const arrived = useRef(path)
  const moved = useRef(false)
  if (path !== arrived.current) moved.current = true
  useHeadline(moved.current ? path : undefined)
  const token = /^\/s\/([\w-]+)$/.exec(path)?.[1]
  if (token !== undefined) return <SessionPage token={token} />
  if (path === '/desk') return <Desk />
  if (path === '/owner') return <Owner />
  return path === '/' ? <Landing /> : <NotHere />
}
