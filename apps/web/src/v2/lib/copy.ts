import { useCallback } from 'react'
import { useV2 } from '../shell/V2Context'

/** Puts text on the clipboard; false when the browser didn't allow it. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}

/** Copies text and says so in a toast (`what` names it: "Address copied."). */
export function useCopy() {
  const { toast } = useV2()
  return useCallback(
    async (text: string, what = 'Copied') => {
      if (await copyText(text)) toast(what === 'Copied' ? 'Copied.' : `${what} copied.`)
      else toast('Couldn’t copy. Your browser didn’t allow it.', 'error')
    },
    [toast],
  )
}
