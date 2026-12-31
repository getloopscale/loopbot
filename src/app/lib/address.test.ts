import { expect, it } from 'vitest'

import { type Address, readAddress, writeAddress } from './address'

it.each<[Address, string]>([
  [{ place: 'bots', tab: 'chat' }, '/'],
  [{ place: 'schedule', tab: 'chat' }, '/?at=schedule'],
  [{ place: 'studio', item: 'to-do', tab: 'chat' }, '/?at=studio&open=to-do'],
  [{ place: 'bots', handle: 'scout', tab: 'chat' }, '/?with=scout'],
  [{ place: 'bots', handle: 'scout', tab: 'routines' }, '/?with=scout&tab=routines'],
  [{ place: 'bots', handle: 'scout', chat: 'bot-2', tab: 'chat' }, '/?with=scout&chat=bot-2'],
])('comes back to %o from its address', (address, written) => {
  expect(writeAddress(address)).toBe(written)
  expect(readAddress(written.slice(1))).toEqual(address)
})

it('opens the list for an address it does not know', () => {
  expect(readAddress('?at=nowhere')).toEqual({ place: 'bots', tab: 'chat' })
})
