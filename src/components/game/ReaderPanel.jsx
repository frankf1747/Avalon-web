import { useState } from 'react'
import { claimNarrator, releaseNarrator } from '../../utils/roomApi'
import { primeSound, soundPrimed, speak } from '../../utils/audio'
import { useT } from '../../i18n'

/* On the narrator screen: what this device does at night, and a sound check.
   Every button here is also the tap that lets the device make sound. */
export default function ReaderPanel({ room, uid }) {
  const t = useT()
  const [primed, setPrimed] = useState(soundPrimed)
  const [failed, setFailed] = useState(false)
  const [err, setErr] = useState('')
  const narrator = room.narrator
  const mine = !!narrator && narrator.uid === uid

  async function soundCheck() {
    primeSound(); setPrimed(true); setFailed(false)
    if (await speak(t('sound.check'), t.lang) === 'blocked') setFailed(true)
  }
  async function claim(mode) {
    primeSound(); setPrimed(true); setErr(''); setFailed(false)
    try {
      if (await claimNarrator(room.id, mode) === 'reading' && await speak(t('sound.check'), t.lang) === 'blocked') setFailed(true)
    } catch (e) { setErr(t.err(e)) }
  }
  async function release() {
    setErr('')
    try { await releaseNarrator(room.id) } catch (e) { setErr(t.err(e)) }
  }

  const choice = 'btn-ghost w-full !py-3'
  return (
    <div>
      <p className="text-lg text-ink/90">{t(mine ? `reader.mine.${narrator.mode}` : `reader.${narrator?.mode || 'host'}`)}</p>
      {mine ? (
        <>
          <p className="mt-1 text-[14px] leading-snug text-inkMuted">{t(`reader.mine.${narrator.mode}Hint`)}</p>
          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            <button className={primed ? choice : 'btn-primary w-full !py-3'} onClick={soundCheck}>🔊 {t(primed ? 'sound.test' : 'sound.turnOn')}</button>
            <button className={choice} onClick={release}>{t(`reader.stop.${narrator.mode}`)}</button>
          </div>
          <p className={`mt-3 text-[13px] leading-snug ${failed ? 'text-evilRed' : 'text-inkMuted'}`}>{t(failed ? 'sound.blocked' : 'sound.language')}</p>
        </>
      ) : !room.players[uid] && narrator?.mode !== 'person' && (
        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          <button className={choice} onClick={() => claim('person')}>{t('home.asPerson')}</button>
          <button className={choice} onClick={() => claim('screen')}>{t('reader.useScreen')}</button>
        </div>
      )}
      {err && <p className="mt-3 text-[14px] text-evilRed">{err}</p>}
    </div>
  )
}
