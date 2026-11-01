import { useMemo, useState } from 'react'
import { advanceDiscussion, setDraftNomination } from '../utils/roomApi'
import { Shell, TurnBanner, ActionHint } from '../components/ui/Layout'
import RoundTable from '../components/game/RoundTable'
import { useEvents } from '../hooks/useEvents'
import { QuestTracker } from '../components/game/QuestTracker'
import { QUEST_PLAYER_COUNT } from '../constants/questConfig'
import { useT } from '../i18n'

export default function Discuss({ room, me }) {
  const t = useT()
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const events = useEvents(room.id, 6)
  const players = useMemo(
    () => Object.entries(room.players).map(([uid, p]) => ({ uid, ...p })).sort((a, b) => a.order - b.order),
    [room.players]
  )

  const speakerIndex = room.game.currentSpeakerIndex ?? room.game.currentLeaderIndex
  const currentSpeaker = players[speakerIndex]
  const isSpeaker = currentSpeaker?.uid === me?.uid
  const isLeader = room.game.currentLeaderIndex === speakerIndex && currentSpeaker?.uid === me?.uid
  const discussionCount = room.game.discussionCount || 0
  const remaining = Math.max(players.length - discussionCount - 1, 0)
  const qi = room.game.currentQuest
  const need = (QUEST_PLAYER_COUNT[players.length] || QUEST_PLAYER_COUNT[5])[qi]
  const nominatedTeam = room.game.nominatedTeam || []
  const canDraftTeam = isLeader

  async function toggleDraft(uid) {
    if (!canDraftTeam || busy) return
    const next = nominatedTeam.includes(uid)
      ? nominatedTeam.filter((member) => member !== uid)
      : nominatedTeam.length < need
        ? [...nominatedTeam, uid]
        : nominatedTeam
    if (next !== nominatedTeam) {
      try {
        await setDraftNomination(room.id, next)
      } catch (e) {
        setErr(t.err(e, 'discuss.draftFailed'))
      }
    }
  }

  async function next() {
    if (!isSpeaker || busy) return
    if (isLeader && nominatedTeam.length !== need) {
      setErr(t('discuss.needDraft', { n: need }))
      return
    }
    setBusy(true)
    setErr('')
    try {
      await advanceDiscussion(room.id)
    } catch (e) {
      setErr(t.err(e, 'discuss.advanceFailed'))
    } finally {
      setBusy(false)
    }
  }

  const leader = players[room.game.currentLeaderIndex]
  const picked = nominatedTeam.length
  const banner = isLeader
    ? { title: t('discuss.youLead'), detail: t('discuss.youLeadDetail', { need, sel: picked }), active: true }
    : isSpeaker
      ? { title: t('discuss.yourTurn'), detail: t('discuss.yourTurnDetail'), active: true, tone: 'sky' }
      : { title: t('discuss.isSpeaking', { name: currentSpeaker?.name }), detail: t('discuss.leaderWillPick', { name: leader?.name, need }) }

  const footer = isSpeaker && (
    <>
      <button className="btn-primary w-full py-3.5 text-base" disabled={busy || (isLeader && picked !== need)} onClick={next}>
        {busy ? t('common.advancing') : (remaining === 0 ? t('discuss.toNominate') : isLeader ? t('discuss.leaderNext') : t('discuss.next'))}
      </button>
      {err
        ? <ActionHint tone="error">{err}</ActionHint>
        : isLeader && picked !== need && <ActionHint>{t('discuss.pickMore', { n: need - picked })}</ActionHint>}
    </>
  )

  return (
    <Shell title={t('discuss.title', { n: room.game.currentQuest + 1 })} footer={footer}>
      <QuestTracker room={room} />
      <div className="mt-4">
        <TurnBanner {...banner} />
      </div>

      <div className="flex flex-col items-center gap-5 pt-5">
        <RoundTable
          players={players}
          leaderIdx={room.game.currentLeaderIndex}
          currentSpeakerIdx={speakerIndex}
          nominatedUids={nominatedTeam}
          phase={room.phase}
          size={340}
          meUid={me?.uid}
          centerTitle={t('discuss.teamCount', { sel: picked, need })}
          centerSubtitle={t('discuss.turn', { i: Math.min(discussionCount + 1, players.length), n: players.length })}
          onSeatClick={canDraftTeam ? toggleDraft : undefined}
        />

        <section className="w-full">
          <h2 className="mb-2 text-sm font-semibold text-gold">{t('discuss.log')}</h2>
          <ul className="space-y-1.5">
            {events.map((event) => (
              <li key={event.id} className="rounded-md border border-gold/15 bg-black/20 px-3 py-2 text-[14px] text-ink/85">
                {t.event(event)}
              </li>
            ))}
            {events.length === 0 && (
              <li className="rounded-md border border-gold/15 bg-black/20 px-3 py-2 text-[14px] text-inkMuted">{t('discuss.waitLog')}</li>
            )}
          </ul>
        </section>
      </div>
    </Shell>
  )
}
