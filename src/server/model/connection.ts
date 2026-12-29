import { homedir } from 'node:os'

import {
  type CredentialStoreConfig,
  CODEX_PROVIDER,
  isSubscriptionRoute,
  KEYLESS_MODEL_KEY,
  loginWithApiKey,
  loginWithDevice,
  providerFromApiKeyPrefix,
  readAuthFile,
  readStoredOAuth,
} from 'loopzero-agents/auth'
import { createInferRegistry, modelRunCapability } from 'loopzero-host/infer'
import { modelReference, RECOMMENDED_MODELS } from 'loopzero-host/models'
import { Provider } from 'loopzero-sdk'
import { CHATGPT_CODEX_BASE_URL, resolveCredential } from 'loopzero-sdk/auth'
import type { CredentialRequest, CredentialRule } from 'loopzero-sdk/sandbox'
import { z } from 'zod'

import type { ModelChoice, ModelView } from '../../shared/bots.js'
import { DATA_DIR, jsonFile } from '../bots/store.js'

/** The providers whose key the owner can paste, and the variable the framework reads it from. */
const KEY_VARIABLES = {
  openrouter: 'OPENROUTER_API_KEY',
  openai: 'OPENAI_API_KEY',
  anthropic: 'ANTHROPIC_API_KEY',
} as const
type KeyProvider = keyof typeof KEY_VARIABLES
const KEY_PROVIDERS = Object.keys(KEY_VARIABLES) as KeyProvider[]
const isKeyProvider = (name: string | undefined): name is KeyProvider =>
  name !== undefined && Object.hasOwn(KEY_VARIABLES, name)

/** Where the SDK looks for the ChatGPT sign-in, so one made with `loopzero auth login` counts here. */
const CHATGPT_STORE: CredentialStoreConfig = {
  home: homedir(),
  dirName: '.loopzero',
  fileName: 'auth.json',
  homeEnvVar: 'LOOPZERO_AUTH_HOME',
}
/** The pasted key has a file of its own: the store above holds one credential, and a key would replace it. */
const KEY_STORE: CredentialStoreConfig = { home: DATA_DIR, dirName: 'model', fileName: 'key.json' }

/** The cheapest model of the plan. The owner picks a stronger one on screen. */
const CHATGPT_DEFAULT = 'openai-chatgpt/gpt-6-luna'

/** Picks a free model at each request, so it answers to an account that never paid. */
const OPENROUTER_FREE = 'openrouter/openrouter/free'

const choice = jsonFile<{ model?: string }>(
  'model.json',
  z.object({ model: z.string().optional() }),
  () => ({}),
)

/** A sign-in the owner is in the middle of. */
interface SignIn {
  code?: { url: string; userCode: string }
  problem?: string
  stop: AbortController
}
/** On `globalThis` for the reason the scheduler is: see `routines.ts`. */
const SLOT = Symbol.for('loopbot.model')
const shared = globalThis as { [SLOT]?: { signIn?: SignIn; keyRead?: boolean } }
const state = (shared[SLOT] ??= {})

/** Puts the saved key where the framework reads keys. The key saved on screen wins over `.env`. */
function readSavedKey(): void {
  if (state.keyRead === true) return
  const saved = readAuthFile(KEY_STORE)
  if (saved !== undefined && saved.type !== 'oauth' && isKeyProvider(saved.provider)) {
    process.env[KEY_VARIABLES[saved.provider]] = saved.api_key
  }
  state.keyRead = true
}

const hasKey = (provider: KeyProvider) => (process.env[KEY_VARIABLES[provider]] ?? '') !== ''
const hasChatGpt = () =>
  readStoredOAuth(CHATGPT_STORE, process.env)?.provider === CODEX_PROVIDER.name

function chatGptModels(): ModelChoice[] {
  const plan = Provider.builtins().flatMap((one) =>
    one.kind === 'model-provider' && one.profile.name === 'openai-chatgpt' ? [one.profile] : [],
  )
  return (plan[0]?.fallbackModels ?? []).map((id) => ({
    id,
    label: id.slice(id.indexOf('/') + 1),
    from: 'ChatGPT plan',
  }))
}

function modelsOf(provider: KeyProvider): ModelChoice[] {
  if (provider === 'openrouter') {
    const recommended = RECOMMENDED_MODELS.map((one) => ({
      id: modelReference(one, 'openrouter'),
      label: one.label,
      from: 'OpenRouter',
    }))
    return [...recommended, { id: OPENROUTER_FREE, label: 'Free models', from: 'OpenRouter' }]
  }
  return RECOMMENDED_MODELS.filter((one) => one.provider === provider).map((one) => ({
    id: modelReference(one, 'direct'),
    label: one.label,
    from: provider === 'openai' ? 'OpenAI' : 'Anthropic',
  }))
}

