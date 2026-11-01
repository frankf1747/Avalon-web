// Repro for lost votes: N players vote at the same moment through the real roomApi.
// Runs against the local Firebase emulators (never the live project): npm run test:votes
// Options: PLAYERS=10 TRIALS=20 npm run test:votes
import { connectFirestoreEmulator, doc, setDoc, getDoc } from 'firebase/firestore'
import { connectAuthEmulator, signInAnonymously } from 'firebase/auth'
import { db, auth } from '../src/firebase'
import { castApprovalVote, castMissionVote } from '../src/utils/roomApi'
import { initQuests } from '../src/utils/gameLogic'

connectFirestoreEmulator(db, '127.0.0.1', 8080)
connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
await signInAnonymously(auth)

const N = Number(process.env.PLAYERS || 7)
const TRIALS = Number(process.env.TRIALS || 10)
const uids = Array.from({ length: N }, (_, i) => `p${i + 1}`)
const team = uids.slice(0, 3)

async function freshRoom(id, phase) {
  const quests = initQuests(N)
  quests[0] = { ...quests[0], team, approveVotes: {}, missionVotes: {} }
  await setDoc(doc(db, 'rooms', id), {
    hostUid: 'p1', phase,
    players: Object.fromEntries(uids.map((u, i) => [u, { name: u, order: i }])),
    config: { roles: [], useLadyOfLake: false, playMode: 'local' },
    game: { currentQuest: 0, currentLeaderIndex: 0, rejectedCount: 0, nominatedTeam: team },
    quests,
  })
}

let failures = 0
for (let t = 0; t < TRIALS; t++) {
  const id = `VOTE${t}`
  await freshRoom(id, 'vote')
  await Promise.all(uids.map(u => castApprovalVote(id, 'approve', u)))
  const r = (await getDoc(doc(db, 'rooms', id))).data()
  const got = Object.keys(r.quests[0].approveVotes || {}).length
  const ok = got === N && r.phase === 'voteResult'
  if (!ok) failures++
  console.log(`team vote  trial ${t}: ${got}/${N} votes saved, phase=${r.phase} ${ok ? 'OK' : 'LOST VOTES'}`)

  const mid = `MISSION${t}`
  await freshRoom(mid, 'mission')
  await Promise.all(team.map(u => castMissionVote(mid, 'success', u)))
  const m = (await getDoc(doc(db, 'rooms', mid))).data()
  const mgot = Object.keys(m.quests[0].missionVotes || {}).length
  const mok = mgot === team.length && m.phase === 'missionResult'
  if (!mok) failures++
  console.log(`quest card trial ${t}: ${mgot}/${team.length} cards saved, phase=${m.phase} ${mok ? 'OK' : 'LOST CARDS'}`)
}
console.log(failures ? `FAIL: ${failures} of ${TRIALS * 2} trials lost votes` : `PASS: all ${TRIALS * 2} trials kept every vote`)
process.exit(failures ? 1 : 0)
