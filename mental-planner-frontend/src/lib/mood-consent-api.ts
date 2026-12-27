import { request, type GetToken } from '@/lib/backend'

const MOOD_CONSENT = '/api/mood-consent'

/** `givenAt`: when the user agreed to their mood entries being stored, or null if they don't. */
export type MoodConsent = { givenAt: string | null }

export const getMoodConsent = (getToken: GetToken) =>
  request<MoodConsent>(MOOD_CONSENT, getToken, { failure: 'Failed to check your consent' })

export const giveMoodConsent = (getToken: GetToken) =>
  request<MoodConsent>(MOOD_CONSENT, getToken, { method: 'PUT', failure: 'Failed to save your consent' })

/** Also permanently deletes every mood entry the user has. */
export const withdrawMoodConsent = (getToken: GetToken) =>
  request(MOOD_CONSENT, getToken, { method: 'DELETE', failure: 'Failed to withdraw your consent' })
