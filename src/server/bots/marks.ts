import { z } from 'zod'

import type { ChatEntry } from '../../shared/bots.js'
import { jsonFile } from './store.js'

const markSchema = z.object({ reaction: z.string().optional(), pinned: z.boolean().optional() })
export type Mark = z.infer<typeof markSchema>

const marksSchema = z.record(z.string(), z.record(z.string(), markSchema))

/** What the owner left on messages, by conversation and then by message. */
const file = jsonFile<z.infer<typeof marksSchema>>('marks.json', marksSchema, () => ({}))

/** Change the mark of one message. A reaction of `null` takes it back. */
export async function markMessage(
  sessionId: string,
  id: string,
  change: { reaction?: string | null; pinned?: boolean },
): Promise<void> {
  await file.update((all) => {
    const { [id]: before = {}, ...others } = all[sessionId] ?? {}
    const reaction =
      change.reaction === undefined ? before.reaction : (change.reaction ?? undefined)
    const pinned = change.pinned ?? before.pinned ?? false
    const mark: Mark = {
      ...(reaction === undefined ? {} : { reaction }),
      ...(pinned ? { pinned } : {}),
    }
    const marks = Object.keys(mark).length === 0 ? others : { ...others, [id]: mark }
    return { ...all, [sessionId]: marks }
  })
}

/** The entries with what the owner left on them. */
export async function withMarks(
  sessionId: string,
  entries: readonly ChatEntry[],
): Promise<ChatEntry[]> {
  const marks = (await file.read())[sessionId] ?? {}
  return entries.map((one) => (marks[one.id] === undefined ? one : { ...one, ...marks[one.id] }))
}

export async function forgetMarks(sessionId: string): Promise<void> {
  await file.update(({ [sessionId]: _gone, ...others }) => others)
}

/** How many reactions a bot is told about, and how much of each message. */
const TOLD = 5
const EXCERPT = 200

/** What the bot reads about the owner's reactions to what it said. Empty: there are none. */
export async function reactionsTo(
  sessionId: string,
  entries: readonly ChatEntry[],
): Promise<string> {
  return (await withMarks(sessionId, entries))
    .flatMap((one) =>
      one.from === 'bot' && one.reaction !== undefined
        ? [`- ${one.reaction} to: ${one.text.replace(/\s+/g, ' ').slice(0, EXCERPT)}`]
        : [],
    )
    .slice(-TOLD)
    .join('\n')
}
