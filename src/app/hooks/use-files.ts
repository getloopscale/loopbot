import { useState } from 'react'

import { type AttachedFile, MAX_FILE_BYTES } from '../../shared/files'
import { upload } from '../lib/files'

/** The files that go with the next message. Each is on the server before it shows here. */
export function useFiles(handle: string) {
  const [waiting, setWaiting] = useState<AttachedFile[]>([])
  const [problem, setProblem] = useState<string>()
  const [busy, setBusy] = useState(false)

  async function add(files: readonly File[]) {
    setProblem(undefined)
    setBusy(true)
    try {
      for (const file of files) {
        if (file.size > MAX_FILE_BYTES) {
          throw new Error(`${file.name} is larger than ${MAX_FILE_BYTES / 1024 / 1024} MB.`)
        }
        const kept = await upload(handle, file)
        setWaiting((now) => [...now, kept])
      }
    } catch (error) {
      setProblem(error instanceof Error ? error.message : String(error))
    } finally {
      setBusy(false)
    }
  }

  return {
    waiting,
    problem,
    busy,
    add,
    remove: (name: string) => setWaiting((now) => now.filter((one) => one.name !== name)),
    clear: () => setWaiting([]),
  }
}
