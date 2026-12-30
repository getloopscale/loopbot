import { route } from 'loopzero/server/define'

import { readKept } from '../../../../bots/files.js'
import { itemParams, refuse, withBot } from '../../../../bots/http.js'
import { ownerOnly } from '../../../../owner/access.js'

/** What a page may show from here. Anything else, such as an SVG or a page, is only downloaded. */
const PICTURES: Partial<Record<string, string>> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
}

export const GET = route()
  .policy(ownerOnly)
  .params(itemParams)
  .handler(({ params: { handle, id } }) =>
    withBot(handle, async (bot) => {
      const bytes = await readKept(bot.handle, id)
      if (bytes === undefined) return refuse(404, 'This file is gone.')
      const picture = PICTURES[id.split('.').at(-1)?.toLowerCase() ?? '']
      return new Response(new Uint8Array(bytes), {
        headers: {
          'content-type': picture ?? 'application/octet-stream',
          'content-disposition': `${picture === undefined ? 'attachment' : 'inline'}; filename*=UTF-8''${encodeURIComponent(id)}`,
          'x-content-type-options': 'nosniff',
        },
      })
    }),
  )
  .build()
