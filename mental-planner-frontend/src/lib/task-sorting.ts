import { differenceInCalendarDays, format, parseISO } from 'date-fns'
import { normalizeCategoryKey } from '@/lib/channel-color'
import type { TaskRequestDTO } from '@/types'

/** A Task becomes urgent this many days before it is due. */
const URGENT_WITHIN_DAYS = 2

export type Sortable = Pick<TaskRequestDTO, 'category' | 'dueDate' | 'important' | 'urgent'>

export interface Answer {
  value: boolean
  /** Why, in a few words; null when there is nothing to say, as for a Task that is simply not urgent. */
  reason: string | null
}

/** When a Task is due, seen from `today`, e.g. "Due tomorrow". */
export function describeDueDate(dueDate: string, today: string): string {
  const days = differenceInCalendarDays(parseISO(dueDate), parseISO(today))
  if (days < 0) return 'Overdue'
  if (days === 0) return 'Due today'
  if (days === 1) return 'Due tomorrow'
  return `Due ${format(parseISO(dueDate), 'EEE d MMM')}`
}

/** What the app makes of a Task by itself, before anything the user has said about it. */
function workOut(task: Sortable, importantCategories: string[], today: string): { important: Answer; urgent: Answer } {
  const category = task.category?.trim()
  const important = !!category && importantCategories.includes(normalizeCategoryKey(category))
  const urgent = !!task.dueDate && differenceInCalendarDays(parseISO(task.dueDate), parseISO(today)) <= URGENT_WITHIN_DAYS
  return {
    important: { value: important, reason: important ? `#${category}` : null },
    urgent: { value: urgent, reason: urgent ? describeDueDate(task.dueDate!, today).toLowerCase() : null },
  }
}

/** Whether a Task is important and urgent. The user's own answer always wins over the app's. */
export function sortTask(task: Sortable, importantCategories: string[], today: string): { important: Answer; urgent: Answer } {
  const automatic = workOut(task, importantCategories, today)
  // Nullish rather than null: a Task cached by an older version of the app has neither field.
  const answer = (own: boolean | null | undefined, worked: Answer): Answer =>
    own === null || own === undefined ? worked : { value: own, reason: 'your choice' }
  return { important: answer(task.important, automatic.important), urgent: answer(task.urgent, automatic.urgent) }
}

/**
 * What to save when the user flips one of the answers. Agreeing with the app saves null, so that a
 * Task marked urgent and then unmarked still becomes urgent when its due date comes near.
 */
export function flipAnswer(
  which: 'important' | 'urgent',
  task: Sortable,
  importantCategories: string[],
  today: string
): Partial<Pick<TaskRequestDTO, 'important' | 'urgent'>> {
  const next = !sortTask(task, importantCategories, today)[which].value
  return { [which]: next === workOut(task, importantCategories, today)[which].value ? null : next }
}
