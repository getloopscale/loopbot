import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterAll, beforeEach, expect, it, vi } from 'vitest'

const root = mkdtempSync(join(tmpdir(), 'skills-'))
afterAll(() => rmSync(root, { recursive: true, force: true }))

let skills: typeof import('./skills.js')
beforeEach(async () => {
  vi.resetModules()
  vi.stubEnv('BOTS_DATA_DIR', mkdtempSync(join(root, 'data-')))
  skills = await import('./skills.js')
}, 30_000)

const HOUSE = {
  name: 'House style',
  description: 'Use it before writing: "customers" first.',
  instructions: 'Sign every message with "The Pine Street team".\n\n---\n\nNo emoji.',
}

it('gives a skill to the whole team, until the owner turns it off for a bot', async () => {
  await skills.addSkill(HOUSE)
  const [skill] = await skills.skillsFor('scout')
  expect(await skills.agentSkillsOf('scout')).toMatchObject([
    { name: 'house-style', description: HOUSE.description, instructions: HOUSE.instructions },
  ])

  await skills.setSkill('scout', skill!.id, false)
  expect(await skills.agentSkillsOf('scout')).toEqual([])
  expect(await skills.agentSkillsOf('quill')).toHaveLength(1)
  await skills.setSkill('scout', skill!.id, true)
  expect(await skills.agentSkillsOf('scout')).toHaveLength(1)
})

it('changes a skill for every bot, and keeps two with the same name apart', async () => {
  await skills.addSkill(HOUSE)
  await skills.addSkill(HOUSE)
  const [first] = await skills.skillsFor('quill')
  await skills.editSkill(first!.id, { ...HOUSE, instructions: 'Short.' })

  const now = await skills.skillsFor('quill')
  expect(now.map((one) => one.name).sort()).toEqual(['house-style', 'house-style-2'])
  expect(now.find((one) => one.id === first!.id)?.instructions).toBe('Short.')

  await skills.removeSkill(first!.id)
  expect(await skills.skillsFor('quill')).toHaveLength(1)
  await expect(skills.editSkill(first!.id, HOUSE)).rejects.toThrow('This skill was deleted.')
})
