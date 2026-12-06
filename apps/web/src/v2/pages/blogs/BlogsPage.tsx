import { useEffect, useState } from 'react'
import { Link, Navigate } from 'react-router'
import { useValue } from '@legendapp/state/react'
import type { PublicationConfig, Session } from '@/lib/types'
import { userStore$ } from '@/stores/user-store'
import { useStoriesData, type StoriesData } from '../../data/useStoriesData'
import { Icon } from '../../icons'
import { BlogMock, LOOKS, PLACEHOLDER_TAGLINE } from '../../looks/BlogMock'
import { BlogBrowser } from '../../looks/Stage'
import { blogHost } from '../../lib/blog-url'
import { stagger } from '../../lib/stagger'
import { destinations } from '../../paths'
import { BlogAvatar, ScopeSwitcher } from '../../shell/ScopeSwitcher'
import { useV2 } from '../../shell/V2Context'
import { blogContent, blogStatus, storyTitles } from './blogData'
import { useStartBlog } from './useStartBlog'

/** How long each look shows on the invitation before the next one. */
const CYCLE_MS = 2600

/**
 * Before the first blog: an invitation, with the writer's own name and story
 * titles shown in each of the eight looks.
 */
function Invite({ sessions }: { sessions: Session[] | undefined }) {
  const user = useValue(userStore$.user)
  const startBlog = useStartBlog()
  const [shown, setShown] = useState(0)
  // Picking a look stops the slideshow on it.
  const [held, setHeld] = useState(false)
  useEffect(() => {
    if (held || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const timer = window.setInterval(() => setShown((k) => (k + 1) % LOOKS.length), CYCLE_MS)
    return () => window.clearInterval(timer)
  }, [held])

  const content = { name: user?.name?.trim() || 'Your blog', tagline: PLACEHOLDER_TAGLINE, titles: storyTitles(sessions) }
  return (
    <div className="invite">
      <div className="inv-text st" style={stagger(0)}>
        <h1>
          Your own blog,
          <br />
          ready in a minute.
        </h1>
        <p className="lead">
          Pick a look and a name. Then publish straight from Hot Metal, or keep copying stories out. Both are fine.
        </p>
        <button type="button" className="vbtn amber lg" onClick={() => startBlog({ look: LOOKS[shown].id })}>
          Start your blog <Icon name="arrow" small className="arr" />
        </button>
        <p className="small faint">Hosted for you. Nothing to install.</p>
      </div>
      <div className="inv-prev st" style={stagger(1)}>
        <BlogBrowser host="yourblog.hotmetalapp.com" look={LOOKS[shown].id} content={content} />
        <div className="cyc-names" role="group" aria-label="Looks">
          {LOOKS.map((l, k) => (
            <button
              key={l.id}
              type="button"
              aria-pressed={k === shown}
              onClick={() => {
                setHeld(true)
                setShown(k)
              }}
            >
              {l.name}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

function AllBlogs({ pubs, data }: { pubs: PublicationConfig[]; data: StoriesData | null }) {
  const startBlog = useStartBlog()
  return (
    <>
      <div className="ph st" style={stagger(0)}>
        <div>
          <h1>Your blogs</h1>
          <p>Each with its own look, address and voice.</p>
        </div>
        <button type="button" className="vbtn solid" onClick={() => startBlog()}>
          <Icon name="plus" small /> New blog
        </button>
      </div>
      <div className="bigblogs st" style={stagger(1)}>
        {pubs.map((pub) => {
          const status = blogStatus(pub, data)
          return (
            <Link key={pub.id} className="bcard" to={destinations.blog(pub.id)}>
              <span className="bthumb">
                <BlogMock look={pub.templateId} content={blogContent(pub, data?.sessions)} />
              </span>
              <span className="bmeta">
                <BlogAvatar pub={pub} />
                <span className="bt">
                  <b>{pub.name}</b>
                  <small>
                    {blogHost(pub)} · {status.text}
                  </small>
                </span>
                {status.hot && <i className="dotn" aria-hidden="true" />}
              </span>
            </Link>
          )
        })}
        <button type="button" className="bcard newcard" onClick={() => startBlog()}>
          <span className="bthumb">
            <Icon name="plus" />
          </span>
          <span className="bmeta">
            <span className="bt">
              <b>New blog</b>
              <small>Ready in a minute</small>
            </span>
          </span>
        </button>
      </div>
    </>
  )
}

/**
 * Blogs: the invitation before the first one, every blog when the scope is
 * "All blogs", and the scoped blog's own page otherwise.
 */
export function BlogsPage() {
  const { pubs, pubsError, reloadPubs, scope } = useV2()
  const { data } = useStoriesData()
  if (scope !== 'all' && pubs?.some((p) => p.id === scope)) return <Navigate to={destinations.blog(scope)} replace />
  return (
    <>
      <div className="top">
        <ScopeSwitcher />
      </div>
      <div className="page enter">
        {pubsError ? (
          <div className="error-line">
            Couldn’t load your blogs.{' '}
            <button type="button" className="vbtn ghost sm" onClick={reloadPubs}>
              Try again
            </button>
          </div>
        ) : pubs === null ? null : pubs.length === 0 ? (
          <Invite sessions={data?.sessions} />
        ) : (
          <AllBlogs pubs={pubs} data={data} />
        )}
      </div>
    </>
  )
}
