import { useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import { castMissionVote } from '../utils/roomApi'
import { Shell, TurnBanner, ActionHint } from '../components/ui/Layout'
import PlayerChips from '../components/game/PlayerChips'
import { QuestTracker } from '../components/game/QuestTracker'
import { ROLES } from '../constants/roles'
import { failsRequired } from '../constants/questConfig'
import VoteCard from '../components/game/VoteCard'
import ResultCardSpread from '../components/game/ResultCardSpread'
import ContinueResult from '../components/game/ContinueResult'
import { useT } from '../i18n'

export default function Mission({ room, me, secret }) {
  const t = useT()
  const [voteError, setVoteError] = useState('')
  const [sending, setSending] = useState(false)
  const qi = room.game.currentQuest
  const quest = room.quests[qi]
  const team = quest.team
  const onTeam = team.includes(me?.uid)
  const votes = quest.missionVotes || {}
  const myVote = votes[me?.uid]
  const submitted = Object.keys(votes).length
  const isEvil = secret && ROLES[secret.role]?.side === 'evil'
  const isResultPhase = room.phase === 'missionResult'
  const failCount = Object.values(votes).filter(v => v === 'fail').length
  const successCount = Object.values(votes).filter(v => v === 'success').length
  const failThreshold = failsRequired(Object.keys(room.players).length, qi)
  const missionPassed = failCount < failThreshold

  const players = useMemo(
    () => Object.entries(room.players).map(([uid, p]) => ({ uid, ...p })).sort((a, b) => a.order - b.order),
    [room.players]
  )

  async function vote(v) {
    if (!onTeam || myVote) return
    if (v === 'fail' && !isEvil) return
    if (sending) return
    setVoteError('')
    setSending(true)
    try {
      await castMissionVote(room.id, v)
    } catch (e) {
      setVoteError(t.err(e, 'common.voteFailed'))
    } finally {
      setSending(false)
    }
  }

  const teamPlayers = team.map(uid => ({ uid, ...room.players[uid] })).filter(p => p.name)
  const waitingFor = teamPlayers.filter(p => !votes[p.uid]).map(p => p.name)
  const rule = failThreshold === 2 ? t('mission.doubleRule') : t('mission.singleRule')

  const banner = isResultPhase
    ? { title: missionPassed ? t('mission.success') : t('mission.fail'), detail: rule, active: true, tone: missionPassed ? 'good' : 'evil' }
    : onTeam && !myVote
      ? { title: t('mission.yourCard'), detail: isEvil ? t('mission.yourCardEvil') : t('mission.goodOnly'), active: true }
      : onTeam
        ? { title: t('mission.cardPlayed'), detail: waitingFor.length ? t('vote.waitingFor', { names: waitingFor.join(', ') }) : '' }
        : { title: t('mission.underway'), detail: t('mission.silence') }

  const footer = isResultPhase && <ContinueResult room={room} me={me} />

  return (
    <Shell title={t('mission.title', { n: qi + 1 })} footer={footer}>
      <QuestTracker room={room} />
      <div className="mt-4"><TurnBanner {...banner} /></div>

      <div className="flex flex-1 flex-col items-center gap-6 pt-5">
        {isResultPhase ? (
          <motion.div className="w-full max-w-md space-y-5"
            initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, ease: 'easeOut' }}>
            <ResultCardSpread image="/mission_success.png" label={t('mission.successCards')} count={successCount} />
            <ResultCardSpread image="/mission_fail.png" label={t('mission.failCards')} count={failCount} />
          </motion.div>
        ) : onTeam && !myVote ? (
          <>
            <div className="grid w-full max-w-sm grid-cols-2 gap-4">
              <VoteCard image="/mission_success.png" label={t('mission.successLabel')} hint={t('mission.successHint')}
                accentClass="border-goodGreen/70" disabled={sending} onClick={() => vote('success')} />
              <VoteCard image="/mission_fail.png" label={t('mission.failLabel')} hint={isEvil ? t('mission.failHint') : t('mission.failHintGood')}
                accentClass="border-evilRed/70" disabled={!isEvil || sending} onClick={() => vote('fail')} />
            </div>
            {failThreshold === 2 && <ActionHint>{t('mission.doubleNote')}</ActionHint>}
          </>
        ) : null}
        {sending && <ActionHint>{t('vote.sending')}</ActionHint>}
        {!!voteError && <ActionHint tone="error">{voteError}</ActionHint>}

        {!isResultPhase && (
          <section className="w-full">
            <h2 className="mb-2 text-center text-[13px] text-inkMuted">{t('mission.progress', { n: submitted, total: team.length })}</h2>
            <PlayerChips players={teamPlayers} doneUids={Object.keys(votes)} meUid={me?.uid} />
          </section>
        )}
      </div>
    </Shell>
  )
}
