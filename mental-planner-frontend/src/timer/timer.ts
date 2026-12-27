import { create } from "zustand";
import { format } from "date-fns";
import { readJson, removeItem, writeItem } from "@/lib/browserStorage";
import { hadEnded, oldSavedMinutes } from "./oldSaves";
import {
  addPendingSave,
  announceOnce,
  forgetRuns,
  hasEnded,
  hasPendingSave,
  lastReply,
  REPLIES_KEY,
  syncRuns,
  unsavedOf,
  type RunSave,
  type ServerRun,
  type TimerServer,
} from "./runSaves";

/**
 * Times one Run at a time (a Stopwatch run or a Focus session - see CONTEXT.md) and records it.
 *
 * Callers say what the user did, via `timer`, and read what to show, via the hooks in ./useRun.
 * Everything else is private to this folder. The Run lives in browser storage and is shared by
 * every open tab, so it works offline; keeping it in step with the server, and so with the user's
 * other devices, is ./runSaves' job.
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
  /** Null also if that was on another device. */
  lastPausedAt: string | null;
  /** When the user last started, paused or resumed it. */
  changedAt: string;
  /** Minutes of this Run already included in the Task's Actual minutes. */
  savedMinutes: number;
};

export type CompletedFocusSession = {
  runKey: string;
  taskId: number | null;
  minutes: number;
  /** The id of the TaskTimeEntry it left, saving that first if need be; null if it still can't be
   * saved. The timer keeps retrying, so never log the session elsewhere. */
  savedEntryId: () => Promise<number | null>;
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

function migrateLegacyRun(legacy: LegacyState): Omit<Run, "changedAt"> | null {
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
const MAX_WAIT_TO_ANNOUNCE = 3000;

/** Reads a Run from before the server kept them, and arranges for it to be told. */
function adoptOldRun(version: number | undefined, state: unknown): Run | null {
  const old = version === 1 ? (state as { run: Omit<Run, "changedAt"> | null }).run : migrateLegacyRun(state as LegacyState);
  if (!old || hadEnded(old.key)) return null;
  const run: Run = {
    ...old,
    userId: old.userId ?? null,
    changedAt: old.segmentStartedAt === null ? (old.lastPausedAt ?? old.startedAt) : new Date(old.segmentStartedAt).toISOString(),
    savedMinutes: Math.max(old.savedMinutes, oldSavedMinutes(old.key)),
  };
  storeRun(run);
  addPendingSave(run.userId, toSave(run));
  return run;
}

function readSharedRun(): Run | null {
  const stored = readJson<{ version?: number; state?: unknown }>(RUN_KEY);
  if (!stored?.state) return null;
  const run = stored.version === 2 ? (stored.state as { run: Run }).run : adoptOldRun(stored.version, stored.state);
  if (!run || hasEnded(run.key)) return null;
  return { ...run, savedMinutes: Math.max(run.savedMinutes, lastReply(run.key)?.countedMinutes ?? 0) };
}

function storeRun(run: Run | null) {
  if (run) writeItem(RUN_KEY, JSON.stringify({ version: 2, state: { run } }));
  else removeItem(RUN_KEY);
}

function writeSharedRun(run: Run | null) {
  storeRun(run);
  showSharedRun();
}

function toSave(run: Run): RunSave {
  return {
    runKey: run.key,
    source: run.kind === "focus" ? "FOCUS" : "STOPWATCH",
    taskId: run.taskId,
    lengthMinutes: run.lengthMinutes,
    entryDate: format(new Date(run.startedAt), "yyyy-MM-dd"),
    startedAt: run.startedAt,
    runningSince: run.segmentStartedAt === null ? null : new Date(run.segmentStartedAt).toISOString(),
    seconds: run.secondsAtLastPause,
    changedAt: run.changedAt,
    endedAt: null,
    automatic: false,
    revision: lastReply(run.key)?.revision ?? 0,
    alreadyCounted: run.savedMinutes,
  };
}

/** The time of something the user is doing now. Always later than what they did before, even if that
 * was on a device whose clock is ahead. */
function actionTime(previous: Run | null): string {
  return new Date(Math.max(Date.now(), previous ? Date.parse(previous.changedAt) + 1 : 0)).toISOString();
}

let server: TimerServer | null = null;
/** Between restore() and its cleanup. */
let open = false;
let interval: ReturnType<typeof setInterval> | null = null;
const completionListeners = new Set<(session: CompletedFocusSession) => void>();

/** Sends whatever isn't saved yet, then shows the result. With `ask`, also checks for a Run started
 * or changed on another device. */
async function sync({ ask = false } = {}) {
  if (!server) return;
  const { userId } = server;
  // By the time the server replies, someone else may be signed in, or nobody.
  const follow = (run: ServerRun | null) => {
    if (server?.userId === userId) followServer(run);
  };
  await syncRuns(server, follow, ask);
  showSharedRun();
}

/** Makes the server's current Run this browser's too. */
function followServer(theirs: ServerRun | null) {
  const mine = readSharedRun();
  if (!theirs) {
    storeRun(null);
    if (mine) server?.savedElsewhere(); // it ended on another device
    return;
  }
  storeRun({
    key: theirs.runKey,
    userId: server?.userId ?? null,
    kind: theirs.source === "FOCUS" ? "focus" : "stopwatch",
    taskId: theirs.taskId,
    lengthMinutes: theirs.lengthMinutes,
    startedAt: theirs.startedAt,
    segmentStartedAt: theirs.runningSince === null ? null : Date.parse(theirs.runningSince),
    secondsAtLastPause: theirs.seconds,
    lastPausedAt: theirs.runningSince === null ? theirs.changedAt : mine?.key === theirs.runKey ? mine.lastPausedAt : null,
    changedAt: theirs.changedAt,
    savedMinutes: theirs.countedMinutes,
  });

  // Its Task was deleted on another device, which interrupts it. There is nowhere left to stop it.
  const orphan = theirs.source === "STOPWATCH" && theirs.taskId === null ? readSharedRun() : null;
  if (orphan) {
    end(orphan);
    void sync();
  }
}

/** Shows a Run as the user has just left it, and saves that. */
function change(run: Run) {
  addPendingSave(run.userId, toSave(run));
  writeSharedRun(run);
  void sync();
}

/** Ends a Run with `seconds` of time. */
function finish(run: Run, seconds: number, endedAt: string, automatic = false) {
  // Saved before clearing the Run, so closing the page can't lose it in between.
  addPendingSave(run.userId, {
    ...toSave(run),
    runningSince: null,
    seconds,
    changedAt: actionTime(run),
    endedAt,
    // If the server hasn't heard what the user last did here, this is how it finds out.
    automatic: automatic && !hasPendingSave(run.key),
  });
  writeSharedRun(null);
}

/** Asks for a reflection on a Focus session that reached its full length. */
async function announceCompletion({ key, taskId, lengthMinutes }: Run) {
  // It may have been paused or ended on another device. Don't wait long to find out, though.
  await Promise.race([sync(), new Promise((resolve) => setTimeout(resolve, MAX_WAIT_TO_ANNOUNCE))]);
  const reply = hasPendingSave(key) ? null : lastReply(key);
  if (reply && (!reply.endedAt || reply.seconds < (lengthMinutes ?? 0) * 60)) return;

  const session: CompletedFocusSession = {
    runKey: key,
    taskId,
    minutes: lengthMinutes ?? 0,
    savedEntryId: async () => {
      await sync();
      return lastReply(key)?.entryId ?? null;
    },
  };
  announceOnce(key, () => completionListeners.forEach((listener) => listener(session)));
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
  finish(run, lengthSeconds, new Date(endedAt).toISOString(), true);
  void announceCompletion(run);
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
  finish(run, elapsedOf(run, at), endedAt);
}

function begin(kind: RunKind, taskId: number | null, lengthMinutes: number | null) {
  const previous = currentRun();
  if (previous) end(previous);
  change({
    key: newRunKey(),
    userId: server?.userId ?? null,
    kind,
    taskId,
    lengthMinutes,
    startedAt: new Date().toISOString(),
    segmentStartedAt: Date.now(),
    secondsAtLastPause: 0,
    lastPausedAt: null,
    changedAt: actionTime(previous),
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
    const changedAt = actionTime(run);
    change({ ...run, segmentStartedAt: null, secondsAtLastPause: elapsedOf(run), lastPausedAt: changedAt, changedAt });
  },

  resume: () => {
    const run = currentRun();
    if (run && run.segmentStartedAt === null) change({ ...run, segmentStartedAt: Date.now(), changedAt: actionTime(run) });
  },

  /** Ends a Stopwatch run, keeping all of its time. Focus sessions finish by themselves. */
  stop: () => {
    const run = currentRun();
    if (run?.kind === "stopwatch") {
      end(run);
      void sync();
    }
  },

  /** A Task that may have been timed under a temporary id now has its real one. */
  taskSaved: (tempId: number, taskId: number) => {
    const run = currentRun();
    if (run?.taskId === tempId) writeSharedRun({ ...run, taskId });
    void sync(); // time saved under the temporary id has been waiting for this
  },

  /** Ends the Run if it was timing this Task. */
  taskCompleted: (taskId: number) => {
    const run = currentRun();
    if (run?.taskId === taskId) {
      end(run);
      void sync();
    }
  },

  /** Ends the Run if it was timing this Task, keeping its time without a Task. Call once the Task
   * is really gone, with the time the user deleted it. */
  taskDeleted: (taskId: number, deletedAt: number) => {
    const run = currentRun();
    if (run?.taskId === taskId) {
      end({ ...run, taskId: null }, deletedAt);
      void sync();
    }
  },

  /** Ends the Run, discarding only the time since its last pause. */
  cancel: () => {
    const run = currentRun();
    if (!run) return;
    finish(run, run.secondsAtLastPause, run.lastPausedAt ?? new Date().toISOString());
    void sync();
  },

  /** Called when a Focus session reaches its full length, in only one of the open tabs. */
  onFocusSessionCompleted: (listener: (session: CompletedFocusSession) => void) => {
    completionListeners.add(listener);
    return () => {
      completionListeners.delete(listener);
    };
  },

  /** The signed-in user's time that the server doesn't have yet. */
  pending: () => unsavedOf(server?.userId ?? null),

  /** Tries to save everything, giving up after `ms`. Resolves to how much is left. */
  flush: async (ms: number): Promise<number> => {
    await Promise.race([sync(), new Promise((resolve) => setTimeout(resolve, ms))]);
    return timer.pending().length;
  },

  /** Removes the signed-in user's Run and tracked time from the browser, for signing out. A Run the
   * server has keeps going, and is back when they next sign in. */
  clear: async (): Promise<void> => {
    const userId = server?.userId ?? null;
    server = null;
    writeSharedRun(null);
    await forgetRuns(userId);
  },

  /** App wiring: sends what isn't saved yet and checks for changes made on other devices. Call every
   * so often, and whenever the server may be reachable again. */
  sync: () => void sync({ ask: true }),

  /** App wiring: connect before restoring, and again whenever the signed-in user changes. */
  connect: (adapter: TimerServer) => {
    server = adapter;
    void sync({ ask: true });
  },

  /** App wiring: shows the shared Run and follows changes from other tabs, until the returned
   * cleanup is called. */
  restore: () => {
    const onStorage = ({ key }: StorageEvent) => {
      if (key === RUN_KEY || key === REPLIES_KEY || key === null) showSharedRun();
      if (key === REPLIES_KEY) server?.savedElsewhere();
    };
    window.addEventListener("storage", onStorage);
    open = true;
    tick();
    void sync(); // the Run may be from the previous version, which the server hasn't heard of
    return () => {
      window.removeEventListener("storage", onStorage);
      open = false;
      showSharedRun();
    };
  },
};
