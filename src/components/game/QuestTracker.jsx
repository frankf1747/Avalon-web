import { QUEST_PLAYER_COUNT, failsRequired } from '../../constants/questConfig'
import { QuestBadge } from './QuestBadge'
import { useT } from '../../i18n'

/* The five quests (team size inside each badge) and, under them, how many
   teams in a row have been rejected: five rejections hands evil the game. */
export function QuestTracker({ room }) {
  const t = useT()
  const playerCount = Object.keys(room.players).length
  const sizes = QUEST_PLAYER_COUNT[playerCount] || QUEST_PLAYER_COUNT[5]
  const current = room.game.currentQuest
  const rejected = room.game.rejectedCount || 0
  return (
    <div className="flex flex-col items-center gap-2">
      <div className="flex items-start justify-center gap-2">
        {sizes.map((n, i) => {
          const q = room.quests[i]
          const state = q?.result || (i === current ? 'current' : 'pending')
          return (
            <div key={i} className="flex w-12 flex-col items-center gap-1">
              <QuestBadge state={state} label={n} />
              <div className={`text-[11px] leading-none ${state === 'current' ? 'text-goldBright' : 'text-inkMuted'}`}>
                {failsRequired(playerCount, i) === 2 ? t('quest.doubleFail') : ' '}
              </div>
            </div>
          )
        })}
      </div>
      <div className="flex items-center gap-2 text-[12px] text-inkMuted" aria-label={t('common.rejectStreak', { n: rejected })}>
        <span>{t('quest.rejected')}</span>
        <span className="flex gap-1" aria-hidden="true">
          {[0, 1, 2, 3, 4].map(i => (
            <span key={i} className={`h-2 w-2 rounded-full ${i < rejected ? (rejected >= 4 ? 'bg-evilRed' : 'bg-gold') : 'border border-gold/40'}`} />
          ))}
        </span>
        <span className={rejected >= 4 ? 'text-evilRed' : ''}>{rejected}/5</span>
      </div>
    </div>
  )
}
