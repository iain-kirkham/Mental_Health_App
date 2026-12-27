import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useImportantCategories, useSetCategoryImportant } from "./useImportantCategories";

const { getToken, server } = vi.hoisted(() => ({
  getToken: async () => "token",
  server: { categories: [] as string[], refuses: false, changes: 0 },
}));

vi.mock("@clerk/nextjs", () => ({ useAuth: () => ({ getToken, userId: "user_1" }) }));
vi.mock("sonner", () => ({ toast: { error: vi.fn() } }));
vi.mock("@/lib/important-categories-api", () => ({
  getImportantCategories: async () => [...server.categories],
  setCategoryImportant: async (category: string, important: boolean) => {
    await new Promise((resolve) => setTimeout(resolve, 60));
    if (server.refuses) throw new Error("Refused");
    server.categories = server.categories.filter((it) => it !== category);
    if (important) server.categories.push(category);
    server.changes++;
    return [...server.categories];
  },
}));

function open() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  return renderHook(() => ({ categories: useImportantCategories(), set: useSetCategoryImportant() }), { wrapper }).result;
}

beforeEach(() => {
  Object.assign(server, { categories: [], refuses: false, changes: 0 });
});
afterEach(cleanup);

it("saves the last of several quick choices, under the category's normalized name", async () => {
  const result = open();
  act(() => {
    result.current.set(" Health ", true);
    result.current.set("work", true);
    result.current.set("work", false);
  });

  await waitFor(() => expect(server.changes).toBe(3));
  expect(server.categories).toEqual(["health"]);
  await waitFor(() => expect(result.current.categories).toEqual(["health"]));
});

it("goes back to what was saved if the change is refused", async () => {
  server.categories = ["health"];
  const result = open();
  await waitFor(() => expect(result.current.categories).toEqual(["health"]));

  server.refuses = true;
  act(() => result.current.set("health", false));
  await waitFor(() => expect(result.current.categories).toEqual([]));
  await waitFor(() => expect(result.current.categories).toEqual(["health"]));
});
