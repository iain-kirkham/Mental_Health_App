import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useCategoryColors, useSetCategoryColor } from "./useCategoryColors";

const { getToken, server } = vi.hoisted(() => ({
  getToken: async () => "token",
  server: { colors: {} as Record<string, number>, offline: false, changes: 0 },
}));

vi.mock("@clerk/nextjs", () => ({ useAuth: () => ({ getToken, userId: "user_1" }) }));
vi.mock("sonner", () => ({ toast: { error: vi.fn() } }));
vi.mock("@/lib/category-colors-api", () => ({
  getCategoryColors: async () => ({ ...server.colors }),
  changeCategoryColors: async (changes: Record<string, number | null>) => {
    await new Promise((resolve) => setTimeout(resolve, 60));
    if (server.offline) throw new Error("Refused");
    for (const [category, index] of Object.entries(changes)) {
      if (index === null) delete server.colors[category];
      else server.colors[category] = index;
    }
    server.changes++;
    return { ...server.colors };
  },
}));

function open() {
  // A retry would carry on into the next test.
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  return renderHook(() => ({ colors: useCategoryColors(), choose: useSetCategoryColor() }), { wrapper }).result;
}

beforeEach(() => {
  localStorage.clear();
  Object.assign(server, { colors: {}, offline: false, changes: 0 });
});
afterEach(cleanup);

it("moves colors kept in this browser to the account, without replacing newer ones", async () => {
  server.colors = { work: 3 };
  localStorage.setItem("category-colors-v1", JSON.stringify({ work: 1, home: 2 }));
  const result = open();

  await waitFor(() => expect(result.current.colors).toEqual({ work: 3, home: 2 }));
  expect(server.colors).toEqual({ work: 3, home: 2 });
  expect(localStorage.getItem("category-colors-v1")).toBeNull();
});

it("keeps them in this browser if they can't be moved yet", async () => {
  server.offline = true;
  localStorage.setItem("category-colors-v1", JSON.stringify({ home: 2 }));
  open();

  await act(() => new Promise((resolve) => setTimeout(resolve, 120)));
  expect(localStorage.getItem("category-colors-v1")).not.toBeNull();
});

it("saves the last of several quick choices, and going back to automatic", async () => {
  const result = open();
  act(() => {
    result.current.choose(" Work ", 1);
    result.current.choose("work", 5);
    result.current.choose("home", 2);
    result.current.choose("home", null);
  });

  // All of them, or the rest would arrive during the next test.
  await waitFor(() => expect(server.changes).toBe(4));
  expect(server.colors).toEqual({ work: 5 });
  await waitFor(() => expect(result.current.colors).toEqual({ work: 5 }));
});

it("goes back to the saved color if the new one is refused", async () => {
  server.colors = { work: 3 };
  const result = open();
  await waitFor(() => expect(result.current.colors).toEqual({ work: 3 }));

  server.offline = true;
  act(() => result.current.choose("work", 6));
  await waitFor(() => expect(result.current.colors).toEqual({ work: 6 }));
  await waitFor(() => expect(result.current.colors).toEqual({ work: 3 }));
});
