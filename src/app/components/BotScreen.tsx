import { BotFace, Button, TopNav } from 'loopzero-ui'
import { PanelRight } from 'lucide-react'
import { useEffect, useState } from 'react'

import type { BotRow, BotView } from '../../shared/bots'
import { useServer } from '../hooks/use-server'
import type { Place } from '../lib/address'
import type { Arrival } from '../lib/sign-in'
import { Chats } from './Chats'
import { Connections } from './Connections'
import { Conversation } from './Conversation'
import { MoveToFolder } from './MoveToFolder'
import { Pinned } from './Pinned'
import { Profile } from './Profile'
import { Routines } from './Routines'
import { ScreenHeader } from './ScreenHeader'
import { SidePanel } from './SidePanel'

const VIEWS = [
  { value: 'chat', label: 'Chat' },
  { value: 'routines', label: 'Routines' },
  { value: 'connections', label: 'Connections' },
  { value: 'profile', label: 'Profile' },
]

/** Where the browser remembers whether the owner wants the side panel. */
const PANEL = 'loopbot.side-panel'

/** One bot: its conversation, what it does on its own and who it is. */
export function BotScreen({
  row,
  team,
  model,
  arrival,
  opening,
  view,
  onView,
  chat,
  onChat,
  onGo,
  onOpened,
  onBack,
  onTeamChange,
  onDeleted,
}: {
  row: BotRow
  team: readonly BotRow[]
  /** The model of a bot that names none. */
  model: string
  /** The owner is back from the page of an app they were connecting. */
  arrival: Arrival | undefined
  /** What to ask as soon as the conversation is on screen. */
  opening: { text: string; chat?: string } | undefined
  /** The open tab. */
  view: string
  onView: (view: string) => void
  /** The open conversation. Absent: the main one. */
  chat: string | undefined
  onChat: (chat: string | undefined) => void
  onGo: (place: Place) => void
  onOpened: () => void
  onBack: () => void
  onTeamChange: () => Promise<void>
  onDeleted: () => Promise<void>
}) {
  const [beside, setBeside] = useState(() => localStorage.getItem(PANEL) !== 'off')
  const {
    data: bot,
    error,
    refresh,
  } = useServer<BotView>(
    `/bots/${row.handle}${chat === undefined ? '' : `?chat=${encodeURIComponent(chat)}`}`,
  )
  const { name, face } = row.profile

  async function changed() {
    await Promise.all([refresh(), onTeamChange()])
  }

  // The team list sees a routine finish first; the open conversation follows it at once.
  useEffect(() => {
    void refresh()
  }, [row.state, row.lastMessageAt, refresh])

  const views = (
    <TopNav.ModeSwitcher ariaLabel="View" value={view} onChange={onView} options={VIEWS} />
  )

  return (
    <>
      <ScreenHeader onBack={onBack}>
        <BotFace look={face} seed={row.handle} size={36} still />
        <h2 title={name} className="min-w-0 truncate font-medium">
          {name}
        </h2>
        {view === 'chat' && bot !== undefined ? (
          <>
            <Chats bot={bot} name={name} onOpen={onChat} />
            <span className="flex-1" />
            <Pinned entries={bot.entries} />
          </>
        ) : (
          <span className="flex-1" />
        )}
        <MoveToFolder row={row} team={team} onChange={onTeamChange} />
        <div className="max-md:hidden">{views}</div>
        {view === 'chat' ? (
          <Button
            variant="ghost"
            size="icon"
            className="max-lg:hidden!"
            aria-label="Side panel"
            title="Side panel"
            aria-pressed={beside}
            onClick={() => {
              localStorage.setItem(PANEL, beside ? 'off' : 'on')
              setBeside(!beside)
            }}
          >
            <PanelRight />
          </Button>
        ) : null}
      </ScreenHeader>
      <div className="flex justify-center border-border/40 border-b py-2 md:hidden">{views}</div>
      {bot === undefined ? (
        <div className="m-auto grid justify-items-center gap-3 p-6 text-muted-foreground text-sm">
          <p role={error === undefined ? 'status' : 'alert'}>{error ?? `Opening ${name}…`}</p>
          {error === undefined ? null : (
            <Button size="sm" variant="secondary" onClick={() => void refresh()}>
              Try again
            </Button>
          )}
        </div>
      ) : (
        <>
          {/* Kept mounted behind the other tabs, so looking at a routine does not stop a reply. */}
          <div hidden={view !== 'chat'} className="flex min-h-0 flex-1 [&[hidden]]:hidden">
            <div className="flex min-w-0 flex-1 flex-col">
              <Conversation
                key={bot.sessionId}
                row={row}
                bot={bot}
                team={team}
                opening={
                  (opening?.chat ?? bot.sessionId) === bot.sessionId ? opening?.text : undefined
                }
                onOpened={onOpened}
                onChange={changed}
              />
            </div>
            {beside && view === 'chat' ? (
              <SidePanel row={row} bot={bot} onView={onView} onGo={onGo} />
            ) : null}
          </div>
          {view === 'routines' ? <Routines bot={bot} onChange={changed} /> : null}
          {view === 'connections' ? (
            <Connections row={row} bot={bot} problem={arrival?.problem} onChange={changed} />
          ) : null}
          {view === 'profile' ? (
            <Profile row={row} bot={bot} model={model} onChange={changed} onDeleted={onDeleted} />
          ) : null}
        </>
      )}
    </>
  )
}
