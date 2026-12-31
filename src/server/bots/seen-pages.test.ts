import { expect, it } from 'vitest'

import { calculateTool } from './calculate.js'
import { seenPages, tableNote } from './seen-pages.js'

/** What the browser tool answers, cut to three rows. */
const page = (number: number, rows: string) => `### Ran Playwright code
\`\`\`js
await page.getByRole('link', { name: 'Next page' }).click();
\`\`\`
### Page
- Page URL: https://library.example/loans?page=${number}
- Page Title: Elm Library
### Snapshot
- generic [active] [ref=f${number}e1]:
  - heading "Elm Library" [level=1] [ref=f${number}e2]
  - paragraph [ref=f${number}e3]: Today is 2026-11-10.
  - table [ref=f${number}e4]:
    - rowgroup [ref=f${number}e5]:
${rows}
### Events
- New console entries: console.log#L1`
const row = (loan: string, state: string, fee: string) => `      - row [ref=e6]:
        - cell "${loan}" [ref=e7]
        - cell [ref=e8]:
          - link "${state}" [ref=e9]:
            - /url: /state
        - cell [ref=e10]: "${fee}"`

const called = (id: string, name: string) => ({
  type: 'assistant',
  message: { content: [{ type: 'tool_use', id, name, input: {} }] },
})
const answered = (id: string, content: unknown) => ({
  type: 'user',
  message: { content: [{ type: 'tool_result', tool_use_id: id, content }] },
})
const asked = (text: string) => ({ type: 'user', message: { content: text } })
const looked = (id: string, content: string) => [
  called(id, 'mcp_browser_browser_click'),
  answered(id, [{ type: 'text', text: content }]),
]

const FIRST = page(1, [row('L-1', 'Out', '1.10'), row('L-2', 'Returned', '9.00')].join('\n'))
const SECOND = page(2, row('L-3', 'Out', '2.20'))

it('reads the address, the text and the rows of every table', () => {
  const [first, second] = seenPages([
    asked('Add up'),
    ...looked('a', FIRST),
    ...looked('b', SECOND),
  ])
  expect(first).toEqual({
    url: 'https://library.example/loans?page=1',
    text: 'Elm Library\nToday is 2026-11-10.\nL-1\nOut\n1.10\nL-2\nReturned\n9.00',
    rows: [
      ['L-1', 'Out', '1.10'],
      ['L-2', 'Returned', '9.00'],
    ],
  })
  expect(second?.rows).toEqual([['L-3', 'Out', '2.20']])
})

it('counts a page once, however often the bot looked at it', () => {
  const again = FIRST.replaceAll('f1e', 'f7e')
  expect(seenPages([asked('Add up'), ...looked('a', FIRST), ...looked('b', again)])).toHaveLength(1)
})

it('keeps the pages of an earlier question until the bot opens others', () => {
  const before = [asked('Add up'), ...looked('a', FIRST), asked('And the ones that are out?')]
  expect(seenPages(before)).toHaveLength(1)
  expect(seenPages([...before, ...looked('b', SECOND)]).map((one) => one.rows)).toEqual([
    [['L-3', 'Out', '2.20']],
  ])
})

it('takes nothing from other tools, nor from a page that did not come', () => {
  const other = [called('a', 'web_fetch'), answered('a', FIRST)]
  expect(seenPages([asked('Read'), ...other, called('b', 'mcp_browser_browser_click')])).toEqual([])
})

it('hands the pages to the code, so the bot copies no number', async () => {
  const rows = [asked('Add up'), ...looked('a', FIRST), ...looked('b', SECOND)]
  const code = `const pages = await api.browser_pages({})
const out = pages.flatMap((one) => one.rows).filter(([, state]) => state === 'Out')
return [out.length, out.reduce((sum, [, , fee]) => sum + Number(fee), 0).toFixed(2)]`
  const answer = await calculateTool(() => rows).handler({ code })
  expect(JSON.parse(String(answer))).toEqual([2, '3.30'])
})

it('refuses numbers copied from the rows by hand, and shows how the rows look', async () => {
  const fees = ['1.10', '2.20', '3.30', '4.40', '5.50', '6.60']
  const table = page(1, fees.map((fee, at) => row(`L-${at}`, 'Out', fee)).join('\n'))
  const calculate = calculateTool(() => [asked('Add up'), ...looked('a', table)])
  const copied = await calculate.handler({ code: `return [${fees.join()}].length` })
  expect(copied).toContain('Not run')
  expect(copied).toContain('["L-1","Out","2.20"]')
  expect(await calculate.handler({ code: 'return 1.10 * 2.20' })).toContain('2.42')
})

it('says next to a long table how to count it', () => {
  const long = Array.from({ length: 12 }, (_, at) => row(`L-${at}`, 'Out', '1.10')).join('\n')
  expect(tableNote(page(1, long))).toContain('a table of 12 rows')
  expect(tableNote(FIRST)).toBeUndefined()
})
