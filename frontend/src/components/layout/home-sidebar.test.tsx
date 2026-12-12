import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { HomeSidebar } from "./home-sidebar";

const categories = [{ id: 1, name: "科技", sortOrder: 0 }];
const user = { id: 1, username: "reader", nickname: "读者", avatar: null };
const history = { list: Array.from({ length: 4 }, (_, index) => ({ historyId: index + 1, newsId: index + 1, title: `新闻${index + 1}`, lastViewAt: "2026-09-11T10:00:00" })), total: 4, hasMore: false };
const reply = (data: unknown, status = 200) => new Response(JSON.stringify({ code: status, data }), { status });

afterEach(() => vi.unstubAllGlobals());

it("loads resources independently and retries only the failed panel", async () => {
  let failHistory = true;
  const fetchMock = vi.fn(async (path: string) => path.includes("users") ? reply(user) : failHistory ? reply(null, 503) : reply(history));
  vi.stubGlobal("fetch", fetchMock);
  render(<HomeSidebar categories={categories} currentCategoryId={1} />);
  expect(await screen.findByText("读者")).toBeVisible();
  expect(await screen.findByText("浏览记录加载失败")).toBeVisible();
  failHistory = false;
  fireEvent.click(screen.getByRole("button", { name: "重试" }));
  expect(await screen.findByText("新闻3")).toBeVisible();
  expect(screen.queryByText("新闻4")).not.toBeInTheDocument();
  expect(fetchMock.mock.calls.filter(([path]) => path.includes("users"))).toHaveLength(1);
  expect(fetchMock).toHaveBeenCalledWith("/api/history/list?page=1", expect.objectContaining({ cache: "no-store", signal: expect.any(AbortSignal) }));
});

it("keeps history available when profile loading fails", async () => {
  vi.stubGlobal("fetch", vi.fn(async (path: string) => path.includes("users") ? reply(null, 503) : reply(history)));
  render(<HomeSidebar categories={categories} currentCategoryId={1} />);
  expect(await screen.findByText("个人信息加载失败")).toBeVisible();
  expect(await screen.findByText("新闻1")).toBeVisible();
});

it("shows guest prompts and ignores a late success after either resource returns 401", async () => {
  let resolveProfile!: (value: Response) => void;
  vi.stubGlobal("fetch", vi.fn((path: string) => path.includes("users") ? new Promise<Response>((resolve) => { resolveProfile = resolve; }) : Promise.resolve(reply(null, 401))));
  render(<HomeSidebar categories={categories} currentCategoryId={1} />);
  expect(await screen.findByRole("link", { name: "登录账号" })).toBeVisible();
  await act(async () => resolveProfile(reply(user)));
  expect(screen.queryByText("读者")).not.toBeInTheDocument();
  expect(screen.getByText("登录后可查看最近浏览的新闻。")).toBeVisible();
  expect(screen.getByRole("link", { name: "科技" })).toHaveAttribute("href", "/?categoryId=1&page=1");
});

it("clears previously displayed private data on expiration and refreshes on focus", async () => {
  let expired = false;
  vi.stubGlobal("fetch", vi.fn(async (path: string) => expired ? reply(null, 401) : reply(path.includes("users") ? user : history)));
  render(<HomeSidebar categories={categories} currentCategoryId={1} />);
  await screen.findByText("读者");
  await screen.findByText("新闻1");
  expired = true;
  fireEvent(window, new Event("focus"));
  await waitFor(() => expect(screen.getByRole("link", { name: "登录账号" })).toBeVisible());
  expect(screen.queryByText("读者")).not.toBeInTheDocument();
  expect(screen.queryByText("新闻1")).not.toBeInTheDocument();
});

it("only enables sticky positioning when the measured sidebar fits and observes size changes", async () => {
  let measure!: ResizeObserverCallback;
  const observe = vi.fn();
  const disconnect = vi.fn();
  vi.stubGlobal("ResizeObserver", class {
    constructor(callback: ResizeObserverCallback) { measure = callback; }
    observe = observe;
    disconnect = disconnect;
  });
  vi.stubGlobal("fetch", vi.fn(async () => reply(null, 401)));
  const { unmount } = render(<HomeSidebar categories={categories} currentCategoryId={1} />);
  await screen.findByRole("link", { name: "登录账号" });
  const aside = screen.getByRole("complementary");
  const bounds = vi.spyOn(aside, "getBoundingClientRect");
  bounds.mockReturnValue({ height: window.innerHeight - 124 } as DOMRect);
  act(() => measure([], {} as ResizeObserver));
  expect(aside).toHaveAttribute("data-sticky", "true");
  bounds.mockReturnValue({ height: window.innerHeight - 123 } as DOMRect);
  fireEvent(window, new Event("resize"));
  expect(aside).toHaveAttribute("data-sticky", "false");
  expect(observe).toHaveBeenCalledWith(aside);
  unmount();
  expect(disconnect).toHaveBeenCalled();
  bounds.mockRestore();
});
