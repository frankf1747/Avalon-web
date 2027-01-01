import { useState } from 'react'
import { releaseNarrator } from '../../utils/roomApi'
import { hasPersonNarrator } from '../../utils/narrator'
import { primeSound } from '../../utils/audio'
import { useT } from '../../i18n'

/* The host's way out when the narrator leaves or the iPad dies: two taps and
   this phone runs the game again. Renders nothing for anyone else. */
export default function TakeOver({ room, me }) {
  const t = useT()
  const [armed, setArmed] = useState(false)
  const [err, setErr] = useState('')
  if (!room.narrator || me?.uid !== room.hostUid) return null

  async function handle() {
    if (!armed) {
      setArmed(true)
      setTimeout(() => setArmed(false), 4000)
      return
    }
    primeSound() // this phone may start reading straight away
    try { await releaseNarrator(room.id) } catch (e) { setErr(t.err(e)) }
  }
  const person = hasPersonNarrator(room)
  return (
    <div className="text-center">
      <button type="button" onClick={handle} className={`min-h-[44px] px-3 text-[13px] underline underline-offset-4 ${armed ? 'text-evilRed decoration-evilRed/50' : 'text-inkMuted decoration-gold/30'}`}>
        {armed ? t('takeover.confirm') : t(person ? 'takeover.person' : 'takeover.screen')}
      </button>
      {err && <p className="text-[13px] text-evilRed">{err}</p>}
    </div>
  )
}
