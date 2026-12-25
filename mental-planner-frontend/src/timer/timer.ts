import { create } from "zustand";
import { format } from "date-fns";
import { readJson, removeItem, writeItem } from "@/lib/browserStorage";
import {
  addPendingSave,
  announceOnce,
  hasEnded,
  LEDGER_KEY,
  loggedEntryId,
  savedMinutesOf,
  sendPendingSaves,
  type TimerServer,
} from "./runSaves";

/**
 * Times one Run at a time (a Stopwatch run or a Focus session - see CONTEXT.md) and records it.
 *
 * Callers say what the user did, via `timer`, and read what to show, via the hooks in ./useRun.
 * Everything else is private to this folder. The Run lives in browser storage and is shared by
 * every open tab; getting its time to the server is ./runSaves' job.
 */

export type RunKind = "stopwatch" | "focus";

export type Run = {
  key: string;
  /** Who started it; null if they were signed out. */
  userId: string | null;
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

export type CompletedFocusSession = {
  taskId: number | null;
  runKey: string;
  durationMinutes: number;
  startedAt: string;
};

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
    userId: null,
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

/** What this tab shows. The Run itself is in browser storage. */
export const useTimerState = create<TimerState>()(() => ({ run: null, elapsedSeconds: 0 }));

const RUN_KEY = "task-timer-state-v1";

function readSharedRun(): Run | null {
  const stored = readJson<{ version?: number; state?: unknown }>(RUN_KEY);
  if (!stored?.state) return null;
  const run = stored.version === 1 ? (stored.state as { run: Run | null }).run : migrateLegacyRun(stored.state as LegacyState);
  if (!run || hasEnded(run.key)) return null;
  return { ...run, userId: run.userId ?? null, savedMinutes: Math.max(run.savedMinutes, savedMinutesOf(run.key)) };
}

function writeSharedRun(run: Run | null) {
  if (run) writeItem(RUN_KEY, JSON.stringify({ version: 1, state: { run } }));
  else removeItem(RUN_KEY);
  showSharedRun();
}

let server: TimerServer | null = null;
/** Between restore() and its cleanup. */
let open = false;
let interval: ReturnType<typeof setInterval> | null = null;
const completionListeners = new Set<(session: CompletedFocusSession) => void>();

/** Sends whatever isn't saved yet, then shows the result. */
async function send() {
  if (!server) return;
  await sendPendingSaves(server);
  showSharedRun();
}

/** Records a Run's first `seconds` against its Task and, once the Run is over, as one
 * TaskTimeEntry. Call before clearing the Run, so closing the page can't lose it in between. */
function record(run: Run, seconds: number, ending: { endedAt: string; completed: boolean } | null): void {
  const minutes = Math.round(seconds / 60);
  if (minutes === 0) return;

  addPendingSave({
    runKey: run.key,
    userId: run.userId,
    taskId: run.taskId,
    minutes,
    alreadySaved: run.savedMinutes,
    entry: ending && {
      taskId: run.taskId,
      startedAt: run.startedAt,
      endedAt: ending.endedAt,
      minutes,
      entryDate: format(new Date(run.startedAt), "yyyy-MM-dd"),
      source: run.kind === "focus" ? "FOCUS" : "STOPWATCH",
    },
  });
  if (ending?.completed) {
    const session = { taskId: run.taskId, runKey: run.key, durationMinutes: minutes, startedAt: run.startedAt };
    announceOnce(run.key, () => completionListeners.forEach((listener) => listener(session)));
  }
  void send();
}

function showSharedRun() {
  const run = readSharedRun();
  useTimerState.setState({ run, elapsedSeconds: run ? elapsedOf(run) : 0 });
  const running = open && run !== null && run.segmentStartedAt !== null;
  if (running && !interval) interval = setInterval(tick, 1000);
  if (!running && interval) {
    clearInterval(interval);
    interval = null;
  }
}

/** The current Run, after first ending it if it has reached its full length. */
function currentRun(): Run | null {
  const run = readSharedRun();
  if (!run || run.segmentStartedAt === null || run.lengthMinutes === null) return run;
  const lengthSeconds = run.lengthMinutes * 60;
  if (elapsedOf(run) < lengthSeconds) return run;

  // It may have finished a while ago, e.g. while the page was closed.
  const endedAt = run.segmentStartedAt + (lengthSeconds - run.secondsAtLastPause) * 1000;
  record(run, lengthSeconds, { endedAt: new Date(endedAt).toISOString(), completed: true });
  writeSharedRun(null);
  return null;
}

function tick() {
  currentRun();
  showSharedRun();
}

/** Ends a Run as it stood at `at`, recording all of its time. A Focus session ended this way is
 * recorded as a shorter one, without asking for a reflection. */
function end(run: Run, at = Date.now()) {
  const endedAt = (run.segmentStartedAt === null && run.lastPausedAt) || new Date(at).toISOString();
  record(run, elapsedOf(run, at), { endedAt, completed: false });
  writeSharedRun(null);
}

function begin(kind: RunKind, taskId: number | null, lengthMinutes: number | null) {
  const previous = currentRun();
  if (previous) end(previous);
  writeSharedRun({
    key: newRunKey(),
    userId: server?.userId ?? null,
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
    writeSharedRun(paused);
    record(paused, seconds, null);
  },

  resume: () => {
    const run = currentRun();
    if (run && run.segmentStartedAt === null) writeSharedRun({ ...run, segmentStartedAt: Date.now() });
  },

  /** Ends a Stopwatch run, keeping all of its time. Focus sessions finish by themselves. */
  stop: () => {
    const run = currentRun();
    if (run?.kind === "stopwatch") end(run);
  },

  /** A Task that may have been timed under a temporary id now has its real one. */
  taskSaved: (tempId: number, taskId: number) => {
    const run = currentRun();
    if (run?.taskId === tempId) writeSharedRun({ ...run, taskId });
    void send(); // time saved under the temporary id has been waiting for this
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
    record(run, run.secondsAtLastPause, {
      endedAt: run.lastPausedAt ?? new Date().toISOString(),
      completed: false,
    });
    writeSharedRun(null);
  },

  /** Called when a Focus session reaches its full length, in only one of the open tabs. */
  onFocusSessionCompleted: (listener: (session: CompletedFocusSession) => void) => {
    completionListeners.add(listener);
    return () => {
      completionListeners.delete(listener);
    };
  },

  /** The id of the TaskTimeEntry a finished Run left, saving it first if need be; null if it still
   * can't be saved. */
  savedEntryId: async (runKey: string): Promise<number | null> => {
    await send();
    return loggedEntryId(runKey);
  },

  /** App wiring: call whenever the server may be reachable again. */
  retrySaves: () => void send(),

  /** App wiring: connect before restoring, and again whenever the signed-in user changes. */
  connect: (adapter: TimerServer) => {
    server = adapter;
    void send();
  },

  /** App wiring: shows the shared Run and follows changes from other tabs, until the returned
   * cleanup is called. */
  restore: () => {
    const onStorage = ({ key }: StorageEvent) => {
      if (key === RUN_KEY || key === LEDGER_KEY || key === null) showSharedRun();
      if (key === LEDGER_KEY) server?.savedElsewhere();
    };
    window.addEventListener("storage", onStorage);
    open = true;
    tick();
    return () => {
      window.removeEventListener("storage", onStorage);
      open = false;
      showSharedRun();
    };
  },
};
