'use client'

import { useEffect, useRef } from 'react'
import * as DialogPrimitive from '@radix-ui/react-dialog'
import { Pause, Play, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import PillToggle from '@/components/PillToggle'
import { Button } from '@/components/ui/button'
import { ColorWash } from '@/components/focus/ColorWash'
import { TimeLeft } from '@/components/focus/TimeLeft'
import { useChannelColor } from '@/hooks/useChannelColor'
import { useKeyedDraft } from '@/hooks/useKeyedDraft'
import { timer } from '@/timer/timer'
import { FOCUS_PRESETS_MINUTES, useTaskRun } from '@/timer/useRun'
import type { TaskResponseDTO } from '@/types'


interface FocusModeOverlayProps {
  task: TaskResponseDTO | null
  onOpenChange: (open: boolean) => void
}

export default function FocusModeOverlay({ task, onOpenChange }: FocusModeOverlayProps) {
  const { focus: session, defaultMinutes } = useTaskRun(task)
  const channelColor = useChannelColor(task?.category)
  const hasSession = session !== null
  const running = session?.running ?? false
  // Keyed by task id since this overlay stays mounted across different tasks (task changes via
  // prop, no remount) - a bare useState would leak the previous task's manual choice forward.
  const [selectedPreset, setManualPresetMinutes] = useKeyedDraft(task?.id ?? null, defaultMinutes)

  // A session that was active for this task and then vanished (completed or cancelled) means the
  // the Focus session's own lifecycle ended it - the reflection prompt (FocusReflection) takes over
  // from here, so this overlay should step aside rather than sit open showing a reset 0:00 ring.
  const hadSessionRef = useRef(false)
  useEffect(() => {
    if (hadSessionRef.current && !hasSession) {
      onOpenChange(false)
    }
    hadSessionRef.current = hasSession
  }, [hasSession, onOpenChange])

  if (!task) return null

  const lengths = [...new Set([...FOCUS_PRESETS_MINUTES, defaultMinutes])].sort((a, b) => a - b)

  const startPause = () => {
    if (running) timer.pause()
    else if (session) timer.resume()
    else timer.startFocus(task.id, selectedPreset)
  }

  return (
    <DialogPrimitive.Root open onOpenChange={(open) => !open && onOpenChange(false)}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-background/97 backdrop-blur-sm data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <DialogPrimitive.Content
          className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-12 px-6 outline-none data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95"
          onEscapeKeyDown={() => onOpenChange(false)}
        >
          {session && (
            <ColorWash
              secondsLeft={session.secondsLeft ?? 0}
              lengthSeconds={session.lengthSeconds ?? 0}
              running={running}
              colorClass={task.category ? channelColor.dot : 'bg-primary'}
            />
          )}
          <DialogPrimitive.Title className="sr-only">Focus on {task.title || 'this task'}</DialogPrimitive.Title>

          <DialogPrimitive.Close
            className="absolute right-6 top-6 rounded-full p-2.5 text-muted-foreground opacity-70 transition-opacity hover:bg-accent hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            aria-label="Exit focus mode"
          >
            <X className="h-5 w-5" />
          </DialogPrimitive.Close>

          <div className="relative flex max-w-xl flex-col items-center gap-2 text-center">
            {task.category && (
              <span className={cn('rounded-full px-2.5 py-1 text-xs font-medium', channelColor.pill)}>#{task.category}</span>
            )}
            <h2 className="break-words text-3xl font-semibold leading-tight tracking-tight text-foreground">{task.title || 'Untitled task'}</h2>
          </div>

          {session && (
            <div className="relative text-center">
              <TimeLeft secondsLeft={session.secondsLeft ?? 0} running={running} />
            </div>
          )}

          <div className="relative flex flex-col items-center gap-5">
            {!hasSession && (
              <PillToggle
                label="Session length"
                roomy
                options={lengths.map((minutes) => ({ label: `${minutes} min`, value: minutes }))}
                value={selectedPreset}
                onChange={setManualPresetMinutes}
              />
            )}

            <div className="flex flex-wrap items-center justify-center gap-2">
              <Button type="button" size="lg" onClick={startPause}>
                {running ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}
                {running ? 'Pause' : hasSession ? 'Resume' : 'Start session'}
              </Button>
              {hasSession && (
                <Button type="button" variant="ghost" size="lg" onClick={() => timer.cancel()} className="hover:bg-card/70">
                  Cancel session
                </Button>
              )}
            </div>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}
