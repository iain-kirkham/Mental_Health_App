import type { QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { HttpError, isGone, type GetToken } from "@/lib/backend";
import { toFriendlyMessage } from "@/lib/connectivity";
import * as api from "@/lib/mood-api";
import { createOutbox } from "@/lib/outbox";
import type { MoodEntryCreationDTO, MoodEntryResponseDTO } from "@/types";

export const MOOD_ENTRIES = ["mood-entries"];
export const MOOD_CONSENT = ["mood-consent"];
const SAVE_WAIT_MS = 5_000;
/** Replies that mean the entry itself is not acceptable, so sending it again can't work. */
const INVALID_STATUSES = [400, 413, 422];
const REFUSED = "We couldn't save your mood entry.";

/** Entries are told apart by their dateTime, so give each one a dateTime of its own. */
const outbox = createOutbox<MoodEntryCreationDTO>("mood-entry-v1:", "mood-entries");

/** Entries that `save` is waiting for, and why any were refused. Others are reported with a toast. */
const saving = new Map<string, { error?: unknown }>();

/** Who is signed in, null if nobody is, or undefined while that isn't known yet. */
let account: string | null | undefined;
const accountListeners = new Set<() => void>();

/** Resolves to who is signed in, once that is known, giving up after `ms`. */
async function knownAccount(ms: number) {
  if (account === undefined) {
    let known = () => {};
    await new Promise<void>((done) => {
      known = done;
      accountListeners.add(known);
      setTimeout(done, ms);
    });
    accountListeners.delete(known);
  }
  return account;
}

/**
 * The one owner of mood entries. An entry is kept in this browser until the server has it, so a
 * lost connection or closed page can't lose it. It is only ever kept for the person who wrote it. Read entries with the hook
 * in ./useMoodJournal.
 */
export const moodJournal = {
  ...outbox,

  /** Resolves once the entry is safe: "saved" on the server, or "waiting" in this browser to be
   * sent later. Rejects if nobody is signed in or the server refused it, and then it is not kept. */
  save: async (entry: MoodEntryCreationDTO): Promise<"saved" | "waiting"> => {
    const writer = await knownAccount(SAVE_WAIT_MS);
    if (writer === undefined) throw new Error("We couldn't check that you're signed in. Please try again.");
    if (writer === null) throw new Error("Sign in to save your mood entry.");

    const outcome: { error?: unknown } = {};
    saving.set(entry.dateTime, outcome);
    try {
      outbox.add(entry);
      await outbox.flush(SAVE_WAIT_MS);
    } finally {
      saving.delete(entry.dateTime);
    }
    if (outcome.error) throw outcome.error;
    return outbox.waiting().some(({ dateTime }) => dateTime === entry.dateTime) ? "waiting" : "saved";
  },

  load: api.getMoodEntries,

  /** Deletes a saved entry. */
  remove: async (id: number, queryClient: QueryClient, getToken: GetToken) => {
    try {
      await api.deleteMoodEntry(id, getToken);
    } catch (error) {
      if (!isGone(error)) throw error;
    }
    queryClient.setQueryData<MoodEntryResponseDTO[]>(MOOD_ENTRIES, (entries) => entries?.filter((it) => it.id !== id));
    void queryClient.invalidateQueries({ queryKey: MOOD_ENTRIES });
  },

  /** App wiring: connect again whenever the signed-in user changes. */
  connect: (userId: string | null | undefined, queryClient: QueryClient, getToken: GetToken) => {
    const reload = () => queryClient.invalidateQueries({ queryKey: MOOD_ENTRIES });
    account = userId;
    outbox.connect({
      userId: userId ?? null,
      save: async (entry, retry) => {
        const arrived = retry && (await api.getMoodEntriesAt(entry.dateTime, getToken)).length > 0;
        if (!arrived) {
          try {
            await api.createMoodEntry(entry, getToken);
          } catch (error) {
            // The user hasn't agreed to it being stored, so make sure they are asked.
            if (error instanceof HttpError && error.status === 403) void queryClient.invalidateQueries({ queryKey: MOOD_CONSENT });
            throw error;
          }
        }
        void reload();
        if (!saving.has(entry.dateTime)) toast.success("Mood entry saved.");
      },
      // These are someone's own words, so keep them after any other kind of failure. That includes
      // a missing consent (403): they are sent once the user agrees.
      canRetry: (error) => !(error instanceof HttpError && INVALID_STATUSES.includes(error.status)),
      refused: (entry, error) => {
        const outcome = saving.get(entry.dateTime);
        if (outcome) outcome.error = error ?? new Error(REFUSED);
        else toast.error(toFriendlyMessage(error, REFUSED));
      },
      reload,
    });
    if (userId !== undefined) accountListeners.forEach((known) => known());
  },
};
