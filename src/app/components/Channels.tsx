import { Button } from 'loopzero-ui'
import { useEffect } from 'react'

import type { BotView } from '../../shared/bots'
import { CHANNELS, type ChannelView, slackAppPage } from '../../shared/channels'
import { useSend } from '../hooks/use-send'
import { Problem } from './Problem'
import { Field, SendForm } from './SendForm'

type Call = (target: string, method: string, body?: unknown) => Promise<void>
type Kind = (typeof CHANNELS)[number]

/** How often a line that is opening is looked at. WhatsApp changes its code every 20 seconds. */
const LOOK_MS = 2000

/** The chat apps the owner talks to the bot in. */
export function Channels({
  bot,
  name,
  call,
  onChange,
}: {
  bot: BotView
  name: string
  call: Call
  onChange: () => Promise<void>
}) {
  const moving = bot.channels.some((one) => one.state === 'opening' || one.state === 'scan')
  useEffect(() => {
    if (!moving) return
    const timer = setInterval(() => void onChange(), LOOK_MS)
    return () => clearInterval(timer)
  }, [moving, onChange])

  return (
    <section aria-label="Chat apps" className="grid gap-4 border-border border-t pt-6">
      <div>
        <h3 className="font-medium">Chat apps</h3>
        <p className="text-muted-foreground text-sm">
          Talk to this bot from your phone. It answers only you, and sends you what its routines
          find.
        </p>
      </div>
      <ul className="divide-y divide-border/40">
        {CHANNELS.map((kind) => (
          <Channel
            key={kind.id}
            kind={kind}
            name={name}
            view={bot.channels.find((one) => one.id === kind.id)}
            path={`/bots/${bot.handle}/channels/${kind.id}`}
            call={call}
          />
        ))}
      </ul>
    </section>
  )
}

function Channel({
  kind,
  name,
  view,
  path,
  call,
}: {
  kind: Kind
  name: string
  view: ChannelView | undefined
  path: string
  call: Call
}) {
  const { busy, error, run } = useSend()
  if (view === undefined) return <Offer kind={kind} name={name} path={path} call={call} />
  return (
    <li className="grid gap-3 py-3">
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0">
          <p className="text-sm">{kind.name}</p>
          <p className="text-muted-foreground text-sm">{STATE[view.state](kind.name)}</p>
        </div>
        <Button
          size="sm"
          variant="secondary"
          aria-label={`Disconnect ${kind.name}`}
          disabled={busy}
          onClick={() => void run(() => call(path, 'DELETE'))}
        >
          Disconnect
        </Button>
      </div>
      <Problem>{error}</Problem>
      {view.qr === undefined ? null : (
        <img src={view.qr} alt="Code to scan with WhatsApp" className="size-56 rounded-md" />
      )}
      {view.invite === undefined ? null : (
        <a className="text-sm underline" href={view.invite} target="_blank" rel="noreferrer">
          Add the bot to a server of yours first, so Discord lets you write to it
        </a>
      )}
      {view.state === 'code' ? (
        <SendForm action="Save" onSend={(field) => call(path, 'PATCH', { code: field('code') })}>
          <Field name="code" label="Code" inputMode="numeric" required />
        </SendForm>
      ) : null}
    </li>
  )
}

const STATE: Record<ChannelView['state'], (service: string) => string> = {
  opening: (service) => `Opening ${service}…`,
  scan: () =>
    "On the bot's phone, open WhatsApp, then Linked devices, then Link a device, and scan this.",
  code: (service) => `Write anything to your bot in ${service}. It answers with a code.`,
  connected: () => 'Connected.',
  closed: (service) => `${service} closed the connection. Disconnect and connect again.`,
}

function Offer({ kind, name, path, call }: { kind: Kind; name: string; path: string; call: Call }) {
  const page = kind.id === 'slack' ? slackAppPage(name) : 'page' in kind ? kind.page : undefined
  return (
    <li className="py-3">
      <details>
        <summary className="cursor-pointer text-sm">Connect {kind.name}</summary>
        <div className="grid gap-4 pt-3">
          <p className="text-muted-foreground text-sm">
            {kind.guide}{' '}
            {page === undefined ? null : (
              <a className="underline" href={page} target="_blank" rel="noreferrer">
                Open the page
              </a>
            )}
          </p>
          <SendForm
            action={kind.fields.length === 0 ? 'Show the code to scan' : 'Connect'}
            onSend={(field) =>
              call(path, 'PUT', {
                keys: Object.fromEntries(kind.fields.map(({ key }) => [key, field(key)])),
              })
            }
          >
            {kind.fields.map(({ key, label }) => (
              <Field key={key} name={key} label={label} type="password" required />
            ))}
          </SendForm>
        </div>
      </details>
    </li>
  )
}
