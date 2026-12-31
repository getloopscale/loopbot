import { Button, DropdownMenu } from 'loopzero-ui'
import { Pin } from 'lucide-react'

import type { ChatEntry } from '../../shared/bots'
import { plainText } from '../lib/plain-text'

/** The element a stored message is drawn in, so that a pin leads back to it. */
export const placeOf = (id: string): string => `message-${id}`

/** The messages the owner pinned in this conversation. Nothing while there is none. */
export function Pinned({ entries }: { entries: readonly ChatEntry[] }) {
  const pinned = entries.flatMap((one) =>
    one.pinned === true && one.from !== 'work' ? [{ id: one.id, text: one.text }] : [],
  )
  if (pinned.length === 0) return null
  return (
    <DropdownMenu>
      <DropdownMenu.Trigger asChild>
        <Button variant="ghost" size="sm" aria-label={`Pinned messages: ${pinned.length}`}>
          <Pin /> {pinned.length}
        </Button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Content align="end" className="w-80">
        {pinned.map(({ id, text }) => (
          <DropdownMenu.Item
            key={id}
            // The menu gives the focus back to its button first, which would scroll away again.
            onSelect={() =>
              setTimeout(() =>
                document.getElementById(placeOf(id))?.scrollIntoView({ block: 'center' }),
              )
            }
          >
            <span className="line-clamp-2">{plainText(text)}</span>
          </DropdownMenu.Item>
        ))}
      </DropdownMenu.Content>
    </DropdownMenu>
  )
}
