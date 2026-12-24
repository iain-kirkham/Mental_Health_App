import { useState } from "react";
import { updateTimeEntryReflection } from "@/lib/tasks-api";
import { toFriendlyMessage } from "@/lib/connectivity";
import type { EnergyRating } from "@/types";

export type FocusReflectionData = {
  score: number;
  notes: string;
  energyRating: EnergyRating | null;
};

export default function useFocusReflection(getToken: () => Promise<string | null>) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitStatus, setSubmitStatus] = useState<'idle' | 'success' | 'error'>('idle');
  const [errorMessage, setErrorMessage] = useState<string>('');

  /**
   * Attaches a reflection to the entry the completed Focus session left. `getEntryId` resolves to
   * null while that entry can't be saved; the session itself is kept and retried by the timer, so
   * logging it here as well would record it twice.
   */
  const saveReflection = async (getEntryId: () => Promise<number | null>, reflection: FocusReflectionData) => {
    setIsSubmitting(true);
    setSubmitStatus('idle');
    setErrorMessage('');

    try {
      const entryId = await getEntryId();
      if (entryId === null) {
        throw new Error("Your session isn't saved yet, so this can't be added to it. Try again once you're online and signed in.");
      }
      await updateTimeEntryReflection(
        entryId,
        { score: reflection.score, notes: reflection.notes || null, energyRating: reflection.energyRating },
        getToken
      );
      setSubmitStatus('success');
      return { ok: true } as const;
    } catch (error) {
      const message = toFriendlyMessage(error, 'An unexpected error occurred. Please try again.');
      setSubmitStatus('error');
      setErrorMessage(message);
      return { ok: false, message } as const;
    } finally {
      setIsSubmitting(false);
    }
  };

  return {
    isSubmitting,
    submitStatus,
    errorMessage,
    saveReflection,
    setSubmitStatus,
    setErrorMessage,
  };
}
