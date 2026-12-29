/** An app the owner connects by signing in, offered by name. Any other works by its MCP address. */
export interface ReadyAccount {
  id: string
  name: string
  /** What a bot can do with it. */
  about: string
  url: string
  /**
   * Who makes the app that asks for the sign-in. GitHub makes one from a form the browser sends. Google
   * has the owner make one in its console. The others make it by themselves.
   */
  client?: 'github' | 'google'
  scopes?: string[]
}

const GOOGLE = 'https://www.googleapis.com/auth'

export const READY_ACCOUNTS: readonly ReadyAccount[] = [
  {
    id: 'github',
    name: 'GitHub',
    about: 'Read code and issues, open pull requests.',
    url: 'https://api.githubcopilot.com/mcp/',
    client: 'github',
  },
  {
    id: 'gmail',
    name: 'Gmail',
    about: 'Search mail, write drafts, answer.',
    url: 'https://gmailmcp.googleapis.com/mcp/v1',
    client: 'google',
    scopes: [`${GOOGLE}/gmail.modify`, `${GOOGLE}/gmail.compose`],
  },
  {
    id: 'linear',
    name: 'Linear',
    about: 'Read and write issues and projects.',
    url: 'https://mcp.linear.app/mcp',
  },
  {
    id: 'notion',
    name: 'Notion',
    about: 'Search, read and write pages.',
    url: 'https://mcp.notion.com/mcp',
  },
]

/** Where Google makes an app for one person, without the review an app for everyone needs. */
export const GOOGLE_CLIENT_PAGE =
  'https://console.cloud.google.com/auth/overview/personal?apis=ws,wsmcp&clientType=web&isAgent=true'
