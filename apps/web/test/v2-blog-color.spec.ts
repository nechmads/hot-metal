import { describe, expect, it } from 'vitest'
import { assignBlogColors } from '../src/v2/lib/blog-color'

const blog = (id: string, createdAt: number) => ({ id, createdAt })

describe('assignBlogColors', () => {
  it('gives up to eight blogs distinct colours', () => {
    const blogs = Array.from({ length: 8 }, (_, i) => blog(`pub_${i}`, i))
    expect(new Set(assignBlogColors(blogs).values()).size).toBe(8)
  })

  it('never recolours an existing blog when a newer one is added', () => {
    const before = [blog('pub_wd', 1), blog('pub_la', 2), blog('pub_hm', 3)]
    const after = assignBlogColors([...before, blog('pub_new', 4)])
    const original = assignBlogColors(before)
    for (const { id } of before) expect(after.get(id)).toBe(original.get(id))
  })

  it('is independent of the order the blogs are listed in', () => {
    const blogs = [blog('a', 3), blog('b', 1), blog('c', 2)]
    expect(assignBlogColors(blogs)).toEqual(assignBlogColors([...blogs].reverse()))
  })
})
