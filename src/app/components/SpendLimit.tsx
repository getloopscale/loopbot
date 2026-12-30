import { Button, FormField, Input } from 'loopzero-ui'
import { useState } from 'react'

import { useSend } from '../hooks/use-send'

const dollars = new Intl.NumberFormat('en', { style: 'currency', currency: 'USD' })

/** The most the team may cost. At the limit no bot starts a new turn. */
export function SpendLimit({
  limit,
  spent,
  onSave,
}: {
  limit: number
  spent: number
  onSave: (limit: number) => Promise<void>
}) {
  const [typed, setTyped] = useState(limit === 0 ? '' : String(limit))
  const { busy, error, run } = useSend()
  const next = Number(typed)
  const isValid = Number.isFinite(next) && next >= 0
  // Not a form of its own: the dialog around it is one.
  return (
    <FormField invalid={error !== undefined || !isValid}>
      <FormField.Label>Most to spend in 30 days, in US dollars</FormField.Label>
      <div className="flex gap-2">
        <FormField.Control>
          <Input
            inputMode="decimal"
            placeholder="No limit"
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
          />
        </FormField.Control>
        <Button
          type="button"
          variant="secondary"
          disabled={busy || !isValid || next === limit}
          onClick={() => void run(() => onSave(next))}
        >
          Set limit
        </Button>
      </div>
      <FormField.Hint>
        {dollars.format(spent)} so far. Turns on a plan have no price and do not count, nor does the
        work LoopCode does.
      </FormField.Hint>
      <FormField.Error>
        {error ?? (isValid ? undefined : 'Type an amount, such as 20.')}
      </FormField.Error>
    </FormField>
  )
}
