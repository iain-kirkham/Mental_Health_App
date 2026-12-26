import { request, requestList, type GetToken } from '@/lib/backend'
import type { MoodEntryCreationDTO, MoodEntryResponseDTO } from '@/types'

const MOOD = '/api/mood'

/** Every mood entry, latest first. */
export const getMoodEntries = (getToken: GetToken) =>
  requestList<MoodEntryResponseDTO>(MOOD, getToken, 'Failed to load mood entries')

/** The mood entries for exactly this moment (an ISO instant). */
export function getMoodEntriesAt(dateTime: string, getToken: GetToken) {
  const at = encodeURIComponent(dateTime)
  return requestList<MoodEntryResponseDTO>(`${MOOD}?startDate=${at}&endDate=${at}`, getToken, 'Failed to load mood entries')
}

export const createMoodEntry = (entry: MoodEntryCreationDTO, getToken: GetToken) =>
  request(MOOD, getToken, { method: 'POST', body: entry, failure: 'Failed to save mood entry' })

export const deleteMoodEntry = (id: number, getToken: GetToken) =>
  request(`${MOOD}/${id}`, getToken, { method: 'DELETE', failure: 'Failed to delete mood entry' })
