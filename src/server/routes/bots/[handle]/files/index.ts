import { route } from 'loopzero/server/define'
import { z } from 'zod'

import { keepFile } from '../../../../bots/files.js'
import { handleParam, refuse, withBot } from '../../../../bots/http.js'
import { ownerOnly } from '../../../../owner/access.js'

/** A form with one file, as the server hands it over. */
const formSchema = z.object({
  _files: z
    .array(
      z.object({ filename: z.string(), mimeType: z.string(), buffer: z.instanceof(Uint8Array) }),
    )
    .length(1),
})

/** Keeps a file for the bot. Answers the name the bot will know it by. */
export const POST = route()
  .policy(ownerOnly)
  .params(handleParam)
  .body(formSchema)
  .handler(({ params, body: { _files } }) =>
    withBot(params.handle, async (bot) => {
      const [file] = _files
      if (file === undefined || file.buffer.length === 0) {
        return refuse(400, 'This file is empty.')
      }
      const { filename: name, mimeType: type, buffer: bytes } = file
      return await keepFile(bot.handle, { name, type, bytes })
    }),
  )
  .build()
