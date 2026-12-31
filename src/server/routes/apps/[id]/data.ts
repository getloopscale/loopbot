import { route } from 'loopzero/server/define'
import { z } from 'zod'

import { refuse } from '../../../bots/http.js'
import { findApp, readAppData, writeAppData } from '../../../bots/works.js'
import { ownerOnly } from '../../../owner/access.js'

const idParam = z.object({ id: z.string() })

/** What an app keeps. The page around the app asks for it: the app itself has no network. */
export const GET = route()
  .policy(ownerOnly)
  .params(idParam)
  .handler(({ params }) => ({ value: readAppData(params.id) }))
  .build()

export const PUT = route()
  .policy(ownerOnly)
  .params(idParam)
  .body(z.object({ value: z.unknown() }))
  .handler(async ({ params, body }) => {
    if ((await findApp(params.id)) === undefined) return refuse(404, 'This app is no longer there.')
    return writeAppData(params.id, body.value)
      ? { ok: true }
      : refuse(413, 'This is more than an app can keep.')
  })
  .build()
