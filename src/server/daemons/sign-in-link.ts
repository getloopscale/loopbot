import { defineDaemon } from 'loopzero/server/daemon'

import { signInUrl } from '../owner/access.js'

function print() {
  const base = process.env.LOOPBOT_URL ?? `http://localhost:${process.env.PORT ?? '3000'}`
  console.log(`\n  Open this link to sign in. It works once, for an hour:\n  ${signInUrl(base)}\n`)
}

/**
 * Prints the link that makes a browser the owner's, and another one at each SIGUSR2, for a second
 * device. Whoever can read this output or signal the process already owns the server.
 */
export default defineDaemon('sign-in-link', {
  start() {
    print()
    process.on('SIGUSR2', print)
    return () => void process.off('SIGUSR2', print)
  },
})
