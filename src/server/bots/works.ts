import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

import {
  type AppArtifact,
  type Artifact,
  type ArtifactStore,
  createSqliteArtifactStore,
  defineArtifactTool,
} from 'loopzero-plugin-canvas'
import { tool } from 'loopzero/server/define'
import { z } from 'zod'

import type { MadeAppDetails, MadeApp } from '../../shared/bots.js'
import { BUILT, SHOWN } from '../../shared/works.js'
import { DATA_DIR } from './store.js'

/** What the bots make to be looked at and used: apps, and the cards of the dashboard. */

mkdirSync(DATA_DIR, { recursive: true })
const db = new DatabaseSync(join(DATA_DIR, 'works.db'))
/** Every version of every app. `sessionId` of a version is the handle of the bot that made it. */
const apps = createSqliteArtifactStore({ db, table: 'apps' })
/** The cards of the dashboard. A card made again takes the place of the one before. */
export const cards = createSqliteArtifactStore({ db, table: 'cards' })
db.exec('CREATE TABLE IF NOT EXISTS app_data (id TEXT PRIMARY KEY, value TEXT NOT NULL)')

/** How much an app may keep. */
const MAX_DATA_BYTES = 256 * 1024
/** How many apps and cards there can be. */
const MOST = 60

const ID = /^[a-z0-9][a-z0-9-]{0,59}$/
/** The id is part of an address and of what every bot is told. */
function checkId(id: string): void {
  if (!ID.test(id)) {
    throw new Error('The id takes small letters, numbers and hyphens, up to 60, such as "to-do".')
  }
}

async function checkRoom(store: ArtifactStore, id: string): Promise<void> {
  if ((await store.get(id)) !== null) return
  if ((await store.list({ limit: MOST })).length >= MOST) {
    throw new Error(`There are ${MOST} already. The owner has to delete one first.`)
  }
}

const isApp = (artifact: Artifact | null): artifact is AppArtifact => artifact?.kind === 'app'

/** The tools of the bot `handle` that make apps and cards. */
export function workToolsOf(handle: string) {
  const build = defineArtifactTool({
    name: 'build_app',
    description:
      'Make an app the owner opens in the App studio and uses by hand, such as a list, a form, a calculator or a small game, or make a new version of one. Send the whole page each time, as one HTML document with its style and script inside. The page has no network and no library from outside, and localStorage does not work. To keep data use `await app.load()`, which gives what was saved last or null, and `await app.save(value)`, which takes any JSON value. It has to work on a phone, in light and in dark. The same id makes a new version and keeps the data.',
    allowedKinds: ['app'],
    store: apps,
    onPublish: async (artifact) => {
      checkId(artifact.id)
      await checkRoom(apps, artifact.id)
      return await apps.insert({ ...artifact, createdAt: new Date().toISOString() })
    },
  })
  const show = defineArtifactTool({
    name: 'show_on_dashboard',
    description:
      'Put a card on the dashboard of the owner, or renew one: a number (metric), a chart, a table, a list or a short text. Use it when they want to keep an eye on something. The same id takes the place of the card before, so a routine renews its card with the same id. Only numbers you know, never an example.',
    allowedKinds: ['metric', 'chart', 'table', 'list', 'markdown'],
    store: cards,
    onPublish: async (artifact) => {
      checkId(artifact.id)
      await checkRoom(cards, artifact.id)
      const before = await cards.getVersions(artifact.id)
      const made = await cards.insert({ ...artifact, createdAt: new Date().toISOString() })
      // Only once the new one is there.
      for (const { version } of before) await cards.delete(artifact.id, version)
      return made
    },
  })
  return [
    tool(build.name)
      .describe(build.description)
      .input(build.inputSchema)
      .execute(async (input) => {
        const { artifactId, version } = await build.handler(input, { sessionId: handle })
        return `${BUILT}It is version ${version} of "${artifactId}", in the App studio.`
      })
      .build(),
    tool('read_app')
      .describe('Read the page of an app as it is now, before you change it.')
      .input(z.object({ id: z.string() }))
      .execute(async ({ id }) => {
        const app = await apps.get(id)
        return isApp(app) ? app.html : `There is no app with the id ${id}.`
      })
      .build(),
    tool(show.name)
      .describe(show.description)
      .input(show.inputSchema)
      .execute(async (input) => {
        const { artifactId } = await show.handler(input, { sessionId: handle })
        return `${SHOWN}Its id is "${artifactId}".`
      })
      .build(),
  ]
}

/** What there is already, for a bot to change it instead of making it twice. */
export async function worksInWords(): Promise<string> {
  const [made, shown] = await Promise.all([apps.list(), cards.list()])
  const line = ({ id, title }: Artifact) => `- ${id}: ${title}`
  return [
    ...(made.length === 0 ? [] : ['Apps:', ...made.map(line)]),
    ...(shown.length === 0 ? [] : ['Cards of the dashboard:', ...shown.map(line)]),
  ].join('\n')
}

const viewOf = ({ id, title, version, createdAt, sessionId }: Artifact): MadeApp => ({
  id,
  title,
  version,
  at: new Date(createdAt).toISOString(),
  handle: sessionId ?? '',
})

export async function appsView(): Promise<MadeApp[]> {
  return (await apps.list({ limit: MOST })).map(viewOf)
}

/** One app with its versions, the latest first. */
export async function appDetails(id: string): Promise<MadeAppDetails | undefined> {
  const versions = (await apps.getVersions(id)).reverse().map(viewOf)
  const [latest] = versions
  return latest === undefined ? undefined : { ...latest, versions }
}

export async function findApp(id: string, version?: number): Promise<AppArtifact | undefined> {
  const app = await apps.get(id, version)
  return isApp(app) ? app : undefined
}

/** Make an older version the one in use, as a new version, so that nothing is lost. */
export async function restoreApp(id: string, version: number): Promise<boolean> {
  const old = await findApp(id, version)
  if (old === undefined) return false
  const createdAt = new Date().toISOString()
  await apps.insert({ ...old, version: await apps.nextVersion(id), createdAt })
  return true
}

export async function removeApp(id: string): Promise<void> {
  await apps.delete(id)
  db.prepare('DELETE FROM app_data WHERE id = ?').run(id)
}

/** What an app saved last. `null`: nothing. */
export function readAppData(id: string): unknown {
  const row = db.prepare('SELECT value FROM app_data WHERE id = ?').get(id)
  return typeof row?.value === 'string' ? (JSON.parse(row.value) as unknown) : null
}

/** Keep what an app saves. `false`: it is too much. */
export function writeAppData(id: string, value: unknown): boolean {
  const text = JSON.stringify(value ?? null)
  if (Buffer.byteLength(text) > MAX_DATA_BYTES) return false
  db.prepare(
    'INSERT INTO app_data (id, value) VALUES (?, ?) ON CONFLICT (id) DO UPDATE SET value = excluded.value',
  ).run(id, text)
  return true
}
