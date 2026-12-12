import { GET, PATCH as patchInfo } from "./info/route";
import { PATCH as patchPassword } from "./password/route";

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

it("GET info forwards the exact path with the cookie credential", async () => {
  const user = { id: 1, username: "reader_01", nickname: "读者" };
  const backendFetch = vi.fn().mockResolvedValue(
    new Response(
      JSON.stringify({ code: 200, message: "获取用户信息成功", data: user }),
      { status: 200, headers: { "content-type": "application/json" } },
    ),
  );
  vi.stubGlobal("fetch", backendFetch);

  const response = await GET();

  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({
    code: 200,
    message: "获取用户信息成功",
    data: user,
  });
  const [url, init] = backendFetch.mock.calls[0] as [URL, RequestInit];
  expect(url.pathname).toBe("/api/users/info");
  expect(init.method).toBe("GET");
  expect(new Headers(init.headers).get("authorization")).toBe(
    "Bearer cookie-token",
  );
});

it.each([
  ["info", patchInfo, "/api/users/info", { nickname: "新昵称" }, "修改用户信息成功"],
  [
    "password",
    patchPassword,
    "/api/users/password",
    {
      oldPassword: "password123",
      newPassword: "password456",
      confirmPassword: "password456",
    },
    "修改密码成功，请重新登录",
  ],
] as const)(
  "PATCH %s forwards the exact body only after request validation",
  async (_, handler, path, body, message) => {
    const backendFetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ code: 200, message, data: path.endsWith("info") ? { id: 1, username: "reader_01", ...body } : null }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );
    vi.stubGlobal("fetch", backendFetch);

    const response = await handler(
      new Request(`http://local${path}`, {
        method: "PATCH",
        headers: {
          origin: "http://local",
          "content-type": "application/json; charset=utf-8",
        },
        body: JSON.stringify(body),
      }),
    );

    expect(response.status).toBe(200);
    const [url, init] = backendFetch.mock.calls[0] as [URL, RequestInit];
    expect(url.pathname).toBe(path);
    expect(init.method).toBe("PATCH");
    expect(new Headers(init.headers).get("authorization")).toBe(
      "Bearer cookie-token",
    );
    expect(new Headers(init.headers).get("content-type")).toBe(
      "application/json",
    );
    expect(init.body).toBe(JSON.stringify(body));
  },
);

it.each([null, ""])(
  "PATCH info forwards an allowed empty avatar value: %s",
  async (avatar) => {
    const backendFetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          code: 200,
          message: "修改用户信息成功",
          data: { id: 1, username: "reader_01", avatar },
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", backendFetch);

    const response = await patchInfo(
      new Request("http://local/api/users/info", {
        method: "PATCH",
        headers: {
          origin: "http://local",
          "content-type": "application/json",
        },
        body: JSON.stringify({ avatar }),
      }),
    );

    expect(response.status).toBe(200);
    const [, init] = backendFetch.mock.calls[0] as [URL, RequestInit];
    expect(init.body).toBe(JSON.stringify({ avatar }));
  },
);

it.each([
  "javascript:alert(1)",
  "data:image/svg+xml,<svg></svg>",
  "/relative/avatar.png",
])("PATCH info rejects an unsafe avatar before protected fetching: %s", async (avatar) => {
  const backendFetch = vi.fn();
  vi.stubGlobal("fetch", backendFetch);

  const response = await patchInfo(
    new Request("http://local/api/users/info", {
      method: "PATCH",
      headers: {
        origin: "http://local",
        "content-type": "application/json",
      },
      body: JSON.stringify({ avatar }),
    }),
  );

  expect(response.status).toBe(422);
  expect(await response.json()).toEqual({
    code: 422,
    message: "请求参数校验失败",
    data: [
      {
        location: ["body", "avatar"],
        message: "头像地址必须是绝对 HTTP(S) URL",
        type: "value_error",
      },
    ],
  });
  expect(getCookie).not.toHaveBeenCalled();
  expect(backendFetch).not.toHaveBeenCalled();
});

it.each([
  ["info", patchInfo, "/api/users/info"],
  ["password", patchPassword, "/api/users/password"],
] as const)(
  "PATCH %s rejects an unsafe Origin before body parsing or cookie access",
  async (_, handler, path) => {
    const backendFetch = vi.fn();
    vi.stubGlobal("fetch", backendFetch);

    for (const origin of [undefined, "https://evil.example"]) {
      const headers = new Headers({ "content-type": "application/json" });
      if (origin) headers.set("origin", origin);
      const response = await handler(
        new Request(`http://local${path}`, {
          method: "PATCH",
          headers,
          body: "not-json",
        }),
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

it.each([
  ["info", patchInfo, "/api/users/info"],
  ["password", patchPassword, "/api/users/password"],
] as const)(
  "PATCH %s rejects non-JSON content before body parsing or cookie access",
  async (_, handler, path) => {
    const backendFetch = vi.fn();
    vi.stubGlobal("fetch", backendFetch);

    const response = await handler(
      new Request(`http://local${path}`, {
        method: "PATCH",
        headers: { origin: "http://local", "content-type": "text/plain" },
        body: "not-json",
      }),
    );

    expect(response.status).toBe(415);
    expect(await response.json()).toEqual({
      code: 415,
      message: "仅支持 application/json 请求",
      data: null,
    });
    expect(getCookie).not.toHaveBeenCalled();
    expect(backendFetch).not.toHaveBeenCalled();
  },
);

it("password success clears the session cookie", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          code: 200,
          message: "修改密码成功，请重新登录",
          data: null,
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    ),
  );

  const response = await patchPassword(
    new Request("http://local/api/users/password", {
      method: "PATCH",
      headers: {
        origin: "http://local",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        oldPassword: "password123",
        newPassword: "password456",
        confirmPassword: "password456",
      }),
    }),
  );

  expect(response.status).toBe(200);
  expect(response.headers.get("set-cookie")).toContain("fake_news_session=");
  expect(response.headers.get("set-cookie")).toContain("Max-Age=0");
});

it.each([
  ["GET info", () => GET()],
  [
    "PATCH info",
    () =>
      patchInfo(
        new Request("http://local/api/users/info", {
          method: "PATCH",
          headers: {
            origin: "http://local",
            "content-type": "application/json",
          },
          body: JSON.stringify({ nickname: "新昵称" }),
        }),
      ),
  ],
] as const)("%s clears the session on backend 401", async (_, request) => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({ code: 401, message: "登录已失效", data: null }),
        { status: 401, headers: { "content-type": "application/json" } },
      ),
    ),
  );

  const response = await request();

  expect(response.status).toBe(401);
  expect(await response.json()).toEqual({
    code: 401,
    message: "登录已失效",
    data: null,
  });
  expect(response.headers.get("set-cookie")).toContain("Max-Age=0");
});
