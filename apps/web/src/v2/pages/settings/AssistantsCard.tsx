import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import type { McpAction } from '@hotmetal/content-core'
import { fetchMcpConnections, narrowMcpConnection, revokeMcpConnection, type McpConnectionInfo } from '@/lib/api'
import { HOTMETAL_SETUP_PROMPT, HOTMETAL_SKILL_URL, MCP_SERVER_URL, MCP_SETUP_GUIDE_URL } from '@/lib/mcp-onboarding'
import { Icon } from '../../icons'
import { useCopy } from '../../lib/copy'
import { errorText } from '../../lib/errors'
import { relativeTime } from '../../lib/time'
import { Dialog } from '../../shell/Dialog'
import { useRefocus } from '../../shell/useRefocus'
import { useV2 } from '../../shell/V2Context'
import {
  OUTLET_LABEL,
  accessDraft,
  accessLine,
  blogChoices,
  blogsLine,
  draftProblem,
  narrowRequest,
  toggleAction,
  type AccessDraft,
} from './account'

const ACTIONS: { action: McpAction; label: string; hint: string }[] = [
  { action: 'read', label: 'Read', hint: 'Always on: it can see what it works with' },
  { action: 'write', label: 'Write', hint: 'Start and change stories' },
  { action: 'publish', label: 'Publish', hint: 'Put posts live' },
]

function Check({ checked, disabled, onChange, children }: { checked: boolean; disabled?: boolean; onChange: () => void; children: ReactNode }) {
  return (
    <label className={`ckrow${disabled ? ' off' : ''}`}>
      <input type="checkbox" checked={checked} disabled={disabled} onChange={onChange} />
      <span>{children}</span>
    </label>
  )
}

/** Take some of an assistant's access away. Adding access means connecting again from the assistant. */
function ReduceDialog({
  conn,
  onSaved,
  onReload,
  onClose,
}: {
  conn: McpConnectionInfo
  onSaved: (updated: McpConnectionInfo) => void
  onReload: () => void
  onClose: () => void
}) {
  const { pubs, toast } = useV2()
  const blogs = pubs ?? []
  const heading = useId()
  const [draft, setDraft] = useState<AccessDraft>(() => accessDraft(conn, blogs))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const choices = blogChoices(conn, blogs)
  const problem = draftProblem(draft, blogs)
  const canPublish = draft.actions.includes('publish')
  // Nothing changes while saving (no disabled controls: the focused one would drop focus).
  const edit = (change: (d: AccessDraft) => AccessDraft) => !busy && setDraft(change)

  const save = async (close: () => void) => {
    if (busy || problem) return
    setBusy(true)
    setError(null)
    try {
      const updated = await narrowMcpConnection(conn.id, narrowRequest(conn, draft))
      onSaved(updated)
      toast(`${conn.label || 'The assistant'} has less access now.`)
      close()
    } catch (err) {
      // Most often the connection changed elsewhere (its policy version moved on).
      setError(errorText(err, 'Couldn’t save. The connection may have changed: reload it and try again.'))
      setBusy(false)
    }
  }

  return (
    <Dialog labelledBy={heading} onClose={onClose} dismissable={!busy}>
      {(close) => (
        <form
          className="reduce"
          onSubmit={(e) => {
            e.preventDefault()
            void save(close)
          }}
        >
          <h2 id={heading}>What {conn.label || 'this assistant'} can do</h2>
          <p className="dtext">You can take access away here. To give it more, connect again from the assistant.</p>
          <fieldset aria-busy={busy || undefined}>
            <legend>It can</legend>
            {ACTIONS.filter((a) => conn.actions.includes(a.action)).map((a) => (
              <Check key={a.action} checked={draft.actions.includes(a.action)} disabled={a.action === 'read'} onChange={() => edit((d) => toggleAction(d, a.action))}>
                <b>{a.label}</b> <small>{a.hint}</small>
              </Check>
            ))}
            {conn.outlets.map((o) => (
              <Check
                key={o}
                checked={canPublish && draft.outlets.includes(o)}
                disabled={!canPublish}
                onChange={() => edit((d) => ({ ...d, outlets: d.outlets.includes(o) ? d.outlets.filter((x) => x !== o) : [...d.outlets, o] }))}
              >
                <b>Share to {OUTLET_LABEL[o]}</b> <small>{canPublish ? 'When it publishes' : 'Needs Publish'}</small>
              </Check>
            ))}
          </fieldset>
          <fieldset aria-busy={busy || undefined}>
            <legend>On</legend>
            {conn.publicationMode === 'all' && (
              <label className="ckrow">
                <input type="radio" name={`${heading}-mode`} checked={draft.mode === 'all'} onChange={() => edit((d) => ({ ...d, mode: 'all' }))} />
                <span>
                  <b>All my blogs</b> <small>Including ones you start later</small>
                </span>
              </label>
            )}
            <label className="ckrow">
              <input type="radio" name={`${heading}-mode`} checked={draft.mode === 'selected'} onChange={() => edit((d) => ({ ...d, mode: 'selected' }))} />
              <span>
                <b>Only these blogs</b>
              </span>
            </label>
            {draft.mode === 'selected' && (
              <div className="ckblogs">
                {choices.length === 0 ? (
                  <small className="faint">You have no blogs to choose from.</small>
                ) : (
                  choices.map((b) => (
                    <Check
                      key={b.id}
                      checked={draft.ids.includes(b.id)}
                      // A blog that's gone can only be unticked.
                      disabled={!b.available && !draft.ids.includes(b.id)}
                      onChange={() => edit((d) => ({ ...d, ids: d.ids.includes(b.id) ? d.ids.filter((x) => x !== b.id) : [...d.ids, b.id] }))}
                    >
                      <b className={b.available ? undefined : 'gone'}>{b.name}</b>
                    </Check>
                  ))
                )}
              </div>
            )}
          </fieldset>
          {(error || problem) && (
            <p className="error-line" role="alert">
              {error ?? problem}{' '}
              {error && (
                <button
                  type="button"
                  className="vbtn ghost sm"
                  onClick={() => {
                    onReload()
                    close()
                  }}
                >
                  Reload
                </button>
              )}
            </p>
          )}
          <div className="dact">
            <button type="button" className="vbtn ghost" onClick={() => !busy && close()}>
              Cancel
            </button>
            <button type="submit" className="vbtn solid" aria-disabled={busy || !!problem || undefined} aria-busy={busy || undefined}>
              {busy ? 'Saving…' : 'Save'}
            </button>
          </div>
        </form>
      )}
    </Dialog>
  )
}

