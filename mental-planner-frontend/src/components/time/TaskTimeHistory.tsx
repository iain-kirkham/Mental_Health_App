'use client'

import { useState, type FormEvent } from 'react'
import { format } from 'date-fns'
import { Plus, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import SourceIcon from '@/components/time/SourceIcon'
import { getScoreEmoji } from '@/lib/focus-format'
import { formatDuration } from '@/lib/utils'
import { byDay } from '@/timeEntries/timeEntries'
import { useAddManualEntry, useDeleteTimeEntry, useTaskTimeEntries } from '@/timeEntries/useTimeEntries'

/** One Task's time entries, and a form to add time by hand. */
export default function TaskTimeHistory({ taskId }: { taskId: number }) {
  const { entries, isLoading } = useTaskTimeEntries(taskId)
  const { add, isAdding } = useAddManualEntry()
  const { deleteEntry, deletingId } = useDeleteTimeEntry()
  const [manualDate, setManualDate] = useState(() => format(new Date(), 'yyyy-MM-dd'))
  const [manualMinutes, setManualMinutes] = useState('')
  const [manualNote, setManualNote] = useState('')

  const handleAddManual = (event: FormEvent) => {
    event.preventDefault()
    const minutes = Math.max(0, Number(manualMinutes) || 0)
    if (minutes <= 0) return
    add(
      { taskId, entryDate: manualDate, minutes, notes: manualNote.trim() || null },
      {
        onSuccess: () => {
          setManualMinutes('')
          setManualNote('')
        },
      }
    )
  }

  const days = byDay(entries)

  return (
    <div className="ml-9 space-y-3 rounded-md border border-border/50 bg-muted/20 p-3">
      <form onSubmit={handleAddManual} className="flex flex-wrap items-end gap-2">
        <div className="flex flex-col gap-0.5">
          <label className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">Date</label>
          <Input
            type="date"
            value={manualDate}
            onChange={(event) => setManualDate(event.target.value)}
            className="h-7 w-36 border-none bg-muted/50 px-1.5 text-xs shadow-none focus-visible:ring-1"
          />
        </div>
        <div className="flex flex-col gap-0.5">
          <label className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">Minutes</label>
          <Input
            type="number"
            min={1}
            value={manualMinutes}
            onChange={(event) => setManualMinutes(event.target.value)}
            placeholder="0"
            className="h-7 w-20 border-none bg-muted/50 px-1.5 text-right text-xs shadow-none focus-visible:ring-1"
          />
        </div>
        <Input
          value={manualNote}
          onChange={(event) => setManualNote(event.target.value)}
          placeholder="Optional note"
          className="h-7 min-w-[120px] flex-1 border-none bg-muted/50 px-1.5 text-xs shadow-none focus-visible:ring-1"
        />
        <Button type="submit" size="sm" variant="secondary" className="h-7 gap-1 text-xs" disabled={isAdding}>
          <Plus className="h-3 w-3" />
          Add
        </Button>
      </form>

      {isLoading ? (
        <p className="text-xs text-muted-foreground">Loading history...</p>
      ) : days.length === 0 ? (
        <p className="text-xs text-muted-foreground">No time logged yet.</p>
      ) : (
        <div className="space-y-2">
          {days.map(({ date, entries: dayEntries }) => (
            <div key={date}>
              <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">{date}</p>
              <ul className="mt-1 space-y-1">
                {dayEntries.map((entry) => (
                  <li key={entry.id} className="flex items-center gap-2 text-xs">
                    <SourceIcon source={entry.source} className="h-3 w-3" />
                    <span className="font-mono tabular-nums">{formatDuration(entry.minutes)}</span>
                    {entry.score != null && (
                      <span aria-hidden="true">{getScoreEmoji(entry.score)}</span>
                    )}
                    {entry.notes && <span className="truncate text-muted-foreground">{entry.notes}</span>}
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="ml-auto h-5 w-5 shrink-0"
                      onClick={() => deleteEntry(entry.id)}
                      disabled={deletingId === entry.id}
                      aria-label="Delete time entry"
                    >
                      <X className="h-3 w-3" />
                    </Button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
