import { render, screen } from "@testing-library/react";
import { ApiError } from "@/lib/api/errors";
import FavoritesPage from "./favorites/page";
import HistoryPage from "./history/page";

const { protectedFetch, redirect, requireSession } = vi.hoisted(() => ({
  protectedFetch: vi.fn(),
  redirect: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  }),
  requireSession: vi.fn(),
}));

vi.mock("@/lib/api/protected-fetch", () => ({ protectedFetch }));
vi.mock("@/lib/auth/session", () => ({ requireSession }));
vi.mock("next/navigation", () => ({
  redirect,
  useRouter: () => ({ refresh: vi.fn(), replace: vi.fn() }),
}));

beforeEach(() => {
  requireSession.mockResolvedValue("server-token");
  protectedFetch.mockResolvedValue({ list: [], total: 0, hasMore: false });
});

afterEach(() => {
  requireSession.mockReset();
  protectedFetch.mockReset();
  redirect.mockClear();
});

it.each([
  ["favorites", FavoritesPage, "/account/favorites", "/api/favorite/list", "我的收藏"],
  ["history", HistoryPage, "/account/history", "/api/history/list", "浏览历史"],
] as const)(
  "protects and loads the %s page with fixed pagination",
  async (_, Page, returnPath, backendPath, heading) => {
    const element = await Page({
      searchParams: Promise.resolve({ page: "2" }),
    });
    render(element);

    expect(requireSession).toHaveBeenCalledWith(`${returnPath}?page=2`);
    expect(requireSession.mock.invocationCallOrder[0]).toBeLessThan(
      protectedFetch.mock.invocationCallOrder[0],
    );
    expect(protectedFetch).toHaveBeenCalledWith(
      `${backendPath}?page=2&pageSize=10`,
      { method: "GET" },
    );
    expect(screen.getByRole("heading", { name: heading })).toBeVisible();
  },
);

it.each([
  ["favorites", FavoritesPage, "/account/favorites"],
  ["history", HistoryPage, "/account/history"],
] as const)(
  "redirects an expired %s session through the invalidation route",
  async (_, Page, returnPath) => {
    protectedFetch.mockRejectedValue(new ApiError(401, "登录已失效"));

    await expect(
      Page({ searchParams: Promise.resolve({ page: "3" }) }),
    ).rejects.toThrow(
      `NEXT_REDIRECT:/api/auth/session?returnTo=${encodeURIComponent(`${returnPath}?page=3`)}`,
    );
  },
);