function RevokeDialog({ conn, onRevoked, onClose }: { conn: McpConnectionInfo; onRevoked: () => void; onClose: () => void }) {
  const { toast } = useV2()
  const heading = useId()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const name = conn.label || 'this assistant'
  const revoke = async (close: () => void) => {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      const result = await revokeMcpConnection(conn.id)
      onRevoked()
      toast(result.cleanupPending ? 'Access removed. The assistant may show it as connected for a little while.' : 'Access removed.')
      close()
    } catch (err) {
      setError(errorText(err, 'Couldn’t remove access. Try again.'))
      setBusy(false)
    }
  }
  return (
    <Dialog labelledBy={heading} onClose={onClose} dismissable={!busy}>
      {(close) => (
        <>
          <h2 id={heading}>Disconnect {name}?</h2>
          <p className="dtext">It can’t reach your account any more. To use it again, connect it again from the assistant.</p>
          {error && (
            <p className="error-line" role="alert">
              {error}
            </p>
          )}
          <div className="dact">
            <button type="button" className="vbtn ghost" data-autofocus onClick={() => !busy && close()}>
              Keep it
            </button>
            <button type="button" className="vbtn danger" aria-disabled={busy || undefined} aria-busy={busy || undefined} onClick={() => void revoke(close)}>
              {busy ? 'Disconnecting…' : 'Disconnect'}
            </button>
          </div>
        </>
      )}
    </Dialog>
  )
}

