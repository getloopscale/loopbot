import { mkdtempSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { expect, it, vi } from 'vitest'

const root = mkdtempSync(join(tmpdir(), 'commands-'))
vi.stubEnv('BOTS_DATA_DIR', root)
const { commandToolsOf } = await import('./commands.js')
const { fileToolsOf, folderOf, readKept } = await import('./files.js')
const { bringsOutsideWords } = await import('./reading.js')

const SECRET = 'the key of the owner'

async function give(path: string): Promise<string> {
  const tools = await commandToolsOf('scout')
  return JSON.stringify(await tools.find((one) => one.name === 'give_file')?.handler({ path }))
}

it('gives the owner a file a command made', async () => {
  await commandToolsOf('scout')
  writeFileSync(join(folderOf('scout'), 'sales by region.csv'), 'North,10')
  expect(await give('sales by region.csv')).toContain(
    '/api/bots/scout/files/sales%20by%20region.csv',
  )
  expect(await give('missing.csv')).toContain('There is no file missing.csv')
})

it('follows no link a command made to a file of the server', async () => {
  await commandToolsOf('scout')
  writeFileSync(join(root, 'account.json'), SECRET)
  symlinkSync(join(root, 'account.json'), join(folderOf('scout'), 'notes.txt'))

  expect(await readKept('scout', 'notes.txt')).toBeUndefined()
  expect(await give('notes.txt')).toContain('There is no file notes.txt')
  for (const tool of fileToolsOf('scout', 'openai-chatgpt/gpt-6-luna')) {
    const answer = JSON.stringify(await tool.handler({ path: 'notes.txt' }))
    expect(answer, tool.name).not.toContain(SECRET)
    expect(answer, tool.name).toContain('path_traversal')
  }
})

it('counts what a command prints as words from outside, since it can print a file', () => {
  expect(bringsOutsideWords('run_command')).toBe(true)
})
