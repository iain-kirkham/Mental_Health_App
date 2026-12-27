import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TaskResponseDTO } from "@/types";
import { FakeTimerServer } from "./fakeTimerServer";
import type { TimerServer } from "./runSaves";
import type { CompletedFocusSession } from "./timer";

const MINUTE = 60_000;

let closeTabs: (() => void)[] = [];

/** Loads a fresh copy of the module, as a new tab or a page reload would. localStorage is shared. */
async function openTab(server: TimerServer) {
  vi.resetModules();
  const { timer } = await import("./timer");
  const views = await import("./useRun");
  timer.connect(server);
  const close = timer.restore();
  closeTabs.push(close);
  return { timer, close, ...views };
}

/** One lock per name for every tab, like the browser's. */
function fakeLocks() {
  const queues = new Map<string, Promise<unknown>>();
  return {
    request: (name: string, job: () => Promise<unknown>) => {
      const next = (queues.get(name) ?? Promise.resolve()).then(job);
      queues.set(name, next.catch(() => {}));
      return next;
    },
  };
}

/** Browsers tell other tabs when storage changes; jsdom has one window, so tell them all. */
function announceStorageChanges() {
  const setItem = Storage.prototype.setItem;
  const removeItem = Storage.prototype.removeItem;
  const announce = (key: string) =>
    setTimeout(() => act(() => void window.dispatchEvent(new StorageEvent("storage", { key }))), 0);
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (this: Storage, key, value) {
    setItem.call(this, key, value);
    announce(key);
  });
  vi.spyOn(Storage.prototype, "removeItem").mockImplementation(function (this: Storage, key) {
    removeItem.call(this, key);
    announce(key);
  });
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
    dueDate: null, important: null, urgent: null,
    subtasks: [],
    ...overrides,
  };
}

const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