/** Whether what the model runs on is here: a sign-in, a key, or nothing for a model of this machine. */
function canRun(model: string): boolean {
  if (isSubscriptionRoute(model)) return hasChatGpt()
  const provider = model.slice(0, Math.max(0, model.indexOf('/')))
  return !isKeyProvider(provider) || hasKey(provider)
}

/** The model of a bot that names none. Absent until the owner connects one. */
export async function appModel(): Promise<string | undefined> {
  readSavedKey()
  const wanted = (await choice.read()).model ?? process.env.LLM_MODEL
  if (wanted !== undefined && wanted !== '' && canRun(wanted)) return wanted
  if (hasChatGpt()) return CHATGPT_DEFAULT
  const provider = KEY_PROVIDERS.find(hasKey)
  return provider === undefined ? undefined : modelsOf(provider)[0]?.id
}

export async function modelView(): Promise<ModelView> {
  const model = await appModel()
  const models = [
    ...(hasChatGpt() ? chatGptModels() : []),
    ...KEY_PROVIDERS.filter(hasKey).flatMap(modelsOf),
  ]
  const { signIn } = state
  return {
    ...(model === undefined ? {} : { model }),
    // A model written in `.env` may be outside the lists, and the screen has to show it.
    models:
      model === undefined || models.some((one) => one.id === model)
        ? models
        : [{ id: model, label: model, from: 'Settings' }, ...models],
    chatgpt: hasChatGpt(),
    ...(signIn?.code === undefined ? {} : { signIn: signIn.code }),
    ...(signIn?.problem === undefined ? {} : { problem: signIn.problem }),
  }
}

const CHECK_MS = 30_000

/** What the owner can do about a refusal, by the code the SDK puts in its message. */
const NO_CREDIT =
  'This account has no credit left, or reached its limit. Raise it on the site of the provider.'
const REFUSALS = {
  auth_failed: 'The provider does not accept this account or key. Check it on their site.',
  quota_exceeded: NO_CREDIT,
  rate_limit: 'The provider asks you to slow down. Try again in a moment.',
  model_unavailable: 'Your account does not have this model. Choose another one.',
  invalid_model: 'Your account does not have this model. Choose another one.',
}

/** The key `model` runs on, or the word that stands for a sign-in or a model of this machine. */
function keyFor(model: string): string {
  const provider = model.slice(0, model.indexOf('/'))
  const key = isKeyProvider(provider) ? process.env[KEY_VARIABLES[provider]] : undefined
  return key ?? KEYLESS_MODEL_KEY
}

/** How a program in a container reaches `model` through the egress proxy, without the key itself. */
export interface ModelAccess {
  /** What the program is told its key is. */
  readonly key: string
  readonly provider: string
  readonly rules: CredentialRule[]
}

const ONLY_ANSWERS = {
  openrouter: {
    host: 'openrouter.ai',
    header: 'authorization',
    prefix: 'sk-or-',
    paths: ['/api/v1/chat/completions'],
  },
  openai: {
    host: 'api.openai.com',
    header: 'authorization',
    prefix: 'sk-',
    paths: ['/v1/chat/completions', '/v1/responses'],
  },
  anthropic: {
    host: 'api.anthropic.com',
    header: 'x-api-key',
    prefix: 'sk-ant-',
    paths: ['/v1/messages'],
  },
} as const satisfies Record<KeyProvider, object>

export function modelAccessOf(model: string): ModelAccess {
  const provider = model.slice(0, Math.max(0, model.indexOf('/')))
  const askingAt =
    (paths: readonly string[]) =>
    ({ method, path }: CredentialRequest) =>
      method === 'POST' && paths.includes(path)
  if (isSubscriptionRoute(model)) {
    const { host, pathname } = new URL(CHATGPT_CODEX_BASE_URL)
    const key = 'sk-loopbot-chatgpt'
    return {
      key,
      provider: CODEX_PROVIDER.name,
      rules: [
        {
          host,
          header: 'authorization',
          placeholder: key,
          permit: askingAt([`${pathname}/responses`]),
          value: chatGptToken,
        },
        {
          host,
          header: 'chatgpt-account-id',
          placeholder: 'loopbot-account',
          value: () => readStoredOAuth(CHATGPT_STORE, process.env)?.account_id ?? '',
        },
      ],
    }
  }
  if (!isKeyProvider(provider)) throw new Error(`LoopCode cannot use ${model}.`)
  const { host, header, prefix, paths } = ONLY_ANSWERS[provider]
  const key = `${prefix}loopbot-${provider}`
  return {
    key,
    provider,
    rules: [
      { host, header, placeholder: key, permit: askingAt(paths), value: () => keyFor(model) },
    ],
  }
}

