import {
  doc, setDoc, getDoc, updateDoc, deleteDoc, serverTimestamp, collection, addDoc, writeBatch, getDocs, runTransaction,
} from 'firebase/firestore'
import { db, auth } from '../firebase'
import { STANDARD_SETUPS } from '../constants/roles'
import { initQuests, nextLeaderIndex, tallyApproval, resolveMission, checkWinner } from './gameLogic'
import { buildSecrets, secretsFromAssignment } from './assignRoles'
import { controllerUid, readerUid } from './narrator'
import { getLang } from '../i18n'
import { BOT_NAMES } from '../i18n/strings'

const ROOMS = 'rooms'
const SECRETS = 'secrets'

function safeLogEvent(roomId, type, message, data = {}) {
  void logEvent(roomId, type, message, data)
}

// message is an i18n key (see src/i18n/strings.js); the UI translates it via t.err().
function appError(key, params) {
  const e = new Error(key)
  if (params) e.params = params
  return e
}

function normalizeQuests(quests) {
  if (Array.isArray(quests)) return quests
  if (!quests || typeof quests !== 'object') return []
  return Object.keys(quests)
    .sort((a, b) => Number(a) - Number(b))
    .map((key, index) => ({ index, ...quests[key] }))
}

function withQuestUpdate(room, qi, updater) {
  const quests = normalizeQuests(room.quests)
  const next = quests.map((quest, index) => (
    index === qi ? updater({ ...quest }) : quest
  ))
  return next
}

function discussionStartState(leaderIndex) {
  return {
    phase: 'discuss',
    'game.nominatedTeam': [],
    'game.currentSpeakerIndex': leaderIndex,
    'game.discussionCount': 0,
    'game.nightStepIndex': 0,
  }
}

function code6() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  let s = ''; for (let i = 0; i < 6; i++) s += chars[Math.floor(Math.random() * chars.length)]
  return s
}

function shuffle(arr) {
  const next = arr.slice()
  for (let i = next.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[next[i], next[j]] = [next[j], next[i]]
  }
  return next
}

export async function createRoom(hostName, avatar = null) {
  const uid = auth.currentUser.uid
  let roomId = code6()
  // Cheap collision check (one attempt is fine for a hobby app)
  const snap = await getDoc(doc(db, ROOMS, roomId))
  if (snap.exists()) roomId = code6()

  const suggested = STANDARD_SETUPS[5].suggested.slice()
  const player = { name: hostName, avatar, isHost: true, isReady: false, order: 0, joinedAt: Date.now() }
  await setDoc(doc(db, ROOMS, roomId), {
    hostUid: uid,
    narrator: null,
    phase: 'lobby',
    players: { [uid]: player },
    config: { roles: suggested, useLadyOfLake: false, playMode: 'local' },
    game: {
      currentQuest: 0, currentLeaderIndex: 0, rejectedCount: 0, roundId: 0,
      ladyHolderUid: null, usedLadyUids: [],
      nominatedTeam: [], winner: null, assassinTarget: null,
      ladyTarget: null, ladyResult: null,
      currentSpeakerIndex: 0, discussionCount: 0, nightStepIndex: 0, endRevealOpen: false,
    },
    quests: initQuests(5),
    createdAt: serverTimestamp(),
  })
  safeLogEvent(roomId, 'roomCreated', `${hostName} 创建了房间 ${roomId}`, { i18n: 'ev.roomCreated', name: hostName, roomId })
  return roomId
}

export async function joinRoom(roomId, name, avatar = null) {
  const uid = auth.currentUser.uid
  const ref = doc(db, ROOMS, roomId)
  const snap = await getDoc(ref)
  if (!snap.exists()) throw appError('err.roomNotFound')
  const room = snap.data()
  if (room.phase !== 'lobby' && !room.players[uid]) throw appError('err.gameStarted')
  if (room.players[uid]) return
  const count = Object.keys(room.players).length
  if (count >= 10) throw appError('err.roomFull')
  const newPlayer = { name, avatar, isHost: false, isReady: false, order: count, joinedAt: Date.now() }
  const suggested = STANDARD_SETUPS[count + 1]?.suggested?.slice() || room.config.roles
  await updateDoc(ref, {
    [`players.${uid}`]: newPlayer,
    'config.roles': suggested,
    quests: initQuests(count + 1),
    ...(room.narrator?.uid === uid ? { narrator: null } : {}), // players don't narrate
  })
  safeLogEvent(roomId, 'playerJoined', `${name} 加入了房间`, { i18n: 'ev.playerJoined', name })
}

