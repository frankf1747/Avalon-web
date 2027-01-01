import { useMemo } from 'react'
import { ROLES } from '../constants/roles'
import { resetToLobby, leaveRoom, setEndRevealOpen } from '../utils/roomApi'
import { Shell, Flourish, ActionHint } from '../components/ui/Layout'
import { QuestBadge } from '../components/game/QuestBadge'
import { TakeOverIfPerson } from '../components/game/ContinueResult'
import { controllerLabel, controllerUid } from '../utils/narrator'
import { useT } from '../i18n'
import Avatar from '../components/game/Avatar'

export default function End({ room, me, onLeave }) {
  const t = useT()
  const canControl = me?.uid === controllerUid(room)
  const who = controllerLabel(room, t)
  const winner = room.game.winner
  const players = useMemo(
    () => Object.entries(room.players).map(([uid, p]) => ({ uid, ...p })).sort((a, b) => a.order - b.order),
    [room.players]
  )
  const title = winner === 'good' ? t('end.goodWins') : t('end.evilWins')
  const color = winner === 'good' ? 'text-goodGreen' : 'text-evilRed'
  const revealOpen = !!room.game.endRevealOpen

  async function handleLeave() { await leaveRoom(room.id); onLeave() }

  return (
    <Shell title={t('end.title')} back={handleLeave} footer={canControl
      ? <button className="btn-primary w-full py-3.5 text-base" onClick={() => resetToLobby(room.id)}>{t('end.again')}</button>
      : <><ActionHint>{t('end.waitAgain', { who })}</ActionHint><TakeOverIfPerson room={room} me={me} /></>}>
      <div className="text-center my-6">
        <div className={`font-display text-4xl tracking-[0.4em] ${color}`}>{title}</div>
      </div>
      <Flourish />

      <div className="mt-5 mb-2 flex items-center justify-between gap-3">
        <div className="text-xs tracking-[0.3em] text-gold/80">{t('end.reveal')}</div>
        {canControl && !revealOpen && (
          <button className="btn-ghost !px-4 !py-2" onClick={() => setEndRevealOpen(room.id, true)}>
            {t('end.revealBtn')}
          </button>
        )}
      </div>
      {revealOpen ? (
        <div className="grid grid-cols-2 gap-2">
          {players.map(p => {
            const rid = room.assignment?.[p.uid]
            const role = rid ? ROLES[rid] : null
            return (
              <div key={p.uid} className="card-themed flex items-center gap-2 !p-2.5">
                <Avatar player={p} className="h-9 w-9 text-sm" />
                <div className="flex-1 min-w-0">
                  <div className="text-sm truncate">{p.name}</div>
                  {role && (
                    <div className={`text-[11px] ${role.side === 'evil' ? 'text-evilRed' : 'text-goodGreen'}`}>
                      {t(`role.${rid}`)}
                    </div>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      ) : (
        <div className="card-themed !p-4 text-center text-sm text-inkMuted">
          {canControl ? t('end.hostHint') : t('end.waitReveal', { who })}
        </div>
      )}

      <div className="mt-6 text-xs tracking-[0.3em] text-gold/80">{t('end.review')}</div>
      <div className="flex gap-2 mt-2 items-center justify-center">
        {room.quests.map((q, i) => (
          <div key={i} className="flex flex-col items-center gap-1 flex-1">
            <QuestBadge state={q.result || 'pending'} label={i + 1} size="sm" />
          </div>
        ))}
      </div>

    </Shell>
  )
}
