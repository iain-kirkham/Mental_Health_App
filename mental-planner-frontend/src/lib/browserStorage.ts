/** localStorage, falling back to this tab's memory when it is full or blocked. */
const memory = new Map<string, string>();

export function readItem(key: string): string | null {
  if (memory.has(key)) return memory.get(key)!;
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeItem(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
    memory.delete(key);
  } catch {
    memory.set(key, value);
  }
}

export function removeItem(key: string): void {
  memory.delete(key);
  try {
    localStorage.removeItem(key);
  } catch {
    // Blocked, so there was nothing stored.
  }
}

export function keysStartingWith(prefix: string): string[] {
  let stored: string[] = [];
  try {
    stored = Object.keys(localStorage);
  } catch {
    // Blocked: only this tab's memory has anything.
  }
  return [...new Set([...stored, ...memory.keys()])].filter((key) => key.startsWith(prefix));
}

export function readJson<T>(key: string): T | null {
  try {
    return JSON.parse(readItem(key) ?? "null") as T | null;
  } catch {
    return null;
  }
}

const localQueues = new Map<string, Promise<void>>();

/** Runs `job` once every earlier job with this lock has finished, across all tabs where the
 * browser supports it (Web Locks needs a secure context) and within this tab otherwise. */
export function withLock(name: string, job: () => Promise<void>): Promise<void> {
  if (typeof navigator !== "undefined" && navigator.locks) {
    return navigator.locks.request(name, job) as Promise<void>;
  }
  const next = (localQueues.get(name) ?? Promise.resolve()).then(job);
  localQueues.set(name, next.catch(() => {}));
  return next;
}
