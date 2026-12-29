import { defineDaemon } from 'loopzero/server/daemon'

import { resumeTasks } from '../bots/tasks.js'

/** Goes on with the tasks that were open when the app closed. */
export default defineDaemon('tasks', { start: () => resumeTasks() })
