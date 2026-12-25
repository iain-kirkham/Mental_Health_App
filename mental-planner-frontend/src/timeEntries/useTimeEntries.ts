import { useAuth } from "@clerk/nextjs";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { toFriendlyMessage } from "@/lib/connectivity";
import { timeEntryStore, type ManualEntry } from "./timeEntries";

function useStore() {
  const { getToken } = useAuth();
  return timeEntryStore(useQueryClient(), getToken);
}

/** Fail straight away instead of waiting or trying again: sending an entry twice would add its time
 * twice. */
const ONCE = { retry: false, networkMode: "always" } as const;

/** One Task's entries. */
export function useTaskTimeEntries(taskId: number) {
  const { data: entries = [], isLoading } = useQuery({ ...useStore().ofTask(taskId), refetchOnMount: "always" });
  return { entries, isLoading };
}

/** Every entry, with or without a Task. */
export function useAllTimeEntries() {
  const { data: entries = [], isLoading, error } = useQuery({ ...useStore().all(), refetchOnMount: "always" });
  return {
    entries,
    isLoading,
    errorMessage: error && toFriendlyMessage(error, "Unable to load your time history."),
  };
}

export function useAddManualEntry() {
  const store = useStore();
  const { mutate: add, isPending: isAdding } = useMutation({
    ...ONCE,
    mutationFn: (entry: ManualEntry) => store.addManual(entry),
    onError: (error) => toast.error(toFriendlyMessage(error, "Unable to save time entry.")),
  });
  return { add, isAdding };
}

export function useDeleteTimeEntry() {
  const store = useStore();
  const { mutate, isPending, variables } = useMutation({
    ...ONCE,
    mutationFn: (entryId: number) => store.remove(entryId),
    onError: (error) => toast.error(toFriendlyMessage(error, "Unable to delete time entry.")),
  });
  return { deleteEntry: (entryId: number) => mutate(entryId), deletingId: isPending ? variables : null };
}