// Seats a dropped-out player could take back: every human seat in a game that
// has started. Bots are driven by the host and never need reclaiming.
export async function listClaimableSeats(roomId) {
  const snap = await getDoc(doc(db, ROOMS, roomId))
  if (!snap.exists()) throw appError('err.roomNotFound')
  const room = snap.data()
  if (room.phase === 'lobby') return []
  return Object.entries(room.players || {})
    .filter(([, p]) => !p.isBot)
    .map(([uid, p]) => ({ uid, name: p.name, avatar: p.avatar || null, order: p.order }))
    .sort((a, b) => a.order - b.order)
}

// Every uid in the room doc (player keys, host, assignment, teams, votes, Lady)
// is the same opaque string, so moving a seat is a deep rename of that string.
function renameUid(value, from, to) {
  if (value === from) return to
  if (Array.isArray(value)) return value.map(v => renameUid(v, from, to))
  if (value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype) {
    const out = {}
    for (const [k, v] of Object.entries(value)) out[k === from ? to : k] = renameUid(v, from, to)
    return out
  }
  return value // Timestamps and other Firestore types pass through untouched
}

// A player who dropped out mid-game (new browser = new anonymous uid) takes
// their seat back: the seat, its role and its votes move to the caller's uid.
export async function reclaimSeat(roomId, seatUid) {
  const uid = auth.currentUser.uid
  const ref = doc(db, ROOMS, roomId)
  const name = await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref)
    if (!snap.exists()) throw appError('err.roomNotFound')
    const room = snap.data()
    if (room.phase === 'lobby') throw appError('err.notStarted')
    if (room.players[uid]) throw appError('err.alreadySeated')
    const seat = room.players[seatUid]
    if (!seat || seat.isBot) throw appError('err.seatNotFound')

    const next = renameUid(room, seatUid, uid)
    if (room.narrator?.uid === uid) next.narrator = null // players don't narrate
    tx.set(ref, next)

    // Secrets: the claimer gets the seat's, and anyone who could see the old
    // uid (Merlin, Percival, fellow evil) is rewritten to see the new one.
    if (next.assignment?.[uid]) {
      const seats = (players) => Object.keys(players).map(u => ({ uid: u }))
      const before = secretsFromAssignment(seats(room.players), room.assignment)
      const after = secretsFromAssignment(seats(next.players), next.assignment)
      for (const [u, s] of Object.entries(after)) {
        if (u === uid || before[u]?.visibleUids.includes(seatUid)) {
          tx.set(doc(db, SECRETS, `${roomId}_${u}`), s)
        }
      }
    }
    return seat.name
  })
  safeLogEvent(roomId, 'playerRejoined', `${name} 重新回到了圆桌`, { i18n: 'ev.playerRejoined', name })
}

export async function leaveRoom(roomId) {
  const uid = auth.currentUser.uid
  const ref = doc(db, ROOMS, roomId)
  const snap = await getDoc(ref); if (!snap.exists()) return
  const room = snap.data()
  const players = { ...room.players }; delete players[uid]
  const remaining = Object.keys(players).length
  if (remaining === 0) {
    // Last player out → tear down the room and its events/secrets
    await destroyRoom(roomId, Object.keys(room.players))
    return
  }
  const ordered = Object.entries(players)
    .sort((a, b) => a[1].order - b[1].order)
    .reduce((acc, [k, v], i) => ({ ...acc, [k]: { ...v, order: i } }), {})
  // If host left, promote the lowest-order remaining player
  let hostUid = room.hostUid
  if (uid === hostUid) {
    hostUid = Object.entries(ordered).sort((a, b) => a[1].order - b[1].order)[0][0]
    Object.keys(ordered).forEach(k => { ordered[k] = { ...ordered[k], isHost: k === hostUid } })
  }
  await updateDoc(ref, { players: ordered, hostUid })
}

