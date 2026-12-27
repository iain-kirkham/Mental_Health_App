'use client'

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { formatDateTime } from '@/lib/utils'
import WithdrawMoodConsent from '@/components/mood/WithdrawMoodConsent'
import { MOOD_OPTIONS } from '@/components/mood/MoodSelector'
import { useMoodEntries, useWaitingMoodEntries } from '@/mood/useMoodJournal'
import type { MoodEntryCreationDTO } from '@/types'

function getMoodOption(score: number) {
  return MOOD_OPTIONS.find((option) => option.value === score)
}

export default function MoodHistory() {
  const { entries, isLoading, errorMessage, deleteEntry, deletingId } = useMoodEntries()
  const waiting = [...useWaitingMoodEntries()].reverse()

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl">Your journal</CardTitle>
        <CardDescription>
          {entries.length} recorded {entries.length === 1 ? 'entry' : 'entries'}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {errorMessage ? (
          <p className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {errorMessage}
          </p>
        ) : null}

        {waiting.length > 0 && (
          <ul className="space-y-3" aria-label="Not saved yet">
            {waiting.map((entry) => (
              <MoodRow key={entry.dateTime} entry={entry}>
                <Badge variant="outline">Not saved yet</Badge>
              </MoodRow>
            ))}
          </ul>
        )}

        {isLoading ? (
          <p className="text-sm text-muted-foreground">Loading entries...</p>
        ) : entries.length === 0 ? (
          waiting.length === 0 && !errorMessage && (
            <p className="text-sm text-muted-foreground">No entries yet. Log a mood to start your journal.</p>
          )
        ) : (
          <ul className="space-y-3">
            {entries.map((entry) => (
              <MoodRow key={entry.id} entry={entry}>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => deleteEntry(entry.id)}
                  disabled={deletingId === entry.id}
                >
                  {deletingId === entry.id ? 'Deleting...' : 'Delete'}
                </Button>
              </MoodRow>
            ))}
          </ul>
        )}
        <WithdrawMoodConsent hasEntries={entries.length > 0} />
      </CardContent>
    </Card>
  )
}

function MoodRow({ entry, children }: { entry: MoodEntryCreationDTO; children: React.ReactNode }) {
  const moodOption = getMoodOption(entry.moodScore)
  return (
    <li className="rounded-md border border-border p-4 space-y-2">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="text-2xl" aria-hidden="true">
            {moodOption?.icon}
          </span>
          <div>
            <p className="text-sm font-medium text-foreground">
              {moodOption?.label ?? `Mood: ${entry.moodScore}`}
            </p>
            <p className="text-xs text-muted-foreground">
              {formatDateTime(entry.dateTime)}
            </p>
          </div>
        </div>
        {children}
      </div>

      {entry.factors && entry.factors.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {entry.factors.map((factor) => (
            <Badge key={factor} variant="secondary">
              {factor}
            </Badge>
          ))}
        </div>
      ) : null}

      {entry.notes ? (
        <p className="text-sm text-foreground whitespace-pre-wrap">
          {entry.notes}
        </p>
      ) : null}
    </li>
  )
}
