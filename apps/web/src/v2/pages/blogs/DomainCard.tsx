import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { AnalyticsEvent, AnalyticsManager } from '@hotmetal/analytics'
import { checkDomainStatus, connectDomain, disconnectDomain, type DomainDnsRecord, type DomainStatus } from '@/lib/api'
import type { PublicationConfig } from '@/lib/types'
import { Icon } from '../../icons'
import { errorText } from '../../lib/errors'
import { Dialog } from '../../shell/Dialog'
import { useV2 } from '../../shell/V2Context'
import { useCopy } from '../../lib/copy'
import { domainInput, isApex } from './settings'

/** How often a domain being set up is checked, and for how long. */
const POLL_MS = 10_000
const POLL_FOR_MS = 180_000


function DnsRecord({ record, note }: { record: DomainDnsRecord; note?: string }) {
  const copy = useCopy()
  return (
    <div className="dns">
      {note && <p className="dnote">{note}</p>}
      <dl>
        <div>
          <dt>Type</dt>
          <dd>{record.type}</dd>
        </div>
        <div>
          <dt>Name</dt>
          <dd>
            <code>{record.name}</code>
            <button type="button" className="ib sm" aria-label={`Copy name ${record.name}`} onClick={() => void copy(record.name, 'Name')}>
              <Icon name="copy" small />
            </button>
          </dd>
        </div>
        <div>
          <dt>Points to</dt>
          <dd>
            <code>{record.target}</code>
            <button type="button" className="ib sm" aria-label={`Copy target ${record.target}`} onClick={() => void copy(record.target, 'Target')}>
              <Icon name="copy" small />
            </button>
          </dd>
        </div>
      </dl>
    </div>
  )
}

/**
 * A blog's own domain: connect one, follow its DNS and HTTPS setup (checked
 * every 10 seconds for three minutes, then on demand), and remove it.
 */
