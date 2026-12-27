'use client'

import { useState } from 'react'
import { format, parseISO } from 'date-fns'
import PillToggle from '@/components/PillToggle'
import EntryRow from '@/components/time/EntryRow'
import { formatHoursAndMinutes } from '@/lib/utils'
import { byDay } from '@/timeEntries/timeEntries'
import { useAllTimeEntries } from '@/timeEntries/useTimeEntries'

/** All tracked time, day by day, including time that has no Task. */
export default function TimeHistory() {
  const { entries, isLoading, errorMessage } = useAllTimeEntries()
  const [focusOnly, setFocusOnly] = useState(false)
  const days = byDay(focusOnly ? entries.filter((entry) => entry.source === 'FOCUS') : entries)

  return (
    <div className="space-y-8">
      <PillToggle
        label="Show"
        options={[
          { label: 'All time', value: false },
          { label: 'Focus sessions', value: true },
        ]}
        value={focusOnly}
        onChange={setFocusOnly}
      />

      {errorMessage && (
        <p className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {errorMessage}
        </p>
      )}

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Loading your time…</p>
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
            <div className="mb-3 flex items-baseline justify-between gap-3 px-1">
              <h2 id={`day-${day.date}`} className="text-lg font-semibold tracking-tight text-foreground">
                {format(parseISO(day.date), 'EEE d MMM yyyy')}
              </h2>
              <span className="text-sm text-muted-foreground">{formatHoursAndMinutes(day.minutes)}</span>
            </div>
            <ul className="divide-y divide-border rounded-lg bg-card px-4 shadow-md sm:px-5 [&>li]:py-4">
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
