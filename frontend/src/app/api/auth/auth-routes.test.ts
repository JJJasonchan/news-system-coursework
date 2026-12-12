import { POST as login } from "./login/route";
import { POST as logout } from "./logout/route";
import { POST as register } from "./register/route";

const { getCookie } = vi.hoisted(() => ({ getCookie: vi.fn() }));

vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({ get: getCookie })),
}));

afterEach(() => {
  getCookie.mockReset();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const JSON_HEADERS = {
  origin: "http://local",
  "content-type": "application/json",
};

it.each([
  ["login", login, "登录成功"],
  ["register", register, "注册成功"],
] as const)(
  "%s stores the backend token in HttpOnly cookie and omits it from JSON",
  async (mode, handler, message) => {
    const backendFetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          code: 200,
          message,
          data: {
            token: "backend-secret",
            userInfo: { id: 1, username: "reader_01" },
          },
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", backendFetch);

    const response = await handler(
      new Request(`http://local/api/auth/${mode}`, {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify({
          username: "reader_01",
          password: "password123",
          token: "attacker-token",
        }),
      }),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      code: 200,
      message,
      data: { userInfo: { id: 1, username: "reader_01" } },
    });
    expect(response.headers.get("set-cookie")).toContain(
      "fake_news_session=backend-secret",
    );
    expect(response.headers.get("set-cookie")).toContain("HttpOnly");

    const [url, init] = backendFetch.mock.calls[0] as [URL, RequestInit];
    expect(url.pathname).toBe(`/api/users/${mode}`);
    expect(JSON.parse(String(init.body))).toEqual({
      username: "reader_01",
      password: "password123",
    });
  },
);

it("returns an ApiError envelope without setting a session", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          code: 401,
          message: "用户名或密码错误",
          data: null,
        }),
        { status: 401, headers: { "content-type": "application/json" } },
      ),
    ),
  );

  const response = await login(
    new Request("http://local/api/auth/login", {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ username: "reader_01", password: "wrongpass" }),
    }),
  );

  expect(response.status).toBe(401);
  expect(await response.json()).toEqual({
    code: 401,
    message: "用户名或密码错误",
    data: null,
  });
  expect(response.headers.get("set-cookie")).toBeNull();
});

it("does not create a session from a malformed successful backend payload", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          code: 200,
          message: "登录成功",
          data: { userInfo: { id: 1, username: "reader_01" } },
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    ),
  );

  const response = await login(
    new Request("http://local/api/auth/login", {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({
        username: "reader_01",
        password: "password123",
      }),
    }),
  );

  expect(response.status).toBe(502);
  expect(await response.json()).toEqual({
    code: 502,
    message: "认证服务返回了无效响应",
    data: null,
  });
  expect(response.headers.get("set-cookie")).toBeNull();
});

it("logout submits only the current cookie token and always clears the cookie", async () => {
  getCookie.mockReturnValue({
    name: "fake_news_session",
    value: "cookie-token",
  });
  const backendFetch = vi.fn().mockResolvedValue(
    new Response(
      JSON.stringify({ code: 401, message: "令牌已失效", data: null }),
      { status: 401, headers: { "content-type": "application/json" } },
    ),
  );
  vi.stubGlobal("fetch", backendFetch);

  const response = await (
    logout as (...requests: Request[]) => Promise<Response>
  )(
    new Request("http://local/api/auth/logout", {
      method: "POST",
      headers: { origin: "http://local" },
      body: JSON.stringify({ token: "attacker-token" }),
    }),
  );

  expect(response.status).toBe(401);
  expect(response.headers.get("set-cookie")).toContain(
    "fake_news_session=",
  );
  expect(response.headers.get("set-cookie")).toContain("Max-Age=0");

  const [, init] = backendFetch.mock.calls[0] as [URL, RequestInit];
  expect(new Headers(init.headers).get("authorization")).toBe(
    "Bearer cookie-token",
  );
  expect(init.body).toBeUndefined();
});

