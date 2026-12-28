import type { IncomingMessage } from 'node:http'

import { ownerOf } from './owner/access.js'

/** Who is asking, for the policy of every route and of the agent. */
export function createContext({ request }: { request: IncomingMessage }) {
  const { cookie, 'sec-fetch-site': site } = request.headers
  const headers = new Headers()
  if (cookie !== undefined) headers.set('cookie', cookie)
  if (typeof site === 'string') headers.set('sec-fetch-site', site)
  return { subject: ownerOf(new Request('http://localhost/', { method: request.method, headers })) }
}
