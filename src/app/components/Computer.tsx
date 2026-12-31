import { Button, Switch } from 'loopzero-ui'
import { useId } from 'react'

import type { BrowserRules } from '../../shared/bots'
import { useSend } from '../hooks/use-send'
import { LiveBrowser } from './LiveBrowser'
import { Problem } from './Problem'

/** The browser of a bot: the owner watches it work, and takes it over for a login or a captcha. */
export function Computer({
  name,
  on,
  path,
  rules,
  onChange,
  onRule,
}: {
  name: string
  on: boolean
  path: string
  rules: BrowserRules
  onChange: (on: boolean) => Promise<void>
  onRule: (what: string, allow: boolean) => Promise<void>
}) {
  const id = useId()
  const { busy, error, run } = useSend()
  return (
    <section aria-label="Browser" className="relative grid gap-4 border-border border-t pt-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <label htmlFor={id} className="font-medium">
            Browser
          </label>
          <p className="text-muted-foreground text-sm">
            For sites that only work in a browser. What a page sends waits for your yes, and you can
            take the browser over at any time.
          </p>
        </div>
        <Switch
          id={id}
          checked={on}
          disabled={busy}
          onCheckedChange={(next) => void run(() => onChange(next))}
        />
      </div>
      <Problem>{error}</Problem>
      {on ? <LiveBrowser name={name} path={path} /> : null}
      <RuleList
        title="Goes out without asking"
        items={rules.allowed.map((what) => ({ what }))}
        action="Ask me again"
        onAct={(what) => onRule(what, false)}
      />
      <RuleList
        title="Stopped: pages tried this by themselves"
        items={rules.stopped}
        action="Always allow"
        onAct={(what) => onRule(what, true)}
      />
    </section>
  )
}

function RuleList({
  title,
  items,
  action,
  onAct,
}: {
  title: string
  items: readonly { what: string; times?: number }[]
  action: string
  onAct: (what: string) => Promise<void>
}) {
  const { busy, error, run } = useSend()
  if (items.length === 0) return null
  return (
    <details className="text-sm">
      <summary className="cursor-pointer text-muted-foreground">
        {title} ({items.length})
      </summary>
      <ul className="mt-2 grid gap-2">
        {items.map(({ what, times }) => (
          <li key={what} className="flex items-center justify-between gap-4">
            <span className="min-w-0 break-all font-mono text-xs">
              {what}
              {times === undefined || times === 1 ? '' : ` ×${times}`}
            </span>
            <Button
              size="sm"
              variant="secondary"
              disabled={busy}
              aria-label={`${action}: ${what}`}
              onClick={() => void run(() => onAct(what))}
            >
              {action}
            </Button>
          </li>
        ))}
      </ul>
      <Problem>{error}</Problem>
    </details>
  )
}
