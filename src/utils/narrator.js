/* Who runs the game, and whose device reads the night script.

   room.narrator is null or { uid, mode }:
     'person'  someone who isn't playing. They control the game and read.
     'screen'  an unattended iPad. It only reads; the host still controls.
   With no narrator, the host's phone does both. */

export const hasPersonNarrator = (room) => room?.narrator?.mode === 'person'

export const controllerUid = (room) => (hasPersonNarrator(room) ? room.narrator.uid : room?.hostUid)

export const readerUid = (room) => room?.narrator?.uid || room?.hostUid

// "the host" or "the narrator", for "Waiting for …" lines.
export const controllerLabel = (room, t) => t(hasPersonNarrator(room) ? 'who.narrator' : 'who.host')
