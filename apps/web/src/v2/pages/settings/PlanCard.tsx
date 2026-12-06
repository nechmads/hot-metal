import { useEffect, useId, useRef, useState } from 'react'
import { useUser } from '@clerk/react'
import { useValue } from '@legendapp/state/react'
import { cancelSubscription, createPortalSession } from '@/lib/api'
import { GROWTH_BENEFITS, fetchGrowthPrices, type GrowthPrices } from '@/lib/growth-plan'
import { PADDLE_PRICE_IDS } from '@/lib/paddle-config'
import { usePaddle } from '@/hooks/usePaddle'
import { loadSubscription, pollForTierChange, refreshSubscription, userStore$ } from '@/stores/user-store'
import { Icon } from '../../icons'
import { errorText } from '../../lib/errors'
import { Dialog } from '../../shell/Dialog'
import { Segmented } from '../../shell/Segmented'
import { useRefocus } from '../../shell/useRefocus'
import { useV2 } from '../../shell/V2Context'
import { planSummary } from './account'

type Period = 'monthly' | 'yearly'

function UpgradeDialog({
  prices,
  onCheckout,
  onClose,
}: {
  prices: GrowthPrices | null
  /** False when checkout can't open (the dialog stays). */
  onCheckout: (period: Period) => boolean
  onClose: () => void
}) {
  const heading = useId()
  const [period, setPeriod] = useState<Period>('yearly')
  const price = period === 'monthly' ? prices?.monthly : prices?.yearlyPerMonth
  return (
    <Dialog labelledBy={heading} onClose={onClose}>
      {(close) => (
        <div className="upgrade">
          <h2 id={heading}>Upgrade to Growth</h2>
          <Segmented
            label="Billing"
            value={period}
            onChange={setPeriod}
            options={[
              { value: 'monthly', label: 'Monthly' },
              { value: 'yearly', label: prices && prices.savingsPercent > 0 ? `Yearly · save ${prices.savingsPercent}%` : 'Yearly' },
            ]}
          />
          <p className="uprice" aria-live="polite">
            {price ? (
              <>
                <b>{price}</b> a month{period === 'yearly' && prices ? `, ${prices.yearly} billed once a year` : ''}
              </>
            ) : (
              <span className="faint">Prices show at checkout.</span>
            )}
          </p>
          <ul className="ubens">
            {GROWTH_BENEFITS.map((b) => (
              <li key={b}>
                <Icon name="check" small /> {b}
              </li>
            ))}
          </ul>
          <div className="dact">
            <button type="button" className="vbtn ghost" onClick={close}>
              Not now
            </button>
            <button
              type="button"
              className="vbtn solid"
              data-autofocus
              onClick={() => {
                // Paddle's checkout opens over the page; this dialog steps aside for it.
                if (onCheckout(period)) close()
              }}
            >
              Continue to checkout
            </button>
          </div>
        </div>
      )}
    </Dialog>
  )
}

function CancelDialog({ plan, ends, onClose }: { plan: string; ends: string; onClose: () => void }) {
  const { toast } = useV2()
  const heading = useId()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const cancel = async (close: () => void) => {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      await cancelSubscription()
      await refreshSubscription()
      toast(`Your plan is canceled. ${plan} stays on until the period ends.`)
      setBusy(false)
      close()
    } catch (err) {
      setError(errorText(err, 'Couldn’t cancel the plan. Try again, or use Manage billing.'))
      setBusy(false)
    }
  }
  return (
    <Dialog labelledBy={heading} onClose={onClose} dismissable={!busy}>
      {(close) => (
        <>
          <h2 id={heading}>Cancel {plan}?</h2>
          <p className="dtext">
            You keep {plan} {ends}. Then you’re on Creator: your blogs and stories stay, with Creator’s limits.
          </p>
          {error && (
            <p className="error-line" role="alert">
              {error}
            </p>
          )}
          <div className="dact">
            <button type="button" className="vbtn ghost" data-autofocus onClick={() => !busy && close()}>
              Keep {plan}
            </button>
            <button
              type="button"
              className="vbtn danger"
              aria-disabled={busy || undefined}
              aria-busy={busy || undefined}
              onClick={() => void cancel(close)}
            >
              {busy ? 'Canceling…' : 'Cancel plan'}
            </button>
          </div>
        </>
      )}
    </Dialog>
  )
}

