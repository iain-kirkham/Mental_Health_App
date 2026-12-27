"use client";

import React from "react";
import Link from "next/link";
import { format } from "date-fns";
import { useAuth } from "@clerk/nextjs";
import { useQuery } from "@tanstack/react-query";
import { History, Pause, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import PageHeader from "@/components/PageHeader";
import { ColorWash } from "@/components/focus/ColorWash";
import { TimeLeft } from "@/components/focus/TimeLeft";
import { useChannelColor } from "@/hooks/useChannelColor";
import { timer } from "@/timer/timer";
import { defaultFocusMinutes, FOCUS_PRESETS_MINUTES, useRun } from "@/timer/useRun";
import { CHANNEL_COLORS } from "@/lib/channel-color";
import { getTasksForDate } from "@/lib/tasks-api";
import { cn } from "@/lib/utils";

export default function Timer() {
    const { getToken, isSignedIn } = useAuth();

    const run = useRun();
    // This page only shows Focus sessions; a Stopwatch run elsewhere is left alone.
    const session = run?.kind === "focus" ? run : null;

    // Undefined until the user chooses, which includes choosing no task (null).
    const [chosenTaskId, setChosenTaskId] = React.useState<number | null>();
    const [chosenMinutes, setChosenMinutes] = React.useState<number>();

    const todayKey = format(new Date(), "yyyy-MM-dd");
    const { data: todaysTasks = [], isLoading: isLoadingTasks } = useQuery({
        queryKey: ["tasks", todayKey],
        queryFn: () => getTasksForDate(todayKey, getToken),
        enabled: isSignedIn === true,
    });

    // Until then, suggest the next task of the day.
    const suggestedTaskId = todaysTasks.find((task) => !task.completed)?.id ?? null;
    const selectedTaskId = chosenTaskId === undefined ? suggestedTaskId : chosenTaskId;
    // A session takes its task's own planned time unless told otherwise, as in the planner.
    const inputTime = chosenMinutes ?? defaultFocusMinutes(todaysTasks.find((task) => task.id === selectedTaskId));

    // A Focus session in progress (running or paused mid-session) elsewhere overrides the
    // uncommitted local duration/task choice below - this page reflects whatever's actually
    // accumulating in the shared timer, not a second, disconnected "what I meant to start" state.
    const isRunning = session?.running ?? false;
    const taskId = session ? session.taskId : selectedTaskId;
    const category = todaysTasks.find((task) => task.id === taskId)?.category;
    const channelColor = useChannelColor(category);
    // The planner's cards, or the app's own color when there is no category to take one from.
    const color = category ? channelColor : CHANNEL_COLORS[0];

    const setInputTime = (minutes: number) => {
        if (isNaN(minutes) || minutes <= 0) return;
        setChosenMinutes(minutes);
    };

    const handleTimeChange = (e: React.ChangeEvent<HTMLInputElement>) =>
        setInputTime(parseInt(e.target.value));

    const handleSelectTask = (taskId: number | null) => {
        setChosenTaskId(taskId);
        setChosenMinutes(undefined);
    };

    const startPause = () => {
        if (isRunning) timer.pause();
        else if (session) timer.resume();
        else timer.startFocus(selectedTaskId, inputTime);
    };

    const reset = () => {
        if (session) timer.cancel();
        setChosenTaskId(undefined);
    };

    return (
        <>
            <PageHeader title="Timer">
                <Button asChild variant="ghost" size="sm">
                    <Link href="/timer/history">
                        <History aria-hidden="true" />
                        Time history
                    </Link>
                </Button>
            </PageHeader>

            <div className="mx-auto w-full max-w-xl px-4 py-6 sm:py-12">
                <div className="rounded-lg bg-card shadow-md">
                    <div
                        className={cn(
                            "relative flex min-h-[30rem] flex-col gap-8 overflow-hidden rounded-lg border p-6 sm:min-h-[34rem] sm:p-8",
                            color.cardBorder,
                            color.cardFill
                        )}
                    >
                        {session ? (
                            <section aria-label="Current session" className="contents">
                                <ColorWash
                                    secondsLeft={session.secondsLeft ?? 0}
                                    lengthSeconds={session.lengthSeconds ?? 0}
                                    running={isRunning}
                                    colorClass={color.dot}
                                />
                                <div className="relative space-y-4">
                                    {session.taskId !== null && (
                                        <h2 className="line-clamp-4 break-words text-3xl font-semibold leading-tight tracking-tight text-foreground sm:text-4xl">
                                            {sessionTitle(session.taskId, todaysTasks)}
                                        </h2>
                                    )}
                                    <TimeLeft
                                        secondsLeft={session.secondsLeft ?? 0}
                                        running={isRunning}
                                        headline={session.taskId === null}
                                    />
                                </div>
                                <div className="relative mt-auto space-y-3">
                                    <div className="flex gap-2" role="group" aria-label="Timer controls">
                                        <Button onClick={startPause} variant="ghost" size="lg" className="bg-card/70 hover:bg-card">
                                            {isRunning ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}
                                            {isRunning ? "Pause" : "Resume"}
                                        </Button>
                                        <Button onClick={reset} variant="ghost" size="lg" className="hover:bg-card/70">
                                            Cancel session
                                        </Button>
                                    </div>
                                    <p className="text-sm text-foreground">
                                        Cancelling drops the time since your last pause.
                                    </p>
                                </div>
                            </section>
                        ) : (
                            <section aria-label="New session" className="contents">
                                {isSignedIn && (
                                    <TaskLinkPicker
                                        tasks={todaysTasks}
                                        selectedTaskId={selectedTaskId}
                                        onChange={handleSelectTask}
                                        isLoading={isLoadingTasks}
                                    />
                                )}
                                <LengthPicker minutes={inputTime} onSelect={setInputTime} onType={handleTimeChange} />
                                <Button onClick={startPause} size="lg" className="mt-auto self-start">
                                    <Play aria-hidden="true" />
                                    Start session
                                </Button>
                            </section>
                        )}
                    </div>
                </div>
            </div>
        </>
    );
}

function sessionTitle(taskId: number, todaysTasks: { id: number; title: string }[]) {
    const task = todaysTasks.find(({ id }) => id === taskId);
    // It can be for a Task on another day, which isn't loaded here.
    return task ? task.title || "Untitled task" : "Focus session";
}

function LengthPicker({
    minutes,
    onSelect,
    onType,
}: {
    minutes: number;
    onSelect: (minutes: number) => void;
    onType: (e: React.ChangeEvent<HTMLInputElement>) => void;
}) {
    return (
        <fieldset>
            <legend className="mb-3 text-lg font-semibold tracking-tight text-foreground">For how long?</legend>
            <div className="flex items-center gap-2">
                {FOCUS_PRESETS_MINUTES.map((preset) => (
                    <button
                        key={preset}
                        type="button"
                        onClick={() => onSelect(preset)}
                        aria-pressed={minutes === preset}
                        aria-label={`${preset} minutes`}
                        className={cn(
                            "h-10 flex-1 rounded-md text-sm font-medium tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                            minutes === preset
                                ? "bg-primary/15 text-primary"
                                : "bg-muted/60 text-foreground hover:bg-muted"
                        )}
                    >
                        {preset}
                    </button>
                ))}
                <Input
                    type="number"
                    min={1}
                    max={120}
                    value={minutes}
                    onChange={onType}
                    className="h-10 w-20 text-center tabular-nums"
                    aria-label="Session length in minutes"
                />
                <span className="text-sm text-muted-foreground" aria-hidden="true">
                    min
                </span>
            </div>
        </fieldset>
    );
}

function TaskLinkPicker({
    tasks,
    selectedTaskId,
    onChange,
    isLoading,
}: {
    tasks: { id: number; title: string }[];
    selectedTaskId: number | null;
    onChange: (id: number | null) => void;
    isLoading?: boolean;
}) {
    return (
        <div>
            <label htmlFor="focus-task-link" className="mb-3 block text-lg font-semibold tracking-tight text-foreground">
                What are you focusing on?
            </label>
            <select
                id="focus-task-link"
                value={selectedTaskId ?? ""}
                onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)}
                disabled={isLoading}
                className="w-full h-10 rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
            >
                {isLoading ? (
                    <option value="">Loading today&apos;s tasks…</option>
                ) : (
                    <>
                        <option value="">No task - just focus</option>
                        {tasks.map((task) => (
                            <option key={task.id} value={task.id}>
                                {task.title || "Untitled task"}
                            </option>
                        ))}
                    </>
                )}
            </select>
        </div>
    );
}
