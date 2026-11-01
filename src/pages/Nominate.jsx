import { useEffect, useMemo, useRef, useState } from 'react'
import { QUEST_PLAYER_COUNT } from '../constants/questConfig'
import { submitNomination } from '../utils/roomApi'
import { PlayerPicker } from '../components/game/PlayerPicker'
import { QuestTracker } from '../components/game/QuestTracker'
import { Shell, TurnBanner, ActionHint } from '../components/ui/Layout'
import RoundTable from '../components/game/RoundTable'
import { useT } from '../i18n'

function shuffle(arr) {
  const next = arr.slice()
  for (let i = next.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[next[i], next[j]] = [next[j], next[i]]
  }
  return next
}

export default function Nominate({ room, me }) {
  const t = useT()
  const players = useMemo(
    () => Object.entries(room.players).map(([uid, p]) => ({ uid, ...p })).sort((a, b) => a.order - b.order),
    [room.players]
  )
  const leader = players[room.game.currentLeaderIndex]
  const isLeader = leader?.uid === me?.uid
  const qi = room.game.currentQuest
  const need = (QUEST_PLAYER_COUNT[players.length] || QUEST_PLAYER_COUNT[5])[qi]
  const [selected, setSelected] = useState(room.game.nominatedTeam || [])
  const botSubmittedRef = useRef(false)

  useEffect(() => {
    setSelected(room.game.nominatedTeam || [])
  }, [room.game.nominatedTeam])

  useEffect(() => {
    botSubmittedRef.current = false
  }, [room.phase, room.game.currentLeaderIndex, room.game.currentQuest])

  function toggle(uid) {
    setSelected(s => s.includes(uid) ? s.filter(x => x !== uid) : [...s, uid])
  }
  async function submit() {
    if (selected.length !== need) return
    await submitNomination(room.id, selected)
  }

  useEffect(() => {
    if (me?.uid !== room.hostUid) return
    if (!leader?.isBot) return
    if (room.phase !== 'nominate') return
    if (botSubmittedRef.current) return

    botSubmittedRef.current = true
    const team = (room.game.nominatedTeam && room.game.nominatedTeam.length === need)
      ? room.game.nominatedTeam
      : [leader.uid, ...shuffle(players.filter(p => p.uid !== leader.uid)).slice(0, need - 1).map(p => p.uid)]

    const timer = setTimeout(() => {
      submitNomination(room.id, team).catch((e) => {
        console.warn('nominate fallback error', e)
        botSubmittedRef.current = false
      })
    }, 700)

    return () => clearTimeout(timer)
  }, [leader, me?.uid, need, players, room.game.currentLeaderIndex, room.game.currentQuest, room.game.nominatedTeam, room.hostUid, room.id, room.phase])

  const footer = isLeader && (
    <>
      <button className="btn-primary w-full py-3.5 text-base" disabled={selected.length !== need} onClick={submit}>
        {t('nominate.submit')}
      </button>
      {selected.length !== need && <ActionHint>{t('discuss.pickMore', { n: need - selected.length })}</ActionHint>}
    </>
  )

  return (
    <Shell title={t('nominate.title', { n: qi + 1 })} footer={footer}>
      <QuestTracker room={room} />
      <div className="mt-4">
        <TurnBanner
          active={isLeader}
          title={isLeader ? t('nominate.youPick', { need }) : t('nominate.wait', { name: leader?.name })}
          detail={isLeader ? t('nominate.youPickDetail', { sel: selected.length, need }) : t('nominate.waitDetail', { need })}
        />
      </div>

      <div className="flex-1 pt-5">
        {isLeader ? (
          <PlayerPicker players={players} selected={selected} onToggle={toggle} max={need} />
        ) : (
          <RoundTable
            players={players}
            leaderIdx={room.game.currentLeaderIndex}
            nominatedUids={selected}
            phase={room.phase}
            size={340}
            meUid={me?.uid}
            centerTitle={t('discuss.teamCount', { sel: selected.length, need })}
          />
        )}
      </div>
    </Shell>
  )
}
