import { createModelConnection } from 'loopzero-host/model-connection'

import { DATA_DIR } from '../bots/store.js'

/** The model every bot runs on that names none, connected by the owner on screen. */
export const modelConnection = createModelConnection({
  dir: DATA_DIR,
  fallbackModel: () => process.env.LLM_MODEL,
})

/** The model that judges whether a task is done: the one everything else runs on. */
export async function judgeModel(): Promise<{ judgeModel: string; judgeApiKey: string }> {
  const current = await modelConnection.current()
  if (current === undefined) throw new Error('No model is connected. Open LoopBot to connect one.')
  return { judgeModel: current, judgeApiKey: modelConnection.keyFor(current) }
}
