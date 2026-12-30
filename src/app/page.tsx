'use client'

import {
  AutopilotSwitch,
  Button,
  NewBotDialog,
  type NewBotRequest,
  TeamRulesDialog,
} from 'loopzero-ui'
import { Metadata } from 'loopzero/client'
import { useEffect, useState } from 'react'

import type { BotProfile, TeamView } from '../shared/bots'
import { BotScreen } from './components/BotScreen'
import { FirstBot } from './components/FirstBot'
import { Gallery } from './components/Gallery'
import { ModelSetup } from './components/ModelSetup'
import { Room } from './components/Room'
import { LastBackup } from './components/LastBackup'
import { SpendLimit } from './components/SpendLimit'
import { Tasks } from './components/Tasks'
import { TeamList } from './components/TeamList'
import { Welcome } from './components/Welcome'
import { useServer } from './hooks/use-server'
import { api } from './lib/api'
import { type Arrival, continueGitHub, readArrival } from './lib/sign-in'

type Added = { handle: string }

/** The description is all a new bot starts with. Its voice and instructions come later, in Profile. */
function profileOf(request: NewBotRequest): BotProfile {
  const role = request.kind === 'description' ? request.description : ''
  return {
    name: request.name,
    face: request.face,
    role,
    voice: '',
    instructions: '',
    enabled: true,
  }
}

/**
 * The team. The list says who needs you and the open bot takes the rest of the window; on a phone
 * the two take turns.
 */
