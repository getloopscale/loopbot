import { defineDaemon } from 'loopzero/server/daemon'

import { signInUrl } from '../owner/access.js'

/** Prints the link that makes a browser the owner's. Whoever reads the terminal owns the server. */
export default defineDaemon('sign-in-link', {
  start() {
    const base = process.env.LOOPBOT_URL ?? `http://localhost:${process.env.PORT ?? '3000'}`
    console.log(
      `\n  Open this link to sign in. It works once, for an hour:\n  ${signInUrl(base)}\n`,
    )
  },
})
