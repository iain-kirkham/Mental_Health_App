"use client";

import React, { useEffect, useState } from "react";
import { useAuth } from "@clerk/nextjs";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import MoodOption from "@/components/mood/MoodOption";
import { toFriendlyMessage } from "@/lib/connectivity";
import { getScoreEmoji, ENERGY_RATING_OPTIONS } from "@/lib/focus-format";
import { updateTimeEntryReflection } from "@/lib/tasks-api";
import { timer, type CompletedFocusSession } from "@/timer/timer";
import type { EnergyRating } from "@/types";

/**
 * Asks how each completed Focus session went, and adds the answer to the entry the timer logged for
 * it. Mounted once at the app root, so it asks whichever page is open. Sessions that complete while
 * the form is open wait their turn.
 */
export function FocusReflection() {
    const [waiting, setWaiting] = useState<CompletedFocusSession[]>([]);

    useEffect(() => timer.onFocusSessionCompleted((session) => setWaiting((all) => [...all, session])), []);

    const session = waiting[0];
    if (!session) return null;
    return <ReflectionForm key={session.runKey} session={session} onDone={() => setWaiting((all) => all.slice(1))} />;
}

function ReflectionForm({ session, onDone }: { session: CompletedFocusSession; onDone: () => void }) {
    const { getToken } = useAuth();
    const queryClient = useQueryClient();
    const [score, setScore] = useState(3);
    const [notes, setNotes] = useState("");
    const [energyRating, setEnergyRating] = useState<EnergyRating | null>(null);
    const [isSubmitting, setIsSubmitting] = useState(false);

    // Not a mutation: those wait while offline, and the user should get the form back instead.
    const save = async () => {
        setIsSubmitting(true);
        try {
            const entryId = await session.savedEntryId();
            if (entryId === null) {
                throw new Error("Your session isn't saved yet, so this can't be added to it. Try again once you're online and signed in.");
            }
            await updateTimeEntryReflection(entryId, { score, notes: notes.trim() || null, energyRating }, getToken);
            void queryClient.invalidateQueries({ queryKey: ["task-time-entries"] });
            toast.success("Session saved.");
            onDone();
        } catch (error) {
            toast.error(toFriendlyMessage(error, "An unexpected error occurred. Please try again."));
            setIsSubmitting(false);
        }
    };

    return (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in duration-300">
            <div className="bg-card rounded-lg p-8 max-w-md w-full shadow-lg border border-border animate-in zoom-in duration-200">
                <div className="mb-6">
                    <h2 className="text-xl font-semibold text-foreground">
                        How did that session go?
                    </h2>
                </div>

                <div className="space-y-5">
                    <div>
                        <label className="block mb-3 text-sm font-semibold text-foreground">
                            Score (1-5)
                        </label>
                        <div className="flex items-center gap-3">
                            <Input
                                type="number"
                                min={1}
                                max={5}
                                value={score}
                                onChange={(e) => setScore(Number(e.target.value))}
                                className="w-20 text-center text-lg font-semibold h-11"
                                disabled={isSubmitting}
                                aria-label="Session score"
                            />
                            <span className="text-2xl" aria-hidden>{getScoreEmoji(score)}</span>
                        </div>
                    </div>

                    <div>
                        <label className="block mb-3 text-sm font-semibold text-foreground">
                            How did it leave you feeling? (optional)
                        </label>
                        <div className="flex gap-3">
                            {ENERGY_RATING_OPTIONS.map((option) => (
                                <MoodOption<EnergyRating>
                                    key={option.value}
                                    value={option.value}
                                    label={option.label}
                                    icon={option.icon}
                                    colorClass={option.colorClass}
                                    selected={energyRating === option.value}
                                    onSelect={(v) => setEnergyRating(energyRating === v ? null : v)}
                                    disabled={isSubmitting}
                                    ariaLabel={option.ariaLabel}
                                />
                            ))}
                        </div>
                    </div>

                    <div>
                        <label className="block mb-3 text-sm font-semibold text-foreground">
                            Notes (optional)
                        </label>
                        <textarea
                            value={notes}
                            onChange={(e) => setNotes(e.target.value)}
                            rows={4}
                            placeholder="What helped you focus? Any distractions?"
                            className="w-full rounded-md border border-input bg-transparent p-3 text-sm text-foreground disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring transition-colors resize-none"
                            disabled={isSubmitting}
                            aria-label="Session notes"
                        />
                    </div>
                </div>

                <div className="flex gap-3 mt-8">
                    <Button
                        variant="outline"
                        onClick={onDone}
                        disabled={isSubmitting}
                        className="flex-1 h-11 font-medium"
                    >
                        Cancel
                    </Button>
                    <Button
                        onClick={save}
                        disabled={isSubmitting}
                        className="flex-1 h-11 font-medium disabled:opacity-50 disabled:cursor-not-allowed transition-colors duration-200"
                    >
                        {isSubmitting ? 'Saving…' : 'Save session'}
                    </Button>
                </div>
            </div>
        </div>
    );
}
