import { BotFace, Button } from 'loopzero-ui'

import type { BotProfile, BotRow } from '../../shared/bots'
import { useSend } from '../hooks/use-send'
import { useServer } from '../hooks/use-server'
import { api } from '../lib/api'
import { shortTime } from '../lib/time'

type Versioned = Omit<BotProfile, 'enabled'>
interface Version {
  version: number
  createdAt: number
  config: { details: Versioned }
}

const FIELDS: Record<keyof Versioned, string> = {
  name: 'name',
  role: 'job',
  jobTitle: 'job title',
  voice: 'voice',
  instructions: 'instructions',
  face: 'face',
  model: 'model',
}

/** `Changed the voice and the face`. */
function changeIn(profile: Versioned, before: Versioned | undefined): string {
  if (before === undefined) return 'How it started'
  const changed = (Object.keys(FIELDS) as (keyof Versioned)[])
    .filter((key) => JSON.stringify(profile[key] ?? '') !== JSON.stringify(before[key] ?? ''))
    .map((key) => `the ${FIELDS[key]}`)
  return `Changed ${new Intl.ListFormat('en').format(changed)}`
}

/** Every version of the bot, and the way back to an earlier one. */
export function Versions({ row, onChange }: { row: BotRow; onChange: () => Promise<void> }) {
  const path = `/agent-store/${row.handle}`
  const { data, error, refresh } = useServer<{ versions: Version[] }>(path)
  const { busy, error: refused, run } = useSend()
  const versions = data?.versions ?? []
  const problem = refused ?? error

  function use(version: number) {
    void run(async () => {
      await api(`${path}/activate`, 'POST', { version })
      await Promise.all([refresh(), onChange()])
    })
  }

  return (
    <section aria-label="Versions" className="border-border border-t pt-6">
      <h3 className="font-medium">Versions</h3>
      <p className="mt-1 text-muted-foreground text-sm">
        Every change you save is kept. What the bot remembers is not part of a version.
      </p>
      <ol className="mt-3 divide-y divide-border">
        {versions.map(({ version, createdAt, config }, index) => (
          <li key={version} className="flex min-h-14 items-center gap-3 py-2">
            <BotFace look={config.details.face} seed={row.handle} size={32} still />
            <div className="min-w-0 flex-1">
              <p className="text-sm">
                Version {version}
                <span className="text-muted-foreground">
                  {' '}
                  {shortTime(new Date(createdAt).toISOString())}
                </span>
              </p>
              <p className="truncate text-muted-foreground text-sm">
                {changeIn(config.details, versions[index + 1]?.config.details)}
              </p>
            </div>
            {version === row.version ? (
              <span className="text-muted-foreground text-sm">In use</span>
            ) : (
              <Button
                size="sm"
                variant="secondary"
                disabled={busy}
                aria-label={`Use version ${version}`}
                onClick={() => use(version)}
              >
                Use this
              </Button>
            )}
          </li>
        ))}
      </ol>
      {problem === undefined ? null : (
        <p role="alert" className="mt-2 text-destructive text-sm">
          {problem}
        </p>
      )}
    </section>
  )
}
