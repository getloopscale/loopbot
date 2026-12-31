import type { BotRoutineSchedule } from 'loopzero-ui'

/** One step of a flow. Every step gets the text of the one before, and gives a text to the next. */
export type FlowStep =
  /** A bot does something with the text. Its answer is the new text. */
  | { id: string; kind: 'ask'; bot: string; prompt: string }
  /** The model answers yes or no about the text, which goes on as it is. */
  | { id: string; kind: 'decide'; question: string; yes: FlowStep[]; no: FlowStep[] }
  /** The owner reads the text and says whether the flow goes on. */
  | { id: string; kind: 'approve'; note: string }
  | { id: string; kind: 'wait'; minutes: number }
  /** The text goes to the owner, in the chat apps of a bot. */
  | { id: string; kind: 'tell'; bot: string }
export type FlowStepKind = FlowStep['kind']

export type FlowTrigger =
  | { kind: 'hand' }
  | { kind: 'schedule'; schedule: BotRoutineSchedule; timezone: string }
  /** Another program calls the link of the flow. */
  | { kind: 'link' }

export interface FlowText {
  name: string
  trigger: FlowTrigger
  steps: FlowStep[]
}

export interface Flow extends FlowText {
  id: string
  /** Whether its trigger starts it. By hand it always starts. */
  enabled: boolean
}

export type FlowRunState = 'running' | 'waiting' | 'done' | 'failed' | 'stopped'

/** How a step went in a run. */
export interface FlowMark {
  state: 'running' | 'waiting' | 'done' | 'failed'
  /** What the step gave, or why it failed. */
  text?: string
  /** What `decide` answered. */
  yes?: boolean
}

export interface FlowRun {
  id: string
  at: string
  state: FlowRunState
  /** The steps as they were when it started: the flow may have changed since. */
  steps: FlowStep[]
  /** By step. */
  marks: Partial<Record<string, FlowMark>>
}

export interface FlowRow {
  id: string
  name: string
  enabled: boolean
  trigger: FlowTrigger
  nextAt?: string
  last?: Pick<FlowRun, 'state' | 'at'>
  /** A run of it waits for the owner. */
  waiting: boolean
}

export interface FlowView extends Flow {
  /** The path another program calls. Only with that trigger. */
  link?: string
  /** The latest first. */
  runs: FlowRun[]
}

/** Which list of steps: the main one, or a way of a `decide`. */
export interface FlowLine {
  id: string
  way: 'yes' | 'no'
}

/** Every step, also the ones inside the ways. */
export const allSteps = (steps: readonly FlowStep[]): FlowStep[] =>
  steps.flatMap((one) =>
    one.kind === 'decide' ? [one, ...allSteps(one.yes), ...allSteps(one.no)] : [one],
  )

/** The list that holds `id`, and every list around it, changed by `change`. */
function changeLists(
  steps: readonly FlowStep[],
  change: (list: FlowStep[]) => FlowStep[],
): FlowStep[] {
  return change(
    steps.map((one) =>
      one.kind === 'decide'
        ? { ...one, yes: changeLists(one.yes, change), no: changeLists(one.no, change) }
        : one,
    ),
  )
}

export function insertStep(
  steps: readonly FlowStep[],
  step: FlowStep,
  index: number,
  line?: FlowLine,
): FlowStep[] {
  if (line === undefined) return steps.toSpliced(index, 0, step)
  return changeLists(steps, (list) =>
    list.map((one) =>
      one.kind === 'decide' && one.id === line.id
        ? { ...one, [line.way]: one[line.way].toSpliced(index, 0, step) }
        : one,
    ),
  )
}

export const replaceStep = (steps: readonly FlowStep[], next: FlowStep): FlowStep[] =>
  changeLists(steps, (list) => list.map((one) => (one.id === next.id ? next : one)))

/** Take a step out, with everything inside it. */
export const removeStep = (steps: readonly FlowStep[], id: string): FlowStep[] =>
  changeLists(steps, (list) => list.filter((one) => one.id !== id))

/** Change places with the step before (-1) or after (1) in the same list. */
export const moveStep = (steps: readonly FlowStep[], id: string, by: -1 | 1): FlowStep[] =>
  changeLists(steps, (list) => {
    const at = list.findIndex((one) => one.id === id)
    const [moved, other] = [list[at], list[at + by]]
    if (moved === undefined || other === undefined) return list
    return list.with(at, other).with(at + by, moved)
  })

/** Where a step is in its list. */
export function placeOf(
  steps: readonly FlowStep[],
  id: string,
): { first: boolean; last: boolean } | undefined {
  const at = steps.findIndex((one) => one.id === id)
  if (at !== -1) return { first: at === 0, last: at === steps.length - 1 }
  for (const one of steps) {
    const found = one.kind === 'decide' ? (placeOf(one.yes, id) ?? placeOf(one.no, id)) : undefined
    if (found !== undefined) return found
  }
  return undefined
}

/** What a step still needs before the flow can run, for the owner to read. */
export function missingIn(step: FlowStep, bots: ReadonlySet<string>): string | undefined {
  switch (step.kind) {
    case 'ask':
      if (step.prompt.trim() === '') return 'Write what the bot does in this step.'
      return bots.has(step.bot) ? undefined : 'Choose a bot that is in the team.'
    case 'decide':
      return step.question.trim() === '' ? 'Write the question this step decides.' : undefined
    case 'tell':
      return bots.has(step.bot) ? undefined : 'Choose a bot that is in the team.'
    case 'approve':
    case 'wait':
      return undefined
  }
}
