/**
 * What has already been recorded for each recent Run, shared by every tab through localStorage.
 *
 * Saving a Run *adds* minutes to a Task's total, so doing it twice double-counts. Two open tabs
 * can both hold a copy of the same Run and both see it end; whichever takes the lock first records
 * it, and the other finds it here and stops.
 */
const LEDGER_KEY = "task-timer-ledger-v1";
const LOCK_NAME = "task-timer-save";
const MAX_ENTRIES = 20;

export type LedgerEntry = { savedMinutes: number; ended: boolean };
type StoredEntry = LedgerEntry & { runKey: string };

function readAll(): StoredEntry[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(LEDGER_KEY) ?? "[]");
    return Array.isArray(parsed) ? (parsed as StoredEntry[]) : [];
  } catch {
    return [];
  }
}

export function readLedger(runKey: string): LedgerEntry {
  return readAll().find((entry) => entry.runKey === runKey) ?? { savedMinutes: 0, ended: false };
}

export function writeLedger(runKey: string, changes: Partial<LedgerEntry>): void {
  const updated = { runKey, ...readLedger(runKey), ...changes };
  const others = readAll().filter((entry) => entry.runKey !== runKey);
  try {
    localStorage.setItem(LEDGER_KEY, JSON.stringify([...others, updated].slice(-MAX_ENTRIES)));
  } catch {
    // Storage full or blocked: saving still works, only the cross-tab protection is lost.
  }
}

let localQueue: Promise<void> = Promise.resolve();

/** Runs `job` once every earlier job has finished, across all tabs where the browser supports it
 * (Web Locks needs a secure context) and within this tab otherwise. `job` must not reject. */
export function withSaveLock(job: () => Promise<void>): void {
  if (typeof navigator !== "undefined" && navigator.locks) {
    void navigator.locks.request(LOCK_NAME, job);
    return;
  }
  localQueue = localQueue.then(job);
}
