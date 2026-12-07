import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { useValue } from '@legendapp/state/react'
import { AnalyticsEvent, AnalyticsManager } from '@hotmetal/analytics'
import { getTierLimits, isUnlimited, UPGRADE_EMAIL } from '@hotmetal/shared'
import { analyzeStyleUrl, createStyle, duplicateStyle, fetchStyles, QuotaExceededError, updateCurrentUser, updatePublication } from '@/lib/api'
import { extractToneGuideFields } from '@/lib/tone-guide'
import type { AnalyzeUrlResponse, WritingStyle } from '@/lib/types'
import { userStore$ } from '@/stores/user-store'
import { Icon } from '../../icons'
import { errorText } from '../../lib/errors'
import { stagger } from '../../lib/stagger'
import { destinations } from '../../paths'
import { Popover } from '../../shell/Popover'
import { ScopeSwitcher } from '../../shell/ScopeSwitcher'
import { useV2 } from '../../shell/V2Context'
import { blogUrl, hostOf, sampleQuote, splitStyles, traitsOf } from './voice'
import { RemoveVoiceDialog, voiceError, VoiceEditDialog } from './VoiceDialogs'

type ToneGuide = NonNullable<AnalyzeUrlResponse['tone_guide']>
type Learn =
  | { state: 'idle'; error?: string }
  | { state: 'learning'; url: string }
  | { state: 'learned'; url: string; guide: ToneGuide }

