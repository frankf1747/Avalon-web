// Link that opens the Play page with the room code filled in.
export function inviteUrl(roomId) {
  return `${window.location.origin}/play?code=${roomId}`
}
