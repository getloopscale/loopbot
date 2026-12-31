import { ChevronRight } from 'lucide-react'

import type { BotRow, MadeApp } from '../../shared/bots'
import { useServer } from '../hooks/use-server'
import { shortTime } from '../lib/time'
import { AskBot, type Ask } from './AskBot'
import { MadeAppScreen } from './MadeAppScreen'
import { Problem } from './Problem'
import { ScreenHeader } from './ScreenHeader'
import { ScrollRegion } from './ScrollRegion'

/** The apps the bots made, and where to ask for another one. */
export function Studio({
  team,
  open,
  onOpen,
  onBack,
  onAsk,
}: {
  team: readonly BotRow[]
  /** The open app, by its id. */
  open: string | undefined
  onOpen: (id: string | undefined) => void
  onBack: () => void
  onAsk: Ask
}) {
  const { data: apps, error } = useServer<MadeApp[]>('/apps')
  if (open !== undefined) {
    return (
      <MadeAppScreen
        key={open}
        id={open}
        team={team}
        onClose={() => onOpen(undefined)}
        onAsk={onAsk}
      />
    )
  }
  return (
    <>
      <ScreenHeader onBack={onBack}>
        <h2 className="flex-1 font-medium">App studio</h2>
      </ScreenHeader>
      <ScrollRegion label="App studio">
        <AskBot
          team={team}
          label="What app do you want to make?"
          example="A shopping list I can tick off, with the aisle of each item"
          action="Make it"
          textOf={(words) => `Build me an app: ${words}`}
          onAsk={onAsk}
        />
        <Problem>{error}</Problem>
        {apps === undefined || apps.length === 0 ? null : (
          <section aria-label="Your apps" className="grid gap-1">
            {apps.map(({ id, title, at, handle }) => (
              <button
                key={id}
                type="button"
                className="flex min-h-14 items-center gap-3 rounded-lg px-3 py-2 text-left hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                onClick={() => onOpen(id)}
              >
                <span className="min-w-0 flex-1 truncate font-medium">{title}</span>
                <span className="text-muted-foreground text-sm">
                  {team.find((one) => one.handle === handle)?.profile.name ?? 'A former teammate'}
                </span>
                <span className="w-14 text-right text-muted-foreground text-sm">
                  {shortTime(at)}
                </span>
                <ChevronRight aria-hidden="true" className="size-4 text-muted-foreground" />
              </button>
            ))}
          </section>
        )}
      </ScrollRegion>
    </>
  )
}
