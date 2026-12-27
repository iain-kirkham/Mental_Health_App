'use client'

import { useState } from 'react'
import { Expand, Pause, Play, Square } from 'lucide-react'
import { ColorWash } from '@/components/focus/ColorWash'
import { TimeLeft } from '@/components/focus/TimeLeft'
import PillToggle from '@/components/PillToggle'
import TaskTimeHistory from '@/components/time/TaskTimeHistory'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useChannelColor } from '@/hooks/useChannelColor'
import { CHANNEL_COLORS } from '@/lib/channel-color'
import { replan } from '@/lib/time-box'
import { cn, formatHoursAndMinutes } from '@/lib/utils'
import { useTaskActions } from '@/tasks/taskActions'
import { timer } from '@/timer/timer'
import { FOCUS_PRESETS_MINUTES, useTaskRun } from '@/timer/useRun'
import type { TaskResponseDTO } from '@/types'

/** An amount of time in words, which turns into a text box when clicked. */
function EditableMinutes({
  minutes,
  suffix,
  emptyLabel,
  onSave,
}: {
  minutes: number
  /** What the time is, e.g. "planned". */
  suffix: string
  /** Shown instead of zero. */
  emptyLabel?: string
  onSave: (minutes: number) => void
}) {
  const [draft, setDraft] = useState<string | null>(null)

  const commit = () => {
    if (draft === null) return
    setDraft(null)
    const parsed = Math.max(0, Math.round(Number(draft) || 0))
    if (parsed !== minutes) onSave(parsed)
  }

  if (draft !== null) {
    return (
      <span className="inline-flex items-center gap-1.5">
        <Input
          type="number"
          min={0}
          autoFocus
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onBlur={commit}
          onKeyDown={(event) => {
            if (event.key === 'Enter') commit()
          }}
          aria-label={`Minutes ${suffix}`}
          className="h-7 w-20 px-2 text-base shadow-none"
        />
        min {suffix}
      </span>
    )
  }
  return (
    <button
      type="button"
      onClick={() => setDraft(minutes > 0 ? String(minutes) : '')}
      className="rounded-sm underline decoration-muted-foreground/50 decoration-dotted underline-offset-4 hover:decoration-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {minutes === 0 && emptyLabel ? emptyLabel : `${formatHoursAndMinutes(minutes)} ${suffix}`}
    </button>
  )
}

/** A Task's time: what it has taken, what was planned, and whatever is timing it now. */
export default function TaskTimePanel({ task }: { task: TaskResponseDTO }) {
  const { updateTask, correctActualMinutes, openFocus } = useTaskActions()
  const { focus, stopwatch, liveActualSeconds, defaultMinutes } = useTaskRun(task)
  const [chosenMinutes, setChosenMinutes] = useState<number | null>(null)
  const [showHistory, setShowHistory] = useState(false)
  const channelColor = useChannelColor(task.category)
  const color = task.category ? channelColor : CHANNEL_COLORS[0]

  const sessionMinutes = chosenMinutes ?? defaultMinutes
  const lengths = [...new Set([...FOCUS_PRESETS_MINUTES, defaultMinutes])].sort((a, b) => a - b)
  const planned = task.plannedMinutes ?? 0

  return (
    <section aria-label="Time" className={cn('relative overflow-hidden rounded-lg border bg-card', color.cardBorder)}>
      {focus && (
        <ColorWash
          secondsLeft={focus.secondsLeft ?? 0}
          lengthSeconds={focus.lengthSeconds ?? 0}
          running={focus.running}
          colorClass={color.dot}
        />
      )}
      <div className="relative space-y-4 p-4 sm:p-5">
        <p className={cn('flex min-h-8 flex-wrap items-center text-base text-foreground', planned > 0 ? 'gap-x-1.5' : 'gap-x-4')}>
          {liveActualSeconds !== null ? (
            // Whole minutes, so that nothing ticks.
            <span>{formatHoursAndMinutes(Math.max(0, Math.floor(liveActualSeconds / 60)))} spent</span>
          ) : (
            <EditableMinutes
              minutes={task.actualMinutes}
              suffix="spent"
              onSave={(minutes) => correctActualMinutes(task.id, minutes)}
            />
          )}
          {planned > 0 && <span className="text-muted-foreground">of</span>}
          <EditableMinutes
            minutes={planned}
            suffix="planned"
            emptyLabel="Add planned time"
            onSave={(minutes) => updateTask(task.id, replan(task, minutes))}
          />
        </p>

        {focus && <TimeLeft secondsLeft={focus.secondsLeft ?? 0} running={focus.running} />}
        {stopwatch && <p className="text-lg text-foreground">{stopwatch.running ? 'Stopwatch running' : 'Stopwatch paused'}</p>}
        {!focus && !stopwatch && (
          <PillToggle
            label="Session length"
            roomy
            options={lengths.map((minutes) => ({ label: `${minutes} min`, value: minutes }))}
            value={sessionMinutes}
            onChange={setChosenMinutes}
          />
        )}

        <div className="flex flex-wrap items-center gap-2">
          {focus || stopwatch ? (
            <>
              <Button
                type="button"
                variant="secondary"
                onClick={() => ((focus ?? stopwatch)!.running ? timer.pause() : timer.resume())}
              >
                {(focus ?? stopwatch)!.running ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}
                {(focus ?? stopwatch)!.running ? 'Pause' : 'Resume'}
              </Button>
              {focus ? (
                <Button type="button" variant="ghost" onClick={() => timer.cancel()}>
                  Cancel session
                </Button>
              ) : (
                <Button type="button" variant="ghost" onClick={() => timer.stop()}>
                  <Square aria-hidden="true" />
                  Stop
                </Button>
              )}
            </>
          ) : (
            <>
              <Button type="button" onClick={() => timer.startFocus(task.id, sessionMinutes)}>
                <Play aria-hidden="true" />
                Start session
              </Button>
              <Button type="button" variant="ghost" onClick={() => timer.startStopwatch(task.id)}>
                Start stopwatch
              </Button>
            </>
          )}
          <div className="-ml-3 flex sm:-mr-3 sm:ml-auto">
            <Button type="button" variant="ghost" className="px-3" onClick={() => openFocus(task)}>
              <Expand aria-hidden="true" />
              Focus mode
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="px-3"
              aria-expanded={showHistory}
              onClick={() => setShowHistory(!showHistory)}
            >
              Time history
            </Button>
          </div>
        </div>
        {focus && <p className="text-sm text-foreground">Cancelling drops the time since your last pause.</p>}

        {showHistory && <TaskTimeHistory taskId={task.id} />}
      </div>
    </section>
  )
}
