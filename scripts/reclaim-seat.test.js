// A player who drops out mid-game (new browser = new anonymous uid) takes their
// seat back. Runs against the local Firebase emulators (never the live project):
// npm run test:reclaim
import { connectFirestoreEmulator, doc, setDoc, getDoc } from 'firebase/firestore'
import { connectAuthEmulator, signInAnonymously } from 'firebase/auth'
import { db, auth } from '../src/firebase'
import { reclaimSeat, listClaimableSeats } from '../src/utils/roomApi'
import { initQuests } from '../src/utils/gameLogic'
import { secretsFromAssignment } from '../src/utils/assignRoles'

connectFirestoreEmulator(db, '127.0.0.1', 8080)
connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
await signInAnonymously(auth)
const me = auth.currentUser.uid

let failures = 0
function check(label, ok) {
  if (!ok) failures++
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${label}`)
}

const ROOM = 'RECLM1'
const players = ['p1', 'p2', 'p3', 'p4', 'p5'].map((uid, i) => ({ uid, name: uid.toUpperCase(), order: i }))
players.push({ uid: 'bot-x', name: 'Bot', order: 5, isBot: true })
const assignment = { p1: 'merlin', p2: 'percival', p3: 'loyal', p4: 'morgana', p5: 'assassin', 'bot-x': 'loyal' }
const quests = initQuests(6)
quests[0] = { ...quests[0], team: ['p1', 'p4'], approveVotes: { p1: 'approve', p4: 'reject' }, missionVotes: { p1: 'success', p4: 'fail' }, result: 'fail', rejections: [{ team: ['p4', 'p2'], votes: { p4: 'approve' } }] }

await setDoc(doc(db, 'rooms', ROOM), {
  hostUid: 'p4', phase: 'discuss',
  players: Object.fromEntries(players.map(({ uid, ...p }) => [uid, { ...p, isHost: uid === 'p4' }])),
  config: { roles: Object.values(assignment), useLadyOfLake: true, playMode: 'local' },
  game: { currentQuest: 1, currentLeaderIndex: 2, rejectedCount: 0, nominatedTeam: ['p4', 'p3'], ladyHolderUid: 'p4', usedLadyUids: ['p4'], assassinTarget: null },
  assignment,
  quests,
})
const before = secretsFromAssignment(players, assignment)
for (const p of players) await setDoc(doc(db, 'secrets', `${ROOM}_${p.uid}`), before[p.uid])

// Seats on offer: every human seat, no bots.
const seats = await listClaimableSeats(ROOM)
check('lists the 5 human seats, not the bot', seats.length === 5 && !seats.some(s => s.uid === 'bot-x'))

// Morgana (p4) drops out and comes back on this browser.
await reclaimSeat(ROOM, 'p4')
const r = (await getDoc(doc(db, 'rooms', ROOM))).data()
check('seat moved to the new uid', !!r.players[me] && !r.players.p4)
check('name and order kept', r.players[me].name === 'P4' && r.players[me].order === 3)
check('host moved with the seat', r.hostUid === me && r.players[me].isHost === true)
check('role assignment moved', r.assignment[me] === 'morgana' && !r.assignment.p4)
check('team, votes and cards moved', r.quests[0].team.includes(me) && r.quests[0].approveVotes[me] === 'reject' && r.quests[0].missionVotes[me] === 'fail')
check('past rejected teams moved', r.quests[0].rejections[0].team[0] === me && r.quests[0].rejections[0].votes[me] === 'approve')
check('current nomination and Lady moved', r.game.nominatedTeam[0] === me && r.game.ladyHolderUid === me && r.game.usedLadyUids[0] === me)
check('phase and progress untouched', r.phase === 'discuss' && r.game.currentQuest === 1 && r.quests[0].result === 'fail')
check('no trace of the old uid', !JSON.stringify(r).includes('"p4"'))

const mine = (await getDoc(doc(db, 'secrets', `${ROOM}_${me}`))).data()
check('my secret is Morgana and sees the Assassin', mine?.role === 'morgana' && mine.visibleUids.includes('p5'))

// Seat-holders who could see the old uid now see the new one (rules let us write,
// not read, other secrets, so we check by recomputing what was written).
const after = secretsFromAssignment(
  players.map(p => (p.uid === 'p4' ? { ...p, uid: me } : p)),
  r.assignment,
)
check('Merlin now sees the new uid', after.p1.visibleUids.includes(me) && !after.p1.visibleUids.includes('p4'))

// A taken seat cannot be claimed twice, and a seated player cannot claim another.
let threw = null
try { await reclaimSeat(ROOM, 'p2') } catch (e) { threw = e.message }
check('a seated player cannot take a second seat', threw === 'err.alreadySeated')
threw = null
try { await reclaimSeat(ROOM, 'p4') } catch (e) { threw = e.message }
check('the old uid is no longer a seat', threw === 'err.alreadySeated' || threw === 'err.seatNotFound')

// Lobby rooms use the normal join, not reclaim.
await setDoc(doc(db, 'rooms', 'LOBBY1'), { hostUid: 'p1', phase: 'lobby', players: { p1: { name: 'P1', order: 0 } }, config: { roles: [] }, game: {}, quests: [] })
await signInAnonymously(auth) // same session; still seated in RECLM1 but not in LOBBY1
threw = null
try { await reclaimSeat('LOBBY1', 'p1') } catch (e) { threw = e.message }
check('no reclaim while the room is still in the lobby', threw === 'err.notStarted')

console.log(failures ? `FAIL: ${failures} checks failed` : 'PASS: seat reclaim works')
process.exit(failures ? 1 : 0)
