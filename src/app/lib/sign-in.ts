import { api } from './api'

/** What the server answers when the owner connects an app. */
export type SignInStep =
  | { step: 'done' }
  | { step: 'visit'; url: string }
  | { step: 'form'; action: string; manifest: string }
  | { step: 'client'; callback: string }

/** Leave for the page where the owner signs in. */
export function follow(next: SignInStep): void {
  if (next.step === 'visit') window.location.assign(next.url)
  if (next.step !== 'form') return
  const form = document.createElement('form')
  form.method = 'post'
  form.action = next.action
  const manifest = document.createElement('input')
  manifest.type = 'hidden'
  manifest.name = 'manifest'
  manifest.value = next.manifest
  form.append(manifest)
  document.body.append(form)
  form.submit()
}

/** Where the owner comes back to from a sign-in. */
export interface Arrival {
  handle: string
  /** Why the app was not connected. */
  problem?: string
}

const PROBLEMS: Record<string, string> = {
  access_denied: 'You did not allow it, so nothing was connected.',
  client_required: 'This app only takes an access token.',
  redirect_uri_mismatch: 'The app does not know this address of LoopBot.',
  unreachable: 'The app did not answer. Try again.',
}

/** Read why the browser came back, and take it out of the address so a reload does not repeat it. */
export function readArrival({ search }: { search: string }): Arrival | undefined {
  const params = new URLSearchParams(search)
  const handle = params.get('bot')
  if (handle === null) return undefined
  const code = params.get('connect_error')
  if (code === null) return { handle }
  return { handle, problem: PROBLEMS[code] ?? `The app was not connected: ${code}` }
}

/** GitHub sends the browser back twice: with the app it made, and after the repositories were chosen. */
export async function continueGitHub({ search }: { search: string }): Promise<boolean> {
  const params = new URLSearchParams(search)
  if (params.has('setup_action')) {
    window.location.replace('/api/connect/github/start')
    return true
  }
  const code = params.get('code')
  if (params.get('github') !== 'made' || code === null) return false
  const state = params.get('state') ?? ''
  const { url } = await api<{ url: string }>('/github-app', 'POST', { code, state })
  window.location.replace(url)
  return true
}
