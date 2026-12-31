import { NavRail } from 'loopzero-ui'
import {
  AppWindow,
  Bot,
  CalendarDays,
  Files,
  Gauge,
  LayoutDashboard,
  LayoutGrid,
  ListChecks,
  type LucideIcon,
  Settings2,
  Workflow,
} from 'lucide-react'

import type { Place } from '../lib/address'

const MENU: { place: Place; label: string; icon: LucideIcon }[] = [
  { place: 'bots', label: 'Bots', icon: Bot },
  { place: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { place: 'tasks', label: 'Tasks', icon: ListChecks },
  { place: 'schedule', label: 'Schedule', icon: CalendarDays },
  { place: 'flows', label: 'Flows', icon: Workflow },
  { place: 'studio', label: 'Studio', icon: AppWindow },
  { place: 'files', label: 'Files', icon: Files },
  { place: 'usage', label: 'Usage', icon: Gauge },
  { place: 'gallery', label: 'Gallery', icon: LayoutGrid },
]

/** On a phone the bar scrolls sideways, and the names stay whole. */
const ITEM = 'max-md:w-auto! max-md:min-w-16! max-md:flex-none!'

/** The menu of the app: a column beside the window, or a bar under it on a phone. */
export function Places({
  place,
  waiting,
  hidden,
  onGo,
  onSettings,
}: {
  place: Place
  /** How many bots need the owner. */
  waiting: number
  /** On: a phone shows a conversation, which needs the room. */
  hidden: boolean
  onGo: (place: Place) => void
  onSettings: () => void
}) {
  const here = place === 'room' ? 'bots' : place
  return (
    <NavRail
      aria-label="Places"
      orientation="responsive"
      className={`max-md:order-last max-md:overflow-x-auto ${hidden ? 'max-md:hidden' : ''}`}
    >
      {MENU.map(({ place: one, label, icon }) => (
        <NavRail.Item
          key={one}
          className={ITEM}
          icon={icon}
          active={one === here}
          {...(one === 'bots'
            ? { count: waiting, countLabel: `${waiting} with something for you` }
            : {})}
          onClick={() => onGo(one)}
        >
          {label}
        </NavRail.Item>
      ))}
      <NavRail.Spacer />
      <NavRail.Item icon={Settings2} className={ITEM} onClick={onSettings}>
        Settings
      </NavRail.Item>
    </NavRail>
  )
}
