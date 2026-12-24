import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TaskResponseDTO } from "@/types";
import type { CompletedFocusSession, RunEntry, TimerServer } from "./timer";

const MINUTE = 60_000;

/** An in-memory backend holding each Task's Actual minutes. */
class FakeServer implements TimerServer {
  totals = new Map<number, number>([[1, 10], [2, 0]]);
  entries: RunEntry[] = [];
  errors: string[] = [];
  failSaves = false;

  async getActualMinutes(taskId: number) {
    return this.totals.get(taskId) ?? 0;
  }
  async setActualMinutes(taskId: number, actualMinutes: number) {
    if (this.failSaves) throw new Error("offline");
    this.totals.set(taskId, actualMinutes);
  }
  async logEntry(entry: RunEntry) {
    this.entries.push(entry);
    return this.entries.length;
  }
  reportError(_error: unknown, fallbackMessage: string) {
    this.errors.push(fallbackMessage);
  }
}

/** Loads a fresh copy of the module, as a new tab or a page reload would. localStorage is shared. */
async function openTab(server: TimerServer) {
  vi.resetModules();
  const { timer } = await import("./timer");
  const views = await import("./useRun");
  timer.connect(server);
  await timer.restore();
  return { timer, ...views };
}

function task(id: number, overrides: Partial<TaskResponseDTO> = {}): TaskResponseDTO {
  return {
    id,
    title: `Task ${id}`,
    description: null,
    scheduledDate: "2026-12-24",
    startTime: null,
    endTime: null,
    completed: false,
    sortOrder: 0,
    plannedMinutes: null,
    actualMinutes: 10,
    category: null,
    archived: false,
    priority: "NORMAL",
    subtasks: [],
    ...overrides,
  };
}

const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