const STALE_LOBBY_MS = 30 * 60 * 1000

// Returns true if it deleted the room.
export async function reapIfStale(roomId, room) {
  if (!room || room.phase !== 'lobby' || !room.createdAt?.toMillis) return false
  const age = Date.now() - room.createdAt.toMillis()
  if (age < STALE_LOBBY_MS) return false
  await destroyRoom(roomId, Object.keys(room.players || {}))
  return true
}

async function destroyRoom(roomId, playerUids = []) {
  // Room + events first. Secrets go in a separate pass afterwards: the rules only
  // allow deleting a secret once its room is gone, and a secrets failure must not
  // block the room teardown.
  try {
    const batch = writeBatch(db)
    await clearRoomEvents(roomId, batch)
    batch.delete(doc(db, ROOMS, roomId))
    await batch.commit()
  } catch (e) { console.warn('destroyRoom failed', e); return }
  if (!playerUids.length) return
  try {
    const batch = writeBatch(db)
    playerUids.forEach(uid => batch.delete(doc(db, SECRETS, `${roomId}_${uid}`)))
    await batch.commit()
  } catch (e) { console.warn('destroyRoom: secrets cleanup skipped', e) }
}

async function clearRoomEvents(roomId, batchMaybe) {
  const ev = await getDocs(collection(db, ROOMS, roomId, 'events'))
  const batch = batchMaybe || writeBatch(db)
  ev.forEach(d => batch.delete(d.ref))
  if (!batchMaybe) await batch.commit()
}

export async function updateRoomConfig(roomId, partial) {
  await updateDoc(doc(db, ROOMS, roomId), partial)
}

export async function addDebugBot(roomId) {
  const ref = doc(db, ROOMS, roomId)
  const snap = await getDoc(ref); if (!snap.exists()) return
  const room = snap.data()
  const count = Object.keys(room.players).length
  if (count >= 10) return
  const used = new Set(Object.values(room.players).map(p => p.name))
  const lang = getLang()
  const name = BOT_NAMES[lang].find(n => !used.has(n)) || (lang === 'zh' ? `骑士${count + 1}` : `Knight ${count + 1}`)
  const botUid = `bot-${Math.random().toString(36).slice(2, 8)}`
  const newPlayer = { name, isHost: false, isReady: false, isBot: true, order: count, joinedAt: Date.now() }
  const suggested = STANDARD_SETUPS[count + 1]?.suggested?.slice() || room.config.roles
  await updateDoc(ref, {
    [`players.${botUid}`]: newPlayer,
    'config.roles': suggested,
    quests: initQuests(count + 1),
  })
}

export async function removePlayer(roomId, uid) {
  const ref = doc(db, ROOMS, roomId)
  const snap = await getDoc(ref); if (!snap.exists()) return
  const room = snap.data()
  const players = { ...room.players }; delete players[uid]
  const ordered = Object.entries(players)
    .sort((a, b) => a[1].order - b[1].order)
    .reduce((acc, [k, v], i) => ({ ...acc, [k]: { ...v, order: i } }), {})
  const count = Object.keys(ordered).length
  const suggested = STANDARD_SETUPS[count]?.suggested?.slice() || room.config.roles
  await updateDoc(ref, { players: ordered, 'config.roles': suggested, quests: initQuests(Math.max(count, 5)) })
}

