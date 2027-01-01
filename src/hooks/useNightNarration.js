import { useEffect, useMemo, useState } from 'react'
import { buildNightSteps } from '../constants/nightScript'
import { advanceNight } from '../utils/roomApi'
import { speak, stopSpeaking, primeSound, chime } from '../utils/audio'
import { useWakeLock } from './useWakeLock'

/* Runs the night on the one device that reads it: say the line, wait its
   countdown, move the room on. While paused, self-read or blocked, the night
   holds on the current line. */
export function useNightNarration(room, active, t) {
  const steps = useMemo(
    () => buildNightSteps(room.config.roles, room.config.playMode || 'local', t),
    [room.config.playMode, room.config.roles, t]
  )
  const idx = Math.min(room.game?.nightStepIndex ?? 0, steps.length - 1)
  const step = steps[idx]

  const [paused, setPaused] = useState(false)
  const [selfRead, setSelfRead] = useState(false)
  const [blocked, setBlocked] = useState(false)
  const [take, setTake] = useState(0) // bump to read the line again
  // Tied to its line, so a finished countdown can't carry over to the next one.
  const [timer, setTimer] = useState(null) // { idx, left }
  const left = timer?.idx === idx ? timer.left : null

  useWakeLock(active)

  useEffect(() => {
    setTimer(null)
    setBlocked(false)
    if (!active || paused || selfRead) return
    let live = true
    chime()
    speak(step.text, t.lang).then((result) => {
      if (!live) return
      if (result === 'done') setTimer({ idx, left: step.countdown })
      else setBlocked(true)
    })
    return () => { live = false; stopSpeaking() }
  }, [active, idx, step.text, step.countdown, t.lang, paused, selfRead, take])

  const next = () => advanceNight(room.id, idx, steps.length)

  useEffect(() => {
    if (!active || left === null) return
    let live = true
    const id = setTimeout(() => {
      if (left > 0) setTimer({ idx, left: left - 1 })
      else next().catch((e) => {
        console.warn('night advance failed, retrying', e)
        if (live) setTimer({ idx, left: 2 })
      })
    }, left > 0 ? 1000 : 0)
    return () => { live = false; clearTimeout(id) }
  }, [active, left, idx])

  return {
    steps, idx, step, left, paused, selfRead, blocked,
    next: () => next().catch(e => console.warn('night advance failed', e)),
    togglePause: () => setPaused(p => !p),
    toggleSelfRead: () => { primeSound(); setPaused(false); setSelfRead(s => !s) },
    repeat: () => { primeSound(); setPaused(false); setTake(n => n + 1) },
  }
}
