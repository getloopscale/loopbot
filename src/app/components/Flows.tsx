import { Badge, Button } from 'loopzero-ui'
import { ChevronRight, Plus } from 'lucide-react'

import type { BotRow } from '../../shared/bots'
import { FLOW_TEMPLATES } from '../../shared/flow-templates'
import type { FlowRow, FlowRunState, FlowText } from '../../shared/flows'
import { useSend } from '../hooks/use-send'
import { useServer } from '../hooks/use-server'
import { api } from '../lib/api'
import { triggerInWords } from '../lib/flow'
import { clock, dayName, shortTime } from '../lib/time'
import { FlowScreen } from './FlowScreen'
import { Problem } from './Problem'
import { ScreenHeader } from './ScreenHeader'
import { ScrollRegion } from './ScrollRegion'

export const RUN = {
  running: { variant: 'default', label: 'Running' },
  waiting: { variant: 'warning', label: 'Waits for you' },
  done: { variant: 'success', label: 'Done' },
  failed: { variant: 'destructive', label: 'Failed' },
  stopped: { variant: 'default', label: 'Stopped' },
} as const satisfies Record<FlowRunState, unknown>

/** The work that goes from step to step, and where to make another one. */
export function Flows({
  team,
  open,
  onOpen,
  onBack,
}: {
  team: readonly BotRow[]
  /** The open flow, by its id. */
  open: string | undefined
  onOpen: (id: string | undefined) => void
  onBack: () => void
}) {
  const { data: flows, error } = useServer<FlowRow[]>('/flows')
  const { busy, error: refused, run } = useSend()
  if (open !== undefined) {
    return <FlowScreen key={open} id={open} team={team} onClose={() => onOpen(undefined)} />
  }

  const add = (flow: FlowText) =>
    void run(async () => onOpen((await api<{ id: string }>('/flows', 'POST', flow)).id))
  const bot = team.find((one) => one.profile.enabled)?.handle ?? ''
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone
  return (
    <>
      <ScreenHeader onBack={onBack}>
        <h2 className="flex-1 font-medium">Flows</h2>
        <Button
          size="sm"
          disabled={busy}
          onClick={() => add({ name: 'New flow', trigger: { kind: 'hand' }, steps: [] })}
        >
          <Plus /> New flow
        </Button>
      </ScreenHeader>
      <ScrollRegion label="Flows">
        <Problem>{error ?? refused}</Problem>
        {flows === undefined || flows.length === 0 ? null : (
          <section aria-label="Your flows" className="grid gap-1">
            {flows.map(({ id, name, enabled, trigger, nextAt, last }) => (
              <button
                key={id}
                type="button"
                className="flex min-h-14 min-w-0 items-center gap-3 rounded-lg px-3 py-2 text-left hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                onClick={() => onOpen(id)}
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{name}</span>
                  <span className="block truncate text-muted-foreground text-sm">
                    {triggerInWords(trigger)}
                    {trigger.kind === 'hand' || enabled ? '' : ', turned off'}
                    {nextAt === undefined ? '' : `. Next: ${dayName(nextAt)}, ${clock(nextAt)}`}
                  </span>
                </span>
                {last === undefined ? null : (
                  <>
                    <Badge size="sm" variant={RUN[last.state].variant}>
                      {RUN[last.state].label}
                    </Badge>
                    <span className="w-14 text-right text-muted-foreground text-sm">
                      {shortTime(last.at)}
                    </span>
                  </>
                )}
                <ChevronRight aria-hidden="true" className="size-4 text-muted-foreground" />
              </button>
            ))}
          </section>
        )}
        <section aria-label="Start from" className="grid gap-3">
          <h3 className="font-medium">Start from</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            {FLOW_TEMPLATES.map(({ title, about, make }) => (
              <button
                key={title}
                type="button"
                disabled={busy}
                className="grid content-start gap-1 rounded-xl border border-border bg-card p-4 text-left hover:border-foreground/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                onClick={() => add(make(bot, timezone))}
              >
                <span className="font-medium">{title}</span>
                <span className="text-muted-foreground text-sm">{about}</span>
              </button>
            ))}
          </div>
        </section>
      </ScrollRegion>
    </>
  )
}
