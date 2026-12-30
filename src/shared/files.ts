/** A file the owner gave a bot, as the message that came with it names it. */
export interface AttachedFile {
  /** Unique among the files of the bot. */
  name: string
  type: string
}

const MARK = /^<attached name="([^"\n]+)" type="([^"\n]+)" \/>$/gm

/** The message with its files named at the end, which is how the bot learns their names. */
export function withFiles(text: string, files: readonly AttachedFile[]): string {
  const marks = files.map(({ name, type }) => `<attached name="${name}" type="${type}" />`)
  return [text.trim(), ...marks].filter((line) => line !== '').join('\n')
}

/** The two halves of what `withFiles` made. */
export function splitFiles(message: string): { text: string; files: AttachedFile[] } {
  const files = [...message.matchAll(MARK)].flatMap(([, name, type]) =>
    name === undefined || type === undefined ? [] : [{ name, type }],
  )
  return { text: message.replace(MARK, '').trim(), files }
}

/** The largest file a bot takes, which is also the most the server reads of one. */
export const MAX_FILE_BYTES = 10 * 1024 * 1024

/** How the answer of `give_file` starts when the owner has the file. */
export const GIVEN = 'Given:'

/** The tools that open a file the owner sent. */
export const FILE_TOOLS: readonly string[] = [
  'read_file',
  'read_pdf',
  'extract_document',
  'view_image',
]