export async function startGame(roomId) {
  const ref = doc(db, ROOMS, roomId)
  const snap = await getDoc(ref); if (!snap.exists()) throw appError('err.roomNotFound')
  const room = snap.data()
  const lobbyPlayers = Object.entries(room.players)
    .map(([uid, p]) => ({ uid, ...p }))
    .sort((a, b) => a.order - b.order)
  if (lobbyPlayers.length < 5) throw appError('err.min5')
  if (lobbyPlayers.length !== room.config.roles.length) throw appError('err.roleMismatch')

  const players = shuffle(lobbyPlayers).map((player, index) => ({ ...player, order: index }))
  const startingLeaderIndex = Math.floor(Math.random() * players.length)

  const { assignment, secrets } = buildSecrets(players, room.config.roles)

  const batch = writeBatch(db)
  for (const p of players) {
    batch.set(doc(db, SECRETS, `${roomId}_${p.uid}`), secrets[p.uid])
  }
  const ladyHolder = room.config.useLadyOfLake ? players[players.length - 1].uid : null
  const playerUpdates = {}
  for (const p of players) {
    playerUpdates[`players.${p.uid}.order`] = p.order
    playerUpdates[`players.${p.uid}.isReady`] = !!p.isBot
  }
  batch.update(ref, {
    phase: 'roleReveal',
    quests: initQuests(players.length),
    assignment, // written to room doc so referee can display at end
    'game.roundId': (room.game?.roundId || 0) + 1,
    'game.currentLeaderIndex': startingLeaderIndex,
    'game.currentQuest': 0,
    'game.rejectedCount': 0,
    'game.ladyHolderUid': ladyHolder,
    'game.usedLadyUids': [],
    'game.nightStepIndex': 0,
    'game.endRevealOpen': false,
    'game.currentSpeakerIndex': startingLeaderIndex,
    'game.discussionCount': 0,
  })
  batch.update(ref, playerUpdates)
  await batch.commit()
  safeLogEvent(roomId, 'gameStart', '游戏开始', { i18n: 'ev.gameStart' })
}

// A selfie (small JPEG data URL from utils/avatar) or null to go back to the initial.
export async function setAvatar(roomId, avatar) {
  const uid = auth.currentUser.uid
  await updateDoc(doc(db, ROOMS, roomId), { [`players.${uid}.avatar`]: avatar || null })
}

export async function setPlayerReady(roomId, ready = true) {
  const uid = auth.currentUser.uid
  await updateDoc(doc(db, ROOMS, roomId), { [`players.${uid}.isReady`]: ready })
}

// Take the narrator role on this device (see utils/narrator.js for the modes).
// Returns 'reading', or 'watching' when an iPad joins a game that already has a
// person narrating: two devices must never read over each other.
export async function claimNarrator(roomId, mode /* 'person' | 'screen' */) {
  const uid = auth.currentUser.uid
  const ref = doc(db, ROOMS, roomId)
  return runTransaction(db, async (tx) => {
    const snap = await tx.get(ref)
    if (!snap.exists()) throw appError('err.roomNotFound')
    const room = snap.data()
    if (room.players[uid]) throw appError('err.narratorIsPlayer')
    if (room.narrator?.mode === 'person' && room.narrator.uid !== uid) {
      if (mode === 'screen') return 'watching'
      throw appError('err.narratorTaken')
    }
    tx.update(ref, { narrator: { uid, mode } })
    return 'reading'
  })
}

// The narrator steps down, or the host takes over from one who dropped out.
export async function releaseNarrator(roomId) {
  const uid = auth.currentUser.uid
  const ref = doc(db, ROOMS, roomId)
  await runTransaction(db, async (tx) => {
    const room = (await tx.get(ref)).data()
    if (!room?.narrator) return
    if (uid !== room.hostUid && uid !== room.narrator.uid) throw appError('err.notController')
    tx.update(ref, { narrator: null })
  })
}

// Everyone has confirmed their card: whoever runs the game starts the night.
export async function startNight(roomId) {
  const uid = auth.currentUser.uid
  const ref = doc(db, ROOMS, roomId)
  await runTransaction(db, async (tx) => {
    const room = (await tx.get(ref)).data()
    if (!room) throw appError('err.roomNotFound')
    if (room.phase !== 'roleReveal') return // already started
    if (uid !== controllerUid(room)) throw appError('err.notController')
    if (!Object.values(room.players).every(p => p.isReady)) throw appError('err.notReady')
    tx.update(ref, { phase: 'night', 'game.nightStepIndex': 0 })
  })
}

