import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { toast } from "sonner";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import TaskTimeHistory from "./TaskTimeHistory";
import TimeHistory from "./TimeHistory";
import { HttpError } from "@/lib/backend";
import * as api from "@/lib/tasks-api";
import type { TaskTimeEntryResponseDTO } from "@/types";

vi.mock("sonner", () => ({ toast: { error: vi.fn() } }));
vi.mock("@clerk/nextjs", () => ({ useAuth: () => ({ getToken: async () => "token" }) }));
vi.mock("@/lib/tasks-api", async (original) => ({
  ...(await original<typeof api>()),
  getTaskTimeEntries: vi.fn(),
  getTimeEntriesInRange: vi.fn(),
  logTimeEntry: vi.fn(),
  deleteTimeEntry: vi.fn(),
}));

const entry = (overrides: Partial<TaskTimeEntryResponseDTO> & { id: number }): TaskTimeEntryResponseDTO => ({
  taskId: 1, taskTitle: "Write report", startedAt: "2026-12-24T09:00:00Z", endedAt: "2026-12-24T09:25:00Z", minutes: 25,
  entryDate: "2026-12-24", source: "FOCUS", notes: null, score: null, energyRating: null, ...overrides,
});

let stored: TaskTimeEntryResponseDTO[];
let queryClient: QueryClient;
const server = vi.mocked(api);

beforeEach(() => {
  vi.resetAllMocks();
  stored = [
    entry({ id: 1, score: 4, notes: "Quiet room" }),
    entry({ id: 2, taskId: null, taskTitle: null, minutes: 7, source: "STOPWATCH" }),
    entry({ id: 3, minutes: 40, source: "MANUAL", startedAt: null, endedAt: null, entryDate: "2026-12-23" }),
  ];
  server.getTimeEntriesInRange.mockImplementation(async () => stored);
  server.getTaskTimeEntries.mockImplementation(async (taskId) => stored.filter((it) => it.taskId === taskId));
  server.deleteTimeEntry.mockImplementation(async (id) => void (stored = stored.filter((it) => it.id !== id)));
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
});
afterEach(cleanup);

const show = (...screens: React.ReactNode[]) =>
  render(<QueryClientProvider client={queryClient}>{screens}</QueryClientProvider>);

it("lists all tracked time by day, including time without a Task", async () => {
  show(<TimeHistory key="all" />);
  const today = within(await screen.findByRole("region", { name: "Thu 24 Dec 2026" }));
  expect(today.getAllByRole("listitem").map((row) => row.textContent)).toEqual([
    expect.stringMatching(/Write report.*25 minute focus session.*Quiet room/),
    expect.stringMatching(/No Task.*7 minute stopwatch run/),
  ]);
  expect(today.getByText("0:32")).toBeDefined();
  expect(within(screen.getByRole("region", { name: "Wed 23 Dec 2026" })).getByText("40 minutes added by hand")).toBeDefined();
});

it("can show only Focus sessions", async () => {
  show(<TimeHistory key="all" />);
  await screen.findByText(/stopwatch run/);
  fireEvent.click(screen.getByRole("button", { name: "Focus sessions" }));
  expect(screen.getAllByRole("listitem")).toHaveLength(1);
});

it("takes a deleted entry off every screen, even if it was already gone", async () => {
  show(<TimeHistory key="all" />, <TaskTimeHistory key="task" taskId={1} />);
  expect(await screen.findAllByRole("button", { name: "Delete time entry" })).toHaveLength(2);
  stored = stored.filter((it) => it.id !== 1);
  server.deleteTimeEntry.mockRejectedValueOnce(new HttpError("Not found", 404));
  fireEvent.click((await screen.findAllByRole("button", { name: "Delete" }))[0]);

  await waitFor(() => expect(screen.getAllByRole("button", { name: "Delete time entry" })).toHaveLength(1));
  expect(screen.queryByText(/focus session,/)).toBeNull();
  expect(toast.error).not.toHaveBeenCalled();
});

it("sends time added by hand only once, and keeps what was typed if that fails", async () => {
  server.logTimeEntry.mockRejectedValue(new TypeError("Failed to fetch"));
  show(<TaskTimeHistory key="task" taskId={1} />);
  const minutes = screen.getByPlaceholderText<HTMLInputElement>("0");
  fireEvent.change(minutes, { target: { value: "20" } });
  fireEvent.click(screen.getByRole("button", { name: "Add" }));
  await waitFor(() => expect(toast.error).toHaveBeenCalledOnce());
  expect(server.logTimeEntry).toHaveBeenCalledOnce();
  expect(minutes.value).toBe("20");

  server.logTimeEntry.mockResolvedValue(entry({ id: 9 }));
  fireEvent.click(screen.getByRole("button", { name: "Add" }));
  await waitFor(() => expect(minutes.value).toBe(""));
});
