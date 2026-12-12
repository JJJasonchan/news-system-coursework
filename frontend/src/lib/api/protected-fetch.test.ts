import { protectedFetch } from "./protected-fetch";

const { getSessionToken } = vi.hoisted(() => ({
  getSessionToken: vi.fn(),
}));

vi.mock("@/lib/auth/session", () => ({ getSessionToken }));

afterEach(() => {
  getSessionToken.mockReset();
  vi.unstubAllGlobals();
});

it("rejects a protected request when the session cookie is absent", async () => {
  getSessionToken.mockResolvedValue(null);
  const backendFetch = vi.fn();
  vi.stubGlobal("fetch", backendFetch);

  await expect(protectedFetch("/api/users/info")).rejects.toMatchObject({
    status: 401,
    message: "请先登录",
  });
  expect(backendFetch).not.toHaveBeenCalled();
});

it("uses only the cookie token as the backend Bearer credential", async () => {
  getSessionToken.mockResolvedValue("cookie-token");
  const backendFetch = vi.fn().mockResolvedValue(
    new Response(
      JSON.stringify({
        code: 200,
        message: "成功",
        data: { id: 1, username: "reader_01" },
      }),
      { status: 200, headers: { "content-type": "application/json" } },
    ),
  );
  vi.stubGlobal("fetch", backendFetch);

  await protectedFetch("/api/users/info", {
    headers: { authorization: "Bearer attacker-token" },
  });

  const [, init] = backendFetch.mock.calls[0] as [URL, RequestInit];
  expect(new Headers(init.headers).get("authorization")).toBe(
    "Bearer cookie-token",
  );
  expect(init.cache).toBe("no-store");
});
