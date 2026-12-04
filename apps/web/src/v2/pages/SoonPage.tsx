import { Link } from 'react-router'
import { Icon } from '../icons'
import { ScopeSwitcher } from '../shell/ScopeSwitcher'

/**
 * Stands in for a v2 screen that a later phase builds, and points to the
 * classic page that does the job today.
 */
export function SoonPage({ title, classicTo, classicLabel }: { title: string; classicTo: string; classicLabel: string }) {
  return (
    <>
      <div className="top">
        <ScopeSwitcher />
      </div>
      <div className="page enter">
        <div className="soon st">
          <h1>{title}</h1>
          <p>This part of the new dashboard is on its way. Until then, the classic page does the job.</p>
          <Link className="vbtn solid" to={classicTo}>
            {classicLabel} <Icon name="arrow" small className="arr" />
          </Link>
        </div>
      </div>
    </>
  )
}
