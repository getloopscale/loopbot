import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { expect, it, vi } from 'vitest'

vi.stubEnv('BOTS_DATA_DIR', mkdtempSync(join(tmpdir(), 'schedule-')))
/** Stands in for the turn of the bot, which is the model's. */
const turn = vi.fn<(prompt: string) => Promise<string>>()
vi.mock('./agent.js', () => ({
  askOnce: (_bot: unknown, _origin: unknown, prompt: string) => turn(prompt),
}))
const told = vi.fn(async (_handle: string, _text: string): Promise<string | undefined> => undefined)
vi.mock('./channels.js', () => ({ tellOwner: told }))

const { routinesOf, runRoutineNow, scheduleToolsOf } = await import('./routines.js')
const { addBot } = await import('./team.js')
const { STARTERS } = await import('../../shared/ready-made.js')

async function call(handle: string, name: string, input: Record<string, unknown>) {
  const tool = scheduleToolsOf(handle, 'America/Sao_Paulo').find((one) => one.name === name)
  return JSON.parse(String(await tool?.handler(input))) as { ok: boolean; error?: string }
}
const watch = { prompt: 'Say when the drill is back.', cron: '* * * * *' }

it('makes a routine the owner sees, and one bot cannot end the routine of another', async () => {
  expect(await call('scout', 'schedule_job', { ...watch, cron: '0 9 * * *' })).toMatchObject({
    ok: true,
  })
  const [made] = await routinesOf('scout')
  expect(made).toMatchObject({
    schedule: 'Every day at 09:00',
    timezone: 'America/Sao_Paulo',
    enabled: true,
  })
  expect(await call('quill', 'cancel_scheduled_job', { id: made!.id })).toMatchObject({ ok: false })
  expect(await call('scout', 'cancel_scheduled_job', { id: made!.id })).toMatchObject({ ok: true })
  expect(await routinesOf('scout')).toEqual([])
})

it('tells the owner once what a routine waited for, and ends it', async () => {
  const handle = await addBot({ ...STARTERS[0]!.profile, enabled: true })
  await call(handle, 'schedule_job', { ...watch, untilDone: true })
  const [{ id } = { id: '' }] = await routinesOf(handle)
  turn.mockResolvedValue('The drill is back. [DONE]')
  await runRoutineNow(handle, id)
  await vi.waitFor(() => expect(told).toHaveBeenCalledWith(handle, 'The drill is back.'))
  expect(await routinesOf(handle)).toMatchObject([{ id, enabled: false }])
})
