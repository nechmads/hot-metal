import { useCallback, useRef } from 'react'
import { useAgent } from 'agents/react'
import { useAgentChat } from '@cloudflare/ai-chat/react'
import type { WriterAgentState } from './useWriterState'

export type { WriterAgentState }

/** Matches the AI SDK's ChatStatus: 'submitted' | 'streaming' | 'ready' | 'error' */
export type ChatStatus = 'submitted' | 'streaming' | 'ready' | 'error'

interface UseWriterChatOptions {
  sessionId: string
  chatToken: string
  onStateUpdate?: (state: WriterAgentState) => void
  /** Any other message the agent sends on this connection (Talk's research activity, say). */
  onMessage?: (data: unknown) => void
}

export function useWriterChat({ sessionId, chatToken, onStateUpdate, onMessage }: UseWriterChatOptions) {
  // Stabilize the callbacks via refs to prevent reconnection loops
  const onStateUpdateRef = useRef(onStateUpdate)
  onStateUpdateRef.current = onStateUpdate
  const onMessageRef = useRef(onMessage)
  onMessageRef.current = onMessage
  const stableOnMessage = useCallback((message: MessageEvent) => onMessageRef.current?.(message.data), [])

  const stableOnStateUpdate = useCallback((state: WriterAgentState, source: string) => {
    onStateUpdateRef.current?.(state)
  }, [])

  const agent = useAgent<WriterAgentState>({
    agent: 'writer-agent',
    name: sessionId,
    onStateUpdate: stableOnStateUpdate,
    onMessage: stableOnMessage,
    // A plain object, not an async function: the chat token never expires, and
    // an async query makes useAgent re-run it every 5 minutes (its default
    // cacheTtl) and on every reconnect, suspending the chat panel each time.
    query: { token: chatToken },
  })

  const chat = useAgentChat({
    agent,
  })

  return {
    messages: chat.messages,
    status: chat.status as ChatStatus,
    /** The server is streaming a turn this tab didn't start (another tab, Autopilot, an assistant). */
    isServerStreaming: chat.isServerStreaming,
    /** A turn cut off by a deploy or a stalled stream is being picked up again. */
    isRecovering: chat.isRecovering,
    error: chat.error,
    sendMessage: chat.sendMessage,
    stop: chat.stop,
    clearHistory: chat.clearHistory,
  }
}
