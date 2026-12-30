import type { BackupView } from '../../shared/bots'

/** When the server last kept a copy of everything, or why it could not. */
export function LastBackup({ day, problem }: BackupView) {
  return (
    <p role={problem === undefined ? undefined : 'alert'} className="text-muted-foreground text-sm">
      {day === undefined ? 'No backup yet.' : `Last backup: ${day}.`}
      {problem === undefined ? '' : ` The one of today failed: ${problem}`}
    </p>
  )
}
