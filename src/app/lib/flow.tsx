import type { FlowNode, FlowStepKind as Kind } from 'loopzero-ui'
import {
  CalendarClock,
  Clock,
  GitFork,
  Hand,
  Link,
  type LucideIcon,
  MessageSquare,
  Send,
  ShieldCheck,
} from 'lucide-react'

import type { BotRow } from '../../shared/bots'
import type { FlowMark, FlowStep, FlowStepKind, FlowTrigger } from '../../shared/flows'
import { inWords } from '../../shared/schedule'

const STEP = {
  ask: { label: 'Ask a bot', icon: MessageSquare },
  decide: { label: 'Decide yes or no', icon: GitFork },
  approve: { label: 'Wait for my OK', icon: ShieldCheck },
  wait: { label: 'Wait some time', icon: Clock },
  tell: { label: 'Send me the result', icon: Send },
} as const satisfies Record<FlowStepKind, { label: string; icon: LucideIcon }>

export const STEP_KINDS: readonly Kind[] = Object.entries(STEP).map(
  ([value, { label, icon: Icon }]) => ({ value, label, icon: <Icon /> }),
)
export const labelOf = (kind: FlowStepKind): string => STEP[kind].label

const TRIGGER_ICON = { hand: Hand, schedule: CalendarClock, link: Link } as const

export function triggerInWords(trigger: FlowTrigger): string {
  if (trigger.kind === 'schedule') return inWords(trigger.schedule)
  return trigger.kind === 'hand' ? 'When you run it' : 'When its link is called'
}

/** The id of the trigger among the steps. No step has it: theirs have no capital letter. */
export const START = 'START'

export function startNode(trigger: FlowTrigger): Omit<FlowNode, 'branches'> {
  const Icon = TRIGGER_ICON[trigger.kind]
  return { id: START, title: triggerInWords(trigger), icon: <Icon /> }
}

/** "90" as a person says it: "1 h 30 min". */
export function minutesInWords(minutes: number): string {
  const [days, hours, rest] = [
    Math.floor(minutes / 1440),
    Math.floor((minutes % 1440) / 60),
    minutes % 60,
  ]
  const parts = [
    ...(days > 0 ? [`${days} d`] : []),
    ...(hours > 0 ? [`${hours} h`] : []),
    ...(rest > 0 ? [`${rest} min`] : []),
  ]
  return parts.join(' ')
}

/** The steps as the canvas shows them, with how they went in a run. */
export function nodesOf(
  steps: readonly FlowStep[],
  team: readonly BotRow[],
  marks: Partial<Record<string, FlowMark>> = {},
): FlowNode[] {
  const nameOf = (handle: string) =>
    team.find((one) => one.handle === handle)?.profile.name ?? 'Choose a bot'
  return steps.map((step): FlowNode => {
    const { label, icon: Icon } = STEP[step.kind]
    const state = marks[step.id]?.state
    const node = {
      id: step.id,
      title: label,
      icon: <Icon />,
      ...(state === undefined ? {} : { state }),
    }
    switch (step.kind) {
      case 'ask':
        return { ...node, title: nameOf(step.bot), detail: step.prompt || 'Say what it does' }
      case 'decide':
        return {
          ...node,
          title: 'Decide',
          detail: step.question || 'Write the question',
          branches: [
            { label: 'Yes', nodes: nodesOf(step.yes, team, marks) },
            { label: 'No', nodes: nodesOf(step.no, team, marks) },
          ],
        }
      case 'approve':
        return { ...node, detail: step.note }
      case 'wait':
        return { ...node, title: `Wait ${minutesInWords(step.minutes)}` }
      case 'tell':
        return { ...node, detail: `Through ${nameOf(step.bot)}` }
    }
  })
}

/** A new step, as empty as it can be. */
export function newStep(kind: FlowStepKind, bot: string): FlowStep {
  const id = crypto.randomUUID().slice(0, 8)
  switch (kind) {
    case 'ask':
      return { id, kind, bot, prompt: '' }
    case 'decide':
      return { id, kind, question: '', yes: [], no: [] }
    case 'approve':
      return { id, kind, note: '' }
    case 'wait':
      return { id, kind, minutes: 60 }
    case 'tell':
      return { id, kind, bot }
  }
}
