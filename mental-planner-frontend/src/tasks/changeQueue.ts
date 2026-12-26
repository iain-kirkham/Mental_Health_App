import { keysStartingWith, readJson, removeItem, writeItem } from "@/lib/browserStorage";
import { createOutbox, type OutboxServer } from "@/lib/outbox";
import type { TaskChange } from "./taskChanges";

/** Where changes are saved. */
export type TaskServer = OutboxServer<TaskChange>;

const REAL_ID_PREFIX = "task-real-id-v1:";
const REMEMBER_IDS_MS = 30 * 24 * 60 * 60 * 1000;
/** Temporary ids are negative and hold the time they were made, times this, plus a random part so
 * that two tabs don't pick the same one. */
const ID_SCALE = 1000;

const outbox = createOutbox<TaskChange>("task-change-v1:", "task-changes");
let lastTempId = 0;

const isTemporary = (id: number) => id < 0;

/** The real id of something added under a temporary one, once saved. Any other id is unchanged. */
function resolve(id: number): number {
  return isTemporary(id) ? (readJson<number>(REAL_ID_PREFIX + id) ?? id) : id;
}

/** Changes to Tasks on their way to the server, and the temporary ids of what they add. */
export const changeQueue = {
  ...outbox,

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
    outbox.waiting().some((change) => change.type === "addTask" && change.tempId === tempId),

  /** App wiring: loads the shared queue and follows other tabs, until the returned cleanup. */
  restore: () => {
    const madeAt = (key: string) => -Number(key.slice(REAL_ID_PREFIX.length)) / ID_SCALE;
    keysStartingWith(REAL_ID_PREFIX)
      .filter((key) => madeAt(key) < Date.now() - REMEMBER_IDS_MS)
      .forEach(removeItem);
    return outbox.restore();
  },
};
