import type { CSSProperties } from 'react'

/** The entrance delay index for a `.st` element (70ms per step). */
export function stagger(i: number): CSSProperties {
  return { '--i': i } as CSSProperties
}
