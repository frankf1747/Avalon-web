import { useMemo, useState } from 'react'
import { castApprovalVote, advanceResultPhaseFromRoom } from '../utils/roomApi'
import { Shell, TurnBanner, ActionHint } from '../components/ui/Layout'
import VoteCard from '../components/game/VoteCard'
import ResultCardSpread from '../components/game/ResultCardSpread'
import PlayerChips from '../components/game/PlayerChips'
import { QuestTracker } from '../components/game/QuestTracker'
import { useT } from '../i18n'

export default function Vote({ room, me }) {
  const t = useT()
  const [advancing, setAdvancing] = useState(false)
  const [advanceError, setAdvanceError] = useState('')
  const [voteError, setVoteError] = useState('')
  const [sending, setSending] = useState(null)
  const players = useMemo(
    () => Object.entries(room.players).map(([uid, p]) => ({ uid, ...p })).sort((a, b) => a.order - b.order),
    [room.players]
  )
  const qi = room.game.currentQuest
  const team = room.quests[qi]?.team || []
  const votes = room.quests[qi]?.approveVotes || {}
  const myVote = votes[me?.uid]
  const votedUids = Object.keys(votes)
  const isResultPhase = room.phase === 'voteResult'
  const approveCount = Object.values(votes).filter(v => v === 'approve').length
  const rejectCount = Object.values(votes).filter(v => v === 'reject').length
  const passed = approveCount > rejectCount
  const isHost = me?.uid === room.hostUid
  const leader = players[room.game.currentLeaderIndex]
  const waitingFor = players.filter(p => !votes[p.uid]).map(p => p.name)
  const rejectsLeft = 5 - (room.game.rejectedCount || 0)

  async function vote(v) {
    if (myVote || sending) return
    setVoteError('')
    setSending(v)
    try {
      await castApprovalVote(room.id, v)
    } catch (e) {
      setVoteError(t.err(e, 'common.voteFailed'))
    } finally {
      setSending(null)
    }
  }
  async function continueNext() {
    if (!isHost || !isResultPhase || advancing) return
    setAdvancing(true)
    setAdvanceError('')
    try {
      await advanceResultPhaseFromRoom(room)
    } catch (e) {
      setAdvanceError(t.err(e, 'common.continueFailed'))
    } finally {
      setAdvancing(false)
    }
  }

  const banner = isResultPhase
    ? { title: passed ? t('vote.passed') : t('vote.failed'), detail: t('vote.tally', { a: approveCount, r: rejectCount }), active: true, tone: passed ? 'good' : 'evil' }
    : myVote
      ? { title: t('vote.youVoted', { choice: myVote === 'approve' ? t('vote.approve') : t('vote.reject') }), detail: t('vote.waitingFor', { names: waitingFor.join(', ') }) }
      : { title: t('vote.yourVote'), detail: rejectsLeft <= 1 ? t('vote.lastChance') : t('vote.yourVoteDetail', { leader: leader?.name || '' }), active: true }

  const footer = isResultPhase && (
    isHost ? (
      <>
        <button className="btn-primary w-full py-3.5 text-base" disabled={advancing} onClick={continueNext}>
          {advancing ? t('common.advancing') : t('common.continue')}
        </button>
        {advanceError && <ActionHint tone="error">{advanceError}</ActionHint>}
      </>
    ) : <ActionHint>{t('common.waitHostContinue')}</ActionHint>
  )

  return (
    <Shell title={t('vote.title')} footer={footer}>
      <QuestTracker room={room} />

      <section className="mt-4 text-center">
        <h2 className="text-[13px] text-inkMuted">{t('vote.teamBy', { leader: leader?.name || '' })}</h2>
        <div className="mt-2 flex flex-wrap justify-center gap-2">
          {team.map(uid => (
            <span key={uid} className={`rounded-full border px-3 py-1 text-[15px] ${uid === me?.uid ? 'border-goldBright bg-goldBright/15 text-goldBright' : 'border-gold/50 text-ink'}`}>
              {room.players[uid]?.name}{uid === me?.uid ? ` ${t('lobby.you')}` : ''}
            </span>
          ))}
        </div>
      </section>

      <div className="mt-4"><TurnBanner {...banner} /></div>

      <div className="flex flex-1 flex-col items-center gap-6 pt-5">
        {!isResultPhase && !myVote && (
          <div className="grid w-full max-w-sm grid-cols-2 gap-4">
            <VoteCard image="/nominate_success.png" label={t('vote.approve')} hint={t('vote.approveHint')}
              accentClass="border-goodGreen/70" disabled={!!sending} onClick={() => vote('approve')} />
            <VoteCard image="/nominate_fail.png" label={t('vote.reject')} hint={t('vote.rejectHint')}
              accentClass="border-evilRed/70" disabled={!!sending} onClick={() => vote('reject')} />
          </div>
        )}
        {sending && <ActionHint>{t('vote.sending')}</ActionHint>}
        {!!voteError && <ActionHint tone="error">{voteError}</ActionHint>}

        {isResultPhase ? (
          <div className="w-full max-w-md space-y-5">
            <ResultCardSpread image="/nominate_success.png" label={t('vote.approveCards')} count={approveCount} />
            <ResultCardSpread image="/nominate_fail.png" label={t('vote.rejectCards')} count={rejectCount} />
          </div>
        ) : (
          <section className="w-full">
            <h2 className="mb-2 text-center text-[13px] text-inkMuted">{t('vote.progress', { n: votedUids.length, total: players.length })}</h2>
            <PlayerChips players={players} doneUids={votedUids} meUid={me?.uid} />
          </section>
        )}
      </div>
    </Shell>
  )
}
