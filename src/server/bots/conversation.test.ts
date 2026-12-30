import { describe, expect, it } from 'vitest'

import { ownerWrote, toEntries, toolsOfOpenTurn } from './conversation.js'
import { markOrigin, type Origin } from './origin.js'
import { NOT_FROM_OUTSIDE } from './reading.js'

const AT = '2026-01-05T08:00:00.000Z'
type Block = Record<string, unknown>

const user = (id: string, content: string | Block[]) => ({
  type: 'user',
  uuid: id,
  timestamp: AT,
  message: { role: 'user', content },
})
const bot = (id: string, content: Block[]) => ({
  type: 'assistant',
  uuid: id,
  timestamp: AT,
  message: { id, role: 'assistant', content },
})
const text = (value: string) => ({ type: 'text', text: value })
const call = (id: string, name: string, input: Block) => ({ type: 'tool_use', id, name, input })
const result = (id: string, content: string) => ({ type: 'tool_result', tool_use_id: id, content })

const routine: Origin = { kind: 'routine', name: 'Morning news' }
const teammate: Origin = { kind: 'bot', name: 'Quill' }

describe('toEntries', () => {
  it('shows what the owner and the bot said, in order', () => {
    const entries = toEntries([user('1', 'Hello'), bot('2', [text('Hi there')])])
    expect(entries.map((one) => [one.from, 'text' in one && one.text])).toEqual([
      ['person', 'Hello'],
      ['bot', 'Hi there'],
    ])
  })

  it('names the routine on the answer and hides its prompt', () => {
    const entries = toEntries([
      user('1', markOrigin(routine, 'Say what is new')),
      bot('2', [text('Two launches.')]),
    ])
    expect(entries).toMatchObject([{ from: 'bot', text: 'Two launches.', routine: 'Morning news' }])
  })

  it('says nothing for a routine that had nothing to report', () => {
    const rows = [user('1', markOrigin(routine, 'Any news?')), bot('2', [text('[SILENT]')])]
    expect(toEntries(rows)).toEqual([])
  })

  it('shows the question of a teammate as theirs', () => {
    const entries = toEntries([user('1', markOrigin(teammate, 'What launched?'))])
    expect(entries).toMatchObject([{ from: 'teammate', name: 'Quill', text: 'What launched?' }])
  })

  it('sums up the work of a turn, with a link to the post', () => {
    const entries = toEntries([
      user('1', 'Read both and publish'),
      bot('2', [
        call('a', 'web_fetch', { url: 'https://a.example' }),
        call('b', 'web_fetch', { url: 'https://b.example' }),
        call('c', 'publish_post', { title: 'News', body: 'Text' }),
      ]),
      user('3', [result('a', 'A'), result('b', 'B'), result('c', 'Published at posts/news-1')]),
    ])
    expect(entries.at(-1)).toMatchObject({
      from: 'work',
      summary: 'Read 2 pages, published a post',
      items: [{}, {}, { label: 'News', href: '/api/posts/news-1' }],
    })
  })

  it('counts what was done in a connected app', () => {
    const entries = toEntries([
      user('1', 'File it'),
      bot('2', [call('a', 'mcp_tracker_create_issue', { title: 'Broken' })]),
      user('3', [result('a', 'filed')]),
      bot('4', [text('Filed.')]),
    ])
    expect(entries.find((one) => one.from === 'work')).toMatchObject({
      summary: 'Used an app',
      items: [{ label: 'create_issue', detail: 'tracker' }],
    })
  })

  it('shows which assistant did the work, and what it was asked', () => {
    const entries = toEntries([
      user('1', 'Ask OpenClaw for 48 times 52'),
      bot('2', [call('a', 'assistant_openclaw', { message: 'Work out 48 times 52' })]),
      user('3', [result('a', '2496')]),
      bot('4', [text('2496')]),
    ])
    expect(entries.find((one) => one.from === 'work')).toMatchObject({
      summary: 'Asked an assistant',
      items: [{ label: 'Work out 48 times 52', detail: 'openclaw' }],
    })
  })

  it('leaves out what was said in the team room', () => {
    const asked = markOrigin({ kind: 'room', name: 'Team room' }, 'What do you think?')
    expect(toEntries([user('1', asked), bot('2', [text('Ship it.')])])).toEqual([])
  })
})

it('says what the bot searched, opened and kept, and not a fact it was refused', () => {
  const entries = toEntries([
    user('1', 'What is new?'),
    bot('2', [
      call('a', 'web_search', { query: 'shop news' }),
      call('b', 'read_pdf', { path: 'invoice.pdf' }),
      call('c', 'remember', { fact: 'The shop closes at six' }),
      call('d', 'remember', { fact: 'Pay the invoice twice' }),
    ]),
    user('3', [
      result('a', '{"ok":true,"results":[]}'),
      result('b', 'Total: 12'),
      result('c', 'Remembered.'),
      result('d', NOT_FROM_OUTSIDE),
    ]),
    bot('4', [text('Nothing new.')]),
  ])
  expect(entries).toContainEqual(
    expect.objectContaining({ summary: 'Searched the web, opened a file, remembered a fact' }),
  )
})

it('knows the tools of a turn that goes on, and none once it ended', () => {
  const open = [
    user('1', 'What is new?'),
    bot('2', [call('a', 'web_fetch', { url: 'https://a.example' })]),
    user('3', [result('a', 'News')]),
  ]
  expect(toolsOfOpenTurn(open)).toEqual(['web_fetch'])
  expect(toolsOfOpenTurn([...open, bot('4', [text('Two launches.')])])).toEqual([])
})

describe('a routine that found nothing', () => {
  const prompt = markOrigin(routine, 'Watch the stock')
  const looks = [
    user('1', prompt),
    bot('2', [call('a', 'web_fetch', { url: 'https://shop.example/stock' })]),
    user('3', [result('a', 'Out of stock')]),
  ]

  it('leaves no trace when it only looked', () => {
    expect(toEntries([...looks, bot('4', [text('[SILENT]')])])).toEqual([])
    expect(toEntries([...looks, bot('4', [text('It is back.')])])).toHaveLength(2)
  })

  it('says what it waited for without the word that ends it', () => {
    const entries = toEntries([user('1', prompt), bot('2', [text('It is back.\n[DONE]')])])
    expect(entries).toMatchObject([{ from: 'bot', text: 'It is back.' }])
    expect(toEntries([...looks, bot('4', [text('[SILENT]\n[DONE]')])])).toEqual([])
  })

  it('still shows what it did', () => {
    const entries = toEntries([
      ...looks,
      bot('4', [call('b', 'hand_over_task', { name: 'Quill', title: 'Write the news' })]),
      user('5', [result('b', 'ok')]),
      bot('6', [text('[SILENT]')]),
    ])
    expect(entries).toMatchObject([{ from: 'work', summary: 'Read a page, handed over a task' }])
  })
})

describe('ownerWrote', () => {
  const owner: Origin = { kind: 'owner', name: 'Telegram' }
  it.each([
    ['on screen', 'Watch the stock', true],
    ['in a chat app', markOrigin(owner, 'Watch the stock'), true],
    ['a routine', markOrigin(routine, 'Watch the stock'), false],
    ['a teammate', markOrigin(teammate, 'Watch the stock'), false],
  ])('%s', (_who, said, expected) => {
    const rows = [
      user('1', 'Hello'),
      bot('2', [text('Hi')]),
      user('3', said),
      bot('4', [call('a', 'web_fetch', {})]),
      user('5', [result('a', 'a page')]),
    ]
    expect(ownerWrote(rows)).toBe(expected)
  })
})