async function chatGptToken(): Promise<string> {
  const credential = await resolveCredential({
    provider: CODEX_PROVIDER.name,
    store: CHATGPT_STORE,
    oauth: CODEX_PROVIDER.oauth,
    env: process.env,
  })
  if (credential === undefined) throw new Error('Nobody is signed in to ChatGPT.')
  return credential.apiKey
}

/** The model that judges whether a task is done: the one everything else runs on. */
export async function judgeModel(): Promise<{ judgeModel: string; judgeApiKey: string }> {
  const model = await appModel()
  if (model === undefined) throw new Error('No model is connected. Open LoopBot to connect one.')
  return { judgeModel: model, judgeApiKey: keyFor(model) }
}

/** Asks the model for one word. Resolves to why it did not answer, or to nothing. */
async function refusalOf(model: string, key: string): Promise<string | undefined> {
  const registry = createInferRegistry([
    modelRunCapability({ credentialFor: () => ({ apiKey: key }) }),
  ])
  const answer = await registry.run(
    ['model', 'run', '--model', model, '--prompt', 'Reply with the word ok.'],
    AbortSignal.timeout(CHECK_MS),
  )
  if (answer.ok) return undefined
  const { message } = answer.error
  // OpenRouter answers a spent key the way it answers a wrong one, except for these words.
  if (/limit exceeded|insufficient credits/i.test(message)) return NO_CREDIT
  const known = Object.entries(REFUSALS).find(([code]) => message.includes(`${code} (`))
  // Nobody wrote a sentence for the rest, and the provider's own words help more than none.
  return known?.[1] ?? message
}

/** Use `model` for every bot that names none, after it answers once. */
export async function chooseModel(model: string): Promise<string | undefined> {
  readSavedKey()
  if (!canRun(model)) return 'Connect the account this model runs on first.'
  const refusal = await refusalOf(model, keyFor(model))
  if (refusal === undefined) await choice.update((now) => ({ ...now, model }))
  return refusal
}

/** Keep a key the owner pasted, after a model answers with it. */
export async function saveKey(pasted: string): Promise<string | undefined> {
  const key = pasted.trim()
  const provider = providerFromApiKeyPrefix(key)
  if (!isKeyProvider(provider)) {
    return 'This does not look like a key from OpenRouter, OpenAI or Anthropic. Copy it again from their site.'
  }
  let model = modelsOf(provider)[0]?.id
  if (model === undefined) throw new Error(`No model is known for ${provider}.`)
  let refusal = await refusalOf(model, key)
  if (refusal === NO_CREDIT && provider === 'openrouter') {
    model = OPENROUTER_FREE
    refusal = await refusalOf(model, key)
  }
  if (refusal !== undefined) return refusal
  loginWithApiKey(key, KEY_STORE, { provider, overwrite: true })
  process.env[KEY_VARIABLES[provider]] = key
  state.keyRead = true
  await choice.update((now) => ({ ...now, model }))
  return undefined
}

/** Ends a sign-in that is waiting for the owner. */
export function stopChatGptSignIn(): void {
  state.signIn?.stop.abort()
  delete state.signIn
}

/**
 * Starts a sign-in to ChatGPT and resolves when there is a code to show, or a reason there is none.
 * The rest happens on OpenAI's page; the screen learns the end of it from `modelView`.
 */
export async function startChatGptSignIn(): Promise<void> {
  stopChatGptSignIn()
  const stop = new AbortController()
  const signIn: SignIn = { stop }
  state.signIn = signIn
  const method = CODEX_PROVIDER.methods.find((one) => one.type === 'oauth')
  if (method === undefined) throw new Error('This version of LoopZero has no ChatGPT sign-in.')
  await new Promise<void>((shown) => {
    loginWithDevice(
      CODEX_PROVIDER,
      method,
      CHATGPT_STORE,
      {
        onPrompt: ({ userCode, verificationUri }) => {
          signIn.code = { url: verificationUri, userCode }
          shown()
        },
      },
      {
        env: process.env,
        deps: { fetch: (input, init) => fetch(input, { ...init, signal: stop.signal }) },
      },
    )
      .then(async () => {
        await choice.update((now) => ({ ...now, model: CHATGPT_DEFAULT }))
        if (state.signIn === signIn) delete state.signIn
      })
      .catch((error: unknown) => {
        // A newer sign-in, or the owner, ended this one.
        if (stop.signal.aborted) return
        delete signIn.code
        signIn.problem = error instanceof Error ? error.message : String(error)
      })
      .finally(shown)
  })
}
