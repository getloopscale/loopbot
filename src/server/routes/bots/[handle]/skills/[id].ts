import { route } from 'loopzero/server/define'
import { z } from 'zod'

import { itemParams, refuse } from '../../../../bots/http.js'
import {
  editSkill,
  removeSkill,
  setSkill,
  SkillError,
  skillSchema,
} from '../../../../bots/skills.js'
import { ownerOnly } from '../../../../owner/access.js'

async function done(work: Promise<void>) {
  try {
    await work
    return { ok: true }
  } catch (error) {
    if (error instanceof SkillError) return refuse(404, error.message)
    throw error
  }
}

/** Turn it on or off for this bot. */
export const PATCH = route()
  .policy(ownerOnly)
  .params(itemParams)
  .body(z.object({ on: z.boolean() }))
  .handler(({ params, body }) => done(setSkill(params.handle, params.id, body.on)))
  .build()

/** Change it for the whole team. */
export const PUT = route()
  .policy(ownerOnly)
  .params(itemParams)
  .body(skillSchema)
  .handler(({ params, body }) => done(editSkill(params.id, body)))
  .build()

/** Delete it for the whole team. */
export const DELETE = route()
  .policy(ownerOnly)
  .params(itemParams)
  .handler(({ params }) => done(removeSkill(params.id)))
  .build()
