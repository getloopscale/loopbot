import { route } from 'loopzero/server/define'

import { answerSignIn } from '../../bots/accounts.js'
import { addAccountApp, AppError } from '../../bots/apps.js'
import { ownerOf } from '../../owner/access.js'

/**
 * Where a browser goes to sign in to an account, and where the service sends it back. Public because it
 * comes back without the owner's cookie, which `answerSignIn` then asks the browser for.
 */
export const GET = route()
  .policy('public')
  .handler(({ request }) =>
    answerSignIn(request, ownerOf(request) !== null, async (account, handle) => {
      try {
        await addAccountApp(handle, account)
        return undefined
      } catch (error) {
        if (error instanceof AppError) return error.message
        throw error
      }
    }),
  )
  .build()