// Move on from `fromStep`. The night advances on a timer, so a step that has
// already moved on is ignored: a late or repeated call can never skip a line.
export async function advanceNight(roomId, fromStep, stepCount) {
  const uid = auth.currentUser.uid
  const ref = doc(db, ROOMS, roomId)
  await runTransaction(db, async (tx) => {
    const room = (await tx.get(ref)).data()
    if (!room || room.phase !== 'night' || (room.game.nightStepIndex || 0) !== fromStep) return
    if (uid !== readerUid(room)) throw appError('err.notReader')
    tx.update(ref, fromStep + 1 < stepCount
      ? { 'game.nightStepIndex': fromStep + 1 }
      : discussionStartState(room.game.currentLeaderIndex))
  })
}

export async function setDraftNomination(roomId, teamUids) {
  await updateDoc(doc(db, ROOMS, roomId), {
    'game.nominatedTeam': teamUids,
  })
}

export async function setEndRevealOpen(roomId, open = true) {
  await updateDoc(doc(db, ROOMS, roomId), {
    'game.endRevealOpen': open,
  })
}

export async function advanceDiscussion(roomId) {
  const snap = await getDoc(doc(db, ROOMS, roomId))
  const room = snap.data()
  if (!room || room.phase !== 'discuss') return

  const playerCount = Object.keys(room.players).length
  const discussionCount = room.game.discussionCount || 0
  const currentSpeakerIndex = room.game.currentSpeakerIndex ?? room.game.currentLeaderIndex

  if (discussionCount + 1 >= playerCount) {
    await updateDoc(doc(db, ROOMS, roomId), {
      phase: 'nominate',
      'game.currentSpeakerIndex': null,
      'game.discussionCount': playerCount,
    })
    return
  }

  await updateDoc(doc(db, ROOMS, roomId), {
    'game.currentSpeakerIndex': nextLeaderIndex(currentSpeakerIndex, playerCount),
    'game.discussionCount': discussionCount + 1,
  })
}

export async function submitNomination(roomId, teamUids) {
  const snap = await getDoc(doc(db, ROOMS, roomId))
  const room = snap.data()
  const qi = room.game.currentQuest
  const quests = withQuestUpdate(room, qi, (quest) => ({
    ...quest,
    team: teamUids,
    approveVotes: {},
  }))

  await updateDoc(doc(db, ROOMS, roomId), {
    'game.nominatedTeam': teamUids,
    phase: 'vote',
    quests,
  })
  safeLogEvent(roomId, 'nomination', `队长提名了 ${teamUids.length} 位出征`, { i18n: 'ev.nomination', n: teamUids.length })
}

// Votes are read-modify-write on the whole `quests` array, so they run in a
// transaction: a vote that lands between our read and write makes Firestore
// retry on fresh data instead of overwriting it. Up to 10 players can vote at
// once, so allow more retries than the default 5.
const VOTE_TX = { maxAttempts: 25 }

export async function castApprovalVote(roomId, vote /* 'approve' | 'reject' */, asUid) {
  const uid = asUid || auth.currentUser.uid
  const ref = doc(db, ROOMS, roomId)
  const tally = await runTransaction(db, async (tx) => {
    const room = (await tx.get(ref)).data()
    if (!room) throw appError('err.roomNotFound')
    if (room.phase !== 'vote') return null // voting already closed
    const qi = room.game.currentQuest
    const quests = normalizeQuests(room.quests)
    const votes = { ...(quests[qi]?.approveVotes || {}), [uid]: vote }
    const playerCount = Object.keys(room.players).length

    const update = { quests: withQuestUpdate({ ...room, quests }, qi, (quest) => ({ ...quest, approveVotes: votes })) }
    const allIn = Object.keys(votes).length >= playerCount
    if (allIn) update.phase = 'voteResult'
    tx.update(ref, update)
    return allIn ? tallyApproval(votes) : null
  }, VOTE_TX)

  // Logged after commit, so a retried transaction can't log twice.
  if (tally) {
    const { approve, reject, passed } = tally
    safeLogEvent(roomId, 'voteResult', `投票：${approve} 赞成 / ${reject} 反对 → ${passed ? '通过' : '拒绝'}`,
      { i18n: passed ? 'ev.voteResult.pass' : 'ev.voteResult.reject', approve, reject })
  }
}

