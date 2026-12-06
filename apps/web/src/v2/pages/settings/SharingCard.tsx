import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { AnalyticsEvent, AnalyticsManager } from '@hotmetal/analytics'
import { deleteConnection, fetchConnections, getLinkedInAuthUrl, getTwitterAuthUrl } from '@/lib/api'
import { forgetOAuthReturn, rememberOAuthReturn } from '@/lib/oauth-return'
import type { SocialConnection } from '@/lib/types'
import { Icon } from '../../icons'
import { errorText } from '../../lib/errors'
import { destinations } from '../../paths'
import { Dialog } from '../../shell/Dialog'
import { useRefocus } from '../../shell/useRefocus'
import { useV2 } from '../../shell/V2Context'
import { connectionLine } from './account'

type Provider = 'linkedin' | 'twitter'

const PROVIDERS: { id: Provider; name: string; icon: 'linkedin' | 'xlogo'; hint: string; authUrl: () => Promise<{ authUrl: string }> }[] = [
  { id: 'linkedin', name: 'LinkedIn', icon: 'linkedin', hint: 'Share a post to your profile when it goes live', authUrl: getLinkedInAuthUrl },
  { id: 'twitter', name: 'X', icon: 'xlogo', hint: 'Post a link when a post goes live', authUrl: getTwitterAuthUrl },
]
const nameOf = (provider: string) => PROVIDERS.find((p) => p.id === provider)?.name ?? provider

function DisconnectDialog({ conn, onDone, onClose }: { conn: SocialConnection; onDone: () => void; onClose: () => void }) {
  const { toast } = useV2()
  const heading = useId()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const name = nameOf(conn.provider)
  const disconnect = async (close: () => void) => {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      await deleteConnection(conn.id)
      AnalyticsManager.track(AnalyticsEvent.SocialDisconnected, { provider: conn.provider })
      toast(`${name} is disconnected.`)
      onDone()
      close()
    } catch (err) {
      setError(errorText(err, `Couldn’t disconnect ${name}. Try again.`))
      setBusy(false)
    }
  }
  return (
    <Dialog labelledBy={heading} onClose={onClose} dismissable={!busy}>
      {(close) => (
        <>
          <h2 id={heading}>Disconnect {name}?</h2>
          <p className="dtext">Posts stop sharing to {name} until you connect it again. What’s already there stays.</p>
          {error && (
            <p className="error-line" role="alert">
              {error}
            </p>
          )}
          <div className="dact">
            <button type="button" className="vbtn ghost" data-autofocus onClick={() => !busy && close()}>
              Keep it
            </button>
            <button type="button" className="vbtn danger" aria-disabled={busy || undefined} aria-busy={busy || undefined} onClick={() => void disconnect(close)}>
              {busy ? 'Disconnecting…' : 'Disconnect'}
            </button>
          </div>
        </>
      )}
    </Dialog>
  )
}

/**
 * LinkedIn and X. Connecting leaves for the network's sign-in, which comes
 * back through classic settings (see `lib/oauth-return`) with the result.
 */
export function SharingCard() {
  const { toast } = useV2()
  const { search, hash } = useLocation()
  const navigate = useNavigate()
  const [conns, setConns] = useState<SocialConnection[] | null>(null)
  const [error, setError] = useState(false)
  const [leaving, setLeaving] = useState<Provider | null>(null)
  const [disconnecting, setDisconnecting] = useState<SocialConnection | null>(null)
  const card = useRef<HTMLDivElement>(null)
  const refocus = useRefocus()

  const load = useCallback(() => {
    setError(false)
    let cancelled = false
    fetchConnections().then(
      (c) => !cancelled && setConns(c),
      () => !cancelled && setError(true),
    )
    return () => {
      cancelled = true
    }
  }, [])
  useEffect(load, [load])

  // Back from the network with the browser's Back button: the page may come
  // back from the back/forward cache with "Opening…" still on.
  useEffect(() => {
    const reset = (e: PageTransitionEvent) => e.persisted && setLeaving(null)
    window.addEventListener('pageshow', reset)
    return () => window.removeEventListener('pageshow', reset)
  }, [])

  // Back from the network's sign-in: say how it went, once, and tidy the address.
  const handled = useRef(false)
  useEffect(() => {
    const params = new URLSearchParams(search)
    const connected = params.get('connected')
    const failed = params.get('error')
    if (handled.current || (!connected && !failed)) return
    handled.current = true
    forgetOAuthReturn()
    if (connected === 'linkedin' || connected === 'twitter') {
      toast(`${nameOf(connected)} is connected.`)
      AnalyticsManager.track(AnalyticsEvent.SocialConnected, { provider: connected })
      load()
    } else if (failed) {
      toast(`Couldn’t connect: ${failed.slice(0, 160)}`, 'error')
    }
    params.delete('connected')
    params.delete('error')
    const rest = params.toString()
    // Keep the section (`#sharing`) the writer came back to.
    navigate({ search: rest ? `?${rest}` : '', hash }, { replace: true })
  }, [search, hash, navigate, toast, load])

  const connect = async (provider: (typeof PROVIDERS)[number]) => {
    if (leaving) return
    setLeaving(provider.id)
    rememberOAuthReturn(destinations.settings('sharing'))
    try {
      const { authUrl } = await provider.authUrl()
      window.location.assign(authUrl)
    } catch (err) {
      forgetOAuthReturn()
      toast(errorText(err, `Couldn’t start connecting ${provider.name}. Try again.`), 'error')
      setLeaving(null)
    }
  }

  return (
    <div ref={card} className="card setcard">
      {error ? (
        <div className="setrow">
          <div className="error-line">
            Couldn’t load your connections.{' '}
            <button type="button" className="vbtn ghost sm" onClick={load}>
              Try again
            </button>
          </div>
        </div>
      ) : (
        PROVIDERS.map((p) => {
          const conn = conns?.find((c) => c.provider === p.id)
          const line = conn ? connectionLine(conn) : null
          return (
            <div key={p.id} className="setrow" data-provider={p.id}>
              <div className="shead">
                <span className="netic" aria-hidden>
                  <Icon name={p.icon} small />
                </span>
                <span className="grow">
                  <b>{p.name}</b>
                  <small className={line?.expired ? 'warn' : undefined}>{conns === null ? '…' : line ? line.text : p.hint}</small>
                </span>
                {conns !== null && (!conn || line?.renew) && (
                  <button
                    type="button"
                    className="vbtn solid sm"
                    aria-busy={leaving === p.id || undefined}
                    aria-disabled={(leaving && leaving !== p.id) || undefined}
                    onClick={() => void connect(p)}
                  >
                    {leaving === p.id ? 'Opening…' : conn ? 'Connect again' : 'Connect'}
                  </button>
                )}
                {conn && (
                  <button type="button" className="vbtn ghost sm" onClick={() => setDisconnecting(conn)}>
                    Disconnect
                  </button>
                )}
              </div>
            </div>
          )
        })
      )}
      {disconnecting && (
        <DisconnectDialog
          key={disconnecting.id}
          conn={disconnecting}
          onDone={() => setConns((cs) => cs?.filter((c) => c.id !== disconnecting.id) ?? cs)}
          onClose={() => {
            const provider = disconnecting.provider
            setDisconnecting(null)
            // Disconnect became Connect: focus follows it.
            refocus(() => card.current?.querySelector<HTMLElement>(`[data-provider="${provider}"] button`))
          }}
        />
      )}
    </div>
  )
}
