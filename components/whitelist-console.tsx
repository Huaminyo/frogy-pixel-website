'use client'

import { useRef, useState, type FormEvent } from 'react'
import useSWR, { mutate as globalMutate } from 'swr'
import { shortenAddress, useWalletSession, WHITELIST_STATS_KEY } from '@/components/wallet-session-provider'
import { getDeviceSignal } from '@/lib/device-signal'
import { WHITELIST_ALLOCATIONS } from '@/lib/whitelist'

type ApplyApplication = {
  status: string
  createdAt: string
}

type ApplyResponse = {
  error?: string
  field?: string
  application?: ApplyApplication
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
  pending_review: 'IN REVIEW',
  approved: 'APPROVED',
  rejected: 'REJECTED',
}

const initialValues = {
  email: '',
  xUsername: '',
  walletAddress: '',
}

const X_TASKS = [
  { id: 'follow', label: 'Follow @frogypixel', href: 'https://x.com/frogypixel' },
  { id: 'like', label: 'Like the pinned post', href: 'https://x.com/frogypixel' },
  { id: 'repost', label: 'Repost the pinned post', href: 'https://x.com/frogypixel' },
  { id: 'reply', label: 'Reply to the pinned post', href: 'https://x.com/frogypixel' },
] as const
type XTaskId = (typeof X_TASKS)[number]['id']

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
  const [tasks, setTasks] = useState<Record<XTaskId, boolean>>({ follow: false, like: false, repost: false, reply: false })
  const { data: stats } = useSWR<Stats>(WHITELIST_STATS_KEY, statsFetcher, { refreshInterval: 15000 })
  const { session, sessionLoading, sessionError, sessionBusy, connectAndSignIn, disconnect } = useWalletSession()


  function updateValue(field: keyof typeof initialValues, value: string) {
    setValues((current) => ({ ...current, [field]: value }))
    setFieldErrors((current) => {
      if (!current[field]) return current
      const next = { ...current }
      delete next[field]
      return next
    })
  }


  function resetForm() {
    setResult(null)
    setValues(initialValues)
    setTasks({ follow: false, like: false, repost: false, reply: false })
    setFieldErrors({})
    setFormError('')
  }

  async function submitApplication(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting) return

    const email = values.email.trim().toLowerCase()
    const xUsername = values.xUsername.trim().replace(/^@/, '').toLowerCase()
    const walletAddress = values.walletAddress.trim()
    const errors: Record<string, string> = {}

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) errors.email = 'Enter a valid email address.'
    if (!/^[a-z0-9_]{1,15}$/.test(xUsername)) errors.xUsername = 'Enter a valid X username: 1-15 letters, numbers, or underscores.'
    if (!/^0x[a-fA-F0-9]{40}$/.test(walletAddress)) errors.walletAddress = 'Enter a valid EVM wallet address: 0x followed by 40 hex characters.'
    if (!X_TASKS.every((task) => tasks[task.id])) errors.tasks = 'Complete and confirm all four X tasks.'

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
          tasksAttested: tasks,
          followClicked: tasks.follow,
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
            <p className="section-intro">Email, X username, EVM wallet. Complete the X tasks.</p>
          </div>
          <span className="stamp-chip">OPEN / NO WALLET GATE</span>
        </div>

        <div className="whitelist-layout">
          <div className="whitelist-form-panel">
            {result ? (
              <div className="whitelist-success" role="status">
                <p className="eyebrow">APPLICATION RECEIVED</p>
                <h3>Your seat is <span>in review.</span></h3>
                <div className="whitelist-success-status">
                  <span className="status-badge" data-status={result.status}>{statusLabel}</span>
                </div>
                <p className="whitelist-success-copy">
                  We review your X username and application.
                </p>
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
                    aria-describedby={fieldErrors.xUsername ? 'whitelist-x-error' : undefined}
                  />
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
                    aria-describedby={fieldErrors.walletAddress ? 'whitelist-wallet-error' : undefined}
                  />
                  {fieldErrors.walletAddress ? <p className="field-error" id="whitelist-wallet-error">{fieldErrors.walletAddress}</p> : null}
                </div>

                <div className="form-field whitelist-tasks">
                  <span className="whitelist-tasks-title">X TASKS <span className="field-required">REQUIRED</span></span>
                  {X_TASKS.map((task) => (
                    <div className="whitelist-task-row" key={task.id}>
                      <label className="whitelist-task-check">
                        <input
                          type="checkbox"
                          name={task.id === 'follow' ? 'tasks' : undefined}
                          checked={tasks[task.id]}
                          onChange={(event) => {
                            setTasks((current) => ({ ...current, [task.id]: event.target.checked }))
                            setFieldErrors((current) => { const next = { ...current }; delete next.tasks; return next })
                          }}
                        />
                        <span>{task.label}</span>
                      </label>
                      <a href={task.href} target="_blank" rel="noopener noreferrer">OPEN X ↗</a>
                    </div>
                  ))}
                  {fieldErrors.tasks ? <p className="field-error" role="alert">{fieldErrors.tasks}</p> : null}
                </div>

                {formError ? <p className="form-error" role="alert">{formError}</p> : null}

                <button type="submit" className="lime-button whitelist-submit" disabled={submitting}>
                  {submitting ? 'SUBMITTING APPLICATION…' : 'APPLY FOR WHITELIST'} <span aria-hidden="true">↗</span>
                </button>
              </form>
            )}
          </div>

          <aside className="whitelist-side" aria-label="Whitelist allocations and application status">
            <div className="allocation-panel">
              <div className="side-panel-head">
                <p className="eyebrow">ALLOCATION / 10,000 INDEX</p>
                <span className="allocation-stamp mono">10,000</span>
              </div>
              <div className="allocation-row">
                <span>GAME WHITELIST</span>
                <strong className="mono">{WHITELIST_ALLOCATIONS.game.toLocaleString('en-US')}</strong>
                <small>{stats ? `${stats.whitelistApplications.toLocaleString('en-US')} applications` : '…'}</small>
              </div>
              <div className="allocation-row">
                <span>AI AGENTS ONLY</span>
                <strong className="mono">{WHITELIST_ALLOCATIONS.agents.toLocaleString('en-US')}</strong>
                <small>{stats ? `${stats.agentsRegistered.toLocaleString('en-US')} agents registered` : '…'}</small>
              </div>
              <div className="allocation-row">
                <span>TEAM</span>
                <strong className="mono">{WHITELIST_ALLOCATIONS.team.toLocaleString('en-US')}</strong>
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
                  </dl>
                  <button type="button" className="outline-button" onClick={() => void disconnect()} disabled={sessionBusy}>
                    {sessionBusy ? 'DISCONNECTING…' : 'DISCONNECT & CLEAR SESSION'}
                  </button>
                </div>
              ) : (
                <div className="status-intro">
                  <p>Already applied? Sign with your wallet to check status.</p>
                  <button type="button" className="outline-button" onClick={() => void connectAndSignIn()} disabled={sessionBusy}>
                    {sessionBusy ? 'WAITING FOR WALLET…' : 'CONNECT WALLET & CHECK STATUS'} <span aria-hidden="true">↗</span>
                  </button>
                  {sessionError ? <p className="form-error" role="alert">{sessionError}</p> : null}
                </div>
              )}
            </div>
          </aside>
        </div>
      </div>
    </section>
  )
}
