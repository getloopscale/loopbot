import { type ReactNode, useEffect, useState } from 'react'

import { api } from '../lib/api'

type State = 'checking' | 'in' | 'out'

/** The ticket of a sign-in link, taken out of the address bar so it is not kept or shared. */
function takeTicket(): string | undefined {
  const ticket = new URLSearchParams(window.location.hash.slice(1)).get('ticket')
  if (ticket === null) return undefined
  window.history.replaceState(null, '', window.location.pathname + window.location.search)
  return ticket
}

let entering: Promise<boolean> | undefined
/** Once per page load: a ticket works once, and React may run an effect twice. */
function enter(): Promise<boolean> {
  return (entering ??= (async () => {
    const ticket = takeTicket()
    if (ticket !== undefined) {
      await api('/access/link', 'POST', { ticket }).catch(() => undefined)
    }
    return api('/access/session').then(
      () => true,
      () => false,
    )
  })())
}

/** Shows the app to the owner, and to anyone else how to sign in. */
export function SignIn({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>('checking')
  const [isSlow, setSlow] = useState(false)
  useEffect(() => {
    const slow = setTimeout(() => setSlow(true), 1000)
    void enter().then((signedIn) => setState(signedIn ? 'in' : 'out'))
    return () => clearTimeout(slow)
  }, [])

  if (state === 'checking') {
    return (
      <main className="flex h-full items-center justify-center p-6">
        <p role="status" className="text-muted-foreground">
          {isSlow ? 'Opening LoopBot. The first time can take a minute.' : ''}
        </p>
      </main>
    )
  }
  if (state === 'in') return children
  return (
    <main className="mx-auto flex h-full max-w-md flex-col justify-center gap-3 p-6">
      <h1 className="text-xl font-semibold">Sign in to LoopBot</h1>
      <p className="text-muted-foreground">
        Open the sign-in link that LoopBot printed where you started it. Each link works once. For a
        new one, start LoopBot again.
      </p>
    </main>
  )
}
