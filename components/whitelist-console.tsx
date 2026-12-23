'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import useSWR, { mutate as globalMutate } from 'swr'
import { shortenAddress, useWalletSession, WHITELIST_STATS_KEY } from '@/components/wallet-session-provider'
import { getDeviceSignal } from '@/lib/device-signal'
import { divisions } from '@/lib/games'
import { WHITELIST_ALLOCATIONS, getDivisionName } from '@/lib/whitelist'

type ApplyApplication = {
  status: string
  referralCode: string
  referralUrl: string
  category: string
  createdAt: string
}

type ApplyResponse = {
  error?: string
  field?: string
  application?: ApplyApplication
  referralRecorded?: boolean
}

type Stats = {
  whitelistApplications: number
  referralSignups: number
  agentsRegistered: number
  allocations: typeof WHITELIST_ALLOCATIONS
}

const statsFetcher = async (url: string): Promise<Stats> => {
  const response = await fetch(url, { cache: 'no-store' })
  if (!response.ok) throw new Error('Stats unavailable')
  return response.json()
}

const statusLabels: Record<string, string> = {
  pending_review: 'PENDING REVIEW',
  approved: 'APPROVED',
  rejected: 'REJECTED',
}

const initialValues = {
  email: '',
  xUsername: '',
  walletAddress: '',
  category: '',
  referralCode: '',
}

function focusField(form: HTMLFormElement | null, field: string) {
  window.requestAnimationFrame(() => {
    form?.querySelector<HTMLElement>(`[name="${field}"]`)?.focus()
  })
}