describe("timer", () => {
  let server: FakeTimerServer;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 24, 9, 0, 0));
    localStorage.clear();
    server = new FakeTimerServer();
    vi.stubGlobal("navigator", Object.assign(Object.create(navigator), { locks: fakeLocks() }));
    announceStorageChanges();
  });

  afterEach(() => {
    closeTabs.forEach((close) => close());
    closeTabs = [];
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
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
    expect(completed).toHaveLength(1);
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
    expect(server.delays).toBe(0);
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
    server.offline = true;
    timer.startStopwatch(1);
    await pass(5 * MINUTE);
    timer.pause();
    await pass(0);
    expect(server.delays).toBe(1);

    server.offline = false;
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
    first.close();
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

  describe("when time can't be saved", () => {
    it("saves a finished Run once back online, telling the user only once", async () => {
      const { timer, useRun } = await openTab(server);
      const { result } = renderHook(() => useRun());
      server.offline = true;
      timer.startStopwatch(1);
      await pass(5 * MINUTE);
      timer.stop();
      await pass(0);
      timer.sync();
      await pass(0);
      expect(result.current).toBeNull();
      expect(server.delays).toBe(1);

      server.offline = false;
      timer.sync();
      await pass(0);
      timer.sync();
      await pass(0);
      expect(server.totals.get(1)).toBe(15);
      expect(server.entries).toEqual([expect.objectContaining({ taskId: 1, minutes: 5 })]);
    });

    it("saves it when the app is reopened, along with Runs from other Tasks", async () => {
      const first = await openTab(server);
      server.offline = true;
      first.timer.startStopwatch(1);
      await pass(5 * MINUTE);
      first.timer.startStopwatch(2);
      await pass(7 * MINUTE);
      first.timer.stop();
      await pass(0);
      first.close();

      server.offline = false;
      await openTab(server);
      await pass(0);
      expect([server.totals.get(1), server.totals.get(2)]).toEqual([15, 7]);
      expect(server.entries.map((entry) => entry.minutes).sort()).toEqual([5, 7]);
    });

    it("doesn't count time twice when only the reply was lost", async () => {
      const { timer } = await openTab(server);
      server.loseReplies = true;
      timer.startStopwatch(1);
      await pass(5 * MINUTE);
      timer.pause();
      await pass(0);
      timer.resume();
      await pass(3 * MINUTE);
      timer.stop();
      await pass(0);

      server.loseReplies = false;
      timer.sync();
      await pass(0);
      expect(server.totals.get(1)).toBe(18);
      expect(server.entries).toEqual([expect.objectContaining({ minutes: 8 })]);
    });

    it("keeps the time when the Task is gone by the time it is saved", async () => {
      const { timer } = await openTab(server);
      server.offline = true;
      timer.startStopwatch(1);
      await pass(5 * MINUTE);
      timer.stop();
      await pass(0);

      server.offline = false;
      server.totals.delete(1);
      timer.sync();
      await pass(0);
      expect(server.entries).toEqual([expect.objectContaining({ taskId: null, minutes: 5 })]);
    });

    it("keeps the entry when the Task is deleted elsewhere after its minutes were saved", async () => {
      const { timer } = await openTab(server);
      timer.startStopwatch(1);
      await pass(5 * MINUTE);
      timer.pause();
      await pass(0);
      server.totals.delete(1);
      timer.stop();
      await pass(0);

      expect(server.entries).toEqual([expect.objectContaining({ taskId: null, minutes: 5 })]);
      expect(server.delays).toBe(0);
    });

    it("never saves one user's time as another's", async () => {
      const { timer } = await openTab(server);
      server.offline = true;
      timer.startStopwatch(1);
      await pass(5 * MINUTE);
      timer.stop();
      await pass(0);

      const other = new FakeTimerServer();
      other.userId = "user_2";
      timer.connect(other);
      await pass(0);
      expect(other.entries).toEqual([]);

      server.offline = false;
      timer.connect(server);
      await pass(0);
      expect(server.entries).toHaveLength(1);
    });

    it("finds the entry for a reflection once it can be saved", async () => {
      const { timer } = await openTab(server);
      const completed: CompletedFocusSession[] = [];
      timer.onFocusSessionCompleted((session) => completed.push(session));
      server.offline = true;
      timer.startFocus(1, 25);
      await pass(25 * MINUTE);
      expect(completed).toHaveLength(1);
      expect(await completed[0].savedEntryId()).toBeNull();

      server.offline = false;
      expect(await completed[0].savedEntryId()).toBe(1);
      expect(server.entries).toHaveLength(1);
    });
  });

  describe("when signing out", () => {
    const timerKeys = () => Object.keys(localStorage).filter((key) => /^task-(run|timer)-/.test(key));
    const signedOut = () => Object.assign(new FakeTimerServer(), { userId: null });

    it("leaves none of the user's tracked time in the browser, and keeps their Run going", async () => {
      const { timer, useRun } = await openTab(server);
      const { result } = renderHook(() => useRun());
      timer.startFocus(1, 5);
      await pass(5 * MINUTE);
      timer.startStopwatch(1);
      await pass(2 * MINUTE);
      expect(timer.pending()).toEqual([]);

      await act(() => timer.clear());
      timer.connect(signedOut());
      await pass(MINUTE);
      expect(timerKeys()).toEqual([]);
      expect(result.current).toBeNull();

      timer.connect(server);
      await pass(0);
      expect(result.current).toMatchObject({ taskId: 1, running: true, elapsedSeconds: 180 });
    });

    it("saves waiting time first if it can", async () => {
      const { timer } = await openTab(server);
      server.offline = true;
      timer.startStopwatch(1);
      await pass(5 * MINUTE);
      timer.stop();
      await pass(0);
      expect(timer.pending()).toHaveLength(1);
      expect(await timer.flush(3_000)).toBe(1);

      server.offline = false;
      expect(await timer.flush(3_000)).toBe(0);
      expect(server.entries).toHaveLength(1);
    });

    it("drops the user's unsaved time, but not another user's", async () => {
      const { timer } = await openTab(server);
      server.offline = true;
      timer.startStopwatch(1);
      await pass(5 * MINUTE);
      timer.stop();
      await pass(0);

      const other = new FakeTimerServer();
      other.userId = "user_2";
      other.offline = true;
      timer.connect(other);
      timer.startStopwatch(2);
      await pass(MINUTE);
      timer.stop();
      await pass(0);
      await act(() => timer.clear());

      server.offline = other.offline = false;
      timer.connect(other);
      await pass(0);
      timer.connect(server);
      await pass(0);
      expect(other.entries).toEqual([]);
      expect(server.entries).toHaveLength(1);
    });

    it("ignores a reply that arrives afterwards", async () => {
      const { timer, useRun } = await openTab(server);
      const { result } = renderHook(() => useRun());
      await pass(0);
      const saveRun = server.saveRun.bind(server);
      server.saveRun = async (save) => {
        await new Promise((resolve) => setTimeout(resolve, 1_000));
        return saveRun(save);
      };
      timer.startStopwatch(1);
      await pass(500);
      const cleared = timer.clear();
      timer.connect(signedOut());
      await pass(2_000);
      await cleared;
      expect(timerKeys()).toEqual([]);
      expect(result.current).toBeNull();
    });
  });

  describe("in several tabs", () => {
    it("shows and controls the same Run everywhere", async () => {
      const first = await openTab(server);
      const second = await openTab(server);
      const inFirst = renderHook(() => first.useRun());
      const inSecond = renderHook(() => second.useRun());

      first.timer.startStopwatch(1);
      await pass(5 * MINUTE);
      expect(inSecond.result.current).toMatchObject({ taskId: 1, running: true, elapsedSeconds: 300 });

      second.timer.pause();
      await pass(MINUTE);
      expect(inFirst.result.current).toMatchObject({ running: false, elapsedSeconds: 300, unsavedSeconds: 0 });

      first.timer.resume();
      await pass(2 * MINUTE);
      second.timer.stop();
      await pass(MINUTE);
      expect(inFirst.result.current).toBeNull();
      expect(server.totals.get(1)).toBe(17);
      expect(server.entries).toEqual([expect.objectContaining({ minutes: 7 })]);
    });

    it("records the Run another tab started when something else is timed", async () => {
      const first = await openTab(server);
      const second = await openTab(server);
      const inFirst = renderHook(() => first.useRun());
      first.timer.startStopwatch(1);
      await pass(5 * MINUTE);
      second.timer.startStopwatch(2);
      await pass(MINUTE);

      expect(server.entries).toEqual([expect.objectContaining({ taskId: 1, minutes: 5 })]);
      expect(inFirst.result.current).toMatchObject({ taskId: 2, elapsedSeconds: 60 });
    });

    it("asks for a reflection in only one tab", async () => {
      const onCompleted = vi.fn();
      const first = await openTab(server);
      const second = await openTab(server);
      first.timer.onFocusSessionCompleted(onCompleted);
      second.timer.onFocusSessionCompleted(onCompleted);
      first.timer.startFocus(1, 25);
      await pass(26 * MINUTE);

      expect(onCompleted).toHaveBeenCalledTimes(1);
      expect(server.entries).toHaveLength(1);
      expect(server.totals.get(1)).toBe(35);
    });

    it("asks in only one tab even when two notice at the same moment", async () => {
      const announce = vi.fn();
      const first = await import("./runSaves");
      vi.resetModules();
      const second = await import("./runSaves");
      first.announceOnce("run", announce);
      second.announceOnce("run", announce);
      await pass(0);
      expect(announce).toHaveBeenCalledTimes(1);
    });

    it("tells the other tab that its loaded totals are out of date", async () => {
      const first = await openTab(server);
      const otherServer = new FakeTimerServer();
      await openTab(otherServer);
      first.timer.startStopwatch(1);
      await pass(5 * MINUTE);
      const before = otherServer.elsewhere;
      first.timer.pause();
      await pass(MINUTE);
      expect(otherServer.elsewhere).toBeGreaterThan(before);
    });
  });

  describe("on several devices", () => {
    /** Another device, which has its own browser storage. */
    async function onPhone(act: (phone: Awaited<ReturnType<typeof openTab>>) => void | Promise<void>) {
      const laptop = { ...localStorage };
      const userId = server.userId;
      localStorage.clear();
      const phone = await openTab(server);
      await pass(0);
      await act(phone);
      await pass(0);
      phone.close();
      localStorage.clear();
      Object.entries(laptop).forEach(([key, value]) => localStorage.setItem(key, value));
      server.userId = userId;
    }
    const check = async (tab: { timer: { sync: () => void } }) => {
      tab.timer.sync();
      await pass(1000);
    };

    it("shows and controls a Run started on another", async () => {
      const laptop = await openTab(server);
      const { result } = renderHook(() => laptop.useRun());
      laptop.timer.startStopwatch(1);
      await pass(5 * MINUTE);
      await onPhone((phone) => {
        expect(renderHook(() => phone.useRun()).result.current).toMatchObject({ taskId: 1, running: true, elapsedSeconds: 300 });
        phone.timer.pause();
      });
      await check(laptop);
      expect(result.current).toMatchObject({ running: false, elapsedSeconds: 300, unsavedSeconds: 0 });
      expect(server.elsewhere).toBeGreaterThan(0);

      laptop.timer.resume();
      await pass(2 * MINUTE);
      await onPhone((phone) => phone.timer.stop());
      await check(laptop);
      expect(result.current).toBeNull();
      expect(server.totals.get(1)).toBe(17);
      expect(server.entries).toEqual([expect.objectContaining({ minutes: 7 })]);
    });

    it("switches to a Run started on another, recording this one", async () => {
      const laptop = await openTab(server);
      const { result } = renderHook(() => laptop.useRun());
      laptop.timer.startStopwatch(1);
      await pass(5 * MINUTE);
      await onPhone((phone) => phone.timer.startStopwatch(2));
      await check(laptop);

      expect(result.current).toMatchObject({ taskId: 2, running: true });
      expect(server.entries).toEqual([expect.objectContaining({ taskId: 1, minutes: 5 })]);
    });

    it("doesn't finish a session that was cancelled on another, or ask how it went", async () => {
      const laptop = await openTab(server);
      const onCompleted = vi.fn();
      laptop.timer.onFocusSessionCompleted(onCompleted);
      laptop.timer.startFocus(1, 25);
      await pass(5 * MINUTE);
      await onPhone((phone) => phone.timer.cancel());
      await pass(25 * MINUTE); // without checking first

      expect(server.entries).toEqual([]);
      expect(server.totals.get(1)).toBe(10);
      expect(onCompleted).not.toHaveBeenCalled();
    });

    it("goes back to a session that was paused on another when it seems to have finished", async () => {
      const laptop = await openTab(server);
      const { result } = renderHook(() => laptop.useRun());
      const onCompleted = vi.fn();
      laptop.timer.onFocusSessionCompleted(onCompleted);
      laptop.timer.startFocus(1, 25);
      await pass(10 * MINUTE);
      await onPhone((phone) => phone.timer.pause());
      await pass(15 * MINUTE);
      expect(result.current).toMatchObject({ kind: "focus", running: false, elapsedSeconds: 600 });
      expect(onCompleted).not.toHaveBeenCalled();

      laptop.timer.resume();
      await pass(15 * MINUTE);
      expect(server.entries).toEqual([expect.objectContaining({ minutes: 25 })]);
      expect(onCompleted).toHaveBeenCalledTimes(1);
    });

    it("keeps time recorded offline, and then follows the other device's Run", async () => {
      const laptop = await openTab(server);
      const { result } = renderHook(() => laptop.useRun());
      server.offline = true;
      laptop.timer.startStopwatch(1);
      await pass(5 * MINUTE);
      server.offline = false;
      await onPhone((phone) => phone.timer.startStopwatch(2));
      server.offline = true;
      await pass(5 * MINUTE);
      laptop.timer.stop();
      await pass(0);
      server.offline = false;
      await check(laptop);

      expect(server.entries).toEqual([expect.objectContaining({ taskId: 1, minutes: 10 })]);
      expect(result.current).toMatchObject({ taskId: 2, running: true });
    });

    it("acts on what the user did last, even if the other device's clock is ahead", async () => {
      const laptop = await openTab(server);
      const { result } = renderHook(() => laptop.useRun());
      const now = Date.now();
      await onPhone((phone) => {
        vi.setSystemTime(now + 10 * MINUTE);
        phone.timer.startStopwatch(1);
      });
      vi.setSystemTime(now);
      await check(laptop);
      laptop.timer.startStopwatch(2);
      await check(laptop);
      expect(result.current).toMatchObject({ taskId: 2, running: true });
    });

    it("ends a Stopwatch run whose Task was deleted on another", async () => {
      const laptop = await openTab(server);
      const { result } = renderHook(() => laptop.useRun());
      laptop.timer.startStopwatch(1);
      await pass(5 * MINUTE);
      server.totals.delete(1);
      [...server.runs.values()][0].taskId = null;
      await check(laptop);
      expect(result.current).toBeNull();
      expect(server.entries).toEqual([expect.objectContaining({ taskId: null, minutes: 5 })]);
    });

    it("shows whoever signs in their own Run", async () => {
      const { timer, useRun } = await openTab(server);
      const { result } = renderHook(() => useRun());
      timer.startStopwatch(1);
      await pass(5 * MINUTE);

      const other = new FakeTimerServer();
      other.userId = "user_2";
      timer.connect(other);
      await pass(0);
      expect(result.current).toBeNull();
      expect(other.runs.size).toBe(0);

      timer.connect(server);
      await pass(0);
      expect(result.current).toMatchObject({ taskId: 1, running: true, elapsedSeconds: 300 });
    });
  });

  it("doesn't let the next Run's start arrive before a cancel, which would keep the cancelled time", async () => {
    const { timer } = await openTab(server);
    timer.startFocus(1, 25);
    await pass(5 * MINUTE);
    const saveRun = server.saveRun.bind(server);
    server.saveRun = async (save) => {
      if (save.endedAt) throw new TypeError("Failed to fetch");
      return saveRun(save);
    };
    timer.cancel();
    timer.startStopwatch(2);
    await pass(0);
    server.saveRun = saveRun;
    timer.sync();
    await pass(0);

    expect(server.entries).toEqual([]);
    expect(server.runs.size).toBe(2);
  });

  it("says nothing about a delay until there is time to lose", async () => {
    const { timer } = await openTab(server);
    server.offline = true;
    timer.startStopwatch(1);
    await pass(5 * MINUTE);
    expect(server.delays).toBe(0);
    timer.pause();
    await pass(0);
    expect(server.delays).toBe(1);
  });

  describe("after an update from the version that added up the time itself", () => {
    const startedAt = new Date(2026, 11, 24, 8, 40).toISOString();
    const run = (changes = {}) => ({
      key: "old-run", userId: "user_1", kind: "stopwatch", taskId: 1, lengthMinutes: null, startedAt,
      segmentStartedAt: Date.now() - 5 * MINUTE, secondsAtLastPause: 180, lastPausedAt: startedAt, savedMinutes: 3, ...changes,
    });
    const store = (version: number, state: object) => localStorage.setItem("task-timer-state-v1", JSON.stringify({ version, state }));
    const storeSave = (minutes: number, ended: boolean, ledger?: object) => {
      const entry = { taskId: 1, startedAt, endedAt: startedAt, minutes, entryDate: "2026-12-24", source: "STOPWATCH" };
      const save = { runKey: "old-run", userId: "user_1", taskId: 1, minutes, alreadySaved: 0, entry: ended ? entry : null };
      localStorage.setItem("task-timer-pending-v1:old-run", JSON.stringify(save));
      if (ledger) localStorage.setItem("task-timer-ledger-v1", JSON.stringify([{ runKey: "old-run", savedMinutes: 0, ended: false, ...ledger }]));
    };

    it.each([
      ["last", 1, () => ({ run: run() })],
      ["one before", 0, () => ({
        mode: "stopwatch", activeTaskId: 1, sessionLengthMinutes: null, startedAt: Date.now() - 5 * MINUTE,
        elapsedWhenPaused: 180, firstStartedAt: startedAt, runKey: "old-run",
      })],
    ])("carries on a Run from the %s version, adding only what isn't saved", async (_which, version, state) => {
      store(version, state());
      const { timer, useRun } = await openTab(server); // the old pause already saved 3 of the 10 minutes
      expect(renderHook(() => useRun()).result.current).toMatchObject({ elapsedSeconds: 480, unsavedSeconds: 300 });
      timer.stop();
      await pass(0);
      expect(server.totals.get(1)).toBe(15);
      expect(server.entries).toEqual([expect.objectContaining({ minutes: 8 })]);
    });

    it("saves a finished Run that was waiting", async () => {
      storeSave(5, true);
      await openTab(server);
      await pass(0);
      expect(server.totals.get(1)).toBe(15);
      expect(server.entries).toEqual([expect.objectContaining({ minutes: 5 })]);
      expect(localStorage.getItem("task-timer-pending-v1:old-run")).toBeNull();
    });

    it("doesn't count time twice when it had arrived and only the reply was lost", async () => {
      server.totals.set(1, 15);
      server.entries.push({ taskId: 1, startedAt, endedAt: startedAt, minutes: 5, entryDate: "2026-12-24", source: "STOPWATCH" });
      storeSave(5, true, { attempt: { total: 15, minutes: 5 }, entryAttempted: true });
      await openTab(server);
      await pass(0);
      expect(server.totals.get(1)).toBe(15);
      expect(server.entries).toHaveLength(1);
    });

    it("settles a waiting pause before the rest of the same Run", async () => {
      store(1, { run: run({ savedMinutes: 0 }) });
      storeSave(3, false);
      server.offline = true;
      const { timer } = await openTab(server);
      timer.stop();
      await pass(0);
      server.offline = false;
      timer.sync();
      await pass(0);
      expect(server.totals.get(1)).toBe(18);
      expect(server.entries).toEqual([expect.objectContaining({ minutes: 8 })]);
    });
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