export default function Page() {
  const { data: team, error, refresh } = useServer<TeamView>('/bots')
  const [handle, setHandle] = useState<string>()
  /** What fills the window when it is not a bot. */
  const [place, setPlace] = useState<'gallery' | 'room' | 'tasks'>()
  // Only matters on a phone, where the list and the open bot share the screen.
  const [inside, setInside] = useState(false)
  const [creating, setCreating] = useState(false)
  const [settings, setSettings] = useState(false)
  /** The owner is on the page that connects a model, which comes first on a new server. */
  const [modelOpen, setModelOpen] = useState(false)
  /** What to ask the bot that was just made, once its conversation is on screen. */
  const [opening, setOpening] = useState<{ handle: string; text: string }>()

  /** Set when the browser comes back from the page where an app has the owner sign in. */
  const [arrival, setArrival] = useState<Arrival>()
  useEffect(() => {
    void (async () => {
      try {
        if (await continueGitHub(window.location)) return
        const came = readArrival(window.location)
        if (came === undefined) return
        setArrival(came)
        show(came.handle)
      } catch (cause) {
        setArrival({ handle: '', problem: cause instanceof Error ? cause.message : String(cause) })
      }
      window.history.replaceState(null, '', '/')
    })()
  }, [])

  // A bot asked for something "at nine" has to know whose nine it is.
  const here = Intl.DateTimeFormat().resolvedOptions().timeZone
  useEffect(() => {
    if (team === undefined || team.timezone === here) return
    api('/team', 'PATCH', { timezone: here }).catch((cause: unknown) => console.error(cause))
  }, [team?.timezone, team === undefined, here])

  const bots = team?.bots ?? []
  const open = bots.find((one) => one.handle === handle) ?? bots[0]

  function show(next: string) {
    setPlace(undefined)
    setHandle(next)
    setInside(true)
  }

  function go(next: 'gallery' | 'room' | 'tasks') {
    setPlace(next)
    setInside(true)
  }

  function back() {
    setPlace(undefined)
    setInside(false)
  }

  async function changeTeam(
    change: Partial<
      Pick<TeamView, 'rules' | 'autopilot' | 'backupModel' | 'spendLimitUsd' | 'timezone'>
    >,
  ) {
    await api('/team', 'PATCH', change)
    await refresh()
  }

  async function create(request: NewBotRequest) {
    const added = await api<Added>('/bots', 'POST', { profile: profileOf(request) })
    await refresh()
    show(added.handle)
  }

  if (team !== undefined && (team.model === undefined || modelOpen)) {
    return (
      <Welcome
        title={team.model === undefined ? 'Connect a model' : 'Model'}
        text="The model is what your bots think with. It has to answer once before you go on."
      >
        <Metadata title="Model" description="The model your bots think with." />
        <ModelSetup
          backup={team.backupModel}
          onBackup={(backupModel) => changeTeam({ backupModel })}
          onReady={async () => {
            await refresh()
            setModelOpen(false)
          }}
        />
      </Welcome>
    )
  }

  if (team !== undefined && bots.length === 0 && place === undefined && !creating) {
    return (
      <Welcome title="Choose your first bot" text="Pick a job. You can change everything later.">
        <Metadata title="First bot" description="Choose the first bot of your team." />
        <FirstBot
          onStart={async (id, text) => {
            const added = await api<Added>('/bots', 'POST', { readyMade: id })
            setOpening({ handle: added.handle, text })
            await refresh()
            show(added.handle)
          }}
        />
      </Welcome>
    )
  }

  return (
    <div className="flex h-full">
      <Metadata title="Bots" description="Your team of bots." />
      <nav
        aria-label="Team"
        className={`w-full shrink-0 flex-col border-border/40 md:flex md:w-80 md:border-r ${inside ? 'hidden' : 'flex'}`}
      >
        <TeamList
          bots={team?.bots}
          activeHandle={place === undefined ? open?.handle : undefined}
          browsing={place === 'gallery'}
          error={error}
          onRetry={() => void refresh()}
          onOpen={show}
          onBrowse={() => go('gallery')}
          onRoom={() => go('room')}
          onTasks={() => go('tasks')}
          onCreate={() => setCreating(true)}
          onSettings={() => setSettings(true)}
        />
      </nav>
      <main className={`min-w-0 flex-1 flex-col md:flex ${inside ? 'flex' : 'hidden'}`}>
        {place === 'room' ? (
          <Room team={bots} onBack={back} />
        ) : place === 'tasks' ? (
          <Tasks team={bots} onBack={back} onOpen={show} />
        ) : place === 'gallery' ? (
          <Gallery
            bots={bots}
            onBack={back}
            onAdd={async (id) => {
              await api('/bots', 'POST', { readyMade: id })
              await refresh()
            }}
          />
        ) : team === undefined || open === undefined ? (
          <p className="m-auto p-6 text-muted-foreground">
            {team === undefined ? '' : 'Create a bot, or add a ready-made one, to start.'}
          </p>
        ) : (
          <BotScreen
            key={open.handle}
            row={open}
            team={bots}
            model={team.model ?? ''}
            arrival={arrival?.handle === open.handle ? arrival : undefined}
            opening={opening?.handle === open.handle ? opening.text : undefined}
            onOpened={() => setOpening(undefined)}
            onBack={() => setInside(false)}
            onTeamChange={refresh}
            onDeleted={async () => {
              setInside(false)
              setHandle(undefined)
              await refresh()
            }}
          />
        )}
      </main>
      <NewBotDialog
        open={creating}
        onOpenChange={setCreating}
        onCreate={create}
        labels={{ description: 'Say what it should do. You can change the details later.' }}
      />
      {team === undefined ? null : (
        <TeamRulesDialog
          open={settings}
          onOpenChange={setSettings}
          rules={team.rules}
          onSave={(rules) => changeTeam({ rules })}
        >
          <AutopilotSwitch
            checked={team.autopilot}
            onCheckedChange={(autopilot) => changeTeam({ autopilot })}
            description={
              team.autopilot
                ? 'Posts go out without waiting for you.'
                : 'Every post waits for your approval.'
            }
          />
          <SpendLimit
            limit={team.spendLimitUsd}
            spent={team.spentUsd}
            onSave={(spendLimitUsd) => changeTeam({ spendLimitUsd })}
          />
          <Button
            variant="secondary"
            onClick={() => {
              setSettings(false)
              setModelOpen(true)
            }}
          >
            Change the model
          </Button>
          {team.backup === undefined ? null : <LastBackup {...team.backup} />}
        </TeamRulesDialog>
      )}
    </div>
  )
}
