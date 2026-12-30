import { Switch } from 'loopzero-ui'
import { useId } from 'react'

import { useSend } from '../hooks/use-send'
import { Problem } from './Problem'

/** Whether a bot waits for the owner before it uses something. */
export function AskSwitch({
  app,
  asks,
  onChange,
}: {
  app: string
  asks: boolean
  onChange: (asks: boolean) => Promise<void>
}) {
  const id = useId()
  const { busy, error, run } = useSend()
  return (
    <div className="relative grid gap-1 px-1 text-sm">
      <div className="flex items-center justify-between gap-4">
        <label htmlFor={id}>Ask me before every use of {app}</label>
        <Switch
          id={id}
          checked={asks}
          disabled={busy}
          onCheckedChange={(next) => void run(() => onChange(next))}
        />
      </div>
      <Problem>{error}</Problem>
    </div>
  )
}
