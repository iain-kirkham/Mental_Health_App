"use client";

import * as DialogPrimitive from "@radix-ui/react-dialog";
import { useEffect, useState } from "react";
import { useAuth } from "@clerk/nextjs";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ColorWash } from "@/components/focus/ColorWash";
import { useChannelColor } from "@/hooks/useChannelColor";
import { CHANNEL_COLORS } from "@/lib/channel-color";
import { toFriendlyMessage } from "@/lib/connectivity";
import { ENERGY_RATING_OPTIONS, SCORES } from "@/lib/focus-format";
import { cn } from "@/lib/utils";
import { taskCache } from "@/tasks/taskCache";
import { timeEntryStore } from "@/timeEntries/timeEntries";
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
    const [score, setScore] = useState<number | null>(null);
    const [notes, setNotes] = useState("");
    const [energyRating, setEnergyRating] = useState<EnergyRating | null>(null);
    const [isSubmitting, setIsSubmitting] = useState(false);

    const [task] = useState(() => (session.taskId === null ? null : taskCache(queryClient).find(session.taskId)));
    const channelColor = useChannelColor(task?.category);
    const color = task?.category ? channelColor : CHANNEL_COLORS[0];
    const hasAnswer = score !== null || energyRating !== null || notes.trim() !== "";

    // Not a mutation: those wait while offline, and the user should get the form back instead.
    const save = async () => {
        setIsSubmitting(true);
        try {
            const entryId = await session.savedEntryId();
            if (entryId === null) {
                throw new Error("Your session isn't saved yet, so this can't be added to it. Try again once you're online and signed in.");
            }
            await timeEntryStore(queryClient, getToken).rate(entryId, { score, notes: notes.trim() || null, energyRating });
            toast.success("Saved.");
            onDone();
        } catch (error) {
            toast.error(toFriendlyMessage(error, "An unexpected error occurred. Please try again."));
            setIsSubmitting(false);
        }
    };

    // Escape is easily pressed by accident when this has just appeared, so it never drops an answer.
    const keepAnswer = (event: KeyboardEvent) => {
        if (hasAnswer || isSubmitting) event.preventDefault();
    };

    return (
        <DialogPrimitive.Root open onOpenChange={(open) => !open && onDone()}>
            <DialogPrimitive.Portal>
                <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/80 animate-in fade-in-0 motion-reduce:animate-none" />
                <DialogPrimitive.Content
                    aria-describedby="session-summary"
                    onEscapeKeyDown={keepAnswer}
                    onInteractOutside={(event) => event.preventDefault()}
                    onOpenAutoFocus={(event) => {
                        // Not on a control: someone could be in the middle of typing somewhere else.
                        event.preventDefault();
                        (event.currentTarget as HTMLElement).focus();
                    }}
                    className={cn(
                        "fixed left-1/2 top-1/2 z-50 max-h-[90dvh] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-lg border bg-card shadow-lg outline-none",
                        "animate-in fade-in-0 motion-reduce:animate-none",
                        color.cardBorder
                    )}
                >
                    <div className="relative overflow-hidden p-6 sm:p-8">
                        {/* The color that rose during the session has reached the top. */}
                        <ColorWash secondsLeft={0} lengthSeconds={1} running colorClass={color.dot} />

                        <form
                            className="relative space-y-7"
                            onSubmit={(event) => {
                                event.preventDefault();
                                void save();
                            }}
                        >
                            <div className="space-y-2">
                                <DialogPrimitive.Title id="session-question" className="text-2xl font-semibold leading-tight tracking-tight text-foreground sm:text-3xl">
                                    How did that session go?
                                </DialogPrimitive.Title>
                                <p id="session-summary" className="break-words text-base text-foreground">
                                    {session.minutes} {session.minutes === 1 ? "minute" : "minutes"}
                                    {task ? ` on ${task.title || "Untitled task"}` : " of focus"}
                                </p>
                            </div>

                            <fieldset disabled={isSubmitting} aria-labelledby="session-question" className="grid grid-cols-5 gap-1.5 sm:gap-2">
                                {SCORES.map(({ emoji, label }, index) => (
                                    <label
                                        key={label}
                                        className={cn(
                                            "relative flex cursor-pointer flex-col items-center gap-1.5 rounded-lg border-2 px-1 py-3 text-center text-xs text-foreground transition-colors sm:text-sm",
                                            "has-focus-visible:ring-2 has-focus-visible:ring-ring",
                                            score === index + 1 ? "border-foreground bg-card font-semibold" : "border-transparent bg-card/60 hover:bg-card"
                                        )}
                                    >
                                        <input
                                            type="radio"
                                            name="session-score"
                                            className="sr-only"
                                            checked={score === index + 1}
                                            onChange={() => setScore(index + 1)}
                                        />
                                        <span className="text-3xl leading-none" aria-hidden="true">{emoji}</span>
                                        <span>{label}</span>
                                    </label>
                                ))}
                            </fieldset>

                            <fieldset disabled={isSubmitting}>
                                <legend className="mb-2 text-sm font-medium text-foreground">How did it leave you feeling?</legend>
                                <div className="flex gap-2">
                                    {ENERGY_RATING_OPTIONS.map(({ value, label }) => (
                                        <button
                                            key={value}
                                            type="button"
                                            aria-pressed={energyRating === value}
                                            onClick={() => setEnergyRating(energyRating === value ? null : value)}
                                            className={cn(
                                                "rounded-full border-2 px-4 py-2 text-sm text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                                                energyRating === value ? "border-foreground bg-card font-semibold" : "border-transparent bg-card/60 hover:bg-card"
                                            )}
                                        >
                                            {label}
                                        </button>
                                    ))}
                                </div>
                            </fieldset>

                            <div>
                                <label htmlFor="session-notes" className="mb-2 block text-sm font-medium text-foreground">
                                    Notes
                                </label>
                                <textarea
                                    id="session-notes"
                                    value={notes}
                                    onChange={(event) => setNotes(event.target.value)}
                                    rows={3}
                                    placeholder="What helped, or got in the way?"
                                    disabled={isSubmitting}
                                    className="block w-full resize-none rounded-lg bg-card/60 p-3 text-sm leading-relaxed text-foreground placeholder:text-muted-foreground focus:bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                />
                            </div>

                            <div className="flex items-center gap-2">
                                <Button type="submit" size="lg" disabled={isSubmitting || !hasAnswer}>
                                    {isSubmitting ? "Saving…" : "Save"}
                                </Button>
                                <Button type="button" variant="ghost" size="lg" className="hover:bg-card/70" onClick={onDone} disabled={isSubmitting}>
                                    Skip
                                </Button>
                            </div>
                        </form>
                    </div>
                </DialogPrimitive.Content>
            </DialogPrimitive.Portal>
        </DialogPrimitive.Root>
    );
}
