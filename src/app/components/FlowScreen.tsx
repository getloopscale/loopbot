import {
  Badge,
  Button,
  Dialog,
  DropdownMenu,
  FlowCanvas,
  Input,
  Markdown,
  Switch,
} from 'loopzero-ui'
import { ChevronDown } from 'lucide-react'
import { useState } from 'react'

import type { BotRow } from '../../shared/bots'
import {
  allSteps,
  type FlowRun,
  type FlowStep,
  type FlowStepKind,
  type FlowText,
  type FlowView,
  insertStep,
  moveStep,
  placeOf,
  removeStep,
  replaceStep,
} from '../../shared/flows'
import { useSend } from '../hooks/use-send'
import { useServer } from '../hooks/use-server'
import { api } from '../lib/api'
import { labelOf, newStep, nodesOf, START, startNode, STEP_KINDS } from '../lib/flow'
import { shortTime } from '../lib/time'
import { FlowStepForm } from './FlowStepForm'
import { FlowTriggerForm } from './FlowTriggerForm'
import { RUN } from './Flows'
import { Problem } from './Problem'
import { ScreenHeader } from './ScreenHeader'

/** One flow: its steps to change, or how a run of it went. */
export function FlowScreen({
  id,
  team,
  onClose,
}: {
  id: string
  team: readonly BotRow[]
  onClose: () => void
}) {
  const path = `/flows/${encodeURIComponent(id)}`
  const { data: flow, error, refresh } = useServer<FlowView>(path)
  const { busy, error: refused, run } = useSend()
  /** What the owner changed and did not save. */
  const [draft, setDraft] = useState<FlowText>()
  const [selected, setSelected] = useState<string>()
  /** The run on screen, by its id. Without one, the flow is open to change. */
  const [shown, setShown] = useState<string>()
  const [deleting, setDeleting] = useState(false)

  if (flow === undefined) {
    return (
      <>
        <ScreenHeader onBack={onClose}>
          <Button variant="ghost" size="sm" onClick={onClose}>
            All flows
          </Button>
        </ScreenHeader>
        <div className="p-6">
          <Problem>{error}</Problem>
        </div>
      </>
    )
  }

  const { name, trigger, steps } = draft ?? flow
  const change = (next: Partial<FlowText>) => setDraft({ name, trigger, steps, ...next })
  const past = flow.runs.find((one) => one.id === shown)
  const step = allSteps(past?.steps ?? steps).find((one) => one.id === selected)

  async function save(enabled = flow?.enabled ?? false) {
    await api(path, 'PUT', { name, trigger, steps, enabled })
    await refresh()
    setDraft(undefined)
  }
  const show = (one: string | undefined, at?: string) => {
    setShown(one)
    setSelected(at)
  }

  return (
    <>
      <ScreenHeader onBack={onClose}>
        <Button variant="ghost" size="sm" className="max-md:hidden" onClick={onClose}>
          All flows
        </Button>
        <Input
          aria-label="Name of the flow"
          className="w-0 min-w-28 max-w-72 flex-1"
          maxLength={80}
          value={name}
          disabled={past !== undefined}
          onChange={(event) => change({ name: event.target.value })}
        />
        <span className="flex-1 max-md:hidden" />
        {trigger.kind === 'hand' ? null : (
          <label className="flex items-center gap-2 text-sm">
            On
            <Switch
              checked={flow.enabled}
              disabled={busy}
              onCheckedChange={(on) => void run(() => save(on))}
            />
          </label>
        )}
        <DropdownMenu>
          <DropdownMenu.Trigger asChild>
            <Button variant="ghost" size="sm">
              Runs <ChevronDown />
            </Button>
          </DropdownMenu.Trigger>
          <DropdownMenu.Content align="end">
            {flow.runs.length === 0 ? (
              <DropdownMenu.Label>It did not run yet</DropdownMenu.Label>
            ) : null}
            {flow.runs.map((one) => (
              <DropdownMenu.Item key={one.id} onSelect={() => show(one.id)}>
                <span className="flex-1">{RUN[one.state].label}</span>
                <span className="text-muted-foreground">{shortTime(one.at)}</span>
              </DropdownMenu.Item>
            ))}
            <DropdownMenu.Separator />
            <DropdownMenu.Item onSelect={() => setDeleting(true)}>Delete flow</DropdownMenu.Item>
          </DropdownMenu.Content>
        </DropdownMenu>
        {draft === undefined ? null : (
          <Button
            variant="secondary"
            size="sm"
            disabled={busy || name.trim() === ''}
            onClick={() => void run(() => save())}
          >
            Save
          </Button>
        )}
        <Button
          size="sm"
          disabled={busy || steps.length === 0}
          onClick={() =>
            void run(async () => {
              if (draft !== undefined) await save()
              const started = await api<{ id: string }>(`${path}/runs`, 'POST')
              await refresh()
              show(started.id)
            })
          }
        >
          Run now
        </Button>
      </ScreenHeader>
      <div className="px-4 empty:hidden md:px-6">
        <Problem>{refused ?? error}</Problem>
      </div>
      {past === undefined ? null : (
        <RunBar
          run={past}
          onEdit={() => show(undefined)}
          onDo={async (action) => {
            await api(`${path}/runs/${past.id}`, 'POST', { do: action })
            await refresh()
          }}
        />
      )}
      <div className="flex min-h-0 flex-1 max-md:flex-col">
        <FlowCanvas
          role="region"
          aria-label="Steps"
          className="min-h-0 min-w-0 flex-1"
          start={startNode(trigger)}
          nodes={nodesOf(past?.steps ?? steps, team, past?.marks)}
          {...(selected === undefined ? {} : { selected })}
          onSelect={(one) => setSelected(one === selected ? undefined : one)}
          {...(past === undefined
            ? {
                kinds: STEP_KINDS,
                onInsert: (kind, { in: line, index }) => {
                  const bot = team.find((one) => one.profile.enabled)?.handle ?? ''
                  const added = newStep(kind as FlowStepKind, bot)
                  const way =
                    line === undefined
                      ? undefined
                      : ({ id: line.id, way: line.branch === 0 ? 'yes' : 'no' } as const)
                  change({ steps: insertStep(steps, added, index, way) })
                  setSelected(added.id)
                },
              }
            : {})}
        />
        {selected === undefined || (step === undefined && selected !== START) ? null : (
          <aside
            aria-label="Step"
            className="overflow-y-auto border-border/40 p-4 max-md:max-h-[55%] max-md:border-t md:w-80 md:border-l"
          >
            {past !== undefined ? (
              step === undefined ? null : (
                <StepOfRun
                  run={past}
                  step={step}
                  onAnswer={async (approved) => {
                    await api(`${path}/runs/${past.id}`, 'POST', {
                      do: 'answer',
                      step: step.id,
                      approved,
                    })
                    await refresh()
                  }}
                />
              )
            ) : step === undefined ? (
              <FlowTriggerForm
                trigger={trigger}
                link={flow.link}
                onChange={(next) => change({ trigger: next })}
              />
            ) : (
              <FlowStepForm
                key={step.id}
                step={step}
                place={placeOf(steps, step.id) ?? { first: true, last: true }}
                team={team}
                onChange={(next) => change({ steps: replaceStep(steps, next) })}
                onMove={(by) => change({ steps: moveStep(steps, step.id, by) })}
                onRemove={() => {
                  change({ steps: removeStep(steps, step.id) })
                  setSelected(undefined)
                }}
              />
            )}
          </aside>
        )}
      </div>
      <Dialog open={deleting} onOpenChange={setDeleting}>
        <Dialog.Content>
          <Dialog.Header>
            <Dialog.Title>Delete this flow?</Dialog.Title>
            <Dialog.Description>
              Its runs are gone for good, and one that goes on stops.
            </Dialog.Description>
          </Dialog.Header>
          <Dialog.Footer>
            <Button
              variant="destructive"
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  await api(path, 'DELETE')
                  onClose()
                })
              }
            >
              Delete flow
            </Button>
          </Dialog.Footer>
        </Dialog.Content>
      </Dialog>
    </>
  )
}