export async function castMissionVote(roomId, vote /* 'success' | 'fail' */, asUid) {
  const uid = asUid || auth.currentUser.uid
  const ref = doc(db, ROOMS, roomId)
  const outcome = await runTransaction(db, async (tx) => {
    const room = (await tx.get(ref)).data()
    if (!room) throw appError('err.roomNotFound')
    if (room.phase !== 'mission') return null // quest already resolved
    const qi = room.game.currentQuest
    const quests = normalizeQuests(room.quests)
    if (!quests[qi]?.team?.includes(uid)) throw appError('err.notOnTeam')
    const votes = { ...(quests[qi]?.missionVotes || {}), [uid]: vote }

    if (Object.keys(votes).length < quests[qi].team.length) {
      tx.update(ref, { quests: withQuestUpdate({ ...room, quests }, qi, (quest) => ({ ...quest, missionVotes: votes })) })
      return null
    }
    const playerCount = Object.keys(room.players).length
    const { fails, success } = resolveMission(votes, playerCount, qi)
    tx.update(ref, {
      quests: withQuestUpdate({ ...room, quests }, qi, (quest) => ({
        ...quest,
        missionVotes: votes,
        result: success ? 'success' : 'fail',
        fails,
      })),
      phase: 'missionResult',
    })
    return { qi, fails, success }
  }, VOTE_TX)

  if (outcome) {
    const { qi, fails, success } = outcome
    safeLogEvent(roomId, 'missionResult', `第${qi + 1}局任务：${success ? '成功' : '失败'}（${fails} 票失败）`,
      { i18n: success ? 'ev.missionResult.success' : 'ev.missionResult.fail', q: qi + 1, fails })
  }
}

export async function finalizeApprovalResult(roomId) {
  const snap = await getDoc(doc(db, ROOMS, roomId))
  const room = snap.data()
  if (!room || room.phase !== 'voteResult') return

  room.quests = normalizeQuests(room.quests)
  const qi = room.game.currentQuest
  const playerCount = Object.keys(room.players).length
  const votes = room.quests?.[qi]?.approveVotes || {}
  const { passed } = tallyApproval(votes)
  const update = {}

  if (passed) {
    update.phase = 'mission'
    update.quests = withQuestUpdate(room, qi, (quest) => ({ ...quest, missionVotes: {} }))
    update['game.rejectedCount'] = 0
  } else {
    const rejectedCount = (room.game.rejectedCount || 0) + 1
    update['game.rejectedCount'] = rejectedCount
    update.quests = withQuestUpdate(room, qi, (quest) => ({
      ...quest,
      rejections: [...(quest.rejections || []), { team: room.game.nominatedTeam, votes }],
    }))
    if (rejectedCount >= 5) {
      update.phase = 'end'
      update['game.winner'] = 'evil'
      safeLogEvent(roomId, 'gameOver', '连续 5 次拒绝，坏人胜', { i18n: 'ev.gameOver' })
    } else {
      const nextLeader = nextLeaderIndex(room.game.currentLeaderIndex, playerCount)
      update['game.currentLeaderIndex'] = nextLeader
      Object.assign(update, discussionStartState(nextLeader))
    }
  }

  await updateDoc(doc(db, ROOMS, roomId), update)
}

export async function finalizeMissionResult(roomId) {
  const snap = await getDoc(doc(db, ROOMS, roomId))
  const room = snap.data()
  if (!room || room.phase !== 'missionResult') return

  room.quests = normalizeQuests(room.quests)
  const qi = room.game.currentQuest
  const playerCount = Object.keys(room.players).length
  const quest = room.quests?.[qi] || {}
  const result = quest.result
  if (!result) return

  const newQuests = room.quests.map((q, i) => i === qi ? { ...q, result } : q)
  const winner = checkWinner(newQuests, room.game.rejectedCount)
  const update = {}

  if (winner === 'evil') {
    update.phase = 'end'
    update['game.winner'] = 'evil'
  } else if (winner === 'good_pending_assassin') {
    update.phase = 'assassin'
  } else {
    const nextQi = qi + 1
    const nextLeader = nextLeaderIndex(room.game.currentLeaderIndex, playerCount)
    update['game.currentQuest'] = nextQi
    update['game.currentLeaderIndex'] = nextLeader
    const ladyOK = room.config.useLadyOfLake && qi >= 1 && qi <= 3
    if (ladyOK) {
      update.phase = 'lady'
    } else {
      Object.assign(update, discussionStartState(nextLeader))
    }
  }

  await updateDoc(doc(db, ROOMS, roomId), update)
}

