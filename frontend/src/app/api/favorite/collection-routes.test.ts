import { NextRequest } from "next/server";
import { DELETE as clear } from "./clear/route";
import { GET as list } from "./list/route";

const { getCookie } = vi.hoisted(() => ({ getCookie: vi.fn() }));

vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({ get: getCookie })),
}));

beforeEach(() => {
  getCookie.mockReturnValue({
    name: "fake_news_session",
    value: "cookie-token",
  });
});

afterEach(() => {
  getCookie.mockReset();
  vi.unstubAllGlobals();
});

it("list forwards only a strict page and the fixed page size", async () => {
  const data = { list: [], total: 0, hasMore: false };
  const backendFetch = vi.fn().mockResolvedValue(
    new Response(
      JSON.stringify({ code: 200, message: "获取收藏列表成功", data }),
      { status: 200, headers: { "content-type": "application/json" } },
    ),
  );
  vi.stubGlobal("fetch", backendFetch);

  const response = await list(
    new NextRequest(
      "http://local/api/favorite/list?page=2&pageSize=99&userId=88",
    ),
  );

  expect(response.status).toBe(200);
  const [url, init] = backendFetch.mock.calls[0] as [URL, RequestInit];
  expect(`${url.pathname}${url.search}`).toBe(
    "/api/favorite/list?page=2&pageSize=10",
  );
  expect(init.method).toBe("GET");
  expect(new Headers(init.headers).get("authorization")).toBe(
    "Bearer cookie-token",
  );
});

it.each(["", "0", "-1", "1.5", "1e2", "abc", "9007199254740992"])(
  "list rejects invalid page %s before cookie or backend access",
  async (page) => {
    const backendFetch = vi.fn();
    vi.stubGlobal("fetch", backendFetch);

    const response = await list(
      new NextRequest(`http://local/api/favorite/list?page=${page}`),
    );

    expect(response.status).toBe(422);
    expect(await response.json()).toEqual({
      code: 422,
      message: "page 必须为正整数",
      data: null,
    });
    expect(getCookie).not.toHaveBeenCalled();
    expect(backendFetch).not.toHaveBeenCalled();
  },
);

it("clear validates Origin before cookie and backend access", async () => {
  const backendFetch = vi.fn();
  vi.stubGlobal("fetch", backendFetch);

  const response = await clear(
    new NextRequest("http://local/api/favorite/clear", { method: "DELETE" }),
  );

  expect(response.status).toBe(403);
  expect(getCookie).not.toHaveBeenCalled();
  expect(backendFetch).not.toHaveBeenCalled();
});

it("clear forwards the exact delete and clears the cookie on 401", async () => {
  const backendFetch = vi.fn().mockResolvedValue(
    new Response(
      JSON.stringify({ code: 401, message: "登录已失效", data: null }),
      { status: 401, headers: { "content-type": "application/json" } },
    ),
  );
  vi.stubGlobal("fetch", backendFetch);

  const response = await clear(
    new NextRequest("http://local/api/favorite/clear", {
      method: "DELETE",
      headers: { origin: "http://local" },
    }),
  );

  expect(response.status).toBe(401);
  const [url, init] = backendFetch.mock.calls[0] as [URL, RequestInit];
  expect(url.pathname).toBe("/api/favorite/clear");
  expect(init.method).toBe("DELETE");
  expect(response.headers.get("set-cookie")).toContain("Max-Age=0");
});