/** Which run is on screen, and what can be done with it. */
function RunBar({
  run,
  onEdit,
  onDo,
}: {
  run: FlowRun
  onEdit: () => void
  onDo: (action: 'stop' | 'retry') => Promise<void>
}) {
  const { busy, error, run: send } = useSend()
  return (
    <div
      role="status"
      className="flex flex-wrap items-center gap-3 border-border/40 border-b px-4 py-2 text-sm md:px-6"
    >
      <Badge size="sm" variant={RUN[run.state].variant}>
        {RUN[run.state].label}
      </Badge>
      <span className="flex-1 text-muted-foreground">Run of {shortTime(run.at)}</span>
      <Problem>{error}</Problem>
      {run.state === 'running' || run.state === 'waiting' ? (
        <Button
          variant="ghost"
          size="sm"
          disabled={busy}
          onClick={() => void send(() => onDo('stop'))}
        >
          Stop
        </Button>
      ) : null}
      {run.state === 'failed' ? (
        <Button
          variant="ghost"
          size="sm"
          disabled={busy}
          onClick={() => void send(() => onDo('retry'))}
        >
          Go on from the failed step
        </Button>
      ) : null}
      <Button variant="secondary" size="sm" onClick={onEdit}>
        Back to the steps
      </Button>
    </div>
  )
}

/** What a step gave in a run, and the answer it waits for. */
function StepOfRun({
  run,
  step,
  onAnswer,
}: {
  run: FlowRun
  step: FlowStep
  onAnswer: (approved: boolean) => Promise<void>
}) {
  const { busy, error, run: send } = useSend()
  const mark = run.marks[step.id]
  const asks = step.kind === 'approve' && mark?.state === 'waiting'
  return (
    <div className="grid gap-4">
      <h3 className="font-medium">{labelOf(step.kind)}</h3>
      {step.kind === 'approve' && step.note !== '' ? <p className="text-sm">{step.note}</p> : null}
      {step.kind === 'ask' && mark?.state === 'waiting' ? (
        <p className="text-sm">The bot asks for something. Answer it in its conversation.</p>
      ) : null}
      {asks ? (
        <div className="flex gap-2">
          <Button size="sm" disabled={busy} onClick={() => void send(() => onAnswer(true))}>
            Go on
          </Button>
          <Button
            size="sm"
            variant="secondary"
            disabled={busy}
            onClick={() => void send(() => onAnswer(false))}
          >
            Stop here
          </Button>
        </div>
      ) : null}
      <Problem>{error}</Problem>
      {step.kind === 'decide' && mark?.yes !== undefined ? (
        <p className="text-sm">
          {step.question} <strong>{mark.yes ? 'Yes' : 'No'}</strong>
        </p>
      ) : mark?.text === undefined || mark.text === '' ? (
        <p className="text-muted-foreground text-sm">
          {mark === undefined ? 'This step did not run.' : 'Nothing to show yet.'}
        </p>
      ) : mark.state === 'failed' ? (
        <Problem>{mark.text}</Problem>
      ) : (
        <Markdown source={mark.text} className="text-sm" />
      )}
    </div>
  )
}
