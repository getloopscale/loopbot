/** The apps a bot can talk to its owner in. */
export const CHANNELS = [
  {
    id: 'telegram',
    name: 'Telegram',
    fields: [{ key: 'token', label: 'Bot token' }],
    guide: 'In Telegram, write /newbot to @BotFather. It gives you the token.',
    page: 'https://t.me/BotFather',
  },
  {
    id: 'whatsapp',
    name: 'WhatsApp',
    fields: [],
    guide:
      'Give the bot a number of its own. WhatsApp has no official way to link a bot like this one, and it can block the number.',
  },
  {
    id: 'slack',
    name: 'Slack',
    fields: [
      { key: 'botToken', label: 'Bot token (xoxb-)' },
      { key: 'appToken', label: 'App token (xapp-)' },
    ],
    guide:
      "Slack's page opens with the app filled in. Create it, install it to your workspace, and copy the bot token from OAuth & Permissions. The app token is under Basic Information, with the connections:write scope.",
  },
  {
    id: 'discord',
    name: 'Discord',
    fields: [{ key: 'token', label: 'Bot token' }],
    guide: 'Make an app there, open Bot, and press Reset Token.',
    page: 'https://discord.com/developers/applications',
  },
] as const satisfies readonly ChannelKind[]

interface ChannelKind {
  id: string
  name: string
  /** What the owner copies from the service. None: the owner scans a code instead. */
  fields: readonly { key: string; label: string }[]
  guide: string
  /** Where the owner makes the bot. */
  page?: string
}
export type ChannelId = (typeof CHANNELS)[number]['id']

export interface ChannelView {
  id: ChannelId
  /**
   * `scan`: the owner points the phone at `qr`. `code`: the owner writes `code` to the bot, which
   * then listens to them only. `closed`: the service refused, or the phone unlinked it.
   */
  state: 'opening' | 'scan' | 'code' | 'connected' | 'closed'
  code?: string
  /** An image, as a `data:` address. */
  qr?: string
  /** Discord lets you write to a bot you share a server with: this adds it to one of yours. */
  invite?: string
}

/** Slack's page for a new app, with everything this one needs filled in. */
export function slackAppPage(name: string): string {
  const manifest = {
    display_information: { name },
    features: {
      app_home: { messages_tab_enabled: true, messages_tab_read_only_enabled: false },
      bot_user: { display_name: name, always_online: true },
    },
    oauth_config: {
      scopes: {
        bot: ['chat:write', 'files:read', 'files:write', 'im:history', 'im:write', 'users:read'],
      },
    },
    settings: { event_subscriptions: { bot_events: ['message.im'] }, socket_mode_enabled: true },
  }
  const page = new URL('https://api.slack.com/apps?new_app=1')
  page.searchParams.set('manifest_json', JSON.stringify(manifest))
  return page.href
}
