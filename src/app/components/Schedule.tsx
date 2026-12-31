import { BotFace } from 'loopzero-ui'
import { ChevronRight } from 'lucide-react'

import type { BotRow, ScheduledRoutine } from '../../shared/bots'
import { useServer } from '../hooks/use-server'
import { clock, dayName } from '../lib/time'
import { Problem } from './Problem'
import { FORMER } from './Room'
import { RunHistory } from './RunHistory'
import { ScreenHeader } from './ScreenHeader'
import { ScrollRegion } from './ScrollRegion'

function sectionOf({ nextAt, enabled }: ScheduledRoutine): string {
  if (nextAt !== undefined) return dayName(nextAt)
  return enabled ? 'When something calls them' : 'Paused'
}

/** What the whole team does on its own: what comes next, by day, and how the last runs went. */
export function Schedule({
  team,
  onBack,
  onOpen,
}: {
  team: readonly BotRow[]
  onBack: () => void
  /** Show the routines of a bot, where they are changed. */
  onOpen: (handle: string) => void
}) {
  const { data: routines, error } = useServer<ScheduledRoutine[]>('/schedule')
  const days = new Map<string, ScheduledRoutine[]>()
  for (const one of routines ?? []) {
    const day = sectionOf(one)
    days.set(day, [...(days.get(day) ?? []), one])
  }
  const nameOf = (handle: string) => team.find((one) => one.handle === handle)?.profile.name
  return (
    <>
      <ScreenHeader onBack={onBack}>
        <h2 className="flex-1 font-medium">Schedule</h2>
      </ScreenHeader>
      <ScrollRegion label="Schedule">
        <Problem>{error}</Problem>
        {routines?.length === 0 ? (
          <p className="py-12 text-balance text-center text-muted-foreground">
            Nothing is planned. Ask a bot for something at a time, such as "every weekday at nine",
            or add a routine in its Routines tab.
          </p>
        ) : null}
        {[...days].map(([day, planned]) => (
          <section key={day} aria-label={day} className="grid gap-2">
            <h3 className="font-medium text-muted-foreground text-sm">{day}</h3>
            <ul className="grid gap-1">
              {planned.map((one) => (
                <li key={one.id}>
                  <button
                    type="button"
                    className="flex w-full min-w-0 items-center gap-3 rounded-md px-3 py-2 text-left hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    onClick={() => onOpen(one.handle)}
                  >
                    <span className="w-12 shrink-0 text-sm tabular-nums">
                      {one.nextAt === undefined ? '' : clock(one.nextAt)}
                    </span>
                    <BotFace
                      look={
                        team.find((bot) => bot.handle === one.handle)?.profile.face ?? FORMER.face
                      }
                      seed={one.handle}
                      size={32}
                      still
                    />
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-2 break-words">{one.instruction}</span>
                      <span className="flex flex-wrap gap-x-3 text-muted-foreground text-sm">
                        <span>{nameOf(one.handle)}</span>
                        <span>{one.schedule}</span>
                      </span>
                    </span>
                    <ChevronRight
                      aria-hidden="true"
                      className="size-4 shrink-0 text-muted-foreground"
                    />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
        <RunHistory
          routines={(routines ?? []).map((one) => ({ ...one, who: nameOf(one.handle) ?? '' }))}
        />
      </ScrollRegion>
    </>
  )
}
