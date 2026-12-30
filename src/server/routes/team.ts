import { route } from 'loopzero/server/define'
import { z } from 'zod'

import { refuse } from '../bots/http.js'
import { changeTeam } from '../bots/team.js'
import { modelConnection } from '../model/connection.js'
import { ownerOnly } from '../owner/access.js'

export const PATCH = route()
  .policy(ownerOnly)
  .body(
    z.object({
      rules: z.string().max(10_000).optional(),
      autopilot: z.boolean().optional(),
      /** Empty: none. */
      backupModel: z.string().max(200).optional(),
      /** 0: no limit. */
      timezone: z
        .string()
        .refine((name) => Intl.supportedValuesOf('timeZone').includes(name) || name === 'UTC')
        .optional(),
      spendLimitUsd: z.number().min(0).max(1_000_000).optional(),
    }),
  )
  .handler(async ({ body }) => {
    if (body.backupModel) {
      const { models } = await modelConnection.view()
      if (!models.some((one) => one.id === body.backupModel)) {
        return refuse(400, 'No account you connected has this model.')
      }
    }
    await changeTeam(body)
    return { ok: true }
  })
  .build()
