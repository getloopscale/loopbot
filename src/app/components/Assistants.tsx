import { Button } from 'loopzero-ui'

import type { AssistantView } from '../../shared/bots'
import { useSend } from '../hooks/use-send'
import { AskSwitch } from './AskSwitch'
import { Problem } from './Problem'
import { Field, SendForm } from './SendForm'

/** Personal assistants the owner already runs, which work in the team through this bot. */
export function Assistants({
  name,
  assistants,
  onConnect,
  onAsks,
  onDisconnect,
}: {
  name: string
  assistants: AssistantView[]
  onConnect: (assistant: { address: string; token: string }) => Promise<void>
  onAsks: (id: string, asks: boolean) => Promise<void>
  onDisconnect: (id: string) => Promise<void>
}) {
  return (
    <section aria-label="Assistants" className="grid gap-4">
      <div>
        <h3 className="font-medium">Assistants</h3>
        <p className="text-muted-foreground text-sm">
          {name} can give work to an assistant you already run, such as OpenClaw, Hermes or
          LoopClaw, and bring back its answer. Any other that speaks A2A works too.
        </p>
      </div>
      {assistants.map((one) => (
        <Connected
          key={one.id}
          assistant={one}
          onAsks={(asks) => onAsks(one.id, asks)}
          onDisconnect={() => onDisconnect(one.id)}
        />
      ))}
      <SendForm
        action="Connect assistant"
        onSend={(field) => onConnect({ address: field('address'), token: field('token') })}
      >
        <Field
          name="address"
          label="Address"
          type="url"
          placeholder="http://localhost:18789"
          required
        />
        <Field
          name="token"
          label="Token"
          type="password"
          hint="The A2A token you set in the assistant. Leave it empty if it asks for none."
        />
      </SendForm>
    </section>
  )
}

function Connected({
  assistant: { name, url, asks },
  onAsks,
  onDisconnect,
}: {
  assistant: AssistantView
  onAsks: (asks: boolean) => Promise<void>
  onDisconnect: () => Promise<void>
}) {
  const { busy, error, run } = useSend()
  return (
    <div className="grid gap-2">
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0">
          <p className="text-sm">{name}</p>
          <p className="truncate text-muted-foreground text-sm">{url}</p>
        </div>
        <Button
          size="sm"
          variant="secondary"
          aria-label={`Disconnect ${name}`}
          disabled={busy}
          onClick={() => void run(onDisconnect)}
        >
          Disconnect
        </Button>
      </div>
      <Problem>{error}</Problem>
      <AskSwitch on={asks} label={`Ask me before every use of ${name}`} onChange={onAsks} />
    </div>
  )
}
