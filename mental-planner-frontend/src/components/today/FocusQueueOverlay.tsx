'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import * as DialogPrimitive from '@radix-ui/react-dialog'
import { CheckCircle2, Circle, PanelLeftClose, PanelLeftOpen, Pause, Play, Plus, X } from 'lucide-react'
import { CHANNEL_COLORS } from '@/lib/channel-color'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Checkbox, CHECKED_DONE } from '@/components/ui/checkbox'
import { Textarea } from '@/components/ui/textarea'
import { ColorWash } from '@/components/focus/ColorWash'
import { TimeLeft } from '@/components/focus/TimeLeft'
import { useChannelColor } from '@/hooks/useChannelColor'
import { useDebouncedCommit } from '@/hooks/useDebouncedCommit'
import { useKeyedDraft } from '@/hooks/useKeyedDraft'
import { useMediaQuery } from '@/hooks/useMediaQuery'
import { timer } from '@/timer/timer'
import { FOCUS_PRESETS_MINUTES, useTaskRun } from '@/timer/useRun'
import { useTaskActions } from '@/tasks/taskActions'
import type { TaskResponseDTO } from '@/types'

const NOTES_SAVE_DEBOUNCE_MS = 600
const KEY = 'rounded border border-border bg-card px-1 py-0.5 font-sans'
const LABEL = 'block text-base font-semibold tracking-tight text-foreground'

interface FocusQueueOverlayProps {
  open: boolean
  /** Today's full task list (completed included) - the left queue shows all of it, checking off
   * completed ones, while the center stage and keyboard cycling only ever land on open tasks. */
  tasks: TaskResponseDTO[]
  /** Task to land on when the overlay opens (e.g. a per-task "Focus" button), instead of
   * defaulting to the first open task in the queue. */
  initialTaskId?: number | null
  onOpenChange: (open: boolean) => void
}