/** Learn my voice: paste a blog, read what it found, and use it. */
function LearnCard({
  own,
  onLearned,
}: {
  own: WritingStyle[]
  onLearned: (style: WritingStyle) => Promise<void>
}) {
  const { toast } = useV2()
  const user = useValue(userStore$.user)
  const limits = getTierLimits(user?.tier ?? 'creator')
  const [address, setAddress] = useState('')
  const [learn, setLearn] = useState<Learn>({ state: 'idle' })
  const [saving, setSaving] = useState(false)
  // Only the latest request counts: "Try another address" mid-way drops the old one.
  const request = useRef(0)
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => () => void (request.current += 1), [])
  // The control that had focus goes away as the card changes; focus moves to
  // what comes next (a way out while it reads, then "Use this voice", or back
  // to the address when it couldn't read the blog).
  const next = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (learn.state !== 'idle') next.current?.focus({ preventScroll: true })
    else if (learn.error) input.current?.focus({ preventScroll: true })
  }, [learn])

  const start = async (e: FormEvent) => {
    e.preventDefault()
    const url = blogUrl(address)
    if (!url) {
      setLearn({ state: 'idle', error: 'That doesn’t look like a web address. Try something like yourblog.com.' })
      return
    }
    const n = ++request.current
    setLearn({ state: 'learning', url })
    try {
      const result = await analyzeStyleUrl(url)
      if (n !== request.current) return
      if (result.success && result.tone_guide?.system_prompt?.trim()) setLearn({ state: 'learned', url, guide: result.tone_guide })
      else setLearn({ state: 'idle', error: 'Couldn’t find enough posts there. Try the blog’s home page or one of its posts.' })
    } catch (err) {
      if (n !== request.current) return
      setLearn({ state: 'idle', error: errorText(err, 'Couldn’t read that blog. Check the address and try again.') })
    }
  }

  const again = () => {
    request.current += 1
    setLearn({ state: 'idle' })
    window.requestAnimationFrame(() => input.current?.focus())
  }

  const use = async () => {
    if (learn.state !== 'learned' || saving) return
    const { url, guide } = learn
    const host = hostOf(url) ?? url
    setSaving(true)
    try {
      const style = await createStyle({
        ...extractToneGuideFields(guide),
        name: `My voice (${host})`,
        description: `Learned from ${host}`,
        systemPrompt: guide.system_prompt!.trim(),
        toneGuide: JSON.stringify(guide),
        sourceUrl: url,
        sampleText: guide.sample_rewrite,
      })
      AnalyticsManager.track(AnalyticsEvent.StyleCreated, { styleId: style.id, method: 'url' })
      setAddress('')
      setLearn({ state: 'idle' })
      await onLearned(style)
    } catch (err) {
      // The result stays on screen, so "Use this voice" can be tried again.
      toast(
        err instanceof QuotaExceededError
          ? `${err.message}. Write to ${err.upgradeEmail} to get more.`
          : errorText(err, 'Couldn’t save your voice. Try again.'),
        'error',
      )
    } finally {
      setSaving(false)
    }
  }

  const max = limits.customWritingStylesLimit
  let body
  if (max === 0) {
    body = (
      <p className="small">
        Learning your voice comes with the Growth plan. Write to <a href={`mailto:${UPGRADE_EMAIL}`}>{UPGRADE_EMAIL}</a>{' '}
        to upgrade. Until then, pick one of the voices below.
      </p>
    )
  } else if (!isUnlimited(max) && own.length >= max && learn.state === 'idle') {
    body = (
      <p className="small">
        You have {own.length} voices of your own, as many as your plan allows. Pick one below, or remove one of yours to
        learn another.
      </p>
    )
  } else if (learn.state === 'learning') {
    body = (
      <>
        <div className="progress indet" aria-hidden="true">
          <i />
        </div>
        <ul className="lsteps" aria-live="polite">
          <li className="on">
            <span className="spin" aria-hidden="true" />
            Reading your posts at {hostOf(learn.url)}
          </li>
        </ul>
        <p className="small faint lnote">
          This can take a few minutes. Keep this page open; nothing is saved until you choose to use it.{' '}
          <button ref={next} type="button" className="linkbtn" onClick={again}>
            Try another address
          </button>
        </p>
      </>
    )
  } else if (learn.state === 'learned') {
    const traits = traitsOf(learn.guide)
    body = (
      <>
        {traits.length > 0 && (
          <div className="traits">
            {traits.map((t, k) => (
              <span key={t} style={{ animationDelay: `${k * 80}ms` }}>
                {t}
              </span>
            ))}
          </div>
        )}
        {learn.guide.sample_rewrite?.trim() && <blockquote className="sample">{learn.guide.sample_rewrite.trim()}</blockquote>}
        <div className="lact">
          <button ref={next} type="button" className="vbtn solid" aria-disabled={saving || undefined} onClick={() => void use()}>
            {saving ? 'Saving…' : 'Use this voice'}
          </button>
          <button type="button" className="vbtn ghost" aria-disabled={saving || undefined} onClick={() => !saving && again()}>
            Try another address
          </button>
        </div>
      </>
    )
  } else {
    body = (
      <form className="field" onSubmit={(e) => void start(e)}>
        <label className="sr" htmlFor="v2-learn">
          Blog address
        </label>
        <Icon name="globe" small />
        <input
          ref={input}
          id="v2-learn"
          value={address}
          placeholder="yourblog.com"
          inputMode="url"
          autoComplete="url"
          aria-invalid={learn.error ? true : undefined}
          aria-describedby={learn.error ? 'v2-learn-err' : undefined}
          onChange={(e) => setAddress(e.target.value)}
        />
        <button type="submit" className="vbtn solid" disabled={!address.trim()}>
          Learn
        </button>
      </form>
    )
  }

  return (
    <div className="card learn st" style={stagger(1)}>
      <h2>Learn my voice</h2>
      <p>Paste a blog you already write. Hot Metal reads a few posts and writes the way you do.</p>
      {body}
      {learn.state === 'idle' && learn.error && (
        <p className="lerr" id="v2-learn-err" role="alert">
          {learn.error}
        </p>
      )}
    </div>
  )
}

/** Moves focus to a voice's card, or the first one, after the control that had it went away. */
function focusVoice(styleId: string | null) {
  window.requestAnimationFrame(() => {
    const at = document.activeElement
    if (at && at !== document.body && at.isConnected) return
    const card =
      (styleId && document.querySelector<HTMLElement>(`[data-style="${styleId}"]`)) ||
      document.querySelector<HTMLElement>('[data-style]')
    card?.focus({ preventScroll: true })
  })
}