export function DomainCard({ pub }: { pub: PublicationConfig }) {
  const { upsertPub, toast } = useV2()
  const [status, setStatus] = useState<DomainStatus | null>(null)
  const [loading, setLoading] = useState(!!pub.customDomain)
  const [draft, setDraft] = useState('')
  const [inputError, setInputError] = useState<string | null>(null)
  const [busy, setBusy] = useState<'connect' | 'check' | 'remove' | null>(null)
  const [polling, setPolling] = useState(false)
  const [confirmRemove, setConfirmRemove] = useState(false)
  const errId = useId()
  // The control that had focus goes away when the card changes state; focus
  // moves to what replaces it.
  const card = useRef<HTMLDivElement>(null)
  const [refocus, setRefocus] = useState<'next' | 'input' | null>(null)
  useEffect(() => {
    if (!refocus) return
    const at = document.activeElement
    if (at && at !== document.body && at.isConnected && card.current?.contains(at)) {
      // Focus is already in the card: nothing to move, and nothing left to do later.
      setRefocus(null)
      return
    }
    const target =
      refocus === 'input' ? card.current?.querySelector<HTMLElement>('input') : card.current?.querySelector<HTMLElement>('.lact button, .lact a')
    if (target) {
      target.focus({ preventScroll: true })
      setRefocus(null)
    }
  })
  const removeHeading = useId()
  const pubRef = useRef(pub)
  useEffect(() => {
    pubRef.current = pub
  }, [pub])
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])

  /** Keep the blog in the list in step with what the domain check found. */
  const apply = useCallback(
    (next: DomainStatus) => {
      setStatus(next)
      const p = pubRef.current
      const customDomain = next.domain
      const domainStatus = next.domain ? next.status : null
      if (p.customDomain !== customDomain || p.domainStatus !== domainStatus) upsertPub({ ...p, customDomain, domainStatus })
    },
    [upsertPub],
  )

  // Bumped by connect, remove and Check now: a check that started before them is stale.
  const generation = useRef(0)
  // While Check now is out, the poll skips its turn (both would say "is live").
  const checkingNow = useRef(false)
  const check = useCallback(
    async (quiet: boolean) => {
      const mine = generation.current
      try {
        const next = await checkDomainStatus(pubRef.current.id)
        if (!alive.current || mine !== generation.current) return null
        apply(next)
        return next
      } catch (err) {
        if (!quiet && alive.current) toast(errorText(err, 'Couldn’t check the domain. Try again.'), 'error')
        return null
      }
    },
    [apply, toast],
  )

  // What's there now, and keep checking while it's being set up.
  useEffect(() => {
    if (!pub.customDomain) return
    let cancelled = false
    void check(true).then((s) => {
      if (cancelled) return
      setLoading(false)
      // If this first check failed, go by what the blog says and keep checking.
      const status = s ? s.status : pubRef.current.domainStatus
      if (status === 'pending_dns' || status === 'pending_ssl') setPolling(true)
    })
    return () => {
      cancelled = true
    }
    // Only on open: later changes come from this card.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (!polling) return
    const started = Date.now()
    const timer = window.setInterval(() => {
      if (Date.now() - started > POLL_FOR_MS) {
        setPolling(false)
        return
      }
      if (checkingNow.current) return
      void check(true).then((s) => {
        // A failed request keeps checking; only a settled answer stops it.
        if (s && (!s.domain || s.status === 'active' || s.status === 'failed')) setPolling(false)
        if (s?.status === 'active' && s.domain) {
          toast(`${s.domain} is live.`)
          AnalyticsManager.track(AnalyticsEvent.CustomDomainActivated, { publicationId: pubRef.current.id, domain: s.domain })
        }
      })
    }, POLL_MS)
    return () => window.clearInterval(timer)
  }, [polling, check, toast])

  const connect = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    const domain = domainInput(draft)
    if (!domain) {
      setInputError('That doesn’t look like a domain. Try something like blog.yourname.com.')
      return
    }
    setInputError(null)
    setBusy('connect')
    generation.current += 1
    AnalyticsManager.track(AnalyticsEvent.CustomDomainConnectStarted, { publicationId: pub.id, domain })
    try {
      const next = await connectDomain(pub.id, domain)
      AnalyticsManager.track(AnalyticsEvent.CustomDomainConnectSucceeded, { publicationId: pub.id, domain })
      setDraft('')
      apply(next)
      setPolling(true)
      setRefocus('next')
    } catch (err) {
      const message = errorText(err, 'Couldn’t connect that domain. Try again.')
      AnalyticsManager.track(AnalyticsEvent.CustomDomainConnectFailed, { publicationId: pub.id, domain, error: message })
      setInputError(message)
    } finally {
      setBusy(null)
    }
  }

  const checkNow = async () => {
    if (busy) return
    setBusy('check')
    // A poll already on its way would answer twice, or with an older state.
    generation.current += 1
    checkingNow.current = true
    const s = await check(false)
    checkingNow.current = false
    // Remove may have started meanwhile; leave its busy state alone.
    setBusy((b) => (b === 'check' ? null : b))
    if (!s) return
    if (s.domain) AnalyticsManager.track(AnalyticsEvent.CustomDomainCheckStatus, { publicationId: pub.id, domain: s.domain, status: s.status ?? 'none' })
    if (s.status === 'pending_dns' || s.status === 'pending_ssl') setPolling(true)
    else setPolling(false)
    if (s.status === 'active' && s.domain) {
      toast(`${s.domain} is live.`)
      AnalyticsManager.track(AnalyticsEvent.CustomDomainActivated, { publicationId: pub.id, domain: s.domain })
    }
  }

  const remove = async (close: () => void) => {
    const domain = status?.domain ?? pub.customDomain
    setBusy('remove')
    generation.current += 1
    try {
      await disconnectDomain(pub.id)
      // A check sent while removing may still answer with the old domain.
      generation.current += 1
      if (domain) AnalyticsManager.track(AnalyticsEvent.CustomDomainRemoved, { publicationId: pub.id, domain })
      setPolling(false)
      setStatus(null)
      upsertPub({ ...pubRef.current, customDomain: null, domainStatus: null })
      toast(`${pub.name} is back at ${pub.slug}.hotmetalapp.com.`)
      setRefocus('input')
      close()
    } catch (err) {
      toast(errorText(err, 'Couldn’t remove the domain. Try again.'), 'error')
    } finally {
      setBusy(null)
    }
  }

  const domain = status?.domain ?? pub.customDomain
  const state = status?.domain ? status.status : pub.customDomain ? pub.domainStatus : null

  let body
  if (!domain) {
    const typed = domainInput(draft)
    body = (
      <>
        <p className="dtitle">
          <b>Your own domain</b>
          <small>Use an address you own, like blog.yourname.com.</small>
        </p>
        <form className="field" onSubmit={(e) => void connect(e)}>
          <Icon name="globe" small />
          <input
            value={draft}
            onChange={(e) => {
              setDraft(e.target.value)
              setInputError(null)
            }}
            placeholder="blog.yourname.com"
            aria-label="Your domain"
            inputMode="url"
            autoCapitalize="off"
            spellCheck={false}
            aria-invalid={inputError ? true : undefined}
            aria-describedby={inputError ? errId : undefined}
          />
          <button type="submit" className="vbtn solid sm" aria-busy={busy === 'connect' || undefined}>
            {busy === 'connect' ? 'Connecting…' : 'Connect'}
          </button>
        </form>
        {inputError ? (
          <p className="lerr" id={errId} role="alert">
            {inputError}
          </p>
        ) : (
          typed &&
          isApex(typed) && (
            <p className="small faint">
              {typed} is a root domain. It works only if your DNS provider can flatten a CNAME there; www.{typed} always
              works.
            </p>
          )
        )}
      </>
    )
  } else if (loading) {
    body = <p className="small faint">Checking {domain}…</p>
  } else {
    body = (
      <>
        <div className="dhead">
          <span className={`dot ${state ?? 'none'}`} aria-hidden="true" />
          <b>{domain}</b>
          <span className="dstate">
            {state === 'active'
              ? 'Live, with HTTPS'
              : state === 'pending_dns'
                ? 'Waiting for DNS'
                : state === 'pending_ssl'
                  ? 'Setting up HTTPS'
                  : state === 'failed'
                    ? 'Didn’t connect'
                    : 'Setting up'}
          </span>
        </div>
        {status?.stale && <p className="small faint">Couldn’t reach the domain service just now; this is the last known state.</p>}
        {state === 'pending_dns' && status?.instructions && (
          <>
            <p className="small">Add this record where you manage {domain}’s DNS:</p>
            <DnsRecord record={status.instructions.required} />
            {status.instructions.optional_dcv_delegation && (
              <DnsRecord
                record={status.instructions.optional_dcv_delegation}
                note="Optional: this one lets HTTPS renew by itself."
              />
            )}
            <p className="small faint" aria-live="polite">
              {polling ? 'Checking again every 10 seconds. ' : ''}DNS changes can take up to a day.
            </p>
          </>
        )}
        {state === 'pending_ssl' && (
          <p className="small" aria-live="polite">
            DNS is in place. HTTPS is being set up; this usually takes a few minutes.
          </p>
        )}
        {state === 'failed' && (
          <div className="small">
            {status?.errors.length ? (
              <ul className="derr">
                {status.errors.map((e) => (
                  <li key={e}>{e}</li>
                ))}
              </ul>
            ) : null}
            <p>Check that {domain} has a CNAME to {status?.cnameTarget ?? 'the address above'}, no A or AAAA records, and (on Cloudflare) the proxy turned off.</p>
          </div>
        )}
        <div className="lact">
          {state === 'active' ? (
            <a className="vbtn line sm" href={`https://${domain}`} target="_blank" rel="noreferrer">
              <Icon name="ext" small /> Visit
            </a>
          ) : (
            <button type="button" className="vbtn line sm" aria-busy={busy === 'check' || undefined} onClick={() => void checkNow()}>
              {busy === 'check' ? 'Checking…' : state === 'failed' ? 'Try again' : 'Check now'}
            </button>
          )}
          <button type="button" className="vbtn ghost sm" onClick={() => setConfirmRemove(true)}>
            Remove
          </button>
        </div>
      </>
    )
  }

  return (
    <div ref={card} className="card setcard domain">
      {body}
      {confirmRemove && (
        <Dialog labelledBy={removeHeading} onClose={() => setConfirmRemove(false)} dismissable={busy !== 'remove'}>
          {(close) => (
            <>
              <h2 id={removeHeading}>Remove {domain}?</h2>
              <p className="dtext">
                {pub.name} goes back to {pub.slug}.hotmetalapp.com. Links to {domain} stop working.
              </p>
              <div className="dact">
                <button type="button" className="vbtn ghost" data-autofocus onClick={() => busy !== 'remove' && close()}>
                  Keep it
                </button>
                <button
                  type="button"
                  className="vbtn danger"
                  aria-busy={busy === 'remove' || undefined}
                  onClick={() => busy !== 'remove' && void remove(close)}
                >
                  {busy === 'remove' ? 'Removing…' : 'Remove'}
                </button>
              </div>
            </>
          )}
        </Dialog>
      )}
    </div>
  )
}
