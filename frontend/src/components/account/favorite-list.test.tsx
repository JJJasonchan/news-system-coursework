import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { FavoriteList } from "@/lib/api/contracts";
import { FavoriteListView } from "./favorite-list";

const { refresh, replace } = vi.hoisted(() => ({
  refresh: vi.fn(),
  replace: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh, replace }),
}));

const favoriteFixture: FavoriteList = {
  list: [
    {
      favoriteId: 3,
      newsId: 7,
      title: "测试新闻",
      summary: "摘要",
      coverImageUrl: null,
      author: "编辑部",
      sourceName: "Fake News",
      publishTime: "2026-08-03T08:00:00",
      favoriteTime: "2026-08-03T09:00:00",
    },
  ],
  total: 1,
  hasMore: false,
};

afterEach(() => {
  refresh.mockReset();
  replace.mockReset();
  vi.unstubAllGlobals();
});

it("removes a favorite using only newsId", async () => {
  const request = vi.fn().mockResolvedValue(
    new Response(
      JSON.stringify({ code: 200, message: "取消收藏成功", data: null }),
      { status: 200 },
    ),
  );
  vi.stubGlobal("fetch", request);

  render(<FavoriteListView data={favoriteFixture} page={1} />);
  await userEvent.click(screen.getByRole("button", { name: "取消收藏" }));

  expect(request).toHaveBeenCalledWith(
    "/api/favorite/remove?newsId=7",
    expect.objectContaining({ method: "DELETE" }),
  );
  expect(refresh).toHaveBeenCalledOnce();
});

it("does not clear favorites before confirmation", async () => {
  const request = vi.fn().mockResolvedValue(
    new Response(
      JSON.stringify({ code: 200, message: "清空收藏成功", data: null }),
      { status: 200 },
    ),
  );
  vi.stubGlobal("fetch", request);

  render(<FavoriteListView data={favoriteFixture} page={1} />);
  const trigger = screen.getByRole("button", { name: "清空收藏" });
  await userEvent.click(trigger);

  expect(request).not.toHaveBeenCalled();
  const dialog = screen.getByRole("dialog", { name: "确认清空收藏" });
  expect(dialog).toHaveAttribute("aria-modal", "true");
  expect(screen.getByRole("button", { name: "取消" })).toHaveFocus();

  await userEvent.click(
    screen.getByRole("button", { name: "确认清空收藏" }),
  );
  expect(request).toHaveBeenCalledWith(
    "/api/favorite/clear",
    expect.objectContaining({ method: "DELETE" }),
  );
});

it("keeps a destructive action disabled until the response succeeds", async () => {
  let resolveResponse!: (response: Response) => void;
  vi.stubGlobal(
    "fetch",
    vi.fn(
      () =>
        new Promise<Response>((resolve) => {
          resolveResponse = resolve;
        }),
    ),
  );

  render(<FavoriteListView data={favoriteFixture} page={1} />);
  await userEvent.click(screen.getByRole("button", { name: "取消收藏" }));

  expect(screen.getByRole("button", { name: "取消收藏中…" })).toBeDisabled();
  expect(refresh).not.toHaveBeenCalled();

  await act(async () => {
    resolveResponse(
      new Response(
        JSON.stringify({ code: 200, message: "取消收藏成功", data: null }),
        { status: 200 },
      ),
    );
  });
  expect(refresh).toHaveBeenCalledOnce();
});

it("closes on Escape, restores focus, and keeps failures visible", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockRejectedValue(new Error("Bearer backend-secret")),
  );

  render(<FavoriteListView data={favoriteFixture} page={1} />);
  const trigger = screen.getByRole("button", { name: "清空收藏" });
  await userEvent.click(trigger);
  await userEvent.keyboard("{Escape}");

  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(trigger).toHaveFocus();

  await userEvent.click(screen.getByRole("button", { name: "取消收藏" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("服务暂时不可用");
  expect(screen.getByRole("alert")).not.toHaveTextContent("backend-secret");
  expect(refresh).not.toHaveBeenCalled();
});

it("renders the backend total and the exact favorite empty state", () => {
  const { rerender } = render(
    <FavoriteListView data={favoriteFixture} page={1} />,
  );
  expect(screen.getByText("共 1 条收藏")).toBeVisible();
  expect(screen.getByRole("link", { name: /测试新闻/ })).toHaveAttribute(
    "href",
    "/news/7",
  );

  rerender(
    <FavoriteListView
      data={{ list: [], total: 0, hasMore: false }}
      page={1}
    />,
  );
  expect(screen.getByText("还没有收藏新闻")).toBeVisible();
  expect(
    screen.getByRole("region", { name: "还没有收藏新闻" }),
  ).toBeVisible();
});

it("keeps favorite data and refreshes instead of replaying an uncertain removal", async () => {
  const request = vi
    .fn()
    .mockResolvedValueOnce(new Response(null, { status: 503 }));
  vi.stubGlobal("fetch", request);

  render(<FavoriteListView data={favoriteFixture} page={1} />);
  await userEvent.click(screen.getByRole("button", { name: "取消收藏" }));

  expect(await screen.findByRole("alert")).toHaveTextContent("服务暂时不可用");
  expect(screen.getByRole("link", { name: /测试新闻/ })).toBeVisible();
  expect(refresh).not.toHaveBeenCalled();

  await userEvent.click(
    screen.getByRole("button", { name: "刷新收藏列表" }),
  );
  expect(request).toHaveBeenCalledTimes(1);
  expect(refresh).toHaveBeenCalledOnce();
});

it("keeps favorites and labels a failed clear as retryable", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(new Response(null, { status: 503 })),
  );

  render(<FavoriteListView data={favoriteFixture} page={1} />);
  await userEvent.click(screen.getByRole("button", { name: "清空收藏" }));
  await userEvent.click(
    screen.getByRole("button", { name: "确认清空收藏" }),
  );

  expect(await screen.findByRole("status")).toHaveTextContent("服务暂时不可用");
  expect(screen.getByRole("button", { name: "重试清空收藏" })).toBeEnabled();
  expect(screen.getByRole("link", { name: /测试新闻/ })).toBeVisible();
  expect(refresh).not.toHaveBeenCalled();
});
