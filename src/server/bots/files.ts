import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { join, parse } from 'node:path'

import { resolveModelCapabilities } from 'loopzero-sdk/models'
import { createReadFileTool, createViewImageTool } from 'loopzero-sdk-tools'
import { createExtractDocumentTool } from 'loopzero-sdk-tools/extract-document'
import { createReadPdfTool } from 'loopzero-sdk-tools/read-pdf'

import { type AttachedFile, MAX_FILE_BYTES } from '../../shared/files.js'
import { DATA_DIR } from './store.js'

const folderOf = (handle: string) => join(DATA_DIR, 'files', handle)

/** For a photo or a recording a chat app sends without a name. */
const ENDINGS: Partial<Record<string, string>> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/gif': '.gif',
  'image/webp': '.webp',
  'application/pdf': '.pdf',
  'text/plain': '.txt',
}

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

/** The bytes of a file, or `undefined` when the bot has none with that name. */
export async function readKept(handle: string, name: string): Promise<Uint8Array | undefined> {
  // Only a name that is in the folder, so none can lead out of it.
  if (!(await namesOf(handle)).includes(name)) return undefined
  return await readFile(join(folderOf(handle), name))
}

export async function forgetFiles(handle: string): Promise<void> {
  await rm(folderOf(handle), { recursive: true, force: true })
}

/** Whether a picture in a tool's answer reaches the model. For one nobody described, it may not. */
const sees = (model: string) =>
  /^(openai-chatgpt|anthropic)\//.test(model) || resolveModelCapabilities(model).supportsVision

/** How a bot opens the files the owner gave it. None until there is a file. */
export async function fileToolsOf(handle: string, model: string) {
  if ((await namesOf(handle)).length === 0) return []
  const options = { projectRoot: folderOf(handle) }
  const about = 'Path is the name the message gives it.'
  return [
    createReadFileTool({
      ...options,
      description: `Read a text file the owner attached, such as a CSV. ${about}`,
    }),
    createReadPdfTool({ ...options, description: `Read a PDF the owner attached. ${about}` }),
    createExtractDocumentTool({
      ...options,
      description: `Read a Word document (.docx) the owner attached. ${about}`,
    }),
    ...(sees(model)
      ? [
          createViewImageTool({
            ...options,
            maxBytes: MAX_FILE_BYTES,
            description: `Look at a picture the owner attached. ${about}`,
          }),
        ]
      : []),
  ]
}
