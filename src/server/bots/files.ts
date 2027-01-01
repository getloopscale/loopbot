import { constants } from 'node:fs'
import { lstat, mkdir, open, readdir, rm, writeFile } from 'node:fs/promises'
import { join, parse } from 'node:path'

import { resolveModelCapabilities } from 'loopzero-sdk/models'
import { createReadFileTool, createViewImageTool } from 'loopzero-sdk-tools'
import { createExtractDocumentTool } from 'loopzero-sdk-tools/extract-document'
import { createReadPdfTool } from 'loopzero-sdk-tools/read-pdf'
import { lookup } from 'mime-types'

import type { FileView } from '../../shared/bots.js'
import { type AttachedFile, MAX_FILE_BYTES } from '../../shared/files.js'
import { DATA_DIR } from './store.js'

export const folderOf = (handle: string) => join(DATA_DIR, 'files', handle)

/** For a photo or a recording a chat app sends without a name. */
const ENDINGS: Partial<Record<string, string>> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/gif': '.gif',
  'image/webp': '.webp',
  'application/pdf': '.pdf',
  'text/plain': '.txt',
}

/** What a phone picks the app that opens a file by. */
export const mediaTypeOf = (name: string): string => lookup(name) || 'application/octet-stream'

/** `name` with nothing in it that means something to a file system, a model or the mark of a file. */
function plainName(name: string | undefined, type: string): string {
  const said = (name ?? '').replace(/[^\p{L}\p{N} ._()-]/gu, '_').replace(/^[. ]+/, '')
  const { name: stem, ext } = parse(said)
  return `${stem.slice(0, 80) || type.split('/')[0]}${ext.slice(0, 10) || (ENDINGS[type] ?? '')}`
}

/** Keep a file for a bot. It never takes the place of one that is there. */
export async function keepFile(
  handle: string,
  { name, type, bytes }: { name?: string | undefined; type: string; bytes: Uint8Array },
): Promise<AttachedFile> {
  if (bytes.length > MAX_FILE_BYTES) throw new RangeError('The file is too large.')
  const known = /^[\w.+-]+\/[\w.+-]+/.exec(type)?.[0] ?? 'application/octet-stream'
  const { name: stem, ext } = parse(plainName(name, known))
  await mkdir(folderOf(handle), { recursive: true, mode: 0o700 })
  for (let copy = 1; ; copy += 1) {
    const free = copy === 1 ? `${stem}${ext}` : `${stem}-${copy}${ext}`
    try {
      await writeFile(join(folderOf(handle), free), bytes, { flag: 'wx', mode: 0o600 })
      return { name: free, type: known }
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error
    }
  }
}

async function namesOf(handle: string): Promise<string[]> {
  return await readdir(folderOf(handle)).catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') return []
    throw error
  })
}

/** The files the owner can open, the newest first. A link or a folder a command made is not one. */
export async function filesOf(handle: string): Promise<FileView[]> {
  const found = await Promise.all(
    (await namesOf(handle)).map(async (name) => {
      const file = await lstat(join(folderOf(handle), name)).catch(
        (error: NodeJS.ErrnoException) => {
          // The bot deleted it between the two looks.
          if (error.code === 'ENOENT') return undefined
          throw error
        },
      )
      if (file?.isFile() !== true || file.size > MAX_FILE_BYTES) return []
      return [{ handle, name, bytes: file.size, changedAt: file.mtime.toISOString() }]
    }),
  )
  return found.flat().sort((a, b) => b.changedAt.localeCompare(a.changedAt))
}

/** The bytes of a file, or `undefined` when the bot has none with that name. */
export async function readKept(handle: string, name: string): Promise<Uint8Array | undefined> {
  // Only a name that is in the folder, so none can lead out of it.
  if (!(await namesOf(handle)).includes(name)) return undefined
  // A command of the bot can make a link to any file of the server, or a pipe that never ends.
  const flags = constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK
  const file = await open(join(folderOf(handle), name), flags).catch(
    (error: NodeJS.ErrnoException) => {
      if (error.code === 'ELOOP' || error.code === 'ENOENT') return undefined
      throw error
    },
  )
  if (file === undefined) return undefined
  try {
    const found = await file.stat()
    return found.isFile() && found.size <= MAX_FILE_BYTES ? await file.readFile() : undefined
  } finally {
    await file.close()
  }
}

export async function forgetFiles(handle: string): Promise<void> {
  await rm(folderOf(handle), { recursive: true, force: true })
}

/** Whether a picture in a tool's answer reaches the model. For one nobody described, it may not. */
const sees = (model: string) =>
  /^(openai-chatgpt|anthropic)\//.test(model) || resolveModelCapabilities(model).supportsVision

/** How a bot opens the files the owner gave it, and the ones it made. */
export function fileToolsOf(handle: string, model: string) {
  const options = { projectRoot: folderOf(handle) }
  const about = 'Path is the name the message of your owner gives it, or the one you gave it.'
  return [
    createReadFileTool({
      ...options,
      description: `Read a text file, such as a CSV. ${about}`,
    }),
    createReadPdfTool({ ...options, description: `Read a PDF. ${about}` }),
    createExtractDocumentTool({
      ...options,
      description: `Read a Word document (.docx). ${about}`,
    }),
    ...(sees(model)
      ? [
          createViewImageTool({
            ...options,
            maxBytes: MAX_FILE_BYTES,
            description: `Look at a picture. ${about}`,
          }),
        ]
      : []),
  ]
}