export function WhitelistConsole() {
  const formRef = useRef<HTMLFormElement>(null)
  const [values, setValues] = useState(initialValues)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [result, setResult] = useState<ApplyApplication | null>(null)
  const [referralRecorded, setReferralRecorded] = useState(false)
  const [referralPrefill, setReferralPrefill] = useState('')
  const [followClicked, setFollowClicked] = useState(false)
  const [copiedKey, setCopiedKey] = useState('')
  const { data: stats } = useSWR<Stats>(WHITELIST_STATS_KEY, statsFetcher, { refreshInterval: 15000 })
  const { session, sessionLoading, sessionError, sessionBusy, connectAndSignIn, disconnect } = useWalletSession()

  useEffect(() => {
    const code = new URLSearchParams(window.location.search).get('ref')
    if (code && /^[a-f0-9]{24}$/i.test(code)) {
      const normalized = code.toLowerCase()
      setReferralPrefill(normalized)
      setValues((current) => (current.referralCode ? current : { ...current, referralCode: normalized }))
    }
  }, [])

  function updateValue(field: keyof typeof initialValues, value: string) {
    setValues((current) => ({ ...current, [field]: value }))
    setFieldErrors((current) => {
      if (!current[field]) return current
      const next = { ...current }
      delete next[field]
      return next
    })
  }

  async function copyText(text: string, key: string) {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedKey(key)
      window.setTimeout(() => setCopiedKey((current) => (current === key ? '' : current)), 2000)
    } catch {
      setCopiedKey('unavailable')
    }
  }

  function resetForm() {
    setResult(null)
    setReferralRecorded(false)
    setValues({ ...initialValues, referralCode: referralPrefill })
    setFieldErrors({})
    setFormError('')
  }

  async function submitApplication(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting) return

    const email = values.email.trim().toLowerCase()
    const xUsername = values.xUsername.trim().replace(/^@/, '').toLowerCase()
    const walletAddress = values.walletAddress.trim()
    const referralCode = values.referralCode.trim().toLowerCase()
    const errors: Record<string, string> = {}

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) errors.email = 'Enter a valid email address.'
    if (!/^[a-z0-9_]{1,15}$/.test(xUsername)) errors.xUsername = 'Enter a valid X username: 1-15 letters, numbers, or underscores.'
    if (!/^0x[a-fA-F0-9]{40}$/.test(walletAddress)) errors.walletAddress = 'Enter a valid EVM wallet address: 0x followed by 40 hex characters.'
    if (!values.category) errors.category = 'Choose a game category.'
    if (referralCode && !/^[a-f0-9]{24}$/.test(referralCode)) errors.referralCode = 'Referral code must be 24 hexadecimal characters.'

    const firstError = Object.keys(errors)[0]
    if (firstError) {
      setFieldErrors(errors)
      setFormError('')
      focusField(formRef.current, firstError)
      return
    }

    setSubmitting(true)
    setFieldErrors({})
    setFormError('')
    try {
      const response = await fetch('/api/whitelist/apply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          xUsername,
          walletAddress,
          category: values.category,
          referralCode: referralCode || undefined,
          followClicked,
          deviceSignal: getDeviceSignal(),
        }),
      })
      const data = await response.json().catch(() => ({})) as ApplyResponse
      if (!response.ok || !data.application) {
        const message = data.error || 'Could not submit this whitelist application.'
        if (data.field) {
          setFieldErrors({ [data.field]: message })
          focusField(formRef.current, data.field)
        } else {
          setFormError(message)
        }
        return
      }
      setResult(data.application)
      setReferralRecorded(Boolean(data.referralRecorded))
      await globalMutate(WHITELIST_STATS_KEY)
    } catch {
      setFormError('Could not submit this whitelist application. Check your connection and try again.')
    } finally {
      setSubmitting(false)
    }
  }

  const statusLabel = result ? statusLabels[result.status] ?? result.status.replace(/_/g, ' ').toUpperCase() : ''

  return (
    <section id="whitelist" className="chapter whitelist-chapter" aria-labelledby="whitelist-title">
      <div className="chapter-rail"><span>02 / WHITELIST</span><span>APPLY</span></div>
      <div className="chapter-inner">
        <div className="section-heading split-heading">
          <div>
            <p className="eyebrow">APPLY FOR WHITELIST / UNDER 30 SECONDS</p>
            <h2 id="whitelist-title">Save your <span>seat.</span></h2>
            <p className="section-intro">No wallet connection and no signature to apply. Enter your email, X username, EVM wallet address, and game.</p>
          </div>
          <span className="stamp-chip">OPEN / NO WALLET GATE</span>
        </div>

        <div className="whitelist-layout">
          <div className="whitelist-form-panel">
            {result ? (
              <div className="whitelist-success" role="status">
                <p className="eyebrow">APPLICATION RECEIVED</p>
                <h3>Your seat is <span>pending review.</span></h3>
                <div className="whitelist-success-status">
                  <span className="status-badge" data-status={result.status}>{statusLabel}</span>
                  <span className="mono">GAME / {getDivisionName(result.category).toUpperCase()}</span>
                </div>
                <p className="whitelist-success-copy">
                  We review whitelist applications before the games go live. A whitelist slot reserves entry to your chosen game when it launches. It is not an NFT allocation or a promise of one.
                </p>
                {referralRecorded ? <p className="form-feedback" role="status">Referral recorded for the wallet that invited you.</p> : null}
                <div className="whitelist-referral">
                  <span className="whitelist-referral-label">YOUR UNIQUE REFERRAL LINK</span>
                  <div className="generated-link">
                    <a href={result.referralUrl}>{result.referralUrl}</a>
                    <button type="button" onClick={() => void copyText(result.referralUrl, 'success')}>
                      {copiedKey === 'success' ? 'COPIED' : 'COPY'}
                    </button>
                  </div>
                  <p>Referrals count when an eligible invitee applies through your link.</p>
                  {copiedKey === 'unavailable' ? <p className="form-feedback" role="status">Clipboard is unavailable. Select and copy the link manually.</p> : null}
                </div>
                <button type="button" className="outline-button" onClick={resetForm}>APPLY ANOTHER APPLICATION</button>
              </div>
            ) : (
              <form ref={formRef} className="whitelist-form" onSubmit={submitApplication} noValidate>
                <div className="form-field">
                  <label htmlFor="whitelist-email">EMAIL <span className="field-required">REQUIRED</span></label>
                  <input
                    id="whitelist-email"
                    name="email"
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    maxLength={254}
                    required
                    value={values.email}
                    onChange={(event) => updateValue('email', event.target.value)}
                    aria-invalid={Boolean(fieldErrors.email)}
                    aria-describedby={fieldErrors.email ? 'whitelist-email-error' : undefined}
                  />
                  {fieldErrors.email ? <p className="field-error" id="whitelist-email-error">{fieldErrors.email}</p> : null}
                </div>

                <div className="form-field">
                  <label htmlFor="whitelist-x-username">X USERNAME <span className="field-required">REQUIRED</span></label>
                  <input
                    id="whitelist-x-username"
                    name="xUsername"
                    type="text"
                    autoComplete="username"
                    autoCapitalize="none"
                    spellCheck={false}
                    maxLength={16}
                    required
                    value={values.xUsername}
                    onChange={(event) => updateValue('xUsername', event.target.value)}
                    aria-invalid={Boolean(fieldErrors.xUsername)}
                    aria-describedby={fieldErrors.xUsername ? 'whitelist-x-error' : 'whitelist-x-help'}
                  />
                  <p className="field-help" id="whitelist-x-help">Your handle with or without the @ symbol.</p>
                  {fieldErrors.xUsername ? <p className="field-error" id="whitelist-x-error">{fieldErrors.xUsername}</p> : null}
                </div>

                <div className="form-field">
                  <label htmlFor="whitelist-wallet">EVM WALLET ADDRESS <span className="field-required">REQUIRED</span></label>
                  <input
                    id="whitelist-wallet"
                    name="walletAddress"
                    type="text"
                    inputMode="text"
                    autoComplete="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    maxLength={42}
                    required
                    value={values.walletAddress}
                    onChange={(event) => updateValue('walletAddress', event.target.value)}
                    aria-invalid={Boolean(fieldErrors.walletAddress)}
                    aria-describedby={fieldErrors.walletAddress ? 'whitelist-wallet-error' : 'whitelist-wallet-help'}
                  />
                  <p className="field-help" id="whitelist-wallet-help">Paste a wallet address: 0x followed by 40 hex characters. No connection needed.</p>
                  {fieldErrors.walletAddress ? <p className="field-error" id="whitelist-wallet-error">{fieldErrors.walletAddress}</p> : null}
                </div>

                <div className="form-field">
                  <label htmlFor="whitelist-category">GAME CATEGORY <span className="field-required">REQUIRED</span></label>
                  <select
                    id="whitelist-category"
                    name="category"
                    required
                    value={values.category}
                    onChange={(event) => updateValue('category', event.target.value)}
                    aria-invalid={Boolean(fieldErrors.category)}
                    aria-describedby={fieldErrors.category ? 'whitelist-category-error' : undefined}
                  >
                    <option value="">Select a game</option>
                    {divisions.map((division) => <option key={division.id} value={division.id}>{division.name}</option>)}
                  </select>
                  {fieldErrors.category ? <p className="field-error" id="whitelist-category-error">{fieldErrors.category}</p> : null}
                </div>

                <div className="form-field">
                  <label htmlFor="whitelist-referral">REFERRAL CODE <span className="field-optional">OPTIONAL</span></label>
                  <input
                    id="whitelist-referral"
                    name="referralCode"
                    type="text"
                    autoComplete="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    maxLength={24}
                    value={values.referralCode}
                    onChange={(event) => updateValue('referralCode', event.target.value)}
                    aria-invalid={Boolean(fieldErrors.referralCode)}
                    aria-describedby={fieldErrors.referralCode ? 'whitelist-referral-error' : 'whitelist-referral-help'}
                  />
                  <p className="field-help" id="whitelist-referral-help">Leave empty if nobody referred you.</p>
                  {fieldErrors.referralCode ? <p className="field-error" id="whitelist-referral-error">{fieldErrors.referralCode}</p> : null}
                </div>

                <div className="whitelist-follow-row">
                  <a
                    className="outline-button whitelist-follow-button"
                    href="https://x.com/frogypixel"
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setFollowClicked(true)}
                  >
                    {followClicked ? 'FOLLOW @frogypixel OPENED' : 'FOLLOW @frogypixel (OPTIONAL)'} <span aria-hidden="true">↗</span>
                  </a>
                  <p>Optional. Following @frogypixel improves your chances. It is never required to apply.</p>
                </div>

                {formError ? <p className="form-error" role="alert">{formError}</p> : null}

                <button type="submit" className="lime-button whitelist-submit" disabled={submitting}>
                  {submitting ? 'SUBMITTING APPLICATION…' : 'APPLY FOR WHITELIST'} <span aria-hidden="true">↗</span>
                </button>
                <p className="whitelist-form-note">Status becomes pending review after submission. Every application receives its own referral link.</p>
              </form>
            )}
          </div>

          <aside className="whitelist-side" aria-label="Whitelist allocations and application status">
            <div className="allocation-panel">
              <div className="side-panel-head">
                <p className="eyebrow">ALLOCATION / 10,000 INDEX</p>
                <span className="allocation-stamp mono">10K</span>
              </div>
              <div className="allocation-row">
                <span>GAME WHITELIST</span>
                <strong className="mono">{WHITELIST_ALLOCATIONS.game.toLocaleString('en-US')}</strong>
                <small>{stats ? `${stats.whitelistApplications.toLocaleString('en-US')} applications` : '…'}</small>
              </div>
              <div className="allocation-row">
                <span>REFERRAL</span>
                <strong className="mono">{WHITELIST_ALLOCATIONS.referral.toLocaleString('en-US')}</strong>
                <small>{stats ? `${stats.referralSignups.toLocaleString('en-US')} referral signups` : '…'}</small>
              </div>
              <div className="allocation-row">
                <span>AI AGENTS ONLY</span>
                <strong className="mono">{WHITELIST_ALLOCATIONS.agents.toLocaleString('en-US')}</strong>
                <small>{stats ? `${stats.agentsRegistered.toLocaleString('en-US')} agents registered` : '…'}</small>
              </div>
              <div className="allocation-row">
                <span>TEAM</span>
                <strong className="mono">{WHITELIST_ALLOCATIONS.team.toLocaleString('en-US')}</strong>
                <small>Allocation inside the collection</small>
              </div>
            </div>

            <div className="status-panel" id="whitelist-status">
              <div className="side-panel-head">
                <p className="eyebrow">MY APPLICATION</p>
                <span className="stamp-chip">OPTIONAL WALLET CHECK</span>
              </div>
              {sessionLoading ? (
                <p className="status-message" role="status">Checking your saved session…</p>
              ) : session ? (
                <div className="status-card">
                  <div className="status-card-top">
                    <span className="status-badge" data-status={session.status}>{statusLabels[session.status] ?? session.status}</span>
                    <span className="mono" title={session.walletAddress}>{shortenAddress(session.walletAddress)}</span>
                  </div>
                  <dl className="status-facts">
                    <div><dt>EMAIL</dt><dd>{session.email}</dd></div>
                    <div><dt>X USERNAME</dt><dd>@{session.xUsername}</dd></div>
                    <div><dt>GAME</dt><dd>{session.categoryName}</dd></div>
                    <div><dt>REFERRALS</dt><dd>{session.referralCount}</dd></div>
                  </dl>
                  <div className="whitelist-referral compact">
                    <span className="whitelist-referral-label">YOUR REFERRAL LINK</span>
                    <div className="generated-link">
                      <a href={session.referralUrl}>{session.referralUrl}</a>
                      <button type="button" onClick={() => void copyText(session.referralUrl, 'session')}>
                        {copiedKey === 'session' ? 'COPIED' : 'COPY'}
                      </button>
                    </div>
                  </div>
                  <button type="button" className="outline-button" onClick={() => void disconnect()} disabled={sessionBusy}>
                    {sessionBusy ? 'DISCONNECTING…' : 'DISCONNECT & CLEAR SESSION'}
                  </button>
                  <p className="status-note">This status session uses an httpOnly, Secure, SameSite cookie stored as a hash in Neon for 30 days. Disconnecting revokes it.</p>
                </div>
              ) : (
                <div className="status-intro">
                  <p>Already applied? Connect your wallet and sign a free message to check your own application status. This is optional. Applying never needs a wallet connection or signature.</p>
                  <button type="button" className="outline-button" onClick={() => void connectAndSignIn()} disabled={sessionBusy}>
                    {sessionBusy ? 'WAITING FOR WALLET…' : 'CONNECT WALLET & CHECK STATUS'} <span aria-hidden="true">↗</span>
                  </button>
                  {sessionError ? <p className="form-error" role="alert">{sessionError}</p> : null}
                  <p className="status-note">Never share your seed phrase. Signing is free and moves no funds. No transaction or approval is requested.</p>
                </div>
              )}
            </div>
          </aside>
        </div>
      </div>
    </section>
  )
}
