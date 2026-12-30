import { Switch } from 'loopzero-ui'
import { useId } from 'react'

import { useSend } from '../hooks/use-send'
import { Problem } from './Problem'

/** A choice about when a bot waits for the owner. */
export function AskSwitch({
  label,
  on,
  onChange,
}: {
  label: string
  on: boolean
  onChange: (on: boolean) => Promise<void>
}) {
  const id = useId()
  const { busy, error, run } = useSend()
  return (
    <div className="relative grid gap-1 px-1 text-sm">
      <div className="flex items-center justify-between gap-4">
        <label htmlFor={id}>{label}</label>
        <Switch
          id={id}
          checked={on}
          disabled={busy}
          onCheckedChange={(next) => void run(() => onChange(next))}
        />
      </div>
      <Problem>{error}</Problem>
    </div>
  )
}
