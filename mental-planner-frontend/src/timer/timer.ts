import { create } from "zustand";
import { persist } from "zustand/middleware";
import { format } from "date-fns";
import { beginFocusEntry } from "@/lib/focusEntryHandoff";
import type { TimeEntrySource } from "@/types";
import { readLedger, withSaveLock, writeLedger } from "./runLedger";

/**
 * Times one Run at a time (a Stopwatch run or a Focus session - see CONTEXT.md) and records it.
 *
 * Callers say what the user did, via `timer`, and read what to show, via the hooks in ./useRun.
 * Everything else is private to this module: what the Task's total was, which minutes are already
 * saved, when a Run is over, and what gets recorded when it is.
 */

export type RunKind = "stopwatch" | "focus";

export type Run = {
  /** Identifies this Run in the ledger and in the reflection handoff. */
  key: string;
  kind: RunKind;
  taskId: number | null;
  /** Focus sessions only. */
  lengthMinutes: number | null;
  startedAt: string;
  /** When the current unpaused stretch began (ms), or null while paused. Elapsed time is derived
   * from this rather than counted, so a throttled background tab stays accurate. */
  segmentStartedAt: number | null;
  /** Seconds from the stretches before the current one, i.e. everything up to the last pause. */
  secondsAtLastPause: number;
  lastPausedAt: string | null;
  /** Minutes of this Run already included in the Task's Actual minutes. */
  savedMinutes: number;
};

export type RunEntry = {
  taskId: number | null;
  startedAt: string;
  endedAt: string;
  minutes: number;
  entryDate: string;
  source: TimeEntrySource;
};

export type CompletedFocusSession = {
  taskId: number | null;
  runKey: string;
  durationMinutes: number;
  startedAt: string;
};

/** Where Runs are recorded. The app connects an HTTP adapter; tests connect an in-memory one. */
export interface TimerServer {
  getActualMinutes(taskId: number): Promise<number>;
  setActualMinutes(taskId: number, actualMinutes: number): Promise<void>;
  /** Resolves to the new entry's id. */
  logEntry(entry: RunEntry): Promise<number>;
  reportError(error: unknown, fallbackMessage: string): void;
}

interface TimerState {
  run: Run | null;
  /** Refreshed every second while running, so views re-render. */
  elapsedSeconds: number;
}

