import { useEffect, useRef, useState } from 'react'

import { wordsOf } from '../lib/files'

/** A microphone left on by mistake stops here. Speech this long is still far from the largest file. */
const LONGEST_MS = 10 * 60_000

/**
 * The microphone, pressed once to talk and once more to finish. What was said goes to `onWords`, so
 * the owner reads it before it is sent.
 */
export function useVoice(handle: string, onWords: (text: string) => void) {
  const [state, setState] = useState<'off' | 'recording' | 'writing'>('off')
  const [problem, setProblem] = useState<string>()
  const recorder = useRef<MediaRecorder>(undefined)
  const gone = useRef(false)

  useEffect(() => {
    gone.current = false
    return () => {
      gone.current = true
      if (recorder.current?.state === 'recording') recorder.current.stop()
    }
  }, [])

  async function start() {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    const release = () => {
      for (const track of stream.getTracks()) track.stop()
    }
    if (gone.current) {
      release()
      return
    }
    const parts: Blob[] = []
    const made = new MediaRecorder(stream)
    const limit = setTimeout(() => made.stop(), LONGEST_MS)
    made.ondataavailable = ({ data }) => parts.push(data)
    made.onstop = () => {
      clearTimeout(limit)
      release()
      if (gone.current) return
      setState('writing')
      wordsOf(handle, new Blob(parts, { type: made.mimeType }))
        .then(onWords, fail)
        .finally(() => setState('off'))
    }
    recorder.current = made
    made.start()
    setState('recording')
  }

  function fail(error: unknown) {
    const isRefused = error instanceof DOMException && error.name === 'NotAllowedError'
    if (isRefused) setProblem('The browser did not let LoopBot use the microphone.')
    else setProblem(error instanceof Error ? error.message : String(error))
  }

  return {
    state,
    problem,
    press() {
      setProblem(undefined)
      if (state === 'recording') recorder.current?.stop()
      else if (state === 'off') start().catch(fail)
    },
  }
}

/** Browsers hide the microphone from a page that is neither HTTPS nor on this machine. */
export const hasMicrophone = (): boolean =>
  typeof MediaRecorder !== 'undefined' && window.isSecureContext
