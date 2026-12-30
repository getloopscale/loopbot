import type { ModelConnectionView } from 'loopzero-host/model-connection'
import { Button, CopyButton, FormField, Input, ModelSelector } from 'loopzero-ui'
import { type FormEvent, useState } from 'react'

import { useSend } from '../hooks/use-send'
import { useServer } from '../hooks/use-server'
import { api } from '../lib/api'
import { Problem } from './Problem'

const NONE = 'none'

/** Connects the model the bots think with: a ChatGPT plan, or a key from a provider. */
export function ModelSetup({
  backup,
  onBackup,
  onReady,
}: {
  /** The model used when the first one fails. */
  backup: string | undefined
  onBackup: (model: string) => Promise<void>
  /** Called when a model answers, and by the button that leaves this screen. */
  onReady: () => Promise<void>
}) {
  // Read again every few seconds, which is how the end of a sign-in on OpenAI's page shows up here.
  const { data: view, error, refresh } = useServer<ModelConnectionView>('/model')
  const [key, setKey] = useState('')
  const plan = useSend()
  const paste = useSend()
  const pick = useSend()
  const spare = useSend()

  async function saveKey(event: FormEvent) {
    event.preventDefault()
    const saved = await paste.run(async () => {
      await api('/model/key', 'POST', { key })
      await refresh()
    })
    if (saved) setKey('')
  }

  if (view === undefined) return <Problem>{error}</Problem>
  return (
    <section className="grid gap-8">
      {view.model === undefined ? null : (
        <div className="grid justify-items-start gap-3">
          <p>
            <span className="text-muted-foreground">Your bots think with </span>
            <ModelSelector
              aria-label="Model"
              disabled={pick.busy}
              value={view.model}
              options={view.models.map(({ id, label, from }) => ({ id, label, vendor: from }))}
              onChange={(model) =>
                void pick.run(async () => {
                  await api('/model', 'PUT', { model })
                  await refresh()
                })
              }
            />
          </p>
          <Problem>{pick.error}</Problem>
          <p>
            <span className="text-muted-foreground">When it fails, they use </span>
            <ModelSelector
              aria-label="Backup model"
              disabled={spare.busy}
              value={backup ?? NONE}
              options={[
                { id: NONE, label: 'No other model' },
                ...view.models
                  .filter(({ id }) => id !== view.model)
                  .map(({ id, label, from }) => ({ id, label, vendor: from })),
              ]}
              onChange={(model) => void spare.run(() => onBackup(model === NONE ? '' : model))}
            />
          </p>
          <p className="text-muted-foreground text-sm">
            Pick one from another account. A plan that reached its limit stops all of its models.
          </p>
          <Problem>{spare.error}</Problem>
          <Button onClick={() => void onReady()} disabled={pick.busy}>
            {pick.busy ? 'Trying the model…' : 'Continue'}
          </Button>
        </div>
      )}

      {view.chatgpt ? null : (
        <div className="grid justify-items-start gap-3">
          <h2 className="font-medium">Use your ChatGPT plan</h2>
          {view.signIn === undefined ? (
            <>
              <p className="text-muted-foreground text-sm">
                Nothing extra to pay. The bots use the same limits as Codex on your plan.
              </p>
              <Button
                disabled={plan.busy}
                onClick={() =>
                  void plan.run(async () => {
                    await api('/model/chatgpt', 'POST')
                    await refresh()
                  })
                }
              >
                Sign in with ChatGPT
              </Button>
            </>
          ) : (
            <>
              <p className="text-sm">
                Open{' '}
                <a
                  className="underline underline-offset-4"
                  href={view.signIn.url}
                  target="_blank"
                  rel="noreferrer"
                >
                  the OpenAI page
                </a>{' '}
                and enter this code:
              </p>
              <p className="flex items-center gap-2 font-mono text-2xl tracking-widest">
                {view.signIn.userCode}
                <CopyButton value={view.signIn.userCode} />
              </p>
              <p role="status" className="text-muted-foreground text-sm">
                Waiting for you to approve it there. This page goes on by itself.
              </p>
              <Button
                variant="ghost"
                size="sm"
                onClick={() =>
                  void plan.run(async () => {
                    await api('/model/chatgpt', 'DELETE')
                    await refresh()
                  })
                }
              >
                Cancel
              </Button>
            </>
          )}
          <Problem>{plan.error ?? view.problem}</Problem>
        </div>
      )}

      <form className="grid justify-items-start gap-3" onSubmit={(event) => void saveKey(event)}>
        <h2 className="font-medium">{view.chatgpt ? 'Use a key' : 'Or use a key'}</h2>
        <FormField className="w-full" invalid={paste.error !== undefined}>
          <FormField.Label>Key from OpenRouter, OpenAI or Anthropic</FormField.Label>
          <FormField.Control>
            <Input
              type="password"
              value={key}
              onChange={(event) => setKey(event.target.value)}
              autoComplete="off"
              spellCheck={false}
            />
          </FormField.Control>
          <FormField.Hint>It stays on this server.</FormField.Hint>
          <FormField.Error>{paste.error}</FormField.Error>
        </FormField>
        <Button type="submit" variant="secondary" disabled={paste.busy || key.trim() === ''}>
          {paste.busy ? 'Trying the key…' : 'Save key'}
        </Button>
      </form>
    </section>
  )
}
