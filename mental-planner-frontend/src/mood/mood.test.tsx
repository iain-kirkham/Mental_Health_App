import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { toast } from "sonner";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import * as api from "@/lib/mood-api";
import type { MoodEntryCreationDTO, MoodEntryResponseDTO } from "@/types";

vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));
const getToken = async () => "token";
vi.mock("@clerk/nextjs", () => ({ useAuth: () => ({ getToken, userId: account }) }));
vi.mock("@/lib/mood-api", () => ({
  getMoodEntries: vi.fn(), getMoodEntriesAt: vi.fn(), createMoodEntry: vi.fn(), deleteMoodEntry: vi.fn(),
}));

vi.mock("@/lib/mood-consent-api", () => ({
  getMoodConsent: async () => ({ givenAt: consent }),
  giveMoodConsent: async () => ({ givenAt: (consent = "2026-12-26T09:00:00Z") }),
  withdrawMoodConsent: async () => {
    if (connection === "is down") throw new TypeError("Failed to fetch");
    consent = null;
    stored = [];
  },
}));

const server = vi.mocked(api);
let consent: string | null;
let HttpError: typeof import("@/lib/backend").HttpError;
let account: string | null | undefined;
let stored: MoodEntryResponseDTO[];
/** What happens to an entry the browser sends. */
let connection: "works" | "is down" | "loses replies";

/** Opens the form and the journal, as after a page load: the modules are fresh, storage is kept. */
let rerender = () => {};
async function openPage() {
  vi.resetModules();
  const [{ default: MoodForm }, { default: MoodHistory }, { MoodStoreBridge }] = await Promise.all([
    import("@/components/mood/MoodForm"), import("@/components/mood/MoodHistory"), import("@/components/MoodStoreBridge"),
  ]);
  ({ HttpError } = await import("@/lib/backend"));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const page = () => (
    <QueryClientProvider client={client}>
      <MoodStoreBridge />
      <MoodForm />
      <MoodHistory />
    </QueryClientProvider>
  );
  const { unmount, rerender: show } = render(page());
  rerender = () => show(page());
  await pass(0);
  return () => {
    unmount();
    vi.clearAllTimers(); // a closed page doesn't try again
  };
}
/** Clerk finishes loading, or the user signs in or out. */
async function becomes(userId: string | null) {
  account = userId;
  rerender();
  await pass(0);
}
const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const notes = () => screen.getByLabelText<HTMLTextAreaElement>("Mood notes");
async function write(text: string) {
  fireEvent.click(screen.getByRole("button", { name: "Select mood: Good" }));
  fireEvent.change(notes(), { target: { value: text } });
  fireEvent.click(screen.getByRole("button", { name: "Save mood entry" }));
  await pass(0);
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 26, 9, 30, 12, 345));
  localStorage.clear();
  stored = [];
  connection = "works";
  account = "user_1";
  consent = "2026-12-01T09:00:00Z";
  const add = (entry: MoodEntryCreationDTO) => (stored = [{ ...entry, id: stored.length + 1 }, ...stored]);
  const reach = () => {
    if (connection === "is down") throw new TypeError("Failed to fetch");
  };
  server.createMoodEntry.mockReset().mockImplementation(async (entry) => {
    reach();
    if (!consent) throw new HttpError("Agree to your mood entries being stored before saving one.", 403);
    add(entry);
    if (connection === "loses replies") throw new TypeError("Failed to fetch");
  });
  server.getMoodEntries.mockReset().mockImplementation(async () => (reach(), stored));
  server.getMoodEntriesAt.mockReset().mockImplementation(async (at) => (reach(), stored.filter((it) => it.dateTime === at)));
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

it("saves an entry, shows it in the journal and clears the form", async () => {
  await openPage();
  fireEvent.click(screen.getByText("Sleep"));
  await write("  Slept well  ");
  expect(stored).toEqual([
    { id: 1, moodScore: 4, factors: ["Sleep"], notes: "Slept well", dateTime: new Date(2026, 11, 26, 9, 30, 12, 345).toISOString() },
  ]);
  expect(screen.getByText("Mood entry saved.")).toBeDefined();
  expect(screen.getByText("Slept well")).toBeDefined();
  expect(notes().value).toBe("");
  expect(Object.keys(localStorage)).toEqual([]);
  await pass(3_000);
  expect(screen.queryByText("Mood entry saved.")).toBeNull();
});

