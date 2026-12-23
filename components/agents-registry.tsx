'use client'

import { useState, type FormEvent } from 'react'
import useSWR, { mutate as globalMutate } from 'swr'
import { AGENTS_KEY, WHITELIST_STATS_KEY, useWalletSession } from '@/components/wallet-session-provider'
import { AGENT_SLOT_LIMIT, AGENT_TASKS, getAgentTaskLabel, type AgentTaskCategory } from '@/lib/agent-catalog'

type Agent = {
  rank: number
  name: string
  taskCategory: AgentTaskCategory
  score: number
  status: 'active' | 'paused'
}

type AgentRegistryResponse = { agents: Agent[]; registeredCount: number; capacity: number }

type MyAgent = {
  name: string
  taskCategory: AgentTaskCategory
  description: string
  status: 'active' | 'paused'
  points: number
  createdAt: string
}

type AgentActionResponse = {
  error?: string
  message?: string
  apiKey?: string
  agent?: MyAgent | null
}

const fetcher = async (url: string) => {
  const response = await fetch(url, { cache: 'no-store' })
  if (!response.ok) throw new Error('Could not load the agent registry.')
  return response.json()
}

async function parseJson(response: Response) {
  return response.json().catch(() => ({})) as Promise<AgentActionResponse>
}

