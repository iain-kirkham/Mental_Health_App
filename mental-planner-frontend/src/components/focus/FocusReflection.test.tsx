import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { toast } from "sonner";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { FocusReflection } from "./FocusReflection";
import { updateTimeEntryReflection } from "@/lib/tasks-api";
import { FakeTimerServer } from "@/timer/fakeTimerServer";
import { timer } from "@/timer/timer";
import type { TaskTimeEntryResponseDTO } from "@/types";

vi.mock("@/lib/tasks-api", () => ({ updateTimeEntryReflection: vi.fn() }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@clerk/nextjs", () => ({ useAuth: () => ({ getToken: async () => "token" }) }));

const saveReflection = vi.mocked(updateTimeEntryReflection);
let server: FakeTimerServer;

const settle = () => act(() => vi.advanceTimersByTimeAsync(0));
async function finishFocusSession() {
  act(() => timer.startFocus(null, 1));
  await act(() => vi.advanceTimersByTimeAsync(60_000));
}
const form = () => screen.queryByRole("heading", { name: "How did that session go?" });
const score = (label: string) => screen.getByRole<HTMLInputElement>("radio", { name: label });
const notes = () => screen.getByLabelText<HTMLTextAreaElement>("Notes");
const type = (field: HTMLElement, value: string) => fireEvent.change(field, { target: { value } });
async function press(name: string) {
  fireEvent.click(screen.getByRole("button", { name }));
  await settle();
}

let close: () => void;

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
  server = new FakeTimerServer();
  saveReflection.mockReset().mockResolvedValue({} as TaskTimeEntryResponseDTO);
  timer.connect(server);
  close = timer.restore();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <FocusReflection />
    </QueryClientProvider>
  );
});

afterEach(() => {
  act(() => {
    timer.cancel();
    close();
  });
  cleanup();
  vi.clearAllMocks();
  vi.useRealTimers();
});

it("asks about a completed Focus session and saves the answer to its entry", async () => {
  expect(form()).toBeNull();
  await finishFocusSession();
  fireEvent.click(score("Great"));
  type(notes(), "  Quiet room  ");
  fireEvent.click(screen.getByRole("button", { name: "Energised" }));
  await press("Save");

  expect(saveReflection).toHaveBeenCalledExactlyOnceWith(
    1, { score: 5, notes: "Quiet room", energyRating: "ENERGIZING" }, expect.any(Function)
  );
  expect(toast.success).toHaveBeenCalledOnce();
  expect(form()).toBeNull();
});

it("starts each session with an empty form, even after the last one was skipped", async () => {
  await finishFocusSession();
  fireEvent.click(score("Rough"));
  type(notes(), "About the first");
  await press("Skip");
  expect(form()).toBeNull();

  await finishFocusSession();
  expect(screen.getAllByRole<HTMLInputElement>("radio").some((it) => it.checked)).toBe(false);
  expect(notes().value).toBe("");
});

it("keeps an answer with its own session when another completes before it is saved", async () => {
  await finishFocusSession();
  type(notes(), "About the first");
  await finishFocusSession();
  expect(notes().value).toBe("About the first");
  await press("Save");
  expect(saveReflection).toHaveBeenLastCalledWith(1, expect.objectContaining({ notes: "About the first" }), expect.anything());

  expect(notes().value).toBe("");
  fireEvent.click(score("Okay"));
  await press("Save");
  expect(saveReflection).toHaveBeenLastCalledWith(2, { score: 3, notes: null, energyRating: null }, expect.anything());
  expect(form()).toBeNull();
});

it("keeps the answer until the session itself can be saved", async () => {
  server.offline = true;
  await finishFocusSession();
  type(notes(), "Written offline");
  await press("Save");
  expect(toast.error).toHaveBeenCalledWith(expect.stringContaining("isn't saved yet"));
  expect(notes().value).toBe("Written offline");
  expect(saveReflection).not.toHaveBeenCalled();

  server.offline = false;
  await press("Save");
  expect(saveReflection).toHaveBeenCalledWith(1, expect.objectContaining({ notes: "Written offline" }), expect.anything());
  expect(form()).toBeNull();
});

it("keeps the answer when saving it fails", async () => {
  saveReflection.mockRejectedValueOnce(new Error("Score must be at most 5"));
  await finishFocusSession();
  type(notes(), "Keep me");
  await press("Save");
  expect(toast.error).toHaveBeenCalledWith("Score must be at most 5");
  expect(notes().value).toBe("Keep me");
});

it("doesn't make up a score, or lose an answer to the Escape key", async () => {
  await finishFocusSession();
  expect(screen.getByRole<HTMLButtonElement>("button", { name: "Save" }).disabled).toBe(true);
  type(notes(), "Only notes");
  fireEvent.keyDown(notes(), { key: "Escape" });
  await press("Save");
  expect(saveReflection).toHaveBeenCalledWith(1, { score: null, notes: "Only notes", energyRating: null }, expect.anything());

  await finishFocusSession();
  fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
  expect(form()).toBeNull();
});
