import { BotMessage, BotWorkReceipt, ChatMessage, MessageMarks } from 'loopzero-ui'

import { type BotProfile, type BotRow, type ChatEntry, REACTIONS } from '../../shared/bots'
import { partsOf } from '../lib/files'
import { shortTime } from '../lib/time'
import { placeOf } from './Pinned'

export type OnMark = (id: string, change: { reaction?: string | null; pinned?: boolean }) => void

/** One entry of the conversation: something said, or what a bot did. */
export function Entry({
  handle,
  entry,
  profile,
  team,
  onMark,
}: {
  handle: string
  entry: ChatEntry
  profile: BotProfile
  team: readonly BotRow[]
  /** Absent: nothing can be left on it, such as on the example. */
  onMark?: OnMark
}) {
  const { id, pinned = false, reaction } = entry
  if (entry.from === 'work') {
    return (
      <BotWorkReceipt
        className="ml-11"
        botName={profile.name}
        face={profile.face}
        summary={entry.summary}
        time={shortTime(entry.at)}
        items={entry.items}
      />
    )
  }
  if (entry.from === 'person') {
    const parts = partsOf(handle, entry.text)
    return (
      // Beside the bubble: inside it, the buttons nobody sees yet would leave a hole.
      <div id={placeOf(id)} className="group/message flex items-center justify-end gap-1">
        {onMark === undefined ? null : (
          <MessageMarks pinned={pinned} onPin={(next) => onMark(id, { pinned: next })} />
        )}
        <ChatMessage className="min-w-0 break-words" message={{ id, role: 'user', parts }} />
      </div>
    )
  }
  const parts = [{ type: 'text' as const, text: entry.text }]
  if (entry.from === 'teammate') {
    const asker = team.find((one) => one.profile.name === entry.name)
    return (
      <BotMessage
        name={entry.name}
        face={asker?.profile.face}
        time={shortTime(entry.at)}
        message={{ id: entry.id, role: 'assistant', parts }}
      />
    )
  }
  return (
    <BotMessage
      name={profile.name}
      face={profile.face}
      time={shortTime(entry.at)}
      origin={entry.routine === undefined ? undefined : { kind: 'routine', name: entry.routine }}
      message={{ id, role: 'assistant', parts }}
      id={placeOf(id)}
      className="group/message"
      actions={
        onMark === undefined ? undefined : (
          <MessageMarks
            // Its row stands in the gap before the next message.
            className="-mb-6"
            {...(reaction === undefined ? {} : { reaction })}
            reactions={REACTIONS}
            onReact={(next) => onMark(id, { reaction: next ?? null })}
            pinned={pinned}
            onPin={(next) => onMark(id, { pinned: next })}
          />
        )
      }
    />
  )
}
