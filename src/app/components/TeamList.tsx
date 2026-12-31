import { BotFace, BotRoster, type BotSummary, Button, DropdownMenu, Input } from 'loopzero-ui'
import { ChevronRight, LayoutGrid, Plus, UserPlus } from 'lucide-react'
import { type ReactNode, useState } from 'react'

import type { BotRow, RoomEntry } from '../../shared/bots'
import { findReadyMade } from '../../shared/ready-made'
import { plainText } from '../lib/plain-text'
import { shortTime } from '../lib/time'
import { foldersOf } from './MoveToFolder'

/** What the bot is in the team: what the owner wrote, or the job it was picked by. */
export const jobOf = ({ profile, madeFrom }: BotRow): string =>
  profile.jobTitle ?? (madeFrom === undefined ? '' : (findReadyMade(madeFrom)?.category ?? ''))

/** Whether the bot has something the owner did not see, or a question for them. */
export const wantsOwner = ({ state, unread }: BotRow) => state === 'waiting' || unread > 0

function summaryOf(row: BotRow): BotSummary {
  const { name, role, face, enabled } = row.profile
  const jobTitle = jobOf(row)
  return {
    handle: row.handle,
    name,
    role,
    face,
    enabled,
    ...(jobTitle === '' ? {} : { jobTitle }),
    ...(row.state === 'idle' ? {} : { mood: row.state === 'waiting' ? 'waiting' : 'thinking' }),
    ...(row.activity === undefined ? {} : { activity: row.activity }),
    // One line of text, without the marks of Markdown.
    lastMessage: row.lastMessage === undefined ? undefined : plainText(row.lastMessage),
    lastMessageAt: shortTime(row.lastMessageAt),
    unread: row.state === 'waiting' ? Math.max(1, row.unread) : row.unread,
  }
}

const saysIt = (row: BotRow, words: string) =>
  [row.profile.name, jobOf(row), row.profile.role, row.lastMessage ?? '']
    .join('\n')
    .toLowerCase()
    .includes(words.trim().toLowerCase())

/** The conversations: who is there, who is working and who needs an answer. */
export function TeamList({
  bots,
  roomLast,
  activeHandle,
  inRoom,
  error,
  onRetry,
  onOpen,
  onBrowse,
  onRoom,
  onCreate,
}: {
  bots: BotRow[] | undefined
  roomLast: RoomEntry | undefined
  activeHandle: string | undefined
  inRoom: boolean
  error: string | undefined
  onRetry: () => void
  onOpen: (handle: string) => void
  onBrowse: () => void
  onRoom: () => void
  onCreate: () => void
}) {
  const [words, setWords] = useState('')
  const [unreadOnly, setUnreadOnly] = useState(false)
  const team = bots ?? []
  const shown = team.filter((one) => saysIt(one, words) && (!unreadOnly || wantsOwner(one)))
  const waiting = team.filter(wantsOwner).length
  const loose = shown.filter((one) => one.folder === undefined)
  const roster = (some: readonly BotRow[]) => (
    <BotRoster
      bots={some.map(summaryOf)}
      loading={bots === undefined && error === undefined}
      error={bots === undefined ? error : undefined}
      onRetry={onRetry}
      activeHandle={activeHandle}
      onSelect={onOpen}
      emptyAction={
        <Button size="sm" onClick={onCreate}>
          New bot
        </Button>
      }
    />
  )
  return (
    <>
      <h1 className="sr-only">Bots</h1>
      <div className="flex shrink-0 items-center gap-2 px-3 pt-3">
        <Input
          type="search"
          aria-label="Search the team"
          placeholder="Search"
          className="min-w-0 flex-1"
          value={words}
          onChange={(event) => setWords(event.target.value)}
        />
        <DropdownMenu>
          <DropdownMenu.Trigger asChild>
            <Button variant="secondary" size="icon" aria-label="Add a bot" title="Add a bot">
              <Plus />
            </Button>
          </DropdownMenu.Trigger>
          <DropdownMenu.Content align="end">
            <DropdownMenu.Item onSelect={onCreate}>
              <UserPlus className="size-4" /> New bot
            </DropdownMenu.Item>
            <DropdownMenu.Item onSelect={onBrowse}>
              <LayoutGrid className="size-4" /> Choose from the gallery
            </DropdownMenu.Item>
          </DropdownMenu.Content>
        </DropdownMenu>
      </div>
      <div role="group" aria-label="Show" className="flex shrink-0 gap-1 px-3 pt-2">
        {[false, true].map((unread) => (
          <Button
            key={String(unread)}
            size="sm"
            variant={unreadOnly === unread ? 'secondary' : 'ghost'}
            aria-pressed={unreadOnly === unread}
            onClick={() => setUnreadOnly(unread)}
          >
            {unread ? `For you${waiting === 0 ? '' : ` (${waiting})`}` : 'All'}
          </Button>
        ))}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-2">
        {team.length > 1 && words.trim() === '' && !unreadOnly ? (
          <RoomRow team={team} last={roomLast} active={inRoom} onOpen={onRoom} />
        ) : null}
        {team.length > 0 && shown.length === 0 ? (
          <p role="status" className="px-3 py-8 text-center text-muted-foreground text-sm">
            {words.trim() === '' ? 'Nothing waits for you.' : `Nobody matches "${words.trim()}".`}
          </p>
        ) : (
          <>
            {/* The bots in no folder last, so that a folder never looks like it holds them. */}
            {foldersOf(shown).map((folder) => (
              <Folder key={folder} name={folder}>
                {roster(shown.filter((one) => one.folder === folder))}
              </Folder>
            ))}
            {loose.length > 0 || team.length === 0 ? roster(loose) : null}
          </>
        )}
      </div>
    </>
  )
}

