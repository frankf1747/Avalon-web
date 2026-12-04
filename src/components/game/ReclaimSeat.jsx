import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useT } from '../../i18n'
import { reclaimSeat } from '../../utils/roomApi'
import { Shell, ActionHint } from '../ui/Layout'
import Avatar from './Avatar'

/* Shown to someone who opens a room whose game has already started but who has
   no seat on this browser: usually a player who dropped out and came back on a
   new browser or phone. They pick their own seat and take it back, role and all.
   Bots are left out; the host's phone plays them. */
export default function ReclaimSeat({ room }) {
  const t = useT()
  const nav = useNavigate()
  const [picked, setPicked] = useState(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState(null)

  const seats = Object.entries(room.players || {})
    .filter(([, p]) => !p.isBot)
    .map(([uid, p]) => ({ uid, ...p }))
    .sort((a, b) => a.order - b.order)
  const pickedName = seats.find(s => s.uid === picked)?.name

  async function handleClaim() {
    if (!picked) return
    setBusy(true); setErr(null)
    try {
      await reclaimSeat(room.id, picked)
      // The room listener re-renders straight into the game once the seat is ours.
    } catch (e) { setErr(t.err(e)); setBusy(false) }
  }

  return (
    <Shell
      title={t('reclaim.title')}
      back={() => nav('/play')}
      footer={<>
        <button className="btn-primary" disabled={!picked || busy} onClick={handleClaim}>
          {pickedName ? t('reclaim.btn', { name: pickedName }) : t('reclaim.pickFirst')}
        </button>
        {err
          ? <ActionHint tone="error">{err}</ActionHint>
          : <ActionHint>{t('reclaim.hint')}</ActionHint>}
      </>}
    >
      <p className="text-center text-inkMuted text-sm leading-relaxed mb-5">{t('reclaim.body')}</p>
      <ul className="flex flex-col gap-2">
        {seats.map(p => {
          const chosen = picked === p.uid
          return (
            <li key={p.uid}>
              <button
                type="button"
                aria-pressed={chosen}
                disabled={busy}
                onClick={() => setPicked(p.uid)}
                className={`flex w-full items-center gap-3 rounded-lg border px-3 py-3 text-left transition active:scale-[0.99]
                  ${chosen ? 'border-goldBright bg-gold/15' : 'border-gold/30 bg-black/25'}`}
              >
                <Avatar player={p} className="h-10 w-10 text-base" />
                <span className="flex-1 text-[15px]">{p.name}</span>
                {p.isHost && <span className="text-[11px] tracking-widest text-gold/70">{t('lobby.host')}</span>}
              </button>
            </li>
          )
        })}
      </ul>
    </Shell>
  )
}
