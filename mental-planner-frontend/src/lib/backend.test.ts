import { onlineManager } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { canRetryLater, HttpError, isGone, NotSignedInError, request, requestList } from "./backend";

const signedIn = async () => "token";
const fetchMock = vi.fn<typeof fetch>();
const replies = (status: number, body?: unknown) =>
  fetchMock.mockResolvedValueOnce(new Response(body === undefined ? null : JSON.stringify(body), { status }));
const failureOf = (promise: Promise<unknown>) =>
  promise.then(() => { throw new Error("It should have failed"); }, (error: unknown) => error as Error);

beforeEach(() => {
  vi.useFakeTimers();
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  onlineManager.setOnline(true);
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it("sends JSON as the signed-in user and resolves to the reply", async () => {
  replies(201, { id: 7 });
  const saved = await request<{ id: number }>("/api/tasks", signedIn, { method: "POST", body: { title: "Tea" }, failure: "Failed" });
  expect(saved).toEqual({ id: 7 });
  const [url, options] = fetchMock.mock.calls[0];
  expect(url).toMatch(/^https?:\/\/[^/]+\/api\/tasks$/);
  expect(options).toMatchObject({
    method: "POST", body: '{"title":"Tea"}', headers: { Authorization: "Bearer token", "Content-Type": "application/json" },
  });
});

it("treats an empty reply as nothing, or as an empty list", async () => {
  replies(204);
  expect(await request("/api/tasks/1", signedIn, { method: "DELETE", failure: "Failed" })).toBeUndefined();
  replies(204);
  expect(await requestList("/api/tasks", signedIn, "Failed")).toEqual([]);
});

it.each([
  ["its message", { error: "Not found", message: "No such Task" }, "No such Task"],
  ["the fields it rejected", { error: "Validation failed", fieldErrors: [
    { field: "title", message: "Title is required" }, { field: "scheduledDate", message: "Scheduled date is required" },
  ] }, "Title is required. Scheduled date is required"],
  ["our own words if it gives no reason", {}, "Failed to save (400)"],
  ["our own words if the reply isn't JSON", undefined, "Failed to save (400)"],
])("explains a refusal with %s", async (_, body, message) => {
  replies(400, body);
  const error = await failureOf(request("/api/tasks", signedIn, { method: "POST", failure: "Failed to save" }));
  expect(error).toBeInstanceOf(HttpError);
  expect(error).toMatchObject({ message, status: 400 });
  expect(canRetryLater(error)).toBe(false);
});

it("sends nothing without a session, and that can be tried again", async () => {
  for (const getToken of [async () => null, async () => Promise.reject(new Error("Clerk is offline"))]) {
    const error = await failureOf(request("/api/tasks", getToken, { failure: "Failed" }));
    expect(error).toBeInstanceOf(NotSignedInError);
    expect(canRetryLater(error)).toBe(true);
  }
  expect(fetchMock).not.toHaveBeenCalled();
});

it("notices when the backend can't be reached, and when it can again", async () => {
  fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"));
  const error = await failureOf(request("/api/tasks", signedIn, { failure: "Failed" }));
  expect(canRetryLater(error)).toBe(true);
  expect(onlineManager.isOnline()).toBe(false);
  replies(204);
  await request("/api/tasks", signedIn, { failure: "Failed" });
  expect(onlineManager.isOnline()).toBe(true);
});

it.each([[404, true, false], [500, false, false], [503, false, true], [401, false, true]])(
  "tells what a %i reply means", (status, gone, later) => {
    const error = new HttpError("", status);
    expect([isGone(error), canRetryLater(error)]).toEqual([gone, later]);
  }
);
