import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterAll, expect, it } from 'vitest'

const dir = mkdtempSync(join(tmpdir(), 'works-'))
process.env.BOTS_DATA_DIR = dir
const works = await import('./works.js')
const { toEntries } = await import('./conversation.js')
afterAll(() => rmSync(dir, { recursive: true, force: true }))

const [build, read, show] = works.workToolsOf('scout')
/** What a bot gets back when it calls the tool. */
const call = async (tool: typeof build, input: object) =>
  String(await tool?.handler(input as never, {} as never))
const page = (html: string, id = 'to-do') =>
  call(build, { artifact: { kind: 'app', id, title: 'To do', html } })

it('makes a new version of an app with the same id, and keeps what it saved', async () => {
  await page('<p>One</p>')
  expect(works.writeAppData('to-do', { done: ['milk'] })).toBe(true)
  await page('<p>Two</p>')

  expect(await works.appDetails('to-do')).toMatchObject({
    version: 2,
    handle: 'scout',
    versions: [{ version: 2 }, { version: 1 }],
  })
  expect(works.readAppData('to-do')).toEqual({ done: ['milk'] })
  expect(await call(read, { id: 'to-do' })).toBe('<p>Two</p>')
})

it('goes back to an older version without losing the newer one', async () => {
  expect(await works.restoreApp('to-do', 1)).toBe(true)
  expect((await works.findApp('to-do'))?.html).toBe('<p>One</p>')
  expect((await works.findApp('to-do', 2))?.html).toBe('<p>Two</p>')
  expect(await works.restoreApp('to-do', 9)).toBe(false)
})

it('takes no id that would not fit an address', async () => {
  await expect(page('<p>Hi</p>', '../files')).rejects.toThrow('small letters')
})

it('refuses more than an app may keep, and keeps what was there', () => {
  expect(works.writeAppData('to-do', 'x'.repeat(300 * 1024))).toBe(false)
  expect(works.readAppData('to-do')).toEqual({ done: ['milk'] })
})

it('leaves nothing of a deleted app for the next one with its id', async () => {
  await works.removeApp('to-do')
  expect(await works.appDetails('to-do')).toBeUndefined()
  await page('<p>New</p>')
  expect(works.readAppData('to-do')).toBeNull()
})

it('renews a card in its place', async () => {
  const card = (value: string) =>
    call(show, {
      artifact: { kind: 'metric', id: 'silver', title: 'Silver', label: 'Ounce', value },
    })
  await card('30')
  await card('31')
  expect(await works.cards.list({ mode: 'all' })).toMatchObject([{ id: 'silver', value: '31' }])
  expect(await works.worksInWords()).toContain('- silver: Silver')
})

it('shows what was made in the conversation, and nothing for a refused one', () => {
  const turn = (answer: string) => [
    { type: 'user', uuid: 'u', message: { role: 'user', content: 'Build it' } },
    {
      type: 'assistant',
      uuid: 'a',
      message: {
        role: 'assistant',
        content: [
          {
            type: 'tool_use',
            id: 't',
            name: 'build_app',
            input: { artifact: { id: 'to-do', title: 'To do' } },
          },
        ],
      },
    },
    {
      type: 'user',
      uuid: 'r',
      message: {
        role: 'user',
        content: [{ type: 'tool_result', tool_use_id: 't', content: answer }],
      },
    },
  ]
  expect(toEntries(turn('Built. It is version 1.')).at(-1)).toMatchObject({
    from: 'work',
    summary: 'Made an app',
    items: [{ label: 'To do', href: '/?at=studio&open=to-do' }],
  })
  expect(toEntries(turn('The id takes small letters')).some((one) => one.from === 'work')).toBe(
    false,
  )
})
