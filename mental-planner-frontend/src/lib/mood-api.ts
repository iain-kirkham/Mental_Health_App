import { API_ENDPOINTS, authenticatedFetch } from '@/lib/api-config'
import { HttpError } from '@/lib/tasks-api'
import type { MoodEntryCreationDTO, MoodEntryResponseDTO } from '@/types'

type GetToken = () => Promise<string | null>

async function load(url: string, getToken: GetToken): Promise<MoodEntryResponseDTO[]> {
  const response = await authenticatedFetch(url, { method: 'GET' }, getToken)

  if (response.status === 204) {
    return []
  }

  if (!response.ok) {
    throw new HttpError(`Failed to load mood entries (${response.status})`, response.status)
  }

  return (await response.json()) as MoodEntryResponseDTO[]
}

/** Every mood entry, latest first. */
export const getMoodEntries = (getToken: GetToken) => load(API_ENDPOINTS.mood, getToken)

/** The mood entries for exactly this moment (an ISO instant). */
export function getMoodEntriesAt(dateTime: string, getToken: GetToken) {
  const at = encodeURIComponent(dateTime)
  return load(`${API_ENDPOINTS.mood}?startDate=${at}&endDate=${at}`, getToken)
}

export async function createMoodEntry(entry: MoodEntryCreationDTO, getToken: GetToken): Promise<void> {
  const response = await authenticatedFetch(API_ENDPOINTS.mood, { method: 'POST', body: JSON.stringify(entry) }, getToken)

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}))
    throw new HttpError(errorData.message || `Failed to save mood entry (${response.status})`, response.status)
  }
}

export async function deleteMoodEntry(id: number, getToken: GetToken): Promise<void> {
  const response = await authenticatedFetch(`${API_ENDPOINTS.mood}/${id}`, { method: 'DELETE' }, getToken)

  if (!response.ok) {
    throw new HttpError(`Failed to delete mood entry (${response.status})`, response.status)
  }
}
