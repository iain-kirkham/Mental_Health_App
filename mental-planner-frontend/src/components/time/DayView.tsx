'use client'

import { useState } from 'react'
import { addDays, format, parseISO } from 'date-fns'
import { CheckCircle2, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import DatePickerButton from '@/components/today/DatePickerButton'
import EntryRow from '@/components/time/EntryRow'
import SourceIcon from '@/components/time/SourceIcon'
import { getScoreEmoji } from '@/lib/focus-format'
import { cn, formatHoursAndMinutes } from '@/lib/utils'
import { summariseDay, type DayRow } from '@/timeEntries/daySummary'
import { useTimeEntriesOnDay } from '@/timeEntries/useTimeEntries'
import { useTasksOnDay } from '@/tasks/useTasksOnDay'
import { useTimerState } from '@/timer/timer'

const toDateKey = (date: Date) => format(date, 'yyyy-MM-dd')

/** Where one day's time went, against what was planned. Starts on today. */
export default function DayView() {
  const today = toDateKey(new Date())
  const [date, setDate] = useState(today)
  const tasks = useTasksOnDay(date)
  const entries = useTimeEntriesOnDay(date)
  const isTiming = useTimerState((state) => state.run !== null)

  const errorMessage = tasks.errorMessage || entries.errorMessage
  const { trackedMinutes, plannedMinutes, focusedMinutes, rows } = summariseDay(tasks.tasks, entries.entries)
  const step = (days: number) => setDate(toDateKey(addDays(parseISO(date), days)))

  return (
    <section className="max-w-3xl space-y-4" aria-labelledby="day-heading">
      <div className="flex flex-wrap items-center gap-1">
        <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => step(-1)} aria-label="Previous day">
          <ChevronLeft className="h-4 w-4" />
        </Button>
        <h2 id="day-heading" className="text-base font-semibold text-foreground">
          {format(parseISO(date), 'EEEE d MMMM yyyy')}
        </h2>
        <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => step(1)} aria-label="Next day">
          <ChevronRight className="h-4 w-4" />
        </Button>
        <DatePickerButton value={date} onChange={setDate} showLabel={false} ariaLabel="Jump to date" />
        {date !== today && (
          <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={() => setDate(today)}>
            Today
          </Button>
        )}
      </div>

      {errorMessage && (
        <p className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {errorMessage}
        </p>
      )}
      {(tasks.isLoading || entries.isLoading) && <p className="text-sm text-muted-foreground">Loading this day...</p>}

      {/* Tasks without their time, or the other way round, would look like a whole day. */}
      {tasks.hasLoaded && entries.hasLoaded && (
        <>
          <dl className="flex flex-wrap gap-x-8 gap-y-2">
            <Total label="Tracked" minutes={trackedMinutes} />
            <Total label="Planned" minutes={plannedMinutes} />
            <Total label="Focused" minutes={focusedMinutes} />
          </dl>
          {date === today && isTiming && (
            <p className="text-xs text-muted-foreground">The timer you have going is added once it ends.</p>
          )}
          {rows.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nothing planned or tracked on this day.</p>
          ) : (
            <ul className="divide-y divide-border border-y border-border">
              {rows.map((row) => (
                <Row key={`${date} ${row.taskId}`} row={row} />
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  )
}

function Total({ label, minutes }: { label: string; minutes: number }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-lg font-semibold tabular-nums text-foreground">{formatHoursAndMinutes(minutes)}</dd>
    </div>
  )
}

function describe({ taskId, scheduled, completed, plannedMinutes, trackedMinutes }: DayRow) {
  const tracked = formatHoursAndMinutes(trackedMinutes)
  if (plannedMinutes === null) {
    if (trackedMinutes === 0) return completed ? 'Done, no time tracked' : 'No time tracked'
    if (taskId === null) return tracked
    return scheduled ? `${tracked}, no estimate` : `${tracked}, not planned for this day`
  }
  const planned = formatHoursAndMinutes(plannedMinutes)
  if (trackedMinutes === 0) return `${completed ? 'Done, no' : 'No'} time tracked, ${planned} planned`
  const over = trackedMinutes - plannedMinutes
  return `${tracked} of ${planned}${over > 0 ? `, ${formatHoursAndMinutes(over)} over` : ''}`
}

function Row({ row }: { row: DayRow }) {
  const [open, setOpen] = useState(false)
  const { title, completed, plannedMinutes, trackedMinutes, entries } = row

  const summary = (
    <>
      <span className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5">
        <span className="flex min-w-0 items-center gap-1.5 text-sm font-medium text-foreground">
          <span className="truncate">{title}</span>
          {completed && <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-status-done" role="img" aria-label="Done" />}
        </span>
        <span className="text-xs tabular-nums text-muted-foreground">{describe(row)}</span>
      </span>
      {plannedMinutes !== null && (
        <span className="block h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden="true">
          <span
            className="block h-full rounded-full bg-status-done"
            style={{ width: `${Math.min(100, (trackedMinutes / plannedMinutes) * 100)}%` }}
          />
        </span>
      )}
      {entries.length > 0 && (
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          {entries.map((entry) => (
            <span key={entry.id} className="flex items-center gap-1">
              <SourceIcon source={entry.source} className="h-3 w-3" />
              {formatHoursAndMinutes(entry.minutes)}
              {entry.score != null && (
                <span role="img" aria-label={`Score ${entry.score} out of 5`}>
                  {getScoreEmoji(entry.score)}
                </span>
              )}
            </span>
          ))}
          <ChevronDown className={cn('ml-auto h-4 w-4 transition-transform', open && 'rotate-180')} aria-hidden="true" />
        </span>
      )}
    </>
  )

  return (
    <li>
      {entries.length === 0 ? (
        <div className="space-y-1.5 px-1 py-3">{summary}</div>
      ) : (
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="block w-full space-y-1.5 rounded-sm px-1 py-3 text-left hover:bg-muted/30"
        >
          {summary}
        </button>
      )}
      {open && (
        <ul className="space-y-2 pb-3">
          {entries.map((entry) => (
            <EntryRow key={entry.id} entry={entry} showTask={false} />
          ))}
        </ul>
      )}
    </li>
  )
}