it("logout clears the cookie after FastAPI succeeds", async () => {
  getCookie.mockReturnValue({
    name: "fake_news_session",
    value: "cookie-token",
  });
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({ code: 200, message: "退出登录成功", data: null }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    ),
  );

  const response = await logout(
    new Request("http://local/api/auth/logout", {
      method: "POST",
      headers: { origin: "http://local" },
    }),
  );

  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({
    code: 200,
    message: "退出登录成功",
    data: null,
  });
  expect(response.headers.get("set-cookie")).toContain("Max-Age=0");
});

it("logout clears a missing local session without contacting FastAPI", async () => {
  getCookie.mockReturnValue(undefined);
  const backendFetch = vi.fn();
  vi.stubGlobal("fetch", backendFetch);

  const response = await logout(
    new Request("http://local/api/auth/logout", {
      method: "POST",
      headers: { origin: "http://local" },
    }),
  );

  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({
    code: 200,
    message: "退出登录成功",
    data: null,
  });
  expect(response.headers.get("set-cookie")).toContain("Max-Age=0");
  expect(backendFetch).not.toHaveBeenCalled();
});

it.each([
  ["login", login],
  ["register", register],
] as const)("%s rejects a cross-origin request before FastAPI", async (_, handler) => {
  const backendFetch = vi.fn();
  vi.stubGlobal("fetch", backendFetch);

  const response = await handler(
    new Request("http://local/api/auth/credentials", {
      method: "POST",
      headers: {
        origin: "https://evil.example",
        "content-type": "application/json",
      },
      body: JSON.stringify({ username: "reader_01", password: "password123" }),
    }),
  );

  expect(response.status).toBe(403);
  expect(await response.json()).toEqual({
    code: 403,
    message: "请求来源无效",
    data: null,
  });
  expect(response.headers.get("set-cookie")).toBeNull();
  expect(backendFetch).not.toHaveBeenCalled();
});

it.each([
  ["login", login],
  ["register", register],
] as const)("%s rejects a missing Origin before FastAPI", async (_, handler) => {
  const backendFetch = vi.fn();
  vi.stubGlobal("fetch", backendFetch);

  const response = await handler(
    new Request("http://local/api/auth/credentials", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ username: "reader_01", password: "password123" }),
    }),
  );

  expect(response.status).toBe(403);
  expect(response.headers.get("set-cookie")).toBeNull();
  expect(backendFetch).not.toHaveBeenCalled();
});

it.each([
  ["login", login],
  ["register", register],
] as const)("%s rejects a non-JSON request before FastAPI", async (_, handler) => {
  const backendFetch = vi.fn();
  vi.stubGlobal("fetch", backendFetch);

  const response = await handler(
    new Request("http://local/api/auth/credentials", {
      method: "POST",
      headers: { origin: "http://local", "content-type": "text/plain" },
      body: JSON.stringify({ username: "reader_01", password: "password123" }),
    }),
  );

  expect(response.status).toBe(415);
  expect(await response.json()).toEqual({
    code: 415,
    message: "仅支持 application/json 请求",
    data: null,
  });
  expect(response.headers.get("set-cookie")).toBeNull();
  expect(backendFetch).not.toHaveBeenCalled();
});

it.each([undefined, "https://evil.example"])(
  "logout rejects unsafe Origin %s without clearing the session",
  async (origin) => {
    getCookie.mockReturnValue({
      name: "fake_news_session",
      value: "cookie-token",
    });
    const backendFetch = vi.fn();
    vi.stubGlobal("fetch", backendFetch);
    const headers = new Headers();
    if (origin) headers.set("origin", origin);

    const response = await (
      logout as (request: Request) => Promise<Response>
    )(
      new Request("http://local/api/auth/logout", {
        method: "POST",
        headers,
      }),
    );

    expect(response.status).toBe(403);
    expect(response.headers.get("set-cookie")).toBeNull();
    expect(getCookie).not.toHaveBeenCalled();
    expect(backendFetch).not.toHaveBeenCalled();
  },
);
