import { useSyncExternalStore } from "react";
import { useAuth } from "@clerk/nextjs";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { toFriendlyMessage } from "@/lib/connectivity";
import { MOOD_ENTRIES, moodJournal } from "./moodJournal";

/** Entries that are only in this browser so far, oldest first. */
export function useWaitingMoodEntries() {
  return useSyncExternalStore(moodJournal.subscribe, moodJournal.pending, moodJournal.pendingOnServerRender);
}

/** Every saved entry, latest first. */
export function useMoodEntries() {
  const { getToken } = useAuth();
  const queryClient = useQueryClient();
  const { data: entries = [], isLoading, error } = useQuery({
    queryKey: MOOD_ENTRIES,
    queryFn: () => moodJournal.load(getToken),
    refetchOnMount: "always",
  });
  const { mutate, isPending, variables } = useMutation({
    // Say so straight away if it fails, instead of deleting it some time later.
    retry: false,
    networkMode: "always",
    mutationFn: (id: number) => moodJournal.remove(id, queryClient, getToken),
    onError: (error) => toast.error(toFriendlyMessage(error, "Unable to delete mood entry.")),
  });

  return {
    entries,
    isLoading,
    errorMessage: error && toFriendlyMessage(error, "Unable to load mood entries."),
    deleteEntry: (id: number) => mutate(id),
    deletingId: isPending ? variables : null,
  };
}
