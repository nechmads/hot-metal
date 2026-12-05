import type { PublicationConfig } from '@/lib/types'
import { useV2 } from './V2Context'

/** A blog's colour square and name, or a dashed square and "No blog". */
export function BlogTag({ pub }: { pub: PublicationConfig | undefined }) {
  const { colorOf } = useV2()
  return pub ? (
    <span className="ptag">
      <i style={{ background: colorOf(pub.id) }} />
      {pub.name}
    </span>
  ) : (
    <span className="ptag none">
      <i />
      No blog
    </span>
  )
}
