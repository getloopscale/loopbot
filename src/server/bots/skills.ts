import { join } from 'node:path'

import {
  createSkillLibrary,
  createSkillLibraryTool,
  type PersonalSkillLibrary,
  SkillLibraryError,
} from 'loopzero-agents/tools'
import { type InlineSkill, Skill } from 'loopzero-sdk'
import { z } from 'zod'

import type { SkillView } from '../../shared/bots.js'
import { DATA_DIR, jsonFile } from './store.js'
import { freeHandle } from './team.js'

export const skillSchema = z.object({
  name: z.string().trim().min(1).max(60),
  /** When to use it. All a bot reads until it needs the skill. */
  description: z.string().trim().min(1).max(400),
  instructions: z.string().trim().min(1).max(20_000),
})
type SkillText = z.infer<typeof skillSchema>

/** One library for the team, as `SKILL.md` folders with every revision they had. */
const library: PersonalSkillLibrary = createSkillLibrary({
  root: join(DATA_DIR, 'skills'),
}).forPerson('team')

/** The tool a bot writes a skill with, for work it was taught in the conversation. */
export const skillLibraryTool = createSkillLibraryTool(library)

/** The bots that do without a skill, by its id. A new skill is for the whole team. */
const off = jsonFile<Record<string, string[]>>(
  'skills-off.json',
  z.record(z.string(), z.array(z.string())),
  () => ({}),
)

/** The request makes no sense for the library. The message is for the owner. */
export class SkillError extends Error {}

async function asked<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work()
  } catch (error) {
    if (!(error instanceof SkillLibraryError) || error.reason === 'STORE') throw error
    throw new SkillError(
      error.reason === 'NOT_FOUND' ? 'This skill was deleted.' : 'This skill could not be saved.',
    )
  }
}

const fileOf = (slug: string, { description, instructions }: SkillText) =>
  `---\nname: ${slug}\ndescription: ${JSON.stringify(description)}\n---\n\n${instructions}\n`

/** What follows the fields at the top of a `SKILL.md`. */
const bodyOf = (content: string) => content.replace(/^---\n[\s\S]*?\n---\n/, '').trim()

export async function skillsFor(handle: string): Promise<SkillView[]> {
  const [entries, without] = await Promise.all([library.list(), off.read()])
  return await Promise.all(
    entries.map(async ({ skillId, slug, description }) => ({
      id: skillId,
      name: slug,
      description,
      instructions: bodyOf((await library.read(skillId)).content),
      on: without[skillId]?.includes(handle) !== true,
    })),
  )
}

export async function addSkill(skill: SkillText): Promise<void> {
  const taken = (await library.list()).map((one) => one.slug)
  const slug = freeHandle(skill.name, taken)
  await asked(() => library.create({ slug, content: fileOf(slug, skill) }))
}

/** Changes it for every bot. The files a skill carries stay. */
export async function editSkill(skillId: string, skill: SkillText): Promise<void> {
  await asked(async () => {
    const { entry } = await library.read(skillId)
    const others = (await library.list()).filter((one) => one.skillId !== skillId)
    const slug = freeHandle(
      skill.name,
      others.map((one) => one.slug),
    )
    const content = fileOf(slug, skill)
    await library.update({ skillId, expectedRevision: entry.revision, slug, content })
  })
}

export async function removeSkill(skillId: string): Promise<void> {
  await asked(() => library.remove({ skillId }))
  await off.update(({ [skillId]: _gone, ...rest }) => rest)
}

export async function setSkill(handle: string, skillId: string, on: boolean): Promise<void> {
  await off.update((all) => {
    const others = (all[skillId] ?? []).filter((one) => one !== handle)
    return { ...all, [skillId]: on ? others : [...others, handle] }
  })
}

/** The skills of a bot as its agent takes them. It reads the instructions when it needs them. */
export async function agentSkillsOf(handle: string): Promise<InlineSkill[]> {
  return (await skillsFor(handle))
    .filter((one) => one.on)
    .map(({ name, description, instructions }) => Skill.create({ name, description, instructions }))
}
