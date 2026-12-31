import { Input } from 'loopzero-ui'
import { useState } from 'react'

import type { BotRow, FileView } from '../../shared/bots'
import { useServer } from '../hooks/use-server'
import { FileList } from './FileList'
import { Problem } from './Problem'
import { ScreenHeader } from './ScreenHeader'
import { ScrollRegion } from './ScrollRegion'

/** Every file the owner gave a bot and every one a bot made. */
export function TeamFiles({ team, onBack }: { team: readonly BotRow[]; onBack: () => void }) {
  const { data: files, error } = useServer<FileView[]>('/files')
  const [words, setWords] = useState('')
  const whoOf = (handle: string) =>
    team.find((one) => one.handle === handle)?.profile.name ?? 'A former teammate'
  const wanted = words.trim().toLowerCase()
  const shown = (files ?? []).filter(({ handle, name }) =>
    `${name}\n${whoOf(handle)}`.toLowerCase().includes(wanted),
  )
  return (
    <>
      <ScreenHeader onBack={onBack}>
        <h2 className="flex-1 font-medium">Files</h2>
        <Input
          type="search"
          aria-label="Search the files"
          placeholder="Search"
          className="w-48"
          value={words}
          onChange={(event) => setWords(event.target.value)}
        />
      </ScreenHeader>
      <ScrollRegion label="Files">
        <Problem>{error}</Problem>
        {files !== undefined && shown.length === 0 ? (
          <p className="py-12 text-balance text-center text-muted-foreground">
            {files.length === 0
              ? 'Files you send to a bot and files the bots make show up here.'
              : `No file matches "${words.trim()}".`}
          </p>
        ) : (
          <FileList files={shown} whoOf={whoOf} />
        )}
      </ScrollRegion>
    </>
  )
}