/** A named group of the list, which the owner can fold. */
const Folder = ({ name, children }: { name: string; children: ReactNode }) => (
  <details open className="group/folder mb-2">
    <summary className="flex cursor-pointer list-none items-center gap-1 rounded-md px-3 py-1.5 font-medium text-muted-foreground text-sm hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
      <ChevronRight
        aria-hidden="true"
        className="size-4 transition-transform group-open/folder:rotate-90 motion-reduce:transition-none"
      />
      <span className="truncate">{name}</span>
    </summary>
    {children}
  </details>
)

/** The conversation with everybody, first in the list. */
function RoomRow({
  team,
  last,
  active,
  onOpen,
}: {
  team: readonly BotRow[]
  last: RoomEntry | undefined
  active: boolean
  onOpen: () => void
}) {
  const speaker = team.find((one) => one.handle === last?.handle)?.profile.name
  const line =
    last === undefined
      ? 'Ask everybody at once'
      : `${last.handle === undefined ? 'You' : (speaker ?? 'A former teammate')}: ${plainText(last.text)}`
  return (
    <button
      type="button"
      aria-current={active ? 'true' : undefined}
      className={`mb-0.5 flex w-full min-w-0 items-center gap-3 rounded-md px-3 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset ${active ? 'bg-muted' : 'hover:bg-muted'}`}
      onClick={onOpen}
    >
      <span aria-hidden="true" className="grid size-10 shrink-0 grid-cols-2 place-items-center">
        {team.slice(0, 4).map(({ handle, profile }) => (
          <BotFace key={handle} look={profile.face} seed={handle} size={20} still />
        ))}
      </span>
      <span className="grid min-w-0 flex-1 grid-cols-1">
        <span className="flex items-baseline gap-2">
          <span className="truncate font-medium text-body-md">Team room</span>
          {last === undefined ? null : (
            <time dateTime={last.at} className="ml-auto shrink-0 text-muted-foreground text-xs">
              {shortTime(last.at)}
            </time>
          )}
        </span>
        <span title={line} className="truncate text-body-sm text-muted-foreground">
          {line}
        </span>
      </span>
    </button>
  )
}
