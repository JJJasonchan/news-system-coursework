import { NextRequest } from "next/server";
import { POST } from "./route";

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

it("rejects an invalid newsId before FastAPI", async () => {
  const backendFetch = vi.fn();
  vi.stubGlobal("fetch", backendFetch);

  const response = await POST(
    new NextRequest("http://local/api/history/add?newsId=0", {
      method: "POST",
      headers: { origin: "http://local" },
    }),
  );

  expect(response.status).toBe(422);
  expect(await response.json()).toEqual({
    code: 422,
    message: "newsId 必须为正整数",
    data: null,
  });
  expect(backendFetch).not.toHaveBeenCalled();
});

it("posts the exact FastAPI history path with the cookie credential", async () => {
  const backendFetch = vi.fn().mockResolvedValue(
    new Response(
      JSON.stringify({ code: 200, message: "添加成功", data: null }),
      { status: 200, headers: { "content-type": "application/json" } },
    ),
  );
  vi.stubGlobal("fetch", backendFetch);

  const response = await POST(
    new NextRequest("http://local/api/history/add?newsId=7", {
      method: "POST",
      headers: { origin: "http://local" },
    }),
  );

  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({
    code: 200,
    message: "添加成功",
    data: null,
  });
  const [url, init] = backendFetch.mock.calls[0] as [URL, RequestInit];
  expect(`${url.pathname}${url.search}`).toBe("/api/history/add?newsId=7");
  expect(init.method).toBe("POST");
  expect(new Headers(init.headers).get("authorization")).toBe(
    "Bearer cookie-token",
  );
});

it.each([
  ["missing", undefined, "0"],
  ["malicious", "https://evil.example", "7"],
] as const)(
  "rejects a %s Origin before validation or protected fetching",
  async (_, origin, newsId) => {
    const backendFetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({ code: 200, message: "不应调用", data: null }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", backendFetch);
    const headers = new Headers();
    if (origin) headers.set("origin", origin);

    const response = await POST(
      new NextRequest(`http://local/api/history/add?newsId=${newsId}`, {
        method: "POST",
        headers,
      }),
    );

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({
      code: 403,
      message: "请求来源无效",
      data: null,
    });
    expect(getCookie).not.toHaveBeenCalled();
    expect(backendFetch).not.toHaveBeenCalled();
  },
);

it("preserves a trusted-origin backend 401 and clears the session", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({ code: 401, message: "登录已失效", data: null }),
        { status: 401, headers: { "content-type": "application/json" } },
      ),
    ),
  );

  const response = await POST(
    new NextRequest("http://local/api/history/add?newsId=7", {
      method: "POST",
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
});