type VoiceAction = 'edit' | 'copy' | 'remove'

/** Edit, copy or remove a voice (a built-in voice can only be copied, to edit the copy). */
function VoiceMenu({ style, onAction }: { style: WritingStyle; onAction: (action: VoiceAction) => void }) {
  const anchor = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const close = useCallback(() => setOpen(false), [])
  const act = (action: VoiceAction) => {
    setOpen(false)
    onAction(action)
  }
  return (
    <>
      <button
        ref={anchor}
        type="button"
        className="ib vmore"
        aria-label={`More for ${style.name}`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <Icon name="more" small />
      </button>
      {open && (
        <Popover anchorRef={anchor} onClose={close} label={style.name}>
          {style.isPrebuilt ? (
            <button type="button" role="menuitem" onClick={() => act('copy')}>
              <Icon name="copy" small /> Copy to edit
            </button>
          ) : (
            <>
              <button type="button" role="menuitem" onClick={() => act('edit')}>
                <Icon name="pen" small /> Edit
              </button>
              <button type="button" role="menuitem" onClick={() => act('copy')}>
                <Icon name="copy" small /> Make a copy
              </button>
              <button type="button" role="menuitem" className="danger" onClick={() => act('remove')}>
                <Icon name="trash" small /> Remove
              </button>
            </>
          )}
        </Popover>
      )}
    </>
  )
}

function VoiceCard({
  style,
  pressed,
  isDefault,
  busy,
  onPick,
  onAction,
}: {
  style: WritingStyle
  pressed: boolean
  isDefault: boolean
  busy: boolean
  onPick: () => void
  onAction: (action: VoiceAction) => void
}) {
  const quote = sampleQuote(style.sampleText)
  const host = hostOf(style.sourceUrl)
  return (
    <div className="vwrap">
      <button type="button" className="card lift vcard" data-style={style.id} aria-pressed={pressed} aria-busy={busy || undefined} onClick={onPick}>
        {pressed && (
          <span className="chk">
            <Icon name="check" small />
          </span>
        )}
        <b>
          {style.name}
          {isDefault && <span className="vtag">Your default</span>}
        </b>
        {quote && <q>{quote}</q>}
        <small>{style.description?.trim() || (host ? `Learned from ${host}` : 'Your voice')}</small>
      </button>
      <VoiceMenu style={style} onAction={onAction} />
    </div>
  )
}

/**
 * Voice: learn the writer's own voice from a blog, or pick a built-in one. In
 * All blogs it sets the account default (new stories use it); in one blog it
 * sets that blog's own voice.
 */
export function VoicePage() {
  const { scopedPub, pubs, upsertPub, toast } = useV2()
  const user = useValue(userStore$.user)
  const [styles, setStyles] = useState<WritingStyle[] | null>(null)
  const [error, setError] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [busy, setBusy] = useState<string | null>(null)
  useEffect(() => {
    setError(false)
    let cancelled = false
    fetchStyles().then(
      (s) => !cancelled && setStyles(s),
      () => !cancelled && setError(true),
    )
    return () => {
      cancelled = true
    }
  }, [attempt])

  const pub = scopedPub
  const accountDefault = user?.defaultStyleId ?? null
  const current = pub ? pub.styleId : accountDefault
  const { own, builtIn } = splitStyles(styles ?? [])
  const nameOf = (id: string | null) => styles?.find((s) => s.id === id)?.name

  /**
   * Make `styleId` the voice here (null: a blog goes back to the default).
   * `name` is how the toast says it; `styleName` is the voice's own name, when that differs.
   */
  const apply = useCallback(
    async (styleId: string | null, name: string, styleName = name) => {
      setBusy(styleId ?? 'default')
      try {
        if (pub) {
          upsertPub(await updatePublication(pub.id, { styleId }))
          AnalyticsManager.track(AnalyticsEvent.PublicationStyleChanged, {
            publicationId: pub.id,
            styleId: styleId ?? '',
            styleName: styleId ? styleName : 'None',
          })
          toast(styleId ? `${pub.name} now writes in ${name}.` : `${pub.name} now uses your default voice.`)
        } else {
          const saved = await updateCurrentUser({ defaultStyleId: styleId })
          const latest = userStore$.user.peek()
          if (latest) userStore$.user.set({ ...latest, defaultStyleId: saved.defaultStyleId ?? null })
          toast(`Your default voice is now ${name}.`)
        }
      } catch (err) {
        toast(errorText(err, 'Couldn’t change the voice. Try again.'), 'error')
      } finally {
        setBusy(null)
      }
    },
    [pub, upsertPub, toast],
  )
  // The save in flight, so a learned voice is applied after it (not raced by it).
  const inFlight = useRef<Promise<void>>(Promise.resolve())
  const run = (styleId: string | null, name: string, styleName?: string) => (inFlight.current = apply(styleId, name, styleName))
  // A card tapped while another save runs is ignored (the cards show it's busy).
  const choose = (styleId: string | null, name: string) => (busy ? Promise.resolve() : run(styleId, name))

  // Focus moves to the new voice's card once it's on screen ("Use this voice" is gone).
  const focusNew = useRef<string | null>(null)
  useEffect(() => {
    if (!focusNew.current) return
    const card = document.querySelector<HTMLElement>(`[data-style="${focusNew.current}"]`)
    if (!card) return
    focusNew.current = null
    card.focus({ preventScroll: true })
  })

  const learned = async (style: WritingStyle) => {
    focusNew.current = style.id
    setStyles((s) => (s ? [style, ...s] : [style]))
    // Always applied, after any card save still running: the writer just asked for it.
    await inFlight.current
    await run(style.id, 'your voice', style.name)
  }

  // Editing (a style, or 'new' for one written by hand) and removing.
  const [editing, setEditing] = useState<WritingStyle | 'new' | null>(null)
  const [removing, setRemoving] = useState<WritingStyle | null>(null)

  // The card focus goes back to when a dialog closes: the menu item that opened it is gone.
  const returnTo = useRef<string | null>(null)
  const focusCard = (styleId: string | null) =>
    ((styleId && document.querySelector<HTMLElement>(`[data-style="${styleId}"]`)) || document.querySelector<HTMLElement>('[data-style]'))?.focus({
      preventScroll: true,
    })

  const saved = (style: WritingStyle) => {
    returnTo.current = style.id
    setStyles((s) => (s?.some((x) => x.id === style.id) ? s.map((x) => (x.id === style.id ? style : x)) : [style, ...(s ?? [])]))
  }

  const act = async (style: WritingStyle, action: VoiceAction) => {
    returnTo.current = style.id
    if (action === 'edit') return setEditing(style)
    if (action === 'remove') return setRemoving(style)
    try {
      const copy = await duplicateStyle(style.id)
      AnalyticsManager.track(AnalyticsEvent.StyleDuplicated, { sourceStyleId: style.id, newStyleId: copy.id })
      // A copy is made to be changed: open it. Focus goes to its card when the editor closes.
      saved(copy)
      setEditing(copy)
    } catch (err) {
      // The menu item that asked for it is gone: back to the voice it was copying.
      focusCard(returnTo.current)
      returnTo.current = null
      toast(voiceError(err, 'Couldn’t copy the voice. Try again.'), 'error')
    }
  }

  // The server points whatever used a removed voice back at the default.
  const removed = (style: WritingStyle) => {
    setStyles((s) => s?.filter((x) => x.id !== style.id) ?? s)
    for (const p of pubs ?? []) if (p.styleId === style.id) upsertPub({ ...p, styleId: null })
    const latest = userStore$.user.peek()
    if (latest?.defaultStyleId === style.id) userStore$.user.set({ ...latest, defaultStyleId: null })
    returnTo.current = null
  }

  const limits = getTierLimits(user?.tier ?? 'creator')
  const canWriteOwn =
    limits.customWritingStylesLimit !== 0 && (isUnlimited(limits.customWritingStylesLimit) || own.length < limits.customWritingStylesLimit)

  const subtitle = pub
    ? `How ${pub.name} sounds.`
    : pubs?.length
      ? 'Your default for new stories. Each blog can have its own.'
      : 'How your stories sound.'

  return (
    <>
      <div className="top">
        <ScopeSwitcher />
      </div>
      <div className="page enter">
        <div className="narrow">
          {pub && (
            <Link className="crumb st" style={stagger(0)} to={destinations.blog(pub.id)}>
              <Icon name="left" small />
              {pub.name}
            </Link>
          )}
          <div className="ph st" style={stagger(0)}>
            <div>
              <h1>Voice</h1>
              <p>{subtitle}</p>
            </div>
          </div>
          {pub && styles && (
            <p className="vnote st" style={stagger(0)}>
              {pub.styleId ? (
                <>
                  {pub.name} has its own voice.{' '}
                  <button type="button" className="linkbtn" onClick={() => void choose(null, '').then(() => focusVoice(accountDefault))}>
                    Use my default instead
                  </button>
                </>
              ) : accountDefault ? (
                <>
                  {pub.name} uses your default voice, {nameOf(accountDefault) ?? 'one that was deleted'}. Pick one below to
                  give it its own.
                </>
              ) : (
                <>{pub.name} has no voice yet. Pick one below.</>
              )}
            </p>
          )}

          {error ? (
            <div className="error-line">
              Couldn’t load your voices.{' '}
              <button type="button" className="vbtn ghost sm" onClick={() => setAttempt((n) => n + 1)}>
                Try again
              </button>
            </div>
          ) : styles === null ? null : (
            <>
              <LearnCard own={own} onLearned={learned} />
              {own.length > 0 && (
                <>
                  <div className="sec st" style={stagger(2)}>
                    <h2>Your voices</h2>
                  </div>
                  <div className="voices st" style={stagger(3)}>
                    {own.map((s) => (
                      <VoiceCard
                        key={s.id}
                        style={s}
                        pressed={current === s.id}
                        isDefault={!!pub && accountDefault === s.id}
                        busy={busy === s.id}
                        onPick={() => current !== s.id && void choose(s.id, s.name)}
                        onAction={(a) => void act(s, a)}
                      />
                    ))}
                  </div>
                </>
              )}
              <div className="sec st" style={stagger(4)}>
                <h2>{own.length ? 'Or one of these' : 'Or start from one of these'}</h2>
              </div>
              <div className="voices st" style={stagger(5)}>
                {builtIn.map((s) => (
                  <VoiceCard
                    key={s.id}
                    style={s}
                    pressed={current === s.id}
                    isDefault={!!pub && accountDefault === s.id}
                    busy={busy === s.id}
                    onPick={() => current !== s.id && void choose(s.id, s.name)}
                    onAction={(a) => void act(s, a)}
                  />
                ))}
              </div>
              {canWriteOwn && (
                <p className="small faint vfoot st" style={stagger(6)}>
                  Rather set the rules yourself?{' '}
                  <button type="button" className="linkbtn" onClick={() => setEditing('new')}>
                    Describe a voice
                  </button>
                </p>
              )}
            </>
          )}
        </div>
      </div>
      {editing && (
        <VoiceEditDialog
          style={editing === 'new' ? null : editing}
          onSaved={saved}
          onClose={() => {
            setEditing(null)
            // A new voice cancelled: the dialog returns focus to "Describe a voice" itself.
            if (returnTo.current) focusCard(returnTo.current)
            returnTo.current = null
          }}
        />
      )}
      {removing && (
        <RemoveVoiceDialog
          style={removing}
          usedBy={(pubs ?? []).filter((p) => p.styleId === removing.id).map((p) => p.name)}
          isDefault={accountDefault === removing.id}
          onRemoved={() => removed(removing)}
          onClose={() => {
            setRemoving(null)
            // Back to the voice that was kept, or the first one if it was removed.
            focusCard(returnTo.current)
            returnTo.current = null
          }}
        />
      )}
    </>
  )
}
