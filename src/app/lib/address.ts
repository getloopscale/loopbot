/** What can fill the window. `bots` is the conversations, `room` the one with the whole team. */
export const PLACES = [
  'bots',
  'room',
  'dashboard',
  'tasks',
  'schedule',
  'flows',
  'studio',
  'files',
  'usage',
  'gallery',
] as const
export type Place = (typeof PLACES)[number]

/** Where the owner is in the app. */
export interface Address {
  place: Place
  /** The open bot. Absent: none was picked, and a phone shows the list. */
  handle?: string
  /** One of its conversations beside the main one. */
  chat?: string
  /** What is open in the place, such as an app of the studio. */
  item?: string
  /** The tab of the bot. */
  tab: string
}

/** What the address bar says after the path, so that Back, a reload and a bookmark work. */
export function writeAddress({ place, handle, chat, item, tab }: Address): string {
  const params = new URLSearchParams()
  if (place !== 'bots') {
    params.set('at', place)
    if (item !== undefined) params.set('open', item)
  } else if (handle !== undefined) {
    params.set('with', handle)
    if (chat !== undefined) params.set('chat', chat)
    if (tab !== 'chat') params.set('tab', tab)
  }
  return params.size === 0 ? '/' : `/?${params}`
}

/** The opposite of `writeAddress`. What it does not know is the list of bots. */
export function readAddress(search: string): Address {
  const params = new URLSearchParams(search)
  const place = PLACES.find((one) => one === params.get('at')) ?? 'bots'
  const handle = params.get('with')
  const tab = params.get('tab') ?? 'chat'
  const item = params.get('open')
  if (place !== 'bots' && item !== null) return { place, item, tab: 'chat' }
  if (place !== 'bots' || handle === null) return { place, tab: 'chat' }
  const chat = params.get('chat')
  return { place, handle, ...(chat === null ? {} : { chat }), tab }
}
