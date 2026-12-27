import type { TimeEntrySource } from "@/types";
import { keysStartingWith, readItem, readJson, removeItem, withLock, writeItem } from "@/lib/browserStorage";

/**
 * Finishes saving time that the previous version of the app left waiting in this browser. It added
 * up each Task's total itself, and logged each Run's entry separately. Nothing adds to this any
 * more, so it can go once nobody can have any left.
 */

export type RunEntry = {
  taskId: number | null;
  startedAt: string;
  endedAt: string;
  minutes: number;
  entryDate: string;
  source: TimeEntrySource;
};

/** Methods taking a Task throw TaskGoneError if it no longer exists. */
export interface OldTimerServer {
  getActualMinutes(taskId: number): Promise<number>;
  setActualMinutes(taskId: number, actualMinutes: number): Promise<void>;
  /** Resolves to the new entry's id. */
  logEntry(entry: RunEntry): Promise<number>;
  /** The id of an entry already logged for the same Run, if there is one. */
  findEntry(entry: RunEntry): Promise<number | null>;
}

export class TaskGoneError extends Error {}

type OldSave = {
  runKey: string;
  userId: string | null;
  taskId: number | null;
  minutes: number;
  alreadySaved: number;
  /** Set once the Run is over. */
  entry: RunEntry | null;
};

type LedgerEntry = {
  runKey: string;
  savedMinutes: number;
  ended: boolean;
  entryId?: number | null;
  entryAttempted?: boolean;
  /** A total that was sent without hearing back. */
  attempt?: { total: number; minutes: number } | null;
};

const LEDGER_KEY = "task-timer-ledger-v1";
const PENDING_PREFIX = "task-timer-pending-v1:";

function readLedger(runKey: string): LedgerEntry {
  const all = readJson<LedgerEntry[]>(LEDGER_KEY) ?? [];
  return all.find((entry) => entry.runKey === runKey) ?? { runKey, savedMinutes: 0, ended: false };
}

function writeLedger(runKey: string, changes: Partial<LedgerEntry>): void {
  const others = (readJson<LedgerEntry[]>(LEDGER_KEY) ?? []).filter((entry) => entry.runKey !== runKey);
  writeItem(LEDGER_KEY, JSON.stringify([...others, { ...readLedger(runKey), ...changes }]));
}

export const oldSavedMinutes = (runKey: string): number => readLedger(runKey).savedMinutes;

/** Some of this Run's time is still waiting, so how much of it is saved isn't settled. */
export const hasOldSave = (runKey: string): boolean => readItem(PENDING_PREFIX + runKey) !== null;

export const hadEnded = (runKey: string): boolean =>
  readLedger(runKey).ended || !!readJson<OldSave>(PENDING_PREFIX + runKey)?.entry;

/** What is waiting for this user, by storage key. */
export const oldSavesOf = (userId: string | null): string[] =>
  keysStartingWith(PENDING_PREFIX).filter((key) => {
    const owner = readJson<OldSave>(key)?.userId;
    return owner === null || owner === userId;
  });

export function forgetOldSaves(userId: string | null): void {
  oldSavesOf(userId).forEach(removeItem);
  // Another user's waiting time still needs this, so that it isn't counted twice.
  if (keysStartingWith(PENDING_PREFIX).length === 0) removeItem(LEDGER_KEY);
}

/** Sends what is left for this user. Never rejects: what fails stays for next time. */
export async function sendOldSaves(server: OldTimerServer, userId: string | null): Promise<void> {
  if (keysStartingWith(PENDING_PREFIX).length === 0) return;
  // The lock the previous version used, as it may still be open in another tab.
  await withLock("task-timer-save", async () => {
    for (const key of keysStartingWith(PENDING_PREFIX)) {
      const save = readJson<OldSave>(key);
      if (!save || (save.userId !== null && save.userId !== userId)) continue;
      try {
        await send(server, save);
        removeItem(key);
      } catch {
        // Kept.
      }
    }
  });
}

async function send(server: OldTimerServer, save: OldSave): Promise<void> {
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

async function sendMinutes(server: OldTimerServer, { runKey, minutes, alreadySaved }: OldSave, taskId: number) {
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

async function sendEntry(server: OldTimerServer, runKey: string, entry: RunEntry) {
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
