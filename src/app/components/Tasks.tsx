import {
  BotFace,
  Button,
  Dialog,
  FormField,
  Input,
  LaneBoard,
  type LaneCard,
  NativeSelect,
  Textarea,
} from 'loopzero-ui'
import { Plus } from 'lucide-react'
import { type FormEvent, useState } from 'react'

import type { BotRow, TaskView } from '../../shared/bots'
import { useSend } from '../hooks/use-send'
import { useServer } from '../hooks/use-server'
import { api } from '../lib/api'
import { plainText } from '../lib/plain-text'
import { shortTime } from '../lib/time'
import { FORMER } from './Room'
import { ScreenHeader } from './ScreenHeader'

const LANES = [
  { id: 'working', label: 'Working on it', tone: 'primary' },
  { id: 'waiting', label: 'Waiting for you', tone: 'warning' },
  { id: 'done', label: 'Done', tone: 'success' },
  { id: 'failed', label: 'Not finished', tone: 'destructive' },
] as const

const laneOf = ({ state }: TaskView) => (state === 'canceled' ? 'failed' : state)

/** Who does what: the work the owner and the bots gave to the team. */
export function Tasks({
  team,
  onBack,
  onOpen,
}: {
  team: readonly BotRow[]
  onBack: () => void
  /** Show the conversation of a bot, where its work and its requests are. */
  onOpen: (handle: string) => void
}) {
  const { data: tasks, error, refresh } = useServer<TaskView[]>('/tasks')
  const { busy, error: refused, run } = useSend()
  const [adding, setAdding] = useState(false)
  const nameOf = (handle: string) =>
    team.find((one) => one.handle === handle)?.profile.name ?? 'A former teammate'
  const problem = refused ?? error

  function move(id: string, to: 'doing' | 'canceled') {
    void run(async () => {
      await api(`/tasks/${id}`, 'PATCH', { to, requestId: crypto.randomUUID() })
      await refresh()
    })
  }

  function cardOf(task: TaskView): LaneCard {
    const bot = team.find((one) => one.handle === task.to)
    const open = task.state === 'working' || task.state === 'waiting'
    const onIt = team.find((one) => one.handle === task.on)
    return {
      id: task.id,
      title: task.title,
      description:
        task.outcome === undefined ? undefined : (
          <span className="line-clamp-4">{plainText(task.outcome)}</span>
        ),
      footer: (
        <div className="grid gap-2">
          <p className="flex items-center gap-2">
            <BotFace look={bot?.profile.face ?? FORMER.face} seed={task.to} size={20} still />
            <span className="min-w-0 flex-1 truncate">
              {nameOf(task.to)}, for {task.from === undefined ? 'you' : nameOf(task.from)}
            </span>
            <time dateTime={task.updatedAt}>{shortTime(task.updatedAt)}</time>
          </p>
          <div className="flex gap-2">
            {onIt === undefined ? null : (
              <Button size="sm" variant="secondary" onClick={() => onOpen(onIt.handle)}>
                {task.state === 'waiting' ? 'Answer' : 'Open'}
              </Button>
            )}
            <Button
              size="sm"
              variant="ghost"
              disabled={busy}
              onClick={() => move(task.id, open ? 'canceled' : 'doing')}
            >
              {open ? 'Stop' : 'Do it again'}
            </Button>
          </div>
        </div>
      ),
    }
  }

  return (
    <>
      <ScreenHeader onBack={onBack}>
        <h2 className="flex-1 font-medium">Tasks</h2>
        <Button size="sm" onClick={() => setAdding(true)}>
          <Plus /> New task
        </Button>
      </ScreenHeader>
      <div className="min-h-0 flex-1 overflow-auto p-4 md:p-6">
        {problem === undefined ? null : (
          <p role="alert" className="mb-4 text-destructive text-sm">
            {problem}
          </p>
        )}
        {tasks?.length === 0 ? (
          <p className="mx-auto max-w-md py-12 text-balance text-center text-muted-foreground">
            Give a bot a task and follow it here. When one bot hands work to another, it shows up
            here too.
          </p>
        ) : (
          <LaneBoard
            lanes={LANES.map((lane) => ({
              ...lane,
              cards: (tasks ?? []).filter((task) => laneOf(task) === lane.id).map(cardOf),
            }))}
          />
        )}
      </div>
      <NewTask
        open={adding}
        onOpenChange={setAdding}
        team={team.filter((one) => one.profile.enabled)}
        onAdded={refresh}
      />
    </>
  )
}

function NewTask({
  open,
  onOpenChange,
  team,
  onAdded,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  team: readonly BotRow[]
  onAdded: () => Promise<void>
}) {
  const { busy, error, run } = useSend()

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fields = Object.fromEntries(new FormData(event.currentTarget))
    void run(async () => {
      const answer = await api<{ added: boolean }>('/tasks', 'POST', fields)
      if (!answer.added) throw new Error('This bot already has a task with this title.')
      await onAdded()
      onOpenChange(false)
    })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <Dialog.Content>
        <form onSubmit={submit} className="contents">
          <Dialog.Header>
            <Dialog.Title>New task</Dialog.Title>
            <Dialog.Description>
              The bot works on it by itself and asks you before it publishes.
            </Dialog.Description>
          </Dialog.Header>
          <Dialog.Body className="grid gap-4">
            <FormField>
              <FormField.Label>Bot</FormField.Label>
              <FormField.Control>
                <NativeSelect name="to" required>
                  {team.map((one) => (
                    <option key={one.handle} value={one.handle}>
                      {one.profile.name}
                    </option>
                  ))}
                </NativeSelect>
              </FormField.Control>
            </FormField>
            <FormField>
              <FormField.Label>Task</FormField.Label>
              <FormField.Control>
                <Input name="title" required minLength={3} maxLength={120} autoComplete="off" />
              </FormField.Control>
            </FormField>
            <FormField>
              <FormField.Label>Details</FormField.Label>
              <FormField.Control>
                <Textarea name="details" rows={4} maxLength={10_000} />
              </FormField.Control>
            </FormField>
            {error === undefined ? null : (
              <p role="alert" className="text-destructive text-sm">
                {error}
              </p>
            )}
          </Dialog.Body>
          <Dialog.Footer>
            <Button type="submit" disabled={busy || team.length === 0}>
              Give the task
            </Button>
          </Dialog.Footer>
        </form>
      </Dialog.Content>
    </Dialog>
  )
}
