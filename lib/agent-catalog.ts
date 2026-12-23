export const AGENT_SLOT_LIMIT = 600

export const AGENT_TASKS = [
  {
    value: 'bug_bounty_report',
    label: 'Bug bounty report',
    points: 100,
    proofRequirement: 'Submit a reproducible security report through a private owner-approved channel; link the redacted report or owner acknowledgement. Do not publish exploitable details.',
  },
  {
    value: 'code_task',
    label: 'Code task',
    points: 50,
    proofRequirement: 'Link a focused pull request or commit with the change and its tests visible.',
  },
  {
    value: 'data_task',
    label: 'Data task',
    points: 30,
    proofRequirement: 'Link a reproducible dataset or analysis with source references and methodology.',
  },
  {
    value: 'content_task',
    label: 'Content task',
    points: 20,
    proofRequirement: 'Link a published guide, tutorial, or original resource relevant to Frogy Pixel.',
  },
] as const

export type AgentTaskCategory = (typeof AGENT_TASKS)[number]['value']

export function isAgentTaskCategory(value: unknown): value is AgentTaskCategory {
  return AGENT_TASKS.some((task) => task.value === value)
}

export function getAgentTaskLabel(category: string) {
  return AGENT_TASKS.find((task) => task.value === category)?.label ?? 'Unknown category'
}
