import type { TimeEntrySource } from "@/types";
import { keysStartingWith, readItem, readJson, removeItem, writeItem } from "./browserStorage";

/**
 * Gets each Run's time to the server exactly once, surviving lost connections, closed pages and
 * several open tabs.
 *
 * What should be saved is written to browser storage first (a pending save), then sent. It stays
 * there until the server has confirmed it, so it can be sent again later. What has been confirmed
 * is kept in a ledger. Only one tab sends at a time.
 */

export type RunEntry = {
  taskId: number | null;
  startedAt: string;
  endedAt: string;
  minutes: number;
  entryDate: string;
  source: TimeEntrySource;
};

/** Where Runs are recorded. The app connects an HTTP adapter; tests connect an in-memory one.
 * Methods taking a Task throw TaskGoneError if it no longer exists. */
export interface TimerServer {
  /** Who is signed in, or null if nobody is or it isn't known yet. */
  userId: string | null;
  getActualMinutes(taskId: number): Promise<number>;
  setActualMinutes(taskId: number, actualMinutes: number): Promise<void>;
  /** Resolves to the new entry's id. */
  logEntry(entry: RunEntry): Promise<number>;
  /** The id of an entry already logged for the same Run, if there is one. */
  findEntry(entry: RunEntry): Promise<number | null>;
  /** Time couldn't be saved yet. It is kept, and will be sent again. */
  saveDelayed(): void;
  /** Another tab saved time, so anything this page has loaded may be out of date. */
  savedElsewhere(): void;
}

export class TaskGoneError extends Error {}

export type PendingSave = {
  runKey: string;
  /** Whose time this is; null if it was tracked while signed out. */
  userId: string | null;
  taskId: number | null;
  /** The Run's whole time so far, not just what is unsaved. */
  minutes: number;
  /** Minutes known to be saved before this ledger existed. */
  alreadySaved: number;
  /** Set once the Run is over. */
  entry: RunEntry | null;
  /** The user has been told this one is delayed. */
  reported?: boolean;
};

type LedgerEntry = {
  runKey: string;
  savedMinutes: number;
  /** The Run's TaskTimeEntry is logged, so nothing more can happen to it. */
  ended: boolean;
  entryId?: number | null;
  entryAttempted?: boolean;
  /** A total that was sent without hearing back. */
  attempt?: { total: number; minutes: number } | null;
};

export const LEDGER_KEY = "task-timer-ledger-v1";
const PENDING_PREFIX = "task-timer-pending-v1:";
const ANNOUNCED_KEY = "task-timer-announced-v1";
const MAX_REMEMBERED = 20;

const pendingKey = (runKey: string) => PENDING_PREFIX + runKey;

function readLedger(runKey: string): LedgerEntry {
  const all = readJson<LedgerEntry[]>(LEDGER_KEY) ?? [];
  return all.find((entry) => entry.runKey === runKey) ?? { runKey, savedMinutes: 0, ended: false };
}

/** Only call while holding the save lock. */
function writeLedger(runKey: string, changes: Partial<LedgerEntry>): void {
  const updated = { ...readLedger(runKey), ...changes };
  const others = (readJson<LedgerEntry[]>(LEDGER_KEY) ?? []).filter((entry) => entry.runKey !== runKey);
  const isPending = (entry: LedgerEntry) => readItem(pendingKey(entry.runKey)) !== null;
  const forgettable = others.filter((entry) => !isPending(entry));
  const kept = [...others.filter(isPending), ...forgettable.slice(-MAX_REMEMBERED)];
  writeItem(LEDGER_KEY, JSON.stringify([...kept, updated]));
}

const localQueues = new Map<string, Promise<void>>();

/** Runs `job` once every earlier job with this lock has finished, across all tabs where the
 * browser supports it (Web Locks needs a secure context) and within this tab otherwise. */
