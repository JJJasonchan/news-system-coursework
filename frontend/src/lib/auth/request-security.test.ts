import { validateAuthRequest } from "./request-security";

afterEach(() => {
  vi.unstubAllEnvs();
});

function authRequest(
  origin?: string,
  contentType = "application/json; charset=utf-8",
) {
  const headers = new Headers();
  if (origin) headers.set("origin", origin);
  if (contentType) headers.set("content-type", contentType);

  return new Request("http://internal:3000/api/auth/login", {
    method: "POST",
    headers,
  });
}

it("prefers APP_ORIGIN as the exact trusted origin", () => {
  vi.stubEnv("APP_ORIGIN", "https://news.example");

  expect(
    validateAuthRequest(authRequest("https://news.example"), {
      requireJson: true,
    }),
  ).toBeNull();
});

it.each([undefined, "https://evil.example", "https://news.example/"])(
  "rejects missing or non-exact origin %s",
  async (origin) => {
    vi.stubEnv("APP_ORIGIN", "https://news.example");

    const response = validateAuthRequest(authRequest(origin), {
      requireJson: true,
    });

    expect(response?.status).toBe(403);
    await expect(response?.json()).resolves.toEqual({
      code: 403,
      message: "请求来源无效",
      data: null,
    });
  },
);

it("falls back to the current request URL origin when APP_ORIGIN is absent", () => {
  expect(validateAuthRequest(authRequest("http://internal:3000"))).toBeNull();
});

it("rejects a non-JSON credential request", async () => {
  const response = validateAuthRequest(
    authRequest("http://internal:3000", "text/plain"),
    { requireJson: true },
  );

  expect(response?.status).toBe(415);
  await expect(response?.json()).resolves.toEqual({
    code: 415,
    message: "仅支持 application/json 请求",
    data: null,
  });
});