/** The plan: what it is, upgrade, billing, cancel. Checkout and billing are Paddle's. */
export function PlanCard() {
  const { toast } = useV2()
  const { user } = useUser()
  const sub = useValue(userStore$.subscription)
  const accountTier = useValue(() => userStore$.user.get()?.tier ?? null)
  const loaded = useValue(userStore$.subscriptionLoaded)
  const [dialog, setDialog] = useState<'upgrade' | 'cancel' | null>(null)
  const [opening, setOpening] = useState(false)
  const [prices, setPrices] = useState<GrowthPrices | null>(null)
  const card = useRef<HTMLDivElement>(null)
  const refocus = useRefocus()
  /** After a dialog, focus stays on the card even when its opener went away (Cancel plan, once canceled). */
  const closeDialog = () => {
    setDialog(null)
    refocus(() => card.current?.querySelector<HTMLElement>('button'))
  }

  useEffect(() => {
    void loadSubscription()
    // Back from Paddle's billing page via the Back button: undo "Opening…".
    const reset = (e: PageTransitionEvent) => e.persisted && setOpening(false)
    window.addEventListener('pageshow', reset)
    return () => window.removeEventListener('pageshow', reset)
  }, [])

  const { paddle, ready, openCheckout } = usePaddle({
    onCheckoutCompleted: () => {
      toast('Welcome to Growth. Setting up your plan…')
      void pollForTierChange().then(() => {
        if (userStore$.subscription.peek()?.tier === 'growth') toast('Growth is on.')
        else toast('Your payment went through. Growth can take a minute to show here.')
      })
    },
  })

  // Prices are only needed once the writer opens the upgrade dialog.
  useEffect(() => {
    if (dialog !== 'upgrade' || !ready || !paddle || prices) return
    let cancelled = false
    fetchGrowthPrices(paddle).then(
      (p) => !cancelled && setPrices(p),
      () => {
        // No prices: the dialog says they show at checkout.
      },
    )
    return () => {
      cancelled = true
    }
  }, [dialog, ready, paddle, prices])

  const checkout = (period: Period): boolean => {
    if (!ready) {
      toast('Checkout isn’t ready yet. Try again in a moment.', 'error')
      return false
    }
    if (!user?.id) {
      toast('Couldn’t start checkout. Reload the page and try again.', 'error')
      return false
    }
    const priceId = period === 'monthly' ? PADDLE_PRICE_IDS.growthMonthly : PADDLE_PRICE_IDS.growthYearly
    openCheckout(priceId, user.primaryEmailAddress?.emailAddress ?? '', user.id)
    return true
  }

  const manage = async () => {
    if (opening) return
    setOpening(true)
    try {
      const { url } = await createPortalSession()
      window.location.assign(url)
    } catch (err) {
      toast(errorText(err, 'Couldn’t open billing. Try again.'), 'error')
      setOpening(false)
    }
  }

  if (!loaded) {
    return (
      <div className="card setcard">
        <div className="shead">
          <span className="grow">
            <b>Your plan</b>
            <small>Checking…</small>
          </span>
        </div>
      </div>
    )
  }

  const plan = planSummary(sub, accountTier)
  const ends = sub?.currentPeriodEnd
    ? `until ${new Date(sub.currentPeriodEnd).toLocaleDateString(undefined, { month: 'long', day: 'numeric' })}`
    : 'until the end of this billing period'

  return (
    <>
      <div ref={card} className="card setcard">
        <div className="shead">
          <span className="grow">
            <b>
              {plan.name}
              {plan.tag && <span className={`vtag ${plan.tag.tone}`}>{plan.tag.text}</span>}
            </b>
            <small>{plan.line}</small>
          </span>
          {plan.canUpgrade && (
            <button type="button" className="vbtn solid sm" onClick={() => setDialog('upgrade')}>
              Upgrade
            </button>
          )}
          {plan.canManage && (
            <button type="button" className="vbtn ghost sm" aria-busy={opening || undefined} onClick={() => void manage()}>
              {opening ? 'Opening…' : 'Manage billing'} <Icon name="ext" small />
            </button>
          )}
        </div>
        {plan.canCancel && (
          <div className="planfoot">
            <button type="button" className="linkbtn" onClick={() => setDialog('cancel')}>
              Cancel plan
            </button>
          </div>
        )}
      </div>
      {dialog === 'upgrade' && <UpgradeDialog prices={prices} onCheckout={checkout} onClose={closeDialog} />}
      {dialog === 'cancel' && <CancelDialog plan={plan.name} ends={ends} onClose={closeDialog} />}
    </>
  )
}
