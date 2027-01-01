import { expect, it } from 'vitest'

import { slackAppPage } from './channels.js'

it('asks Slack for what a file needs, to send one and to read one', () => {
  const asked = new URL(slackAppPage('Quill')).searchParams.get('manifest_json') ?? ''
  const { oauth_config } = JSON.parse(asked) as { oauth_config: { scopes: { bot: string[] } } }
  expect(oauth_config.scopes.bot).toEqual(expect.arrayContaining(['files:write', 'files:read']))
})
