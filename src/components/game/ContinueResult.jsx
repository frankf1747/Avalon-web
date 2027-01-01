import { useEffect, useRef, useState } from 'react'
import { advanceResultPhaseFromRoom } from '../../utils/roomApi'
import { controllerLabel, controllerUid } from '../../utils/narrator'
import { ActionHint } from '../ui/Layout'
import { useT } from '../../i18n'
import TakeOver from './TakeOver'

const AUTO_SECONDS = 4

/* Under a team vote or quest result: Continue for whoever runs the game, a
   waiting line for everyone else. Online games move on from a quest result by
   themselves. */
export default function ContinueResult({ room, me }) {
  const t = useT()
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [left, setLeft] = useState(AUTO_SECONDS)
  const sent = useRef(false)
  const controls = !!me?.uid && me.uid === controllerUid(room)
  const auto = room.phase === 'missionResult' && room.config.playMode === 'online'
  const who = controllerLabel(room, t)

  async function go() {
    if (sent.current) return
    sent.current = true
    setBusy(true); setErr('')
    try { await advanceResultPhaseFromRoom(room) }
    catch (e) { sent.current = false; setErr(t.err(e, 'common.continueFailed')) }
    finally { setBusy(false) }
  }

  useEffect(() => {
    if (!auto || err) return
    if (left <= 0) { if (controls) go(); return }
    const id = setTimeout(() => setLeft(l => l - 1), 1000)
    return () => clearTimeout(id)
  }, [auto, controls, left, err])

  if (!controls) {
    return <>
      <ActionHint>{t(auto ? 'mission.waitAuto' : 'common.waitHostContinue', { who })}</ActionHint>
      <TakeOverIfPerson room={room} me={me} />
    </>
  }
  if (auto && !err) return <ActionHint>{t('mission.autoContinue')}{left > 0 ? ` · ${left}s` : ''}</ActionHint>
  return <>
    <button className="btn-primary w-full py-3.5 text-base" disabled={busy} onClick={go}>
      {busy ? t('common.advancing') : t('common.continue')}
    </button>
    {err && <ActionHint tone="error">{err}</ActionHint>}
  </>
}

// An iPad only reads the night, so there is nothing to take back from it here.
export function TakeOverIfPerson({ room, me }) {
  return room.narrator?.mode === 'person' ? <TakeOver room={room} me={me} /> : null
}
