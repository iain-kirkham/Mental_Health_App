import type { QueryClient } from "@tanstack/react-query";
import { isGone, type GetToken } from "@/lib/backend";
import * as api from "@/lib/tasks-api";
import { taskCache } from "@/tasks/taskCache";
import type { RunEntry } from "@/timer/oldSaves";
import type { TaskTimeEntryResponseDTO, TimeEntryReflectionRequestDTO } from "@/types";

export type ManualEntry = { taskId: number; entryDate: string; minutes: number; notes: string | null };

/** Every cached list of entries has a key starting with this. */
const TIME_ENTRIES = "time-entries";
const FIRST_DAY = "1970-01-01";
/** Entries added by hand can be dated ahead. */
const LAST_DAY = "2999-12-31";

/**
 * The one owner of TaskTimeEntries: loads them, changes them, and keeps every screen showing them
 * up to date. Read them with the hooks in ./useTimeEntries.
 */
export function timeEntryStore(queryClient: QueryClient, getToken: GetToken) {
  const refresh = () => queryClient.invalidateQueries({ queryKey: [TIME_ENTRIES] });

  return {
    refresh,

    /** One Task's entries, most recent day first. */
    ofTask: (taskId: number) => ({
      queryKey: [TIME_ENTRIES, taskId],
      queryFn: () => api.getTaskTimeEntries(taskId, getToken),
    }),

    /** The entries counted toward one day ("YYYY-MM-DD"), with or without a Task, latest first. */
    onDay: (date: string) => ({
      queryKey: [TIME_ENTRIES, "day", date],
      queryFn: () => api.getTimeEntriesInRange(date, date, getToken),
    }),

    /** Every entry, with or without a Task, most recent day first. */
    all: () => ({
      queryKey: [TIME_ENTRIES, "all"],
      queryFn: () => api.getTimeEntriesInRange(FIRST_DAY, LAST_DAY, getToken),
    }),

    /** For Runs left by the previous version only: the server records them itself now.
     * Records a Run that has ended, and resolves to its entry's id. Its minutes are already in the
     * Task's Actual minutes. */
    logRun: async (run: RunEntry): Promise<number> => {
      const created = await api.logTimeEntry({ ...run, notes: null, score: null, energyRating: null }, getToken);
      void refresh();
      return created.id;
    },

    /** The id of the entry already recorded for this Run, if there is one. */
    findRun: async (run: RunEntry): Promise<number | null> => {
      const sameDay = await api.getTimeEntriesInRange(run.entryDate, run.entryDate, getToken);
      const match = sameDay.find(
        (other) =>
          other.source === run.source &&
          other.startedAt !== null &&
          Date.parse(other.startedAt) === Date.parse(run.startedAt)
      );
      return match?.id ?? null;
    },

    /** Adds time by hand, which also adds it to the Task's Actual minutes. */
    addManual: async (entry: ManualEntry): Promise<void> => {
      try {
        await api.logTimeEntry(
          { ...entry, startedAt: null, endedAt: null, source: "MANUAL", score: null, energyRating: null },
          getToken
        );
      } finally {
        // Even after an error: it may have arrived, with only the reply lost.
        void refresh();
        void taskCache(queryClient).refresh();
      }
    },

    /** Adds a reflection to a completed Focus session's entry. */
    rate: async (entryId: number, reflection: TimeEntryReflectionRequestDTO): Promise<void> => {
      await api.updateTimeEntryReflection(entryId, reflection, getToken);
      void refresh();
    },

    /** Deletes an entry. Time added by hand also comes off the Task's Actual minutes. */
    remove: async (entryId: number): Promise<void> => {
      try {
        await api.deleteTimeEntry(entryId, getToken);
      } catch (error) {
        if (!isGone(error)) throw error;
      }
      queryClient.setQueriesData<TaskTimeEntryResponseDTO[]>({ queryKey: [TIME_ENTRIES] }, (entries) =>
        entries?.filter((entry) => entry.id !== entryId)
      );
      void refresh();
      void taskCache(queryClient).refresh();
    },
  };
}

/** Entries grouped by the day they count toward, keeping their order. */
export function byDay(entries: TaskTimeEntryResponseDTO[]) {
  const days = new Map<string, { date: string; minutes: number; entries: TaskTimeEntryResponseDTO[] }>();
  for (const entry of entries) {
    const day = days.get(entry.entryDate) ?? { date: entry.entryDate, minutes: 0, entries: [] };
    day.minutes += entry.minutes;
    day.entries.push(entry);
    days.set(entry.entryDate, day);
  }
  return [...days.values()];
}
