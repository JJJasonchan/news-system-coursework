import { NextRequest } from "next/server";
import { POST as add } from "./add/route";
import { GET as check } from "./check/route";
import { DELETE as remove } from "./remove/route";

const { getCookie } = vi.hoisted(() => ({ getCookie: vi.fn() }));

vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({ get: getCookie })),
}));

type Route = (request: NextRequest) => Promise<Response>;

const routes = [
  {
    name: "check",
    handler: check as Route,
    method: "GET",
    message: "检查收藏状态成功",
    data: { isFavorite: true },
  },
  {
    name: "add",
    handler: add as Route,
    method: "POST",
    message: "添加收藏成功",
    data: {
      id: 3,
      newsId: 7,
      userId: 2,
      createdAt: "2026-08-03T16:30:00+08:00",
    },
  },
  {
    name: "remove",
    handler: remove as Route,
    method: "DELETE",
    message: "取消收藏成功",
    data: null,
  },
] as const;

const writeRoutes = [
  { name: "add", handler: add as Route, method: "POST" },
  { name: "remove", handler: remove as Route, method: "DELETE" },
] as const;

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

it.each(routes)(
  "$name rejects a non-positive or malformed newsId before FastAPI",
  async ({ handler, method }) => {
    const backendFetch = vi.fn();
    vi.stubGlobal("fetch", backendFetch);

    for (const newsId of ["", "0", "-1", "1.5", "1e2", "abc"]) {
      const response = await handler(
        new NextRequest(`http://local/api/favorite/action?newsId=${newsId}`, {
          method,
          headers: method === "GET" ? undefined : { origin: "http://local" },
        }),
      );

      expect(response.status).toBe(422);
      expect(await response.json()).toEqual({
        code: 422,
        message: "newsId 必须为正整数",
        data: null,
      });
    }

    expect(backendFetch).not.toHaveBeenCalled();
  },
);

it.each(routes)(
  "$name forwards the exact FastAPI method and path with the cookie credential",
  async ({ handler, method, message, data, name }) => {
    const backendFetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ code: 200, message, data }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );
    vi.stubGlobal("fetch", backendFetch);

    const response = await handler(
      new NextRequest(`http://local/api/favorite/${name}?newsId=7`, {
        method,
        headers: method === "GET" ? undefined : { origin: "http://local" },
      }),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ code: 200, message, data });
    const [url, init] = backendFetch.mock.calls[0] as [URL, RequestInit];
    expect(`${url.pathname}${url.search}`).toBe(`/api/favorite/${name}?newsId=7`);
    expect(init.method).toBe(method);
    expect(new Headers(init.headers).get("authorization")).toBe(
      "Bearer cookie-token",
    );
  },
);

it("clears the session cookie and returns only the ApiError envelope on 401", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          code: 401,
          message: "登录已失效",
          data: null,
          authorization: "Bearer backend-secret",
        }),
        { status: 401, headers: { "content-type": "application/json" } },
      ),
    ),
  );

  const response = await check(
    new NextRequest("http://local/api/favorite/check?newsId=7"),
  );

  expect(response.status).toBe(401);
  expect(await response.json()).toEqual({
    code: 401,
    message: "登录已失效",
    data: null,
  });
  expect(response.headers.get("set-cookie")).toContain(
    "fake_news_session=",
  );
  expect(response.headers.get("set-cookie")).toContain("Max-Age=0");
});

it.each(writeRoutes)(
  "$name rejects an unsafe Origin before validation or protected fetching",
  async ({ handler, method }) => {
    const backendFetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({ code: 200, message: "不应调用", data: null }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", backendFetch);

    for (const { newsId, origin } of [
      { newsId: "0", origin: undefined },
      { newsId: "7", origin: "https://evil.example" },
    ]) {
      const headers = new Headers();
      if (origin) headers.set("origin", origin);
      const response = await handler(
        new NextRequest(
          `http://local/api/favorite/action?newsId=${newsId}`,
          { method, headers },
        ),
      );

      expect(response.status).toBe(403);
      expect(await response.json()).toEqual({
        code: 403,
        message: "请求来源无效",
        data: null,
      });
    }

    expect(getCookie).not.toHaveBeenCalled();
    expect(backendFetch).not.toHaveBeenCalled();
  },
);

it.each(writeRoutes)(
  "$name preserves a trusted-origin backend 401 and clears the session",
  async ({ handler, method }) => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({ code: 401, message: "登录已失效", data: null }),
          { status: 401, headers: { "content-type": "application/json" } },
        ),
      ),
    );

    const response = await handler(
      new NextRequest("http://local/api/favorite/action?newsId=7", {
        method,
        headers: { origin: "http://local" },
      }),
    );

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({
      code: 401,
      message: "登录已失效",
      data: null,
    });
    expect(response.headers.get("set-cookie")).toContain("Max-Age=0");
  },
);

it("preserves a trusted-origin favorite conflict response", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({ code: 409, message: "该新闻已收藏", data: null }),
        { status: 409, headers: { "content-type": "application/json" } },
      ),
    ),
  );

  const response = await add(
    new NextRequest("http://local/api/favorite/add?newsId=7", {
      method: "POST",
      headers: { origin: "http://local" },
    }),
  );

  expect(response.status).toBe(409);
  expect(await response.json()).toEqual({
    code: 409,
    message: "该新闻已收藏",
    data: null,
  });
  expect(response.headers.get("set-cookie")).toBeNull();
});
