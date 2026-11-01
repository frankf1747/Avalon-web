/* A player's face: their selfie if they took one, otherwise their initial in
   a plain, readable face on a gold disc. `className` sets size and any ring. */
export default function Avatar({ player, className = 'h-9 w-9 text-base' }) {
  const name = player?.name || '?'
  if (player?.avatar) {
    return <img src={player.avatar} alt="" className={`shrink-0 rounded-full object-cover ${className}`} draggable="false" />
  }
  return (
    <span
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-gold to-goldBright font-sans font-semibold text-night ${className}`}
    >
      {[...name][0]?.toUpperCase()}
    </span>
  )
}
