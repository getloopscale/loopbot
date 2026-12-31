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
import { Dashboard } from './components/Dashboard'
import { Studio } from './components/Studio'
import { BotScreen } from './components/BotScreen'
import { FirstBot } from './components/FirstBot'
import { Flows } from './components/Flows'
import { Gallery } from './components/Gallery'
import { ModelSetup } from './components/ModelSetup'
import { Places } from './components/Places'
import { Room } from './components/Room'
import { LastBackup } from './components/LastBackup'
import { Schedule } from './components/Schedule'
import { SpendLimit } from './components/SpendLimit'
import { Tasks } from './components/Tasks'
import { TeamFiles } from './components/TeamFiles'
import { TeamList, wantsOwner } from './components/TeamList'
import { TeamUsage } from './components/TeamUsage'
import { Welcome } from './components/Welcome'
import { useAddress } from './hooks/use-address'
import { useServer } from './hooks/use-server'
import type { Place } from './lib/address'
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
 * The team. The menu leads to every place, the list says who needs you and the open bot takes the
 * rest of the window; on a phone the list and the bot take turns.
 */
export default function Page() {
  const { data: team, error, refresh } = useServer<TeamView>('/bots')
  const { address, visit } = useAddress()
  const { place, tab } = address
  /** The bot that was open last, for the way back from another place. */
  const [last, setLast] = useState<string>()
  // Only matters on a phone, where the list and the open bot share the screen.
  const inside = place !== 'bots' || address.handle !== undefined
  const [creating, setCreating] = useState(false)
  const [settings, setSettings] = useState(false)
  /** The owner is on the page that connects a model, which comes first on a new server. */
  const [modelOpen, setModelOpen] = useState(false)
  /** What to ask the bot that was just made, once its conversation is on screen. */
  const [opening, setOpening] = useState<{ handle: string; text: string; chat?: string }>()

  /** Set when the browser comes back from the page where an app has the owner sign in. */
  const [arrival, setArrival] = useState<Arrival>()
  useEffect(() => {
    void (async () => {
      try {
        if (await continueGitHub(window.location)) return
        const came = readArrival(window.location)
        if (came === undefined) return
        setArrival(came)
        // In place of the address it came back to, so that a reload does not repeat it.
        window.history.replaceState(null, '', '/')
        show(came.handle, 'connections')
      } catch (cause) {
        setArrival({ handle: '', problem: cause instanceof Error ? cause.message : String(cause) })
        window.history.replaceState(null, '', '/')
      }
    })()
  }, [])

  // A bot asked for something "at nine" has to know whose nine it is.
  const here = Intl.DateTimeFormat().resolvedOptions().timeZone
  useEffect(() => {
    if (team === undefined || team.timezone === here) return
    api('/team', 'PATCH', { timezone: here }).catch((cause: unknown) => console.error(cause))
  }, [team?.timezone, team === undefined, here])

  const bots = team?.bots ?? []
  const open = bots.find((one) => one.handle === (address.handle ?? last)) ?? bots[0]
  /** The two places with the list of conversations beside them. */
  const talking = place === 'bots' || place === 'room'

  function show(next: string, at = 'chat', chat?: string) {
    setLast(next)
    visit({ place: 'bots', handle: next, ...(chat === undefined ? {} : { chat }), tab: at })
  }

  function go(next: Place) {
    visit({ place: next, tab: 'chat' })
  }

  const back = () => go('bots')

  /** Ask a bot for something in a conversation of its own, and open it. */
  async function ask(handle: string, text: string) {
    const { id } = await api<{ id: string }>(`/bots/${handle}/chats`, 'POST')
    setOpening({ handle, text, chat: id })
    show(handle, 'chat', id)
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

  if (team !== undefined && bots.length === 0 && place === 'bots' && !creating) {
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
    <div className="flex h-full max-md:flex-col">
      <Metadata title="Bots" description="Your team of bots." />
      <Places
        place={place}
        waiting={bots.filter(wantsOwner).length}
        hidden={inside && talking}
        onGo={go}
        onSettings={() => setSettings(true)}
      />
      <nav
        aria-label="Team"
        className={`min-h-0 shrink-0 flex-col border-border/40 max-md:flex-1 md:w-80 md:border-r ${talking ? 'md:flex' : 'md:hidden'} ${inside ? 'hidden' : 'flex'}`}
      >
        <TeamList
          bots={team?.bots}
          roomLast={team?.roomLast}
          activeHandle={place === 'bots' ? open?.handle : undefined}
          inRoom={place === 'room'}
          error={error}
          onRetry={() => void refresh()}
          onOpen={(handle) => show(handle)}
          onBrowse={() => go('gallery')}
          onRoom={() => go('room')}
          onCreate={() => setCreating(true)}
        />
      </nav>
      <main className={`min-h-0 min-w-0 flex-1 flex-col md:flex ${inside ? 'flex' : 'hidden'}`}>
        {place === 'room' ? (
          <Room team={bots} onBack={back} />
        ) : place === 'tasks' ? (
          <Tasks team={bots} onBack={back} onOpen={show} />
        ) : place === 'schedule' ? (
          <Schedule team={bots} onBack={back} onOpen={(bot) => show(bot, 'routines')} />
        ) : place === 'dashboard' ? (
          <Dashboard
            team={bots}
            onBack={back}
            onOpen={show}
            onOpenFlow={(item) => visit({ place: 'flows', item, tab: 'chat' })}
            onAsk={ask}
          />
        ) : place === 'flows' ? (
          <Flows
            team={bots}
            open={address.item}
            onOpen={(item) =>
              visit({ place: 'flows', ...(item === undefined ? {} : { item }), tab: 'chat' })
            }
            onBack={back}
          />
        ) : place === 'studio' ? (
          <Studio
            team={bots}
            open={address.item}
            onOpen={(item) =>
              visit({ place: 'studio', ...(item === undefined ? {} : { item }), tab: 'chat' })
            }
            onBack={back}
            onAsk={ask}
          />
        ) : place === 'files' ? (
          <TeamFiles team={bots} onBack={back} />
        ) : place === 'usage' ? (
          <TeamUsage team={bots} limit={team?.spendLimitUsd ?? 0} onBack={back} />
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
            view={tab}
            onView={(view) => show(open.handle, view, address.chat)}
            chat={address.chat}
            onChat={(chat) => show(open.handle, 'chat', chat)}
            onGo={go}
            row={open}
            team={bots}
            model={team.model ?? ''}
            arrival={arrival?.handle === open.handle ? arrival : undefined}
            opening={opening?.handle === open.handle ? opening : undefined}
            onOpened={() => setOpening(undefined)}
            onBack={back}
            onTeamChange={refresh}
            onDeleted={async () => {
              setLast(undefined)
              back()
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
