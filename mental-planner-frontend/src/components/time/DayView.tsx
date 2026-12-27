'use client'

import { useState } from 'react'
import { addDays, format, parseISO } from 'date-fns'
import { CheckCircle2, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import DatePickerButton from '@/components/today/DatePickerButton'
import EntryRow from '@/components/time/EntryRow'
import { useChannelColor } from '@/hooks/useChannelColor'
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
  const longestMinutes = Math.max(0, ...rows.map((row) => Math.max(row.trackedMinutes, row.plannedMinutes ?? 0)))
  const step = (days: number) => setDate(toDateKey(addDays(parseISO(date), days)))

  return (
    <section className="space-y-5" aria-labelledby="day-heading">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2 id="day-heading" className="text-2xl font-semibold leading-tight tracking-tight text-foreground sm:text-3xl">
          {format(parseISO(date), 'EEEE d MMMM yyyy')}
        </h2>
        <div className="-ml-2 flex items-center gap-1">
          <Button variant="ghost" size="icon" className="h-9 w-9" onClick={() => step(-1)} aria-label="Previous day">
            <ChevronLeft aria-hidden="true" />
          </Button>
          <Button variant="ghost" size="icon" className="h-9 w-9" onClick={() => step(1)} aria-label="Next day">
            <ChevronRight aria-hidden="true" />
          </Button>
          <DatePickerButton value={date} onChange={setDate} showLabel={false} ariaLabel="Jump to date" className="h-9 w-9" />
          {date !== today && (
            <Button variant="ghost" size="sm" onClick={() => setDate(today)}>
              Today
            </Button>
          )}
        </div>
      </div>

      {errorMessage && (
        <p className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {errorMessage}
        </p>
      )}
      {(tasks.isLoading || entries.isLoading) && <p className="text-sm text-muted-foreground">Loading this day…</p>}

      {/* Tasks without their time, or the other way round, would look like a whole day. */}
      {tasks.hasLoaded && entries.hasLoaded && (
        <>
          {(trackedMinutes > 0 || plannedMinutes > 0) && (
            <p className="text-lg text-foreground">{describeDay(trackedMinutes, plannedMinutes, focusedMinutes)}</p>
          )}
          {date === today && isTiming && (
            <p className="text-sm text-muted-foreground">The timer you have going is added once it ends.</p>
          )}
          {rows.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nothing planned or tracked on this day.</p>
          ) : (
            <div>
              <ul className="divide-y divide-border rounded-lg bg-card shadow-md">
                {rows.map((row) => (
                  <Row key={`${date} ${row.taskId}`} row={row} longestMinutes={longestMinutes} />
                ))}
              </ul>
              {plannedMinutes > 0 && (
                <p className="mt-3 px-4 text-sm text-muted-foreground sm:px-5">
                  Solid is time spent, and pale is time planned.
                  {rows.some(isOver) && ' A gap in a bar marks where the plan ended.'}
                </p>
              )}
            </div>
          )}
        </>
      )}
    </section>
  )
}

function describeDay(tracked: number, planned: number, focused: number) {
  const plan = planned > 0 ? ` ${formatHoursAndMinutes(planned)} was planned.` : ''
  if (tracked === 0) return `Nothing tracked yet.${plan}`
  if (focused === 0) return `${formatHoursAndMinutes(tracked)} tracked.${plan}`
  const focus = focused === tracked ? 'all' : `${formatHoursAndMinutes(focused)} of it`
  return `${formatHoursAndMinutes(tracked)} tracked, ${focus} in focus sessions.${plan}`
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

const isOver = ({ plannedMinutes, trackedMinutes }: DayRow) => plannedMinutes !== null && trackedMinutes > plannedMinutes

/** Time spent, over the time planned. Every bar of a day has the same scale, so they can be compared. */
function TimeBar({ row, longestMinutes }: { row: DayRow; longestMinutes: number }) {
  const channelColor = useChannelColor(row.category)
  const color = row.category ? channelColor.dot : 'bg-muted-foreground'
  const planned = row.plannedMinutes ?? 0
  const width = (minutes: number) => `${(minutes / longestMinutes) * 100}%`

  return (
    <span className="relative block h-3" aria-hidden="true">
      <span className={cn('absolute inset-y-0 left-0 rounded-r-sm opacity-25', color)} style={{ width: width(planned) }} />
      <span className={cn('absolute inset-y-0 left-0 rounded-r-sm', color)} style={{ width: width(row.trackedMinutes) }} />
      {isOver(row) && (
        <span className="absolute -inset-y-0.5 -ml-px w-0.5 bg-card" style={{ left: width(planned) }} />
      )}
    </span>
  )
}

function Row({ row, longestMinutes }: { row: DayRow; longestMinutes: number }) {
  const [open, setOpen] = useState(false)
  const { title, completed, plannedMinutes, trackedMinutes, entries } = row

  const summary = (
    <>
      <span className="flex items-start gap-3">
        <span className="flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5">
          <span className="flex min-w-0 items-center gap-1.5 text-base font-medium text-foreground">
            <span className="min-w-0 break-words">{title}</span>
            {completed && <CheckCircle2 className="h-4 w-4 shrink-0 text-status-done" role="img" aria-label="Done" />}
          </span>
          <span className="text-sm text-muted-foreground">{describe(row)}</span>
        </span>
        <ChevronDown
          className={cn(
            'mt-1 h-4 w-4 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none',
            open && 'rotate-180',
            entries.length === 0 && 'invisible'
          )}
          aria-hidden="true"
        />
      </span>
      {(trackedMinutes > 0 || plannedMinutes !== null) && (
        <span className="block pr-7">
          <TimeBar row={row} longestMinutes={longestMinutes} />
        </span>
      )}
    </>
  )

  return (
    <li>
      {entries.length === 0 ? (
        <div className="space-y-2.5 px-4 py-4 sm:px-5">{summary}</div>
      ) : (
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="block w-full space-y-2.5 rounded-lg px-4 py-4 text-left hover:bg-muted/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:px-5"
        >
          {summary}
        </button>
      )}
      {open && (
        <ul className="space-y-4 px-4 pb-5 pt-1 sm:px-5">
          {entries.map((entry) => (
            <EntryRow key={entry.id} entry={entry} showTask={false} />
          ))}
        </ul>
      )}
    </li>
  )
}
