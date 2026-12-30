import { route } from 'loopzero/server/define'
import { z } from 'zod'

import { AppError, disconnectApp, refreshApp, setAppAsks } from '../../../../bots/apps.js'
import { itemParams, refuse } from '../../../../bots/http.js'
import { ownerOnly } from '../../../../owner/access.js'

/** Look at the app again, for tools that came or went. */
export const POST = route()
  .policy(ownerOnly)
  .params(itemParams)
  .handler(async ({ params }) => {
    try {
      await refreshApp(params.handle, params.id)
      return { ok: true }
    } catch (error) {
      if (error instanceof AppError) return refuse(422, error.message)
      throw error
    }
  })
  .build()

export const PATCH = route()
  .policy(ownerOnly)
  .params(itemParams)
  .body(z.object({ asks: z.boolean(), readsFreely: z.boolean() }).partial())
  .handler(async ({ params, body }) => {
    await setAppAsks(params.handle, params.id, body)
    return { ok: true }
  })
  .build()

export const DELETE = route()
  .policy(ownerOnly)
  .params(itemParams)
  .handler(async ({ params }) => {
    await disconnectApp(params.handle, params.id)
    return { ok: true }
  })
  .build()
