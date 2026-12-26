'use client'

import { format } from 'date-fns'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import SourceIcon from '@/components/time/SourceIcon'
import { getEnergyRatingOption, getScoreEmoji } from '@/lib/focus-format'
import { cn } from '@/lib/utils'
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

  return (
    <li className="space-y-2 rounded-md border border-border p-3">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-2.5">
          <SourceIcon source={entry.source} className="mt-0.5 h-4 w-4" />
          <div className="min-w-0">
            {showTask && (
              <p className={cn('truncate text-sm font-medium', entry.taskId === null ? 'text-muted-foreground' : 'text-foreground')}>
                {entry.taskId === null ? 'No Task' : entry.taskTitle || 'Untitled task'}
              </p>
            )}
            <p className="text-xs text-muted-foreground">
              {describe(entry)}
              {entry.startedAt && `, from ${format(new Date(entry.startedAt), 'HH:mm')}`}
            </p>
            {(entry.score != null || energy) && (
              <div className="mt-1.5 flex items-center gap-2">
                {entry.score != null && (
                  <span className="text-xl" role="img" aria-label={`Score ${entry.score} out of 5`}>
                    {getScoreEmoji(entry.score)}
                  </span>
                )}
                {energy && (
                  <Badge variant="outline" className={energy.badgeClass}>
                    {energy.icon} {energy.label}
                  </Badge>
                )}
              </div>
            )}
          </div>
        </div>
        <Button variant="outline" size="sm" className="shrink-0" onClick={() => deleteEntry(entry.id)} disabled={deletingId !== null}>
          {deletingId !== null ? 'Deleting...' : 'Delete'}
        </Button>
      </div>
      {entry.notes && <p className="whitespace-pre-wrap text-sm text-foreground">{entry.notes}</p>}
    </li>
  )
}
