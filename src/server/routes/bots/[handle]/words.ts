import { route } from 'loopzero/server/define'
import { z } from 'zod'

import { MAX_FILE_BYTES } from '../../../../shared/files.js'
import { handleParam, refuse, withBot } from '../../../bots/http.js'
import { wordsIn } from '../../../bots/voice.js'
import { ownerOnly } from '../../../owner/access.js'

/** A form with one recording, as the server hands it over. */
const formSchema = z.object({
  _files: z
    .array(
      z.object({
        mimeType: z.string().startsWith('audio/'),
        buffer: z.instanceof(Uint8Array).refine((bytes) => bytes.length <= MAX_FILE_BYTES),
      }),
    )
    .length(1),
})

/** Answers the words of what the owner said into the microphone. The recording is not kept. */
export const POST = route()
  .policy(ownerOnly)
  .params(handleParam)
  .body(formSchema)
  .handler(({ params, body: { _files } }) =>
    withBot(params.handle, async () => {
      const [file] = _files
      if (file === undefined) return refuse(400, 'There is no recording.')
      try {
        const text = await wordsIn({ data: file.buffer, mediaType: file.mimeType })
        if (text !== undefined) return { text }
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error)
        return refuse(502, `Nothing was written down. ${reason}`)
      }
      return refuse(409, 'Connect an OpenAI or OpenRouter key to use voice.')
    }),
  )
  .build()