export default function FocusQueueOverlay({
  open,
  tasks,
  initialTaskId = null,
  onOpenChange,
}: FocusQueueOverlayProps) {
  const { setTaskCompletion, updateSubtask, addSubtask, updateTask } = useTaskActions()
  const [requestedTaskId, setRequestedTaskId] = useState<number | null>(null)
  const [celebrating, setCelebrating] = useState(false)
  // Beside the task where there is room. On a phone it slides over the task, so only when asked for.
  const isWide = useMediaQuery('(min-width: 768px)')
  const [queueChoice, setQueueChoice] = useState<boolean | null>(null)
  const queueShown = queueChoice ?? isWide
  const [addingSubtask, setAddingSubtask] = useState(false)
  const [subtaskTitle, setSubtaskTitle] = useState('')

  // The dialog stays mounted (open is just a prop), so the queue pointer must be re-seeded from
  // initialTaskId each time it opens - otherwise opening on task A, closing, then opening on task
  // B via its own "Focus" button would still land on wherever task A left the pointer. Tracked via
  // the react.dev "adjusting state when a prop changes" pattern (state, not a ref, so the
  // compiler-aware lint allows reading it during render).
  const [wasOpen, setWasOpen] = useState(open)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open && requestedTaskId !== initialTaskId) setRequestedTaskId(initialTaskId)
    if (open && !isWide) setQueueChoice(null)
  }

  const openTasks = tasks.filter((t) => !t.completed)

  // The queue pointer falls back to the first open task whenever the requested one isn't
  // available (completed, deleted, or this being the first render) - computed directly during
  // render rather than synced back via an effect.
  const currentTaskId =
    requestedTaskId !== null && openTasks.some((t) => t.id === requestedTaskId)
      ? requestedTaskId
      : openTasks[0]?.id ?? null

  const currentIndex = openTasks.findIndex((t) => t.id === currentTaskId)
  const task = currentIndex >= 0 ? openTasks[currentIndex] : null
  const channelColor = useChannelColor(task?.category)
  const color = task?.category ? channelColor : CHANNEL_COLORS[0]

  const { focus: session, defaultMinutes } = useTaskRun(task)
  const hasSession = session !== null
  const running = session?.running ?? false
  // Keyed by task id (like notesDraft below) since this overlay stays mounted across the whole
  // queue - a bare useState would leak the previous task's manual choice onto the next one.
  const [selectedPreset, setManualPresetMinutes] = useKeyedDraft(task?.id ?? null, defaultMinutes)
  const [customMinutesInput, setCustomDraftText, resetCustomDraft] = useKeyedDraft(task?.id ?? null, '')

  const startPause = () => {
    if (!task) return
    if (running) timer.pause()
    else if (session) timer.resume()
    else timer.startFocus(task.id, selectedPreset)
  }

  const goTo = (delta: number) => {
    if (openTasks.length === 0) return
    const nextIndex = (currentIndex + delta + openTasks.length) % openTasks.length
    setRequestedTaskId(openTasks[nextIndex].id)
  }

  const markDone = () => {
    if (!task) return
    setCelebrating(true)
    setTaskCompletion(task.id, true)
    setTimeout(() => {
      setCelebrating(false)
      // Falls back to the (now-updated) first open task once the completed one drops out.
      setRequestedTaskId(null)
    }, 650)
  }

  const handleAddSubtask = (event: FormEvent) => {
    event.preventDefault()
    if (!task || !subtaskTitle.trim()) return
    addSubtask(task.id, subtaskTitle)
    setSubtaskTitle('')
    setAddingSubtask(false)
  }

  // Notes are edited locally and flushed to the parent on a short debounce, rather than on every
  // keystroke, so a fast typist doesn't trigger a save request per character. The draft is keyed
  // by task id so it's only shown while that same task is on screen - no effect needed to reset
  // it when the focused task changes, since a stale draft simply stops matching.
  const [notesValue, setNotesDraftValue] = useKeyedDraft(task?.id ?? null, task?.description ?? '')
  const commitNotes = useDebouncedCommit(NOTES_SAVE_DEBOUNCE_MS)
  const handleNotesChange = (value: string) => {
    if (!task) return
    setNotesDraftValue(value)
    commitNotes(value, (v) => updateTask(task.id, { description: v }))
  }

  // Latest callback lives in a ref so the keydown listener can stay bound for the whole time the
  // overlay is open instead of being torn down and rebound every time the timer ticks.
  const startPauseRef = useRef(startPause)
  useEffect(() => {
    startPauseRef.current = startPause
  })
  const goToRef = useRef(goTo)
  useEffect(() => {
    goToRef.current = goTo
  })

  useEffect(() => {
    if (!open) return
    const handler = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      if (target && ['INPUT', 'TEXTAREA'].includes(target.tagName)) return
      if (event.code === 'Space') {
        // Space presses a button that was reached with the keyboard.
        if (target?.matches('button:focus-visible')) return
        event.preventDefault()
        startPauseRef.current()
      } else if (event.key === 'j' || event.key === 'ArrowDown') {
        event.preventDefault()
        goToRef.current(1)
      } else if (event.key === 'k' || event.key === 'ArrowUp') {
        event.preventDefault()
        goToRef.current(-1)
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [open])

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-background data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <DialogPrimitive.Content
          className="fixed inset-0 z-50 flex outline-none data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95"
          onEscapeKeyDown={() => onOpenChange(false)}
        >
          <DialogPrimitive.Title className="sr-only">Focus mode{task ? `: ${task.title || 'this task'}` : ''}</DialogPrimitive.Title>

          {/* Left panel - today's queue, muted relative to center stage, checking off completed tasks. */}
          {queueShown && !isWide && (
            <div aria-hidden="true" onClick={() => setQueueChoice(false)} className="absolute inset-0 z-20 bg-background/80" />
          )}
          <aside
            id="focus-queue"
            inert={!queueShown}
            className={cn(
              'flex h-full shrink-0 flex-col overflow-hidden bg-card transition-[width] duration-200 max-md:absolute max-md:inset-y-0 max-md:left-0 max-md:z-30 max-md:shadow-xl md:bg-card/60',
              queueShown ? 'w-72 border-r border-border' : 'w-0'
            )}
          >
            <div className="flex w-72 items-center justify-between gap-2 px-4 pt-5">
              <span className="text-base font-semibold tracking-tight text-foreground">Today&apos;s tasks</span>
            </div>
            <div className="mt-2 w-72 flex-1 overflow-y-auto px-2 pb-4">
              {tasks.length === 0 ? (
                <p className="px-2 py-4 text-sm text-muted-foreground">Nothing scheduled today.</p>
              ) : (
                <ul className="space-y-0.5">
                  {tasks.map((t) => {
                    const isActive = !t.completed && t.id === currentTaskId
                    return (
                      <li key={t.id}>
                        <button
                          type="button"
                          onClick={() => {
                            setRequestedTaskId(t.id)
                            if (!isWide) setQueueChoice(false)
                          }}
                          disabled={t.completed}
                          className={cn(
                            'flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-sm transition-colors max-md:py-3',
                            isActive
                              ? 'bg-primary/15 text-foreground'
                              : t.completed
                                ? 'cursor-default text-muted-foreground/60'
                                : 'text-muted-foreground hover:bg-accent/60 hover:text-foreground'
                          )}
                        >
                          {t.completed ? (
                            <CheckCircle2 className="h-4 w-4 shrink-0 text-status-done" />
                          ) : (
                            <Circle className={cn('h-4 w-4 shrink-0', isActive ? 'text-primary' : 'text-muted-foreground/50')} />
                          )}
                          <span className={cn('truncate', t.completed && 'line-through')}>{t.title || 'Untitled task'}</span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>
          </aside>

          <div className="relative flex min-w-0 flex-1 flex-col overflow-y-auto bg-background">
            <button
              type="button"
              onClick={() => setQueueChoice(!queueShown)}
              className="absolute left-4 top-4 z-10 flex items-center gap-2 rounded-full p-2 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              aria-label={queueShown ? "Hide today's tasks" : "Show today's tasks"}
              aria-expanded={queueShown}
              aria-controls="focus-queue"
            >
              {queueShown ? <PanelLeftClose className="h-5 w-5" /> : <PanelLeftOpen className="h-5 w-5" />}
              <span className="md:hidden">Today&apos;s tasks</span>
            </button>

            <DialogPrimitive.Close
              className="absolute right-4 top-4 z-10 rounded-full p-2.5 text-muted-foreground opacity-70 transition-opacity hover:bg-accent hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              aria-label="Exit focus mode"
            >
              <X className="h-5 w-5" />
            </DialogPrimitive.Close>

            {task ? (
              <div className="mx-auto grid w-full max-w-4xl gap-x-10 gap-y-6 px-5 pb-10 pt-20 sm:px-12 lg:grid-cols-[minmax(0,1fr)_16rem] lg:grid-rows-[auto_1fr]">
                  <div className="min-w-0 space-y-2">
                    {task.category && (
                      <span className={cn('inline-block rounded-full px-2 py-0.5 text-[11px] font-medium', channelColor.pill)}>
                        #{task.category}
                      </span>
                    )}
                    <h1 className="break-words text-3xl font-semibold leading-tight tracking-tight text-foreground">{task.title || 'Untitled task'}</h1>
                  </div>

                {/* Under the title on a phone, and beside everything where there is room. */}
                <div className="self-start rounded-lg bg-card shadow-md lg:col-start-2 lg:row-span-2 lg:row-start-1">
                <div className={cn('relative flex flex-col gap-4 overflow-hidden rounded-lg border p-5 lg:min-h-80', color.cardBorder, color.cardFill)}>
                  {session && (
                    <ColorWash
                      secondsLeft={session.secondsLeft ?? 0}
                      lengthSeconds={session.lengthSeconds ?? 0}
                      running={running}
                      colorClass={color.dot}
                    />
                  )}
                  {celebrating && (
                    <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
                      <span className="absolute h-16 w-16 animate-ping rounded-full bg-status-done/30" />
                      <CheckCircle2 className="relative h-10 w-10 text-status-done duration-300 animate-in zoom-in-50 fade-in" />
                    </div>
                  )}

                  <div className="relative">
                    {session ? (
                      <TimeLeft secondsLeft={session.secondsLeft ?? 0} running={running} />
                    ) : (
                      <p className="text-lg text-foreground">{selectedPreset} minutes</p>
                    )}
                  </div>

                  {!hasSession && (
                    <div className="flex items-center justify-between gap-1 rounded-full bg-muted/60 p-1" role="group" aria-label="Session length">
                      {FOCUS_PRESETS_MINUTES.map((minutes) => (
                        <button
                          key={minutes}
                          type="button"
                          aria-pressed={selectedPreset === minutes && customMinutesInput === ''}
                          onClick={() => {
                            if (!task) return
                            setManualPresetMinutes(minutes)
                            resetCustomDraft()
                          }}
                          className={cn(
                            'rounded-full px-2.5 py-1 text-xs max-lg:flex-1 max-lg:py-2.5 max-lg:text-sm tabular-nums transition-colors',
                            selectedPreset === minutes && customMinutesInput === ''
                              ? 'bg-primary text-primary-foreground'
                              : 'text-muted-foreground hover:text-foreground'
                          )}
                        >
                          {minutes}m
                        </button>
                      ))}
                      <input
                        type="text"
                        inputMode="numeric"
                        value={customMinutesInput}
                        onChange={(event) => {
                          if (!task) return
                          const digitsOnly = event.target.value.replace(/\D/g, '').slice(0, 3)
                          setCustomDraftText(digitsOnly)
                          const parsed = Number(digitsOnly)
                          if (parsed > 0) setManualPresetMinutes(Math.min(parsed, 300))
                        }}
                        placeholder="custom"
                        aria-label="Custom session length in minutes"
                        className={cn(
                          'w-16 rounded-full bg-transparent px-2 py-1 text-center text-xs max-lg:flex-1 max-lg:py-2.5 max-lg:text-sm tabular-nums outline-none placeholder:text-muted-foreground/60',
                          customMinutesInput !== '' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground'
                        )}
                      />
                    </div>
                  )}

                  <div className="relative flex flex-col gap-2 lg:mt-auto">
                    <Button type="button" size="lg" onClick={startPause} className="w-full">
                      {running ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}
                      {running ? 'Pause' : hasSession ? 'Resume' : 'Start session'}
                    </Button>
                    {hasSession && (
                      <Button type="button" variant="ghost" size="lg" onClick={() => timer.cancel()} className="w-full hover:bg-card/70">
                        Cancel session
                      </Button>
                    )}
                  </div>

                  <p className="relative hidden text-xs leading-relaxed text-foreground lg:block pointer-coarse:hidden">
                    <kbd className={KEY}>Space</kbd> starts or pauses. <kbd className={KEY}>J</kbd> and{' '}
                    <kbd className={KEY}>K</kbd> switch task.
                  </p>
                </div>
                </div>

                <div className="min-w-0 space-y-6">
                  <div className="space-y-1.5">
                    <h2 className={LABEL}>Subtasks</h2>
                    <ul className="flex flex-col gap-1">
                      {task.subtasks.map((subtask) => (
                        <li key={subtask.id}>
                          <label className="-ml-2 flex w-full cursor-pointer items-center gap-2.5 rounded-md px-2 py-2 text-base transition-colors hover:bg-accent/50">
                            <Checkbox
                              checked={subtask.completed}
                              onCheckedChange={(checked) => updateSubtask(task.id, subtask.id, { completed: checked === true })}
                              className={cn('h-5 w-5 rounded-full', CHECKED_DONE)}
                            />
                            <span className={cn('min-w-0 break-words text-foreground', subtask.completed && 'text-muted-foreground line-through')}>
                              {subtask.title}
                            </span>
                          </label>
                        </li>
                      ))}
                      {addingSubtask ? (
                        <form onSubmit={handleAddSubtask}>
                          <input
                            autoFocus
                            value={subtaskTitle}
                            onChange={(event) => setSubtaskTitle(event.target.value)}
                            onBlur={() => {
                              if (subtaskTitle.trim()) addSubtask(task.id, subtaskTitle)
                              setSubtaskTitle('')
                              setAddingSubtask(false)
                            }}
                            onKeyDown={(event) => {
                              if (event.key === 'Escape') {
                                setSubtaskTitle('')
                                setAddingSubtask(false)
                              }
                            }}
                            placeholder="Subtask title"
                            aria-label="Subtask title"
                            className="ml-5.5 h-9 w-full max-w-xs rounded-md border-none bg-card px-2 text-base text-foreground shadow-none outline-none focus-visible:ring-1 focus-visible:ring-ring"
                          />
                        </form>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setAddingSubtask(true)}
                          className="flex items-center gap-1.5 -ml-2 self-start rounded-md px-2 py-2 text-sm text-muted-foreground hover:bg-accent/50 hover:text-foreground"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Add subtask
                        </button>
                      )}
                    </ul>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="focus-notes" className={LABEL}>Notes</label>
                    <Textarea
                      id="focus-notes"
                      value={notesValue}
                      onChange={(event) => handleNotesChange(event.target.value)}
                      placeholder="Jot down notes while you work"
                      className="min-h-28 resize-none rounded-lg border-none bg-card p-3 text-sm leading-relaxed text-foreground shadow-none focus-visible:ring-1"
                    />
                  </div>

                  <Button type="button" size="lg" onClick={markDone} className="bg-status-done text-background hover:bg-status-done/90">
                    <CheckCircle2 aria-hidden="true" />
                    Mark done
                  </Button>
                </div>

              </div>
            ) : (
              <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
                <CheckCircle2 className="h-12 w-12 text-status-done" />
                <h2 className="text-2xl font-semibold text-foreground">All done for today</h2>
                <p className="text-sm text-muted-foreground">Nothing left on today&apos;s list. Nice work.</p>
              </div>
            )}
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}
