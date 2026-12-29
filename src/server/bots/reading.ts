import { mayChangeSomething } from 'loopzero-host/browser'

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

export const ACTS_WHEN_READ =
  'This address may do something on the site and not only show a page. Open it in your browser, where the owner decides.'
