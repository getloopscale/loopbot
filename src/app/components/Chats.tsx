import { Badge, Button, Dialog, DropdownMenu } from 'loopzero-ui'
import { ChevronDown, MessagesSquare } from 'lucide-react'
import { useState } from 'react'

import type { BotView, ChatView } from '../../shared/bots'
import { useSend } from '../hooks/use-send'
import { api } from '../lib/api'
import { Problem } from './Problem'

const titleOf = ({ main, title }: ChatView): string => (main ? 'Main chat' : (title ?? 'New chat'))
const STATES = { waiting: 'Needs you', working: 'Working' }

/** The conversations with a bot, which answers in all of them at once. */
export function Chats({
  bot,
  name,
  onOpen,
}: {
  bot: BotView
  name: string
  /** Absent: the main one. */
  onOpen: (chat: string | undefined) => void
}) {
  const { busy, error, run } = useSend()
  const [deleting, setDeleting] = useState(false)
  const path = `/bots/${bot.handle}/chats`
  const open = bot.chats.find((one) => one.id === bot.sessionId)
  if (open === undefined) return null
  // An empty one is there already, so another would only fill the list.
  const empty = bot.chats.find((one) => !one.main && one.title === undefined)
  const elsewhere = bot.chats.some((one) => one !== open && one.state === 'waiting')

  return (
    <>
      <DropdownMenu>
        <DropdownMenu.Trigger asChild>
          <Button
            variant="ghost"
            size="sm"
            className="min-w-0 max-w-56"
            aria-label={`Chats with ${name}: ${titleOf(open)}${elsewhere ? ', another one needs you' : ''}`}
          >
            <MessagesSquare />
            <span className="truncate max-sm:hidden">{titleOf(open)}</span>
            {elsewhere ? <span className="size-2 shrink-0 rounded-full bg-warning" /> : null}
            <ChevronDown />
          </Button>
        </DropdownMenu.Trigger>
        <DropdownMenu.Content align="start" className="w-72">
          <DropdownMenu.RadioGroup
            value={open.id}
            onValueChange={(id) =>
              onOpen(bot.chats.find((one) => one.id === id)?.main === true ? undefined : id)
            }
          >
            {bot.chats.map((one) => (
              <DropdownMenu.RadioItem key={one.id} value={one.id}>
                <span className="min-w-0 flex-1 truncate">{titleOf(one)}</span>
                {one.state === 'idle' ? null : <Badge>{STATES[one.state]}</Badge>}
              </DropdownMenu.RadioItem>
            ))}
          </DropdownMenu.RadioGroup>
          <DropdownMenu.Separator />
          <DropdownMenu.Item
            disabled={busy}
            onSelect={() =>
              void run(async () =>
                onOpen(empty?.id ?? (await api<{ id: string }>(path, 'POST')).id),
              )
            }
          >
            New chat
          </DropdownMenu.Item>
          {open.main ? null : (
            <DropdownMenu.Item onSelect={() => setDeleting(true)}>
              Delete this chat
            </DropdownMenu.Item>
          )}
        </DropdownMenu.Content>
      </DropdownMenu>
      <Dialog open={deleting} onOpenChange={setDeleting}>
        <Dialog.Content>
          <Dialog.Header>
            <Dialog.Title>Delete this chat?</Dialog.Title>
            <Dialog.Description>
              Its messages are gone for good. What {name} remembers and its files stay.
            </Dialog.Description>
          </Dialog.Header>
          {error === undefined ? null : (
            <Dialog.Body>
              <Problem>{error}</Problem>
            </Dialog.Body>
          )}
          <Dialog.Footer>
            <Button
              variant="destructive"
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  await api(`${path}/${open.id}`, 'DELETE')
                  setDeleting(false)
                  onOpen(undefined)
                })
              }
            >
              Delete chat
            </Button>
          </Dialog.Footer>
        </Dialog.Content>
      </Dialog>
    </>
  )
}