/** ChatGPT, Claude and other assistants connected over MCP: how to connect one, and what each can do. */
export function AssistantsCard() {
  const { pubs, pubsError } = useV2()
  const copy = useCopy()
  const [conns, setConns] = useState<McpConnectionInfo[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [reducing, setReducing] = useState<McpConnectionInfo | null>(null)
  const [revoking, setRevoking] = useState<McpConnectionInfo | null>(null)
  const [showPrompt, setShowPrompt] = useState(false)
  const card = useRef<HTMLDivElement>(null)
  const promptId = useId()

  const load = useCallback(() => {
    setError(null)
    let cancelled = false
    fetchMcpConnections().then(
      (c) => !cancelled && setConns(c),
      (err) => !cancelled && setError(errorText(err, 'Couldn’t load your assistants.')),
    )
    return () => {
      cancelled = true
    }
  }, [])
  useEffect(load, [load])

  // Revoked ones stay listed (they say so) until the server drops them.
  const shown = conns ?? []
  const refocus = useRefocus()

  return (
    <>
      <div ref={card} className="card setcard">
        <div className="setrow">
          <div className="shead">
            <span className="grow">
              <b>Connect an assistant</b>
              <small>Add this address as a connector in ChatGPT, Claude or another assistant, then sign in to choose what it can do.</small>
            </span>
          </div>
          <div className="feeds">
            <span className="feed">
              <small>MCP</small>
              <code>{MCP_SERVER_URL}</code>
              <button type="button" className="ib sm" aria-label="Copy the MCP address" onClick={() => void copy(MCP_SERVER_URL, 'Address')}>
                <Icon name="copy" small />
              </button>
            </span>
          </div>
          <div className="mcpmore">
            <button type="button" className="linkbtn" aria-expanded={showPrompt} aria-controls={promptId} onClick={() => setShowPrompt((s) => !s)}>
              {showPrompt ? 'Hide the setup prompt' : 'Or let the assistant set itself up'}
            </button>
            <a className="linkbtn" href={MCP_SETUP_GUIDE_URL} target="_blank" rel="noreferrer">
              Step-by-step guide <Icon name="ext" small />
            </a>
            <a className="linkbtn" href={HOTMETAL_SKILL_URL} target="_blank" rel="noreferrer">
              Agent skill <Icon name="ext" small />
            </a>
          </div>
          {showPrompt && (
            <div id={promptId} className="mcpprompt">
              <p className="small">Paste this into your assistant. It connects to Hot Metal and learns how to use it.</p>
              <textarea className="tf" readOnly rows={7} spellCheck={false} value={HOTMETAL_SETUP_PROMPT} aria-label="Assistant setup prompt" onFocus={(e) => e.currentTarget.select()} />
              <button type="button" className="vbtn sm" onClick={() => void copy(HOTMETAL_SETUP_PROMPT, 'Prompt')}>
                <Icon name="copy" small /> Copy prompt
              </button>
            </div>
          )}
        </div>

        {pubsError && !error && (
          <div className="setrow">
            <small className="warn">Your blogs didn’t load, so blog names are missing and access can’t be changed. You can still disconnect.</small>
          </div>
        )}
        {error ? (
          <div className="setrow">
            <div className="error-line">
              {error}{' '}
              <button type="button" className="vbtn ghost sm" onClick={load}>
                Try again
              </button>
            </div>
          </div>
        ) : conns === null ? null : shown.length === 0 ? (
          <div className="setrow">
            <small className="faint">No assistants connected yet.</small>
          </div>
        ) : (
          shown.map((c) => (
            <div key={c.id} className={`setrow${c.state === 'revoked' ? ' gone' : ''}`} data-conn={c.id}>
              <div className="shead">
                <span className="grow">
                  <b>
                    {c.label || 'Assistant'}
                    {c.state !== 'active' && <span className="vtag">{c.state === 'pending' ? 'Not finished' : 'Disconnected'}</span>}
                  </b>
                  <small>
                    {accessLine(c)} · {blogsLine(c, pubs)}
                  </small>
                  <small className="faint">
                    {c.lastUsedAt ? `Used ${relativeTime(c.lastUsedAt)}` : `Added ${relativeTime(c.createdAt)}`}
                  </small>
                </span>
                {c.state === 'active' && (
                  <button
                    type="button"
                    className="vbtn ghost sm"
                    aria-label={`Change what ${c.label || 'this assistant'} can do`}
                    aria-disabled={pubsError || pubs === null || undefined}
                    title={pubsError ? 'Your blogs didn’t load, so access can’t be changed right now.' : undefined}
                    onClick={() => !pubsError && pubs !== null && setReducing(c)}
                  >
                    Change
                  </button>
                )}
                {c.state !== 'revoked' && (
                  <button type="button" className="vbtn ghost sm" aria-label={`Disconnect ${c.label || 'this assistant'}`} onClick={() => setRevoking(c)}>
                    Disconnect
                  </button>
                )}
              </div>
            </div>
          ))
        )}
        {shown.length > 0 && !error && (
          <div className="setrow">
            <button type="button" className="linkbtn" onClick={load}>
              Refresh
            </button>
          </div>
        )}
      </div>
      {reducing && (
        <ReduceDialog
          key={reducing.id}
          conn={reducing}
          onSaved={(u) => setConns((cs) => cs?.map((c) => (c.id === u.id ? u : c)) ?? cs)}
          onReload={load}
          onClose={() => setReducing(null)}
        />
      )}
      {revoking && (
        <RevokeDialog
          key={revoking.id}
          conn={revoking}
          onRevoked={() => setConns((cs) => cs?.map((c) => (c.id === revoking.id ? { ...c, state: 'revoked' } : c)) ?? cs)}
          onClose={() => {
            const id = revoking.id
            setRevoking(null)
            refocus(
              () =>
                card.current?.querySelector<HTMLElement>(`[data-conn="${id}"] ~ [data-conn] button`) ??
                card.current?.querySelector<HTMLElement>('[data-conn] button') ??
                card.current?.querySelector<HTMLElement>('button'),
            )
          }}
        />
      )}
    </>
  )
}
