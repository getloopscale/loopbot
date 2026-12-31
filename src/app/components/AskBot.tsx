import { Button, FormField, NativeSelect, Textarea } from 'loopzero-ui'
import { type FormEvent, useState } from 'react'

import type { BotRow } from '../../shared/bots'
import { useSend } from '../hooks/use-send'

export type Ask = (handle: string, text: string) => Promise<void>

/** Says what to make and which bot makes it. The work goes on in a new chat with that bot. */
export function AskBot({
  team,
  label,
  example,
  action,
  textOf,
  onAsk,
}: {
  team: readonly BotRow[]
  label: string
  example: string
  action: string
  /** What the bot is asked, from what the owner wrote. */
  textOf: (words: string) => string
  onAsk: Ask
}) {
  const able = team.filter((one) => one.profile.enabled)
  const [words, setWords] = useState('')
  const [chosen, setChosen] = useState<string>()
  const { busy, error, run } = useSend()
  const handle = chosen ?? able[0]?.handle
  if (handle === undefined) {
    return <p className="text-muted-foreground">Create a bot, or turn one on, to ask for this.</p>
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    void run(() => onAsk(handle ?? '', textOf(words.trim())))
  }
  return (
    <form className="grid gap-3" onSubmit={submit}>
      <FormField invalid={error !== undefined}>
        <FormField.Label>{label}</FormField.Label>
        <FormField.Control>
          <Textarea
            value={words}
            onChange={(event) => setWords(event.target.value)}
            placeholder={example}
            maxLength={2000}
            rows={3}
          />
        </FormField.Control>
        <FormField.Error>{error}</FormField.Error>
      </FormField>
      <div className="flex flex-wrap justify-end gap-2">
        <NativeSelect
          aria-label="Bot"
          className="w-40"
          value={handle}
          onChange={(event) => setChosen(event.target.value)}
        >
          {able.map((one) => (
            <option key={one.handle} value={one.handle}>
              {one.profile.name}
            </option>
          ))}
        </NativeSelect>
        <Button type="submit" disabled={busy || words.trim() === ''}>
          {action}
        </Button>
      </div>
    </form>
  )
}
