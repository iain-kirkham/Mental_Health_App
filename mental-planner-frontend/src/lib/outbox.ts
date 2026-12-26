import { keysStartingWith, readItem, readJson, removeItem, withLock, writeItem } from "@/lib/browserStorage";
import { canRetryLater } from "@/lib/tasks-api";

/** Where an outbox's items are saved. The app connects an HTTP adapter; tests connect their own. */
export interface OutboxServer<Item> {
  /** Who is signed in, or null if nobody is or it isn't known yet. */
  userId: string | null;
  /** `retry`: an earlier attempt may have arrived without its reply getting back. */
  save(item: Item, retry: boolean): Promise<void>;
  /** The server refused this item, so it has been dropped. */
  refused(item: Item, error: unknown): void;
  /** Whether to keep an item after this error and try again, if not the usual rule. */
  canRetry?(error: unknown): boolean;
  /** Another tab finished with an item, so this one should load the result. */
  reload(): Promise<unknown>;
}

type Queued<Item> = {
  key: string;
  /** Whose item this is; null if made before that was known. */
  userId: string | null;
  change: Item;
  attempted?: boolean;
};

const RETRY_MS = 10_000;

/**
 * Gets each item to the server once, in the order they were added, surviving lost connections,
 * closed pages and several open tabs.
 *
 * An item is written to browser storage first, then sent, and stays there until the server has
 * accepted or refused it. An outbox is shared by every open tab, and only one tab sends at a time.
 * Create one per kind of item, once, with a storage prefix and lock name of its own.
 */
export function createOutbox<Item>(prefix: string, lockName: string) {
  let server: OutboxServer<Item> | null = null;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;
  let lastStamp = 0;

  /** The items this tab shows. One saved by another tab stays until its result has loaded here. */
  const shown = new Map<string, Queued<Item>>();
  const NONE: Item[] = [];
  let snapshot = NONE;
  const listeners = new Set<() => void>();

  const isMine = ({ userId }: Queued<Item>) => userId === null || userId === server?.userId;
  const byAge = (a: Queued<Item>, b: Queued<Item>) => (a.key < b.key ? -1 : 1);

  function read(key: string): Queued<Item> | null {
    const queued = readJson<Omit<Queued<Item>, "key">>(key);
    return queued && { ...queued, key };
  }

  function stored(): Queued<Item>[] {
    return keysStartingWith(prefix)
      .map(read)
      .filter((queued) => queued !== null)
      .filter(isMine)
      .sort(byAge);
  }

  function store({ key, ...queued }: Queued<Item>) {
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
    return withLock(lockName, async () => {
      while (server?.userId) {
        const next = stored()[0];
        if (!next) return;
        const sendingTo = server;
        if (!next.attempted) store({ ...next, attempted: true });
        try {
          await sendingTo.save(next.change, next.attempted ?? false);
          forget(next.key);
        } catch (error) {
          if ((sendingTo.canRetry ?? canRetryLater)(error)) {
            retryTimer = setTimeout(send, RETRY_MS);
            return;
          }
          forget(next.key);
          sendingTo.refused(next.change, error);
        }
      }
    });
  }

  return {
    /** Adds an item and starts sending. */
    add: (change: Item) => {
      lastStamp = Math.max(lastStamp + 1, Date.now());
      const key = `${prefix}${String(lastStamp).padStart(15, "0")}-${Math.random().toString(36).slice(2)}`;
      const queued = { key, userId: server?.userId ?? null, change };
      store(queued);
      shown.set(key, queued);
      show();
      void send();
    },

    /** The signed-in user's items that aren't saved yet, oldest first. */
    pending: () => snapshot,
    pendingOnServerRender: () => NONE,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },

    /** The same, straight from storage, so without waiting for this tab to load the results. */
    waiting: () => stored().map(({ change }) => change),

    /** Tries to save everything, giving up after `ms`. Resolves to how many items are left. */
    flush: async (ms: number) => {
      await Promise.race([send(), new Promise((done) => setTimeout(done, ms))]);
      return stored().length;
    },

    /** Drops the signed-in user's unsaved items, so none are left in the browser. */
    clear: () => stored().forEach(({ key }) => forget(key)),

    /** App wiring: call whenever the server may be reachable again. */
    retry: () => void send(),

    /** App wiring: connect again whenever the signed-in user changes. */
    connect: (adapter: OutboxServer<Item>) => {
      server = adapter;
      show();
      void send();
    },

    /** App wiring: loads the shared outbox and follows other tabs, until the returned cleanup. */
    restore: () => {
      for (const key of keysStartingWith(prefix)) {
        const queued = read(key);
        if (queued) shown.set(key, queued);
      }
      show();

      const onStorage = ({ key }: StorageEvent) => {
        if (!key?.startsWith(prefix)) return;
        if (readItem(key) !== null) {
          const queued = read(key);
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
}
