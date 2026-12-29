import { Button, FormField, Input } from 'loopzero-ui'
import type { ReactNode } from 'react'

import { useSend } from '../hooks/use-send'
import { Problem } from './Problem'

/** A few fields and a button. What was typed goes away only when it was accepted. */
export function SendForm({
  action,
  onSend,
  children,
}: {
  action: string
  onSend: (field: (name: string) => string) => Promise<void>
  children: ReactNode
}) {
  const { busy, error, run } = useSend()
  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault()
        const form = event.currentTarget
        const values = new FormData(form)
        const field = (name: string) => String(values.get(name) ?? '')
        void run(() => onSend(field)).then((sent) => {
          if (sent) form.reset()
        })
      }}
    >
      {children}
      <Problem>{error}</Problem>
      <Button type="submit" size="sm" className="justify-self-start" disabled={busy}>
        {busy ? 'One moment…' : action}
      </Button>
    </form>
  )
}

export function Field({
  label,
  hint,
  required = false,
  ...input
}: {
  name: string
  label: string
  hint?: string
  type?: 'text' | 'url' | 'password'
  inputMode?: 'numeric'
  placeholder?: string
  required?: boolean
}) {
  return (
    <FormField>
      <FormField.Label required={required}>{label}</FormField.Label>
      <FormField.Control>
        <Input {...input} required={required} autoComplete="off" />
      </FormField.Control>
      {hint === undefined ? null : <FormField.Hint>{hint}</FormField.Hint>}
    </FormField>
  )
}
