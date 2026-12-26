import { expect, it } from "vitest";
import { task } from "@/tasks/testHarness";
import type { TaskTimeEntryResponseDTO } from "@/types";
import { summariseDay } from "./daySummary";

const entry = (id: number, taskId: number | null, minutes: number, source: TaskTimeEntryResponseDTO["source"] = "STOPWATCH") => ({
  id, taskId, minutes, source, taskTitle: taskId === null ? null : `Task ${taskId}`, startedAt: null, endedAt: null,
  entryDate: "2026-12-24", notes: null, score: null, energyRating: null,
});

it("puts scheduled Tasks first in planned order, then other Tasks, then time without a Task", () => {
  const tasks = [task({ id: 2, sortOrder: 1 }), task({ id: 1, sortOrder: 0, completed: true })];
  const { rows } = summariseDay(tasks, [entry(13, 9, 5), entry(12, null, 5), entry(11, 2, 5)]);
  expect(rows.map(({ taskId, title, scheduled, completed }) => [taskId, title, scheduled, completed])).toEqual([
    [1, "Task 1", true, true], [2, "Task 2", true, false], [9, "Task 9", false, false], [null, "No Task", false, false],
  ]);
});

it("counts only this day's entries, not the Task's total from every day", () => {
  const { rows, trackedMinutes } = summariseDay([task({ id: 1, actualMinutes: 500 })], [entry(12, 1, 20), entry(11, 1, 10)]);
  expect(trackedMinutes).toBe(30);
  expect(rows[0].trackedMinutes).toBe(30);
  expect(rows[0].entries.map(({ id }) => id)).toEqual([11, 12]); // as they happened
});

it("adds up the plan from Tasks with an estimate, and the focused time from Focus sessions", () => {
  const tasks = [task({ id: 1, plannedMinutes: 60 }), task({ id: 2, plannedMinutes: 30 }), task({ id: 3 }), task({ id: 4, plannedMinutes: 0 })];
  const day = summariseDay(tasks, [entry(13, 1, 25, "FOCUS"), entry(12, 1, 10), entry(11, null, 50, "FOCUS")]);
  expect(day).toMatchObject({ trackedMinutes: 85, plannedMinutes: 90, focusedMinutes: 75 });
  expect(day.rows.map(({ plannedMinutes }) => plannedMinutes)).toEqual([60, 30, null, null, null]);
});

it("is empty for an empty day", () => {
  expect(summariseDay([], [])).toEqual({ trackedMinutes: 0, plannedMinutes: 0, focusedMinutes: 0, rows: [] });
});
