import { type Artifact, ArtifactRenderer } from 'loopzero-plugin-canvas/ui'
import { BotFace, Button } from 'loopzero-ui'
import { Workflow, X } from 'lucide-react'

import type { BotRow } from '../../shared/bots'
import type { FlowRow } from '../../shared/flows'
import { useSend } from '../hooks/use-send'
import { useServer } from '../hooks/use-server'
import { api } from '../lib/api'
import { shortTime } from '../lib/time'
import { AskBot, type Ask } from './AskBot'
import { Problem } from './Problem'
import { ScreenHeader } from './ScreenHeader'
import { wantsOwner } from './TeamList'

/** Takes the width of two cards. */
const WIDE: readonly Artifact['kind'][] = ['table', 'chart', 'markdown']

/** What the owner keeps an eye on, in cards the bots make and renew. */
export function Dashboard({
  team,
  onBack,
  onOpen,
  onOpenFlow,
  onAsk,
}: {
  team: readonly BotRow[]
  onBack: () => void
  onOpen: (handle: string) => void
  onOpenFlow: (id: string) => void
  onAsk: Ask
}) {
  const { data: cards, error, refresh } = useServer<Artifact[]>('/dashboard')
  const { busy, error: refused, run } = useSend()
  const waiting = team.filter(wantsOwner)
  const { data: flows } = useServer<FlowRow[]>('/flows')
  const stopped = (flows ?? []).filter((one) => one.waiting)
  return (
    <>
      <ScreenHeader onBack={onBack}>
        <h2 className="flex-1 font-medium">Dashboard</h2>
      </ScreenHeader>
      <section
        aria-label="Dashboard"
        tabIndex={0}
        className="min-h-0 flex-1 overflow-y-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
      >
        <div className="grid gap-8 px-4 py-6 md:px-6">
          <Problem>{error ?? refused}</Problem>
          {waiting.length + stopped.length === 0 ? null : (
            <section aria-label="For you" className="grid gap-2">
              <h3 className="font-medium">For you</h3>
              <div className="flex flex-wrap gap-2">
                {waiting.map(({ handle, profile, state, unread }) => (
                  <Button key={handle} variant="secondary" onClick={() => onOpen(handle)}>
                    <BotFace look={profile.face} seed={handle} size={24} still />
                    {profile.name}
                    <span className="font-normal text-muted-foreground">
                      {state === 'waiting' ? 'needs your OK' : `${unread} new`}
                    </span>
                  </Button>
                ))}
                {stopped.map(({ id, name }) => (
                  <Button key={id} variant="secondary" onClick={() => onOpenFlow(id)}>
                    <Workflow />
                    {name}
                    <span className="font-normal text-muted-foreground">waits for you</span>
                  </Button>
                ))}
              </div>
            </section>
          )}
          {cards === undefined || cards.length === 0 ? null : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4!">
              {cards.map((card) => (
                <article
                  key={card.id}
                  aria-label={card.title}
                  className={`flex min-w-0 flex-col rounded-xl border border-border bg-card ${WIDE.includes(card.kind) ? 'sm:col-span-2' : ''}`}
                >
                  <header className="flex items-center gap-2 pt-2 pr-2 pl-3">
                    <h3 className="min-w-0 flex-1 truncate font-medium text-sm">{card.title}</h3>
                    <span className="text-muted-foreground text-xs">
                      {shortTime(new Date(card.createdAt).toISOString())}
                    </span>
                    <Button
                      variant="ghost"
                      size="icon"
                      disabled={busy}
                      aria-label={`Take ${card.title} off the dashboard`}
                      title="Take off the dashboard"
                      onClick={() =>
                        void run(async () => {
                          await api(`/dashboard/${encodeURIComponent(card.id)}`, 'DELETE')
                          await refresh()
                        })
                      }
                    >
                      <X />
                    </Button>
                  </header>
                  <div className="min-w-0 flex-1">
                    <ArtifactRenderer artifact={card} />
                  </div>
                </article>
              ))}
            </div>
          )}
          <div className="w-full max-w-3xl">
            <AskBot
              team={team}
              label="What do you want to keep an eye on?"
              example="The price of silver, renewed every morning at 8"
              action="Add it"
              textOf={(words) => `Put this on my dashboard: ${words}`}
              onAsk={onAsk}
            />
          </div>
        </div>
      </section>
    </>
  )
}
