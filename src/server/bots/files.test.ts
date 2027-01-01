import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  utimesSync,
} from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import type { InboundImage, MessageEvent } from 'loopzero-gateway'
import { afterAll, beforeEach, expect, it, vi } from 'vitest'

import { splitFiles, withFiles } from '../../shared/files.js'

const root = mkdtempSync(join(tmpdir(), 'files-'))
afterAll(() => rmSync(root, { recursive: true, force: true }))
vi.stubEnv('BOTS_DATA_DIR', root)
const { fileToolsOf, filesOf, folderOf, forgetFiles, keepFile, mediaTypeOf, readKept } =
  await import('./files.js')
const { readMessage } = await import('./channels.js')

const bytes = (text: string) => new TextEncoder().encode(text)
const CHATGPT = 'openai-chatgpt/gpt-6-luna'

beforeEach(async () => {
  vi.stubEnv('OPENAI_API_KEY', '')
  vi.stubEnv('OPENROUTER_API_KEY', '')
  await forgetFiles('scout')
})

it('names the type of a file by its ending, for the phone that opens it', () => {
  expect(mediaTypeOf('Report.PDF')).toBe('application/pdf')
  expect(mediaTypeOf('sales.csv')).toBe('text/csv')
  expect(mediaTypeOf('notes')).toBe('application/octet-stream')
})

it('keeps two files with the same name apart', async () => {
  const first = await keepFile('scout', { name: 'plan.txt', type: 'text/plain', bytes: bytes('a') })
  const second = await keepFile('scout', {
    name: 'plan.txt',
    type: 'text/plain',
    bytes: bytes('b'),
  })
  expect([first.name, second.name]).toEqual(['plan.txt', 'plan-2.txt'])
  expect(await readKept('scout', 'plan.txt')).toEqual(Buffer.from('a'))
})

it('lists the files the owner can open, the newest first, and no link or folder', async () => {
  await keepFile('scout', { name: 'old.txt', type: 'text/plain', bytes: bytes('abc') })
  await keepFile('scout', { name: 'new.txt', type: 'text/plain', bytes: bytes('a') })
  utimesSync(join(folderOf('scout'), 'old.txt'), 1000, 1000)
  symlinkSync('/etc/hostname', join(folderOf('scout'), 'link.txt'))
  mkdirSync(join(folderOf('scout'), 'folder'))

  expect(await filesOf('scout')).toMatchObject([
    { handle: 'scout', name: 'new.txt', bytes: 1 },
    { handle: 'scout', name: 'old.txt', bytes: 3, changedAt: '1970-01-01T00:16:40.000Z' },
  ])
  expect(await filesOf('nobody')).toEqual([])
})

it('gives a file no name that leads out of the folder or breaks the message', async () => {
  const file = await keepFile('scout', {
    name: '../../team"\n/> x.json',
    type: 'text/html; charset=utf-8',
    bytes: bytes('{}'),
  })
  expect(existsSync(join(root, 'files', 'scout', file.name))).toBe(true)
  expect(splitFiles(withFiles('Look.', [file]))).toEqual({ text: 'Look.', files: [file] })
  expect(await readKept('scout', '../../team.json')).toBeUndefined()
})

it('gives a bot the means to open its files', async () => {
  await keepFile('scout', { name: 'sales.csv', type: 'text/csv', bytes: bytes('May,412') })

  const tools = fileToolsOf('scout', CHATGPT)
  const read = tools.find((one) => one.name === 'read_file')
  expect(JSON.stringify(await read?.handler({ path: 'sales.csv' }))).toContain('May,412')
  expect(JSON.stringify(await read?.handler({ path: '../../team.json' }))).toContain(
    'path_traversal',
  )
  expect(tools.map((one) => one.name)).toContain('view_image')
  const blind = fileToolsOf('scout', 'openrouter/acme/text-only')
  expect(blind.map((one) => one.name)).not.toContain('view_image')
})

/** What a chat app hands over, with only what is read of it. */
const message = (media: Partial<Pick<MessageEvent, 'text' | 'images' | 'files' | 'audio'>>) =>
  ({ text: '', ...media }) as MessageEvent
const photo = (read: InboundImage['read']): InboundImage => ({ mediaType: 'image/jpeg', read })

it('keeps the photo that came with a message, and says so to the bot', async () => {
  const read = await readMessage(
    'scout',
    message({ text: 'What is this?', images: [photo(async () => bytes('jpeg'))] }),
  )
  expect('text' in read && splitFiles(read.text)).toEqual({
    text: 'What is this?',
    files: [{ name: 'image.jpg', type: 'image/jpeg' }],
  })
  expect(readFileSync(join(root, 'files', 'scout', 'image.jpg'), 'utf8')).toBe('jpeg')
})

it('tells the owner when a photo did not arrive', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const lost = photo(() => Promise.reject(new Error('gone')))
  expect(await readMessage('scout', message({ text: 'And this?', images: [lost] }))).toEqual({
    problem: 'I could not open file. Please send it again.',
  })
})

it('turns a voice message into words, or says what it needs to', async () => {
  const audio = { mediaType: 'audio/ogg', durationSeconds: 3, read: async () => bytes('ogg') }
  const without = await readMessage('scout', message({ audio }))
  expect('problem' in without && without.problem).toMatch(/needs an OpenAI or OpenRouter key/)

  const service = createServer((_request, response) => {
    response.setHeader('content-type', 'application/json')
    response.end(JSON.stringify({ text: 'Buy the milk.' }))
  })
  await new Promise<void>((done) => service.listen(0, '127.0.0.1', done))
  vi.stubEnv('OPENAI_API_KEY', 'a-key')
  const { port } = service.address() as AddressInfo
  vi.stubEnv('OPENAI_API_BASE_URL', `http://127.0.0.1:${port}/v1`)
  expect(await readMessage('scout', message({ audio }))).toEqual({ text: 'Buy the milk.' })
  service.close()
})
