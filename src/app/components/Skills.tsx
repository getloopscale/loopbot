import { Button, SkillCard, SkillEditor } from 'loopzero-ui'
import { useState } from 'react'

import type { SkillView } from '../../shared/bots'

type Call = (target: string, method: string, body?: unknown) => Promise<void>

/** What the bot knows how to do your way. A skill belongs to the team, and each bot has it on or off. */
export function Skills({
  skills,
  path,
  call,
}: {
  skills: readonly SkillView[]
  path: string
  call: Call
}) {
  /** The skill in the form: an id, or `new`. */
  const [editing, setEditing] = useState<string>()
  const open = skills.find((one) => one.id === editing)
  return (
    <section aria-label="Skills" className="grid gap-4 border-border border-t pt-6">
      <div>
        <h3 className="font-medium">Skills</h3>
        <p className="mt-1 text-muted-foreground text-sm">
          How you want a kind of work done. The whole team shares them, and a bot can write one when
          you teach it something.
        </p>
      </div>
      {editing === undefined ? (
        <>
          {skills.map(({ id, name, description, on }) => (
            <div key={id} className="grid justify-items-start gap-1">
              <SkillCard
                className="w-full"
                skill={{
                  id,
                  name,
                  description,
                  source: 'user',
                  state: on ? 'enabled' : 'disabled',
                }}
                onToggle={(_id, next) => call(`${path}/${id}`, 'PATCH', { on: next === 'enabled' })}
              />
              <Button
                size="sm"
                variant="ghost"
                aria-label={`Edit ${name}`}
                onClick={() => setEditing(id)}
              >
                Edit
              </Button>
            </div>
          ))}
          <Button
            size="sm"
            variant="secondary"
            className="justify-self-start"
            onClick={() => setEditing('new')}
          >
            Add a skill
          </Button>
        </>
      ) : (
        <SkillEditor
          key={editing}
          fields={[]}
          {...(open === undefined
            ? {}
            : {
                initial: {
                  id: open.id,
                  name: open.name,
                  description: open.description,
                  instructions: open.instructions,
                },
                onDelete: async () => {
                  await call(`${path}/${open.id}`, 'DELETE')
                  setEditing(undefined)
                },
              })}
          onSave={async ({ name, description, instructions }) => {
            const skill = { name, description, instructions }
            await (open === undefined
              ? call(path, 'POST', skill)
              : call(`${path}/${open.id}`, 'PUT', skill))
            setEditing(undefined)
          }}
          onCancel={() => setEditing(undefined)}
        />
      )}
    </section>
  )
}
