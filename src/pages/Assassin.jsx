import { useMemo, useState } from 'react'
import { ROLES } from '../constants/roles'
import { submitAssassin } from '../utils/roomApi'
import { Shell, Flourish, ActionHint } from '../components/ui/Layout'
import { useT } from '../i18n'
import Avatar from '../components/game/Avatar'

export default function Assassin({ room, me, secret }) {
  const t = useT()
  const isAssassin = secret?.role === 'assassin'
  const manualAssassination = (room.quests || []).filter(q => q?.result === 'success').length < 3
  const players = useMemo(
    () => Object.entries(room.players).map(([uid, p]) => ({ uid, ...p })).sort((a, b) => a.order - b.order),
    [room.players]
  )
  const goodCandidates = players.filter(p => {
    const r = room.assignment?.[p.uid]
    return r && ROLES[r].side === 'good'
  })
  const [pick, setPick] = useState(null)

  return (
    <Shell title={t('assassin.title')} footer={isAssassin && (
      <>
        <button className="btn-primary w-full py-3.5 text-base" disabled={!pick} onClick={() => submitAssassin(room.id, pick)}>
          {t('assassin.strike')}
        </button>
        <ActionHint>{pick ? t('assassin.final', { name: room.players[pick]?.name }) : t('assassin.choose')}</ActionHint>
      </>
    )}>
      <Flourish />
      <div className="flex-1 flex flex-col items-center justify-center gap-5">
        <div className="text-6xl animate-flicker">🗡</div>
        <div className="font-display text-xl text-goldBright tracking-[0.3em] text-center">
          {manualAssassination ? (
            <>
              {t('assassin.early1')}
              <br />
              {t('assassin.early2')}
            </>
          ) : (
            <>
              {t('assassin.late1')}
              <br />
              {t('assassin.late2')}
            </>
          )}
        </div>

        {isAssassin ? (
          <>
            <div className="text-xs text-inkMuted tracking-widest">{t('assassin.choose')}</div>
            <div className="w-full flex flex-col gap-2">
              {goodCandidates.map(p => (
                <button key={p.uid}
                  onClick={() => setPick(p.uid)}
                  className={`flex items-center gap-3 px-3 py-3 rounded-lg border ${pick === p.uid ? 'border-evilRed bg-evilRed/15' : 'border-gold/30 bg-black/25'}`}>
                  <Avatar player={p} className="h-10 w-10 text-base" />
                  <div className="flex-1 text-left text-sm">{p.name}</div>
                </button>
              ))}
            </div>
          </>
        ) : (
          <div className="text-inkMuted text-xs tracking-[0.3em]">{t('assassin.waiting')}</div>
        )}
      </div>
    </Shell>
  )
}