describe("timer", () => {
  let server: FakeServer;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 24, 9, 0, 0));
    localStorage.clear();
    server = new FakeServer();
  });

  afterEach(() => {
    vi.clearAllTimers();
    vi.useRealTimers();
  });

  it("records a completed Focus session once, and announces it", async () => {
    const { timer, useRun } = await openTab(server);
    const { result } = renderHook(() => useRun());
    const completed: CompletedFocusSession[] = [];
    timer.onFocusSessionCompleted((session) => completed.push(session));

    timer.startFocus(1, 25);
    await pass(25 * MINUTE);

    expect(server.totals.get(1)).toBe(35);
    expect(server.entries).toEqual([
      expect.objectContaining({ taskId: 1, minutes: 25, source: "FOCUS", entryDate: "2026-12-24" }),
    ]);
    expect(completed).toEqual([expect.objectContaining({ taskId: 1, durationMinutes: 25 })]);
    expect(result.current).toBeNull();
  });

  it("adds a second session on the same Task to the first", async () => {
    const { timer } = await openTab(server);
    timer.startFocus(1, 25);
    await pass(25 * MINUTE);
    timer.startFocus(1, 25);
    await pass(25 * MINUTE);

    expect(server.totals.get(1)).toBe(60);
    expect(server.entries).toHaveLength(2);
  });

  it("completes a Focus session without a Task, straight after another one", async () => {
    const { timer } = await openTab(server);
    timer.startFocus(null, 10);
    await pass(10 * MINUTE);
    timer.startFocus(null, 10);
    await pass(10 * MINUTE);

    expect(server.entries.map((entry) => [entry.taskId, entry.minutes])).toEqual([[null, 10], [null, 10]]);
  });

  it("counts each stretch once across pauses, as one entry", async () => {
    const { timer } = await openTab(server);
    timer.startFocus(1, 25);
    await pass(5 * MINUTE);
    timer.pause();
    await pass(60 * MINUTE);
    expect(server.totals.get(1)).toBe(15);
    expect(server.entries).toEqual([]);

    timer.resume();
    await pass(20 * MINUTE);
    expect(server.totals.get(1)).toBe(35);
    expect(server.entries).toEqual([expect.objectContaining({ minutes: 25 })]);
  });

  it("keeps time added by hand during a Run", async () => {
    const { timer } = await openTab(server);
    timer.startStopwatch(1);
    await pass(5 * MINUTE);
    timer.pause();
    await pass(0);
    server.totals.set(1, 45); // 15 so far, plus a 30-minute manual entry
    timer.resume();
    await pass(5 * MINUTE);
    timer.pause();
    await pass(0);

    expect(server.totals.get(1)).toBe(50);
  });

  it.each([
    ["running", false],
    ["paused", true],
  ])("records a %s Stopwatch run interrupted by another Task", async (_state, paused) => {
    const { timer, useRun } = await openTab(server);
    const { result } = renderHook(() => useRun());
    timer.startStopwatch(1);
    await pass(5 * MINUTE);
    if (paused) timer.pause();
    await pass(0);
    timer.startStopwatch(2);
    await pass(0);

    expect(server.totals.get(1)).toBe(15);
    expect(server.entries).toEqual([expect.objectContaining({ taskId: 1, minutes: 5, source: "STOPWATCH" })]);
    expect(result.current).toMatchObject({ taskId: 2, running: true, elapsedSeconds: 0 });
  });

  it("records an interrupted Focus session as a shorter one, without announcing it", async () => {
    const { timer } = await openTab(server);
    const onCompleted = vi.fn();
    timer.onFocusSessionCompleted(onCompleted);
    timer.startFocus(1, 25);
    await pass(8 * MINUTE);
    timer.startStopwatch(2);
    await pass(0);

    expect(server.entries).toEqual([expect.objectContaining({ minutes: 8, source: "FOCUS" })]);
    expect(onCompleted).not.toHaveBeenCalled();
  });

  it("discards only the time since the last pause when cancelled", async () => {
    const { timer } = await openTab(server);
    timer.startFocus(1, 25);
    await pass(5 * MINUTE);
    timer.pause();
    timer.resume();
    await pass(7 * MINUTE);
    timer.cancel();
    await pass(0);

    expect(server.totals.get(1)).toBe(15);
    expect(server.entries).toEqual([expect.objectContaining({ minutes: 5 })]);
  });

  it.each([
    ["running", false],
    ["paused", true],
  ])("records all of a %s Stopwatch run when stopped", async (_state, paused) => {
    const { timer, useRun } = await openTab(server);
    const { result } = renderHook(() => useRun());
    timer.startStopwatch(1);
    await pass(5 * MINUTE);
    if (paused) timer.pause();
    await pass(0);
    timer.stop();
    await pass(0);

    expect(server.totals.get(1)).toBe(15);
    expect(server.entries).toEqual([expect.objectContaining({ minutes: 5, source: "STOPWATCH" })]);
    expect(result.current).toBeNull();
  });

  it("does not stop a Focus session", async () => {
    const { timer, useRun } = await openTab(server);
    const { result } = renderHook(() => useRun());
    act(() => timer.startFocus(1, 25));
    act(() => timer.stop());
    expect(result.current).toMatchObject({ kind: "focus", running: true });
  });

  it("ends the Run when its Task is completed, without announcing it", async () => {
    const { timer, useRun } = await openTab(server);
    const { result } = renderHook(() => useRun());
    const onCompleted = vi.fn();
    timer.onFocusSessionCompleted(onCompleted);
    timer.startFocus(1, 25);
    await pass(8 * MINUTE);

    timer.taskCompleted(2);
    await pass(0);
    expect(result.current).toMatchObject({ taskId: 1, running: true });

    timer.taskCompleted(1);
    await pass(0);
    expect(server.totals.get(1)).toBe(18);
    expect(server.entries).toEqual([expect.objectContaining({ taskId: 1, minutes: 8 })]);
    expect(onCompleted).not.toHaveBeenCalled();
    expect(result.current).toBeNull();
  });

  it("keeps a deleted Task's time without the Task, up to when it was deleted", async () => {
    const { timer } = await openTab(server);
    timer.startStopwatch(1);
    await pass(5 * MINUTE);
    const deletedAt = Date.now();
    await pass(3 * MINUTE); // the delete was slow to reach the server
    timer.taskDeleted(1, deletedAt);
    await pass(0);

    expect(server.entries).toEqual([
      expect.objectContaining({ taskId: null, minutes: 5, endedAt: new Date(deletedAt).toISOString() }),
    ]);
    expect(server.totals.get(1)).toBe(10);
    expect(server.errors).toEqual([]);
  });

  it("records nothing when cancelled before any pause", async () => {
    const { timer } = await openTab(server);
    timer.startFocus(1, 25);
    await pass(5 * MINUTE);
    timer.cancel();
    await pass(0);

    expect(server.totals.get(1)).toBe(10);
    expect(server.entries).toEqual([]);
  });

  it("includes minutes from a failed save in the next one", async () => {
    const { timer } = await openTab(server);
    server.failSaves = true;
    timer.startStopwatch(1);
    await pass(5 * MINUTE);
    timer.pause();
    await pass(0);
    expect(server.errors).toEqual(["Unable to save tracked time."]);

    server.failSaves = false;
    timer.resume();
    await pass(5 * MINUTE);
    timer.pause();
    await pass(0);
    expect(server.totals.get(1)).toBe(20);
  });

  it("completes a session that ran out while the page was closed, at the time it ran out", async () => {
    const first = await openTab(server);
    first.timer.startFocus(1, 25);
    await pass(5 * MINUTE);
    vi.clearAllTimers(); // the page closes
    vi.setSystemTime(new Date(2026, 11, 24, 12, 0, 0));

    await openTab(server);
    await pass(0);
    expect(server.totals.get(1)).toBe(35);
    expect(server.entries).toEqual([
      expect.objectContaining({ minutes: 25, endedAt: new Date(2026, 11, 24, 9, 25, 0).toISOString() }),
    ]);
  });

  it("records a session once when two tabs both see it finish", async () => {
    const first = await openTab(server);
    first.timer.startFocus(1, 25);
    await pass(5 * MINUTE);
    await openTab(server);
    await pass(20 * MINUTE);

    expect(server.totals.get(1)).toBe(35);
    expect(server.entries).toHaveLength(1);
  });

  it("carries over a Run saved by the previous version", async () => {
    localStorage.setItem(
      "task-timer-state-v1",
      JSON.stringify({
        version: 0,
        state: {
          mode: "stopwatch",
          activeTaskId: 1,
          sessionLengthMinutes: null,
          startedAt: Date.now() - 5 * MINUTE,
          elapsedWhenPaused: 180,
          elapsedSeconds: 480,
          isRunning: true,
          baseActualMinutes: 7,
          firstStartedAt: new Date(Date.now() - 20 * MINUTE).toISOString(),
          runKey: "old-run",
          runStartActualMinutes: 7,
        },
      })
    );
    const { timer } = await openTab(server); // the old pause already saved 3 of the 10 minutes
    timer.pause();
    await pass(0);

    expect(server.totals.get(1)).toBe(15);
  });

  describe("views", () => {
    it("shows a live total that counts saved time once", async () => {
      const { timer, useTaskRun } = await openTab(server);
      const { result, rerender } = renderHook(({ t }) => useTaskRun(t), { initialProps: { t: task(1) } });

      act(() => timer.startStopwatch(1));
      await pass(5 * MINUTE);
      expect(result.current.liveActualSeconds).toBe(15 * 60);

      act(() => timer.pause());
      await pass(0);
      expect(result.current.liveActualSeconds).toBeNull();

      rerender({ t: task(1, { actualMinutes: 15 }) }); // the save reached the page
      act(() => timer.resume());
      await pass(1000);
      expect(result.current.liveActualSeconds).toBe(15 * 60 + 1);
    });

    it("shows a paused Focus session, only on its own Task", async () => {
      const { timer, useTaskRun } = await openTab(server);
      const here = renderHook(() => useTaskRun(task(1)));
      const elsewhere = renderHook(() => useTaskRun(task(2)));
      act(() => timer.startFocus(1, 25));
      await pass(MINUTE);
      act(() => timer.pause());

      expect(here.result.current.focus).toMatchObject({ running: false, secondsLeft: 24 * 60 });
      expect(elsewhere.result.current.focus).toBeNull();
    });

    it("defaults a session's length to the Task's planned minutes, else 25", async () => {
      const { defaultFocusMinutes } = await openTab(server);
      expect(defaultFocusMinutes(task(1, { plannedMinutes: 45 }))).toBe(45);
      expect(defaultFocusMinutes(task(1, { plannedMinutes: 0 }))).toBe(25);
      expect(defaultFocusMinutes(null)).toBe(25);
    });
  });
});
