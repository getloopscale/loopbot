import { Badge } from 'loopzero-ui'

import type { RoutineRun, RoutineView } from '../../shared/bots'
import { shortTime } from '../lib/time'

const MOST = 20

const OUTCOME = {
  running: { variant: 'default', label: 'Running' },
  done: { variant: 'success', label: 'Done' },
  failed: { variant: 'destructive', label: 'Failed' },
} as const satisfies Record<RoutineRun['state'], unknown>

/** How the last runs went, the latest first. */
export function RunHistory({
  routines,
}: {
  /** With `who`, the bot is named beside each run. */
  routines: readonly (RoutineView & { who?: string })[]
}) {
  const all = routines
    .flatMap(({ id, instruction, who, runs }) =>
      runs.map((run) => ({ ...run, id, instruction, who })),
    )
    .sort((a, b) => b.at.localeCompare(a.at))
  const history = all.slice(0, MOST)
  if (history.length === 0) return null
  return (
    <section aria-label="History" className="grid gap-3 border-border border-t pt-6">
      <h3 className="font-medium">
        {all.length > MOST ? `Last ${MOST} of ${all.length} runs` : 'History'}
      </h3>
      <ul className="grid gap-3 text-sm">
        {history.map((run) => (
          <li key={run.id + run.at} className="flex min-w-0 items-start gap-3">
            <Badge size="sm" variant={OUTCOME[run.state].variant}>
              {OUTCOME[run.state].label}
            </Badge>
            <div className="min-w-0 flex-1 break-words">
              <p>
                {run.who === undefined ? '' : `${run.who}: `}
                {run.instruction}
              </p>
              {run.error === undefined ? null : (
                <p className="text-muted-foreground">{run.error}</p>
              )}
            </div>
            <time dateTime={run.at} className="shrink-0 text-muted-foreground">
              {shortTime(run.at)}
            </time>
          </li>
        ))}
      </ul>
    </section>
  )
}
