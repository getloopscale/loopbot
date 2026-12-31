import { BotRoutineForm, BotRoutineList } from 'loopzero-ui'

import type { BotView } from '../../shared/bots'
import { api } from '../lib/api'
import { shortTime } from '../lib/time'
import { RunHistory } from './RunHistory'
import { ScrollRegion } from './ScrollRegion'

/** What the bot does on its own, and when. */
export function Routines({ bot, onChange }: { bot: BotView; onChange: () => Promise<void> }) {
  const path = `/bots/${bot.handle}/routines`
  const call = async (target: string, method: string, body?: unknown) => {
    await api(target, method, body)
    await onChange()
  }
  return (
    <ScrollRegion label="Routines">
      <BotRoutineList
        routines={bot.routines.map(({ runs: [last], link, ...routine }) => ({
          ...routine,
          ...(link === undefined
            ? { startsOn: 'schedule' as const }
            : { startsOn: 'webhook' as const, webhookUrl: window.location.origin + link }),
          ...(last === undefined ? {} : { lastRun: { ...last, at: shortTime(last.at) } }),
        }))}
        onRun={(id) => call(`${path}/${id}`, 'POST')}
        onEnabledChange={(id, enabled) => call(`${path}/${id}`, 'PATCH', { enabled })}
        onRemove={(id) => call(`${path}/${id}`, 'DELETE')}
      />
      <div className="grid gap-4 border-border border-t pt-6">
        <BotRoutineForm
          onAdd={(routine) => call(path, 'POST', routine)}
          onAddTriggered={({ instruction }) => call(path, 'POST', { instruction })}
        />
        <p className="text-muted-foreground text-sm">Routines run while this app is running.</p>
      </div>
      <RunHistory routines={bot.routines} />
    </ScrollRegion>
  )
}
