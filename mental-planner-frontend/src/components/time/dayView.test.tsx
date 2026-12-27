import { onlineManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import DayView from "./DayView";
import * as api from "@/lib/tasks-api";
import { task } from "@/tasks/testHarness";
import { timer } from "@/timer/timer";
import type { TaskResponseDTO, TaskTimeEntryResponseDTO } from "@/types";

vi.mock("sonner", () => ({ toast: { error: vi.fn() } }));
vi.mock("@clerk/nextjs", () => ({ useAuth: () => ({ getToken: async () => "token" }) }));
vi.mock("@/lib/tasks-api", async (original) => ({
  ...(await original<typeof api>()),
  getTasksForDate: vi.fn(),
  getTimeEntriesInRange: vi.fn(),
  deleteTimeEntry: vi.fn(),
}));
// Loading these also needs an account.
vi.mock("@/hooks/useCategoryColors", () => ({ useCategoryColors: () => ({}) }));

const server = vi.mocked(api);
let tasks: TaskResponseDTO[];
let entries: TaskTimeEntryResponseDTO[];
const entry = (id: number, taskId: number | null, minutes: number, more: Partial<TaskTimeEntryResponseDTO> = {}) => ({
  id, taskId, minutes, taskTitle: taskId === null ? null : `Task ${taskId}`, source: "STOPWATCH" as const, startedAt: null, endedAt: null,
  entryDate: "2026-12-24", notes: null, score: null, energyRating: null, ...more,
});

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(2026, 11, 24, 15) });
  tasks = [];
  entries = [];
  server.getTasksForDate.mockReset().mockImplementation(async (date) => tasks.filter((it) => it.scheduledDate === date));
  server.getTimeEntriesInRange.mockReset().mockImplementation(async (from) => entries.filter((it) => it.entryDate === from));
  server.deleteTimeEntry.mockReset().mockImplementation(async (id) => void (entries = entries.filter((it) => it.id !== id)));
});
afterEach(() => {
  act(() => timer.cancel());
  cleanup();
  onlineManager.setOnline(true);
  vi.useRealTimers();
});

const show = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <DayView />
    </QueryClientProvider>
  );
const rows = () => screen.getAllByRole("listitem").map((row) => row.textContent);

it("says plainly how each Task's time compares to its plan", async () => {
  tasks = [
    task({ id: 1, sortOrder: 1, plannedMinutes: 120 }), task({ id: 2, sortOrder: 2, plannedMinutes: 30 }),
    task({ id: 3, sortOrder: 3, plannedMinutes: 60 }), task({ id: 4, sortOrder: 4, plannedMinutes: 15, completed: true }),
    task({ id: 5, sortOrder: 5 }), task({ id: 6, sortOrder: 6 }),
  ];
  entries = [entry(1, 1, 100), entry(2, 2, 45), entry(3, 5, 10), entry(4, 9, 30), entry(5, null, 15)];
  show();
  await screen.findByText("Task 1");
  expect(rows()).toEqual([
    expect.stringContaining("1h 40m of 2h"),
    expect.stringContaining("45m of 30m, 15m over"),
    expect.stringContaining("No time tracked, 1h planned"),
    expect.stringContaining("Done, no time tracked, 15m planned"),
    expect.stringContaining("10m, no estimate"),
    expect.stringContaining("No time tracked"),
    expect.stringContaining("30m, not planned for this day"),
    expect.stringMatching(/^No Task15m/),
  ]);
  expect(screen.getByText("3h 20m tracked. 3h 45m was planned.")).toBeDefined();
});

it("shows a Task's entries when opened, and updates when one is deleted", async () => {
  tasks = [task({ id: 1 })];
  entries = [entry(2, 1, 25, { source: "FOCUS", score: 4, notes: "Quiet room" }), entry(1, 1, 10)];
  show();
  fireEvent.click(await screen.findByRole("button", { name: /Task 1/ }));
  expect(screen.getByText("Quiet room")).toBeDefined();
  fireEvent.click(screen.getAllByRole("button", { name: "Delete" })[1]);
  await waitFor(() => expect(screen.queryByText("Quiet room")).toBeNull());
  expect(screen.getByRole("button", { name: /Task 1/ }).textContent).toContain("10m, no estimate");
});

it("steps between days and back to today", async () => {
  entries = [entry(1, null, 7, { entryDate: "2026-12-23" })];
  show();
  expect(screen.getByRole("heading", { name: "Thursday 24 December 2026" })).toBeDefined();
  await screen.findByText("Nothing planned or tracked on this day.");
  fireEvent.click(screen.getByRole("button", { name: "Previous day" }));
  expect(screen.getByRole("heading", { name: "Wednesday 23 December 2026" })).toBeDefined();
  await screen.findByText("No Task");
  fireEvent.click(screen.getByRole("button", { name: "Today" }));
  expect(screen.getByRole("heading", { name: "Thursday 24 December 2026" })).toBeDefined();
});

it("says when a timer is going, as its time isn't counted yet", async () => {
  show();
  await screen.findByText("Nothing planned or tracked on this day.");
  expect(screen.queryByText(/timer you have going/)).toBeNull();
  act(() => timer.startStopwatch(1));
  expect(screen.getByText(/timer you have going/)).toBeDefined();
});

it("never shows part of a day, or an empty one, when it couldn't load it", async () => {
  tasks = [task({ id: 1 })];
  server.getTimeEntriesInRange.mockRejectedValue(new Error("Nope"));
  show();
  await screen.findByText("Nope");
  await act(async () => {});
  expect(screen.queryByText("Task 1")).toBeNull();
  cleanup();

  onlineManager.setOnline(false);
  show();
  expect(await screen.findByText(/You're offline/)).toBeDefined();
  expect(screen.queryByText(/Nothing planned/)).toBeNull();
});
