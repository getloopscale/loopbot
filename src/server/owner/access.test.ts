import { mkdtempSync, readdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { expect, it, vi } from 'vitest'

vi.stubEnv('BOTS_DATA_DIR', mkdtempSync(join(tmpdir(), 'loopbot-owner-')))
const { ownerAccess, ownerOf, ownerOnly, signInUrl } = await import('./access.js')

const ticketOf = (url: string) => new URL(url).hash.replace('#ticket=', '')
const spend = (ticket: string) =>
  ownerAccess().handle(
    new Request('http://localhost/api/access/link', {
      method: 'POST',
      body: JSON.stringify({ ticket }),
    }),
  )

it('signs in the first browser that opens a link, and no other', async () => {
  const ticket = ticketOf(signInUrl('https://bots.example.com'))
  const first = await spend(ticket)
  expect(first?.status).toBe(200)
  const cookie = first?.headers.get('set-cookie')?.split(';')[0] ?? ''
  expect(ownerOf(new Request('http://localhost/', { headers: { cookie } }))).toEqual({
    id: 'owner',
  })
  expect((await spend(ticket))?.status).toBe(410)
  expect(ownerOf(new Request('http://localhost/'))).toBeNull()
  expect(ownerOnly({ subject: null })).toMatchObject({ allowed: false })
})

it('leaves open only the routes that need no owner', async () => {
  const root = new URL('../routes/', import.meta.url)
  const files = readdirSync(root, { recursive: true, encoding: 'utf8' }).filter((name) =>
    name.endsWith('.ts'),
  )
  const open: string[] = []
  for (const file of files) {
    const module = (await import(new URL(file, root).href)) as Record<string, { policy?: unknown }>
    for (const [method, route] of Object.entries(module)) {
      if (route.policy === 'public') open.push(`${method} ${file.replaceAll('\\', '/')}`)
      else expect(route.policy, `${method} ${file}`).toBe(ownerOnly)
    }
  }
  expect(open.sort()).toEqual([
    'DELETE access/session.ts',
    'GET access/session.ts',
    'GET connect/[...path].ts',
    'GET health.ts',
    'POST access/link.ts',
    'POST hooks/[id].ts',
  ])
})
