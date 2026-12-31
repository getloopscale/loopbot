import { expect, it } from 'vitest'

import { calculateTool } from './calculate.js'

const run = async (code: string): Promise<unknown> =>
  JSON.parse(String(await calculateTool(() => []).handler({ code })))

it('answers with what the code returns', async () => {
  const code = `const rows = [[1, 10], [1, 10], [2, 20]]
return [...new Map(rows).values()].reduce((sum, amount) => sum + amount, 0)`
  expect(await run(code)).toBe(30)
})

it('gives the code nothing of this machine', async () => {
  const code = 'return [typeof process, typeof require, typeof fetch]'
  expect(await run(code)).toEqual(['undefined', 'undefined', 'undefined'])
})

it('does not read an address that acts, nor one of the network of the owner', async () => {
  await expect(
    run(`return await api.web_fetch({ url: 'https://shop.example/posts/7/delete' })`),
  ).rejects.toThrow('where the owner decides')
  const own = await run(`return await api.web_fetch({ url: 'http://127.0.0.1:3000/' })`)
  expect(own).toMatchObject({ ok: false })
})
