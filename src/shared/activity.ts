import type { BotFaceActivity } from 'loopzero-ui/bot-face'

import { FILE_TOOLS } from './files.js'

const OF_TOOL = new Map<string, BotFaceActivity>([
  ['web_search', 'search'],
  ['web_fetch', 'read'],
  ...FILE_TOOLS.map((name) => [name, 'read'] as const),
  ['calculate', 'records'],
  ['remember', 'document'],
  ['skill_library', 'document'],
  ['publish_post', 'document'],
  ['build_app', 'code'],
  ['read_app', 'read'],
  ['show_on_dashboard', 'records'],
  ['ask_teammate', 'message'],
  ['hand_over_task', 'tasks'],
  ['write_code', 'code'],
  ['run_command', 'code'],
  ['give_file', 'document'],
  ['schedule_job', 'routine'],
  ['list_scheduled_jobs', 'routine'],
  ['cancel_scheduled_job', 'routine'],
])

/** What the face of a bot acts out while `tool` runs. A tool with no picture leaves it thinking. */
export function activityOf(tool: string): BotFaceActivity | undefined {
  if (tool.startsWith('assistant_')) return 'message'
  // Its browser looks for things on the web, as the search does.
  if (tool.startsWith('mcp_browser_')) return 'search'
  if (tool.startsWith('mcp_gmail_')) return 'email'
  if (tool.startsWith('mcp_')) return 'connect'
  return OF_TOOL.get(tool)
}
