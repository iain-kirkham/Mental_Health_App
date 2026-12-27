'use client'

import { Button } from '@/components/ui/button'
import SourceIcon from '@/components/time/SourceIcon'
import { getEnergyRatingOption, getScoreEmoji } from '@/lib/focus-format'
import { cn, formatClock } from '@/lib/utils'
import { useDeleteTimeEntry } from '@/timeEntries/useTimeEntries'
import type { TaskTimeEntryResponseDTO } from '@/types'

function describe({ source, minutes }: TaskTimeEntryResponseDTO) {
  if (source === 'FOCUS') return `${minutes} minute focus session`
  if (source === 'STOPWATCH') return `${minutes} minute stopwatch run`
  return `${minutes} ${minutes === 1 ? 'minute' : 'minutes'} added by hand`
}

/** One TaskTimeEntry, which can be deleted. */
export default function EntryRow({ entry, showTask = true }: { entry: TaskTimeEntryResponseDTO; showTask?: boolean }) {
  const { deleteEntry, deletingId } = useDeleteTimeEntry()
  const energy = getEnergyRatingOption(entry.energyRating)

  const deleting = deletingId === entry.id

  return (
    <li className="flex items-start gap-3">
      <SourceIcon source={entry.source} className="mt-0.5 h-4 w-4" />
      <div className="min-w-0 flex-1 space-y-1">
        {showTask && (
          <p className={cn('break-words text-sm font-medium', entry.taskId === null ? 'text-muted-foreground' : 'text-foreground')}>
            {entry.taskId === null ? 'No Task' : entry.taskTitle || 'Untitled task'}
          </p>
        )}
        <p className={cn('text-sm', showTask ? 'text-muted-foreground' : 'text-foreground')}>
          {describe(entry)}
          {entry.startedAt && `, from ${formatClock(new Date(entry.startedAt))}`}
        </p>
        {(entry.score != null || energy) && (
          <p className="flex items-center gap-2 text-sm text-foreground">
            {entry.score != null && (
              <span className="text-lg leading-none" role="img" aria-label={`Score ${entry.score} out of 5`}>
                {getScoreEmoji(entry.score)}
              </span>
            )}
            {energy?.label}
          </p>
        )}
        {entry.notes && <p className="max-w-prose whitespace-pre-wrap text-sm leading-relaxed text-foreground">{entry.notes}</p>}
      </div>
      <Button
        variant="ghost"
        size="sm"
        className="-my-1.5 -mr-3 shrink-0 text-muted-foreground hover:text-destructive"
        onClick={() => deleteEntry(entry.id)}
        disabled={deletingId !== null}
      >
        {deleting ? 'Deleting…' : 'Delete'}
      </Button>
    </li>
  )
}
