import { Button } from 'loopzero-ui'
import type { ReactNode } from 'react'

import type { BotRow, BotView, FileView, TaskView } from '../../shared/bots'
import { useServer } from '../hooks/use-server'
import type { Place } from '../lib/address'
import { FileList } from './FileList'
import { LiveBrowser } from './LiveBrowser'
import { Problem } from './Problem'

/** How many of each thing fit beside a conversation. */
const MOST = 4

/** The way to the whole list, when the panel does not show all of it. */
const rest = (count: number, go: () => void) =>
  count > MOST ? { label: `See all ${count}`, go } : undefined

/** What the bot has at hand, beside its conversation: its browser, its work and its files. */
export function SidePanel({
  row,
  bot,
  onView,
  onGo,
}: {
  row: BotRow
  bot: BotView
  /** Open another tab of the bot. */
  onView: (view: string) => void
  /** Leave for another place of the app. */
  onGo: (place: Place) => void
}) {
  const { handle, profile } = row
  const { data: tasks, error: noTasks } = useServer<TaskView[]>('/tasks')
  const { data: files, error: noFiles } = useServer<FileView[]>('/files')
  const open = (tasks ?? []).filter(
    (one) => one.to === handle && (one.state === 'working' || one.state === 'waiting'),
  )
  const own = (files ?? []).filter((one) => one.handle === handle)
  const routines = bot.routines.filter((one) => one.enabled)
  return (
    <aside
      aria-label={`What ${profile.name} has at hand`}
      className="hidden w-80 shrink-0 content-start gap-6 overflow-y-auto border-border/40 border-l p-4 lg:grid"
    >
      <Part
        title="Browser"
        action={bot.browser ? undefined : { label: 'Turn on', go: () => onView('connections') }}
      >
        {bot.browser ? (
          <LiveBrowser name={profile.name} path={`/bots/${handle}/browser`} />
        ) : (
          <Nothing>{profile.name} has no browser yet.</Nothing>
        )}
      </Part>
      <Part title="Tasks" action={rest(open.length, () => onGo('tasks'))}>
        <Problem>{noTasks}</Problem>
        {tasks === undefined ? null : open.length === 0 ? (
          <Nothing>No open task.</Nothing>
        ) : (
          <ul className="grid gap-2 text-sm">
            {open.slice(0, MOST).map((one) => (
              <li key={one.id} className="break-words">
                {one.title}
                <span className="block text-muted-foreground">
                  {one.state === 'waiting' ? 'Waiting for you' : 'Working on it'}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Part>
      <Part
        title="Routines"
        action={
          routines.length === 0
            ? { label: 'Add one', go: () => onView('routines') }
            : rest(routines.length, () => onView('routines'))
        }
      >
        {routines.length === 0 ? (
          <Nothing>It does nothing on its own.</Nothing>
        ) : (
          <ul className="grid gap-2 text-sm">
            {routines.slice(0, MOST).map((one) => (
              <li key={one.id}>
                <span className="line-clamp-2 break-words">{one.instruction}</span>
                <span className="block text-muted-foreground">{one.schedule}</span>
              </li>
            ))}
          </ul>
        )}
      </Part>
      <Part title="Files" action={rest(own.length, () => onGo('files'))}>
        <Problem>{noFiles}</Problem>
        {files === undefined ? null : own.length === 0 ? (
          <Nothing>No file yet.</Nothing>
        ) : (
          <FileList files={own.slice(0, MOST)} />
        )}
      </Part>
    </aside>
  )
}

function Part({
  title,
  action,
  children,
}: {
  title: string
  action?: { label: string; go: () => void } | undefined
  children: ReactNode
}) {
  return (
    <section aria-label={title} className="grid grid-cols-1 gap-2">
      <div className="flex min-h-8 items-center justify-between">
        <h3 className="font-medium text-sm">{title}</h3>
        {action === undefined ? null : (
          <Button size="sm" variant="ghost" onClick={action.go}>
            {action.label}
          </Button>
        )}
      </div>
      {children}
    </section>
  )
}

const Nothing = ({ children }: { children: ReactNode }) => (
  <p className="text-muted-foreground text-sm">{children}</p>
)
