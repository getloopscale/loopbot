import { Button, Dialog, DropdownMenu, FormField, Input } from 'loopzero-ui'
import { Folder } from 'lucide-react'
import { type FormEvent, useState } from 'react'

import type { BotRow } from '../../shared/bots'
import { useSend } from '../hooks/use-send'
import { api } from '../lib/api'

/** The folders of the list, by name. A folder exists while a bot is in it. */
export const foldersOf = (team: readonly BotRow[]): string[] =>
  [...new Set(team.flatMap(({ folder }) => (folder === undefined ? [] : [folder])))].sort((a, b) =>
    a.localeCompare(b),
  )

/** Puts a bot in a folder of the list, in a new one or in none. */
export function MoveToFolder({
  row,
  team,
  onChange,
}: {
  row: BotRow
  team: readonly BotRow[]
  onChange: () => Promise<void>
}) {
  const [naming, setNaming] = useState(false)
  const [name, setName] = useState('')
  const { busy, error, run } = useSend()
  const move = (folder: string) =>
    run(async () => {
      await api(`/bots/${row.handle}`, 'PATCH', { folder })
      await onChange()
    })

  async function create(event: FormEvent) {
    event.preventDefault()
    if (!(await move(name))) return
    setNaming(false)
    setName('')
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenu.Trigger asChild>
          <Button
            variant="ghost"
            size="icon"
            aria-label={`Folder of ${row.profile.name}`}
            title="Folder"
          >
            <Folder />
          </Button>
        </DropdownMenu.Trigger>
        <DropdownMenu.Content align="end">
          <DropdownMenu.RadioGroup
            value={row.folder ?? ''}
            onValueChange={(folder) => void move(folder)}
          >
            <DropdownMenu.RadioItem value="">No folder</DropdownMenu.RadioItem>
            {foldersOf(team).map((one) => (
              <DropdownMenu.RadioItem key={one} value={one}>
                {one}
              </DropdownMenu.RadioItem>
            ))}
          </DropdownMenu.RadioGroup>
          <DropdownMenu.Separator />
          <DropdownMenu.Item onSelect={() => setNaming(true)}>New folder</DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu>
      <Dialog open={naming} onOpenChange={setNaming}>
        <Dialog.Content>
          <Dialog.Header>
            <Dialog.Title>New folder</Dialog.Title>
          </Dialog.Header>
          <form onSubmit={(event) => void create(event)}>
            <Dialog.Body>
              <FormField invalid={error !== undefined}>
                <FormField.Label>Name</FormField.Label>
                <FormField.Control>
                  <Input
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    maxLength={40}
                    autoFocus
                  />
                </FormField.Control>
                <FormField.Error>{error}</FormField.Error>
              </FormField>
            </Dialog.Body>
            <Dialog.Footer>
              <Button type="submit" disabled={busy || name.trim() === ''}>
                Move {row.profile.name} there
              </Button>
            </Dialog.Footer>
          </form>
        </Dialog.Content>
      </Dialog>
    </>
  )
}
