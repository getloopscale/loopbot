import { mayChangeSomething } from 'loopzero-host/browser'

import { FILE_TOOLS } from '../../shared/files.js'

const PLAIN_READ = {
  method: 'GET',
  headers: {},
  hasBody: false,
  resourceType: 'Document',
  targetId: '',
}

/** Whether only reading this address may do something on the site, as `/posts/7/delete` can. */
export const actsWhenRead = (url: unknown): boolean =>
  typeof url === 'string' &&
  URL.canParse(url) &&
  mayChangeSomething({ ...PLAIN_READ, url, pageUrl: url })

const OUTSIDE = new Set(['web_fetch', 'web_search', 'ask_teammate', ...FILE_TOOLS])

/** Whether someone other than the owner may have written what this tool answers. */
export const bringsOutsideWords = (tool: string): boolean =>
  OUTSIDE.has(tool) || tool.startsWith('mcp_') || tool.startsWith('assistant_')

/** What a bot read could tell it to remember something, and it would then believe that for good. */
export const NOT_FROM_OUTSIDE =
  'Not kept, because you read something from outside while working on this. Say in your answer what you would like to remember. Once your owner agrees, remember it then.'

export const ACTS_WHEN_READ =
  'This address may do something on the site and not only show a page. Open it in your browser, where the owner decides.'
