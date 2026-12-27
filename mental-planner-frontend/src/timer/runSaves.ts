import { keysStartingWith, readItem, readJson, removeItem, withLock, writeItem } from "@/lib/browserStorage";
import { forgetOldSaves, hasOldSave, oldSavedMinutes, oldSavesOf, sendOldSaves, type OldTimerServer } from "./oldSaves";

/**
 * Keeps this browser's Run and the server's in step, surviving lost connections, closed pages and
 * several open tabs. The server decides what counts: see docs/adr/0003-server-tracked-runs.md.
 *
 * Whatever the user does to a Run is written to browser storage first (a pending save), then sent.
 * It stays there until the server has replied, and sending it twice is harmless. The latest replies
 * are kept too. Only one tab talks to the server at a time.
 */

export type RunSource = "STOPWATCH" | "FOCUS";

/** A Run as this browser last left it. */
export type RunSave = {
  runKey: string;
  source: RunSource;
  taskId: number | null;
  lengthMinutes: number | null;
  /** The user's own date when it started. */
  entryDate: string;
  startedAt: string;
  /** When the current unpaused stretch began; null if paused or over. */
  runningSince: string | null;
  /** Time from the stretches before the current one, or all of it once the Run is over. */
  seconds: number;
  /** When the user last did something to it. */
  changedAt: string;
  endedAt: string | null;
  /** It reached its full length by itself, so what the user did elsewhere takes priority. */
  automatic: boolean;
  /** The last revision this browser has seen; 0 if none. */
  revision: number;
  /** Minutes this browser knows are in the Task's Actual minutes. */
  alreadyCounted: number;
};

/** A Run as the server has it. */
export type ServerRun = {
  runKey: string;
  source: RunSource;
  taskId: number | null;
  lengthMinutes: number | null;
  startedAt: string;
  runningSince: string | null;
  seconds: number;
  changedAt: string;
  endedAt: string | null;
  /** Minutes included in the Task's Actual minutes. */
  countedMinutes: number;
  /** The TaskTimeEntry it left, if any. */
  entryId: number | null;
  revision: number;
};

/** Where Runs are kept. The app connects an HTTP adapter; tests connect an in-memory one. */
export interface TimerServer {
  /** Who is signed in, or null if nobody is or it isn't known yet. */
  userId: string | null;
  /** Resolves to the Run as it now stands, which may not be how it was sent. */
  saveRun(save: RunSave): Promise<ServerRun>;
  /** The Run that is going or paused, whichever device started it. */
  getCurrentRun(): Promise<ServerRun | null>;
  /** Time couldn't be saved yet. It is kept, and will be sent again. */
  saveDelayed(): void;
  /** Time was saved by another tab or device, so anything this page has loaded may be out of date. */
  savedElsewhere(): void;
  /** For time left by the previous version. */
  old: OldTimerServer;
}

type PendingSave = {
  save: RunSave;
  /** Whose time this is; null if it was tracked while signed out. */
  userId: string | null;
  /** The user has been told this one is delayed. */
  reported?: boolean;
};

/** The server's latest replies. */
export const REPLIES_KEY = "task-run-replies-v1";
const PENDING_PREFIX = "task-run-pending-v1:";
const ANNOUNCED_KEY = "task-timer-announced-v1";
const MAX_REMEMBERED = 20;

const readPending = (runKey: string) => readJson<PendingSave>(PENDING_PREFIX + runKey);

/** What the server last said about a Run. */
export function lastReply(runKey: string): ServerRun | null {
  return (readJson<ServerRun[]>(REPLIES_KEY) ?? []).find((reply) => reply.runKey === runKey) ?? null;
}

/** Returns whether it says anything new. Only call while holding the lock. */
function rememberReply(reply: ServerRun): boolean {
  if (JSON.stringify(lastReply(reply.runKey)) === JSON.stringify(reply)) return false;
  const others = (readJson<ServerRun[]>(REPLIES_KEY) ?? []).filter((other) => other.runKey !== reply.runKey);
  writeItem(REPLIES_KEY, JSON.stringify([...others, reply].slice(-MAX_REMEMBERED)));
  return true;
}

export const hasPendingSave = (runKey: string): boolean => readPending(runKey) !== null;