function newRunKey(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `run-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function elapsedOf(run: Run, at = Date.now()): number {
  const current = run.segmentStartedAt === null ? 0 : Math.floor((at - run.segmentStartedAt) / 1000);
  const total = run.secondsAtLastPause + Math.max(0, current);
  return run.lengthMinutes === null ? total : Math.min(total, run.lengthMinutes * 60);
}

/** The shape persisted before Runs existed (storage version 0). */
type LegacyState = {
  mode?: RunKind;
  activeTaskId?: number | null;
  sessionLengthMinutes?: number | null;
  startedAt?: number | null;
  elapsedWhenPaused?: number;
  firstStartedAt?: string | null;
  runKey?: string | null;
};

function migrateLegacyRun(legacy: LegacyState): Run | null {
  if (!legacy.runKey || !legacy.firstStartedAt) return null;
  const kind = legacy.mode ?? "stopwatch";
  const secondsAtLastPause = legacy.elapsedWhenPaused ?? 0;
  return {
    key: legacy.runKey,
    kind,
    taskId: legacy.activeTaskId ?? null,
    lengthMinutes: kind === "focus" ? (legacy.sessionLengthMinutes ?? null) : null,
    startedAt: legacy.firstStartedAt,
    segmentStartedAt: legacy.startedAt ?? null,
    secondsAtLastPause,
    lastPausedAt: null,
    // The old timer saved the Task's total at every pause.
    savedMinutes: Math.round(secondsAtLastPause / 60),
  };
}

export const useTimerState = create<TimerState>()(
  persist((): TimerState => ({ run: null, elapsedSeconds: 0 }), {
    name: "task-timer-state-v1",
    version: 1,
    migrate: (persisted, version) => {
      if (version !== 0) return persisted as TimerState;
      return { run: migrateLegacyRun((persisted ?? {}) as LegacyState), elapsedSeconds: 0 };
    },
    partialize: ({ run }) => ({ run }),
    // localStorage isn't available during SSR; TimerStoreBridge calls timer.restore() on mount.
    skipHydration: true,
  })
);

let server: TimerServer | null = null;
let interval: ReturnType<typeof setInterval> | null = null;
const completionListeners = new Set<(session: CompletedFocusSession) => void>();

/** Records a Run's first `seconds`: adds whatever isn't saved yet to its Task and, once the Run is
 * over, logs it as one TaskTimeEntry. */
function record(run: Run, seconds: number, ending: { endedAt: string; completed: boolean } | null): void {
  const minutes = Math.round(seconds / 60);

  withSaveLock(async () => {
    if (!server) return;
    const target = server;
    const ledger = readLedger(run.key);
    if (ledger.ended) {
      // Another tab already recorded this Run, so stop showing this tab's leftover copy.
      if (useTimerState.getState().run?.key === run.key) show(null);
      return;
    }

    if (ending) {
      writeLedger(run.key, { ended: true });
      if (minutes > 0) logRun(target, run, minutes, ending);
    }

    const alreadySaved = Math.max(ledger.savedMinutes, run.savedMinutes);
    if (run.taskId === null || minutes <= alreadySaved) return;
    try {
      // Read at the last moment: any total the page holds may be stale, and time may have been
      // added by hand since this Run began.
      const total = await target.getActualMinutes(run.taskId);
      await target.setActualMinutes(run.taskId, total + minutes - alreadySaved);
      writeLedger(run.key, { savedMinutes: minutes });
      const current = useTimerState.getState().run;
      if (current?.key === run.key) {
        useTimerState.setState({ run: { ...current, savedMinutes: minutes } });
      }
    } catch (error) {
      // Not marked as saved, so the Run's next save includes these minutes.
      target.reportError(error, "Unable to save tracked time.");
    }
  });
}

function logRun(target: TimerServer, run: Run, minutes: number, ending: { endedAt: string; completed: boolean }) {
  const entryId = target
    .logEntry({
      taskId: run.taskId,
      startedAt: run.startedAt,
      endedAt: ending.endedAt,
      minutes,
      entryDate: format(new Date(run.startedAt), "yyyy-MM-dd"),
      source: run.kind === "focus" ? "FOCUS" : "STOPWATCH",
    })
    .catch((error: unknown) => {
      target.reportError(error, "Unable to save time entry.");
      return null;
    });

  if (ending.completed) {
    beginFocusEntry(run.key, entryId);
    const session = { taskId: run.taskId, runKey: run.key, durationMinutes: minutes, startedAt: run.startedAt };
    completionListeners.forEach((listener) => listener(session));
  }
}

function stopTicking() {
  if (interval) clearInterval(interval);
  interval = null;
}

function show(run: Run | null) {
  stopTicking();
  useTimerState.setState({ run, elapsedSeconds: run ? elapsedOf(run) : 0 });
  if (run && run.segmentStartedAt !== null) interval = setInterval(tick, 1000);
}

/** The current Run, after first ending it if it has reached its full length. */
function currentRun(): Run | null {
  const { run } = useTimerState.getState();
  if (!run || run.segmentStartedAt === null || run.lengthMinutes === null) return run;
  const lengthSeconds = run.lengthMinutes * 60;
  if (elapsedOf(run) < lengthSeconds) return run;

  // It may have finished a while ago, e.g. while the page was closed.
  const endedAt = run.segmentStartedAt + (lengthSeconds - run.secondsAtLastPause) * 1000;
  show(null);
  record(run, lengthSeconds, { endedAt: new Date(endedAt).toISOString(), completed: true });
  return null;
}

function tick() {
  const run = currentRun();
  if (run) useTimerState.setState({ elapsedSeconds: elapsedOf(run) });
}

/** Ends a Run as it stood at `at`, recording all of its time. A Focus session ended this way is
 * recorded as a shorter one, without asking for a reflection. */
function end(run: Run, at = Date.now()) {
  show(null);
  const endedAt = (run.segmentStartedAt === null && run.lastPausedAt) || new Date(at).toISOString();
  record(run, elapsedOf(run, at), { endedAt, completed: false });
}

function begin(kind: RunKind, taskId: number | null, lengthMinutes: number | null) {
  const previous = currentRun();
  if (previous) end(previous);
  show({
    key: newRunKey(),
    kind,
    taskId,
    lengthMinutes,
    startedAt: new Date().toISOString(),
    segmentStartedAt: Date.now(),
    secondsAtLastPause: 0,
    lastPausedAt: null,
    savedMinutes: 0,
  });
}

export const timer = {
  /** Starts a new Stopwatch run, interrupting (and recording) any other Run. */
  startStopwatch: (taskId: number) => begin("stopwatch", taskId, null),

  /** Starts a new Focus session, interrupting (and recording) any other Run. */
  startFocus: (taskId: number | null, minutes: number) => begin("focus", taskId, minutes),

  /** Saves the time so far without ending the Run. */
  pause: () => {
    const run = currentRun();
    if (!run || run.segmentStartedAt === null) return;
    const seconds = elapsedOf(run);
    const paused = {
      ...run,
      segmentStartedAt: null,
      secondsAtLastPause: seconds,
      lastPausedAt: new Date().toISOString(),
    };
    show(paused);
    record(paused, seconds, null);
  },

  resume: () => {
    const run = currentRun();
    if (run && run.segmentStartedAt === null) show({ ...run, segmentStartedAt: Date.now() });
  },

  /** Ends a Stopwatch run, keeping all of its time. Focus sessions finish by themselves. */
  stop: () => {
    const run = currentRun();
    if (run?.kind === "stopwatch") end(run);
  },

  /** Ends the Run if it was timing this Task. */
  taskCompleted: (taskId: number) => {
    const run = currentRun();
    if (run?.taskId === taskId) end(run);
  },

  /** Ends the Run if it was timing this Task, keeping its time without a Task. Call once the Task
   * is really gone, with the time the user deleted it. */
  taskDeleted: (taskId: number, deletedAt: number) => {
    const run = currentRun();
    if (run?.taskId === taskId) end({ ...run, taskId: null }, deletedAt);
  },

  /** Ends the Run, discarding only the time since its last pause. */
  cancel: () => {
    const run = currentRun();
    if (!run) return;
    show(null);
    record(run, run.secondsAtLastPause, {
      endedAt: run.lastPausedAt ?? new Date().toISOString(),
      completed: false,
    });
  },

  /** Called when a Focus session reaches its full length, in the tab that recorded it. */
  onFocusSessionCompleted: (listener: (session: CompletedFocusSession) => void) => {
    completionListeners.add(listener);
    return () => {
      completionListeners.delete(listener);
    };
  },

  /** App wiring: connect before restoring, so a session that finished while closed is recorded. */
  connect: (adapter: TimerServer) => {
    server = adapter;
  },
  restore: async () => {
    await useTimerState.persist.rehydrate();
    const run = currentRun();
    if (run) show(readLedger(run.key).ended ? null : run);
  },
};
