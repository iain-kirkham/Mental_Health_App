import type { EnergyRating } from '@/types'

/** From 1 to 5. */
export const SCORES = [
  { emoji: '😢', label: 'Rough' },
  { emoji: '😕', label: 'Not great' },
  { emoji: '😐', label: 'Okay' },
  { emoji: '😊', label: 'Good' },
  { emoji: '🎉', label: 'Great' },
]

/** Whole minutes, so that it only changes once a minute. */
export function formatMinutesLeft(seconds: number): string {
  if (seconds < 60) return 'Less than a minute left'
  const minutes = Math.round(seconds / 60)
  return `About ${minutes} ${minutes === 1 ? 'minute' : 'minutes'} left`
}

export function getScoreEmoji(score: number): string {
  return SCORES[score - 1]?.emoji ?? '😐'
}

export const ENERGY_RATING_OPTIONS: { value: EnergyRating; label: string }[] = [
  { value: 'ENERGIZING', label: 'Energised' },
  { value: 'DRAINING', label: 'Drained' },
]

export function getEnergyRatingOption(energyRating: EnergyRating | null | undefined) {
  return ENERGY_RATING_OPTIONS.find((option) => option.value === energyRating) ?? null
}
