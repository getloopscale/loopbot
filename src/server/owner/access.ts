import { join } from 'node:path'

import {
  type BrowserAccess,
  createBrowserAccess,
  createSignInLinks,
  openBrowserSessionStore,
} from 'loopzero-host/browser-access'
import type { RoutePolicyInput, RouteSubject } from 'loopzero/server/define'

import { DATA_DIR } from '../bots/store.js'

const HOUR_MS = 60 * 60_000

/** On `globalThis` so the daemon that prints a link and the route that takes it share the tickets. */
const SLOT = Symbol.for('loopbot.owner.access')
const shared = globalThis as { [SLOT]?: BrowserAccess }

/** How the owner's browsers sign in: a link that works once, then a session of their own. */
export function ownerAccess(): BrowserAccess {
  if (shared[SLOT] !== undefined) return shared[SLOT]
  const sessions = openBrowserSessionStore({ file: join(DATA_DIR, 'browser-sessions.json') })
  return (shared[SLOT] = createBrowserAccess({
    sessions,
    signInLinks: createSignInLinks({ sessions, ttlMs: HOUR_MS }),
    basePath: '/api',
    cookieName: 'loopbot_session',
  }))
}

/** The owner, when the request carries the cookie of a signed-in browser. */
export function ownerOf(request: Request): RouteSubject | null {
  return ownerAccess().sessionOf(request) === undefined ? null : { id: 'owner' }
}

/** The policy of every route that shows or changes something of the owner. */
export const ownerOnly = ({ subject }: Pick<RoutePolicyInput, 'subject'>) =>
  subject?.id === 'owner' || { allowed: false as const, reason: 'the owner is not signed in' }

/**
 * A sign-in link. The ticket goes after `#`, which a browser never sends to a server, so it stays out
 * of access logs.
 */
export function signInUrl(base: string): string {
  const links = ownerAccess().signInLinks
  if (links === undefined) throw new Error('Sign-in links are off.')
  const url = new URL(base)
  url.hash = `ticket=${links.issue().ticket}`
  return url.toString()
}
