import { AppFrame } from 'loopzero-plugin-canvas/ui'
import { Alert, Button, Dialog, DropdownMenu } from 'loopzero-ui'
import { ChevronDown } from 'lucide-react'
import { useState } from 'react'

import type { BotRow, MadeAppDetails } from '../../shared/bots'
import { useSend } from '../hooks/use-send'
import { useServer } from '../hooks/use-server'
import { api } from '../lib/api'
import { shortTime } from '../lib/time'
import { AskBot, type Ask } from './AskBot'
import { Problem } from './Problem'
import { ScreenHeader } from './ScreenHeader'

/** One app, running, with its versions and the way to have it changed. */
export function MadeAppScreen({
  id,
  team,
  onClose,
  onAsk,
}: {
  id: string
  team: readonly BotRow[]
  onClose: () => void
  onAsk: Ask
}) {
  const path = `/apps/${encodeURIComponent(id)}`
  const { data: app, error, refresh } = useServer<MadeAppDetails>(path)
  const { busy, error: refused, run } = useSend()
  const [asking, setAsking] = useState<'change' | 'delete'>()
  /** What a script of the app stopped with, and in which version. */
  const [failed, setFailed] = useState<{ version: number; message: string }>()

  if (app === undefined) {
    return (
      <>
        <ScreenHeader onBack={onClose}>
          <Button variant="ghost" size="sm" onClick={onClose}>
            All apps
          </Button>
        </ScreenHeader>
        <div className="p-6">
          <Problem>{error}</Problem>
        </div>
      </>
    )
  }
  const { title, version, versions } = app
  // The one that made it, unless it left or is off.
  const maker = team.find((one) => one.handle === app.handle && one.profile.enabled)
  const able = maker === undefined ? team : [maker, ...team.filter((one) => one !== maker)]
  const about = `the app "${title}" (id ${id})`
  const broken = failed?.version === version ? failed.message : undefined
  const fixer = able.find((one) => one.profile.enabled)

  return (
    <>
      <ScreenHeader onBack={onClose}>
        <Button variant="ghost" size="sm" className="max-md:hidden" onClick={onClose}>
          All apps
        </Button>
        <h2 title={title} className="min-w-0 flex-1 truncate font-medium">
          {title}
        </h2>
        <DropdownMenu>
          <DropdownMenu.Trigger asChild>
            <Button variant="ghost" size="sm" disabled={busy}>
              Version {version} <ChevronDown />
            </Button>
          </DropdownMenu.Trigger>
          <DropdownMenu.Content align="end">
            <DropdownMenu.Label>
              {versions.length === 1 ? 'The only version' : 'Go back to'}
            </DropdownMenu.Label>
            {versions.slice(1).map((one) => (
              <DropdownMenu.Item
                key={one.version}
                onSelect={() =>
                  void run(async () => {
                    await api(path, 'PUT', { version: one.version })
                    await refresh()
                  })
                }
              >
                <span className="flex-1">Version {one.version}</span>
                <span className="text-muted-foreground">{shortTime(one.at)}</span>
              </DropdownMenu.Item>
            ))}
            <DropdownMenu.Separator />
            <DropdownMenu.Item onSelect={() => setAsking('delete')}>Delete app</DropdownMenu.Item>
          </DropdownMenu.Content>
        </DropdownMenu>
        <Button variant="secondary" size="sm" onClick={() => setAsking('change')}>
          Change it
        </Button>
      </ScreenHeader>
      <Problem>{refused}</Problem>
      {broken === undefined ? null : (
        <div className="p-3">
          <Alert
            intent="destructive"
            title="Something in this app stopped working"
            description={broken}
            action={
              fixer === undefined ? undefined : (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() =>
                    void run(() =>
                      onAsk(
                        fixer.handle,
                        `In ${about}, version ${version}, a script stopped with this error. Find the cause and fix it.\n\n${broken}`,
                      ),
                    )
                  }
                >
                  Have {fixer.profile.name} fix it
                </Button>
              )
            }
          />
        </div>
      )}
      <div className="min-h-0 flex-1">
        <AppFrame
          src={`/api${path}/page?version=${version}`}
          title={title}
          load={async () => (await api<{ value: unknown }>(`${path}/data`)).value}
          save={async (value) => void (await api(`${path}/data`, 'PUT', { value }))}
          onError={(message) => setFailed({ version, message })}
        />
      </div>
      <Dialog open={asking !== undefined} onOpenChange={() => setAsking(undefined)}>
        <Dialog.Content>
          <Dialog.Header>
            <Dialog.Title>
              {asking === 'delete' ? 'Delete this app?' : 'Change this app'}
            </Dialog.Title>
            {asking === 'delete' ? (
              <Dialog.Description>
                Its versions and everything you saved in it are gone for good.
              </Dialog.Description>
            ) : null}
          </Dialog.Header>
          {asking === 'delete' ? (
            <Dialog.Footer>
              <Button
                variant="destructive"
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    await api(path, 'DELETE')
                    onClose()
                  })
                }
              >
                Delete app
              </Button>
            </Dialog.Footer>
          ) : (
            <Dialog.Body>
              <AskBot
                team={able}
                label="What should be different?"
                example="Add a due date to each item, and show what is late first"
                action="Change it"
                textOf={(words) => `Change ${about}: ${words}`}
                onAsk={onAsk}
              />
            </Dialog.Body>
          )}
        </Dialog.Content>
      </Dialog>
    </>
  )
}