it("keeps an entry written offline after the page is closed, and saves it later", async () => {
  connection = "is down";
  const close = await openPage();
  await write("Written on the train");
  expect(screen.getByRole("status").textContent).toContain("1 mood entry isn't saved yet");
  close();

  await openPage();
  expect(screen.getByText("Written on the train")).toBeDefined();
  expect(screen.getByText("Not saved yet")).toBeDefined();
  connection = "works";
  await pass(10_000);
  expect(stored.map((it) => it.notes)).toEqual(["Written on the train"]);
  expect(screen.queryByText("Not saved yet")).toBeNull();
  expect(screen.queryByRole("status")).toBeNull();
  expect(toast.success).toHaveBeenCalledWith("Mood entry saved.");
  expect(screen.getByText("Written on the train")).toBeDefined();
});

it("doesn't save an entry twice when only the reply is lost", async () => {
  await openPage();
  connection = "loses replies";
  await write("Once");
  connection = "works";
  await pass(10_000);
  expect(stored).toHaveLength(1);
  expect(screen.queryByText("Not saved yet")).toBeNull();
});

it("leaves everything in the form if the server refuses the entry", async () => {
  await openPage();
  server.createMoodEntry.mockRejectedValueOnce(new HttpError("Notes are too long", 400));
  await write("Very long");
  expect(screen.getByText("Notes are too long")).toBeDefined();
  expect(notes().value).toBe("Very long");
  expect(Object.keys(localStorage)).toEqual([]);

  fireEvent.click(screen.getByRole("button", { name: "Retry save" }));
  await pass(0);
  expect(stored.map((it) => it.notes)).toEqual(["Very long"]);
});

it.each([500, 403])("keeps an entry after an unexpected %i reply", async (status) => {
  await openPage();
  const oops = new HttpError("Oops", status);
  server.createMoodEntry.mockRejectedValueOnce(oops).mockRejectedValueOnce(oops);
  await write("Still here");
  expect(screen.getByText("Not saved yet")).toBeDefined();
  await pass(10_000);
  expect(stored.map((it) => it.notes)).toEqual(["Still here"]);
});

it("waits to know who is signed in when saved just after the page opens", async () => {
  account = undefined;
  await openPage();
  await write("Early");
  expect(Object.keys(localStorage)).toEqual([]);
  await becomes("user_1");
  expect(stored.map((it) => it.notes)).toEqual(["Early"]);
  expect(screen.getByText("Mood entry saved.")).toBeDefined();
});

it("never keeps a signed-out visitor's entry for the next person to sign in", async () => {
  account = null;
  await openPage();
  await write("Private");
  expect(screen.getByText("Sign in to save your mood entry.")).toBeDefined();
  expect(notes().value).toBe("Private");
  expect(Object.keys(localStorage)).toEqual([]);
  await becomes("user_2");
  await pass(10_000);
  expect(stored).toEqual([]);
});

it("asks before storing the first entry", async () => {
  consent = null;
  await openPage();
  await write("First one");
  expect(stored).toEqual([]);

  fireEvent.click(screen.getByRole("button", { name: "I agree to my moods being stored" }));
  await pass(0);
  expect(screen.queryByText("Before you save a mood")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Save mood entry" }));
  await pass(0);
  expect(stored.map((it) => it.notes)).toEqual(["First one"]);
});

it("keeps an entry that turns out to need consent, and saves it once that is given", async () => {
  await openPage();
  consent = null; // withdrawn on another device
  await write("Still here");
  expect(stored).toEqual([]);
  expect(screen.getByRole("status").textContent).toContain("will be saved if you agree below");

  fireEvent.click(screen.getByRole("button", { name: "I agree to my moods being stored" }));
  await pass(0);
  expect(stored.map((it) => it.notes)).toEqual(["Still here"]);
});

it("deletes every entry when consent is withdrawn, after a warning", async () => {
  await openPage();
  await write("Private");
  fireEvent.click(screen.getByRole("button", { name: "Withdraw consent" }));
  expect(screen.getByText("Delete all your mood entries?")).toBeDefined();
  expect(stored).toHaveLength(1);

  fireEvent.click(screen.getByRole("button", { name: "Withdraw and delete all" }));
  await pass(0);
  expect(stored).toEqual([]);
  expect(screen.queryByText("Private")).toBeNull();
  expect(screen.getByText("Before you save a mood")).toBeDefined();
});

it("keeps everything if withdrawing fails", async () => {
  await openPage();
  await write("Private");
  fireEvent.click(screen.getByRole("button", { name: "Withdraw consent" }));
  connection = "is down";
  fireEvent.click(screen.getByRole("button", { name: "Withdraw and delete all" }));
  await pass(0);
  expect(toast.error).toHaveBeenCalled();
  expect(stored).toHaveLength(1);
  expect(screen.getByText("Private")).toBeDefined();
});
