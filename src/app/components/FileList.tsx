import { FileText, Image } from 'lucide-react'

import type { FileView } from '../../shared/bots'
import { addressOf } from '../lib/files'
import { shortTime } from '../lib/time'

const size = new Intl.NumberFormat('en', {
  style: 'unit',
  unit: 'kilobyte',
  maximumFractionDigits: 0,
})

/** Files to open or download. With `whoOf`, each says whose folder it is in. */
export function FileList({
  files,
  whoOf,
}: {
  files: readonly FileView[]
  whoOf?: (handle: string) => string
}) {
  return (
    <ul className="grid gap-1">
      {files.map(({ handle, name, bytes, changedAt }) => {
        const Icon = /\.(png|jpe?g|gif|webp)$/i.test(name) ? Image : FileText
        return (
          <li key={`${handle}/${name}`}>
            <a
              href={addressOf(handle, name)}
              target="_blank"
              rel="noreferrer"
              className="flex min-w-0 items-center gap-3 rounded-md px-3 py-2 text-body-md hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Icon aria-hidden="true" className="size-5 shrink-0 text-muted-foreground" />
              <span className="min-w-0 flex-1">
                <span title={name} className="block truncate">
                  {name}
                </span>
                <span className="flex gap-3 text-muted-foreground text-sm">
                  {whoOf === undefined ? null : <span className="truncate">{whoOf(handle)}</span>}
                  <span className="shrink-0">{size.format(Math.max(1, bytes / 1024))}</span>
                </span>
              </span>
              <time dateTime={changedAt} className="shrink-0 text-muted-foreground text-sm">
                {shortTime(changedAt)}
              </time>
            </a>
          </li>
        )
      })}
    </ul>
  )
}
