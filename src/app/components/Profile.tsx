import { BotMemoryList, BotProfileForm, DeleteBotButton, FormField, Input } from 'loopzero-ui'
import { useEffect, useState } from 'react'

import type { BotRow, BotView } from '../../shared/bots'
import { api } from '../lib/api'
import { shortTime } from '../lib/time'
import { ScrollRegion } from './ScrollRegion'
import { Skills } from './Skills'
import { jobOf } from './TeamList'
import { Usage } from './Usage'
import { Versions } from './Versions'

/** Who the bot is, what it remembers, and the way out. */
export function Profile({
  row,
  bot,
  model,
  onChange,
  onDeleted,
}: {
  row: BotRow
  bot: BotView
  /** The model of a bot that names none. */
  model: string
  onChange: () => Promise<void>
  onDeleted: () => Promise<void>
}) {
  const [ownModel, setOwnModel] = useState(row.profile.model ?? '')
  useEffect(() => setOwnModel(row.profile.model ?? ''), [row.version, row.profile.model])
  const [title, setTitle] = useState(jobOf(row))
  // Another version may have another job.
  useEffect(() => setTitle(jobOf(row)), [row.version])
  const path = `/bots/${bot.handle}`
  const call = async (target: string, method: string, body?: unknown) => {
    await api(target, method, body)
    await onChange()
  }
  return (
    <ScrollRegion label="Profile">
      <BotProfileForm
        // The fields start over when another version takes its place.
        key={row.version}
        defaultValue={row.profile}
        onSave={(profile) =>
          call(path, 'PUT', {
            ...profile,
            model: ownModel,
            jobTitle: title.trim(),
            basedOn: row.version,
          })
        }
      >
        <FormField>
          <FormField.Label>Job title</FormField.Label>
          <FormField.Control>
            <Input
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="Research"
              maxLength={30}
            />
          </FormField.Control>
          <FormField.Hint>A word or two beside its name in the list.</FormField.Hint>
        </FormField>
        <FormField>
          <FormField.Label>Model</FormField.Label>
          <FormField.Control>
            <Input
              value={ownModel}
              onChange={(event) => setOwnModel(event.target.value)}
              placeholder={model}
              maxLength={200}
              spellCheck={false}
              autoCapitalize="none"
            />
          </FormField.Control>
          <FormField.Hint>Leave it empty to use the model of the app.</FormField.Hint>
        </FormField>
      </BotProfileForm>
      <Skills skills={bot.skills} path={`${path}/skills`} call={call} />
      <Usage usage={bot.usage} />
      <Versions row={row} onChange={onChange} />
      <section aria-label="Memory" className="border-border border-t pt-6">
        <h3 className="font-medium">Memory</h3>
        <BotMemoryList
          memories={bot.memories.map((one) => ({ ...one, learnedAt: shortTime(one.learnedAt) }))}
          onEdit={(id, text) => call(`${path}/memories/${id}`, 'PATCH', { text })}
          onForget={(id) => call(`${path}/memories/${id}`, 'DELETE')}
        />
      </section>
      <div className="border-border border-t pt-6">
        <DeleteBotButton
          botName={row.profile.name}
          onDelete={async () => {
            await api(path, 'DELETE')
            await onDeleted()
          }}
        />
      </div>
    </ScrollRegion>
  )
}
