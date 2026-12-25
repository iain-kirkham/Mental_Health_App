import { keysStartingWith, readItem, readJson, removeItem, withLock, writeItem } from "@/lib/browserStorage";
import { canRetryLater } from "@/lib/tasks-api";
import type { TaskChange } from "./taskChanges";

/**
 * Gets each change to a Task to the server once, in the order they were made, surviving lost
 * connections, closed pages and several open tabs.
 *
 * A change is written to browser storage first, then sent, and stays there until the server has
 * accepted or refused it. The queue is shared by every open tab, and only one tab sends at a time.
 */

/** Where changes are saved. The app connects an HTTP adapter; tests connect their own. */
export interface TaskServer {
  /** Who is signed in, or null if nobody is or it isn't known yet. */
  userId: string | null;
  /** `retry`: an earlier attempt may have arrived without its reply getting back. */
  save(change: TaskChange, retry: boolean): Promise<void>;
  /** The server refused this change, so it has been dropped. */
  refused(change: TaskChange, error: unknown): void;
  /** Another tab finished with a change, so this one should load the result. */
  reload(): Promise<unknown>;
}

type QueuedChange = {
  key: string;
  /** Whose change this is; null if made before that was known. */
  userId: string | null;
  change: TaskChange;
  attempted?: boolean;
};

const CHANGE_PREFIX = "task-change-v1:";
const REAL_ID_PREFIX = "task-real-id-v1:";
const RETRY_MS = 10_000;
const REMEMBER_IDS_MS = 30 * 24 * 60 * 60 * 1000;
/** Temporary ids are negative and hold the time they were made, times this, plus a random part so
 * that two tabs don't pick the same one. */
const ID_SCALE = 1000;

let server: TaskServer | null = null;
let retryTimer: ReturnType<typeof setTimeout> | undefined;
let lastStamp = 0;
let lastTempId = 0;

/** The changes this tab shows. One saved by another tab stays until its result has loaded here. */
const shown = new Map<string, QueuedChange>();
const NONE: TaskChange[] = [];
let snapshot = NONE;
const listeners = new Set<() => void>();

const isMine = ({ userId }: QueuedChange) => userId === null || userId === server?.userId;
const byAge = (a: QueuedChange, b: QueuedChange) => (a.key < b.key ? -1 : 1);

function readChange(key: string): QueuedChange | null {
  const stored = readJson<Omit<QueuedChange, "key">>(key);
  return stored && { ...stored, key };
}

function storedChanges(): QueuedChange[] {
  return keysStartingWith(CHANGE_PREFIX)
    .map(readChange)
    .filter((queued) => queued !== null)
    .filter(isMine)
    .sort(byAge);
}

function store({ key, ...queued }: QueuedChange) {
  writeItem(key, JSON.stringify(queued));
}

function show() {
  snapshot = [...shown.values()].filter(isMine).sort(byAge).map(({ change }) => change);
  listeners.forEach((listener) => listener());
}

function forget(key: string) {
  removeItem(key);
  shown.delete(key);
  show();
}

function send(): Promise<void> {
  clearTimeout(retryTimer);
  return withLock("task-changes", async () => {
    while (server?.userId) {
      const next = storedChanges()[0];
      if (!next) return;
      const sendingTo = server;
      if (!next.attempted) store({ ...next, attempted: true });
      try {
        await sendingTo.save(next.change, next.attempted ?? false);
        forget(next.key);
      } catch (error) {
        if (canRetryLater(error)) {
          retryTimer = setTimeout(send, RETRY_MS);
          return;
        }
        forget(next.key);
        sendingTo.refused(next.change, error);
      }
    }
  });
}

const isTemporary = (id: number) => id < 0;

/** The real id of something added under a temporary one, once saved. Any other id is unchanged. */
function resolve(id: number): number {
  return isTemporary(id) ? (readJson<number>(REAL_ID_PREFIX + id) ?? id) : id;
}

export const changeQueue = {
  /** Queues a change and starts sending. */
  add: (change: TaskChange) => {
    lastStamp = Math.max(lastStamp + 1, Date.now());
    const key = `${CHANGE_PREFIX}${String(lastStamp).padStart(15, "0")}-${Math.random().toString(36).slice(2)}`;
    const queued = { key, userId: server?.userId ?? null, change };
    store(queued);
    shown.set(key, queued);
    show();
    void send();
  },

  /** The signed-in user's changes that aren't saved yet, oldest first. */
  pending: () => snapshot,
  pendingOnServerRender: () => NONE,
  subscribe: (listener: () => void) => {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  },

  /** An id for something not saved yet. */
  newTempId: () => {
    const id = -(Date.now() * ID_SCALE + Math.floor(Math.random() * ID_SCALE));
    return (lastTempId = Math.min(lastTempId - 1, id));
  },
  isTemporary,
  resolve,
  rememberRealId: (tempId: number, id: number) => writeItem(REAL_ID_PREFIX + tempId, String(id)),
  /** Whether this Task is still waiting to be added. */
  isWaiting: (tempId: number) =>
    storedChanges().some(({ change }) => change.type === "addTask" && change.tempId === tempId),

  /** Tries to save everything, giving up after `ms`. Resolves to how many changes are left. */
  flush: async (ms: number) => {
    await Promise.race([send(), new Promise((done) => setTimeout(done, ms))]);
    return storedChanges().length;
  },

  /** Drops the signed-in user's unsaved changes, so none of their Tasks are left in the browser. */
  clear: () => storedChanges().forEach(({ key }) => forget(key)),

  /** App wiring: call whenever the server may be reachable again. */
  retry: () => void send(),

  /** App wiring: connect again whenever the signed-in user changes. */
  connect: (adapter: TaskServer) => {
    server = adapter;
    show();
    void send();
  },

  /** App wiring: loads the shared queue and follows other tabs, until the returned cleanup. */
  restore: () => {
    for (const key of keysStartingWith(CHANGE_PREFIX)) {
      const queued = readChange(key);
      if (queued) shown.set(key, queued);
    }
    const madeAt = (key: string) => -Number(key.slice(REAL_ID_PREFIX.length)) / ID_SCALE;
    keysStartingWith(REAL_ID_PREFIX)
      .filter((key) => madeAt(key) < Date.now() - REMEMBER_IDS_MS)
      .forEach(removeItem);
    show();

    const onStorage = ({ key }: StorageEvent) => {
      if (!key?.startsWith(CHANGE_PREFIX)) return;
      if (readItem(key) !== null) {
        const queued = readChange(key);
        if (!queued || shown.has(key)) return;
        shown.set(key, queued);
        show();
        void send(); // in case the tab that made it is closed first
      } else if (shown.has(key)) {
        const hide = () => {
          shown.delete(key);
          show();
        };
        void (server?.reload() ?? Promise.resolve()).then(hide, hide);
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  },
};
