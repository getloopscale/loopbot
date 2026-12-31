import type { ModelConnectionView } from 'loopzero-host/model-connection'
import { ModelSelector } from 'loopzero-ui'

import type { BotRow } from '../../shared/bots'
import { useSend } from '../hooks/use-send'
import { useServer } from '../hooks/use-server'
import { api } from '../lib/api'
import { Problem } from './Problem'

/** The model this bot thinks with, changed without leaving the conversation. */
export function BotModel({ row, onChange }: { row: BotRow; onChange: () => Promise<void> }) {
  const { data: view } = useServer<ModelConnectionView>('/model')
  const { busy, error, run } = useSend()
  const own = row.profile.model ?? ''
  if (view === undefined) return null
  const known = view.models.map(({ id, label, from }) => ({ id, label, vendor: from }))
  const shared = known.find(({ id }) => id === view.model)?.label ?? view.model ?? ''
  return (
    <>
      <Problem>{error}</Problem>
      <ModelSelector
        variant="quiet"
        aria-label={`Model of ${row.profile.name}`}
        disabled={busy}
        value={own}
        options={[
          { id: '', label: shared, vendor: 'The model of the team' },
          ...known,
          // One the owner wrote by hand in Profile.
          ...(own === '' || known.some(({ id }) => id === own) ? [] : [{ id: own, label: own }]),
        ]}
        onChange={(model) =>
          void run(async () => {
            await api(`/bots/${row.handle}`, 'PATCH', { model })
            await onChange()
          })
        }
      />
    </>
  )
}
