import { Button, FormField, Input, NativeSelect, Textarea } from 'loopzero-ui'
import { ArrowDown, ArrowUp } from 'lucide-react'

import type { BotRow } from '../../shared/bots'
import type { FlowStep } from '../../shared/flows'
import { labelOf } from '../lib/flow'

/** What one step does, open to change. */
export function FlowStepForm({
  step,
  place,
  team,
  onChange,
  onMove,
  onRemove,
}: {
  step: FlowStep
  /** Where it is among the steps beside it. */
  place: { first: boolean; last: boolean }
  team: readonly BotRow[]
  onChange: (step: FlowStep) => void
  onMove: (by: -1 | 1) => void
  onRemove: () => void
}) {
  const botField = (value: string, set: (bot: string) => void, label: string) => (
    <FormField>
      <FormField.Label>{label}</FormField.Label>
      <FormField.Control>
        <NativeSelect value={value} onChange={(event) => set(event.target.value)}>
          {team.some((one) => one.handle === value) ? null : (
            <option value={value}>Choose a bot</option>
          )}
          {team.map((one) => (
            <option key={one.handle} value={one.handle}>
              {one.profile.name}
            </option>
          ))}
        </NativeSelect>
      </FormField.Control>
    </FormField>
  )
  return (
    <div className="grid gap-4">
      <div className="flex items-center gap-1">
        <h3 className="flex-1 font-medium">{labelOf(step.kind)}</h3>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Move this step up"
          disabled={place.first}
          onClick={() => onMove(-1)}
        >
          <ArrowUp />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Move this step down"
          disabled={place.last}
          onClick={() => onMove(1)}
        >
          <ArrowDown />
        </Button>
      </div>
      {step.kind === 'ask' ? (
        <>
          {botField(step.bot, (bot) => onChange({ ...step, bot }), 'Bot')}
          <FormField>
            <FormField.Label>What it does</FormField.Label>
            <FormField.Control>
              <Textarea
                rows={7}
                maxLength={8000}
                value={step.prompt}
                onChange={(event) => onChange({ ...step, prompt: event.target.value })}
              />
            </FormField.Control>
            <FormField.Hint>It also gets what the step before gave.</FormField.Hint>
          </FormField>
        </>
      ) : step.kind === 'decide' ? (
        <FormField>
          <FormField.Label>Question about what the step before gave</FormField.Label>
          <FormField.Control>
            <Textarea
              rows={3}
              maxLength={1000}
              placeholder="Is it cheaper than yesterday?"
              value={step.question}
              onChange={(event) => onChange({ ...step, question: event.target.value })}
            />
          </FormField.Control>
        </FormField>
      ) : step.kind === 'approve' ? (
        <FormField>
          <FormField.Label>What to look at before you say yes</FormField.Label>
          <FormField.Control>
            <Textarea
              rows={3}
              maxLength={1000}
              value={step.note}
              onChange={(event) => onChange({ ...step, note: event.target.value })}
            />
          </FormField.Control>
        </FormField>
      ) : step.kind === 'wait' ? (
        <FormField>
          <FormField.Label>Minutes</FormField.Label>
          <FormField.Control>
            <Input
              type="number"
              min={1}
              max={43_200}
              value={step.minutes}
              onChange={(event) => {
                const minutes = Math.round(event.target.valueAsNumber)
                if (minutes >= 1 && minutes <= 43_200) onChange({ ...step, minutes })
              }}
            />
          </FormField.Control>
          <FormField.Hint>From 1 minute to 30 days, which is 43,200.</FormField.Hint>
        </FormField>
      ) : (
        <>
          {botField(step.bot, (bot) => onChange({ ...step, bot }), 'Through the chat apps of')}
          <p className="text-muted-foreground text-sm">
            It also stays here, in the run. A bot with no chat app sends nothing.
          </p>
        </>
      )}
      <Button variant="ghost" className="justify-self-start text-destructive" onClick={onRemove}>
        {step.kind === 'decide' && step.yes.length + step.no.length > 0
          ? 'Remove with its steps'
          : 'Remove step'}
      </Button>
    </div>
  )
}
