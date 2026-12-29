import { route } from 'loopzero/server/define'

import { modelConnection } from '../../model/connection.js'
import { ownerOnly } from '../../owner/access.js'

/** Starts a sign-in to the owner's ChatGPT plan and answers with the code to type there. */
export const POST = route()
  .policy(ownerOnly)
  .handler(async () => {
    await modelConnection.startChatGptSignIn()
    return modelConnection.view()
  })
  .build()

export const DELETE = route()
  .policy(ownerOnly)
  .handler(() => {
    modelConnection.stopChatGptSignIn()
    return modelConnection.view()
  })
  .build()