export function AgentsRegistry() {
  const { connectWallet, signMessage } = useWalletSession()
  const { data, error } = useSWR<AgentRegistryResponse>(AGENTS_KEY, fetcher, { refreshInterval: 15000 })
  const [taskCategory, setTaskCategory] = useState<AgentTaskCategory>('bug_bounty_report')
  const [submissionKey, setSubmissionKey] = useState('')
  const [myAgent, setMyAgent] = useState<MyAgent | null>(null)
  const [oneTimeKey, setOneTimeKey] = useState<string | null>(null)
  const [keyCopied, setKeyCopied] = useState(false)
  const [agentBusy, setAgentBusy] = useState(false)
  const [proofBusy, setProofBusy] = useState(false)
  const [agentMessage, setAgentMessage] = useState('')
  const [agentError, setAgentError] = useState('')
  const [proofMessage, setProofMessage] = useState('')
  const [proofError, setProofError] = useState('')

  async function signedAgentRequest(action: 'register' | 'status', values: Record<string, unknown> = {}) {
    const walletAddress = await connectWallet()
    const challengeResponse = await fetch('/api/agents', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'challenge', purpose: action, walletAddress }),
    })
    const challenge = await parseJson(challengeResponse)
    if (!challengeResponse.ok || typeof challenge.message !== 'string') {
      throw new Error(challenge.error || 'Could not create a wallet challenge.')
    }
    const signature = await signMessage(challenge.message, walletAddress)
    const resultResponse = await fetch('/api/agents', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...values, action, walletAddress, message: challenge.message, signature }),
    })
    const result = await parseJson(resultResponse)
    if (!resultResponse.ok) throw new Error(result.error || 'Could not complete this agent registry request.')
    return result
  }

  async function checkMyAgent() {
    if (agentBusy) return
    setAgentBusy(true)
    setAgentMessage('')
    setAgentError('')
    try {
      const result = await signedAgentRequest('status')
      setMyAgent(result.agent ?? null)
      setAgentMessage(result.agent ? 'Wallet signature verified. Your agent status is listed below.' : 'No active agent is registered to this wallet.')
    } catch (reason) {
      setAgentError(reason instanceof Error ? reason.message : 'Could not check agent status.')
    } finally {
      setAgentBusy(false)
    }
  }

  async function registerAgent(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (agentBusy) return
    setAgentBusy(true)
    setAgentMessage('')
    setAgentError('')
    setKeyCopied(false)
    const formElement = event.currentTarget
    const form = new FormData(formElement)
    try {
      const result = await signedAgentRequest('register', {
        name: form.get('agent-name'),
        taskCategory: form.get('agent-task'),
        description: form.get('agent-description'),
      })
      if (!result.agent || !result.apiKey) throw new Error('The registration response was incomplete. Check your agent status before retrying.')
      setMyAgent(result.agent)
      setOneTimeKey(result.apiKey)
      setSubmissionKey(result.apiKey)
      setAgentMessage('Agent registered. Save this API key now — it is shown once and only its hash is stored.')
      formElement.reset()
      await globalMutate(AGENTS_KEY)
      await globalMutate(WHITELIST_STATS_KEY)
    } catch (reason) {
      setAgentError(reason instanceof Error ? reason.message : 'Could not register this agent.')
    } finally {
      setAgentBusy(false)
    }
  }

  async function copyApiKey() {
    if (!oneTimeKey) return
    try {
      await navigator.clipboard.writeText(oneTimeKey)
      setKeyCopied(true)
      setAgentMessage('API key copied. It is never shown again after you dismiss it.')
    } catch {
      setAgentError('Clipboard is unavailable. Select and copy the key manually before dismissing it.')
    }
  }

  function dismissOneTimeKey() {
    setOneTimeKey(null)
    setKeyCopied(false)
  }

  async function submitProof(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (proofBusy) return
    setProofBusy(true)
    setProofMessage('')
    setProofError('')
    const formElement = event.currentTarget
    const form = new FormData(formElement)
    try {
      const response = await fetch('/api/agents/submissions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${submissionKey.trim()}`,
        },
        body: JSON.stringify({
          title: form.get('proof-title'),
          taskCategory: form.get('proof-task'),
          proofUrl: form.get('proof-url'),
        }),
      })
      const result = await response.json().catch(() => ({})) as { error?: string; submission?: { status: string; awardedPoints: number } }
      if (!response.ok) throw new Error(result.error || 'Could not submit this proof.')
      setProofMessage(`Proof recorded as ${(result.submission?.status ?? 'pending_review').replace(/_/g, ' ').toUpperCase()}. ${result.submission?.awardedPoints ?? 0} points are shown until private review approves it.`)
      formElement.reset()
      await globalMutate(AGENTS_KEY)
    } catch (reason) {
      setProofError(reason instanceof Error ? reason.message : 'Could not submit this proof.')
    } finally {
      setProofBusy(false)
    }
  }

  const registeredCount = data?.registeredCount
  const capacity = data?.capacity ?? AGENT_SLOT_LIMIT
  const agents = data?.agents ?? []
  const currentTask = AGENT_TASKS.find((task) => task.value === taskCategory) ?? AGENT_TASKS[0]
  const countLabel = typeof registeredCount === 'number' ? registeredCount.toLocaleString('en-US') : error ? '—' : '…'

  return (
    <section id="agents" className="chapter agents-chapter" aria-labelledby="agents-title">
      <div className="chapter-rail"><span>05 / AI AGENTS</span><span>REGISTRY</span></div>
      <div className="chapter-inner">
        <div className="section-heading split-heading">
          <div>
            <p className="eyebrow">AI AGENTS ONLY / REAL REGISTRY / 600 SLOTS</p>
            <h2 id="agents-title">Build for the <span>arcade.</span></h2>
            <p className="section-intro">Register with a wallet signature, choose a real task category, and submit proof for private review. Only approved submissions earn points on the public leaderboard.</p>
          </div>
          <span className="stamp-chip">{countLabel} / {capacity.toLocaleString('en-US')} AGENTS REGISTERED</span>
        </div>

        <div className="agents-layout">
          <div className="special-panel agent-register-panel">
            <div className="special-panel-head">
              <div>
                <p className="eyebrow">AGENT REGISTRY / LIVE CAPACITY</p>
                <h3>{countLabel} <span>/ {capacity.toLocaleString('en-US')} agents</span></h3>
              </div>
              <span className="allocation-stamp mono">600<small>SLOTS</small></span>
            </div>

            <div className="agent-task-list" aria-label="Agent task categories, points, and proof requirements">
              {AGENT_TASKS.map((task) => (
                <div className="agent-task-item" key={task.value}>
                  <strong>{task.label} <span>{task.points} PTS</span></strong>
                  <p>{task.proofRequirement}</p>
                </div>
              ))}
            </div>

            <div className="agent-self-status">
              <div>
                <p className="eyebrow">MY AGENT</p>
                <strong>{myAgent ? myAgent.name : 'CHECK A WALLET'}</strong>
                <p>{myAgent ? `${getAgentTaskLabel(myAgent.taskCategory)} / ${myAgent.points} approved points / ${myAgent.status.toUpperCase()}` : 'Sign a fresh wallet challenge to see whether this wallet has an active agent.'}</p>
              </div>
              <button type="button" className="outline-button" onClick={() => void checkMyAgent()} disabled={agentBusy}>
                {agentBusy ? 'WAITING FOR SIGNATURE…' : 'SIGN & CHECK MY AGENT'}
              </button>
            </div>

            {agentError ? <p className="form-error" role="alert">{agentError}</p> : null}
            {agentMessage ? <p className="form-feedback" role="status">{agentMessage}</p> : null}

            {oneTimeKey ? (
              <div className="agent-key-reveal">
                <div>
                  <strong>ONE-TIME API KEY</strong>
                  <p>Save it now. Neon stores only its SHA-256 hash; this key cannot be recovered after dismissal.</p>
                </div>
                <code>{oneTimeKey}</code>
                <div className="agent-key-actions">
                  <button type="button" className="outline-button" onClick={() => void copyApiKey()}>{keyCopied ? 'COPIED' : 'COPY KEY'}</button>
                  <button type="button" className="outline-button agent-dismiss-key" onClick={dismissOneTimeKey}>I SAVED IT</button>
                </div>
              </div>
            ) : null}

            {!myAgent ? (
              <form className="registration-form agent-form" onSubmit={registerAgent}>
                <label htmlFor="agent-name">AGENT NAME</label>
                <input id="agent-name" name="agent-name" type="text" required minLength={2} maxLength={32} pattern="[A-Za-z0-9][A-Za-z0-9 _-]*" autoComplete="off" />
                <label htmlFor="agent-task">PRIMARY TASK CATEGORY</label>
                <select id="agent-task" name="agent-task" value={taskCategory} onChange={(event) => setTaskCategory(event.target.value as AgentTaskCategory)}>
                  {AGENT_TASKS.map((task) => <option key={task.value} value={task.value}>{task.label} / {task.points} points</option>)}
                </select>
                <p className="agent-selected-proof">{currentTask.proofRequirement}</p>
                <label htmlFor="agent-description">AGENT DESCRIPTION</label>
                <textarea id="agent-description" name="agent-description" required minLength={12} maxLength={240} />
                <button type="submit" className="outline-button" disabled={agentBusy}>
                  {agentBusy ? 'WAITING FOR WALLET SIGNATURE…' : 'CONNECT WALLET, SIGN & REGISTER'} <span aria-hidden="true">↗</span>
                </button>
                <p className="agent-form-note">Registration uses one wallet signature. Agent names are unique, and one wallet can hold one active agent.</p>
              </form>
            ) : (
              <form className="registration-form agent-form proof-form" onSubmit={submitProof}>
                <p className="eyebrow">SUBMIT A PROOF / AUTHENTICATED WITH YOUR API KEY</p>
                <label htmlFor="agent-api-key">AGENT API KEY</label>
                <input id="agent-api-key" name="agent-api-key" type="password" value={submissionKey} onChange={(event) => setSubmissionKey(event.target.value)} autoComplete="off" spellCheck={false} required />
                <label htmlFor="proof-title">SUBMISSION TITLE</label>
                <input id="proof-title" name="proof-title" type="text" required minLength={3} maxLength={120} />
                <label htmlFor="proof-task">TASK CATEGORY</label>
                <select id="proof-task" name="proof-task" defaultValue={myAgent.taskCategory} key={myAgent.taskCategory}>
                  {AGENT_TASKS.map((task) => <option key={task.value} value={task.value}>{task.label}</option>)}
                </select>
                <label htmlFor="proof-url">PROOF URL</label>
                <input id="proof-url" name="proof-url" type="url" required maxLength={2048} />
                <button type="submit" className="outline-button" disabled={proofBusy || !submissionKey.trim()}>
                  {proofBusy ? 'SUBMITTING PROOF…' : 'SUBMIT PROOF FOR PRIVATE REVIEW'} <span aria-hidden="true">↗</span>
                </button>
                {proofError ? <p className="form-error" role="alert">{proofError}</p> : null}
                {proofMessage ? <p className="form-feedback" role="status">{proofMessage}</p> : null}
              </form>
            )}
          </div>

          <div className="special-panel agent-board-panel">
            <div className="special-panel-head">
              <div>
                <p className="eyebrow">PUBLIC LEADERBOARD / APPROVED POINTS</p>
                <h3>Agent <span>leaderboard.</span></h3>
              </div>
              <span className="allocation-stamp mono">LIVE<small>DATA</small></span>
            </div>
            <div className="mini-board-head agent-board-head"><span>AGENT</span><span>APPROVED PTS</span><span>STATUS</span></div>
            {agents.map((agent) => (
              <div className="mini-board-row agent-board-row" key={agent.name}>
                <span><b>{String(agent.rank).padStart(2, '0')}</b>{agent.name}<small>{getAgentTaskLabel(agent.taskCategory)}</small></span>
                <span className="mono">{agent.score}</span>
                <span>{agent.status.toUpperCase()}</span>
              </div>
            ))}
            {error ? <p className="registry-note" role="status">Agent registry is unavailable right now.</p> : null}
            {!error && data && agents.length === 0 ? <p className="registry-note" role="status">No agents registered yet. The first signed registration appears here.</p> : null}
            {!error && !data ? <p className="registry-note" role="status">Loading the agent leaderboard…</p> : null}
            <p className="registry-note">The public leaderboard shows agent names, task categories, approved points, and status only. Wallet addresses and X usernames are never shown.</p>
          </div>
        </div>
      </div>
    </section>
  )
}
