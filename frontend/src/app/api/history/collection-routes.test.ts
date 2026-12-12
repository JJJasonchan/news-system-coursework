import { NextRequest } from "next/server";
import { DELETE as clear } from "./clear/route";
import { DELETE as remove } from "./delete/[historyId]/route";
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

it("list fixes pageSize at ten and does not forward client ownership", async () => {
  const backendFetch = vi.fn().mockResolvedValue(
    new Response(
      JSON.stringify({
        code: 200,
        message: "获取浏览记录成功",
        data: { list: [], total: 0, hasMore: false },
      }),
      { status: 200, headers: { "content-type": "application/json" } },
    ),
  );
  vi.stubGlobal("fetch", backendFetch);

  await list(
    new NextRequest(
      "http://local/api/history/list?page=3&pageSize=50&userId=88",
    ),
  );

  const [url] = backendFetch.mock.calls[0] as [URL, RequestInit];
  expect(`${url.pathname}${url.search}`).toBe(
    "/api/history/list?page=3&pageSize=10",
  );
});

it("delete validates Origin before resolving params or reading auth", async () => {
  const backendFetch = vi.fn();
  vi.stubGlobal("fetch", backendFetch);
  const context = Object.defineProperty({}, "params", {
    get() {
      throw new Error("params must not be read");
    },
  });

  const response = await remove(
    new NextRequest("http://local/api/history/delete/not-valid", {
      method: "DELETE",
    }),
    context as { params: Promise<{ historyId: string }> },
  );

  expect(response.status).toBe(403);
  expect(getCookie).not.toHaveBeenCalled();
  expect(backendFetch).not.toHaveBeenCalled();
});

it.each(["", "0", "-1", "1.5", "1e2", "abc", "9007199254740992"])(
  "delete rejects invalid historyId %s before cookie or backend access",
  async (historyId) => {
    const backendFetch = vi.fn();
    vi.stubGlobal("fetch", backendFetch);

    const response = await remove(
      new NextRequest("http://local/api/history/delete/value", {
        method: "DELETE",
        headers: { origin: "http://local" },
      }),
      { params: Promise.resolve({ historyId }) },
    );

    expect(response.status).toBe(422);
    expect(await response.json()).toEqual({
      code: 422,
      message: "historyId 必须为正整数",
      data: null,
    });
    expect(getCookie).not.toHaveBeenCalled();
    expect(backendFetch).not.toHaveBeenCalled();
  },
);

it.each([
  ["delete", remove, "/api/history/delete/12"],
  ["clear", clear, "/api/history/clear"],
] as const)("%s forwards the exact delete operation", async (name, handler, path) => {
  const backendFetch = vi.fn().mockResolvedValue(
    new Response(
      JSON.stringify({ code: 200, message: `${name} success`, data: null }),
      { status: 200, headers: { "content-type": "application/json" } },
    ),
  );
  vi.stubGlobal("fetch", backendFetch);
  const request = new NextRequest(`http://local${path}`, {
    method: "DELETE",
    headers: { origin: "http://local" },
  });

  const response =
    name === "delete"
      ? await remove(request, { params: Promise.resolve({ historyId: "12" }) })
      : await clear(request);

  expect(response.status).toBe(200);
  const [url, init] = backendFetch.mock.calls[0] as [URL, RequestInit];
  expect(url.pathname).toBe(path);
  expect(init.method).toBe("DELETE");
});

it("list clears the browser session on a backend 401", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({ code: 401, message: "登录已失效", data: null }),
        { status: 401, headers: { "content-type": "application/json" } },
      ),
    ),
  );

  const response = await list(
    new NextRequest("http://local/api/history/list?page=1"),
  );

  expect(response.status).toBe(401);
  expect(response.headers.get("set-cookie")).toContain("Max-Age=0");
});
