import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { HistoryList } from "@/lib/api/contracts";
import { HistoryListView } from "./history-list";

const { refresh, replace } = vi.hoisted(() => ({
  refresh: vi.fn(),
  replace: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh, replace }),
}));

const historyFixture: HistoryList = {
  list: [
    {
      historyId: 12,
      newsId: 7,
      title: "测试新闻",
      summary: "摘要",
      coverImageUrl: null,
      author: "编辑部",
      sourceName: "Fake News",
      publishTime: "2026-08-03T08:00:00",
      viewCount: 1,
      isLiked: 0,
      firstViewAt: "2026-08-03T08:30:00",
      lastViewAt: "2026-08-03T09:00:00",
      likedAt: null,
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

it("deletes history by historyId without accepting userId", async () => {
  const request = vi.fn().mockResolvedValue(
    new Response(
      JSON.stringify({ code: 200, message: "删除成功", data: null }),
      { status: 200 },
    ),
  );
  vi.stubGlobal("fetch", request);

  render(<HistoryListView data={historyFixture} page={1} />);
  await userEvent.click(screen.getByRole("button", { name: "删除记录" }));

  expect(request).toHaveBeenCalledWith(
    "/api/history/delete/12",
    expect.objectContaining({ method: "DELETE" }),
  );
  expect(String(request.mock.calls[0][0])).not.toContain("userId");
  expect(refresh).toHaveBeenCalledOnce();
});

it("confirms history clearing and disables confirmation while submitting", async () => {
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

  render(<HistoryListView data={historyFixture} page={1} />);
  await userEvent.click(screen.getByRole("button", { name: "清空历史" }));
  expect(fetch).not.toHaveBeenCalled();
  await userEvent.click(screen.getByRole("button", { name: "确认清空历史" }));

  expect(fetch).toHaveBeenCalledWith(
    "/api/history/clear",
    expect.objectContaining({ method: "DELETE" }),
  );
  expect(screen.getByRole("button", { name: "清空中…" })).toBeDisabled();
  expect(refresh).not.toHaveBeenCalled();

  await act(async () => {
    resolveResponse(
      new Response(
        JSON.stringify({ code: 200, message: "清空历史记录成功", data: null }),
        { status: 200 },
      ),
    );
  });
  expect(refresh).toHaveBeenCalledOnce();
});

it("uses backend pagination flags and preserves a previous-page escape", () => {
  const { rerender } = render(
    <HistoryListView data={{ ...historyFixture, total: 27, hasMore: true }} page={2} />,
  );

  expect(screen.getByText("共 27 条记录")).toBeVisible();
  expect(screen.getByRole("link", { name: "上一页" })).toHaveAttribute(
    "href",
    "/account/history?page=1",
  );
  expect(screen.getByRole("link", { name: "下一页" })).toHaveAttribute(
    "href",
    "/account/history?page=3",
  );

  rerender(
    <HistoryListView
      data={{ list: [], total: 27, hasMore: false }}
      page={3}
    />,
  );
  expect(screen.getByText("还没有浏览记录")).toBeVisible();
  expect(
    screen.getByRole("region", { name: "还没有浏览记录" }),
  ).toBeVisible();
  expect(screen.getByRole("link", { name: "上一页" })).toHaveAttribute(
    "href",
    "/account/history?page=2",
  );
});

it("routes an expired session to login and does not refresh stale data", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({ code: 401, message: "登录已失效", data: null }),
        { status: 401 },
      ),
    ),
  );

  render(<HistoryListView data={historyFixture} page={2} />);
  await userEvent.click(screen.getByRole("button", { name: "删除记录" }));

  expect(replace).toHaveBeenCalledWith(
    "/login?returnTo=%2Faccount%2Fhistory%3Fpage%3D2",
  );
  expect(refresh).not.toHaveBeenCalled();
});

it("keeps history data and refreshes instead of replaying an uncertain deletion", async () => {
  const request = vi
    .fn()
    .mockResolvedValueOnce(new Response(null, { status: 500 }));
  vi.stubGlobal("fetch", request);

  render(<HistoryListView data={historyFixture} page={1} />);
  await userEvent.click(screen.getByRole("button", { name: "删除记录" }));

  expect(await screen.findByRole("alert")).toHaveTextContent("服务出现异常");
  expect(screen.getByRole("link", { name: /测试新闻/ })).toBeVisible();
  expect(refresh).not.toHaveBeenCalled();

  await userEvent.click(
    screen.getByRole("button", { name: "刷新历史列表" }),
  );
  expect(request).toHaveBeenCalledTimes(1);
  expect(refresh).toHaveBeenCalledOnce();
});

it("keeps history and labels a failed clear as retryable", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(new Response(null, { status: 500 })),
  );

  render(<HistoryListView data={historyFixture} page={1} />);
  await userEvent.click(screen.getByRole("button", { name: "清空历史" }));
  await userEvent.click(screen.getByRole("button", { name: "确认清空历史" }));

  expect(await screen.findByRole("status")).toHaveTextContent("服务出现异常");
  expect(screen.getByRole("button", { name: "重试清空历史" })).toBeEnabled();
  expect(screen.getByRole("link", { name: /测试新闻/ })).toBeVisible();
  expect(refresh).not.toHaveBeenCalled();
});
