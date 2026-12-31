import type { UIMessagePart } from 'loopzero-ui'

import { type AttachedFile, splitFiles } from '../../shared/files'
import { reasonOf } from './api'

/** Where the owner opens a file of a bot. */
export const addressOf = (handle: string, name: string): string =>
  `/api/bots/${handle}/files/${encodeURIComponent(name)}`

/** What the owner said, with a part for each file that came with it. */
export function partsOf(handle: string, message: string): UIMessagePart[] {
  const { text, files } = splitFiles(message)
  return [
    ...files.map(({ name, type }) => ({
      type: 'file' as const,
      // Next to its name, `docx` says more than the full type of a Word file.
      mediaType: type.startsWith('image/') ? type : (name.split('.').at(-1) ?? type),
      filename: name,
      url: addressOf(handle, name),
    })),
    ...(text === '' ? [] : [{ type: 'text' as const, text }]),
  ]
}

/** Give a bot a file. The answer has the name the bot knows it by. */
export async function upload(handle: string, file: File): Promise<AttachedFile> {
  const body = new FormData()
  body.append('file', file)
  const response = await fetch(`/api/bots/${handle}/files`, {
    method: 'POST',
    headers: { 'X-LoopZero-Action': '1' },
    body,
  })
  if (!response.ok) throw new Error(await reasonOf(response))
  return (await response.json()) as AttachedFile
}

/** The words in a recording of the owner. */
export async function wordsOf(handle: string, recording: Blob): Promise<string> {
  const body = new FormData()
  body.append('file', recording, 'voice')
  const response = await fetch(`/api/bots/${handle}/words`, {
    method: 'POST',
    headers: { 'X-LoopZero-Action': '1' },
    body,
  })
  if (!response.ok) throw new Error(await reasonOf(response))
  return ((await response.json()) as { text: string }).text
}
