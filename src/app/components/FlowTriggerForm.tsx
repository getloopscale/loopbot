import { type BotRoutineSchedule, CopyButton, FormField, Input, NativeSelect } from 'loopzero-ui'

import type { FlowTrigger } from '../../shared/flows'
import { DAYS } from '../../shared/schedule'

const KINDS: Record<BotRoutineSchedule['kind'], string> = {
  hourly: 'Every hour',
  daily: 'Every day',
  weekdays: 'Every weekday',
  weekly: 'Every week',
}

/** `now` with another frequency, and the same time when both have one. */
function withKind(now: BotRoutineSchedule, kind: BotRoutineSchedule['kind']): BotRoutineSchedule {
  const time = 'time' in now ? now.time : '09:00'
  if (kind === 'hourly') return { kind }
  return kind === 'weekly' ? { kind, weekday: 1, time } : { kind, time }
}

/** What starts a flow, open to change. */
export function FlowTriggerForm({
  trigger,
  link,
  onChange,
}: {
  trigger: FlowTrigger
  /** The path that starts it, once it is saved with that trigger. */
  link: string | undefined
  onChange: (trigger: FlowTrigger) => void
}) {
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone
  const schedule = trigger.kind === 'schedule' ? trigger.schedule : undefined
  const plan = (next: BotRoutineSchedule) =>
    onChange({ kind: 'schedule', schedule: next, timezone })
  return (
    <div className="grid gap-4">
      <h3 className="font-medium">What starts it</h3>
      <NativeSelect
        aria-label="What starts it"
        value={trigger.kind}
        onChange={(event) => {
          const kind = event.target.value as FlowTrigger['kind']
          if (kind === 'schedule') plan({ kind: 'weekdays', time: '09:00' })
          else onChange({ kind })
        }}
      >
        <option value="hand">You run it</option>
        <option value="schedule">The clock</option>
        <option value="link">A call to its link</option>
      </NativeSelect>
      {schedule === undefined ? null : (
        <>
          <FormField>
            <FormField.Label>How often</FormField.Label>
            <FormField.Control>
              <NativeSelect
                value={schedule.kind}
                onChange={(event) =>
                  plan(withKind(schedule, event.target.value as BotRoutineSchedule['kind']))
                }
              >
                {Object.entries(KINDS).map(([kind, label]) => (
                  <option key={kind} value={kind}>
                    {label}
                  </option>
                ))}
              </NativeSelect>
            </FormField.Control>
          </FormField>
          {schedule.kind === 'weekly' ? (
            <FormField>
              <FormField.Label>Day</FormField.Label>
              <FormField.Control>
                <NativeSelect
                  value={schedule.weekday}
                  onChange={(event) => plan({ ...schedule, weekday: Number(event.target.value) })}
                >
                  {DAYS.map((day, index) => (
                    <option key={day} value={index}>
                      {day}
                    </option>
                  ))}
                </NativeSelect>
              </FormField.Control>
            </FormField>
          ) : null}
          {schedule.kind === 'hourly' ? null : (
            <FormField>
              <FormField.Label>Time</FormField.Label>
              <FormField.Control>
                <Input
                  type="time"
                  required
                  value={schedule.time}
                  onChange={(event) => {
                    if (event.target.value !== '') plan({ ...schedule, time: event.target.value })
                  }}
                />
              </FormField.Control>
              <FormField.Hint>{timezone}</FormField.Hint>
            </FormField>
          )}
        </>
      )}
      {trigger.kind !== 'link' ? null : link === undefined ? (
        <p className="text-muted-foreground text-sm">Save the flow to get its link.</p>
      ) : (
        <div className="grid gap-2 text-sm">
          <div className="flex items-start gap-2">
            <code className="min-w-0 flex-1 break-all">{window.location.origin + link}</code>
            <CopyButton value={window.location.origin + link} />
          </div>
          <p className="text-muted-foreground">
            A POST to this address starts the flow, and the first step gets what was sent. Whoever
            has the address can start it.
          </p>
        </div>
      )}
    </div>
  )
}