function withLock(name: string, job: () => Promise<void>): Promise<void> {
  if (typeof navigator !== "undefined" && navigator.locks) {
    return navigator.locks.request(name, job) as Promise<void>;
  }
  const next = (localQueues.get(name) ?? Promise.resolve()).then(job);
  localQueues.set(name, next.catch(() => {}));
  return next;
}

export function savedMinutesOf(runKey: string): number {
  return readLedger(runKey).savedMinutes;
}

export function loggedEntryId(runKey: string): number | null {
  return readLedger(runKey).entryId ?? null;
}

/** Whether a Run is over, even if some of its time is still waiting to be sent. */
export function hasEnded(runKey: string): boolean {
  return readLedger(runKey).ended || !!readJson<PendingSave>(pendingKey(runKey))?.entry;
}

/** Remembers a save until the server has it. Replaces the Run's earlier pending save, which it
 * includes. */
export function addPendingSave(save: PendingSave): void {
  // A tab that is slightly behind must not reopen a Run that is already over.
  if (hasEnded(save.runKey)) return;
  writeItem(pendingKey(save.runKey), JSON.stringify(save));
}

/** Sends everything pending for the signed-in user. Never rejects: what fails stays pending. */
export function sendPendingSaves(server: TimerServer): Promise<void> {
  return withLock("task-timer-save", async () => {
    for (const key of keysStartingWith(PENDING_PREFIX)) {
      const stored = readItem(key);
      const save = readJson<PendingSave>(key);
      if (!stored || !save || (save.userId !== null && save.userId !== server.userId)) continue;
      // A newer save of the same Run may replace this one while it is being sent.
      const unchanged = () => readItem(key) === stored;
      try {
        await send(server, save);
        if (unchanged()) removeItem(key);
      } catch {
        if (save.reported) continue;
        if (unchanged()) writeItem(key, JSON.stringify({ ...save, reported: true }));
        server.saveDelayed();
      }
    }
  });
}

async function send(server: TimerServer, save: PendingSave): Promise<void> {
  let taskId = save.taskId;
  let failure: unknown = null;

  try {
    if (taskId !== null) await sendMinutes(server, save, taskId);
  } catch (error) {
    if (error instanceof TaskGoneError) taskId = null;
    else failure = error; // still try the entry
  }

  if (save.entry) await sendEntry(server, save.runKey, { ...save.entry, taskId });
  if (failure) throw failure;
}

async function sendMinutes(server: TimerServer, { runKey, minutes, alreadySaved }: PendingSave, taskId: number) {
  const { savedMinutes, attempt } = readLedger(runKey);
  let saved = Math.max(savedMinutes, alreadySaved);
  if (minutes <= saved) return;

  // Read at the last moment: any total the page holds may be stale, and time may have been added
  // by hand since this Run began.
  const total = await server.getActualMinutes(taskId);
  if (attempt && total === attempt.total) {
    // The earlier attempt did arrive; only its reply was lost.
    saved = Math.max(saved, attempt.minutes);
    writeLedger(runKey, { savedMinutes: saved, attempt: null });
    if (minutes <= saved) return;
  }

  const newTotal = total + minutes - saved;
  writeLedger(runKey, { attempt: { total: newTotal, minutes } });
  await server.setActualMinutes(taskId, newTotal);
  writeLedger(runKey, { savedMinutes: minutes, attempt: null });
}

async function sendEntry(server: TimerServer, runKey: string, entry: RunEntry) {
  const { ended, entryAttempted } = readLedger(runKey);
  if (ended) return;

  let entryId = entryAttempted ? await server.findEntry(entry) : null;
  if (entryId === null) {
    writeLedger(runKey, { entryAttempted: true });
    try {
      entryId = await server.logEntry(entry);
    } catch (error) {
      if (!(error instanceof TaskGoneError)) throw error;
      entryId = await server.logEntry({ ...entry, taskId: null });
    }
  }
  writeLedger(runKey, { ended: true, entryId });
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
