// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'

import type { BotRow } from '../../shared/bots'
import { TeamList } from './TeamList'

afterEach(cleanup)

const row = (handle: string, name: string, more: Partial<BotRow> = {}): BotRow => ({
  handle,
  version: 1,
  profile: {
    name,
    role: 'Helps',
    voice: '',
    instructions: '',
    face: { shape: 'round', color: 'blue' },
    enabled: true,
  },
  state: 'idle',
  unread: 0,
  ...more,
})
const TEAM = [
  row('scout', 'Scout', { madeFrom: 'scout', lastMessage: 'The drill is **back**.' }),
  row('gauge', 'Gauge', { state: 'waiting' }),
  row('quill', 'Quill', { unread: 2 }),
]
const nothing = () => undefined
const show = (bots = TEAM, onRoom = nothing) =>
  render(
    <TeamList
      bots={bots}
      roomLast={{ id: '1', handle: 'scout', text: 'Hello all', at: '2026-12-31T10:00:00.000Z' }}
      activeHandle="scout"
      inRoom={false}
      error={undefined}
      onRetry={nothing}
      onOpen={nothing}
      onBrowse={nothing}
      onRoom={onRoom}
      onCreate={nothing}
    />,
  )
const names = () =>
  screen
    .getAllByRole('listitem')
    .map((one) => ['Scout', 'Gauge', 'Quill'].find((name) => one.textContent.includes(name)))

it('finds a bot by its name, its job or what it said last', () => {
  show()
  const search = screen.getByRole('searchbox', { name: 'Search the team' })
  fireEvent.change(search, { target: { value: 'QUILL' } })
  expect(names()).toEqual(['Quill'])
  fireEvent.change(search, { target: { value: 'marketing' } })
  expect(names()).toEqual(['Scout'])
  fireEvent.change(search, { target: { value: 'drill' } })
  expect(names()).toEqual(['Scout'])
  fireEvent.change(search, { target: { value: 'nobody' } })
  expect(screen.getByRole('status').textContent).toBe('Nobody matches "nobody".')
})

it('keeps only the bots with a question or something new under "For you"', () => {
  show()
  fireEvent.click(screen.getByRole('button', { name: 'For you (2)' }))
  expect(names()).toEqual(['Gauge', 'Quill'])
})

it('puts the room of the team first, once there is a team', () => {
  const onRoom = vi.fn()
  show(TEAM, onRoom)
  const room = screen.getByRole('button', { name: /Team room/ })
  expect(room.textContent).toContain('Scout: Hello all')
  fireEvent.click(room)
  expect(onRoom).toHaveBeenCalledOnce()
  cleanup()
  show(TEAM.slice(0, 1))
  expect(screen.queryByRole('button', { name: /Team room/ })).toBeNull()
})