function approvalResultUpdateFromRoom(room) {
  room = { ...room, quests: normalizeQuests(room.quests) }
  const qi = room.game.currentQuest
  const playerCount = Object.keys(room.players).length
  const votes = room.quests?.[qi]?.approveVotes || {}
  const { passed } = tallyApproval(votes)
  const update = {}

  if (passed) {
    update.phase = 'mission'
    update.quests = withQuestUpdate(room, qi, (quest) => ({ ...quest, missionVotes: {} }))
    update['game.rejectedCount'] = 0
  } else {
    const rejectedCount = (room.game.rejectedCount || 0) + 1
    update['game.rejectedCount'] = rejectedCount
    update.quests = withQuestUpdate(room, qi, (quest) => ({
      ...quest,
      rejections: [...(quest.rejections || []), { team: room.game.nominatedTeam, votes }],
    }))
    if (rejectedCount >= 5) {
      update.phase = 'end'
      update['game.winner'] = 'evil'
      safeLogEvent(room.id || room.code || '', 'gameOver', '连续 5 次拒绝，坏人胜', { i18n: 'ev.gameOver' })
    } else {
      const nextLeader = nextLeaderIndex(room.game.currentLeaderIndex, playerCount)
      update['game.currentLeaderIndex'] = nextLeader
      Object.assign(update, discussionStartState(nextLeader))
    }
  }

  return update
}

function missionResultUpdateFromRoom(room) {
  room = { ...room, quests: normalizeQuests(room.quests) }
  const qi = room.game.currentQuest
  const playerCount = Object.keys(room.players).length
  const quest = room.quests?.[qi] || {}
  const result = quest.result
  if (!result) throw appError('err.missingResult')

  const newQuests = room.quests.map((q, i) => i === qi ? { ...q, result } : q)
  const winner = checkWinner(newQuests, room.game.rejectedCount)
  const update = {}

  if (winner === 'evil') {
    update.phase = 'end'
    update['game.winner'] = 'evil'
  } else if (winner === 'good_pending_assassin') {
    update.phase = 'assassin'
  } else {
    const nextQi = qi + 1
    const nextLeader = nextLeaderIndex(room.game.currentLeaderIndex, playerCount)
    update['game.currentQuest'] = nextQi
    update['game.currentLeaderIndex'] = nextLeader
    const ladyOK = room.config.useLadyOfLake && qi >= 1 && qi <= 3
    if (ladyOK) {
      update.phase = 'lady'
    } else {
      Object.assign(update, discussionStartState(nextLeader))
    }
  }

  return update
}

export async function advanceResultPhase(roomId) {
  const snap = await getDoc(doc(db, ROOMS, roomId))
  const room = snap.data()
  if (!room) return

  if (room.phase === 'voteResult') {
    await finalizeApprovalResult(roomId)
    return
  }

  if (room.phase === 'missionResult') {
    await finalizeMissionResult(roomId)
  }
}

export async function advanceResultPhaseFromRoom(room) {
  if (!room?.id) throw appError('err.missingRoom')
  if (room.phase === 'voteResult') {
    await updateDoc(doc(db, ROOMS, room.id), approvalResultUpdateFromRoom(room))
    return
  }
  if (room.phase === 'missionResult') {
    await updateDoc(doc(db, ROOMS, room.id), missionResultUpdateFromRoom(room))
    return
  }
  throw appError('err.cannotAdvance', { phase: room.phase })
}

