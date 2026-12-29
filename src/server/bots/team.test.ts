import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { STARTERS } from '../../shared/ready-made.js'

const root = mkdtempSync(join(tmpdir(), 'bots-'))
afterAll(() => rmSync(root, { recursive: true, force: true }))

// Loading the packages behind this module can take seconds, which no single test should pay for.
await import('./team.js')

// The folder is read when the module loads, so every test loads the module again with its own.
let team: typeof import('./team.js')
beforeEach(async () => {
  vi.resetModules()
  vi.stubEnv('BOTS_DATA_DIR', mkdtempSync(join(root, 'data-')))
  team = await import('./team.js')
})

const profile = { ...STARTERS[0]!.profile, enabled: true, name: 'Night Owl' }

describe('the team', () => {
  it('starts empty, and publishing waits for the owner', async () => {
    const { bots, autopilot } = await team.readTeam()
    expect(bots).toEqual([])
    expect(autopilot).toBe(false)
  })

  it('keeps what was added and changed', async () => {
    const handle = await team.addBot(profile)
    await team.changeBot(handle, { profile: { ...profile, role: 'Watches the servers' } })
    await team.addBot({ ...profile, name: 'Gauge' })
    await team.removeBot('gauge')

    const { bots } = await team.readTeam()
    expect(bots.map((one) => one.handle)).toEqual(['night-owl'])
    expect((await team.findBot('night-owl'))?.profile.role).toBe('Watches the servers')
  })

  it('gives a bot added again a conversation of its own', async () => {
    const first = await team.findBot(await team.addBot(profile))
    await team.removeBot('night-owl')
    const second = await team.findBot(await team.addBot(profile))
    expect(second?.sessionId).not.toBe(first?.sessionId)
  })

  it('loses no bot when several are added at once', async () => {
    await Promise.all([1, 2, 3].map(() => team.addBot(profile)))
    const handles = (await team.readTeam()).bots.map((one) => one.handle)
    expect(handles).toEqual(['night-owl', 'night-owl-2', 'night-owl-3'])
  })

  it.each([
    ['João', 'joao'],
    ['  Q & A!  ', 'q-a'],
    ['日本', 'bot'],
  ])('writes the address of %s as %s', (name, handle) => {
    expect(team.freeHandle(name, [])).toBe(handle)
  })
})
