/** What a bot answers when it has nothing to say. The scheduler asks for this word. */
export const SILENT = '[SILENT]'

/**
 * Who started a turn, when it was not the owner. A routine and a teammate write into the same
 * conversation as the owner, so the message itself says where it came from.
 */
export interface Origin {
  /**
   * `task` is work from the board, and `report` tells a bot how the work it gave away ended.
   * `owner` is the owner writing in the chat app `name`.
   */
  kind: 'routine' | 'bot' | 'room' | 'task' | 'report' | 'owner'
  name: string
  /** Names the turn, for one a restart may ask again. */
  turn?: string
  /** What the owner reads in place of the message, which is written for the bot. */
  about?: string
}

const MARK =
  /^<started-by kind="(routine|bot|room|task|report|owner)" name="([^"\n]*)"(?: turn="([^"\n]*)")?(?: about="([^"\n]*)")? \/>\n/

const attribute = (name: string, value: string | undefined) =>
  value === undefined ? '' : ` ${name}="${value.replace(/["\n]/g, "'")}"`

export function markOrigin({ kind, name, turn, about }: Origin, text: string): string {
  return `<started-by kind="${kind}"${attribute('name', name)}${attribute('turn', turn)}${attribute('about', about)} />\n${text}`
}

export function readOrigin(text: string): { origin?: Origin; text: string } {
  const found = MARK.exec(text)
  if (found === null) return { text }
  const [mark, kind, name, turn, about] = found
  return {
    origin: {
      kind: kind as Origin['kind'],
      name: name ?? '',
      ...(turn === undefined ? {} : { turn }),
      ...(about === undefined ? {} : { about }),
    },
    text: text.slice(mark.length),
  }
}
