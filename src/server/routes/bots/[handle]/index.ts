import { AgentConflictError } from 'loopzero-agent-store'
import { route } from 'loopzero/server/define'
import { z } from 'zod'

import { disconnectAppsOf } from '../../../bots/apps.js'
import { dropRequests } from '../../../bots/approvals.js'
import { forgetBrowser } from '../../../bots/browser.js'
import { forgetBrowserRules } from '../../../bots/browser-approvals.js'
import { deleteConversation } from '../../../bots/conversation.js'
import { forgetFiles } from '../../../bots/files.js'
import { handleParam, refuse, withBot } from '../../../bots/http.js'
import { forgetEverything } from '../../../bots/memory.js'
import { removeRoutinesOf } from '../../../bots/routines.js'
import { profileSchema, removeBot, saveProfile } from '../../../bots/team.js'
import { dropChannels } from '../../../bots/channels.js'
import { disconnectAssistantsOf } from '../../../bots/assistants.js'
import { botView } from '../../../bots/views.js'
import { ownerOnly } from '../../../owner/access.js'

export const GET = route()
  .policy(ownerOnly)
  .params(handleParam)
  .handler(({ params }) => withBot(params.handle, botView))
  .build()

export const PUT = route()
  .policy(ownerOnly)
  .params(handleParam)
  .body(profileSchema.extend({ basedOn: z.number().int().optional() }))
  .handler(({ params, body }) =>
    withBot(params.handle, async (bot) => {
      const { basedOn, ...profile } = body
      try {
        await saveProfile(bot.handle, profile, basedOn)
      } catch (error) {
        if (!(error instanceof AgentConflictError)) throw error
        return refuse(
          409,
          'This bot was changed somewhere else. Open its profile again to see how it is now.',
        )
      }
      return { ok: true }
    }),
  )
  .build()

export const DELETE = route()
  .policy(ownerOnly)
  .params(handleParam)
  .handler(({ params }) =>
    withBot(params.handle, async (bot) => {
      // The bot goes first, so nothing starts a turn while the rest is removed.
      await removeBot(bot.handle)
      await dropChannels(bot.handle)
      await removeRoutinesOf(bot.handle)
      await disconnectAppsOf(bot.handle)
      await disconnectAssistantsOf(bot.handle)
      await forgetBrowser(bot.handle)
      await forgetBrowserRules(bot.handle)
      await dropRequests(bot.sessionId)
      await forgetEverything(bot.handle)
      await forgetFiles(bot.handle)
      await deleteConversation(bot.sessionId)
      return { ok: true }
    }),
  )
  .build()
