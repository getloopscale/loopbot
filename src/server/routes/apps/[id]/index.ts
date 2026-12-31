import { route } from 'loopzero/server/define'
import { z } from 'zod'

import { refuse } from '../../../bots/http.js'
import { appDetails, removeApp, restoreApp } from '../../../bots/works.js'
import { ownerOnly } from '../../../owner/access.js'

const idParam = z.object({ id: z.string() })
const gone = () => refuse(404, 'This app is no longer there.')

export const GET = route()
  .policy(ownerOnly)
  .params(idParam)
  .handler(async ({ params }) => (await appDetails(params.id)) ?? gone())
  .build()

/** Go back to an older version. */
export const PUT = route()
  .policy(ownerOnly)
  .params(idParam)
  .body(z.object({ version: z.number().int().positive() }))
  .handler(async ({ params, body }) =>
    (await restoreApp(params.id, body.version)) ? { ok: true } : gone(),
  )
  .build()

/** Delete an app with its versions and what it kept. */
export const DELETE = route()
  .policy(ownerOnly)
  .params(idParam)
  .handler(async ({ params }) => {
    if ((await appDetails(params.id)) === undefined) return gone()
    await removeApp(params.id)
    return { ok: true }
  })
  .build()
