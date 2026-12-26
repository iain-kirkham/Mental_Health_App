'use client'

import { useState } from 'react'
import { format, parseISO } from 'date-fns'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import SourceIcon from '@/components/time/SourceIcon'
import { getEnergyRatingOption, getScoreEmoji } from '@/lib/focus-format'
import { cn, formatDuration } from '@/lib/utils'
import { byDay } from '@/timeEntries/timeEntries'
import { useAllTimeEntries, useDeleteTimeEntry } from '@/timeEntries/useTimeEntries'
import type { TaskTimeEntryResponseDTO } from '@/types'

function describe({ source, minutes }: TaskTimeEntryResponseDTO) {
  if (source === 'FOCUS') return `${minutes} minute focus session`
  if (source === 'STOPWATCH') return `${minutes} minute stopwatch run`
  return `${minutes} ${minutes === 1 ? 'minute' : 'minutes'} added by hand`
}

/** All tracked time, day by day, including time that has no Task. */
export default function TimeHistory() {
  const { entries, isLoading, errorMessage } = useAllTimeEntries()
  const [focusOnly, setFocusOnly] = useState(false)
  const days = byDay(focusOnly ? entries.filter((entry) => entry.source === 'FOCUS') : entries)

  return (
    <div className="space-y-6">
      <div className="flex w-fit items-center gap-1 rounded-full bg-muted/60 p-1" role="group" aria-label="Show">
        {[
          { label: 'All time', value: false },
          { label: 'Focus sessions', value: true },
        ].map(({ label, value }) => (
          <button
            key={label}
            type="button"
            aria-pressed={focusOnly === value}
            onClick={() => setFocusOnly(value)}
            className={cn(
              'rounded-full px-3 py-1 text-xs font-medium transition-colors',
              focusOnly === value ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {errorMessage && (
        <p className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {errorMessage}
        </p>
      )}

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Loading your time...</p>
      ) : days.length === 0 ? (
        !errorMessage && (
          <p className="text-sm text-muted-foreground">
            {focusOnly
              ? 'No focus sessions yet. Complete one to start your history.'
              : 'No time tracked yet. Time a Task or complete a focus session to start your history.'}
          </p>
        )
      ) : (
        days.map((day) => (
          <section key={day.date} aria-labelledby={`day-${day.date}`}>
            <div className="mb-2 flex items-baseline justify-between gap-3 border-b border-border pb-1">
              <h2 id={`day-${day.date}`} className="text-sm font-semibold text-foreground">
                {format(parseISO(day.date), 'EEE d MMM yyyy')}
              </h2>
              <span className="font-mono text-xs tabular-nums text-muted-foreground">{formatDuration(day.minutes)}</span>
            </div>
            <ul className="space-y-2">
              {day.entries.map((entry) => (
                <EntryRow key={entry.id} entry={entry} />
              ))}
            </ul>
          </section>
        ))
      )}
    </div>
  )
}

function EntryRow({ entry }: { entry: TaskTimeEntryResponseDTO }) {
  const { deleteEntry, deletingId } = useDeleteTimeEntry()
  const energy = getEnergyRatingOption(entry.energyRating)

  return (
    <li className="space-y-2 rounded-md border border-border p-3">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-2.5">
          <SourceIcon source={entry.source} className="mt-0.5 h-4 w-4" />
          <div className="min-w-0">
            <p className={cn('truncate text-sm font-medium', entry.taskId === null ? 'text-muted-foreground' : 'text-foreground')}>
              {entry.taskId === null ? 'No Task' : entry.taskTitle || 'Untitled task'}
            </p>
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
