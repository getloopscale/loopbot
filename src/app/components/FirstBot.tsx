import { BotFace, Button, FormField, Textarea } from 'loopzero-ui'
import { useState } from 'react'

import { GALLERY, STARTERS } from '../../shared/ready-made'
import { useSend } from '../hooks/use-send'
import { Problem } from './Problem'

const JOBS = [...STARTERS, ...GALLERY]

/** The first bot of a new team: the owner picks a job and says what to do first. */
export function FirstBot({ onStart }: { onStart: (id: string, task: string) => Promise<void> }) {
  const [id, setId] = useState<string>()
  const [task, setTask] = useState('')
  const { busy, error, run } = useSend()
  const job = JOBS.find((one) => one.id === id)

  return (
    <section className="grid gap-6">
      <div role="radiogroup" aria-label="Job" className="grid gap-2 sm:grid-cols-2">
        {JOBS.map(({ id: one, profile, ideas }) => (
          <button
            key={one}
            type="button"
            role="radio"
            aria-checked={one === id}
            className="flex items-center gap-3 rounded-xl border border-border p-3 text-left hover:bg-muted/50 aria-checked:border-primary aria-checked:bg-muted"
            onClick={() => {
              setId(one)
              setTask(ideas[0] ?? '')
            }}
          >
            <BotFace look={profile.face} seed={one} size={40} still />
            <span className="min-w-0">
              <span className="block font-medium">{profile.name}</span>
              <span className="block text-muted-foreground text-sm">{profile.role}</span>
            </span>
          </button>
        ))}
      </div>
      {job === undefined ? null : (
        <form
          className="grid justify-items-start gap-3"
          onSubmit={(event) => {
            event.preventDefault()
            void run(() => onStart(job.id, task.trim()))
          }}
        >
          <FormField className="w-full">
            <FormField.Label>What should {job.profile.name} do first?</FormField.Label>
            <FormField.Control>
              <Textarea value={task} onChange={(event) => setTask(event.target.value)} rows={3} />
            </FormField.Control>
          </FormField>
          <Problem>{error}</Problem>
          <Button type="submit" disabled={busy || task.trim() === ''}>
            Start
          </Button>
        </form>
      )}
    </section>
  )
}
