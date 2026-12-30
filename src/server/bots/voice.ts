import {
  type AudioClip,
  createOpenAiCompatibleTranscriber,
  OPENROUTER_BASE_URL,
} from 'loopzero-sdk-tools/voice'

/** The connected accounts that turn speech into text, the first one with a key first. */
function transcriber() {
  const { OPENAI_API_KEY, OPENAI_API_BASE_URL, OPENROUTER_API_KEY } = process.env
  if (OPENAI_API_KEY) {
    return createOpenAiCompatibleTranscriber({
      apiKey: OPENAI_API_KEY,
      baseUrl: OPENAI_API_BASE_URL || 'https://api.openai.com/v1',
      model: 'gpt-4o-mini-transcribe',
    })
  }
  if (OPENROUTER_API_KEY) {
    return createOpenAiCompatibleTranscriber({
      apiKey: OPENROUTER_API_KEY,
      baseUrl: OPENROUTER_BASE_URL,
      model: 'openai/gpt-4o-mini-transcribe',
    })
  }
  return undefined
}

/** Whether a connected account can turn speech into text. */
export const canHear = (): boolean => transcriber() !== undefined

/** What is said in a recording. `undefined`: no connected account can listen. */
export async function wordsIn(clip: AudioClip): Promise<string | undefined> {
  return (await transcriber()?.(clip))?.text
}
