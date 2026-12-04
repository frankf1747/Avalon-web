import { useNavigate, useParams } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { useAuth } from '../hooks/useAuth'
import { useRoom } from '../hooks/useRoom'
import { useSecret } from '../hooks/useSecret'
import { reapIfStale, triggerAssassination } from '../utils/roomApi'
import { useBotDriver } from '../hooks/useBotDriver'
import Lobby from './Lobby'
import RoleReveal from './RoleReveal'
import Night from './Night'
import Discuss from './Discuss'
import Nominate from './Nominate'
import Vote from './Vote'
import Mission from './Mission'
import Lady from './Lady'
import Assassin from './Assassin'
import End from './End'
import RolePeek from '../components/game/RolePeek'
import ReclaimSeat from '../components/game/ReclaimSeat'
import { useT } from '../i18n'

export default function Room() {
  const { roomId } = useParams()
  const nav = useNavigate()
  const t = useT()
  const user = useAuth()
  const { room, error } = useRoom(roomId)
  const secret = useSecret(roomId, user?.uid)
  const [armStrike, setArmStrike] = useState(false)
  useBotDriver(room)

  useEffect(() => { if (error) console.error(error) }, [error])

  // Any connected client reaps a stale lobby (no start within 30 min) on load + every minute.
  useEffect(() => {
    if (!room) return
    reapIfStale(roomId, room)
    const t = setInterval(() => reapIfStale(roomId, room), 60_000)
    return () => clearInterval(t)
  }, [room, roomId])

  if (!user || !room) {
    return <div className="min-h-screen flex items-center justify-center text-gold tracking-widest">
      {error ? t('room.notFound') : t('room.entering')}
    </div>
  }

  const me = { uid: user.uid, ...(room.players[user.uid] || {}) }
  const inRoom = !!room.players[user.uid]
  // A game in progress: someone who dropped out (new browser, new uid) picks their seat back.
  if (!inRoom && room.phase !== 'lobby') return <ReclaimSeat room={room} />
  if (!inRoom) {
    return <div className="min-h-screen flex flex-col items-center justify-center gap-4 text-center p-6">
      <div className="text-gold tracking-widest">{t('room.notIn')}</div>
      <button className="btn-primary" onClick={() => nav('/play')}>{t('room.home')}</button>
    </div>
  }

  const onLeave = () => nav('/play')
  const phaseKey = `${room.game.roundId || 0}-${room.phase}-${room.game.currentQuest}-${room.game.currentLeaderIndex}`
  const inGame = ['night', 'discuss', 'nominate', 'vote', 'voteResult', 'mission', 'missionResult', 'lady', 'assassin'].includes(room.phase)
  const canTriggerAssassination = secret?.role === 'assassin' && inGame && room.phase !== 'assassin'

  // Striking ends the game, so it takes two taps: the first one asks to confirm.
  async function handleTriggerAssassination() {
    if (!armStrike) {
      setArmStrike(true)
      setTimeout(() => setArmStrike(false), 4000)
      return
    }
    try {
      await triggerAssassination(room.id)
    } catch (e) {
      alert(t.err(e))
    }
  }

  let page
  switch (room.phase) {
    case 'lobby':        page = <Lobby key={phaseKey} room={room} me={me} onLeave={onLeave} />; break
    case 'roleReveal':   page = <RoleReveal key={phaseKey} room={room} me={me} secret={secret} />; break
    case 'night':        page = <Night key={phaseKey} room={room} me={me} secret={secret} />; break
    case 'discuss':      page = <Discuss key={phaseKey} room={room} me={me} />; break
    case 'nominate':     page = <Nominate key={phaseKey} room={room} me={me} />; break
    case 'vote':
    case 'voteResult':   page = <Vote key={phaseKey} room={room} me={me} />; break
    case 'mission':
    case 'missionResult': page = <Mission key={phaseKey} room={room} me={me} secret={secret} />; break
    case 'lady':         page = <Lady key={phaseKey} room={room} me={me} />; break
    case 'assassin':     page = <Assassin key={phaseKey} room={room} me={me} secret={secret} />; break
    case 'end':          page = <End key={phaseKey} room={room} me={me} onLeave={onLeave} />; break
    default:             page = <div className="p-6 text-inkMuted">{t('room.unknownPhase', { phase: room.phase })}</div>
  }

  return (
    <>
      {page}
      {inGame && (
        <RolePeek room={room} secret={secret}>
          {canTriggerAssassination && (
            <div className="mt-4 rounded-lg border border-evilRed/40 bg-evilRed/10 p-3">
              <p className="text-[13px] leading-snug text-ink/80">{t('room.assassinateHint')}</p>
              <button
                type="button"
                className={`mt-3 w-full rounded-md border border-evilRed px-4 py-3 text-sm ${armStrike ? 'bg-evilRed text-ink' : 'text-evilRed'}`}
                onClick={handleTriggerAssassination}
              >
                {armStrike ? t('room.assassinateConfirm') : t('room.assassinate')}
              </button>
            </div>
          )}
        </RolePeek>
      )}
    </>
  )
}
