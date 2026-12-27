import { useAuth } from "@clerk/nextjs";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { toFriendlyMessage } from "@/lib/connectivity";
import { getMoodConsent, giveMoodConsent, withdrawMoodConsent, type MoodConsent } from "@/lib/mood-consent-api";
import { MOOD_CONSENT, MOOD_ENTRIES, moodJournal } from "./moodJournal";

/**
 * Whether the user agrees to their mood entries being stored. The server refuses entries without
 * that. `given` is undefined while it isn't known, for example offline: entries can still be
 * written then, and wait in this browser.
 */
export function useMoodConsent() {
  const { getToken, userId } = useAuth();
  const queryClient = useQueryClient();
  const queryKey = [...MOOD_CONSENT, userId];
  const { data } = useQuery({ queryKey, queryFn: () => getMoodConsent(getToken), enabled: !!userId });

  const give = useMutation({
    retry: false,
    networkMode: "always",
    mutationFn: () => giveMoodConsent(getToken),
    onSuccess: (consent) => {
      queryClient.setQueryData<MoodConsent>(queryKey, consent);
      moodJournal.retry(); // entries may have been waiting for this
    },
    onError: (error) => toast.error(toFriendlyMessage(error, "We couldn't save that. Please try again.")),
  });

  const withdraw = useMutation({
    retry: false,
    networkMode: "always",
    mutationFn: () => withdrawMoodConsent(getToken),
    onSuccess: async () => {
      moodJournal.clear();
      // A list that is still loading could bring the deleted entries back.
      await queryClient.cancelQueries({ queryKey: MOOD_ENTRIES });
      queryClient.setQueryData(MOOD_ENTRIES, []);
      queryClient.setQueryData<MoodConsent>(queryKey, { givenAt: null });
      toast.success("Your mood entries have been deleted.");
    },
    onError: (error) => toast.error(toFriendlyMessage(error, "We couldn't delete your mood entries. Please try again.")),
  });

  return {
    given: data && data.givenAt !== null,
    give: () => give.mutate(),
    isGiving: give.isPending,
    /** Also permanently deletes every mood entry. */
    withdraw: (options?: { onSuccess?: () => void }) => withdraw.mutate(undefined, options),
    isWithdrawing: withdraw.isPending,
  };
}
