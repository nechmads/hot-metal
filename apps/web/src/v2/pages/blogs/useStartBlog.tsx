import { useCallback } from 'react'
import { Link, useLocation, useNavigate, type Location, type LinkProps } from 'react-router'
import { destinations, type NewBlogOptions } from '../../paths'

/**
 * The start-a-blog flow opens over the page the writer was on: that page stays
 * mounted behind it (`bg`), and closing the flow goes back to it.
 */
export interface FlowLocationState {
  bg?: Location
}

/** The page behind the flow, when the flow was opened from inside the app. */
export function backgroundOf(location: Location): Location | undefined {
  return (location.state as FlowLocationState | null)?.bg
}

/** Opens the start-a-blog flow over the current page. */
export function useStartBlog() {
  const navigate = useNavigate()
  const location = useLocation()
  return useCallback(
    (options?: NewBlogOptions) =>
      navigate(destinations.newBlog(options), {
        state: { bg: backgroundOf(location) ?? location } satisfies FlowLocationState,
      }),
    [navigate, location],
  )
}

/** A link that opens the start-a-blog flow over the current page. */
export function StartBlogLink({ options, ...props }: Omit<LinkProps, 'to' | 'state'> & { options?: NewBlogOptions }) {
  const location = useLocation()
  return (
    <Link
      {...props}
      to={destinations.newBlog(options)}
      state={{ bg: backgroundOf(location) ?? location } satisfies FlowLocationState}
    />
  )
}
