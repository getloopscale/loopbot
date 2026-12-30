import { CHATGPT_CODEX_BASE_URL, codexFetch } from 'loopzero-sdk/auth'
import { createWebSearchTool, resolveWebSearchAdapter } from 'loopzero-sdk-tools'
import { createOpenAIWebSearchAdapter } from 'loopzero-sdk-tools/web-search-adapters'

/** A small model does the search. The bot reads what it found with its own. */
const MODEL = 'gpt-6-luna'

/** The search service set up on the server, then the ChatGPT plan or the OpenAI key in use. */
function searcher(model: string) {
  const chosen = resolveWebSearchAdapter(process.env)
  if (chosen.provider !== undefined || process.env.LOOPZERO_SEARCH === 'off') return chosen.adapter
  if (model.startsWith('openai-chatgpt/')) {
    return createOpenAIWebSearchAdapter({
      model: MODEL,
      baseUrl: CHATGPT_CODEX_BASE_URL,
      fetchImpl: codexFetch(),
    })
  }
  const { OPENAI_API_KEY: apiKey, OPENAI_API_BASE_URL: baseUrl } = process.env
  if (!apiKey) return undefined
  return createOpenAIWebSearchAdapter({ model: MODEL, apiKey, ...(baseUrl ? { baseUrl } : {}) })
}

/** Finds pages on the web. `undefined`: nothing connected can search. */
export function searchToolFor(model: string) {
  const search = searcher(model)
  return search === undefined ? undefined : createWebSearchTool({ search, defaultMaxResults: 6 })
}
