// Who runs the game and who reads the night script, in the three setups:
// a non-playing narrator, an unattended iPad, or neither (the host's phone).
// Runs against the local Firebase emulators (never the live project):
// npm run test:narrator
import { connectFirestoreEmulator, doc, setDoc, updateDoc, getDoc } from 'firebase/firestore'
import { connectAuthEmulator, signInAnonymously } from 'firebase/auth'
import { db, auth } from '../src/firebase'
import { claimNarrator, releaseNarrator, startNight, advanceNight, joinRoom, reclaimSeat, resetToLobby } from '../src/utils/roomApi'
import { readerUid, controllerUid } from '../src/utils/narrator'
import { initQuests } from '../src/utils/gameLogic'

connectFirestoreEmulator(db, '127.0.0.1', 8080)
connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
await signInAnonymously(auth)
const me = auth.currentUser.uid

let failures = 0
function check(label, ok) {
  if (!ok) failures++
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${label}`)
}
async function errorOf(fn) { try { await fn(); return null } catch (e) { return e.message } }

const ROLES = ['merlin', 'percival', 'loyal', 'morgana', 'assassin']
async function seed(id, { phase = 'lobby', host = 'p1', narrator = null, ready = true, step = 0, uids = ['p1', 'p2', 'p3', 'p4', 'p5'] } = {}) {
  await setDoc(doc(db, 'rooms', id), {
    hostUid: host, phase, narrator,
    players: Object.fromEntries(uids.map((u, i) => [u, { name: u.slice(0, 4), order: i, isHost: u === host, isReady: ready }])),
    config: { roles: ROLES, useLadyOfLake: false, playMode: 'local' },
    game: { currentQuest: 0, currentLeaderIndex: 2, rejectedCount: 0, roundId: 1, nightStepIndex: step, nominatedTeam: [] },
    assignment: phase === 'lobby' ? null : Object.fromEntries(uids.map((u, i) => [u, ROLES[i]])),
    quests: initQuests(5),
  })
}
const read = async (id) => (await getDoc(doc(db, 'rooms', id))).data()

// 1. A person narrates: they run everything, take no seat.
await seed('PERSN1')
await claimNarrator('PERSN1', 'person')
let r = await read('PERSN1')
check('narrator takes no seat', Object.keys(r.players).length === 5 && !r.players[me])
check('narrator controls the game and reads', controllerUid(r) === me && readerUid(r) === me)
await updateDoc(doc(db, 'rooms', 'PERSN1'), { phase: 'roleReveal' })
await startNight('PERSN1')
r = await read('PERSN1')
check('narrator can start the night', r.phase === 'night' && r.game.nightStepIndex === 0)
await resetToLobby('PERSN1')
check('narrator stays for the next game', (await read('PERSN1')).narrator?.uid === me)

// 2. iPad only: it reads, the host still controls.
await seed('IPAD01')
await claimNarrator('IPAD01', 'screen')
r = await read('IPAD01')
check('iPad reads but the host controls', readerUid(r) === me && controllerUid(r) === 'p1')
await updateDoc(doc(db, 'rooms', 'IPAD01'), { phase: 'roleReveal' })
check('iPad cannot start the night', await errorOf(() => startNight('IPAD01')) === 'err.notController')
await updateDoc(doc(db, 'rooms', 'IPAD01'), { phase: 'night' })
await Promise.all([advanceNight('IPAD01', 0, 3), advanceNight('IPAD01', 0, 3)])
check('a repeated advance moves one step, not two', (await read('IPAD01')).game.nightStepIndex === 1)
await advanceNight('IPAD01', 1, 3)
await advanceNight('IPAD01', 2, 3)
r = await read('IPAD01')
check('after the last line, discussion starts with the leader', r.phase === 'discuss' && r.game.currentSpeakerIndex === 2)

// 3. Neither: the host does both.
await seed('HOST01', { phase: 'roleReveal', host: me, uids: [me, 'p2', 'p3', 'p4', 'p5'] })
r = await read('HOST01')
check('with nobody else, the host controls and reads', controllerUid(r) === me && readerUid(r) === me)
await startNight('HOST01')
await advanceNight('HOST01', 0, 3)
check('host phone starts and advances the night', (await read('HOST01')).game.nightStepIndex === 1)
await seed('HOST02', { phase: 'roleReveal', host: me, uids: [me, 'p2', 'p3', 'p4', 'p5'], ready: false })
check('night waits until every card is confirmed', await errorOf(() => startNight('HOST02')) === 'err.notReady')
check('rooms made before this feature still work', controllerUid({ hostUid: 'h' }) === 'h' && readerUid({ hostUid: 'h' }) === 'h')

// Mixing them.
await seed('MIX001', { narrator: { uid: 'human', mode: 'person' } })
check('an iPad next to a narrator only watches', await claimNarrator('MIX001', 'screen') === 'watching' && (await read('MIX001')).narrator.uid === 'human')
check('a second narrator is refused', await errorOf(() => claimNarrator('MIX001', 'person')) === 'err.narratorTaken')
await seed('MIX002', { narrator: { uid: 'ipad', mode: 'screen' } })
await claimNarrator('MIX002', 'person')
check('a narrator takes over from an iPad', (await read('MIX002')).narrator.uid === me)

// Dropping out.
await seed('DROP01', { phase: 'night', host: me, uids: [me, 'p2', 'p3', 'p4', 'p5'], narrator: { uid: 'gone', mode: 'person' }, step: 2 })
check('host cannot advance while a narrator reads', await errorOf(() => advanceNight('DROP01', 2, 5)) === 'err.notReader')
await releaseNarrator('DROP01')
await advanceNight('DROP01', 2, 5)
r = await read('DROP01')
check('host takes over mid-night and carries on', r.narrator === null && r.game.nightStepIndex === 3)
await seed('DROP02', { narrator: { uid: 'human', mode: 'person' } })
check('a stranger cannot remove the narrator', await errorOf(() => releaseNarrator('DROP02')) === 'err.notController')

// A seat and the narrator role never belong to the same browser.
await seed('SEAT01', { host: me, uids: [me, 'p2', 'p3', 'p4', 'p5'] })
check('a player cannot also narrate', await errorOf(() => claimNarrator('SEAT01', 'person')) === 'err.narratorIsPlayer')
await seed('SEAT02')
await claimNarrator('SEAT02', 'person')
await joinRoom('SEAT02', 'Me')
r = await read('SEAT02')
check('joining as a player gives up narrating', !!r.players[me] && r.narrator === null)
await seed('SEAT03', { phase: 'discuss', narrator: { uid: me, mode: 'person' } })
await reclaimSeat('SEAT03', 'p3')
r = await read('SEAT03')
check('reclaiming a seat gives up narrating', !!r.players[me] && r.narrator === null)
check('narrating an unknown room fails', await errorOf(() => claimNarrator('NOROOM', 'screen')) === 'err.roomNotFound')

console.log(failures ? `FAIL: ${failures} checks failed` : 'PASS: all three narration setups work')
process.exit(failures ? 1 : 0)
