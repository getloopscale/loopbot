import { Button } from 'loopzero-ui'

import { useSend } from '../hooks/use-send'
import { Problem } from './Problem'
import { Field, SendForm } from './SendForm'

/** A LoopClaw on this machine or another one, which works in the team through this bot. */
export function LoopClaw({
  name,
  address,
  onConnect,
  onDisconnect,
}: {
  name: string
  /** Absent while none is connected. */
  address: string | undefined
  onConnect: (loopclaw: { address: string; token: string }) => Promise<void>
  onDisconnect: () => Promise<void>
}) {
  const { busy, error, run } = useSend()
  return (
    <section aria-label="LoopClaw" className="grid gap-4">
      <div>
        <h3 className="font-medium">LoopClaw</h3>
        <p className="text-muted-foreground text-sm">
          {address === undefined
            ? `If you run a LoopClaw, ${name} can give it work and bring back what it answers.`
            : `${name} gives work to the LoopClaw at ${address}.`}
        </p>
      </div>
      <Problem>{error}</Problem>
      {address === undefined ? (
        <SendForm
          action="Connect LoopClaw"
          onSend={(field) => onConnect({ address: field('address'), token: field('token') })}
        >
          <Field name="address" label="Address" type="url" placeholder="http://" required />
          <Field
            name="token"
            label="Token"
            type="password"
            hint="The LOOPCLAW_A2A_TOKEN it was started with."
            required
          />
        </SendForm>
      ) : (
        <Button
          size="sm"
          variant="secondary"
          className="justify-self-start"
          disabled={busy}
          onClick={() => void run(onDisconnect)}
        >
          Disconnect LoopClaw
        </Button>
      )}
    </section>
  )
}