export async function submitLady(roomId, targetUid, asUid) {
  const snap = await getDoc(doc(db, ROOMS, roomId))
  const room = snap.data()
  const uid = asUid || auth.currentUser.uid
  if (room.game.ladyHolderUid !== uid) throw appError('err.notLadyHolder')
  const targetRoleSide = await sideForUid(roomId, targetUid, room)
  await updateDoc(doc(db, ROOMS, roomId), {
    'game.ladyTarget': targetUid,
    'game.ladyResult': targetRoleSide,
    'game.usedLadyUids': [...(room.game.usedLadyUids || []), uid],
    'game.ladyHolderUid': targetUid,
  })
  safeLogEvent(roomId, 'ladyResult', '湖中女神查验了一位玩家', { i18n: 'ev.ladyResult' })
}

export async function closeLady(roomId) {
  const snap = await getDoc(doc(db, ROOMS, roomId))
  const room = snap.data()
  if (!room) return
  await updateDoc(doc(db, ROOMS, roomId), {
    ...discussionStartState(room.game.currentLeaderIndex),
    'game.ladyTarget': null,
    'game.ladyResult': null,
  })
}

async function sideForUid(roomId, uid, roomMaybe) {
  const room = roomMaybe || (await getDoc(doc(db, ROOMS, roomId))).data()
  const roleId = room.assignment?.[uid]
  if (!roleId) return 'unknown'
  const evil = new Set(['mordred', 'morgana', 'assassin', 'oberon', 'minion'])
  return evil.has(roleId) ? 'evil' : 'good'
}

export async function submitAssassin(roomId, targetUid) {
  const snap = await getDoc(doc(db, ROOMS, roomId))
  const room = snap.data()
  const merlinUid = Object.entries(room.assignment || {}).find(([, r]) => r === 'merlin')?.[0]
  const success = targetUid === merlinUid
  await updateDoc(doc(db, ROOMS, roomId), {
    'game.assassinTarget': targetUid,
    'game.winner': success ? 'evil' : 'good',
    phase: 'end',
  })
  safeLogEvent(roomId, 'assassin', success ? '刺客命中梅林，坏人逆转取胜' : '刺客猜错，好人胜利',
    { i18n: success ? 'ev.assassin.hit' : 'ev.assassin.miss' })
}

export async function triggerAssassination(roomId, asUid) {
  const uid = asUid || auth.currentUser.uid
  const snap = await getDoc(doc(db, ROOMS, roomId))
  const room = snap.data()
  if (!room) throw appError('err.roomNotFound')
  if (room.phase === 'end') throw appError('err.gameOver')
  if ((room.assignment || {})[uid] !== 'assassin') throw appError('err.onlyAssassin')

  await updateDoc(doc(db, ROOMS, roomId), {
    phase: 'assassin',
  })
  safeLogEvent(roomId, 'assassinReady', '刺客决定提前发动刺杀', { i18n: 'ev.assassinReady' })
}

export async function resetToLobby(roomId) {
  const ref = doc(db, ROOMS, roomId)
  const snap = await getDoc(ref); if (!snap.exists()) return
  const room = snap.data()
  const players = Object.fromEntries(Object.entries(room.players).map(([k, v]) => [k, { ...v, isReady: false }]))
  const batch = writeBatch(db)
  await clearRoomEvents(roomId, batch)
  batch.update(ref, {
    phase: 'lobby',
    players,
    assignment: null,
    game: {
      currentQuest: 0, currentLeaderIndex: 0, rejectedCount: 0, roundId: (room.game?.roundId || 0),
      ladyHolderUid: null, usedLadyUids: [], nominatedTeam: [],
      winner: null, assassinTarget: null, ladyTarget: null, ladyResult: null,
      currentSpeakerIndex: 0, discussionCount: 0, nightStepIndex: 0, endRevealOpen: false,
    },
    quests: initQuests(Object.keys(room.players).length),
  })
  await batch.commit()
}

export async function logEvent(roomId, type, message, data = {}) {
  try {
    await addDoc(collection(db, ROOMS, roomId, 'events'), {
      type, message, data, timestamp: serverTimestamp(),
    })
  } catch {}
}
