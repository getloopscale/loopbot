import { Button, MCPServerCard } from 'loopzero-ui'
import { useState } from 'react'

import type { BotRow, BotView } from '../../shared/bots'
import { useSend } from '../hooks/use-send'
import { api } from '../lib/api'
import { GOOGLE_CLIENT_PAGE, READY_ACCOUNTS, type ReadyAccount } from '../../shared/ready-accounts'
import { follow, type SignInStep } from '../lib/sign-in'
import { AskSwitch } from './AskSwitch'
import { Assistants } from './Assistants'
import { Channels } from './Channels'
import { Computer } from './Computer'
import { Problem } from './Problem'
import { ScrollRegion } from './ScrollRegion'
import { Field, SendForm } from './SendForm'

type Call = (target: string, method: string, body?: unknown) => Promise<void>

/** What the bot can reach outside this app. */
export function Connections({
  row,
  bot,
  problem,
  onChange,
}: {
  row: BotRow
  bot: BotView
  /** Why the app the owner was signing in to was not connected. */
  problem: string | undefined
  onChange: () => Promise<void>
}) {
  const path = `/bots/${bot.handle}`
  const call: Call = async (target, method, body) => {
    await api(target, method, body)
    await onChange()
  }
  return (
    <ScrollRegion label="Connections">
      <Apps bot={bot} path={path} problem={problem} call={call} onChange={onChange} />
      <Computer
        name={row.profile.name}
        on={bot.browser}
        path={`${path}/browser`}
        rules={bot.browserRules}
        onRule={(what, allow) => call(`${path}/browser/rules`, 'PUT', { what, allow })}
        onChange={(on) => call(`${path}/browser`, 'PUT', { on })}
      />
      <Channels bot={bot} name={row.profile.name} call={call} onChange={onChange} />
      <Assistants
        name={row.profile.name}
        assistants={bot.assistants}
        onConnect={(assistant) => call(`${path}/assistants`, 'POST', assistant)}
        onAsks={(id, asks) => call(`${path}/assistants/${id}`, 'PATCH', { asks })}
        onDisconnect={(id) => call(`${path}/assistants/${id}`, 'DELETE')}
      />
    </ScrollRegion>
  )
}

function Apps({
  bot,
  path,
  problem,
  call,
  onChange,
}: {
  bot: BotView
  path: string
  problem: string | undefined
  call: Call
  onChange: () => Promise<void>
}) {
  const connect = async (target: string, body: unknown) => {
    const next = await api<SignInStep>(target, 'POST', body)
    follow(next)
    if (next.step === 'done') await onChange()
    return next
  }
  const offered = READY_ACCOUNTS.filter(
    (one) => !bot.apps.some((app) => app.id === one.id && !app.signedOut),
  )
  return (
    <section aria-label="Apps" className="grid gap-4">
      <div>
        <h3 className="font-medium">Apps</h3>
        <p className="text-muted-foreground text-sm">
          Accounts this bot can use. It asks you before every use, until you say otherwise.
        </p>
      </div>
      <Problem>{problem}</Problem>
      {bot.apps.map((app) => (
        <div key={app.id} className="grid gap-2">
          <MCPServerCard
            server={{
              ...app,
              endpoint: app.url,
              status: app.signedOut ? 'disconnected' : 'connected',
              ...(app.signedOut && { message: 'Sign in again to use it.' }),
            }}
            onRestart={(id) => call(`${path}/apps/${id}`, 'POST')}
            onDisconnect={(id) => call(`${path}/apps/${id}`, 'DELETE')}
          />
          <AskSwitch
            on={app.asks}
            label={`Ask me before every use of ${app.name}`}
            onChange={(asks) => call(`${path}/apps/${app.id}`, 'PATCH', { asks })}
          />
          {app.asks && app.reads.length > 0 ? (
            <AskSwitch
              on={app.readsFreely}
              label={`Let it read without asking (${app.reads.length} of ${app.tools.length} tools only read, says ${app.name})`}
              onChange={(readsFreely) => call(`${path}/apps/${app.id}`, 'PATCH', { readsFreely })}
            />
          ) : null}
        </div>
      ))}
      {offered.length === 0 ? null : (
        <ul className="divide-y divide-border/40">
          {offered.map((one) => (
            <Account
              key={one.id}
              account={one}
              onConnect={(client) =>
                connect(`${path}/accounts/${one.id}`, client === undefined ? {} : { client })
              }
            />
          ))}
        </ul>
      )}
      <details className="grid gap-4">
        <summary className="cursor-pointer text-sm">Another app, by its MCP address</summary>
        <div className="pt-4">
          <SendForm
            action="Connect"
            onSend={async (field) => {
              await connect(`${path}/apps`, {
                name: field('name'),
                url: field('url'),
                token: field('token'),
              })
            }}
          >
            <Field name="name" label="Name" required />
            <Field name="url" label="MCP address" type="url" placeholder="https://" required />
            <Field
              name="token"
              label="Access token"
              type="password"
              hint="Leave it empty for an app you sign in to."
            />
          </SendForm>
        </div>
      </details>
    </section>
  )
}

/** An account offered by name: one button, and for Google the app the owner makes there first. */
function Account({
  account,
  onConnect,
}: {
  account: ReadyAccount
  onConnect: (client?: { id: string; secret: string }) => Promise<SignInStep>
}) {
  const [callback, setCallback] = useState<string>()
  const { busy, error, run } = useSend()
  const connect = async () => {
    const next = await onConnect()
    if (next.step === 'client') setCallback(next.callback)
  }
  return (
    <li className="grid gap-4 py-3">
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0">
          <p className="text-sm">{account.name}</p>
          <p className="text-muted-foreground text-sm">{account.about}</p>
        </div>
        {callback === undefined ? (
          <Button
            size="sm"
            variant="secondary"
            aria-label={`Connect ${account.name}`}
            disabled={busy}
            onClick={() => void run(connect)}
          >
            Connect
          </Button>
        ) : null}
      </div>
      <Problem>{error}</Problem>
      {callback === undefined ? null : (
        <SendForm
          action="Sign in with Google"
          onSend={async (field) => {
            await onConnect({ id: field('id'), secret: field('secret') })
          }}
        >
          <div className="grid gap-2 text-muted-foreground text-sm">
            <p>
              Google asks you to make an app of your own, once.{' '}
              <a className="underline" href={GOOGLE_CLIENT_PAGE} target="_blank" rel="noreferrer">
                Open Google&apos;s page
              </a>
              , add this address under Authorized redirect URIs, and bring back the two values it
              shows.
            </p>
            <code className="break-all text-foreground">{callback}</code>
          </div>
          <Field name="id" label="Client ID" required />
          <Field name="secret" label="Client secret" type="password" required />
        </SendForm>
      )}
    </li>
  )
}