/** Whether a Run is over, even if the server hasn't heard yet. */
export function hasEnded(runKey: string): boolean {
  const pending = readPending(runKey);
  return !!(pending?.save.endedAt || lastReply(runKey)?.endedAt);
}

/** Remembers how the user left a Run until the server has it. Replaces the Run's earlier pending
 * save, which it includes. */
export function addPendingSave(userId: string | null, save: RunSave): void {
  // A tab that is slightly behind must not reopen a Run that is already over.
  if (hasEnded(save.runKey)) return;
  writeItem(PENDING_PREFIX + save.runKey, JSON.stringify({ save, userId } satisfies PendingSave));
}

/** This user's pending saves, by storage key. */
const pendingOf = (userId: string | null): string[] =>
  keysStartingWith(PENDING_PREFIX).filter((key) => {
    const owner = readJson<PendingSave>(key)?.userId;
    return owner === null || owner === userId;
  });

/** Everything of this user's that the server doesn't have yet, by storage key. */
export const unsavedOf = (userId: string | null): string[] => [...pendingOf(userId), ...oldSavesOf(userId)];

/** Removes this user's tracked time from the browser, saved or not. */
export async function forgetRuns(userId: string | null): Promise<void> {
  pendingOf(userId).forEach(removeItem);
  forgetOldSaves(userId);
  removeItem(ANNOUNCED_KEY);
  removeItem(REPLIES_KEY);
  // A reply that was already on its way may be remembered after that.
  await withLock("task-run-sync", async () => removeItem(REPLIES_KEY));
}

/**
 * Sends everything pending for the signed-in user, then calls `follow` with the server's current Run
 * if that is known and the user hasn't done anything newer here. With `ask`, always finds out.
 * Never rejects: what fails stays pending.
 */
export async function syncRuns(server: TimerServer, follow: (run: ServerRun | null) => void, ask: boolean): Promise<void> {
  const mine = () => pendingOf(server.userId);
  const isOver = (key: string) => !!readJson<PendingSave>(key)?.save.endedAt;

  await sendOldSaves(server.old, server.userId);
  await withLock("task-run-sync", async () => {
    let current: ServerRun | null | undefined;
    let endFailed = false;
    // Ends go first. If the server heard of the next Run before a cancel, it would end the cancelled
    // one itself and keep all of its time.
    for (const key of mine().sort((a, b) => Number(isOver(b)) - Number(isOver(a)))) {
      const stored = readItem(key);
      const pending = readJson<PendingSave>(key);
      if (!stored || !pending) continue;
      const { save } = pending;
      if (endFailed && !save.endedAt) continue;
      // The user may do something else to this Run while it is being sent.
      const unchanged = () => readItem(key) === stored;
      try {
        const reply = await sendOne(server, save);
        rememberReply(reply);
        if (unchanged()) removeItem(key);
        if (!reply.endedAt) current = reply;
        else if (!save.endedAt) ask = true; // it ended elsewhere, perhaps because another one started
      } catch {
        if (save.endedAt) endFailed = true;
        if (pending.reported || Math.round(save.seconds / 60) <= save.alreadyCounted) continue;
        if (unchanged()) writeItem(key, JSON.stringify({ ...pending, reported: true }));
        server.saveDelayed();
      }
    }

    if (mine().length > 0) return;
    if (ask && server.userId !== null) {
      try {
        current = await server.getCurrentRun();
      } catch {
        return;
      }
      if (current && rememberReply(current)) server.savedElsewhere();
    }
    if (current !== undefined && mine().length === 0) follow(current);
  });
}

async function sendOne(server: TimerServer, save: RunSave): Promise<ServerRun> {
  if (hasOldSave(save.runKey)) throw new Error("Waiting for time saved by the previous version.");
  return server.saveRun({ ...save, alreadyCounted: Math.max(save.alreadyCounted, oldSavedMinutes(save.runKey)) });
}

/** Runs `announce` in only one of the tabs that ask to announce this Run. */
export function announceOnce(runKey: string, announce: () => void): void {
  void withLock("task-timer-announce", async () => {
    const announced = readJson<string[]>(ANNOUNCED_KEY) ?? [];
    if (announced.includes(runKey)) return;
    writeItem(ANNOUNCED_KEY, JSON.stringify([...announced, runKey].slice(-MAX_REMEMBERED)));
    announce();
  });
}
