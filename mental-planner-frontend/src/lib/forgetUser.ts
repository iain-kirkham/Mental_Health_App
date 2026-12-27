import type { QueryClient } from '@tanstack/react-query'
import { moodJournal } from '@/mood/moodJournal'
import { changeQueue } from '@/tasks/changeQueue'
import { timer } from '@/timer/timer'

/**
 * Removes everything of the signed-in user's from this browser, saved or not. Cached data isn't
 * scoped per user, so otherwise the next person to use this browser could read it.
 */
export function forgetUser(queryClient: QueryClient) {
  changeQueue.clear()
  moodJournal.clear()
  void timer.clear()
  queryClient.clear()
  window.localStorage.removeItem('mha-query-cache')
}
