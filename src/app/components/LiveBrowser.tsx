import { BotComputerPanel, type BotComputerState } from 'loopzero-ui'
import { type KeyboardEvent, type PointerEvent, useState } from 'react'

import { useSend } from '../hooks/use-send'
import { api } from '../lib/api'
import { Problem } from './Problem'

/** The browser of a bot as it is now. The owner watches it, and takes it over when they want. */
export function LiveBrowser({ name, path }: { name: string; path: string }) {
  const { error, run } = useSend()
  const [state, setState] = useState<BotComputerState>('off')
  const control = (taking: boolean) =>
    run(async () => {
      await api(path, 'PATCH', { control: taking })
      setState(taking ? 'person' : 'watching')
    })
  return (
    <>
      <Problem>{error}</Problem>
      <BotComputerPanel
        botName={name}
        state={state}
        onWatch={() => setState('watching')}
        onTakeOver={() => void control(true)}
        onGiveBack={() => void control(false)}
        onStop={() => setState('off')}
      >
        <Screen name={name} path={path} inControl={state === 'person'} />
      </BotComputerPanel>
    </>
  )
}

/** The live picture. In control, what the owner does on it is done on the page. */
function Screen({ name, path, inControl }: { name: string; path: string; inControl: boolean }) {
  // The page answers with a new picture, so a lost event shows by itself.
  const send = (input: unknown) => void api(path, 'POST', input).catch(() => undefined)
  const mouse = (action: 'down' | 'up') => (event: PointerEvent<HTMLElement>) =>
    send({ type: 'mouse', action, ...placeOf(event) })
  const key = (action: 'down' | 'up') => (event: KeyboardEvent<HTMLElement>) => {
    // Without this, Tab leaves the picture and the page scrolls.
    if (event.key !== 'Escape') event.preventDefault()
    const { key, code, ctrlKey: ctrl, shiftKey: shift, altKey: alt, metaKey: meta } = event
    send({ type: 'key', action, key, code, ctrl, shift, alt, meta })
  }
  const picture = (
    <img
      src={`/api${path}`}
      alt={`What ${name} sees in the browser`}
      draggable={false}
      className="block w-full"
    />
  )
  if (!inControl) return picture
  return (
    <div
      role="application"
      aria-label={`The browser of ${name}`}
      tabIndex={0}
      className="touch-none focus-visible:outline-2 focus-visible:outline-ring"
      onPointerDown={mouse('down')}
      onPointerUp={mouse('up')}
      onWheel={(event) =>
        send({ type: 'mouse', action: 'wheel', ...placeOf(event), deltaY: event.deltaY })
      }
      onKeyDown={key('down')}
      onKeyUp={key('up')}
    >
      {picture}
    </div>
  )
}

/** Where on the picture, from 0 to 1, whatever size it is drawn at. */
function placeOf(event: { clientX: number; clientY: number; currentTarget: HTMLElement }) {
  const box = event.currentTarget.getBoundingClientRect()
  const share = (at: number, start: number, size: number) =>
    Math.min(1, Math.max(0, (at - start) / size))
  return {
    x: share(event.clientX, box.left, box.width),
    y: share(event.clientY, box.top, box.height),
  }
}
