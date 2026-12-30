import { BotMessage, BotWorkReceipt, ChatMessage } from 'loopzero-ui'

import type { BotProfile, BotRow, ChatEntry } from '../../shared/bots'
import { partsOf } from '../lib/files'
import { shortTime } from '../lib/time'

/** One entry of the conversation: something said, or what a bot did. */
export function Entry({
  handle,
  entry,
  profile,
  team,
}: {
  handle: string
  entry: ChatEntry
  profile: BotProfile
  team: readonly BotRow[]
}) {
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
    return <ChatMessage className="break-words" message={{ id: entry.id, role: 'user', parts }} />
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
      message={{ id: entry.id, role: 'assistant', parts }}
    />
  )
}
