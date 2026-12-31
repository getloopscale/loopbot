import { AgentConflictError } from 'loopzero-agent-store'
import { route } from 'loopzero/server/define'
import { z } from 'zod'

import { disconnectAppsOf } from '../../../bots/apps.js'
import { dropRequests } from '../../../bots/approvals.js'
import { forgetBrowser } from '../../../bots/browser.js'
import { forgetBrowserRules } from '../../../bots/browser-approvals.js'
import { deleteConversation } from '../../../bots/conversation.js'
import { forgetFiles } from '../../../bots/files.js'
import { chatQuery, handleParam, refuse, withBot, withChat } from '../../../bots/http.js'
import { forgetMarks } from '../../../bots/marks.js'
import { forgetEverything } from '../../../bots/memory.js'
import { removeRoutinesOf } from '../../../bots/routines.js'
import { changeBot, profileSchema, removeBot, saveProfile, sessionsOf } from '../../../bots/team.js'
import { dropChannels } from '../../../bots/channels.js'
import { disconnectAssistantsOf } from '../../../bots/assistants.js'
import { botView } from '../../../bots/views.js'
import { ownerOnly } from '../../../owner/access.js'

export const GET = route()
  .policy(ownerOnly)
  .params(handleParam)
  .query(chatQuery)
  .handler(({ params, query }) => withChat(params.handle, query.chat, botView))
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

/** One thing about a bot, changed from the conversation or the list. */
export const PATCH = route()
  .policy(ownerOnly)
  .params(handleParam)
  .body(
    z.object({
      /** Empty: out of every folder. */
      folder: z.string().trim().max(40).optional(),
      /** Empty: the model of the whole app. A new version of the bot, like any other edit. */
      model: z.string().trim().max(200).optional(),
    }),
  )
  .handler(({ params, body: { folder, model } }) =>
    withBot(params.handle, async (bot) => {
      if (folder !== undefined) await changeBot(bot.handle, { folder })
      if (model !== undefined) await saveProfile(bot.handle, { ...bot.profile, model })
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
      for (const sessionId of sessionsOf(bot)) {
        await dropRequests(sessionId)
        await forgetMarks(sessionId)
        await deleteConversation(sessionId)
      }
      await forgetEverything(bot.handle)
      await forgetFiles(bot.handle)
      return { ok: true }
    }),
  )
  .build()
