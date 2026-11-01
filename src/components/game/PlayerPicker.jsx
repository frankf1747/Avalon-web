import { useT } from '../../i18n'
import Avatar from './Avatar'

/* Pick the quest team. Rows are full-width tap targets; a picked player
   gets the same green check as on the round table. Once the team is full,
   the rest dim but stay readable, and tapping a picked row frees a place. */
export function PlayerPicker({ players, selected, onToggle, max, disabled }) {
  const t = useT()
  return (
    <ul className="flex flex-col gap-2">
      {players.map(p => {
        const chosen = selected.includes(p.uid)
        const atMax = !chosen && selected.length >= max
        return (
          <li key={p.uid}>
            <button
              type="button"
              aria-pressed={chosen}
              disabled={disabled || atMax}
              onClick={() => onToggle(p.uid)}
              className={`flex w-full items-center gap-3 rounded-lg border px-3 py-3 text-left transition active:scale-[0.99]
                ${chosen ? 'border-goodGreen bg-goodGreen/15' : 'border-gold/30 bg-black/25'}
                ${(disabled || atMax) ? 'opacity-45' : ''}`}
            >
              <Avatar player={p} className="h-10 w-10 text-base" />
              <span className="flex-1 text-[15px]">{p.name}</span>
              <span className={`flex h-7 w-7 items-center justify-center rounded-full border text-sm
                ${chosen ? 'border-goodGreen bg-goodGreen font-bold text-night' : 'border-gold/40 text-transparent'}`}
                aria-label={chosen ? t('picker.chosen') : undefined}>✓</span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}
